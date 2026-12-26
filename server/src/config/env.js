const dotenv = require('dotenv');

dotenv.config();

const PLACEHOLDER_SECRET_PATTERNS = [
  /replace_with/i,
  /changeme/i,
  /your_secret/i,
  /placeholder/i,
  /^secret$/i,
];

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
  testDatabaseUrl: process.env.TEST_DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  appTimezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
};

function validateAuthConfig(config = env) {
  const secret = config.jwtSecret;

  if (typeof secret !== 'string' || secret.trim().length === 0) {
    throw new Error('JWT_SECRET is required. Set a secure random value in server/.env.');
  }

  if (PLACEHOLDER_SECRET_PATTERNS.some((pattern) => pattern.test(secret.trim()))) {
    throw new Error(
      'JWT_SECRET is using a placeholder value. Replace it with a secure random secret in server/.env.'
    );
  }

  if (secret.length < 32) {
    throw new Error(
      'JWT_SECRET must be at least 32 characters long. Generate a secure random secret in server/.env.'
    );
  }

  if (typeof config.jwtExpiresIn !== 'string' || config.jwtExpiresIn.trim().length === 0) {
    throw new Error('JWT_EXPIRES_IN must be a non-empty duration string (for example: 1d).');
  }
}

module.exports = env;
module.exports.validateAuthConfig = validateAuthConfig;
