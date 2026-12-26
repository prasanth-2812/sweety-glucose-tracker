import api from './api';

export async function getDailyReport(date, signal) {
  const params = date ? { date } : {};
  const response = await api.get('/reports/daily', { params, signal });
  return response.data;
}

export async function getMonthToDateReport(date, signal) {
  const params = date ? { date } : {};
  const response = await api.get('/reports/month-to-date', { params, signal });
  return response.data;
}

export async function getMonthlyReport(date, signal) {
  const params = date ? { date } : {};
  const response = await api.get('/reports/monthly', { params, signal });
  return response.data;
}
