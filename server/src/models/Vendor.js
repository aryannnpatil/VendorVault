const mongoose = require('mongoose')

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String, required: true, trim: true, maxlength: 150 },
    line2: { type: String, trim: true, maxlength: 150 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    region: { type: String, required: true, trim: true, maxlength: 100 },
    postalCode: { type: String, required: true, trim: true, maxlength: 20 },
    country: { type: String, required: true, trim: true, maxlength: 100 },
  },
  { _id: false },
)

const vendorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    normalizedName: { type: String, required: true, select: false },
    contactPerson: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    address: { type: addressSchema, required: true },
    category: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    taxId: { type: String, trim: true, uppercase: true, maxlength: 50 },
    paymentTermsDays: { type: Number, required: true, min: 0, max: 365, validate: Number.isInteger },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    purchaseOrderWriteToken: {
      type: mongoose.Schema.Types.ObjectId,
      select: false,
    },
  },
  { timestamps: true },
)

vendorSchema.pre('validate', function setNormalizedName() {
  this.normalizedName = this.name
    ? this.name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
    : ''

  if (typeof this.taxId === 'string') {
    this.taxId = this.taxId.trim().toUpperCase().replace(/[\s-]+/g, '')
    if (!this.taxId) this.taxId = undefined
  }
})

vendorSchema.index({ taxId: 1 }, {
  unique: true,
  partialFilterExpression: { taxId: { $type: 'string' } },
})
vendorSchema.index({ category: 1 })
vendorSchema.index({ email: 1 })
vendorSchema.index({ normalizedName: 1 })
vendorSchema.index({
  name: 'text',
  contactPerson: 'text',
  category: 'text',
  taxId: 'text',
})

const Vendor = mongoose.model('Vendor', vendorSchema)

module.exports = Vendor
