const db = require('../config/db');
const { getCachedReport, setCachedReport } = require('./reportCacheService');
const {
  READING_SLOTS,
  READING_SLOT_LABELS,
  READING_SLOT_ORDER_SQL,
} = require('../constants/readingSlots');
const {
  getDaysInMonth,
  getPreviousMonth,
  formatCalendarDate,
} = require('../utils/dateUtils');

function formatSummary(row) {
  const count = Number(row.count) || 0;
  if (count === 0) {
    return {
      highest: null,
      lowest: null,
      average: null,
      count: 0,
    };
  }

  return {
    highest: Number(row.highest),
    lowest: Number(row.lowest),
    average: Number(row.average),
    count,
  };
}

function formatReading(row) {
  return {
    id: row.id,
    date: row.reading_date,
    slot: row.slot,
    value: Number(row.value),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
  };
}

async function getRangeSummary(userId, startDate, endDate) {
  const { rows } = await db.query(
    `SELECT
       MAX(value)::int AS highest,
       MIN(value)::int AS lowest,
       ROUND(AVG(value), 1)::float8 AS average,
       COUNT(*)::int AS count
     FROM readings
     WHERE user_id = $1
       AND reading_date BETWEEN $2 AND $3`,
    [userId, startDate, endDate]
  );

  return formatSummary(rows[0]);
}

async function getDailyReport(userId, date) {
  const cached = await getCachedReport(userId, 'daily', date);
  if (cached.hit) {
    return cached.data;
  }

  const [summary, readingsResult] = await Promise.all([
    getRangeSummary(userId, date, date),
    db.query(
      `SELECT id, reading_date, slot, value, created_at, updated_at
       FROM readings
       WHERE user_id = $1 AND reading_date = $2
       ORDER BY ${READING_SLOT_ORDER_SQL} ASC`,
      [userId, date]
    ),
  ]);

  const readingsBySlot = new Map(
    readingsResult.rows.map((row) => [row.slot, formatReading(row)])
  );

  const slots = READING_SLOTS.map((slot) => ({
    slot,
    label: READING_SLOT_LABELS[slot],
    reading: readingsBySlot.get(slot) || null,
  }));

  const report = {
    date,
    startDate: date,
    endDate: date,
    summary,
    slots,
  };

  await setCachedReport(userId, cached.version, 'daily', date, report);
  return report;
}

function buildDateRange(startDate, endDate) {
  const dates = [];
  const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
  const [endYear, endMonth, endDay] = endDate.split('-').map(Number);

  let current = new Date(Date.UTC(startYear, startMonth - 1, startDay));
  const end = new Date(Date.UTC(endYear, endMonth - 1, endDay));

  while (current <= end) {
    dates.push(
      formatCalendarDate(
        current.getUTCFullYear(),
        current.getUTCMonth() + 1,
        current.getUTCDate()
      )
    );
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}

async function getDailySeries(userId, startDate, endDate) {
  const { rows } = await db.query(
    `SELECT
       reading_date,
       ROUND(AVG(value), 1)::float8 AS average,
       COUNT(*)::int AS count
     FROM readings
     WHERE user_id = $1
       AND reading_date BETWEEN $2 AND $3
     GROUP BY reading_date
     ORDER BY reading_date ASC`,
    [userId, startDate, endDate]
  );

  if (rows.length === 0) {
    return [];
  }

  const byDate = new Map(
    rows.map((row) => [
      row.reading_date,
      { average: Number(row.average), count: Number(row.count) },
    ])
  );

  return buildDateRange(startDate, endDate).map((date) => {
    const entry = byDate.get(date);
    return {
      date,
      average: entry ? entry.average : null,
      count: entry ? entry.count : 0,
    };
  });
}

async function getMonthToDateReport(userId, referenceDate) {
  const cached = await getCachedReport(userId, 'month_to_date', referenceDate);
  if (cached.hit) {
    return cached.data;
  }

  const [year, month] = referenceDate.split('-').map(Number);
  const startDate = formatCalendarDate(year, month, 1);
  const endDate = referenceDate;
  const [summary, dailySeries] = await Promise.all([
    getRangeSummary(userId, startDate, endDate),
    getDailySeries(userId, startDate, endDate),
  ]);

  const report = {
    startDate,
    endDate,
    summary,
    dailySeries,
  };

  await setCachedReport(userId, cached.version, 'month_to_date', referenceDate, report);
  return report;
}

async function getPreviousMonthReport(userId, referenceDate) {
  const cached = await getCachedReport(userId, 'monthly', referenceDate);
  if (cached.hit) {
    return cached.data;
  }

  const [year, month] = referenceDate.split('-').map(Number);
  const previous = getPreviousMonth(year, month);
  const lastDay = getDaysInMonth(previous.year, previous.month);

  const startDate = formatCalendarDate(previous.year, previous.month, 1);
  const endDate = formatCalendarDate(previous.year, previous.month, lastDay);
  const [summary, dailySeries] = await Promise.all([
    getRangeSummary(userId, startDate, endDate),
    getDailySeries(userId, startDate, endDate),
  ]);

  const report = {
    startDate,
    endDate,
    summary,
    dailySeries,
  };

  await setCachedReport(userId, cached.version, 'monthly', referenceDate, report);
  return report;
}

module.exports = {
  getDailyReport,
  getMonthToDateReport,
  getPreviousMonthReport,
};
