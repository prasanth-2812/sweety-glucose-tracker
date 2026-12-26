const dotenv = require('dotenv');

dotenv.config();

const PLACEHOLDER_SECRET_PATTERNS = [
  /replace_with/i,
  /changeme/i,
  /your_secret/i,
  /placeholder/i,
  /^secret$/i,
];

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return String(value).trim().toLowerCase() === 'true';
}

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
  testDatabaseUrl: process.env.TEST_DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  appTimezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  redisEnabled: parseBoolean(process.env.REDIS_ENABLED, false),
  reportCacheTtl: Math.max(1, Number(process.env.REPORT_CACHE_TTL) || 300),
  reminderQueueName: process.env.REMINDER_QUEUE_NAME || 'sweety-reminders',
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
