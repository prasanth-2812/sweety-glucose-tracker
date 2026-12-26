const env = require('../config/env');
const { createHttpError } = require('../services/authService');
const { isValidUuid } = require('../utils/jwt');
const { validateReminderPreferences } = require('../validators/reminderValidator');
const {
  getReminderPreferences,
  updateReminderPreferences,
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = require('../services/reminderService');

async function getPreferences(req, res) {
  res.set('Cache-Control', 'no-store');
  const preferences = await getReminderPreferences(req.user.id);
  return res.status(200).json({ preferences });
}

async function savePreferences(req, res) {
  res.set('Cache-Control', 'no-store');
  const validation = validateReminderPreferences(req.body, env.appTimezone);
  if (!validation.isValid) {
    throw createHttpError(400, validation.message, validation.errors);
  }

  const preferences = await updateReminderPreferences(req.user.id, validation.data);
  return res.status(200).json({
    message: 'Reminder preferences saved.',
    preferences,
  });
}

async function getNotifications(req, res) {
  res.set('Cache-Control', 'no-store');
  const data = await listNotifications(req.user.id);
  return res.status(200).json(data);
}

async function readNotification(req, res) {
  res.set('Cache-Control', 'no-store');
  if (!isValidUuid(req.params.id)) {
    throw createHttpError(400, 'Invalid notification ID.');
  }

  const notification = await markNotificationRead(req.user.id, req.params.id);
  return res.status(200).json({ notification });
}

async function readAllNotifications(req, res) {
  res.set('Cache-Control', 'no-store');
  const result = await markAllNotificationsRead(req.user.id);
  return res.status(200).json({
    message: 'All notifications marked as read.',
    ...result,
  });
}

module.exports = {
  getPreferences,
  savePreferences,
  getNotifications,
  readNotification,
  readAllNotifications,
};
