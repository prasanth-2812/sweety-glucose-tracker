const {
  READING_SLOTS,
  READING_SLOT_LABELS,
  GLUCOSE_MIN_VALUE,
  GLUCOSE_MAX_VALUE,
} = require('../constants/readingSlots');

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

module.exports = {
  READING_SLOTS,
  READING_SLOT_LABELS,
  GLUCOSE_MIN_VALUE,
  GLUCOSE_MAX_VALUE,
  normalizeEmail,
};
