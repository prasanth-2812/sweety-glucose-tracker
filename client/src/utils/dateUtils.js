// Matches the backend default APP_TIMEZONE so the date picker ceiling aligns with API validation.
const APP_TIMEZONE = 'Asia/Kolkata';

export function getTodayDateString() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(new Date());
  const year = parts.find((part) => part.type === 'year').value;
  const month = parts.find((part) => part.type === 'month').value;
  const day = parts.find((part) => part.type === 'day').value;

  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(dateString) {
  if (!dateString) return '—';
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatPeriod(startDate, endDate) {
  if (!startDate) return '—';
  if (!endDate || startDate === endDate) {
    return formatDisplayDate(startDate);
  }
  return `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`;
}

export function formatAverage(value) {
  if (value === null || value === undefined) return '—';
  return Number(value).toFixed(1);
}

export function formatGlucose(value) {
  if (value === null || value === undefined) return '—';
  return `${value}`;
}

export function getUtf8ByteLength(text) {
  return new TextEncoder().encode(text).length;
}
