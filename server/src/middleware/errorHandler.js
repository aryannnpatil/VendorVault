function notFoundHandler(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`)
  error.statusCode = 404
  next(error)
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  const statusCode =
    error.statusCode ||
    (error.code === 11000 ? 409 : error.name === 'ValidationError' ? 400 : 500)

  res.status(statusCode).json({
    status: 'error',
    message:
      statusCode === 500
        ? 'Internal server error'
        : error.code === 11000
          ? 'A record with that value already exists'
          : error.message,
  })
}

module.exports = { errorHandler, notFoundHandler }
