const express = require('express')
const authenticate = require('../../middleware/authenticate')
const authorizeRoles = require('../../middleware/authorizeRoles')
const { csrfProtection } = require('../../middleware/csrfProtection')
const purchaseOrderController = require('./purchaseOrderController')
const {
  createPurchaseOrderValidation,
  listPurchaseOrdersValidation,
  purchaseOrderIdValidation,
  rejectInvalidRequest,
  transitionValidation,
  updatePurchaseOrderValidation,
} = require('./purchaseOrderValidation')

const router = express.Router()
const canManagePurchaseOrders = authorizeRoles('admin', 'procurement_manager')
const adminOnly = authorizeRoles('admin')

router.use(authenticate)

router.get(
  '/',
  listPurchaseOrdersValidation,
  rejectInvalidRequest,
  purchaseOrderController.listPurchaseOrders,
)
router.post(
  '/',
  canManagePurchaseOrders,
  csrfProtection,
  createPurchaseOrderValidation,
  rejectInvalidRequest,
  purchaseOrderController.createPurchaseOrder,
)
router.get(
  '/:id',
  purchaseOrderIdValidation,
  rejectInvalidRequest,
  purchaseOrderController.getPurchaseOrder,
)
router.patch(
  '/:id',
  canManagePurchaseOrders,
  csrfProtection,
  updatePurchaseOrderValidation,
  rejectInvalidRequest,
  purchaseOrderController.updatePurchaseOrder,
)
router.post(
  '/:id/submit',
  canManagePurchaseOrders,
  csrfProtection,
  transitionValidation(),
  rejectInvalidRequest,
  purchaseOrderController.submitPurchaseOrder,
)
router.post(
  '/:id/approve',
  adminOnly,
  csrfProtection,
  transitionValidation(),
  rejectInvalidRequest,
  purchaseOrderController.approvePurchaseOrder,
)
router.post(
  '/:id/reject',
  adminOnly,
  csrfProtection,
  transitionValidation({ requireReason: true }),
  rejectInvalidRequest,
  purchaseOrderController.rejectPurchaseOrder,
)
router.post(
  '/:id/reopen',
  canManagePurchaseOrders,
  csrfProtection,
  transitionValidation(),
  rejectInvalidRequest,
  purchaseOrderController.reopenPurchaseOrder,
)
router.post(
  '/:id/mark-ordered',
  canManagePurchaseOrders,
  csrfProtection,
  transitionValidation(),
  rejectInvalidRequest,
  purchaseOrderController.markPurchaseOrderOrdered,
)
router.post(
  '/:id/receive',
  canManagePurchaseOrders,
  csrfProtection,
  transitionValidation(),
  rejectInvalidRequest,
  purchaseOrderController.receivePurchaseOrder,
)
router.post(
  '/:id/cancel',
  canManagePurchaseOrders,
  csrfProtection,
  transitionValidation({ requireReason: true }),
  rejectInvalidRequest,
  purchaseOrderController.cancelPurchaseOrder,
)

module.exports = router
