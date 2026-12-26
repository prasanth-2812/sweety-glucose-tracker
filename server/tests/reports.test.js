const crypto = require('crypto');
const dotenv = require('dotenv');
const request = require('supertest');
const { assertSafeTestDatabaseUrl } = require('./testDb');

dotenv.config();

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const devDatabaseUrl = process.env.DATABASE_URL;

assertSafeTestDatabaseUrl(testDatabaseUrl, devDatabaseUrl);

const TEST_JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.DATABASE_URL = testDatabaseUrl;
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';

const db = require('../src/config/db');
const { createApp } = require('../src/app');
const { runMigrations } = require('../database/migrate');

// Fixed instant: 2026-12-26T20:00:00Z -> 2026-12-27 01:30:00 in Asia/Kolkata.
const FIXED_NOW = new Date('2026-12-26T20:00:00.000Z');
const TODAY_IST = '2026-12-27';

describe('Reports API (sweety_test)', () => {
  const createdUserIds = [];

  const app = createApp({
    registerRateLimit: { limit: 1000 },
    loginRateLimit: { limit: 1000 },
    timezone: 'Asia/Kolkata',
    now: () => FIXED_NOW,
  });

  async function createAuthenticatedUser(label) {
    const email = `reports-${label}-${crypto.randomUUID().slice(0, 8)}@sweety.test`;
    const password = 'ReportTest@123';

    const regRes = await request(app).post('/api/auth/register').send({
      name: `Report ${label}`,
      email,
      password,
    });
    expect(regRes.status).toBe(201);
    createdUserIds.push(regRes.body.user.id);

    const loginRes = await request(app).post('/api/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);

    return { user: regRes.body.user, token: loginRes.body.token };
  }

  async function seedReading(userId, date, slot, value) {
    await db.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [userId, date, slot, value]
    );
  }

  let userA;
  let userB;

  beforeAll(async () => {
    await runMigrations(db.getPool());
    userA = await createAuthenticatedUser('a');
    userB = await createAuthenticatedUser('b');
  });

  afterEach(async () => {
    await db.query('DELETE FROM readings WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
    }
    await db.closePool();
  });

  it('requires authentication for all report endpoints', async () => {
    const responses = await Promise.all([
      request(app).get('/api/reports/daily'),
      request(app).get('/api/reports/month-to-date'),
      request(app).get('/api/reports/monthly'),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
    }
  });

  it('enforces user isolation and returns empty summaries with null stats', async () => {
    await seedReading(userB.user.id, '2026-12-20', 'morning_fasting', 180);

    const daily = await request(app)
      .get('/api/reports/daily?date=2026-12-20')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(daily.status).toBe(200);
    expect(daily.headers['cache-control']).toBe('no-store');
    expect(daily.body.summary).toEqual({
      highest: null,
      lowest: null,
      average: null,
      count: 0,
    });
    expect(daily.body.slots).toHaveLength(4);
    expect(daily.body.slots.every((s) => s.reading === null)).toBe(true);

    const mtd = await request(app)
      .get('/api/reports/month-to-date?date=2026-12-20')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(mtd.status).toBe(200);
    expect(mtd.body).toEqual({
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      summary: { highest: null, lowest: null, average: null, count: 0 },
      dailySeries: [],
    });

    const monthly = await request(app)
      .get('/api/reports/monthly?date=2026-12-20')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(monthly.status).toBe(200);
    expect(monthly.body).toEqual({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      summary: { highest: null, lowest: null, average: null, count: 0 },
      dailySeries: [],
    });
  });

  it('computes daily report stats, chronological 4-slot order, and null missing slots', async () => {
    // Average of [95, 140, 126] = 361 / 3 = 120.333... -> 120.3
    await seedReading(userA.user.id, '2026-12-20', 'after_dinner', 126);
    await seedReading(userA.user.id, '2026-12-20', 'morning_fasting', 95);
    await seedReading(userA.user.id, '2026-12-20', 'after_lunch', 140);

    const res = await request(app)
      .get('/api/reports/daily?date=2026-12-20')
      .set('Authorization', `Bearer ${userA.token}`);

    expect(res.status).toBe(200);
    expect(res.body.date).toBe('2026-12-20');
    expect(res.body.summary).toEqual({
      highest: 140,
      lowest: 95,
      average: 120.3,
      count: 3,
    });
    expect(res.body.slots.map((s) => s.slot)).toEqual([
      'morning_fasting',
      'after_breakfast',
      'after_lunch',
      'after_dinner',
    ]);
    expect(res.body.slots[0].reading.value).toBe(95);
    expect(res.body.slots[1].reading).toBeNull();
    expect(res.body.slots[2].reading.value).toBe(140);
    expect(res.body.slots[3].reading.value).toBe(126);
  });

  it('computes month-to-date across individual readings (not average of daily averages)', async () => {
    // Day 1: 100 (1 reading); Day 2: 200, 200, 200 (3 readings); Day 25 (excluded after ref 2026-12-24)
    // Individual avg: (100 + 200 + 200 + 200) / 4 = 175.0 (avg of daily avgs would be 150.0)
    await seedReading(userA.user.id, '2026-12-01', 'morning_fasting', 100);
    await seedReading(userA.user.id, '2026-12-10', 'morning_fasting', 200);
    await seedReading(userA.user.id, '2026-12-10', 'after_breakfast', 200);
    await seedReading(userA.user.id, '2026-12-24', 'after_dinner', 200);
    await seedReading(userA.user.id, '2026-12-25', 'morning_fasting', 500);
    await seedReading(userA.user.id, '2026-11-30', 'after_dinner', 50);

    const res = await request(app)
      .get('/api/reports/month-to-date?date=2026-12-24')
      .set('Authorization', `Bearer ${userA.token}`);

    expect(res.status).toBe(200);
    expect(res.body.startDate).toBe('2026-12-01');
    expect(res.body.endDate).toBe('2026-12-24');
    expect(res.body.summary).toEqual({
      highest: 200,
      lowest: 100,
      average: 175,
      count: 4,
    });
    expect(res.body.dailySeries).toHaveLength(24);
    expect(res.body.dailySeries[0]).toEqual({ date: '2026-12-01', average: 100, count: 1 });
    expect(res.body.dailySeries[1]).toEqual({ date: '2026-12-02', average: null, count: 0 });
    expect(res.body.dailySeries[9]).toEqual({ date: '2026-12-10', average: 200, count: 2 });
    expect(res.body.dailySeries[23]).toEqual({ date: '2026-12-24', average: 200, count: 1 });
  });

  it('handles January-to-December year transition and leap-year February', async () => {
    await seedReading(userA.user.id, '2025-12-01', 'morning_fasting', 90);
    await seedReading(userA.user.id, '2025-12-31', 'after_dinner', 121);
    await seedReading(userA.user.id, '2026-01-01', 'morning_fasting', 300);

    const janRes = await request(app)
      .get('/api/reports/monthly?date=2026-01-15')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(janRes.status).toBe(200);
    expect(janRes.body.startDate).toBe('2025-12-01');
    expect(janRes.body.endDate).toBe('2025-12-31');
    expect(janRes.body.summary).toEqual({
      highest: 121,
      lowest: 90,
      average: 105.5,
      count: 2,
    });
    expect(janRes.body.dailySeries).toHaveLength(31);
    expect(janRes.body.dailySeries[0].average).toBe(90);
    expect(janRes.body.dailySeries[15].average).toBeNull();
    expect(janRes.body.dailySeries[30].average).toBe(121);

    await seedReading(userA.user.id, '2024-02-01', 'morning_fasting', 92);
    await seedReading(userA.user.id, '2024-02-29', 'after_lunch', 150);

    const leapRes = await request(app)
      .get('/api/reports/monthly?date=2024-03-10')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(leapRes.status).toBe(200);
    expect(leapRes.body.startDate).toBe('2024-02-01');
    expect(leapRes.body.endDate).toBe('2024-02-29');
    expect(leapRes.body.summary).toEqual({
      highest: 150,
      lowest: 92,
      average: 121,
      count: 2,
    });
    expect(leapRes.body.dailySeries).toHaveLength(29);
    expect(leapRes.body.dailySeries[28]).toEqual({ date: '2024-02-29', average: 150, count: 1 });
  });

  it('defaults omitted date to APP_TIMEZONE today and rejects invalid/future dates', async () => {
    await seedReading(userA.user.id, TODAY_IST, 'morning_fasting', 110);

    const defaultRes = await request(app)
      .get('/api/reports/daily')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(defaultRes.status).toBe(200);
    expect(defaultRes.body.date).toBe(TODAY_IST);
    expect(defaultRes.body.summary.count).toBe(1);

    const badQueries = [
      '/api/reports/daily?date=2026-02-30',
      '/api/reports/month-to-date?date=2026-12-28',
      '/api/reports/monthly?date=2026-12-01&date=2026-12-02',
      '/api/reports/daily?foo=bar',
    ];
    for (const url of badQueries) {
      const res = await request(app)
        .get(url)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(res.status).toBe(400);
    }
  });
});
