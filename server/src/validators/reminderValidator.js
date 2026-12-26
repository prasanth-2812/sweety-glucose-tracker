const TIME_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

function isValidTimezone(timezone) {
  if (typeof timezone !== 'string' || timezone.trim().length === 0 || timezone.length > 64) {
    return false;
  }
  try {
    Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function validateReminderPreferences(body, fallbackTimezone) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      isValid: false,
      data: null,
      errors: { body: 'Please provide a valid JSON object.' },
      message: 'Please provide a valid JSON object.',
    };
  }

  const errors = {};
  const {
    enabled,
    morningFastingTime,
    afterBreakfastTime,
    afterLunchTime,
    afterDinnerTime,
    timezone,
  } = body;

  if (typeof enabled !== 'boolean') {
    errors.enabled = 'Enabled must be true or false.';
  }

  const timeFields = [
    ['morningFastingTime', morningFastingTime, 'Morning (fasting)'],
    ['afterBreakfastTime', afterBreakfastTime, 'After breakfast'],
    ['afterLunchTime', afterLunchTime, 'After lunch'],
    ['afterDinnerTime', afterDinnerTime, 'After dinner'],
  ];

  for (const [key, value, label] of timeFields) {
    if (typeof value !== 'string' || !TIME_REGEX.test(value)) {
      errors[key] = `Please enter a valid 24-hour time (HH:MM) for ${label}.`;
    }
  }

  const resolvedTimezone = timezone === undefined ? fallbackTimezone : timezone;
  if (!isValidTimezone(resolvedTimezone)) {
    errors.timezone = 'Please provide a valid timezone.';
  }

  const isValid = Object.keys(errors).length === 0;
  return {
    isValid,
    data: isValid
      ? {
          enabled,
          morningFastingTime,
          afterBreakfastTime,
          afterLunchTime,
          afterDinnerTime,
          timezone: resolvedTimezone,
        }
      : null,
    errors,
    message: isValid ? null : Object.values(errors)[0],
  };
}

module.exports = {
  isValidTimezone,
  validateReminderPreferences,
};
