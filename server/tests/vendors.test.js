const { after, before, beforeEach, describe, it } = require('node:test')
const assert = require('node:assert/strict')
const request = require('supertest')
const Vendor = require('../src/models/Vendor')
const { User } = require('../src/models/User')
const { connectTestDatabase, disconnectTestDatabase, resetTestData } = require('./testDatabase')
const app = require('../src/app')

const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

before(connectTestDatabase)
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

function vendorInput(overrides = {}) {
  return {
    name: 'Northwind Supplies',
    contactPerson: 'Morgan Lee',
    email: 'morgan@northwind.example',
    phone: '+1 555 123 4567',
    address: {
      line1: '100 Market Street',
      city: 'Seattle',
      region: 'WA',
      postalCode: '98101',
      country: 'US',
    },
    category: 'Office Supplies',
    taxId: 'US-123 456',
    paymentTermsDays: 30,
    notes: 'Preferred office supplier',
    ...overrides,
  }
}

async function createVendor(agent, csrfToken, data = vendorInput()) {
  return agent
    .post('/api/v1/vendors')
    .set('Origin', clientOrigin)
    .set('X-CSRF-Token', csrfToken)
    .send(data)
}

describe('vendor management endpoints', () => {
  it('allows admins and procurement managers to create vendors while viewers cannot', async () => {
    const manager = await loginAs('manager@example.test')
    const created = await createVendor(manager.agent, manager.csrfToken)

    assert.equal(created.status, 201)
    assert.equal(created.body.vendor.name, 'Northwind Supplies')
    assert.equal(created.body.vendor.taxId, 'US123456')
    assert.equal('normalizedName' in created.body.vendor, false)

    const admin = await loginAs('admin@example.test')
    const adminCreated = await createVendor(
      admin.agent,
      admin.csrfToken,
      vendorInput({ name: 'Admin Vendor', email: 'admin-vendor@example.test', taxId: undefined }),
    )
    assert.equal(adminCreated.status, 201)

    await User.updateOne({ email: 'manager@example.test' }, { role: 'viewer' })
    const forbidden = await createVendor(manager.agent, manager.csrfToken)
    assert.equal(forbidden.status, 403)

    const unauthenticated = await request(app).get('/api/v1/vendors')
    assert.equal(unauthenticated.status, 401)
  })

  it('requires CSRF protection for vendor creation', async () => {
    const { agent } = await loginAs('admin@example.test')
    const response = await agent
      .post('/api/v1/vendors')
      .set('Origin', clientOrigin)
      .send(vendorInput())

    assert.equal(response.status, 403)
    assert.equal(await Vendor.countDocuments(), 0)
  })

  it('validates required fields, email, payment terms, and unsupported fields', async () => {
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const invalid = await createVendor(
      agent,
      csrfToken,
      vendorInput({ email: 'not-an-email', paymentTermsDays: 400, role: 'admin' }),
    )
    const missingAddress = await createVendor(
      agent,
      csrfToken,
      vendorInput({ address: { line1: 'Incomplete' } }),
    )

    assert.equal(invalid.status, 400)
    assert.equal(missingAddress.status, 400)
    assert.equal(await Vendor.countDocuments(), 0)
  })

  it('rejects duplicate normalized tax identifiers on create and update', async () => {
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const first = await createVendor(agent, csrfToken)
    const second = await createVendor(
      agent,
      csrfToken,
      vendorInput({
        name: 'Different Supplier',
        email: 'different@example.test',
        taxId: 'SECOND-789',
      }),
    )
    const updateConflict = await agent
      .patch(`/api/v1/vendors/${second.body.vendor._id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ taxId: ' US-123 456 ' })

    assert.equal(first.status, 201)
    assert.equal(second.status, 201)
    assert.equal(updateConflict.status, 409)
  })

  it('lists vendors with text search, filters, stable sorting, and pagination', async () => {
    const first = await Vendor.create(vendorInput({
      name: 'Northwind Alpha',
      email: 'alpha@example.test',
      taxId: 'TAXALPHA',
      category: 'Technology',
    }))
    await Vendor.create(vendorInput({
      name: 'Northwind Beta',
      email: 'beta@example.test',
      taxId: 'TAXBETA',
      category: 'Technology',
    }))
    await Vendor.create(vendorInput({
      name: 'Southwind Supply',
      email: 'south@example.test',
      taxId: 'TAXSOUTH',
      category: 'Technology',
      status: 'inactive',
    }))
    await Vendor.create(vendorInput({
      name: 'Northwind Office',
      email: 'office@example.test',
      taxId: 'TAXOFFICE',
      category: 'Office',
    }))

    const { agent } = await loginAs('viewer@example.test')
    const response = await agent.get(
      '/api/v1/vendors?search=Northwind&category=Technology&status=active&sortBy=name&sortOrder=asc&page=1&limit=1',
    )

    assert.equal(response.status, 200)
    assert.equal(response.body.vendors.length, 1)
    assert.equal(response.body.vendors[0]._id, first.id)
    assert.deepEqual(response.body.pagination, { page: 1, limit: 1, total: 2, pages: 2 })

    const secondPage = await agent.get(
      '/api/v1/vendors?search=Northwind&category=Technology&status=active&sortBy=name&sortOrder=asc&page=2&limit=1',
    )
    assert.equal(secondPage.body.vendors.length, 1)
    assert.notEqual(secondPage.body.vendors[0]._id, first.id)
  })

  it('updates allowlisted fields and rejects unsupported updates', async () => {
    const { agent, csrfToken } = await loginAs('manager@example.test')
    const created = await createVendor(agent, csrfToken)
    const updated = await agent
      .patch(`/api/v1/vendors/${created.body.vendor._id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Northwind Updated', paymentTermsDays: 45 })
    const invalid = await agent
      .patch(`/api/v1/vendors/${created.body.vendor._id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'inactive' })

    assert.equal(updated.status, 200)
    assert.equal(updated.body.vendor.name, 'Northwind Updated')
    assert.equal(updated.body.vendor.paymentTermsDays, 45)
    assert.equal(invalid.status, 400)
  })

  it('soft-deactivates and reactivates vendors without deleting their records', async () => {
    const { agent, csrfToken } = await loginAs('admin@example.test')
    const created = await createVendor(agent, csrfToken)
    const id = created.body.vendor._id
    const deactivated = await agent
      .patch(`/api/v1/vendors/${id}/status`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'inactive' })
    const defaultList = await agent.get('/api/v1/vendors')
    const inactiveList = await agent.get('/api/v1/vendors?status=inactive')
    const detail = await agent.get(`/api/v1/vendors/${id}`)
    const reactivated = await agent
      .patch(`/api/v1/vendors/${id}/status`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'active' })

    assert.equal(deactivated.status, 200)
    assert.equal(deactivated.body.vendor.status, 'inactive')
    assert.equal(defaultList.body.pagination.total, 0)
    assert.equal(inactiveList.body.pagination.total, 1)
    assert.equal(detail.body.vendor.status, 'inactive')
    assert.equal(reactivated.body.vendor.status, 'active')
    assert.equal(await Vendor.countDocuments({ _id: id }), 1)
  })

  it('allows viewers to read vendor details but denies their update and status changes', async () => {
    const { agent: manager, csrfToken } = await loginAs('manager@example.test')
    const created = await createVendor(manager, csrfToken)
    await User.updateOne({ email: 'manager@example.test' }, { role: 'viewer' })
    const detail = await manager.get(`/api/v1/vendors/${created.body.vendor._id}`)
    const update = await manager
      .patch(`/api/v1/vendors/${created.body.vendor._id}`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ name: 'Unauthorized Update' })
    const status = await manager
      .patch(`/api/v1/vendors/${created.body.vendor._id}/status`)
      .set('Origin', clientOrigin)
      .set('X-CSRF-Token', csrfToken)
      .send({ status: 'inactive' })

    assert.equal(detail.status, 200)
    assert.equal(update.status, 403)
    assert.equal(status.status, 403)
  })
})
