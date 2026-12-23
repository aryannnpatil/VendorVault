const bcrypt = require('bcryptjs')
const { randomBytes } = require('node:crypto')
const jwt = require('jsonwebtoken')
const { ACCESS_COOKIE_NAME, getAuthConfig } = require('../../config/auth')
const { User } = require('../../models/User')

const dummyPasswordHash = bcrypt.hash(randomBytes(32).toString('hex'), 12)

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

async function login(email, password) {
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash')
  const passwordHash = user ? user.passwordHash : await dummyPasswordHash
  const passwordMatches = await bcrypt.compare(password, passwordHash)

  if (!user || !passwordMatches || !user.isActive) {
    const error = new Error('Invalid email or password')
    error.statusCode = 401
    throw error
  }

  user.lastLoginAt = new Date()
  await user.save()

  const csrfToken = randomBytes(32).toString('hex')
  const { secret, accessTokenTtlSeconds, cookie } = getAuthConfig()
  const token = jwt.sign({ csrf: csrfToken }, secret, {
    algorithm: 'HS256',
    subject: user._id.toString(),
    expiresIn: accessTokenTtlSeconds,
  })

  return {
    token,
    cookie,
    cookieName: ACCESS_COOKIE_NAME,
    csrfToken,
    user: toPublicUser(user),
  }
}

module.exports = { login, toPublicUser }
