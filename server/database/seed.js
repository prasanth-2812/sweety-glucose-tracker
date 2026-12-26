const bcrypt = require('bcrypt');
const env = require('../src/config/env');
const { getPool, closePool } = require('../src/config/db');
const { READING_SLOTS, normalizeEmail } = require('../src/utils/readingConstants');
const {
  getTodayPartsInTimezone,
  getDaysInMonth,
  getPreviousMonth,
  formatCalendarDate,
} = require('../src/utils/dateUtils');

const DEMO_USER = {
  name: 'Sweety Demo',
  email: normalizeEmail('demo@sweety.example'),
  // Local demonstration credential only; never use in production.
  password: 'SweetyDemo@123',
};

const BCRYPT_SALT_ROUNDS = 12;

const BASE_SLOT_VALUES = {
  morning_fasting: 96,
  after_breakfast: 138,
  after_lunch: 132,
  after_dinner: 128,
};

function computeSyntheticValue(slot, day, month) {
  const variation = ((day * 7 + month * 13) % 29) - 10;
  return BASE_SLOT_VALUES[slot] + variation;
}

function getSlotsForDay(day) {
  // Deterministic mix: full 4-reading days, partial days, and empty days.
  if (day % 7 === 0) {
    return [];
  }
  if (day % 5 === 0) {
    return ['morning_fasting', 'after_dinner'];
  }
  if (day % 3 === 0) {
    return ['morning_fasting', 'after_breakfast', 'after_lunch'];
  }
  return READING_SLOTS;
}

function buildSeedReadings(timezone) {
  const today = getTodayPartsInTimezone(timezone);
  const previous = getPreviousMonth(today.year, today.month);
  const previousMonthDays = getDaysInMonth(previous.year, previous.month);

  const readings = [];

  for (let day = 1; day <= previousMonthDays; day += 1) {
    const readingDate = formatCalendarDate(previous.year, previous.month, day);
    for (const slot of getSlotsForDay(day)) {
      readings.push({
        readingDate,
        slot,
        value: computeSyntheticValue(slot, day, previous.month),
      });
    }
  }

  for (let day = 1; day <= today.day; day += 1) {
    const readingDate = formatCalendarDate(today.year, today.month, day);
    for (const slot of getSlotsForDay(day)) {
      readings.push({
        readingDate,
        slot,
        value: computeSyntheticValue(slot, day, today.month),
      });
    }
  }

  return readings;
}

async function seedDatabase() {
  if (env.nodeEnv === 'production') {
    throw new Error('Demo seed script cannot run in production environment');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const passwordHash = await bcrypt.hash(DEMO_USER.password, BCRYPT_SALT_ROUNDS);

    const insertUserResult = await client.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [DEMO_USER.name, DEMO_USER.email, passwordHash]
    );

    let userId;
    let userStatus;

    if (insertUserResult.rowCount === 1) {
      userId = insertUserResult.rows[0].id;
      userStatus = 'created';
    } else {
      const existingUserResult = await client.query(
        'SELECT id FROM users WHERE email = $1',
        [DEMO_USER.email]
      );
      userId = existingUserResult.rows[0].id;
      userStatus = 'skipped (already exists)';
    }

    const readings = buildSeedReadings(env.appTimezone);
    let insertedReadings = 0;
    let skippedReadings = 0;

    for (const reading of readings) {
      const result = await client.query(
        `INSERT INTO readings (user_id, reading_date, slot, value)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
        [userId, reading.readingDate, reading.slot, reading.value]
      );

      if (result.rowCount === 1) {
        insertedReadings += 1;
      } else {
        skippedReadings += 1;
      }
    }

    await client.query('COMMIT');

    return {
      userStatus,
      email: DEMO_USER.email,
      insertedReadings,
      skippedReadings,
      totalGenerated: readings.length,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  try {
    const summary = await seedDatabase();
    console.log(`Demo user (${summary.email}): ${summary.userStatus}`);
    console.log(
      `Readings — Inserted: ${summary.insertedReadings}, Skipped: ${summary.skippedReadings}, Total planned: ${summary.totalGenerated}`
    );
  } catch (error) {
    console.error('Seed failed:', error.code || error.message);
    process.exitCode = 1;
  } finally {
    await closePool();
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  buildSeedReadings,
  seedDatabase,
};
