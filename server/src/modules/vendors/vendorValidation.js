const { body, param, query, validationResult } = require('express-validator')

const vendorFields = [
  'name',
  'contactPerson',
  'email',
  'phone',
  'address',
  'category',
  'taxId',
  'paymentTermsDays',
  'notes',
]

const addressFields = ['line1', 'line2', 'city', 'region', 'postalCode', 'country']

function rejectUnknownFields(allowedFields) {
  return body().custom((value) => {
    const keys = Object.keys(value || {})
    if (keys.some((key) => !allowedFields.includes(key))) {
      throw new Error('Request contains unsupported fields')
    }
    return true
  })
}

function validateAddress(required) {
  const validators = [
    body('address')
      .if((value) => required || value !== undefined)
      .isObject()
      .custom((address) => {
        if (!required && address === undefined) return true

        const requiredFields = ['line1', 'city', 'region', 'postalCode', 'country']
        if (requiredFields.some((field) => typeof address[field] !== 'string' || !address[field].trim())) {
          throw new Error('Address requires line1, city, region, postalCode, and country')
        }

        if (Object.keys(address).some((field) => !addressFields.includes(field))) {
          throw new Error('Address contains unsupported fields')
        }

        return true
      }),
  ]

  for (const field of addressFields) {
    const chain = body(`address.${field}`)
    if (!required || field === 'line2') chain.optional()
    if (field === 'line2') {
      validators.push(chain.isString().trim().isLength({ max: 150 }))
    } else {
      validators.push(
        chain
          .isString()
          .trim()
          .isLength({ min: 1, max: field === 'postalCode' ? 20 : 150 }),
      )
    }
  }

  return validators
}

function validateVendorFields(required) {
  const fields = [
    ['name', 2, 150],
    ['contactPerson', 2, 100],
    ['category', 2, 80],
  ]
  const validators = []

  for (const [field, min, max] of fields) {
    const chain = body(field)
    if (!required) chain.optional()
    validators.push(chain.isString().trim().isLength({ min, max }))
  }

  const email = body('email')
  if (!required) email.optional()
  validators.push(email.trim().isEmail().isLength({ max: 254 }))

  const phone = body('phone')
  if (!required) phone.optional()
  validators.push(phone.isString().trim().matches(/^\+?[0-9][0-9\s().-]{5,28}$/))

  const taxId = body('taxId')
  if (!required) taxId.optional({ nullable: true })
  validators.push(
    taxId
      .optional({ checkFalsy: true, nullable: true })
      .isString()
      .trim()
      .matches(/^[A-Za-z0-9][A-Za-z0-9./\s-]{0,49}$/)
      .customSanitizer((value) => value.toUpperCase().replace(/[\s-]+/g, '')),
  )

  const paymentTermsDays = body('paymentTermsDays')
  if (!required) paymentTermsDays.optional()
  validators.push(paymentTermsDays.isInt({ min: 0, max: 365 }).toInt())

  const notes = body('notes')
  if (!required) notes.optional()
  validators.push(notes.isString().trim().isLength({ max: 2000 }))

  validators.push(...validateAddress(required))
  return validators
}

const createVendorValidation = [rejectUnknownFields(vendorFields), ...validateVendorFields(true)]

const updateVendorValidation = [
  param('id').isMongoId(),
  body().custom((value) => {
    const keys = Object.keys(value || {})
    if (!keys.length || keys.some((key) => !vendorFields.includes(key))) {
      throw new Error('Provide only supported vendor fields')
    }
    return true
  }),
  ...validateVendorFields(false),
]

const vendorIdValidation = [param('id').isMongoId()]

const listVendorsValidation = [
  query().custom((value) => {
    const allowed = ['page', 'limit', 'search', 'status', 'category', 'sortBy', 'sortOrder']
    if (Object.keys(value || {}).some((key) => !allowed.includes(key))) {
      throw new Error('Unsupported list filter')
    }
    return true
  }),
  query('page').optional().isInt({ min: 1, max: 100000 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('search').optional().trim().isLength({ max: 100 }),
  query('status').optional().isIn(['active', 'inactive']),
  query('category').optional().trim().isLength({ min: 1, max: 80 }),
  query('sortBy')
    .optional()
    .isIn(['name', 'category', 'email', 'status', 'createdAt', 'updatedAt']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
]

const updateVendorStatusValidation = [
  param('id').isMongoId(),
  body().custom((value) => {
    if (!value || Object.keys(value).length !== 1 || !Object.hasOwn(value, 'status')) {
      throw new Error('Only status may be updated')
    }
    return true
  }),
  body('status').isIn(['active', 'inactive']),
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
  createVendorValidation,
  listVendorsValidation,
  rejectInvalidRequest,
  updateVendorStatusValidation,
  updateVendorValidation,
  vendorIdValidation,
}
