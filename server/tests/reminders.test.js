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
process.env.REDIS_ENABLED = 'false';

const db = require('../src/config/db');
const { createApp } = require('../src/app');
const { runMigrations } = require('../database/migrate');
const { buildReminderJobId } = require('../src/services/reminderQueue');
const { processReminderJob, enqueueDueReminders } = require('../src/services/reminderService');

describe('Reminders & Notifications (sweety_test)', () => {
  const createdUserIds = [];
  const app = createApp({
    registerRateLimit: { limit: 1000 },
    loginRateLimit: { limit: 1000 },
  });

  async function createUser(label) {
    const email = `rem-${label}-${crypto.randomUUID().slice(0, 8)}@sweety.test`;
    const password = 'ReminderTest@123';
    const reg = await request(app).post('/api/auth/register').send({
      name: `Reminder ${label}`,
      email,
      password,
    });
    createdUserIds.push(reg.body.user.id);
    const login = await request(app).post('/api/auth/login').send({ email, password });
    return { user: reg.body.user, token: login.body.token };
  }

  let userA;
  let userB;

  beforeAll(async () => {
    await runMigrations(db.getPool());
    userA = await createUser('a');
    userB = await createUser('b');
  });

  afterEach(async () => {
    await db.query('DELETE FROM notifications WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await db.query('DELETE FROM readings WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
    await db.query('DELETE FROM reminder_preferences WHERE user_id = ANY($1::uuid[])', [createdUserIds]);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
    }
    await db.closePool();
  });

  it('returns default reminder preferences, validates updates, and saves preferences', async () => {
    const initial = await request(app)
      .get('/api/reminders/preferences')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(initial.status).toBe(200);
    expect(initial.body.preferences.enabled).toBe(false);

    const invalid = await request(app)
      .put('/api/reminders/preferences')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        enabled: true,
        morningFastingTime: '25:99',
        afterBreakfastTime: '10:00',
        afterLunchTime: '14:30',
        afterDinnerTime: '21:00',
        timezone: 'Invalid/Zone',
      });
    expect(invalid.status).toBe(400);

    const saved = await request(app)
      .put('/api/reminders/preferences')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        enabled: true,
        morningFastingTime: '07:00',
        afterBreakfastTime: '09:30',
        afterLunchTime: '14:00',
        afterDinnerTime: '20:30',
        timezone: 'Asia/Kolkata',
      });
    expect(saved.status).toBe(200);
    expect(saved.body.preferences.enabled).toBe(true);
    expect(saved.body.preferences.morningFastingTime).toBe('07:00');
  });

  it('processes reminder jobs idempotently and skips when disabled or reading exists', async () => {
    // Disabled -> skipped
    expect(
      await processReminderJob({
        userId: userA.user.id,
        date: '2026-12-20',
        slot: 'morning_fasting',
      })
    ).toEqual({ status: 'skipped_disabled' });

    // Enable reminders for userA
    await request(app)
      .put('/api/reminders/preferences')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        enabled: true,
        morningFastingTime: '07:00',
        afterBreakfastTime: '09:30',
        afterLunchTime: '14:00',
        afterDinnerTime: '20:30',
        timezone: 'Asia/Kolkata',
      });

    // Reading already exists -> skipped
    await db.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [userA.user.id, '2026-12-20', 'morning_fasting', 98]
    );
    expect(
      await processReminderJob({
        userId: userA.user.id,
        date: '2026-12-20',
        slot: 'morning_fasting',
      })
    ).toEqual({ status: 'skipped_reading_exists' });

    // Missing reading -> creates notification once, duplicate job skips
    const created = await processReminderJob({
      userId: userA.user.id,
      date: '2026-12-20',
      slot: 'after_lunch',
    });
    expect(created.status).toBe('created');

    const dup = await processReminderJob({
      userId: userA.user.id,
      date: '2026-12-20',
      slot: 'after_lunch',
    });
    expect(dup).toEqual({ status: 'skipped_duplicate' });

    // Stable BullMQ job ID contains no colons
    const jobId = buildReminderJobId(userA.user.id, '2026-12-20', 'after_lunch');
    expect(jobId).not.toContain(':');
    expect(jobId).toContain(userA.user.id);
  });

  it('enqueues only due slots based on user timezone', async () => {
    await request(app)
      .put('/api/reminders/preferences')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        enabled: true,
        morningFastingTime: '07:00',
        afterBreakfastTime: '10:00',
        afterLunchTime: '14:00',
        afterDinnerTime: '21:00',
        timezone: 'Asia/Kolkata',
      });

    const queued = [];
    // 2026-12-26T05:00:00Z = 10:30 AM IST -> morning_fasting & after_breakfast due
    const refTime = new Date('2026-12-26T05:00:00.000Z');
    const result = await enqueueDueReminders(async (payload) => {
      queued.push(payload);
      return { queued: true };
    }, refTime);

    expect(result.enqueued).toBe(2);
    expect(queued.map((item) => item.slot)).toEqual(['morning_fasting', 'after_breakfast']);
  });

  it('enforces notification ownership and read/read-all actions', async () => {
    await request(app)
      .put('/api/reminders/preferences')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({
        enabled: true,
        morningFastingTime: '07:00',
        afterBreakfastTime: '09:30',
        afterLunchTime: '14:00',
        afterDinnerTime: '20:30',
        timezone: 'Asia/Kolkata',
      });

    const first = await processReminderJob({
      userId: userA.user.id,
      date: '2026-12-20',
      slot: 'morning_fasting',
    });
    await processReminderJob({
      userId: userA.user.id,
      date: '2026-12-20',
      slot: 'after_dinner',
    });

    // User B cannot see or mark User A's notification
    const listB = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${userB.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body).toEqual({ notifications: [], unreadCount: 0 });

    const hackRead = await request(app)
      .patch(`/api/notifications/${first.notificationId}/read`)
      .set('Authorization', `Bearer ${userB.token}`);
    expect(hackRead.status).toBe(404);

    // User A sees 2 unread, marks 1 read, then marks all read
    const listA = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(listA.body.unreadCount).toBe(2);

    const markOne = await request(app)
      .patch(`/api/notifications/${first.notificationId}/read`)
      .set('Authorization', `Bearer ${userA.token}`);
    expect(markOne.status).toBe(200);
    expect(markOne.body.notification.isRead).toBe(true);

    const markAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(markAll.status).toBe(200);

    const afterAll = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${userA.token}`);
    expect(afterAll.body.unreadCount).toBe(0);
  });
});
