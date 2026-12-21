const { body, param, query, validationResult } = require('express-validator')
const { USER_ROLES } = require('../../models/User')

const createUserValidation = [
  body('name').isString().trim().isLength({ min: 2, max: 100 }),
  body('email').trim().isEmail().customSanitizer((email) => email.toLowerCase()),
  body('password').isString().isLength({ min: 12, max: 128 }),
  body('role').isIn(USER_ROLES),
]

const listUsersValidation = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
]

const userIdValidation = [param('id').isMongoId()]
const updateUserValidation = [
  ...userIdValidation,
  body().custom((value) => {
    const allowedFields = ['name', 'email']
    const keys = Object.keys(value || {})
    if (!keys.length || keys.some((key) => !allowedFields.includes(key))) {
      throw new Error('Only name and email may be updated')
    }
    return true
  }),
  body('name').optional().isString().trim().isLength({ min: 2, max: 100 }),
  body('email')
    .optional()
    .trim()
    .isEmail()
    .customSanitizer((email) => email.toLowerCase()),
]

const updateRoleValidation = [
  ...userIdValidation,
  body('role').isIn(USER_ROLES),
]

const updateStatusValidation = [
  ...userIdValidation,
  body('isActive').isBoolean().toBoolean(),
]

function rejectInvalidRequest(req, res, next) {
  const errors = validationResult(req)

  if (!errors.isEmpty()) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid request',
      errors: errors.array().map(({ path, msg }) => ({ field: path, message: msg })),
    })
  }

  next()
}

module.exports = {
  createUserValidation,
  listUsersValidation,
  rejectInvalidRequest,
  updateRoleValidation,
  updateStatusValidation,
  updateUserValidation,
}
