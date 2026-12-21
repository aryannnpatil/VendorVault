const express = require('express')
const { rateLimit } = require('express-rate-limit')
const authenticate = require('../../middleware/authenticate')
const { csrfProtection, requireTrustedOrigin } = require('../../middleware/csrfProtection')
const { getCurrentUser, loginUser, logoutUser } = require('./authController')
const { loginValidation, rejectInvalidRequest } = require('./authValidation')

const router = express.Router()

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { status: 'error', message: 'Too many login attempts; try again later' },
})

router.post(
  '/login',
  requireTrustedOrigin,
  loginLimiter,
  loginValidation,
  rejectInvalidRequest,
  loginUser,
)
router.post('/logout', authenticate, csrfProtection, logoutUser)
router.get('/me', authenticate, getCurrentUser)

module.exports = router
