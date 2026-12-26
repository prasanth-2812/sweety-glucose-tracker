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

const READING_SLOT_ORDER = Object.fromEntries(
  READING_SLOTS.map((slot, index) => [slot, index + 1])
);

const READING_SLOT_ORDER_SQL = `CASE slot ${READING_SLOTS.map(
  (slot, index) => `WHEN '${slot}' THEN ${index + 1}`
).join(' ')} ELSE ${READING_SLOTS.length + 1} END`;

const MAX_READINGS_PER_DAY = READING_SLOTS.length;
const GLUCOSE_MIN_VALUE = 40;
const GLUCOSE_MAX_VALUE = 600;

function isValidSlot(slot) {
  return typeof slot === 'string' && Object.prototype.hasOwnProperty.call(READING_SLOT_LABELS, slot);
}

function getSlotLabel(slot) {
  return READING_SLOT_LABELS[slot];
}

function getDuplicateSlotMessage(slot) {
  const label = getSlotLabel(slot);
  const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
  return `You already have ${article} ${label} reading for this date.`;
}

module.exports = {
  READING_SLOTS,
  READING_SLOT_LABELS,
  READING_SLOT_ORDER,
  READING_SLOT_ORDER_SQL,
  MAX_READINGS_PER_DAY,
  GLUCOSE_MIN_VALUE,
  GLUCOSE_MAX_VALUE,
  isValidSlot,
  getSlotLabel,
  getDuplicateSlotMessage,
};
