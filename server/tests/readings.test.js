const crypto = require('crypto');
const dotenv = require('dotenv');
const request = require('supertest');
const { assertSafeTestDatabaseUrl } = require('./testDb');

dotenv.config();

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const devDatabaseUrl = process.env.DATABASE_URL;

assertSafeTestDatabaseUrl(testDatabaseUrl, devDatabaseUrl);

// Point the Express app strictly at sweety_test and use a test-only JWT secret.
const TEST_JWT_SECRET = crypto.randomBytes(48).toString('hex');
process.env.DATABASE_URL = testDatabaseUrl;
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.JWT_EXPIRES_IN = '1h';
process.env.NODE_ENV = 'test';

const db = require('../src/config/db');
const { createApp } = require('../src/app');
const { runMigrations } = require('../database/migrate');
const { READING_SLOTS } = require('../src/constants/readingSlots');

// Fixed instant: 2026-12-26T20:00:00Z -> 2026-12-27 01:30:00 in Asia/Kolkata.
// Using this proves APP_TIMEZONE determines "today" rather than UTC.
const FIXED_NOW = new Date('2026-12-26T20:00:00.000Z');
const TODAY_IST = '2026-12-27';
const TOMORROW_IST = '2026-12-28';

describe('Readings API (sweety_test)', () => {
  const createdUserIds = [];

  const app = createApp({
    registerRateLimit: { limit: 1000 },
    loginRateLimit: { limit: 1000 },
    timezone: 'Asia/Kolkata',
    now: () => FIXED_NOW,
  });

  async function createAuthenticatedUser(label) {
    const email = `readings-${label}-${crypto.randomUUID().slice(0, 8)}@sweety.test`;
    const password = 'ReadingTest@123';

    const regRes = await request(app).post('/api/auth/register').send({
      name: `User ${label}`,
      email,
      password,
    });
    expect(regRes.status).toBe(201);
    createdUserIds.push(regRes.body.user.id);

    const loginRes = await request(app).post('/api/auth/login').send({
      email,
      password,
    });
    expect(loginRes.status).toBe(200);

    return {
      user: regRes.body.user,
      token: loginRes.body.token,
    };
  }

  async function addReading(token, payload) {
    return request(app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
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

  describe('Authentication and ownership', () => {
    it('rejects unauthenticated requests to all reading endpoints with 401', async () => {
      const id = crypto.randomUUID();
      const responses = await Promise.all([
        request(app).post('/api/readings').send({ date: TODAY_IST, slot: 'morning_fasting', value: 100 }),
        request(app).get('/api/readings'),
        request(app).get(`/api/readings/${id}`),
        request(app).put(`/api/readings/${id}`).send({ date: TODAY_IST, slot: 'morning_fasting', value: 105 }),
        request(app).delete(`/api/readings/${id}`),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it('isolates readings strictly between User A and User B', async () => {
      const createdB = await addReading(userB.token, {
        date: '2026-12-20',
        slot: 'morning_fasting',
        value: 108,
      });
      expect(createdB.status).toBe(201);
      const readingBId = createdB.body.reading.id;

      // User A cannot list User B's readings
      const listA = await request(app)
        .get('/api/readings')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(listA.status).toBe(200);
      expect(listA.body).toEqual({ readings: [], count: 0 });

      // User A cannot fetch User B's reading by ID
      const getA = await request(app)
        .get(`/api/readings/${readingBId}`)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(getA.status).toBe(404);
      expect(getA.body).toEqual({ error: 'Reading not found.' });

      // User A cannot edit User B's reading
      const putA = await request(app)
        .put(`/api/readings/${readingBId}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ date: '2026-12-20', slot: 'morning_fasting', value: 199 });
      expect(putA.status).toBe(404);
      expect(putA.body).toEqual({ error: 'Reading not found.' });

      // User A cannot delete User B's reading
      const delA = await request(app)
        .delete(`/api/readings/${readingBId}`)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(delA.status).toBe(404);
      expect(delA.body).toEqual({ error: 'Reading not found.' });

      // Confirm User B's reading is untouched
      const checkB = await request(app)
        .get(`/api/readings/${readingBId}`)
        .set('Authorization', `Bearer ${userB.token}`);
      expect(checkB.status).toBe(200);
      expect(checkB.body.reading.value).toBe(108);
    });

    it('rejects client-supplied ownership or internal fields with 400', async () => {
      const res = await addReading(userA.token, {
        date: '2026-12-20',
        slot: 'morning_fasting',
        value: 100,
        userId: userB.user.id,
      });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Unexpected field/);
    });
  });

  describe('POST /api/readings', () => {
    it('creates a valid reading and returns camelCase fields with no-store header', async () => {
      const res = await addReading(userA.token, {
        date: '2026-12-24',
        slot: 'morning_fasting',
        value: 112,
      });

      expect(res.status).toBe(201);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.message).toBe('Reading added successfully.');
      expect(res.body.reading).toEqual({
        id: expect.any(String),
        date: '2026-12-24',
        slot: 'morning_fasting',
        value: 112,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(res.body.reading.user_id).toBeUndefined();
      expect(res.body.reading.reading_date).toBeUndefined();
    });

    it('accepts boundary values 40 and 600, today in APP_TIMEZONE, and valid leap-year date', async () => {
      const low = await addReading(userA.token, {
        date: TODAY_IST,
        slot: 'morning_fasting',
        value: 40,
      });
      const high = await addReading(userA.token, {
        date: TODAY_IST,
        slot: 'after_dinner',
        value: 600,
      });
      const leap = await addReading(userA.token, {
        date: '2024-02-29',
        slot: 'after_lunch',
        value: 120,
      });

      expect(low.status).toBe(201);
      expect(low.body.reading.date).toBe(TODAY_IST);
      expect(high.status).toBe(201);
      expect(leap.status).toBe(201);
      expect(leap.body.reading.date).toBe('2024-02-29');
    });

    it('rejects invalid glucose values (missing, out of range, decimal, string, boolean)', async () => {
      const cases = [
        { payload: { date: '2026-12-20', slot: 'morning_fasting' }, expected: 'Please enter a glucose value.' },
        { payload: { date: '2026-12-20', slot: 'morning_fasting', value: 39 }, expected: 'Value must be between 40 and 600 mg/dl.' },
        { payload: { date: '2026-12-20', slot: 'morning_fasting', value: 601 }, expected: 'Value must be between 40 and 600 mg/dl.' },
        { payload: { date: '2026-12-20', slot: 'morning_fasting', value: 112.5 }, expected: 'Value must be between 40 and 600 mg/dl.' },
        { payload: { date: '2026-12-20', slot: 'morning_fasting', value: '112' }, expected: 'Value must be between 40 and 600 mg/dl.' },
        { payload: { date: '2026-12-20', slot: 'morning_fasting', value: true }, expected: 'Value must be between 40 and 600 mg/dl.' },
      ];

      for (const testCase of cases) {
        const res = await addReading(userA.token, testCase.payload);
        expect(res.status).toBe(400);
        expect(res.body.error).toBe(testCase.expected);
      }
    });

    it('rejects missing/invalid dates, future dates, non-leap Feb 29, and invalid slots', async () => {
      const cases = [
        { payload: { slot: 'morning_fasting', value: 100 }, expected: 'Please select a date.' },
        { payload: { date: '2026-02-30', slot: 'morning_fasting', value: 100 }, expected: 'Please enter a valid date.' },
        { payload: { date: '2026-02-29', slot: 'morning_fasting', value: 100 }, expected: 'Please enter a valid date.' },
        { payload: { date: '2026-13-01', slot: 'morning_fasting', value: 100 }, expected: 'Please enter a valid date.' },
        { payload: { date: TOMORROW_IST, slot: 'morning_fasting', value: 100 }, expected: 'Date cannot be in the future.' },
        { payload: { date: '2026-12-20', value: 100 }, expected: 'Please select a time slot.' },
        { payload: { date: '2026-12-20', slot: 'bedtime', value: 100 }, expected: 'Please select a valid time slot.' },
      ];

      for (const testCase of cases) {
        const res = await addReading(userA.token, testCase.payload);
        expect(res.status).toBe(400);
        expect(res.body.error).toBe(testCase.expected);
      }
    });

    it('returns slot-specific 409 for duplicate slot when fewer than 4 readings exist', async () => {
      const first = await addReading(userA.token, {
        date: '2026-12-20',
        slot: 'after_lunch',
        value: 140,
      });
      expect(first.status).toBe(201);

      const dup = await addReading(userA.token, {
        date: '2026-12-20',
        slot: 'after_lunch',
        value: 145,
      });
      expect(dup.status).toBe(409);
      expect(dup.body.error).toBe('You already have an After lunch reading for this date.');
    });

    it('allows four distinct slots and prioritizes the max-4-per-day error on the fifth', async () => {
      for (const [index, slot] of READING_SLOTS.entries()) {
        const res = await addReading(userA.token, {
          date: '2026-12-21',
          slot,
          value: 100 + index * 10,
        });
        expect(res.status).toBe(201);
      }

      const fifth = await addReading(userA.token, {
        date: '2026-12-21',
        slot: 'after_lunch',
        value: 150,
      });
      expect(fifth.status).toBe(409);
      expect(fifth.body.error).toBe('You can add only 4 readings per day.');
    });

    it('creates exactly one reading under concurrent duplicate POST requests', async () => {
      const responses = await Promise.all([
        addReading(userA.token, { date: '2026-12-22', slot: 'morning_fasting', value: 98 }),
        addReading(userA.token, { date: '2026-12-22', slot: 'morning_fasting', value: 102 }),
      ]);

      const statuses = responses.map((res) => res.status).sort();
      expect(statuses).toEqual([201, 409]);

      const { rows } = await db.query(
        'SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3',
        [userA.user.id, '2026-12-22', 'morning_fasting']
      );
      expect(rows[0].count).toBe(1);
    });
  });

  describe('GET /api/readings', () => {
    it('returns empty list with 200 and count 0 when user has no readings', async () => {
      const res = await request(app)
        .get('/api/readings')
        .set('Authorization', `Bearer ${userA.token}`);

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({ readings: [], count: 0 });
    });

    it('filters by single date, inclusive range, and sorts date DESC / slot chronologically', async () => {
      await addReading(userA.token, { date: '2026-12-18', slot: 'after_dinner', value: 130 });
      await addReading(userA.token, { date: '2026-12-19', slot: 'after_lunch', value: 140 });
      await addReading(userA.token, { date: '2026-12-19', slot: 'morning_fasting', value: 95 });
      await addReading(userA.token, { date: '2026-12-19', slot: 'after_breakfast', value: 135 });
      await addReading(userA.token, { date: '2026-12-19', slot: 'after_dinner', value: 128 });
      await addReading(userA.token, { date: '2026-12-20', slot: 'morning_fasting', value: 99 });
      await addReading(userB.token, { date: '2026-12-19', slot: 'morning_fasting', value: 150 });

      const allRes = await request(app)
        .get('/api/readings')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(allRes.status).toBe(200);
      expect(allRes.body.count).toBe(6);
      expect(allRes.body.readings.map((r) => `${r.date}:${r.slot}`)).toEqual([
        '2026-12-20:morning_fasting',
        '2026-12-19:morning_fasting',
        '2026-12-19:after_breakfast',
        '2026-12-19:after_lunch',
        '2026-12-19:after_dinner',
        '2026-12-18:after_dinner',
      ]);

      const singleDate = await request(app)
        .get('/api/readings?date=2026-12-19')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(singleDate.status).toBe(200);
      expect(singleDate.body.count).toBe(4);

      const rangeRes = await request(app)
        .get('/api/readings?startDate=2026-12-18&endDate=2026-12-19')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(rangeRes.status).toBe(200);
      expect(rangeRes.body.count).toBe(5);
    });

    it('rejects invalid query parameter combinations with 400', async () => {
      const badQueries = [
        'date=2026-02-30',
        'startDate=2026-12-01',
        'endDate=2026-12-10',
        'startDate=2026-12-10&endDate=2026-12-01',
        'date=2026-12-01&startDate=2026-12-01&endDate=2026-12-10',
        'date=2026-12-01&date=2026-12-02',
        'slot=morning_fasting',
        'page=0',
        'page=-1',
        'page=1.5',
        'page=abc',
        'limit=0',
        'limit=101',
        'limit=2.5',
      ];

      for (const qs of badQueries) {
        const res = await request(app)
          .get(`/api/readings?${qs}`)
          .set('Authorization', `Bearer ${userA.token}`);
        expect(res.status).toBe(400);
      }
    });

    it('supports pagination with filters, chronological order, defaults, and user isolation', async () => {
      // Seed 5 readings for userA across 2 dates + 1 for userB (must never leak)
      await addReading(userA.token, { date: '2026-12-18', slot: 'morning_fasting', value: 90 });
      await addReading(userA.token, { date: '2026-12-18', slot: 'after_lunch', value: 120 });
      await addReading(userA.token, { date: '2026-12-19', slot: 'morning_fasting', value: 95 });
      await addReading(userA.token, { date: '2026-12-19', slot: 'after_breakfast', value: 130 });
      await addReading(userA.token, { date: '2026-12-19', slot: 'after_dinner', value: 125 });
      await addReading(userB.token, { date: '2026-12-19', slot: 'morning_fasting', value: 180 });

      const page1 = await request(app)
        .get('/api/readings?page=1&limit=2')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(page1.status).toBe(200);
      expect(page1.body.count).toBe(2);
      expect(page1.body.pagination).toEqual({
        page: 1,
        limit: 2,
        totalCount: 5,
        totalPages: 3,
      });
      expect(page1.body.readings.map((r) => `${r.date}:${r.slot}`)).toEqual([
        '2026-12-19:morning_fasting',
        '2026-12-19:after_breakfast',
      ]);

      const page3 = await request(app)
        .get('/api/readings?page=3&limit=2')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(page3.status).toBe(200);
      expect(page3.body.count).toBe(1);
      expect(page3.body.readings.map((r) => `${r.date}:${r.slot}`)).toEqual([
        '2026-12-18:after_lunch',
      ]);

      // Default page size of 20 when only page is provided
      const defaultLimit = await request(app)
        .get('/api/readings?page=1')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(defaultLimit.status).toBe(200);
      expect(defaultLimit.body.pagination).toEqual({
        page: 1,
        limit: 20,
        totalCount: 5,
        totalPages: 1,
      });

      // Combined with date-range filter
      const filtered = await request(app)
        .get('/api/readings?startDate=2026-12-19&endDate=2026-12-19&page=1&limit=2')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(filtered.status).toBe(200);
      expect(filtered.body.pagination).toEqual({
        page: 1,
        limit: 2,
        totalCount: 3,
        totalPages: 2,
      });

      // Backward compatibility: unpaginated request omits pagination object
      const unpaginated = await request(app)
        .get('/api/readings')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(unpaginated.status).toBe(200);
      expect(unpaginated.body.count).toBe(5);
      expect(unpaginated.body.pagination).toBeUndefined();
    });
  });

  describe('PUT /api/readings/:id', () => {
    it('updates a reading, preserves createdAt, and refreshes updatedAt', async () => {
      const created = await addReading(userA.token, {
        date: '2026-12-15',
        slot: 'morning_fasting',
        value: 98,
      });
      const readingId = created.body.reading.id;

      // Backdate timestamps deterministically to verify updatedAt changes while createdAt stays fixed.
      const originalTimestamp = '2026-01-01T00:00:00.000Z';
      await db.query(
        'UPDATE readings SET created_at = $1, updated_at = $1 WHERE id = $2',
        [originalTimestamp, readingId]
      );

      const updated = await request(app)
        .put(`/api/readings/${readingId}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ date: '2026-12-16', slot: 'after_breakfast', value: 138 });

      expect(updated.status).toBe(200);
      expect(updated.body.message).toBe('Reading updated successfully.');
      expect(updated.body.reading.date).toBe('2026-12-16');
      expect(updated.body.reading.slot).toBe('after_breakfast');
      expect(updated.body.reading.value).toBe(138);
      expect(updated.body.reading.createdAt).toBe(originalTimestamp);
      expect(new Date(updated.body.reading.updatedAt).getTime()).toBeGreaterThan(
        new Date(originalTimestamp).getTime()
      );
    });

    it('allows editing on a full 4-reading day, blocks occupied slot, and blocks moving to full day', async () => {
      const dayOneIds = {};
      for (const slot of READING_SLOTS) {
        const res = await addReading(userA.token, { date: '2026-12-10', slot, value: 110 });
        dayOneIds[slot] = res.body.reading.id;
      }

      const dayTwoReading = await addReading(userA.token, {
        date: '2026-12-11',
        slot: 'morning_fasting',
        value: 100,
      });

      // Valid edit on full day succeeds
      const validEdit = await request(app)
        .put(`/api/readings/${dayOneIds.morning_fasting}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ date: '2026-12-10', slot: 'morning_fasting', value: 105 });
      expect(validEdit.status).toBe(200);
      expect(validEdit.body.reading.value).toBe(105);

      // Moving into an occupied slot on same day -> 409 slot-specific message (excluding self => 3 others)
      const slotConflict = await request(app)
        .put(`/api/readings/${dayOneIds.morning_fasting}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ date: '2026-12-10', slot: 'after_lunch', value: 120 });
      expect(slotConflict.status).toBe(409);
      expect(slotConflict.body.error).toBe('You already have an After lunch reading for this date.');

      // Moving from another date into a full 4-reading day -> 409 max-4 error
      const fullDayConflict = await request(app)
        .put(`/api/readings/${dayTwoReading.body.reading.id}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ date: '2026-12-10', slot: 'morning_fasting', value: 101 });
      expect(fullDayConflict.status).toBe(409);
      expect(fullDayConflict.body.error).toBe('You can add only 4 readings per day.');
    });

    it('rejects invalid updates and preserves the original record', async () => {
      const created = await addReading(userA.token, {
        date: '2026-12-15',
        slot: 'morning_fasting',
        value: 98,
      });
      const readingId = created.body.reading.id;

      const badValue = await request(app)
        .put(`/api/readings/${readingId}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ date: '2026-12-15', slot: 'morning_fasting', value: 700 });
      expect(badValue.status).toBe(400);

      const futureDate = await request(app)
        .put(`/api/readings/${readingId}`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ date: TOMORROW_IST, slot: 'morning_fasting', value: 100 });
      expect(futureDate.status).toBe(400);

      const stillOriginal = await request(app)
        .get(`/api/readings/${readingId}`)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(stillOriginal.status).toBe(200);
      expect(stillOriginal.body.reading.value).toBe(98);
      expect(stillOriginal.body.reading.date).toBe('2026-12-15');
    });
  });

  describe('DELETE /api/readings/:id and ID validation', () => {
    it('deletes an owned reading so it is no longer retrievable', async () => {
      const created = await addReading(userA.token, {
        date: '2026-12-15',
        slot: 'after_dinner',
        value: 125,
      });
      const readingId = created.body.reading.id;

      const delRes = await request(app)
        .delete(`/api/readings/${readingId}`)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(delRes.status).toBe(200);
      expect(delRes.body).toEqual({ message: 'Reading deleted successfully.' });

      const afterGet = await request(app)
        .get(`/api/readings/${readingId}`)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(afterGet.status).toBe(404);
    });

    it('returns 404 for nonexistent reading ID and 400 for invalid UUID', async () => {
      const missingRes = await request(app)
        .delete(`/api/readings/${crypto.randomUUID()}`)
        .set('Authorization', `Bearer ${userA.token}`);
      expect(missingRes.status).toBe(404);
      expect(missingRes.body).toEqual({ error: 'Reading not found.' });

      const badIdRes = await request(app)
        .get('/api/readings/not-a-uuid')
        .set('Authorization', `Bearer ${userA.token}`);
      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body).toEqual({ error: 'Invalid reading ID.' });
    });
  });
});
