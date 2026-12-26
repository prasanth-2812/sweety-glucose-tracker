const { createHttpError } = require('../services/authService');
const { isValidUuid } = require('../utils/jwt');
const { validateReadingListQuery } = require('../validators/readingValidator');
const { validateReportQuery } = require('../validators/reportValidator');
const { listReadings } = require('../services/readingService');
const {
  getDailyReport,
  getMonthToDateReport,
  getPreviousMonthReport,
} = require('../services/reportService');
const { listAssignedPatients, getAssignedPatient } = require('../services/doctorService');

function createDoctorController(options = {}) {
  const validationOptions = {
    now: options.now,
    timezone: options.timezone,
  };

  function assertValidPatientId(patientId) {
    if (!isValidUuid(patientId)) {
      throw createHttpError(400, 'Invalid patient ID.');
    }
  }

  async function listPatients(req, res) {
    res.set('Cache-Control', 'no-store');
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const result = await listAssignedPatients(req.user.id, search);
    return res.status(200).json(result);
  }

  async function getPatient(req, res) {
    res.set('Cache-Control', 'no-store');
    assertValidPatientId(req.params.patientId);
    const patient = await getAssignedPatient(req.user.id, req.params.patientId);
    return res.status(200).json({ patient });
  }

  async function getPatientReadings(req, res) {
    res.set('Cache-Control', 'no-store');
    assertValidPatientId(req.params.patientId);
    await getAssignedPatient(req.user.id, req.params.patientId);

    const validation = validateReadingListQuery(req.query);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message, validation.errors);
    }

    const result = await listReadings(req.params.patientId, validation.filters);
    return res.status(200).json(result);
  }

  async function getPatientDailyReport(req, res) {
    res.set('Cache-Control', 'no-store');
    assertValidPatientId(req.params.patientId);
    await getAssignedPatient(req.user.id, req.params.patientId);

    const validation = validateReportQuery(req.query, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message);
    }

    const report = await getDailyReport(req.params.patientId, validation.date);
    return res.status(200).json(report);
  }

  async function getPatientMonthToDateReport(req, res) {
    res.set('Cache-Control', 'no-store');
    assertValidPatientId(req.params.patientId);
    await getAssignedPatient(req.user.id, req.params.patientId);

    const validation = validateReportQuery(req.query, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message);
    }

    const report = await getMonthToDateReport(req.params.patientId, validation.date);
    return res.status(200).json(report);
  }

  async function getPatientMonthlyReport(req, res) {
    res.set('Cache-Control', 'no-store');
    assertValidPatientId(req.params.patientId);
    await getAssignedPatient(req.user.id, req.params.patientId);

    const validation = validateReportQuery(req.query, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message);
    }

    const report = await getPreviousMonthReport(req.params.patientId, validation.date);
    return res.status(200).json(report);
  }

  return {
    listPatients,
    getPatient,
    getPatientReadings,
    getPatientDailyReport,
    getPatientMonthToDateReport,
    getPatientMonthlyReport,
  };
}

module.exports = createDoctorController;
