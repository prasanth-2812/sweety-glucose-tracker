const crypto = require('crypto');
const dotenv = require('dotenv');
const bcrypt = require('bcrypt');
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

describe('Doctor role & assigned patient authorization (sweety_test)', () => {
  const createdUserIds = [];
  const app = createApp({
    registerRateLimit: { limit: 1000 },
    loginRateLimit: { limit: 1000 },
    timezone: 'Asia/Kolkata',
    now: () => new Date('2026-12-26T10:00:00.000Z'),
  });

  async function seedUserWithRole(label, role) {
    const email = `doc-${label.toLowerCase()}-${crypto.randomUUID().slice(0, 8)}@sweety.test`;
    const password = 'RoleTest@123';
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role`,
      [`User ${label}`, email, hash, role]
    );
    createdUserIds.push(rows[0].id);

    const loginRes = await request(app).post('/api/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe(role);

    return { user: rows[0], token: loginRes.body.token };
  }

  let doctor;
  let assignedPatient;
  let unassignedPatient;

  beforeAll(async () => {
    await runMigrations(db.getPool());
    doctor = await seedUserWithRole('DoctorOne', 'doctor');
    assignedPatient = await seedUserWithRole('AliceAssigned', 'patient');
    unassignedPatient = await seedUserWithRole('BobUnassigned', 'patient');

    await db.query(
      'INSERT INTO doctor_patients (doctor_id, patient_id) VALUES ($1, $2)',
      [doctor.user.id, assignedPatient.user.id]
    );

    await db.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [assignedPatient.user.id, '2026-12-20', 'morning_fasting', 104]
    );
    await db.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [unassignedPatient.user.id, '2026-12-20', 'morning_fasting', 165]
    );
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await db.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
    }
    await db.closePool();
  });

  it('prevents role escalation during public registration', async () => {
    const email = `escalate-${crypto.randomUUID().slice(0, 8)}@sweety.test`;
    const attempt = await request(app).post('/api/auth/register').send({
      name: 'Sneaky User',
      email,
      password: 'ValidPassword123',
      role: 'doctor',
    });

    expect(attempt.status).toBe(400);
    expect(attempt.body.errors.role).toBe('Role cannot be set during registration.');

    const cleanEmail = `normal-${crypto.randomUUID().slice(0, 8)}@sweety.test`;
    const valid = await request(app).post('/api/auth/register').send({
      name: 'Normal Patient',
      email: cleanEmail,
      password: 'ValidPassword123',
    });
    expect(valid.status).toBe(201);
    expect(valid.body.user.role).toBe('patient');
    createdUserIds.push(valid.body.user.id);
  });

  it('rejects patients from accessing doctor-only endpoints with 403', async () => {
    const res = await request(app)
      .get('/api/doctor/patients')
      .set('Authorization', `Bearer ${assignedPatient.token}`);
    expect(res.status).toBe(403);
  });

  it('allows doctors to list and search only explicitly assigned patients', async () => {
    const allRes = await request(app)
      .get('/api/doctor/patients')
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(allRes.status).toBe(200);
    expect(allRes.body.count).toBe(1);
    expect(allRes.body.patients[0].id).toBe(assignedPatient.user.id);
    expect(allRes.body.patients[0].password_hash).toBeUndefined();

    const searchMiss = await request(app)
      .get('/api/doctor/patients?search=BobUnassigned')
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(searchMiss.status).toBe(200);
    expect(searchMiss.body.count).toBe(0);
  });

  it('allows assigned patient read-only readings & reports, rejects unassigned UUIDs', async () => {
    const readingsRes = await request(app)
      .get(`/api/doctor/patients/${assignedPatient.user.id}/readings?page=1&limit=10`)
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(readingsRes.status).toBe(200);
    expect(readingsRes.body.count).toBe(1);
    expect(readingsRes.body.readings[0].value).toBe(104);

    const reportRes = await request(app)
      .get(`/api/doctor/patients/${assignedPatient.user.id}/reports/daily?date=2026-12-20`)
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.summary).toEqual({
      highest: 104,
      lowest: 104,
      average: 104,
      count: 1,
    });

    // Unassigned patient MUST be rejected with 404
    const unassignedRes = await request(app)
      .get(`/api/doctor/patients/${unassignedPatient.user.id}/readings`)
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(unassignedRes.status).toBe(404);

    const unassignedReport = await request(app)
      .get(`/api/doctor/patients/${unassignedPatient.user.id}/reports/daily?date=2026-12-20`)
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(unassignedReport.status).toBe(404);
  });

  it('enforces read-only access for doctors (cannot modify or delete patient readings)', async () => {
    const { rows } = await db.query(
      'SELECT id FROM readings WHERE user_id = $1 LIMIT 1',
      [assignedPatient.user.id]
    );
    const readingId = rows[0].id;

    // Doctor cannot mutate via /api/readings/:id (ownership check returns 404)
    const editRes = await request(app)
      .put(`/api/readings/${readingId}`)
      .set('Authorization', `Bearer ${doctor.token}`)
      .send({ date: '2026-12-20', slot: 'morning_fasting', value: 200 });
    expect(editRes.status).toBe(404);

    const delRes = await request(app)
      .delete(`/api/readings/${readingId}`)
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(delRes.status).toBe(404);

    // Doctor routes expose no write endpoints
    const docWrite = await request(app)
      .delete(`/api/doctor/patients/${assignedPatient.user.id}/readings/${readingId}`)
      .set('Authorization', `Bearer ${doctor.token}`);
    expect(docWrite.status).toBe(404);
  });
});
