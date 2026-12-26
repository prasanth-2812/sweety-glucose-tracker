import api from './api';

export async function getHealthStatus(signal) {
  const response = await api.get('/health', { signal });
  return response.data;
}
