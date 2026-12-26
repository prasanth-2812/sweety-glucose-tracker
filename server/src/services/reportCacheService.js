const env = require('../config/env');
const { getRedisClient } = require('../config/redis');

const KEY_PREFIX = 'sweety:report';

function buildVersionKey(userId) {
  return `${KEY_PREFIX}:ver:${userId}`;
}

function buildReportKey(userId, version, reportType, date) {
  return `${KEY_PREFIX}:v${version}:${userId}:${reportType}:${date}`;
}

function createReportCache(options = {}) {
  const getClient = options.getClient || getRedisClient;
  const ttlSeconds = options.ttlSeconds || env.reportCacheTtl;

  async function readVersion(client, userId) {
    const raw = await client.get(buildVersionKey(userId));
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
  }

  async function getCachedReport(userId, reportType, date) {
    const client = getClient();
    if (!client || (client.status && client.status !== 'ready')) {
      return { hit: false, data: null, version: null };
    }

    try {
      const version = await readVersion(client, userId);
      const cached = await client.get(buildReportKey(userId, version, reportType, date));
      if (!cached) {
        return { hit: false, data: null, version };
      }
      return { hit: true, data: JSON.parse(cached), version };
    } catch {
      return { hit: false, data: null, version: null };
    }
  }

  async function setCachedReport(userId, version, reportType, date, data) {
    if (version === null || version === undefined) return false;

    const client = getClient();
    if (!client || (client.status && client.status !== 'ready')) {
      return false;
    }

    try {
      const key = buildReportKey(userId, version, reportType, date);
      await client.set(key, JSON.stringify(data), 'EX', ttlSeconds);
      return true;
    } catch {
      return false;
    }
  }

  async function invalidateUserReports(userId) {
    const client = getClient();
    if (!client || (client.status && client.status !== 'ready')) {
      return false;
    }

    try {
      // Atomic O(1) version bump avoids blocking KEYS scans and prevents
      // concurrent pre-mutation reads from repopulating the active cache key.
      await client.incr(buildVersionKey(userId));
      return true;
    } catch {
      return false;
    }
  }

  return {
    buildVersionKey,
    buildReportKey,
    getCachedReport,
    setCachedReport,
    invalidateUserReports,
  };
}

const defaultReportCache = createReportCache();

module.exports = {
  createReportCache,
  buildVersionKey,
  buildReportKey,
  getCachedReport: defaultReportCache.getCachedReport,
  setCachedReport: defaultReportCache.setCachedReport,
  invalidateUserReports: defaultReportCache.invalidateUserReports,
};
