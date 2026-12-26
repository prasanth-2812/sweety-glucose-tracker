const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getTodayPartsInTimezone(timezone, referenceDate = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(referenceDate);
  const year = Number(parts.find((part) => part.type === 'year').value);
  const month = Number(parts.find((part) => part.type === 'month').value);
  const day = Number(parts.find((part) => part.type === 'day').value);

  return { year, month, day };
}

function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function getPreviousMonth(year, month) {
  if (month === 1) {
    return { year: year - 1, month: 12 };
  }
  return { year, month: month - 1 };
}

function formatCalendarDate(year, month, day) {
  const paddedYear = String(year).padStart(4, '0');
  const paddedMonth = String(month).padStart(2, '0');
  const paddedDay = String(day).padStart(2, '0');
  return `${paddedYear}-${paddedMonth}-${paddedDay}`;
}

function getTodayDateInTimezone(timezone, referenceDate = new Date()) {
  const { year, month, day } = getTodayPartsInTimezone(timezone, referenceDate);
  return formatCalendarDate(year, month, day);
}

function isValidCalendarDate(dateString) {
  if (typeof dateString !== 'string' || !CALENDAR_DATE_REGEX.test(dateString)) {
    return false;
  }

  const [year, month, day] = dateString.split('-').map(Number);
  if (month < 1 || month > 12) {
    return false;
  }

  const maxDay = getDaysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

function isFutureDate(dateString, timezone, referenceDate = new Date()) {
  return dateString > getTodayDateInTimezone(timezone, referenceDate);
}

module.exports = {
  getTodayPartsInTimezone,
  getDaysInMonth,
  getPreviousMonth,
  formatCalendarDate,
  getTodayDateInTimezone,
  isValidCalendarDate,
  isFutureDate,
};
