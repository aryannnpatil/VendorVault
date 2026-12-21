const { timingSafeEqual } = require('node:crypto')

function requireTrustedOrigin(req, res, next) {
  const expectedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'

  if (req.get('origin') !== expectedOrigin) {
    return res.status(403).json({ status: 'error', message: 'Request origin is not allowed' })
  }

  next()
}

function csrfProtection(req, res, next) {
  const expectedOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
  const origin = req.get('origin')
  const suppliedToken = req.get('x-csrf-token')
  const expectedToken = req.csrfToken

  if (origin !== expectedOrigin || !suppliedToken || !expectedToken) {
    return res.status(403).json({ status: 'error', message: 'CSRF validation failed' })
  }

  const supplied = Buffer.from(suppliedToken)
  const expected = Buffer.from(expectedToken)

  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return res.status(403).json({ status: 'error', message: 'CSRF validation failed' })
  }

  next()
}

module.exports = { csrfProtection, requireTrustedOrigin }
