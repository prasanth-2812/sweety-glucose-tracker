const crypto = require('crypto');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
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
const { JWT_ALGORITHM, JWT_ISSUER, JWT_AUDIENCE } = require('../src/utils/jwt');

function makeEmail(label) {
  return `auth-${label}-${crypto.randomUUID().slice(0, 8)}@sweety.test`;
}

describe('Authentication API (sweety_test)', () => {
  const createdEmails = [];

  // Fresh high-limit app for functional tests so rate-limit state never interferes.
  const app = createApp({
    registerRateLimit: { limit: 1000 },
    loginRateLimit: { limit: 1000 },
  });

  function trackEmail(email) {
    const normalized = email.trim().toLowerCase();
    if (!createdEmails.includes(normalized)) {
      createdEmails.push(normalized);
    }
    return email;
  }

  beforeAll(async () => {
    await runMigrations(db.getPool());
  });

  afterEach(async () => {
    if (createdEmails.length > 0) {
      await db.query('DELETE FROM users WHERE email = ANY($1::text[])', [createdEmails]);
      createdEmails.length = 0;
    }
  });

  afterAll(async () => {
    await db.closePool();
  });

  describe('POST /api/auth/register', () => {
    it('registers a valid user, stores a bcrypt hash, and hides password_hash', async () => {
      const email = trackEmail(makeEmail('valid'));
      const rawPassword = 'ExamplePassword@123';

      const response = await request(app).post('/api/auth/register').send({
        name: '  Asha Rao  ',
        email: `  ${email.toUpperCase()}  `,
        password: rawPassword,
      });

      expect(response.status).toBe(201);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.message).toBe('Account created successfully.');
      expect(response.body.user).toEqual({
        id: expect.any(String),
        name: 'Asha Rao',
        email,
        role: 'patient',
      });
      expect(response.body.user.password_hash).toBeUndefined();
      expect(response.body.user.passwordHash).toBeUndefined();
      expect(response.body.token).toBeUndefined();

      const { rows } = await db.query(
        'SELECT email, password_hash FROM users WHERE id = $1',
        [response.body.user.id]
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].email).toBe(email);
      expect(rows[0].password_hash).not.toBe(rawPassword);
      expect(rows[0].password_hash).toMatch(/^\$2[aby]\$12\$/);
      expect(await bcrypt.compare(rawPassword, rows[0].password_hash)).toBe(true);
    });

    it('supports Unicode names', async () => {
      const email = trackEmail(makeEmail('unicode'));

      const response = await request(app).post('/api/auth/register').send({
        name: 'José 李明',
        email,
        password: 'ValidPassword123',
      });

      expect(response.status).toBe(201);
      expect(response.body.user.name).toBe('José 李明');
    });

    it('rejects missing required fields with 400', async () => {
      const response = await request(app).post('/api/auth/register').send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBeTruthy();
      expect(response.body.errors).toMatchObject({
        name: 'Please enter your name.',
        email: 'Please enter a valid email address.',
        password: 'Please enter a password.',
      });
    });

    it('rejects invalid email addresses with 400', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Example User',
        email: 'not-an-email',
        password: 'ValidPassword123',
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Please enter a valid email address.');
    });

    it('rejects passwords shorter than 8 characters with 400', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Example User',
        email: makeEmail('shortpw'),
        password: 'short',
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Password must contain at least 8 characters.');
    });

    it('rejects passwords exceeding 72 UTF-8 bytes with 400', async () => {
      const asciiTooLong = 'a'.repeat(73);
      const unicodeTooLong = 'é'.repeat(37); // 74 UTF-8 bytes, only 37 chars

      const asciiResponse = await request(app).post('/api/auth/register').send({
        name: 'Example User',
        email: makeEmail('longascii'),
        password: asciiTooLong,
      });
      expect(asciiResponse.status).toBe(400);
      expect(asciiResponse.body.error).toBe('Password must not exceed 72 bytes.');

      const unicodeResponse = await request(app).post('/api/auth/register').send({
        name: 'Example User',
        email: makeEmail('longutf8'),
        password: unicodeTooLong,
      });
      expect(unicodeResponse.status).toBe(400);
      expect(unicodeResponse.body.error).toBe('Password must not exceed 72 bytes.');
    });

    it('rejects duplicate normalized email with 409', async () => {
      const email = trackEmail(makeEmail('dup'));

      const first = await request(app).post('/api/auth/register').send({
        name: 'First User',
        email,
        password: 'ValidPassword123',
      });
      expect(first.status).toBe(201);

      const second = await request(app).post('/api/auth/register').send({
        name: 'Second User',
        email: `  ${email.toUpperCase()}  `,
        password: 'AnotherPassword123',
      });
      expect(second.status).toBe(409);
      expect(second.body.error).toBe('An account with this email already exists.');
    });

    it('prevents duplicate users on concurrent registration with the same email', async () => {
      const email = trackEmail(makeEmail('race'));

      const responses = await Promise.all([
        request(app).post('/api/auth/register').send({
          name: 'Race User 1',
          email,
          password: 'ValidPassword123',
        }),
        request(app).post('/api/auth/register').send({
          name: 'Race User 2',
          email: email.toUpperCase(),
          password: 'ValidPassword123',
        }),
      ]);

      const statuses = responses.map((res) => res.status).sort();
      expect(statuses).toEqual([201, 409]);

      const { rows } = await db.query(
        'SELECT COUNT(*)::int AS count FROM users WHERE email = $1',
        [email]
      );
      expect(rows[0].count).toBe(1);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with valid credentials and normalized email, returning a valid JWT', async () => {
      const email = trackEmail(makeEmail('login'));
      const password = '  KeepSpaces@123  ';

      const reg = await request(app).post('/api/auth/register').send({
        name: 'Login User',
        email,
        password,
      });
      expect(reg.status).toBe(201);

      const response = await request(app).post('/api/auth/login').send({
        email: `  ${email.toUpperCase()}  `,
        password,
      });

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.message).toBe('Login successful.');
      expect(response.body.user).toEqual({
        id: reg.body.user.id,
        name: 'Login User',
        email,
        role: 'patient',
      });
      expect(response.body.user.password_hash).toBeUndefined();
      expect(typeof response.body.token).toBe('string');

      const decoded = jwt.verify(response.body.token, TEST_JWT_SECRET, {
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      expect(decoded.sub).toBe(reg.body.user.id);
      expect(decoded.password).toBeUndefined();
      expect(decoded.password_hash).toBeUndefined();
    });

    it('returns identical generic 401 for incorrect password and unknown email', async () => {
      const email = trackEmail(makeEmail('generic'));

      await request(app).post('/api/auth/register').send({
        name: 'Generic User',
        email,
        password: 'CorrectPassword@1',
      });

      const wrongPassword = await request(app).post('/api/auth/login').send({
        email,
        password: 'WrongPassword@1',
      });

      const unknownEmail = await request(app).post('/api/auth/login').send({
        email: makeEmail('nonexistent'),
        password: 'WrongPassword@1',
      });

      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(wrongPassword.body).toEqual({ error: 'Invalid email or password.' });
      expect(unknownEmail.body).toEqual(wrongPassword.body);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the authenticated user for a valid JWT without password_hash', async () => {
      const email = trackEmail(makeEmail('me'));

      await request(app).post('/api/auth/register').send({
        name: 'Me User',
        email,
        password: 'ValidPassword123',
      });

      const loginResponse = await request(app).post('/api/auth/login').send({
        email,
        password: 'ValidPassword123',
      });

      const meResponse = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginResponse.body.token}`);

      expect(meResponse.status).toBe(200);
      expect(meResponse.headers['cache-control']).toBe('no-store');
      expect(meResponse.body.user).toEqual({
        id: loginResponse.body.user.id,
        name: 'Me User',
        email,
        role: 'patient',
        createdAt: expect.any(String),
      });
      expect(meResponse.body.user.password_hash).toBeUndefined();
    });

    it('rejects missing authorization header with 401', async () => {
      const response = await request(app).get('/api/auth/me');
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Authentication required. Please log in.');
    });

    it('rejects malformed authorization headers with 401', async () => {
      const cases = ['Token abc', 'Bearer', 'Bearer ', 'Bearer a b'];

      for (const header of cases) {
        const response = await request(app)
          .get('/api/auth/me')
          .set('Authorization', header);
        expect(response.status).toBe(401);
        expect(response.body.error).toBe('Invalid authentication token.');
      }
    });

    it('rejects tampered JWT with 401', async () => {
      const otherSecretToken = jwt.sign({}, 'different-secret-value-that-is-long-enough', {
        algorithm: JWT_ALGORITHM,
        subject: crypto.randomUUID(),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn: '1h',
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${otherSecretToken}`);

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Invalid authentication token.');
    });

    it('rejects expired JWT with 401', async () => {
      const expiredToken = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        subject: crypto.randomUUID(),
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn: -10,
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Your session has expired. Please log in again.');
    });

    it('rejects tokens with wrong issuer or wrong audience', async () => {
      const wrongIssuer = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        subject: crypto.randomUUID(),
        issuer: 'wrong-issuer',
        audience: JWT_AUDIENCE,
        expiresIn: '1h',
      });

      const wrongAudience = jwt.sign({}, TEST_JWT_SECRET, {
        algorithm: JWT_ALGORITHM,
        subject: crypto.randomUUID(),
        issuer: JWT_ISSUER,
        audience: 'wrong-audience',
        expiresIn: '1h',
      });

      const issuerRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${wrongIssuer}`);
      const audienceRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${wrongAudience}`);

      expect(issuerRes.status).toBe(401);
      expect(audienceRes.status).toBe(401);
    });

    it('rejects a valid token belonging to a deleted user', async () => {
      const email = trackEmail(makeEmail('deleted'));

      await request(app).post('/api/auth/register').send({
        name: 'Temp User',
        email,
        password: 'ValidPassword123',
      });

      const loginResponse = await request(app).post('/api/auth/login').send({
        email,
        password: 'ValidPassword123',
      });

      await db.query('DELETE FROM users WHERE id = $1', [loginResponse.body.user.id]);

      const meResponse = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${loginResponse.body.token}`);

      expect(meResponse.status).toBe(401);
    });
  });

  describe('Security protections', () => {
    it('does not allow SQL injection-like input to bypass authentication', async () => {
      const injectionEmail = "' OR '1'='1' --@example.com";

      const response = await request(app).post('/api/auth/login').send({
        email: injectionEmail,
        password: "' OR '1'='1",
      });

      expect([400, 401]).toContain(response.status);
      expect(response.body.token).toBeUndefined();
    });

    it('rate limits login attempts after the default threshold (10 per 15 min)', async () => {
      const rateLimitedApp = createApp();
      const email = makeEmail('ratelimit');

      for (let attempt = 1; attempt <= 10; attempt += 1) {
        const res = await request(rateLimitedApp).post('/api/auth/login').send({
          email,
          password: 'WrongPassword123',
        });
        expect(res.status).toBe(401);
      }

      const blocked = await request(rateLimitedApp).post('/api/auth/login').send({
        email,
        password: 'WrongPassword123',
      });

      expect(blocked.status).toBe(429);
      expect(blocked.body.error).toBe('Too many login attempts. Please try again later.');
    }, 25000);

    it('handles malformed JSON gracefully', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{invalid json');

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Invalid JSON request body.');
    });
  });
});
