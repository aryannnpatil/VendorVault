const express = require('express')
const authenticate = require('../../middleware/authenticate')
const authorizeRoles = require('../../middleware/authorizeRoles')
const { csrfProtection } = require('../../middleware/csrfProtection')
const userController = require('./userController')
const {
  createUserValidation,
  listUsersValidation,
  rejectInvalidRequest,
  updateRoleValidation,
  updateStatusValidation,
  updateUserValidation,
} = require('./userValidation')

const router = express.Router()

router.use(authenticate, authorizeRoles('admin'))
router.get('/', listUsersValidation, rejectInvalidRequest, userController.listUsers)
router.post(
  '/',
  csrfProtection,
  createUserValidation,
  rejectInvalidRequest,
  userController.createUser,
)
router.patch(
  '/:id',
  csrfProtection,
  updateUserValidation,
  rejectInvalidRequest,
  userController.updateUserDetails,
)
router.patch(
  '/:id/role',
  csrfProtection,
  updateRoleValidation,
  rejectInvalidRequest,
  userController.changeUserRole,
)
router.patch(
  '/:id/status',
  csrfProtection,
  updateStatusValidation,
  rejectInvalidRequest,
  userController.updateUserStatus,
)

module.exports = router
