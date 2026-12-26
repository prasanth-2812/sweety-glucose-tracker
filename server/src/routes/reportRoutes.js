const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const createReportController = require('../controllers/reportController');

function createReportRouter(options = {}) {
  const router = express.Router();
  const controller = createReportController(options);

  router.use(requireAuth);

  router.get('/daily', controller.daily);
  router.get('/month-to-date', controller.monthToDate);
  router.get('/monthly', controller.monthly);

  return router;
}

module.exports = createReportRouter;
