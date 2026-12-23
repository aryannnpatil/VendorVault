const { body, validationResult } = require('express-validator')

const loginValidation = [
  body('email')
    .trim()
    .isEmail()
    .withMessage('Enter a valid email address')
    .customSanitizer((email) => email.toLowerCase()),
  body('password')
    .isString()
    .withMessage('Password is required')
    .bail()
    .isLength({ min: 1, max: 128 })
    .withMessage('Password must be between 1 and 128 characters'),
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

module.exports = { loginValidation, rejectInvalidRequest }
