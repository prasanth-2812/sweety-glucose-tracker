const express = require('express');
const { register, login, me } = require('../controllers/authController');
const requireAuth = require('../middleware/requireAuth');
const {
  createLoginLimiter,
  createRegisterLimiter,
} = require('../middleware/rateLimiter');

function createAuthRouter(options = {}) {
  const router = express.Router();
  const registerLimiter = createRegisterLimiter(options.registerRateLimit);
  const loginLimiter = createLoginLimiter(options.loginRateLimit);

  router.post('/register', registerLimiter, register);
  router.post('/login', loginLimiter, login);
  router.get('/me', requireAuth, me);

  return router;
}

module.exports = createAuthRouter;
