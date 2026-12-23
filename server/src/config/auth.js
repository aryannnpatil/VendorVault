const ACCESS_COOKIE_NAME = 'vendorvault_access'

function getAuthConfig() {
  const { JWT_ACCESS_SECRET } = process.env
  const accessTokenTtlSeconds = Number(process.env.JWT_ACCESS_TTL_SECONDS || 900)

  if (!JWT_ACCESS_SECRET || JWT_ACCESS_SECRET.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must be set to at least 32 characters')
  }

  if (!Number.isInteger(accessTokenTtlSeconds) || accessTokenTtlSeconds < 60) {
    throw new Error('JWT_ACCESS_TTL_SECONDS must be an integer of at least 60')
  }

  return {
    secret: JWT_ACCESS_SECRET,
    accessTokenTtlSeconds,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: accessTokenTtlSeconds * 1000,
    },
  }
}

module.exports = { ACCESS_COOKIE_NAME, getAuthConfig }
