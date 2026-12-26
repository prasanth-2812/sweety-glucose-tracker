const READING_SLOTS = [
  'morning_fasting',
  'after_breakfast',
  'after_lunch',
  'after_dinner',
];

const READING_SLOT_LABELS = {
  morning_fasting: 'Morning (fasting)',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

const GLUCOSE_MIN_VALUE = 40;
const GLUCOSE_MAX_VALUE = 600;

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
