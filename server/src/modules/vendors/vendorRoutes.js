const express = require('express')
const authenticate = require('../../middleware/authenticate')
const authorizeRoles = require('../../middleware/authorizeRoles')
const { csrfProtection } = require('../../middleware/csrfProtection')
const vendorController = require('./vendorController')
const {
  createVendorValidation,
  listVendorsValidation,
  rejectInvalidRequest,
  updateVendorStatusValidation,
  updateVendorValidation,
  vendorIdValidation,
} = require('./vendorValidation')

const router = express.Router()
const canManageVendors = authorizeRoles('admin', 'procurement_manager')

router.use(authenticate)
router.get('/', listVendorsValidation, rejectInvalidRequest, vendorController.listVendors)
router.get('/:id', vendorIdValidation, rejectInvalidRequest, vendorController.getVendor)
router.post(
  '/',
  canManageVendors,
  csrfProtection,
  createVendorValidation,
  rejectInvalidRequest,
  vendorController.createVendor,
)
router.patch(
  '/:id/status',
  canManageVendors,
  csrfProtection,
  updateVendorStatusValidation,
  rejectInvalidRequest,
  vendorController.updateVendorStatus,
)
router.patch(
  '/:id',
  canManageVendors,
  csrfProtection,
  updateVendorValidation,
  rejectInvalidRequest,
  vendorController.updateVendor,
)

module.exports = router
