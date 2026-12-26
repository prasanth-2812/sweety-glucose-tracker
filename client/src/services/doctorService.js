import api from './api';

export async function listAssignedPatients(search = '', signal) {
  const params = search.trim() ? { search: search.trim() } : {};
  const response = await api.get('/doctor/patients', { params, signal });
  return response.data;
}

export async function getAssignedPatient(patientId, signal) {
  const response = await api.get(`/doctor/patients/${patientId}`, { signal });
  return response.data;
}

export async function getPatientReadings(patientId, params = {}, signal) {
  const response = await api.get(`/doctor/patients/${patientId}/readings`, {
    params,
    signal,
  });
  return response.data;
}

export async function getPatientReport(patientId, type, date, signal) {
  const endpointMap = {
    daily: 'daily',
    mtd: 'month-to-date',
    monthly: 'monthly',
  };
  const params = date ? { date } : {};
  const response = await api.get(
    `/doctor/patients/${patientId}/reports/${endpointMap[type]}`,
    { params, signal }
  );
  return response.data;
}
