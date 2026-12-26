import api from './api';

export async function listReadings(params = {}, signal) {
  const query = {};
  if (params.date) {
    query.date = params.date;
  } else if (params.startDate && params.endDate) {
    query.startDate = params.startDate;
    query.endDate = params.endDate;
  }

  if (params.page !== undefined) {
    query.page = params.page;
  }
  if (params.limit !== undefined) {
    query.limit = params.limit;
  }

  const response = await api.get('/readings', { params: query, signal });
  return response.data;
}

export async function createReading({ date, slot, value }) {
  const response = await api.post('/readings', { date, slot, value });
  return response.data;
}

export async function updateReading(id, { date, slot, value }) {
  const response = await api.put(`/readings/${id}`, { date, slot, value });
  return response.data;
}

export async function deleteReading(id) {
  const response = await api.delete(`/readings/${id}`);
  return response.data;
}
