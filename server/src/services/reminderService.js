const db = require('../config/db');
const env = require('../config/env');
const { createHttpError } = require('./authService');
const { getSlotLabel, READING_SLOTS } = require('../constants/readingSlots');
const { getTodayDateInTimezone } = require('../utils/dateUtils');

const DEFAULT_PREFERENCES = {
  enabled: false,
  morningFastingTime: '07:30',
  afterBreakfastTime: '10:00',
  afterLunchTime: '14:30',
  afterDinnerTime: '21:00',
  timezone: env.appTimezone,
};

const SLOT_TIME_COLUMN = {
  morning_fasting: 'morning_fasting_time',
  after_breakfast: 'after_breakfast_time',
  after_lunch: 'after_lunch_time',
  after_dinner: 'after_dinner_time',
};

function getCurrentTimeInTimezone(timezone, referenceDate = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(referenceDate);
  const hour = parts.find((part) => part.type === 'hour').value;
  const minute = parts.find((part) => part.type === 'minute').value;
  return `${hour === '24' ? '00' : hour}:${minute}`;
}

function formatPreferences(row) {
  if (!row) {
    return { ...DEFAULT_PREFERENCES, updatedAt: null };
  }

  return {
    enabled: Boolean(row.enabled),
    morningFastingTime: row.morning_fasting_time,
    afterBreakfastTime: row.after_breakfast_time,
    afterLunchTime: row.after_lunch_time,
    afterDinnerTime: row.after_dinner_time,
    timezone: row.timezone,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
  };
}

function formatNotification(row) {
  return {
    id: row.id,
    slot: row.slot,
    date: row.notification_date,
    title: row.title,
    message: row.message,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

async function getReminderPreferences(userId) {
  const result = await db.query(
    `SELECT enabled, morning_fasting_time, after_breakfast_time, after_lunch_time,
            after_dinner_time, timezone, updated_at
     FROM reminder_preferences
     WHERE user_id = $1`,
    [userId]
  );

  return formatPreferences(result.rows[0]);
}

async function updateReminderPreferences(userId, prefs) {
  const result = await db.query(
    `INSERT INTO reminder_preferences (
       user_id, enabled, morning_fasting_time, after_breakfast_time,
       after_lunch_time, after_dinner_time, timezone, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       enabled = EXCLUDED.enabled,
       morning_fasting_time = EXCLUDED.morning_fasting_time,
       after_breakfast_time = EXCLUDED.after_breakfast_time,
       after_lunch_time = EXCLUDED.after_lunch_time,
       after_dinner_time = EXCLUDED.after_dinner_time,
       timezone = EXCLUDED.timezone,
       updated_at = NOW()
     RETURNING enabled, morning_fasting_time, after_breakfast_time, after_lunch_time,
               after_dinner_time, timezone, updated_at`,
    [
      userId,
      prefs.enabled,
      prefs.morningFastingTime,
      prefs.afterBreakfastTime,
      prefs.afterLunchTime,
      prefs.afterDinnerTime,
      prefs.timezone || env.appTimezone,
    ]
  );

  return formatPreferences(result.rows[0]);
}

async function processReminderJob({ userId, slot, date }) {
  const prefResult = await db.query(
    'SELECT enabled FROM reminder_preferences WHERE user_id = $1',
    [userId]
  );

  if (prefResult.rowCount === 0 || !prefResult.rows[0].enabled) {
    return { status: 'skipped_disabled' };
  }

  const readingResult = await db.query(
    'SELECT id FROM readings WHERE user_id = $1 AND reading_date = $2 AND slot = $3',
    [userId, date, slot]
  );

  if (readingResult.rowCount > 0) {
    return { status: 'skipped_reading_exists' };
  }

  const slotLabel = getSlotLabel(slot);
  const title = `${slotLabel} reading reminder`;
  const message = `You have not logged your ${slotLabel} glucose reading for ${date} yet.`;

  const insertResult = await db.query(
    `INSERT INTO notifications (user_id, slot, notification_date, title, message)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, notification_date, slot) DO NOTHING
     RETURNING id`,
    [userId, slot, date, title, message]
  );

  if (insertResult.rowCount === 0) {
    return { status: 'skipped_duplicate' };
  }

  return { status: 'created', notificationId: insertResult.rows[0].id };
}

async function enqueueDueReminders(enqueueFn, referenceDate = new Date()) {
  const { rows } = await db.query(
    `SELECT user_id, morning_fasting_time, after_breakfast_time, after_lunch_time,
            after_dinner_time, timezone
     FROM reminder_preferences
     WHERE enabled = TRUE`
  );

  let enqueued = 0;

  for (const row of rows) {
    const timezone = row.timezone || env.appTimezone;
    const today = getTodayDateInTimezone(timezone, referenceDate);
    const currentTime = getCurrentTimeInTimezone(timezone, referenceDate);

    for (const slot of READING_SLOTS) {
      const scheduledTime = row[SLOT_TIME_COLUMN[slot]];
      if (scheduledTime <= currentTime) {
        const result = await enqueueFn({
          userId: row.user_id,
          date: today,
          slot,
        });
        if (result?.queued) {
          enqueued += 1;
        }
      }
    }
  }

  return { enqueued };
}

async function listNotifications(userId) {
  const [listResult, unreadResult] = await Promise.all([
    db.query(
      `SELECT id, slot, notification_date, title, message, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId]
    ),
    db.query(
      `SELECT COUNT(*)::int AS unread_count
       FROM notifications
       WHERE user_id = $1 AND is_read = FALSE`,
      [userId]
    ),
  ]);

  return {
    notifications: listResult.rows.map(formatNotification),
    unreadCount: Number(unreadResult.rows[0].unread_count) || 0,
  };
}

async function markNotificationRead(userId, notificationId) {
  const result = await db.query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, slot, notification_date, title, message, is_read, created_at`,
    [notificationId, userId]
  );

  if (result.rowCount === 0) {
    throw createHttpError(404, 'Notification not found.');
  }

  return formatNotification(result.rows[0]);
}

async function markAllNotificationsRead(userId) {
  const result = await db.query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId]
  );

  return { updatedCount: result.rowCount };
}

module.exports = {
  DEFAULT_PREFERENCES,
  getCurrentTimeInTimezone,
  getReminderPreferences,
  updateReminderPreferences,
  processReminderJob,
  enqueueDueReminders,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
