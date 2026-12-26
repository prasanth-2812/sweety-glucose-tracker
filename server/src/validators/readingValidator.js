const env = require('../config/env');
const {
  GLUCOSE_MIN_VALUE,
  GLUCOSE_MAX_VALUE,
  isValidSlot,
} = require('../constants/readingSlots');
const { isValidCalendarDate, isFutureDate } = require('../utils/dateUtils');
const { isValidUuid } = require('../utils/jwt');

const ALLOWED_READING_FIELDS = new Set(['date', 'slot', 'value']);
const ALLOWED_LIST_QUERY_PARAMS = new Set(['date', 'startDate', 'endDate', 'page', 'limit']);
const DEFAULT_PAGE_LIMIT = 20;
const MAX_PAGE_LIMIT = 100;
const POSITIVE_INT_REGEX = /^[1-9]\d*$/;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateReadingInput(body, options = {}) {
  const timezone = options.timezone || env.appTimezone;
  const now = options.now ? options.now() : new Date();

  if (!isPlainObject(body)) {
    return {
      isValid: false,
      data: null,
      errors: { body: 'Please provide a valid JSON object.' },
      message: 'Please provide a valid JSON object.',
    };
  }

  const unexpectedFields = Object.keys(body).filter(
    (key) => !ALLOWED_READING_FIELDS.has(key)
  );
  if (unexpectedFields.length > 0) {
    const message = `Unexpected field(s): ${unexpectedFields.join(', ')}.`;
    return {
      isValid: false,
      data: null,
      errors: { fields: message },
      message,
    };
  }

  const errors = {};
  const { date, slot, value } = body;

  if (date === undefined || date === null || (typeof date === 'string' && date.trim() === '')) {
    errors.date = 'Please select a date.';
  } else if (!isValidCalendarDate(date)) {
    errors.date = 'Please enter a valid date.';
  } else if (isFutureDate(date, timezone, now)) {
    errors.date = 'Date cannot be in the future.';
  }

  if (slot === undefined || slot === null || (typeof slot === 'string' && slot.trim() === '')) {
    errors.slot = 'Please select a time slot.';
  } else if (!isValidSlot(slot)) {
    errors.slot = 'Please select a valid time slot.';
  }

  if (value === undefined || value === null || value === '') {
    errors.value = 'Please enter a glucose value.';
  } else if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < GLUCOSE_MIN_VALUE ||
    value > GLUCOSE_MAX_VALUE
  ) {
    errors.value = `Value must be between ${GLUCOSE_MIN_VALUE} and ${GLUCOSE_MAX_VALUE} mg/dl.`;
  }

  const isValid = Object.keys(errors).length === 0;
  return {
    isValid,
    data: isValid ? { date, slot, value } : null,
    errors,
    message: isValid ? null : Object.values(errors)[0],
  };
}

function validateReadingListQuery(query) {
  const input = isPlainObject(query) ? query : {};
  const keys = Object.keys(input);

  const unsupportedKeys = keys.filter((key) => !ALLOWED_LIST_QUERY_PARAMS.has(key));
  if (unsupportedKeys.length > 0) {
    const message = `Unsupported query parameter(s): ${unsupportedKeys.join(', ')}.`;
    return {
      isValid: false,
      filters: null,
      errors: { query: message },
      message,
    };
  }

  for (const key of keys) {
    if (Array.isArray(input[key])) {
      const message = `Query parameter "${key}" must be provided only once.`;
      return {
        isValid: false,
        filters: null,
        errors: { [key]: message },
        message,
      };
    }
  }

  const { date, startDate, endDate, page, limit } = input;
  const hasDate = date !== undefined;
  const hasStart = startDate !== undefined;
  const hasEnd = endDate !== undefined;
  const hasPage = page !== undefined;
  const hasLimit = limit !== undefined;

  if (hasDate && (hasStart || hasEnd)) {
    const message = 'Cannot combine "date" with "startDate" or "endDate".';
    return {
      isValid: false,
      filters: null,
      errors: { query: message },
      message,
    };
  }

  if (hasStart !== hasEnd) {
    const message = 'Both "startDate" and "endDate" are required for a date range filter.';
    return {
      isValid: false,
      filters: null,
      errors: { query: message },
      message,
    };
  }

  const errors = {};
  if (hasDate && !isValidCalendarDate(date)) {
    errors.date = 'Please enter a valid date.';
  }
  if (hasStart && !isValidCalendarDate(startDate)) {
    errors.startDate = 'Please enter a valid startDate.';
  }
  if (hasEnd && !isValidCalendarDate(endDate)) {
    errors.endDate = 'Please enter a valid endDate.';
  }

  if (Object.keys(errors).length === 0 && hasStart && startDate > endDate) {
    errors.dateRange = 'startDate cannot be later than endDate.';
  }

  let pagination = null;
  if (hasPage || hasLimit) {
    let parsedPage = 1;
    let parsedLimit = DEFAULT_PAGE_LIMIT;

    if (hasPage) {
      if (typeof page !== 'string' || !POSITIVE_INT_REGEX.test(page)) {
        errors.page = 'Page must be a positive whole number.';
      } else {
        parsedPage = Number(page);
        if (!Number.isSafeInteger(parsedPage)) {
          errors.page = 'Page must be a positive whole number.';
        }
      }
    }

    if (hasLimit) {
      if (typeof limit !== 'string' || !POSITIVE_INT_REGEX.test(limit)) {
        errors.limit = `Limit must be a whole number between 1 and ${MAX_PAGE_LIMIT}.`;
      } else {
        parsedLimit = Number(limit);
        if (!Number.isSafeInteger(parsedLimit) || parsedLimit > MAX_PAGE_LIMIT) {
          errors.limit = `Limit must be a whole number between 1 and ${MAX_PAGE_LIMIT}.`;
        }
      }
    }

    if (!errors.page && !errors.limit) {
      pagination = { page: parsedPage, limit: parsedLimit };
    }
  }

  const isValid = Object.keys(errors).length === 0;
  return {
    isValid,
    filters: isValid ? { date, startDate, endDate, pagination } : null,
    errors,
    message: isValid ? null : Object.values(errors)[0],
  };
}

function validateReadingId(id) {
  if (!isValidUuid(id)) {
    return {
      isValid: false,
      message: 'Invalid reading ID.',
    };
  }

  return { isValid: true, message: null };
}

module.exports = {
  validateReadingInput,
  validateReadingListQuery,
  validateReadingId,
};
