export const READING_SLOTS = [
  { value: 'morning_fasting', label: 'Morning (fasting)' },
  { value: 'after_breakfast', label: 'After breakfast' },
  { value: 'after_lunch', label: 'After lunch' },
  { value: 'after_dinner', label: 'After dinner' },
];

export const READING_SLOT_LABELS = Object.fromEntries(
  READING_SLOTS.map((slot) => [slot.value, slot.label])
);

export const GLUCOSE_MIN_VALUE = 40;
export const GLUCOSE_MAX_VALUE = 600;
export const MAX_READINGS_PER_DAY = 4;

export function getSlotLabel(slot) {
  return READING_SLOT_LABELS[slot] || slot;
}
