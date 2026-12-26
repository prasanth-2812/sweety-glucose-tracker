const db = require('../config/db');
const { createHttpError } = require('../services/authService');

function requireRole(...allowedRoles) {
  return async function roleGuard(req, res, next) {
    if (!req.user?.id) {
      return next(createHttpError(401, 'Authentication required. Please log in.'));
    }

    try {
      const result = await db.query('SELECT role FROM users WHERE id = $1', [req.user.id]);
      if (result.rowCount === 0) {
        return next(createHttpError(401, 'Authentication required. Please log in.'));
      }

      const role = result.rows[0].role;
      req.user.role = role;

      if (!allowedRoles.includes(role)) {
        return next(createHttpError(403, 'You do not have permission to access this resource.'));
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = requireRole;
