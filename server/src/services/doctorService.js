const db = require('../config/db');
const { createHttpError } = require('./authService');

const PATIENT_NOT_FOUND_MESSAGE = 'Patient not found.';

async function listAssignedPatients(doctorId, search = '') {
  const params = [doctorId];
  let searchClause = '';

  const trimmed = typeof search === 'string' ? search.trim() : '';
  if (trimmed.length > 0) {
    params.push(`%${trimmed}%`);
    searchClause = 'AND (u.name ILIKE $2 OR u.email ILIKE $2)';
  }

  const { rows } = await db.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.created_at,
       dp.created_at AS assigned_at,
       COUNT(r.id)::int AS reading_count,
       MAX(r.reading_date) AS latest_reading_date
     FROM doctor_patients dp
     INNER JOIN users u ON u.id = dp.patient_id
     LEFT JOIN readings r ON r.user_id = u.id
     WHERE dp.doctor_id = $1
       AND u.role = 'patient'
       ${searchClause}
     GROUP BY u.id, dp.created_at
     ORDER BY u.name ASC`,
    params
  );

  const patients = rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    readingCount: Number(row.reading_count) || 0,
    latestReadingDate: row.latest_reading_date || null,
    assignedAt: row.assigned_at instanceof Date ? row.assigned_at.toISOString() : row.assigned_at,
  }));

  return {
    patients,
    count: patients.length,
  };
}

async function getAssignedPatient(doctorId, patientId) {
  const { rows } = await db.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       dp.created_at AS assigned_at,
       COUNT(r.id)::int AS reading_count,
       MAX(r.reading_date) AS latest_reading_date
     FROM doctor_patients dp
     INNER JOIN users u ON u.id = dp.patient_id
     LEFT JOIN readings r ON r.user_id = u.id
     WHERE dp.doctor_id = $1
       AND dp.patient_id = $2
       AND u.role = 'patient'
     GROUP BY u.id, dp.created_at`,
    [doctorId, patientId]
  );

  if (rows.length === 0) {
    throw createHttpError(404, PATIENT_NOT_FOUND_MESSAGE);
  }

  const row = rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    readingCount: Number(row.reading_count) || 0,
    latestReadingDate: row.latest_reading_date || null,
    assignedAt: row.assigned_at instanceof Date ? row.assigned_at.toISOString() : row.assigned_at,
  };
}

module.exports = {
  listAssignedPatients,
  getAssignedPatient,
};
