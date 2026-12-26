const env = require('./config/env');
const { validateAuthConfig } = require('./config/env');
const { closePool } = require('./config/db');
const { closeRedis } = require('./config/redis');
const { closeReminderQueue } = require('./services/reminderQueue');
const app = require('./app');

try {
  validateAuthConfig(env);
} catch (error) {
  console.error('Configuration error:', error.message);
  process.exit(1);
}

const server = app.listen(env.port, () => {
  console.log(`Sweety API listening on http://localhost:${env.port} (${env.nodeEnv})`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    try {
      await Promise.allSettled([closeReminderQueue(), closeRedis(), closePool()]);
    } finally {
      process.exit(0);
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
