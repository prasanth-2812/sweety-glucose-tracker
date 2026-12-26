const crypto = require('crypto');
const env = require('../src/config/env');
const { createPool } = require('../src/config/db');
const { runMigrations } = require('../database/migrate');
const { READING_SLOTS, normalizeEmail } = require('../src/utils/readingConstants');
const { assertSafeTestDatabaseUrl } = require('./testDb');

assertSafeTestDatabaseUrl(env.testDatabaseUrl, env.databaseUrl);

const testPool = createPool(env.testDatabaseUrl);

async function insertUser(client, overrides = {}) {
  const uniqueSuffix = crypto.randomUUID().slice(0, 8);
  const name = overrides.name ?? 'Test Patient';
  const email = overrides.email ?? normalizeEmail(`patient-${uniqueSuffix}@sweety.test`);
  const passwordHash = overrides.passwordHash ?? 'hashed-password-placeholder';

  const result = await client.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, name, email, created_at`,
    [name, email, passwordHash]
  );

  return result.rows[0];
}

async function expectQueryError(client, savepointName, queryFn, expectedCode, expectedConstraint) {
  await client.query(`SAVEPOINT ${savepointName}`);
  let caughtError = null;

  try {
    await queryFn();
  } catch (error) {
    caughtError = error;
  } finally {
    await client.query(`ROLLBACK TO SAVEPOINT ${savepointName}`);
    await client.query(`RELEASE SAVEPOINT ${savepointName}`);
  }

  expect(caughtError).not.toBeNull();
  expect(caughtError.code).toBe(expectedCode);
  if (expectedConstraint) {
    expect(caughtError.constraint).toBe(expectedConstraint);
  }
}

describe('PostgreSQL schema constraints (sweety_test)', () => {
  let client;

  beforeAll(async () => {
    await runMigrations(testPool);
  });

  afterAll(async () => {
    await testPool.end();
  });

  beforeEach(async () => {
    client = await testPool.connect();
    await client.query('BEGIN');
  });

  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });

  it('inserts a valid user', async () => {
    const user = await insertUser(client, {
      name: 'Valid User',
      email: normalizeEmail('valid@sweety.test'),
    });

    expect(user.id).toBeDefined();
    expect(user.name).toBe('Valid User');
    expect(user.email).toBe('valid@sweety.test');
    expect(user.created_at).toBeInstanceOf(Date);
  });

  it('rejects duplicate normalized emails and unnormalized email format', async () => {
    await insertUser(client, { email: normalizeEmail('  Alice@Sweety.Test  ') });

    await expectQueryError(
      client,
      'sp_dup_email',
      () => insertUser(client, { email: normalizeEmail('ALICE@sweety.test') }),
      '23505',
      'uq_users_email'
    );

    await expectQueryError(
      client,
      'sp_unnormalized_email',
      () =>
        client.query(
          'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)',
          ['Raw Email', 'Alice@Sweety.Test', 'hash']
        ),
      '23514',
      'chk_users_email_normalized'
    );
  });

  it('inserts a valid glucose reading and returns DATE as YYYY-MM-DD', async () => {
    const user = await insertUser(client);
    const result = await client.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, reading_date, slot, value, created_at, updated_at`,
      [user.id, '2026-05-10', 'morning_fasting', 102]
    );

    expect(result.rows[0].reading_date).toBe('2026-05-10');
    expect(result.rows[0].slot).toBe('morning_fasting');
    expect(result.rows[0].value).toBe(102);
  });

  it('accepts glucose values of 40 and 600', async () => {
    const user = await insertUser(client);

    await client.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [user.id, '2026-05-10', 'morning_fasting', 40]
    );
    await client.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [user.id, '2026-05-10', 'after_dinner', 600]
    );

    const { rows } = await client.query(
      'SELECT value FROM readings WHERE user_id = $1 ORDER BY value ASC',
      [user.id]
    );
    expect(rows.map((row) => row.value)).toEqual([40, 600]);
  });

  it('rejects glucose values of 39 and 601', async () => {
    const user = await insertUser(client);

    await expectQueryError(
      client,
      'sp_val_39',
      () =>
        client.query(
          'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
          [user.id, '2026-05-10', 'morning_fasting', 39]
        ),
      '23514',
      'chk_readings_value_range'
    );

    await expectQueryError(
      client,
      'sp_val_601',
      () =>
        client.query(
          'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
          [user.id, '2026-05-10', 'after_lunch', 601]
        ),
      '23514',
      'chk_readings_value_range'
    );
  });

  it('rejects invalid slot identifiers', async () => {
    const user = await insertUser(client);

    await expectQueryError(
      client,
      'sp_invalid_slot',
      () =>
        client.query(
          'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
          [user.id, '2026-05-10', 'bedtime', 110]
        ),
      '23514',
      'chk_readings_slot_valid'
    );
  });

  it('rejects duplicate readings for the same user, date, and slot', async () => {
    const user = await insertUser(client);

    await client.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [user.id, '2026-05-10', 'after_breakfast', 140]
    );

    await expectQueryError(
      client,
      'sp_dup_reading',
      () =>
        client.query(
          'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
          [user.id, '2026-05-10', 'after_breakfast', 145]
        ),
      '23505',
      'uq_readings_user_date_slot'
    );
  });

  it('allows different users to record the same date and slot', async () => {
    const userOne = await insertUser(client);
    const userTwo = await insertUser(client);

    await client.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [userOne.id, '2026-05-10', 'morning_fasting', 95]
    );
    await client.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [userTwo.id, '2026-05-10', 'morning_fasting', 105]
    );

    const { rows } = await client.query(
      'SELECT COUNT(*)::int AS count FROM readings WHERE reading_date = $1 AND slot = $2',
      ['2026-05-10', 'morning_fasting']
    );
    expect(rows[0].count).toBe(2);
  });

  it('allows all four slots for a single user on one date', async () => {
    const user = await insertUser(client);

    for (const [index, slot] of READING_SLOTS.entries()) {
      await client.query(
        'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
        [user.id, '2026-05-10', slot, 100 + index * 15]
      );
    }

    const { rows } = await client.query(
      'SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1 AND reading_date = $2',
      [user.id, '2026-05-10']
    );
    expect(rows[0].count).toBe(4);
  });

  it('rejects a reading referencing a nonexistent user', async () => {
    const nonexistentUserId = crypto.randomUUID();

    await expectQueryError(
      client,
      'sp_missing_user',
      () =>
        client.query(
          'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
          [nonexistentUserId, '2026-05-10', 'morning_fasting', 98]
        ),
      '23503',
      'fk_readings_user_id'
    );
  });

  it('cascades deletion of a user to their readings', async () => {
    const user = await insertUser(client);

    await client.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [user.id, '2026-05-10', 'morning_fasting', 95]
    );
    await client.query(
      'INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)',
      [user.id, '2026-05-10', 'after_dinner', 130]
    );

    await client.query('DELETE FROM users WHERE id = $1', [user.id]);

    const { rows } = await client.query(
      'SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1',
      [user.id]
    );
    expect(rows[0].count).toBe(0);
  });
});
