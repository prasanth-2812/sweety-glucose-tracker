const jwt = require('jsonwebtoken');
const env = require('../config/env');

const JWT_ALGORITHM = 'HS256';
const JWT_ISSUER = 'sweety-api';
const JWT_AUDIENCE = 'sweety-client';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function signAccessToken(userId) {
  if (!isValidUuid(userId)) {
    throw new Error('Cannot sign access token for invalid user ID.');
  }

  return jwt.sign({}, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.jwtExpiresIn,
    subject: userId,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwtSecret, {
    algorithms: [JWT_ALGORITHM],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (!isValidUuid(payload.sub)) {
    const error = new Error('Invalid token subject.');
    error.name = 'JsonWebTokenError';
    throw error;
  }

  return payload;
}

module.exports = {
  JWT_ALGORITHM,
  JWT_ISSUER,
  JWT_AUDIENCE,
  isValidUuid,
  signAccessToken,
  verifyAccessToken,
};
