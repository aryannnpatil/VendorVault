const Vendor = require('../../models/Vendor')

const sortFields = {
  name: 'normalizedName',
  category: 'category',
  email: 'email',
  status: 'status',
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
}

function createHttpError(statusCode, message) {
  const error = new Error(message)
  error.statusCode = statusCode
  return error
}

function toVendorResponse(vendor) {
  const result = vendor.toObject()
  delete result.normalizedName
  return result
}

async function createVendor(data) {
  const vendor = await Vendor.create(data)
  return toVendorResponse(vendor)
}

async function listVendors(options) {
  const page = Number(options.page) || 1
  const limit = Number(options.limit) || 20
  const filter = { status: options.status || 'active' }

  if (options.category) filter.category = options.category
  if (options.search) filter.$text = { $search: options.search }

  const sortBy = sortFields[options.sortBy] || 'createdAt'
  const direction = options.sortOrder === 'asc' ? 1 : -1
  const sort = options.search
    ? { score: { $meta: 'textScore' }, [sortBy]: direction, _id: direction }
    : { [sortBy]: direction, _id: direction }
  const projection = options.search ? { score: { $meta: 'textScore' } } : undefined

  const [vendors, total] = await Promise.all([
    Vendor.find(filter, projection).sort(sort).skip((page - 1) * limit).limit(limit),
    Vendor.countDocuments(filter),
  ])

  return {
    vendors: vendors.map(toVendorResponse),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  }
}

async function getVendorById(id) {
  const vendor = await Vendor.findById(id)
  if (!vendor) throw createHttpError(404, 'Vendor not found')
  return toVendorResponse(vendor)
}

async function updateVendor(id, changes) {
  const vendor = await Vendor.findById(id)
  if (!vendor) throw createHttpError(404, 'Vendor not found')

  Object.assign(vendor, changes)
  await vendor.save()
  return toVendorResponse(vendor)
}

async function updateVendorStatus(id, status) {
  const vendor = await Vendor.findOneAndUpdate(
    { _id: id },
    { $set: { status } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!vendor) throw createHttpError(404, 'Vendor not found')

  return toVendorResponse(vendor)
}

module.exports = {
  createVendor,
  getVendorById,
  listVendors,
  updateVendor,
  updateVendorStatus,
}
