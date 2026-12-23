const vendorService = require('./vendorService')

function handleAsync(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next)
  }
}

const createVendor = handleAsync(async (req, res) => {
  const vendor = await vendorService.createVendor(req.body)
  res.status(201).json({ status: 'ok', vendor })
})

const listVendors = handleAsync(async (req, res) => {
  const result = await vendorService.listVendors(req.query)
  res.json({ status: 'ok', ...result })
})

const getVendor = handleAsync(async (req, res) => {
  const vendor = await vendorService.getVendorById(req.params.id)
  res.json({ status: 'ok', vendor })
})

const updateVendor = handleAsync(async (req, res) => {
  const vendor = await vendorService.updateVendor(req.params.id, req.body)
  res.json({ status: 'ok', vendor })
})

const updateVendorStatus = handleAsync(async (req, res) => {
  const vendor = await vendorService.updateVendorStatus(req.params.id, req.body.status)
  res.json({ status: 'ok', vendor })
})

module.exports = { createVendor, getVendor, listVendors, updateVendor, updateVendorStatus }
