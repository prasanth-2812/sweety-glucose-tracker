const Redis = require('ioredis');
const env = require('./env');

let redisClient = null;
let lastErrorLoggedAt = 0;

function logRedisError(error) {
  const now = Date.now();
  // Throttle connection errors so logs stay readable when Redis is offline.
  if (now - lastErrorLoggedAt > 30000) {
    lastErrorLoggedAt = now;
    console.warn('Redis unavailable, continuing without cache/queue:', error.code || error.name);
  }
}

function createRedisClient(url = env.redisUrl, options = {}) {
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    enableOfflineQueue: false,
    lazyConnect: true,
    retryStrategy: (times) => (times > 3 ? null : Math.min(times * 500, 2000)),
    ...options,
  });

  client.on('error', logRedisError);
  return client;
}

function getRedisClient() {
  if (!env.redisEnabled) {
    return null;
  }

  if (!redisClient) {
    redisClient = createRedisClient(env.redisUrl);
    redisClient.connect().catch(logRedisError);
  }

  return redisClient;
}

async function checkRedisConnection(targetClient) {
  const client = targetClient || getRedisClient();
  if (!client || client.status !== 'ready') {
    return false;
  }
  const pong = await client.ping();
  return pong === 'PONG';
}

async function closeRedis() {
  if (redisClient) {
    const client = redisClient;
    redisClient = null;
    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
  }
}

module.exports = {
  createRedisClient,
  getRedisClient,
  checkRedisConnection,
  closeRedis,
};
