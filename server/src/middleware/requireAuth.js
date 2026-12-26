const { verifyAccessToken } = require('../utils/jwt');
const { createHttpError } = require('../services/authService');

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return next(createHttpError(401, 'Authentication required. Please log in.'));
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    return next(createHttpError(401, 'Invalid authentication token.'));
  }

  const token = parts[1];

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub };
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return next(createHttpError(401, 'Your session has expired. Please log in again.'));
    }
    return next(createHttpError(401, 'Invalid authentication token.'));
  }
}

module.exports = requireAuth;
