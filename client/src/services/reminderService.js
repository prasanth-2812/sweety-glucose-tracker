import api from './api';

export async function getReminderPreferences(signal) {
  const response = await api.get('/reminders/preferences', { signal });
  return response.data;
}

export async function saveReminderPreferences(preferences) {
  const response = await api.put('/reminders/preferences', preferences);
  return response.data;
}

export async function listNotifications(signal) {
  const response = await api.get('/notifications', { signal });
  return response.data;
}

export async function markNotificationRead(id) {
  const response = await api.patch(`/notifications/${id}/read`);
  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await api.patch('/notifications/read-all');
  return response.data;
}
