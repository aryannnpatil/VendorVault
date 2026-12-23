const { body, header, param, query, validationResult } = require('express-validator')
const { MAX_LINE_ITEMS, MAX_QUANTITY, MAX_TAX_RATE_BPS, MAX_UNIT_PRICE_PAISE, STATUSES } =
  require('../../models/PurchaseOrder')

const createFields = [
  'vendorId',
  'lineItems',
  'taxRateBps',
  'orderDate',
  'expectedDeliveryDate',
  'notes',
]
const editableFields = [...createFields.filter((field) => field !== 'orderDate'), 'version']
const lineItemFields = ['description', 'quantity', 'unitPricePaise']

function isUtcDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function rejectUnknownFields(allowedFields, message) {
  return body().custom((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Request body must be an object')
    }
    if (Object.keys(value).some((field) => !allowedFields.includes(field))) {
      throw new Error(message)
    }
    return true
  })
}

function validateLineItems(required) {
  const validators = [
    body('lineItems')
      .if((value) => required || value !== undefined)
      .isArray({ min: 1, max: MAX_LINE_ITEMS })
      .withMessage(`Provide between 1 and ${MAX_LINE_ITEMS} line items`),
    body('lineItems.*').custom((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('Each line item must be an object')
      }
      if (Object.keys(item).some((field) => !lineItemFields.includes(field))) {
        throw new Error('Line item contains unsupported fields')
      }
      return true
    }),
    body('lineItems.*.description')
      .isString()
      .trim()
      .isLength({ min: 1, max: 200 })
      .withMessage('Line item description must be between 1 and 200 characters'),
    body('lineItems.*.quantity')
      .isInt({ min: 1, max: MAX_QUANTITY })
      .toInt()
      .withMessage(`Quantity must be an integer from 1 to ${MAX_QUANTITY}`),
    body('lineItems.*.unitPricePaise')
      .isInt({ min: 0, max: MAX_UNIT_PRICE_PAISE })
      .toInt()
      .withMessage(`Unit price must be an integer from 0 to ${MAX_UNIT_PRICE_PAISE} paise`),
  ]

  if (!required) {
    validators.forEach((validator, index) => {
      if (index === 0) validator.optional()
    })
  }
  return validators
}

function validateBusinessFields(required) {
  const validators = [
    body('vendorId')
      .if((value) => required || value !== undefined)
      .isMongoId()
      .withMessage('A valid vendorId is required'),
    body('taxRateBps')
      .if((value) => required || value !== undefined)
      .isInt({ min: 0, max: MAX_TAX_RATE_BPS })
      .toInt()
      .withMessage(`Tax rate must be an integer from 0 to ${MAX_TAX_RATE_BPS} basis points`),
    ...(required
      ? [
          body('orderDate')
            .optional()
            .custom(isUtcDateOnly)
            .withMessage('Order date must be a valid YYYY-MM-DD date'),
        ]
      : []),
    body('expectedDeliveryDate')
      .optional({ nullable: true })
      .custom(isUtcDateOnly)
      .withMessage('Expected delivery date must be a valid YYYY-MM-DD date'),
    body('notes')
      .optional()
      .isString()
      .trim()
      .isLength({ max: 2000 })
      .withMessage('Notes must not exceed 2000 characters'),
    ...validateLineItems(required),
  ]

  if (!required) {
    validators[0].optional()
    validators[1].optional()
  }
  return validators
}

const createPurchaseOrderValidation = [
  rejectUnknownFields(createFields, 'Request contains unsupported fields'),
  header('idempotency-key')
    .trim()
    .isLength({ min: 1, max: 128 })
    .matches(/^[A-Za-z0-9._:-]+$/)
    .withMessage('A valid Idempotency-Key header is required'),
  ...validateBusinessFields(true),
]

const updatePurchaseOrderValidation = [
  param('id').isMongoId(),
  rejectUnknownFields(editableFields, 'Request contains unsupported fields'),
  body().custom((value) => {
    if (!Object.keys(value || {}).some((field) => field !== 'version')) {
      throw new Error('Provide at least one purchase-order field to update')
    }
    return true
  }),
  body('version')
    .isInt({ min: 0, max: Number.MAX_SAFE_INTEGER })
    .toInt()
    .withMessage('A valid version is required for updates'),
  ...validateBusinessFields(false),
]

const purchaseOrderIdValidation = [param('id').isMongoId()]

function transitionValidation({ requireReason = false } = {}) {
  return [
    param('id').isMongoId(),
    rejectUnknownFields(requireReason ? ['version', 'reason'] : ['version'], 'Request contains unsupported fields'),
    body('version')
      .isInt({ min: 0, max: Number.MAX_SAFE_INTEGER })
      .toInt()
      .withMessage('A valid version is required for this action'),
    body('reason')
      .if(() => requireReason)
      .isString()
      .trim()
      .isLength({ min: 1, max: 500 })
      .withMessage('A reason between 1 and 500 characters is required'),
  ]
}

const listPurchaseOrdersValidation = [
  query().custom((value) => {
    const allowed = [
      'page',
      'limit',
      'search',
      'status',
      'vendorId',
      'createdBy',
      'fromDate',
      'toDate',
      'sortBy',
      'sortOrder',
    ]
    if (Object.keys(value || {}).some((field) => !allowed.includes(field))) {
      throw new Error('Unsupported list filter')
    }
    return true
  }),
  query('page').optional().isInt({ min: 1, max: 100000 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('search').optional().trim().isLength({ max: 100 }),
  query('status').optional().isIn(STATUSES),
  query('vendorId').optional().isMongoId(),
  query('createdBy').optional().isMongoId(),
  query('fromDate').optional().custom(isUtcDateOnly),
  query('toDate').optional().custom(isUtcDateOnly),
  query('sortBy')
    .optional()
    .isIn(['poNumber', 'orderDate', 'status', 'totalPaise', 'createdAt', 'updatedAt']),
  query('sortOrder').optional().isIn(['asc', 'desc']),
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
  createPurchaseOrderValidation,
  listPurchaseOrdersValidation,
  purchaseOrderIdValidation,
  rejectInvalidRequest,
  transitionValidation,
  updatePurchaseOrderValidation,
}
