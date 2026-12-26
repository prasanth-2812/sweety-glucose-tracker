const { createReportCache } = require('../src/services/reportCacheService');

function createFakeRedis({ shouldFail = false } = {}) {
  const store = new Map();
  let nowMs = 1_000_000;

  function purgeExpired(key) {
    const entry = store.get(key);
    if (entry && entry.expiresAt !== null && nowMs >= entry.expiresAt) {
      store.delete(key);
    }
  }

  return {
    status: 'ready',
    advanceMs(ms) {
      nowMs += ms;
    },
    async get(key) {
      if (shouldFail) throw new Error('ECONNREFUSED');
      purgeExpired(key);
      return store.has(key) ? store.get(key).value : null;
    },
    async set(key, value, mode, ttlSeconds) {
      if (shouldFail) throw new Error('ECONNREFUSED');
      const expiresAt = mode === 'EX' ? nowMs + ttlSeconds * 1000 : null;
      store.set(key, { value, expiresAt });
      return 'OK';
    },
    async incr(key) {
      if (shouldFail) throw new Error('ECONNREFUSED');
      purgeExpired(key);
      const current = Number(store.get(key)?.value || 0);
      const next = current + 1;
      store.set(key, { value: String(next), expiresAt: null });
      return next;
    },
    keys() {
      throw new Error('Blocking KEYS command must never be called');
    },
  };
}

describe('Redis report cache service', () => {
  it('supports cache miss, hit, TTL expiration, and user isolation', async () => {
    const redis = createFakeRedis();
    const cache = createReportCache({ getClient: () => redis, ttlSeconds: 300 });

    const payloadA = { summary: { highest: 140, lowest: 95, average: 117.5, count: 2 } };
    const payloadB = { summary: { highest: 180, lowest: 120, average: 150, count: 2 } };

    // Miss before populating
    const missA = await cache.getCachedReport('user-a', 'daily', '2026-12-20');
    expect(missA.hit).toBe(false);
    expect(missA.version).toBe(0);

    await cache.setCachedReport('user-a', missA.version, 'daily', '2026-12-20', payloadA);

    // Hit for user-a
    const hitA = await cache.getCachedReport('user-a', 'daily', '2026-12-20');
    expect(hitA.hit).toBe(true);
    expect(hitA.data).toEqual(payloadA);

    // Isolation: user-b does NOT see user-a's cached report
    const missB = await cache.getCachedReport('user-b', 'daily', '2026-12-20');
    expect(missB.hit).toBe(false);
    await cache.setCachedReport('user-b', missB.version, 'daily', '2026-12-20', payloadB);
    expect((await cache.getCachedReport('user-b', 'daily', '2026-12-20')).data).toEqual(payloadB);
    expect((await cache.getCachedReport('user-a', 'daily', '2026-12-20')).data).toEqual(payloadA);

    // Expiration after TTL
    redis.advanceMs(301 * 1000);
    const expiredA = await cache.getCachedReport('user-a', 'daily', '2026-12-20');
    expect(expiredA.hit).toBe(false);
  });

  it('invalidates only the mutated user and prevents stale concurrent writes', async () => {
    const redis = createFakeRedis();
    const cache = createReportCache({ getClient: () => redis, ttlSeconds: 300 });

    const preMutationRead = await cache.getCachedReport('user-a', 'monthly', '2026-12-24');
    const otherUserRead = await cache.getCachedReport('user-b', 'monthly', '2026-12-24');
    await cache.setCachedReport('user-b', otherUserRead.version, 'monthly', '2026-12-24', { count: 5 });

    // Mutation occurs while preMutationRead is in flight
    await cache.invalidateUserReports('user-a');

    // Late write from pre-mutation read lands under old version key (orphaned)
    await cache.setCachedReport('user-a', preMutationRead.version, 'monthly', '2026-12-24', { count: 1 });

    // Subsequent read sees a cache miss instead of stale data
    const afterMutation = await cache.getCachedReport('user-a', 'monthly', '2026-12-24');
    expect(afterMutation.hit).toBe(false);
    expect(afterMutation.version).toBe(1);

    // user-b cache remains intact
    const userBHit = await cache.getCachedReport('user-b', 'monthly', '2026-12-24');
    expect(userBHit.hit).toBe(true);
    expect(userBHit.data).toEqual({ count: 5 });
  });

  it('gracefully falls back when Redis throws or is unavailable', async () => {
    const failingRedis = createFakeRedis({ shouldFail: true });
    const cache = createReportCache({ getClient: () => failingRedis, ttlSeconds: 300 });

    expect(await cache.getCachedReport('user-a', 'daily', '2026-12-20')).toEqual({
      hit: false,
      data: null,
      version: null,
    });
    expect(await cache.setCachedReport('user-a', 1, 'daily', '2026-12-20', {})).toBe(false);
    expect(await cache.invalidateUserReports('user-a')).toBe(false);

    const disabledCache = createReportCache({ getClient: () => null });
    expect((await disabledCache.getCachedReport('user-a', 'daily', '2026-12-20')).hit).toBe(false);
  });
});
