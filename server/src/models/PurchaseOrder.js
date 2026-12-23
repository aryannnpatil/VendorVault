const mongoose = require('mongoose')

const MAX_LINE_ITEMS = 100
const MAX_QUANTITY = 10_000
const MAX_UNIT_PRICE_PAISE = 1_000_000_000
const MAX_TOTAL_PAISE = 1_000_000_000_000_000
const MAX_TAX_RATE_BPS = 10_000
const MAX_LINE_TOTAL_PAISE = MAX_QUANTITY * MAX_UNIT_PRICE_PAISE
const STATUSES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'ordered',
  'received',
  'cancelled',
]

function isIntegerInRange(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max
}

const lineItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true, minlength: 1, maxlength: 200 },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_QUANTITY,
      validate: (value) => isIntegerInRange(value, 1, MAX_QUANTITY),
    },
    unitPricePaise: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_UNIT_PRICE_PAISE,
      validate: (value) => isIntegerInRange(value, 0, MAX_UNIT_PRICE_PAISE),
    },
    lineTotalPaise: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_LINE_TOTAL_PAISE,
      validate: (value) => isIntegerInRange(value, 0, MAX_LINE_TOTAL_PAISE),
    },
  },
  { _id: false },
)

const vendorSnapshotSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    taxId: { type: String, trim: true, maxlength: 50 },
  },
  { _id: false },
)

const statusHistorySchema = new mongoose.Schema(
  {
    previousStatus: { type: String, enum: STATUSES, default: null },
    newStatus: { type: String, enum: STATUSES, required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    timestamp: { type: Date, required: true, default: Date.now },
    reason: { type: String, trim: true, maxlength: 500 },
  },
  { _id: false },
)

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, unique: true, immutable: true, trim: true },
    vendor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vendor',
      required: true,
      index: true,
    },
    vendorSnapshot: { type: vendorSnapshotSchema, required: true },
    lineItems: {
      type: [lineItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length >= 1 && items.length <= MAX_LINE_ITEMS,
        message: `Purchase orders must contain between 1 and ${MAX_LINE_ITEMS} line items`,
      },
    },
    subtotalPaise: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_TOTAL_PAISE,
      validate: (value) => isIntegerInRange(value, 0, MAX_TOTAL_PAISE),
    },
    taxRateBps: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_TAX_RATE_BPS,
      validate: (value) => isIntegerInRange(value, 0, MAX_TAX_RATE_BPS),
    },
    taxPaise: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_TOTAL_PAISE,
      validate: (value) => isIntegerInRange(value, 0, MAX_TOTAL_PAISE),
    },
    totalPaise: {
      type: Number,
      required: true,
      min: 0,
      max: MAX_TOTAL_PAISE,
      validate: (value) => isIntegerInRange(value, 0, MAX_TOTAL_PAISE),
    },
    currency: { type: String, enum: ['INR'], default: 'INR', immutable: true },
    orderDate: { type: Date, required: true },
    expectedDeliveryDate: {
      type: Date,
      validate: {
        validator(value) {
          return !value || !this.orderDate || value >= this.orderDate
        },
        message: 'Expected delivery date must be on or after the order date',
      },
    },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: STATUSES, default: 'draft', index: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    cancellationReason: { type: String, trim: true, maxlength: 500 },
    idempotencyKey: { type: String, required: true, trim: true, minlength: 1, maxlength: 128 },
    idempotencyPayloadHash: {
      type: String,
      required: true,
      match: /^[a-f0-9]{64}$/,
      immutable: true,
    },
    statusHistory: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true, optimisticConcurrency: true },
)

purchaseOrderSchema.index({ createdBy: 1, idempotencyKey: 1 }, { unique: true })
purchaseOrderSchema.index({ createdAt: -1, _id: -1 })
purchaseOrderSchema.index({ status: 1, createdAt: -1 })

const PurchaseOrder = mongoose.model('PurchaseOrder', purchaseOrderSchema)

module.exports = {
  MAX_LINE_ITEMS,
  MAX_LINE_TOTAL_PAISE,
  MAX_QUANTITY,
  MAX_TAX_RATE_BPS,
  MAX_TOTAL_PAISE,
  MAX_UNIT_PRICE_PAISE,
  PurchaseOrder,
  STATUSES,
}
