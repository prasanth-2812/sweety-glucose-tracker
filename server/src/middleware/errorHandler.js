const env = require('../config/env');

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message;

  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON request body.';
  } else if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large.';
  }

  const isServerError = statusCode >= 500;

  if (isServerError && env.nodeEnv !== 'test') {
    console.error('Unhandled server error:', err.code || err.name);
  }

  const payload = {
    error: isServerError ? 'Internal server error' : message,
  };

  if (!isServerError && err.details) {
    payload.errors = err.details;
  }

  res.status(statusCode).json(payload);
}

module.exports = errorHandler;
