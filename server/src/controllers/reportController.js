const { createHttpError } = require('../services/authService');
const { validateReportQuery } = require('../validators/reportValidator');
const {
  getDailyReport,
  getMonthToDateReport,
  getPreviousMonthReport,
} = require('../services/reportService');

function createReportController(options = {}) {
  const validationOptions = {
    now: options.now,
    timezone: options.timezone,
  };

  async function daily(req, res) {
    res.set('Cache-Control', 'no-store');

    const validation = validateReportQuery(req.query, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message);
    }

    const report = await getDailyReport(req.user.id, validation.date);
    return res.status(200).json(report);
  }

  async function monthToDate(req, res) {
    res.set('Cache-Control', 'no-store');

    const validation = validateReportQuery(req.query, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message);
    }

    const report = await getMonthToDateReport(req.user.id, validation.date);
    return res.status(200).json(report);
  }

  async function monthly(req, res) {
    res.set('Cache-Control', 'no-store');

    const validation = validateReportQuery(req.query, validationOptions);
    if (!validation.isValid) {
      throw createHttpError(400, validation.message);
    }

    const report = await getPreviousMonthReport(req.user.id, validation.date);
    return res.status(200).json(report);
  }

  return {
    daily,
    monthToDate,
    monthly,
  };
}

module.exports = createReportController;
