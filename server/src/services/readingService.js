const db = require('../config/db');
const { createHttpError } = require('./authService');
const { invalidateUserReports } = require('./reportCacheService');
const {
  READING_SLOT_ORDER_SQL,
  MAX_READINGS_PER_DAY,
  getDuplicateSlotMessage,
} = require('../constants/readingSlots');

const READING_NOT_FOUND_MESSAGE = 'Reading not found.';
const MAX_DAILY_READINGS_MESSAGE = `You can add only ${MAX_READINGS_PER_DAY} readings per day.`;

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

async function resolveConflictError(userId, date, slot, excludeReadingId = null) {
  const params = [userId, date, slot];
  let excludeClause = '';

  if (excludeReadingId) {
    params.push(excludeReadingId);
    excludeClause = 'AND id <> $4';
  }

  const { rows } = await db.query(
    `SELECT
       COUNT(*)::int AS day_count,
       COALESCE(BOOL_OR(slot = $3), false) AS slot_exists
     FROM readings
     WHERE user_id = $1 AND reading_date = $2 ${excludeClause}`,
    params
  );

  const { day_count: dayCount, slot_exists: slotExists } = rows[0];

  // Prioritize the daily limit message when the target date already has 4 readings.
  if (dayCount >= MAX_READINGS_PER_DAY) {
    return createHttpError(409, MAX_DAILY_READINGS_MESSAGE);
  }

  if (slotExists) {
    return createHttpError(409, getDuplicateSlotMessage(slot));
  }

  return null;
}

async function createReading(userId, { date, slot, value }) {
  const preCheckConflict = await resolveConflictError(userId, date, slot);
  if (preCheckConflict) {
    throw preCheckConflict;
  }

  try {
    const result = await db.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4)
       RETURNING id, reading_date, slot, value, created_at, updated_at`,
      [userId, date, slot, value]
    );

    const reading = formatReading(result.rows[0]);
    await invalidateUserReports(userId);
    return reading;
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'uq_readings_user_date_slot') {
      const conflictError = await resolveConflictError(userId, date, slot);
      throw conflictError || createHttpError(409, getDuplicateSlotMessage(slot));
    }
    throw error;
  }
}

async function listReadings(userId, filters = {}) {
  const conditions = ['user_id = $1'];
  const params = [userId];

  if (filters.date) {
    params.push(filters.date);
    conditions.push(`reading_date = $${params.length}`);
  } else if (filters.startDate && filters.endDate) {
    params.push(filters.startDate, filters.endDate);
    conditions.push(`reading_date BETWEEN $${params.length - 1} AND $${params.length}`);
  }

  const whereClause = conditions.join(' AND ');

  if (filters.pagination) {
    const { page, limit } = filters.pagination;
    const offset = (page - 1) * limit;

    const countResult = await db.query(
      `SELECT COUNT(*)::int AS total_count
       FROM readings
       WHERE ${whereClause}`,
      params
    );
    const totalCount = Number(countResult.rows[0].total_count) || 0;
    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit);

    const dataParams = [...params, limit, offset];
    const result = await db.query(
      `SELECT id, reading_date, slot, value, created_at, updated_at
       FROM readings
       WHERE ${whereClause}
       ORDER BY reading_date DESC, ${READING_SLOT_ORDER_SQL} ASC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    const readings = result.rows.map(formatReading);
    return {
      readings,
      count: readings.length,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
      },
    };
  }

  const result = await db.query(
    `SELECT id, reading_date, slot, value, created_at, updated_at
     FROM readings
     WHERE ${whereClause}
     ORDER BY reading_date DESC, ${READING_SLOT_ORDER_SQL} ASC`,
    params
  );

  const readings = result.rows.map(formatReading);
  return {
    readings,
    count: readings.length,
  };
}

async function getReadingById(userId, readingId) {
  const result = await db.query(
    `SELECT id, reading_date, slot, value, created_at, updated_at
     FROM readings
     WHERE id = $1 AND user_id = $2`,
    [readingId, userId]
  );

  if (result.rowCount === 0) {
    throw createHttpError(404, READING_NOT_FOUND_MESSAGE);
  }

  return formatReading(result.rows[0]);
}

async function updateReading(userId, readingId, { date, slot, value }) {
  // Confirm ownership before checking target date/slot conflicts.
  const existing = await db.query(
    'SELECT id FROM readings WHERE id = $1 AND user_id = $2',
    [readingId, userId]
  );

  if (existing.rowCount === 0) {
    throw createHttpError(404, READING_NOT_FOUND_MESSAGE);
  }

  const preCheckConflict = await resolveConflictError(userId, date, slot, readingId);
  if (preCheckConflict) {
    throw preCheckConflict;
  }

  try {
    const result = await db.query(
      `UPDATE readings
       SET reading_date = $1,
           slot = $2,
           value = $3,
           updated_at = NOW()
       WHERE id = $4 AND user_id = $5
       RETURNING id, reading_date, slot, value, created_at, updated_at`,
      [date, slot, value, readingId, userId]
    );

    if (result.rowCount === 0) {
      throw createHttpError(404, READING_NOT_FOUND_MESSAGE);
    }

    const reading = formatReading(result.rows[0]);
    await invalidateUserReports(userId);
    return reading;
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'uq_readings_user_date_slot') {
      const conflictError = await resolveConflictError(userId, date, slot, readingId);
      throw conflictError || createHttpError(409, getDuplicateSlotMessage(slot));
    }
    throw error;
  }
}

async function deleteReading(userId, readingId) {
  const result = await db.query(
    `DELETE FROM readings
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [readingId, userId]
  );

  if (result.rowCount === 0) {
    throw createHttpError(404, READING_NOT_FOUND_MESSAGE);
  }

  await invalidateUserReports(userId);
}

module.exports = {
  createReading,
  listReadings,
  getReadingById,
  updateReading,
  deleteReading,
};
