const { after, before, beforeEach, describe, it } = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const { User } = require('../src/models/User')
const Vendor = require('../src/models/Vendor')
const { PurchaseOrder } = require('../src/models/PurchaseOrder')
const PurchaseOrderCounter = require('../src/models/PurchaseOrderCounter')
const purchaseOrderService = require('../src/modules/purchaseOrders/purchaseOrderService')
const vendorService = require('../src/modules/vendors/vendorService')
const { connectTestDatabase, disconnectTestDatabase, resetTestData } = require('./testDatabase')
const app = require('../src/app')

const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

before(async () => {
  await connectTestDatabase()
  await Promise.all([PurchaseOrder.init(), PurchaseOrderCounter.init()])
})
after(disconnectTestDatabase)
beforeEach(resetTestData)

async function loginAs(email) {
  const agent = request.agent(app)
  const response = await agent
    .post('/api/v1/auth/login')
    .set('Origin', clientOrigin)
    .send({ email, password: 'test-password-123' })

  assert.equal(response.status, 200)
  return { agent, csrfToken: response.body.csrfToken }
}

async function createVendor(overrides = {}) {
  return Vendor.create({
    name: 'Acme Procurement Supplies',
    contactPerson: 'Taylor Morgan',
    email: 'vendor@example.test',
    phone: '+91 98765 43210',
    address: {
      line1: '10 Market Road',
      city: 'Pune',
      region: 'Maharashtra',
      postalCode: '411001',
      country: 'IN',
    },
    category: 'Office Supplies',
    paymentTermsDays: 30,
    ...overrides,
  })
}

function orderInput(vendorId, overrides = {}) {
  return {
    vendorId: String(vendorId),
    orderDate: '2026-03-10',
    expectedDeliveryDate: '2026-03-20',
    taxRateBps: 500,
    notes: 'Quarterly purchase',
    lineItems: [{ description: 'Printer paper', quantity: 2, unitPricePaise: 101 }],
    ...overrides,
  }
}

function createRequest(agent, csrfToken, vendorId, overrides = {}, key = 'po-request-001') {
  return agent
    .post('/api/v1/purchase-orders')
    .set('Origin', clientOrigin)
    .set('X-CSRF-Token', csrfToken)
    .set('Idempotency-Key', key)
    .send(orderInput(vendorId, overrides))
}

function actionRequest(agent, csrfToken, id, action, version, fields = {}) {
  return agent
    .post(`/api/v1/purchase-orders/${id}/${action}`)
    .set('Origin', clientOrigin)
    .set('X-CSRF-Token', csrfToken)
    .send({ version, ...fields })
}

describe('purchase order creation and idempotency', () => {
  it('creates with server totals, UTC-year number and persisted canonical request identity', async () => {
    const vendor = await createVendor({ taxId: 'GST123' })
    const { agent, csrfToken } = await loginAs('manager@example.test')
    const input = orderInput(vendor.id, {
      orderDate: '2026-12-31',
      expectedDeliveryDate: '2027-01-02',
    })
    const created = await createRequest(agent, csrfToken, vendor.id, input, 'persisted-key')
    const replay = await createRequest(agent, csrfToken, vendor.id, input, 'persisted-key')

    assert.equal(created.status, 201)
    assert.equal(created.body.purchaseOrder.poNumber, 'PO-2026-000001')
    assert.equal(created.body.purchaseOrder.subtotalPaise, 202)
    assert.equal(created.body.purchaseOrder.taxPaise, 10)
    assert.equal(created.body.purchaseOrder.totalPaise, 212)
    assert.equal(created.body.purchaseOrder.currency, 'INR')
    assert.equal(created.body.purchaseOrder.vendorSnapshot.taxId, 'GST123')
    assert.equal(created.body.purchaseOrder.statusHistory[0].previousStatus, null)
    assert.equal(created.body.purchaseOrder.idempotencyKey, undefined)
    assert.equal(replay.status, 200)
    assert.equal(replay.body.replayed, true)
    assert.equal(replay.body.purchaseOrder._id, created.body.purchaseOrder._id)

    const persisted = await PurchaseOrder.findById(created.body.purchaseOrder._id)
    assert.equal(persisted.idempotencyKey, 'persisted-key')
    assert.match(persisted.idempotencyPayloadHash, /^[a-f0-9]{64}$/)
    assert.equal(await PurchaseOrder.countDocuments(), 1)

    const conflict = await createRequest(
      agent,
      csrfToken,
      vendor.id,
      { ...input, notes: 'Different normalized payload' },
      'persisted-key',
    )
    assert.equal(conflict.status, 409)
  })

  it('resolves concurrent identical retries to one order and rejects conflicting retries', async () => {
    const vendor = await createVendor()
    const { agent, csrfToken } = await loginAs('manager@example.test')
    const identical = await Promise.all([
      createRequest(agent, csrfToken, vendor.id, {}, 'concurrent-same'),
      createRequest(agent, csrfToken, vendor.id, {}, 'concurrent-same'),
    ])

    assert.deepEqual(identical.map((response) => response.status).sort(), [200, 201])
    assert.equal(identical[0].body.purchaseOrder._id, identical[1].body.purchaseOrder._id)

    const conflicting = await Promise.all([
      createRequest(agent, csrfToken, vendor.id, { notes: 'Concurrent A' }, 'concurrent-conflict'),
      createRequest(agent, csrfToken, vendor.id, { notes: 'Concurrent B' }, 'concurrent-conflict'),
    ])
    assert.deepEqual(conflicting.map((response) => response.status).sort(), [201, 409])
    assert.equal(await PurchaseOrder.countDocuments(), 2)
  })
})

describe('vendor deactivation and purchase-order creation coordination', () => {
  it('does not let deactivation complete while a create transaction holds the vendor active', async () => {
    const vendor = await createVendor()
    const manager = await User.findOne({ email: 'manager@example.test' })
    const originalCreate = PurchaseOrder.create
    const originalFindOneAndUpdate = Vendor.findOneAndUpdate
    let releasePurchaseOrderInsert
    let signalPurchaseOrderInsert
    let signalDeactivation
    const purchaseOrderInsertGate = new Promise((resolve) => {
      releasePurchaseOrderInsert = resolve
    })
    const purchaseOrderInsertReached = new Promise((resolve) => {
      signalPurchaseOrderInsert = resolve
    })
    const deactivationStarted = new Promise((resolve) => {
      signalDeactivation = resolve
    })

    PurchaseOrder.create = async function (...args) {
      if (args[0][0].idempotencyKey === 'deactivation-race') {
        signalPurchaseOrderInsert()
        await purchaseOrderInsertGate
      }
      return originalCreate.apply(this, args)
    }
    Vendor.findOneAndUpdate = function (filter, update, ...args) {
      if (update.$set?.status === 'inactive') signalDeactivation()
      return originalFindOneAndUpdate.call(this, filter, update, ...args)
    }

    try {
      const createPromise = purchaseOrderService.createPurchaseOrder(
        orderInput(vendor.id),
        manager._id,
        'deactivation-race',
      )
      await Promise.race([
        purchaseOrderInsertReached,
        createPromise.then(() => {
          throw new Error('Purchase-order creation completed before reaching its insert barrier')
        }),
      ])

      let deactivationCompleted = false
      const deactivationPromise = vendorService
        .updateVendorStatus(vendor._id, 'inactive')
        .then((updatedVendor) => {
          deactivationCompleted = true
          return updatedVendor
        })
      await deactivationStarted
      await new Promise((resolve) => setImmediate(resolve))
      assert.equal(deactivationCompleted, false)

      releasePurchaseOrderInsert()
      const [created, deactivated] = await Promise.all([createPromise, deactivationPromise])
      assert.equal(String(created.purchaseOrder.vendor), String(vendor._id))
      assert.equal(deactivated.status, 'inactive')
      assert.equal(
        await PurchaseOrder.countDocuments({ _id: created.purchaseOrder._id, vendor: vendor._id }),
        1,
      )
    } finally {
      releasePurchaseOrderInsert()
      PurchaseOrder.create = originalCreate
      Vendor.findOneAndUpdate = originalFindOneAndUpdate
    }
  })
})

describe('purchase order validation and calculations', () => {
  it('rejects invalid quantities, unsafe decimals, unknown total fields and missing CSRF', async () => {
    const vendor = await createVendor()
    const { agent, csrfToken } = await loginAs('manager@example.test')
    const invalidQuantity = await createRequest(
      agent,
      csrfToken,
      vendor.id,
      { lineItems: [{ description: 'Invalid', quantity: 0, unitPricePaise: 100 }] },
      'invalid-quantity',
    )
    const invalidPrice = await createRequest(
      agent,
      csrfToken,
      vendor.id,
      { lineItems: [{ description: 'Decimal', quantity: 1, unitPricePaise: 1.5 }] },
      'invalid-price',
    )
    const forgedTotal = await createRequest(
      agent,
      csrfToken,
      vendor.id,
      { totalPaise: 1 },
      'forged-total',
    )
    const noCsrf = await agent
      .post('/api/v1/purchase-orders')
      .set('Origin', clientOrigin)
      .set('Idempotency-Key', 'missing-csrf')
      .send(orderInput(vendor.id))

    assert.equal(invalidQuantity.status, 400)
    assert.equal(invalidPrice.status, 400)
    assert.equal(forgedTotal.status, 400)
    assert.equal(noCsrf.status, 403)
    assert.equal(await PurchaseOrder.countDocuments(), 0)
  })

  it('uses deterministic half-up tax rounding and rejects totals above the configured cap', async () => {
    const rounded = purchaseOrderService.calculateTotals(
      [{ description: 'Fractional tax', quantity: 1, unitPricePaise: 1 }],
      5000,
    )
    assert.equal(rounded.taxPaise, 1)
    assert.equal(rounded.totalPaise, 2)

    const maxSubtotal = purchaseOrderService.calculateTotals(
      Array.from({ length: 100 }, () => ({
        description: 'Maximum line',
        quantity: 10_000,
        unitPricePaise: 1_000_000_000,
      })),
      0,
    )
    assert.equal(maxSubtotal.subtotalPaise, 1_000_000_000_000_000)
    assert.throws(
      () => purchaseOrderService.calculateTotals(maxSubtotal.lineItems, 1),
      (error) => error.statusCode === 400,
    )
    assert.throws(
      () => purchaseOrderService.calculateTotals(
        [{ description: 'Exceeds quantity', quantity: 10_001, unitPricePaise: 1 }],
        0,
      ),
      (error) => error.statusCode === 400,
    )
  })

  it('requires active vendors for new orders while retaining existing vendor snapshots', async () => {
    const vendor = await createVendor()
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const created = await createRequest(agent, csrfToken, vendor.id, {}, 'before-vendor-deactivation')
    await Vendor.updateOne({ _id: vendor._id }, { status: 'inactive' })

    const newOrder = await createRequest(
      agent,
      csrfToken,
      vendor.id,
      {},
      'after-vendor-deactivation',
    )
    const detail = await agent.get(`/api/v1/purchase-orders/${created.body.purchaseOrder._id}`)

    assert.equal(created.status, 201)
    assert.equal(newOrder.status, 409)
    assert.equal(detail.status, 200)
    assert.equal(detail.body.purchaseOrder.vendorSnapshot.name, vendor.name)
    assert.equal(await PurchaseOrder.countDocuments(), 1)
  })

  it('searches and selects active vendors beyond the first 100 results', async () => {
    const vendors = Array.from({ length: 101 }, (_, index) => ({
      name: `Picker Vendor ${String(index).padStart(3, '0')}`,
      contactPerson: 'Taylor Morgan',
      email: `picker-${index}@example.test`,
      phone: '+91 98765 43210',
      address: {
        line1: '10 Market Road',
        city: 'Pune',
        region: 'Maharashtra',
        postalCode: '411001',
        country: 'IN',
      },
      category: 'Office Supplies',
      paymentTermsDays: 30,
    }))
    await Vendor.insertMany(vendors)

    const pageTwo = await vendorService.listVendors({
      status: 'active',
      page: 2,
      limit: 100,
      sortBy: 'name',
      sortOrder: 'asc',
    })
    const searched = await vendorService.listVendors({
      status: 'active',
      search: 'Picker Vendor 100',
      page: 1,
      limit: 20,
      sortBy: 'name',
      sortOrder: 'asc',
    })
    const selectedVendor = pageTwo.vendors[0]
    const admin = await User.findOne({ email: 'admin@example.test' })
    const created = await purchaseOrderService.createPurchaseOrder(
      orderInput(selectedVendor._id),
      admin._id,
      'vendor-after-first-page',
    )

    assert.equal(pageTwo.pagination.pages, 2)
    assert.equal(selectedVendor.name, 'Picker Vendor 100')
    assert.ok(searched.vendors.some((vendor) => String(vendor._id) === String(selectedVendor._id)))
    assert.equal(String(created.purchaseOrder.vendor), String(selectedVendor._id))
    assert.equal(created.purchaseOrder.vendorSnapshot.name, selectedVendor.name)
  })
})

describe('purchase order numbering and listing', () => {
  it('allocates distinct yearly numbers during concurrent distinct creates', async () => {
    const vendor = await createVendor()
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const responses = await Promise.all(
      ['sequence-a', 'sequence-b', 'sequence-c', 'sequence-d'].map((key) =>
        createRequest(agent, csrfToken, vendor.id, {}, key),
      ),
    )
    const numbers = responses.map((response) => response.body.purchaseOrder.poNumber)

    assert.ok(responses.every((response) => response.status === 201))
    assert.equal(new Set(numbers).size, 4)
    assert.ok(numbers.every((number) => number.startsWith('PO-2026-')))
    assert.deepEqual(
      numbers.map((number) => Number(number.slice(-6))).sort((a, b) => a - b),
      [1, 2, 3, 4],
    )
  })

  it('supports viewer listing with bounded search, filters, sorting and pagination', async () => {
    const vendor = await createVendor()
    const admin = await User.findOne({ email: 'admin@example.test' })
    for (const [description, orderDate] of [
      ['Alpha Widget', '2026-01-10'],
      ['Beta Widget', '2026-01-11'],
      ['Other Equipment', '2026-01-12'],
    ]) {
      await purchaseOrderService.createPurchaseOrder(
        orderInput(vendor.id, {
          orderDate,
          expectedDeliveryDate: undefined,
          lineItems: [{ description, quantity: 1, unitPricePaise: 100 }],
        }),
        admin._id,
        `listing-${description.toLowerCase().replace(/\s/g, '-')}`,
      )
    }

    const { agent } = await loginAs('viewer@example.test')
    const firstPage = await agent.get(
      `/api/v1/purchase-orders?search=Widget&status=draft&vendorId=${vendor.id}&fromDate=2026-01-01&toDate=2026-01-31&sortBy=orderDate&sortOrder=asc&page=1&limit=1`,
    )
    const secondPage = await agent.get(
      `/api/v1/purchase-orders?search=Widget&status=draft&vendorId=${vendor.id}&sortBy=orderDate&sortOrder=asc&page=2&limit=1`,
    )
    const forbiddenCreate = await agent
      .post('/api/v1/purchase-orders')
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', (await agent.get('/api/v1/auth/me')).body.csrfToken)
      .set('Idempotency-Key', 'viewer-must-not-create')
      .send(orderInput(vendor.id))

    assert.equal(firstPage.status, 200)
    assert.equal(firstPage.body.purchaseOrders.length, 1)
    assert.equal(firstPage.body.pagination.total, 2)
    assert.equal(firstPage.body.purchaseOrders[0].lineItems[0].description, 'Alpha Widget')
    assert.equal(secondPage.status, 200)
    assert.equal(secondPage.body.purchaseOrders[0].lineItems[0].description, 'Beta Widget')
    assert.equal(forbiddenCreate.status, 403)
  })
})

describe('purchase order workflow and concurrency', () => {
  it('allows only one concurrent transition using the same purchase-order version', async () => {
    const vendor = await createVendor()
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const created = await createRequest(agent, csrfToken, vendor.id, {}, 'concurrent-transition')
    const id = created.body.purchaseOrder._id
    const responses = await Promise.all([
      actionRequest(agent, csrfToken, id, 'submit', 0),
      actionRequest(agent, csrfToken, id, 'submit', 0),
    ])

    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409])
    const stored = await PurchaseOrder.findById(id)
    assert.equal(stored.status, 'submitted')
    assert.equal(stored.statusHistory.length, 2)
  })

  it('enforces explicit transitions, role gates, reasons and append-only status history', async () => {
    const vendor = await createVendor()
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const created = await createRequest(agent, csrfToken, vendor.id, {}, 'workflow-order')
    const id = created.body.purchaseOrder._id

    const draftDateChange = await agent
      .patch(`/api/v1/purchase-orders/${id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: 0, orderDate: '2027-03-10' })
    const submitted = await actionRequest(agent, csrfToken, id, 'submit', 0)
    assert.equal(draftDateChange.status, 400)
    assert.equal(submitted.status, 200)
    assert.equal(submitted.body.purchaseOrder.status, 'submitted')

    await User.updateOne({ email: 'admin@example.test' }, { role: 'procurement_manager' })
    const unauthorizedApproval = await actionRequest(agent, csrfToken, id, 'approve', 1)
    assert.equal(unauthorizedApproval.status, 403)
    await User.updateOne({ email: 'admin@example.test' }, { role: 'admin' })

    const rejected = await actionRequest(agent, csrfToken, id, 'reject', 1, { reason: 'Budget review' })
    assert.equal(rejected.status, 200)
    assert.equal(rejected.body.purchaseOrder.status, 'rejected')
    assert.equal(rejected.body.purchaseOrder.statusHistory[2].reason, 'Budget review')

    const rejectedDateChange = await agent
      .patch(`/api/v1/purchase-orders/${id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: 2, orderDate: '2027-03-10' })
    const deliveryDateChange = await agent
      .patch(`/api/v1/purchase-orders/${id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: 2, expectedDeliveryDate: '2026-03-25' })
    assert.equal(rejectedDateChange.status, 400)
    assert.equal(deliveryDateChange.status, 200)
    assert.equal(deliveryDateChange.body.purchaseOrder.orderDate, '2026-03-10T00:00:00.000Z')
    assert.equal(deliveryDateChange.body.purchaseOrder.expectedDeliveryDate, '2026-03-25T00:00:00.000Z')
    assert.match(deliveryDateChange.body.purchaseOrder.poNumber, /^PO-2026-/)

    const reopened = await actionRequest(agent, csrfToken, id, 'reopen', 3)
    assert.equal(reopened.status, 200)
    assert.equal(reopened.body.purchaseOrder.status, 'draft')
    assert.equal(reopened.body.purchaseOrder.statusHistory.length, 4)
    assert.equal(reopened.body.purchaseOrder.statusHistory[2].reason, 'Budget review')

    const resubmitted = await actionRequest(agent, csrfToken, id, 'submit', 4)
    const approved = await actionRequest(agent, csrfToken, id, 'approve', 5)
    const ordered = await actionRequest(agent, csrfToken, id, 'mark-ordered', 6)
    const received = await actionRequest(agent, csrfToken, id, 'receive', 7)
    const cancelled = await actionRequest(agent, csrfToken, id, 'cancel', 8, { reason: 'Too late' })

    assert.equal(resubmitted.body.purchaseOrder.status, 'submitted')
    assert.equal(approved.body.purchaseOrder.status, 'approved')
    assert.equal(ordered.body.purchaseOrder.status, 'ordered')
    assert.equal(received.body.purchaseOrder.status, 'received')
    assert.equal(cancelled.status, 409)
    assert.equal(received.body.purchaseOrder.statusHistory.length, 8)
  })

  it('allows only current-version edits in editable states and restricts manager cancellation to own orders', async () => {
    const vendor = await createVendor({ taxId: 'GST-ORIGINAL' })
    const replacementVendor = await createVendor({
      name: 'Replacement Procurement Supplies',
      email: 'replacement-vendor@example.test',
    })
    const { agent, csrfToken } = await loginAs('manager@example.test')
    const created = await createRequest(agent, csrfToken, vendor.id, {}, 'manager-order')
    const id = created.body.purchaseOrder._id
    await Vendor.updateOne(
      { _id: vendor._id },
      { name: 'Acme Renamed Supplies', taxId: 'GSTUPDATED' },
    )
    const update = await agent
      .patch(`/api/v1/purchase-orders/${id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: 0, notes: 'Updated while draft' })
    const changeVendor = await agent
      .patch(`/api/v1/purchase-orders/${id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: 1, vendorId: String(replacementVendor._id) })
    const stale = await agent
      .patch(`/api/v1/purchase-orders/${id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: 0, notes: 'Stale update' })
    const submitted = await actionRequest(agent, csrfToken, id, 'submit', 2)
    const editSubmitted = await agent
      .patch(`/api/v1/purchase-orders/${id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ version: 3, notes: 'Not editable after submit' })
    const cancelled = await actionRequest(
      agent,
      csrfToken,
      id,
      'cancel',
      3,
      { reason: 'Requester withdrew the order' },
    )

    const admin = await User.findOne({ email: 'admin@example.test' })
    const otherOwnerOrder = await purchaseOrderService.createPurchaseOrder(
      orderInput(vendor.id),
      admin._id,
      'admin-owned-order',
    )
    const forbiddenCancel = await actionRequest(
      agent,
      csrfToken,
      otherOwnerOrder.purchaseOrder._id,
      'cancel',
      0,
      { reason: 'Not manager-owned' },
    )

    assert.equal(update.status, 200)
    assert.equal(update.body.purchaseOrder.vendorSnapshot.name, vendor.name)
    assert.equal(update.body.purchaseOrder.vendorSnapshot.taxId, vendor.taxId)
    assert.equal(changeVendor.status, 200)
    assert.equal(changeVendor.body.purchaseOrder.vendor, String(replacementVendor._id))
    assert.equal(changeVendor.body.purchaseOrder.vendorSnapshot.name, replacementVendor.name)
    assert.equal(changeVendor.body.purchaseOrder.vendorSnapshot.taxId, replacementVendor.taxId)
    assert.equal(stale.status, 409)
    assert.equal(submitted.status, 200)
    assert.equal(editSubmitted.status, 409)
    assert.equal(cancelled.status, 200)
    assert.equal(cancelled.body.purchaseOrder.statusHistory.at(-1).reason, 'Requester withdrew the order')
    assert.equal(forbiddenCancel.status, 403)
  })
})
