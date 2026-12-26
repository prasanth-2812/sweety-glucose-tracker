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

// Local demonstration credentials only; never use in production.
const DEMO_ACCOUNTS = {
  patient: {
    name: 'Sweety Demo',
    email: normalizeEmail('demo@sweety.example'),
    password: 'SweetyDemo@123',
    role: 'patient',
  },
  patient2: {
    name: 'Arjun Mehta',
    email: normalizeEmail('patient2@sweety.example'),
    password: 'SweetyPatient@123',
    role: 'patient',
  },
  unassigned: {
    name: 'Neha Kapoor',
    email: normalizeEmail('unassigned@sweety.example'),
    password: 'SweetyPatient@123',
    role: 'patient',
  },
  doctor: {
    name: 'Dr. Maya Nair',
    email: normalizeEmail('doctor@sweety.example'),
    password: 'SweetyDoctor@123',
    role: 'doctor',
  },
};

const BCRYPT_SALT_ROUNDS = 12;

const BASE_SLOT_VALUES = {
  morning_fasting: 96,
  after_breakfast: 138,
  after_lunch: 132,
  after_dinner: 128,
};

function computeSyntheticValue(slot, day, month, offset = 0) {
  const variation = ((day * 7 + month * 13) % 29) - 10;
  return BASE_SLOT_VALUES[slot] + variation + offset;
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

function buildSeedReadings(timezone, valueOffset = 0) {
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
        value: computeSyntheticValue(slot, day, previous.month, valueOffset),
      });
    }
  }

  for (let day = 1; day <= today.day; day += 1) {
    const readingDate = formatCalendarDate(today.year, today.month, day);
    for (const slot of getSlotsForDay(day)) {
      readings.push({
        readingDate,
        slot,
        value: computeSyntheticValue(slot, day, today.month, valueOffset),
      });
    }
  }

  return readings;
}

async function ensureUser(client, account) {
  const passwordHash = await bcrypt.hash(account.password, BCRYPT_SALT_ROUNDS);
  const inserted = await client.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [account.name, account.email, passwordHash, account.role]
  );

  if (inserted.rowCount === 1) {
    return { id: inserted.rows[0].id, status: 'created' };
  }

  const existing = await client.query('SELECT id FROM users WHERE email = $1', [account.email]);
  return { id: existing.rows[0].id, status: 'skipped (already exists)' };
}

async function seedUserReadings(client, userId, readings) {
  let inserted = 0;
  let skipped = 0;

  for (const reading of readings) {
    const result = await client.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
      [userId, reading.readingDate, reading.slot, reading.value]
    );
    if (result.rowCount === 1) {
      inserted += 1;
    } else {
      skipped += 1;
    }
  }

  return { inserted, skipped };
}

async function seedDatabase() {
  if (env.nodeEnv === 'production') {
    throw new Error('Demo seed script cannot run in production environment');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const demoPatient = await ensureUser(client, DEMO_ACCOUNTS.patient);
    const assignedPatient2 = await ensureUser(client, DEMO_ACCOUNTS.patient2);
    const unassignedPatient = await ensureUser(client, DEMO_ACCOUNTS.unassigned);
    const demoDoctor = await ensureUser(client, DEMO_ACCOUNTS.doctor);

    // Preserve demo@sweety.example's original readings untouched when already seeded.
    const existingDemoCount = await client.query(
      'SELECT COUNT(*)::int AS count FROM readings WHERE user_id = $1',
      [demoPatient.id]
    );
    const primaryReadings =
      existingDemoCount.rows[0].count > 0
        ? { inserted: 0, skipped: existingDemoCount.rows[0].count }
        : await seedUserReadings(client, demoPatient.id, buildSeedReadings(env.appTimezone, 0));
    const patient2Readings = await seedUserReadings(
      client,
      assignedPatient2.id,
      buildSeedReadings(env.appTimezone, 8).slice(-60)
    );
    const unassignedReadings = await seedUserReadings(
      client,
      unassignedPatient.id,
      buildSeedReadings(env.appTimezone, -6).slice(-20)
    );

    // Assign demo patient & Arjun Mehta to Dr. Maya Nair; leave Neha Kapoor unassigned.
    for (const patientId of [demoPatient.id, assignedPatient2.id]) {
      await client.query(
        `INSERT INTO doctor_patients (doctor_id, patient_id)
         VALUES ($1, $2)
         ON CONFLICT (doctor_id, patient_id) DO NOTHING`,
        [demoDoctor.id, patientId]
      );
    }

    // Seed reminder preferences & sample in-app notifications for demo patient.
    await client.query(
      `INSERT INTO reminder_preferences (user_id, enabled, timezone)
       VALUES ($1, TRUE, $2)
       ON CONFLICT (user_id) DO NOTHING`,
      [demoPatient.id, env.appTimezone]
    );

    const today = getTodayPartsInTimezone(env.appTimezone);
    const todayStr = formatCalendarDate(today.year, today.month, today.day);
    const sampleNotifications = [
      {
        slot: 'morning_fasting',
        title: 'Morning (fasting) reading reminder',
        message: `Remember to log your Morning (fasting) glucose reading for ${todayStr}.`,
      },
      {
        slot: 'after_dinner',
        title: 'After dinner reading reminder',
        message: `Remember to log your After dinner glucose reading for ${todayStr}.`,
      },
    ];

    for (const note of sampleNotifications) {
      await client.query(
        `INSERT INTO notifications (user_id, slot, notification_date, title, message)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (user_id, notification_date, slot) DO NOTHING`,
        [demoPatient.id, note.slot, todayStr, note.title, note.message]
      );
    }

    await client.query('COMMIT');

    return {
      accounts: {
        patient: demoPatient.status,
        patient2: assignedPatient2.status,
        unassigned: unassignedPatient.status,
        doctor: demoDoctor.status,
      },
      primaryReadings,
      patient2Readings,
      unassignedReadings,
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
    console.log('Seed accounts:', JSON.stringify(summary.accounts));
    console.log('Demo patient readings:', JSON.stringify(summary.primaryReadings));
    console.log('Assigned patient 2 readings:', JSON.stringify(summary.patient2Readings));
    console.log('Unassigned patient readings:', JSON.stringify(summary.unassignedReadings));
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
  DEMO_ACCOUNTS,
  buildSeedReadings,
  seedDatabase,
};
