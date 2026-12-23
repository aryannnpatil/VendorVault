const { ACCESS_COOKIE_NAME } = require('../../config/auth')
const { login, toPublicUser } = require('./authService')

async function loginUser(req, res, next) {
  try {
    const result = await login(req.body.email, req.body.password)
    res.cookie(result.cookieName, result.token, result.cookie)
    res.json({
      status: 'ok',
      user: result.user,
      csrfToken: result.csrfToken,
    })
  } catch (error) {
    next(error)
  }
}

function logoutUser(req, res) {
  res.clearCookie(ACCESS_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
  res.json({ status: 'ok' })
}

function getCurrentUser(req, res) {
  res.json({
    status: 'ok',
    user: toPublicUser(req.user),
    csrfToken: req.csrfToken,
  })
}

module.exports = { getCurrentUser, loginUser, logoutUser }
