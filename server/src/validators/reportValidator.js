const env = require('../config/env');
const {
  getTodayDateInTimezone,
  isValidCalendarDate,
  isFutureDate,
} = require('../utils/dateUtils');

const ALLOWED_REPORT_QUERY_PARAMS = new Set(['date']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateReportQuery(query, options = {}) {
  const timezone = options.timezone || env.appTimezone;
  const now = options.now ? options.now() : new Date();
  const input = isPlainObject(query) ? query : {};
  const keys = Object.keys(input);

  const unsupportedKeys = keys.filter((key) => !ALLOWED_REPORT_QUERY_PARAMS.has(key));
  if (unsupportedKeys.length > 0) {
    return {
      isValid: false,
      date: null,
      message: `Unsupported query parameter(s): ${unsupportedKeys.join(', ')}.`,
    };
  }

  if (Array.isArray(input.date)) {
    return {
      isValid: false,
      date: null,
      message: 'Query parameter "date" must be provided only once.',
    };
  }

  if (input.date === undefined) {
    return {
      isValid: true,
      date: getTodayDateInTimezone(timezone, now),
      message: null,
    };
  }

  if (!isValidCalendarDate(input.date)) {
    return {
      isValid: false,
      date: null,
      message: 'Please enter a valid date.',
    };
  }

  if (isFutureDate(input.date, timezone, now)) {
    return {
      isValid: false,
      date: null,
      message: 'Date cannot be in the future.',
    };
  }

  return {
    isValid: true,
    date: input.date,
    message: null,
  };
}

module.exports = {
  validateReportQuery,
};
