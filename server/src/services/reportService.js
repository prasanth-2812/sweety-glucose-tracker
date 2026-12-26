const db = require('../config/db');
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

  return {
    date,
    startDate: date,
    endDate: date,
    summary,
    slots,
  };
}

async function getMonthToDateReport(userId, referenceDate) {
  const [year, month] = referenceDate.split('-').map(Number);
  const startDate = formatCalendarDate(year, month, 1);
  const endDate = referenceDate;
  const summary = await getRangeSummary(userId, startDate, endDate);

  return {
    startDate,
    endDate,
    summary,
  };
}

async function getPreviousMonthReport(userId, referenceDate) {
  const [year, month] = referenceDate.split('-').map(Number);
  const previous = getPreviousMonth(year, month);
  const lastDay = getDaysInMonth(previous.year, previous.month);

  const startDate = formatCalendarDate(previous.year, previous.month, 1);
  const endDate = formatCalendarDate(previous.year, previous.month, lastDay);
  const summary = await getRangeSummary(userId, startDate, endDate);

  return {
    startDate,
    endDate,
    summary,
  };
}

module.exports = {
  getDailyReport,
  getMonthToDateReport,
  getPreviousMonthReport,
};
