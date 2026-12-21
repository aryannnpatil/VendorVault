const jwt = require('jsonwebtoken')
const { ACCESS_COOKIE_NAME, getAuthConfig } = require('../config/auth')
const { User } = require('../models/User')

async function authenticate(req, res, next) {
  try {
    const token = req.cookies && req.cookies[ACCESS_COOKIE_NAME]

    if (!token) {
      return res.status(401).json({ status: 'error', message: 'Authentication required' })
    }

    const { secret } = getAuthConfig()
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] })
    const user = await User.findById(payload.sub)

    if (!user || !user.isActive) {
      return res.status(401).json({ status: 'error', message: 'Authentication required' })
    }

    req.user = user
    req.csrfToken = payload.csrf
    next()
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ status: 'error', message: 'Authentication required' })
    }

    next(error)
  }
}

module.exports = authenticate
