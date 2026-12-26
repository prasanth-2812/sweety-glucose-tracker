const { rateLimit } = require('express-rate-limit');

const LOGIN_RATE_LIMIT_DEFAULTS = {
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many login attempts. Please try again later.',
  },
};

const REGISTER_RATE_LIMIT_DEFAULTS = {
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many registration attempts. Please try again later.',
  },
};

function createLoginLimiter(overrides = {}) {
  return rateLimit({
    ...LOGIN_RATE_LIMIT_DEFAULTS,
    ...overrides,
  });
}

function createRegisterLimiter(overrides = {}) {
  return rateLimit({
    ...REGISTER_RATE_LIMIT_DEFAULTS,
    ...overrides,
  });
}

module.exports = {
  LOGIN_RATE_LIMIT_DEFAULTS,
  REGISTER_RATE_LIMIT_DEFAULTS,
  createLoginLimiter,
  createRegisterLimiter,
};
