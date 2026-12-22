const { createHash } = require('node:crypto')
const mongoose = require('mongoose')
const PurchaseOrderCounter = require('../../models/PurchaseOrderCounter')
const {
  MAX_LINE_ITEMS,
  MAX_LINE_TOTAL_PAISE,
  MAX_QUANTITY,
  MAX_TAX_RATE_BPS,
  MAX_TOTAL_PAISE,
  MAX_UNIT_PRICE_PAISE,
  PurchaseOrder,
  STATUSES,
} = require('../../models/PurchaseOrder')
const Vendor = require('../../models/Vendor')

const editableStatuses = ['draft', 'rejected']
const sortFields = {
  poNumber: 'poNumber',
  orderDate: 'orderDate',
  status: 'status',
  totalPaise: 'totalPaise',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
}
const allowedTransitions = {
  submit: { from: 'draft', to: 'submitted', roles: ['admin', 'procurement_manager'] },
  approve: { from: 'submitted', to: 'approved', roles: ['admin'] },
  reject: { from: 'submitted', to: 'rejected', roles: ['admin'] },
  reopen: { from: 'rejected', to: 'draft', roles: ['admin', 'procurement_manager'] },
  'mark-ordered': { from: 'approved', to: 'ordered', roles: ['admin', 'procurement_manager'] },
  receive: { from: 'ordered', to: 'received', roles: ['admin', 'procurement_manager'] },
}

function createHttpError(statusCode, message) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

function normalizeText(value) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ')
}

function parseUtcDate(value, fieldName) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw createHttpError(400, `${fieldName} must use YYYY-MM-DD format`)
  }

  const date = new Date(`${value}T00:00:00.000Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw createHttpError(400, `${fieldName} must be a valid calendar date`)
  }

  return date
}

function formatUtcDate(date) {
  return date.toISOString().slice(0, 10)
}

function normalizeLineItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_LINE_ITEMS) {
    throw createHttpError(400, `Purchase orders must contain between 1 and ${MAX_LINE_ITEMS} line items`)
  }

  return items.map(({ description, quantity, unitPricePaise }) => {
    if (typeof description !== 'string') {
      throw createHttpError(400, 'Line item description is required')
    }

    return {
      description: normalizeText(description),
      quantity,
      unitPricePaise,
    }
  })
}

function calculateTotals(lineItems, taxRateBps) {
  if (!Number.isSafeInteger(taxRateBps) || taxRateBps < 0 || taxRateBps > MAX_TAX_RATE_BPS) {
    throw createHttpError(400, `Tax rate must be an integer from 0 to ${MAX_TAX_RATE_BPS} basis points`)
  }

  let subtotalPaise = 0
  const calculatedItems = lineItems.map((item) => {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) {
      throw createHttpError(400, `Quantity must be an integer from 1 to ${MAX_QUANTITY}`)
    }
    if (
      !Number.isSafeInteger(item.unitPricePaise) ||
      item.unitPricePaise < 0 ||
      item.unitPricePaise > MAX_UNIT_PRICE_PAISE
    ) {
      throw createHttpError(400, `Unit price must be an integer from 0 to ${MAX_UNIT_PRICE_PAISE} paise`)
    }

    const lineTotalPaise = item.quantity * item.unitPricePaise
    if (!Number.isSafeInteger(lineTotalPaise) || lineTotalPaise > MAX_LINE_TOTAL_PAISE) {
      throw createHttpError(400, 'Line total exceeds the supported safe amount')
    }
    subtotalPaise += lineTotalPaise
    if (!Number.isSafeInteger(subtotalPaise) || subtotalPaise > MAX_TOTAL_PAISE) {
      throw createHttpError(400, 'Purchase order subtotal exceeds the supported maximum')
    }

    return { ...item, lineTotalPaise }
  })

  const quotient = Math.floor(subtotalPaise / 10_000)
  const remainder = subtotalPaise % 10_000
  const taxPaise = quotient * taxRateBps + Math.floor((remainder * taxRateBps + 5_000) / 10_000)
  const totalPaise = subtotalPaise + taxPaise
  if (
    !Number.isSafeInteger(taxPaise) ||
    !Number.isSafeInteger(totalPaise) ||
    totalPaise > MAX_TOTAL_PAISE
  ) {
    throw createHttpError(400, 'Purchase order total exceeds the supported maximum')
  }

  return { lineItems: calculatedItems, subtotalPaise, taxPaise, totalPaise, taxRateBps }
}

function normalizeCreatePayload(input) {
  const orderDate = input.orderDate
    ? parseUtcDate(input.orderDate, 'Order date')
    : parseUtcDate(new Date().toISOString().slice(0, 10), 'Order date')
  const expectedDeliveryDate = input.expectedDeliveryDate
    ? parseUtcDate(input.expectedDeliveryDate, 'Expected delivery date')
    : null

  if (expectedDeliveryDate && expectedDeliveryDate < orderDate) {
    throw createHttpError(400, 'Expected delivery date must be on or after the order date')
  }

  const vendorId = String(input.vendorId)
  if (!mongoose.isValidObjectId(vendorId)) {
    throw createHttpError(400, 'A valid vendor is required')
  }

  return {
    vendorId,
    lineItems: normalizeLineItems(input.lineItems),
    taxRateBps: input.taxRateBps === undefined ? 0 : input.taxRateBps,
    orderDate,
    expectedDeliveryDate,
    notes: input.notes === undefined ? '' : normalizeText(input.notes),
  }
}

function canonicalPayload(payload) {
  return JSON.stringify({
    vendorId: payload.vendorId.toLowerCase(),
    orderDate: formatUtcDate(payload.orderDate),
    expectedDeliveryDate: payload.expectedDeliveryDate
      ? formatUtcDate(payload.expectedDeliveryDate)
      : null,
    lineItems: payload.lineItems.map(({ description, quantity, unitPricePaise }) => ({
      description,
      quantity,
      unitPricePaise,
    })),
    taxRateBps: payload.taxRateBps,
    notes: payload.notes,
    currency: 'INR',
  })
}

function hashPayload(payload) {
  return createHash('sha256').update(canonicalPayload(payload)).digest('hex')
}

function toPurchaseOrderResponse(order) {
  const result = order.toObject()
  delete result.idempotencyKey
  delete result.idempotencyPayloadHash
  return result
}

async function lockActiveVendor(vendorId, session) {
  const vendor = await Vendor.findOneAndUpdate(
    { _id: vendorId, status: 'active' },
    { $set: { purchaseOrderWriteToken: new mongoose.Types.ObjectId() } },
    { session, returnDocument: 'after', runValidators: true, timestamps: false },
  )
  if (!vendor) {
    const existingVendor = await Vendor.findById(vendorId).session(session).select('_id')
    if (!existingVendor) throw createHttpError(404, 'Vendor not found')
    throw createHttpError(409, 'Inactive vendors cannot be selected for purchase orders')
  }
  return { name: vendor.name, taxId: vendor.taxId }
}

async function createPurchaseOrder(input, actorId, idempotencyKey) {
  if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    throw createHttpError(400, 'Idempotency-Key header is required')
  }
  const key = idempotencyKey.trim()
  if (key.length > 128) throw createHttpError(400, 'Idempotency-Key must not exceed 128 characters')

  const payload = normalizeCreatePayload(input)
  const payloadHash = hashPayload(payload)
  const identity = { createdBy: actorId, idempotencyKey: key }

  const existing = await PurchaseOrder.findOne(identity)
  if (existing) {
    if (existing.idempotencyPayloadHash !== payloadHash) {
      throw createHttpError(409, 'Idempotency-Key was already used with a different request')
    }
    return { purchaseOrder: toPurchaseOrderResponse(existing), replayed: true }
  }

  const amounts = calculateTotals(payload.lineItems, payload.taxRateBps)
  const year = payload.orderDate.getUTCFullYear()
  const sequence = await PurchaseOrderCounter.allocateSequence(year)
  const poNumber = `PO-${String(year).padStart(4, '0')}-${String(sequence).padStart(6, '0')}`
  const session = await mongoose.startSession()
  let order
  let transactionError

  try {
    await session.withTransaction(async () => {
      order = null
      const vendorSnapshot = await lockActiveVendor(payload.vendorId, session)
      const [createdOrder] = await PurchaseOrder.create(
        [
          {
            poNumber,
            vendor: payload.vendorId,
            vendorSnapshot,
            ...amounts,
            currency: 'INR',
            orderDate: payload.orderDate,
            expectedDeliveryDate: payload.expectedDeliveryDate,
            notes: payload.notes,
            status: 'draft',
            createdBy: actorId,
            idempotencyKey: key,
            idempotencyPayloadHash: payloadHash,
            statusHistory: [{
              previousStatus: null,
              newStatus: 'draft',
              actor: actorId,
              timestamp: new Date(),
            }],
          },
        ],
        { session },
      )
      order = createdOrder
    })
  } catch (error) {
    transactionError = error
  } finally {
    await session.endSession()
  }

  if (transactionError) {
    if (transactionError.code !== 11000) throw transactionError

    const raced = await PurchaseOrder.findOne(identity)
    if (!raced) throw transactionError
    if (raced.idempotencyPayloadHash !== payloadHash) {
      throw createHttpError(409, 'Idempotency-Key was already used with a different request')
    }
    return { purchaseOrder: toPurchaseOrderResponse(raced), replayed: true }
  }
  if (!order) throw new Error('Purchase-order transaction completed without creating an order')
  return { purchaseOrder: toPurchaseOrderResponse(order), replayed: false }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function listPurchaseOrders(options) {
  const page = Number(options.page) || 1
  const limit = Number(options.limit) || 20
  const filter = {}

  if (options.status) filter.status = options.status
  if (options.vendorId) filter.vendor = options.vendorId
  if (options.createdBy) filter.createdBy = options.createdBy
  if (options.fromDate || options.toDate) {
    filter.orderDate = {}
    if (options.fromDate) filter.orderDate.$gte = parseUtcDate(options.fromDate, 'From date')
    if (options.toDate) {
      const end = parseUtcDate(options.toDate, 'To date')
      end.setUTCDate(end.getUTCDate() + 1)
      filter.orderDate.$lt = end
    }
  }
  if (options.search) {
    const search = new RegExp(escapeRegex(options.search.trim()), 'i')
    filter.$or = [
      { poNumber: search },
      { 'vendorSnapshot.name': search },
      { 'lineItems.description': search },
    ]
  }

  const sortBy = sortFields[options.sortBy] || 'createdAt'
  const direction = options.sortOrder === 'asc' ? 1 : -1
  const [purchaseOrders, total] = await Promise.all([
    PurchaseOrder.find(filter)
      .sort({ [sortBy]: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit),
    PurchaseOrder.countDocuments(filter),
  ])

  return {
    purchaseOrders: purchaseOrders.map(toPurchaseOrderResponse),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  }
}

async function getPurchaseOrderById(id) {
  const order = await PurchaseOrder.findById(id)
  if (!order) throw createHttpError(404, 'Purchase order not found')
  return toPurchaseOrderResponse(order)
}

async function updatePurchaseOrder(id, expectedVersion, changes, actorId) {
  if (Object.hasOwn(changes, 'orderDate')) {
    throw createHttpError(400, 'Order date cannot be changed after creation')
  }
  const current = await PurchaseOrder.findById(id)
  if (!current) throw createHttpError(404, 'Purchase order not found')
  if (!editableStatuses.includes(current.status)) {
    throw createHttpError(409, 'Purchase orders can only be edited while draft or rejected')
  }
  if (current.__v !== expectedVersion) {
    throw createHttpError(409, 'Purchase order was changed by another request; reload and retry')
  }

  const currentVendorId = String(current.vendor).toLowerCase()
  const vendorId = String(changes.vendorId || current.vendor).toLowerCase()
  const vendorChanged = vendorId !== currentVendorId
  let vendorSnapshot = current.vendorSnapshot
  const lineItems = changes.lineItems || current.lineItems.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPricePaise: item.unitPricePaise,
  }))
  const taxRateBps = changes.taxRateBps === undefined ? current.taxRateBps : changes.taxRateBps
  const orderDate = current.orderDate
  const expectedDeliveryDate = Object.hasOwn(changes, 'expectedDeliveryDate')
    ? (changes.expectedDeliveryDate
      ? parseUtcDate(changes.expectedDeliveryDate, 'Expected delivery date')
      : null)
    : current.expectedDeliveryDate
  if (expectedDeliveryDate && expectedDeliveryDate < orderDate) {
    throw createHttpError(400, 'Expected delivery date must be on or after the order date')
  }

  const amounts = calculateTotals(normalizeLineItems(lineItems), taxRateBps)
  const set = {
    vendor: vendorId,
    vendorSnapshot,
    ...amounts,
    orderDate,
    expectedDeliveryDate,
  }
  if (Object.hasOwn(changes, 'notes')) set.notes = normalizeText(changes.notes)

  let updated
  if (vendorChanged) {
    const session = await mongoose.startSession()
    try {
      await session.withTransaction(async () => {
        updated = null
        vendorSnapshot = await lockActiveVendor(vendorId, session)
        updated = await PurchaseOrder.findOneAndUpdate(
          { _id: id, __v: expectedVersion, status: { $in: editableStatuses } },
          { $set: { ...set, vendor: vendorId, vendorSnapshot }, $inc: { __v: 1 } },
          { session, returnDocument: 'after', runValidators: true },
        )
        if (!updated) {
          throw createHttpError(409, 'Purchase order was changed by another request; reload and retry')
        }
      })
    } finally {
      await session.endSession()
    }
  } else {
    updated = await PurchaseOrder.findOneAndUpdate(
      { _id: id, __v: expectedVersion, status: { $in: editableStatuses } },
      { $set: set, $inc: { __v: 1 } },
      { returnDocument: 'after', runValidators: true },
    )
  }
  if (!updated) {
    throw createHttpError(409, 'Purchase order was changed by another request; reload and retry')
  }
  return toPurchaseOrderResponse(updated)
}

async function applyTransition(id, action, actor, expectedVersion, reason) {
  const transition = allowedTransitions[action]
  if (!transition || !transition.roles.includes(actor.role)) {
    throw createHttpError(403, 'You are not allowed to perform this purchase-order action')
  }

  const current = await PurchaseOrder.findById(id)
  if (!current) throw createHttpError(404, 'Purchase order not found')
  if (current.__v !== expectedVersion || current.status !== transition.from) {
    throw createHttpError(409, 'Purchase order status or version changed; reload and retry')
  }

  const update = {
    $set: { status: transition.to },
    $push: {
      statusHistory: {
        previousStatus: transition.from,
        newStatus: transition.to,
        actor: actor._id,
        timestamp: new Date(),
        ...(reason ? { reason: normalizeText(reason) } : {}),
      },
    },
    $inc: { __v: 1 },
  }
  if (action === 'approve') update.$set.approvedBy = actor._id
  if (action === 'reject') {
    update.$set.rejectedBy = actor._id
    update.$set.rejectionReason = normalizeText(reason)
  }
  if (action === 'reopen') {
    update.$set.rejectedBy = null
    update.$set.rejectionReason = null
  }

  const updated = await PurchaseOrder.findOneAndUpdate(
    { _id: id, __v: expectedVersion, status: transition.from },
    update,
    { returnDocument: 'after', runValidators: true },
  )
  if (!updated) {
    throw createHttpError(409, 'Purchase order status or version changed; reload and retry')
  }
  return toPurchaseOrderResponse(updated)
}

async function cancelPurchaseOrder(id, actor, expectedVersion, reason) {
  if (!['admin', 'procurement_manager'].includes(actor.role)) {
    throw createHttpError(403, 'You are not allowed to cancel purchase orders')
  }

  const current = await PurchaseOrder.findById(id)
  if (!current) throw createHttpError(404, 'Purchase order not found')
  const eligibleStatuses = actor.role === 'admin'
    ? ['draft', 'submitted', 'approved']
    : ['draft', 'submitted']
  if (actor.role === 'procurement_manager' && String(current.createdBy) !== String(actor._id)) {
    throw createHttpError(403, 'Procurement managers may cancel only their own eligible orders')
  }
  if (!eligibleStatuses.includes(current.status) || current.__v !== expectedVersion) {
    throw createHttpError(409, 'Purchase order cannot be cancelled in its current state; reload and retry')
  }

  const updated = await PurchaseOrder.findOneAndUpdate(
    { _id: id, __v: expectedVersion, status: current.status },
    {
      $set: {
        status: 'cancelled',
        cancelledBy: actor._id,
        cancellationReason: normalizeText(reason),
      },
      $push: {
        statusHistory: {
          previousStatus: current.status,
          newStatus: 'cancelled',
          actor: actor._id,
          timestamp: new Date(),
          reason: normalizeText(reason),
        },
      },
      $inc: { __v: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  )
  if (!updated) {
    throw createHttpError(409, 'Purchase order status or version changed; reload and retry')
  }
  return toPurchaseOrderResponse(updated)
}

function validateListFilters(options) {
  if (options.fromDate && options.toDate && options.fromDate > options.toDate) {
    throw createHttpError(400, 'From date must be on or before to date')
  }
}

module.exports = {
  applyTransition,
  calculateTotals,
  cancelPurchaseOrder,
  createPurchaseOrder,
  getPurchaseOrderById,
  hashPayload,
  listPurchaseOrders,
  normalizeCreatePayload,
  validateListFilters,
  updatePurchaseOrder,
}
