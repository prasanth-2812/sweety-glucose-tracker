const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const createDoctorController = require('../controllers/doctorController');

function createDoctorRouter(options = {}) {
  const router = express.Router();
  const controller = createDoctorController(options);

  // Strictly read-only endpoints scoped to authenticated doctors and their assigned patients.
  router.use(requireAuth, requireRole('doctor'));

  router.get('/patients', controller.listPatients);
  router.get('/patients/:patientId', controller.getPatient);
  router.get('/patients/:patientId/readings', controller.getPatientReadings);
  router.get('/patients/:patientId/reports/daily', controller.getPatientDailyReport);
  router.get('/patients/:patientId/reports/month-to-date', controller.getPatientMonthToDateReport);
  router.get('/patients/:patientId/reports/monthly', controller.getPatientMonthlyReport);

  return router;
}

module.exports = createDoctorRouter;
