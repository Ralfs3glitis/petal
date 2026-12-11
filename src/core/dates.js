// Calendar-date helpers.
// A "day number" (dn) is an integer: days since 1970-01-01 (Gregorian calendar).
// All date math uses UTC, so daylight-saving changes can never shift a date.
// RULE: never write `new Date('2026-03-14')` anywhere in the app. That string is parsed as
// UTC midnight and shows up as the previous day in time zones west of UTC. Use these helpers.

export const MS_PER_DAY = 86400000;

export const pad2 = (n) => String(n).padStart(2, '0');

export function dn(y, m, d) {
  return Math.round(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function ymd(dayNum) {
  const t = new Date(dayNum * MS_PER_DAY);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

// Today's date on the device's local calendar.
export function todayDn(now = new Date()) {
  return dn(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// Month/day that exists in at least one year (so 02-29 is valid).
export function isValidMonthDay(m, d) {
  return Number.isInteger(m) && Number.isInteger(d) && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(2000, m);
}

export function isValidDate(y, m, d) {
  return Number.isInteger(y) && isValidMonthDay(m, d) && d <= daysInMonth(y, m);
}

// The day an annual event on month/day is celebrated in `year`.
// Feb 29 events are celebrated on Feb 28 in common years.
export function observedDn(m, d, year) {
  if (m === 2 && d === 29 && !isLeapYear(year)) return dn(year, 2, 28);
  return dn(year, m, d);
}

// First celebration on or after `fromDn` (today counts as upcoming).
export function nextObservanceDn(m, d, fromDn) {
  const { y } = ymd(fromDn);
  const thisYear = observedDn(m, d, y);
  return thisYear >= fromDn ? thisYear : observedDn(m, d, y + 1);
}

// The age someone born in `birthYear` turns on the celebration `obsDn`.
export function turningAge(birthYear, obsDn) {
  return ymd(obsDn).y - birthYear;
}

// Completed years of age on day `onDn`. `birth` = { day, month, year }.
export function ageOn(birth, onDn) {
  const { y } = ymd(onDn);
  const hadBirthdayThisYear = observedDn(birth.month, birth.day, y) <= onDn;
  return y - birth.year - (hadBirthdayThisYear ? 0 : 1);
}

export function isoFromDn(dayNum) {
  const { y, m, d } = ymd(dayNum);
  return `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`;
}

export function dnFromIso(s) {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!r) return null;
  const [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  return isValidDate(y, m, d) ? dn(y, m, d) : null;
}

export const mmdd = (m, d) => `${pad2(m)}-${pad2(d)}`;

export function parseMmdd(s) {
  const r = /^(\d{2})-(\d{2})$/.exec(String(s));
  if (!r) return null;
  const month = Number(r[1]);
  const day = Number(r[2]);
  return isValidMonthDay(month, day) ? { month, day } : null;
}

export function isValidTime(hhmm) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(hhmm));
}

// Epoch ms of local wall-clock `hh:mm` on the day `daysBefore` days before `dayNum`.
// The Date constructor handles month/year underflow and DST for us.
export function localTimeMs(dayNum, hhmm, daysBefore = 0) {
  const { y, m, d } = ymd(dayNum);
  const [hh, mm] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d - daysBefore, hh, mm, 0, 0).getTime();
}

// Epoch ms of the local midnight that ends `dayNum` (the start of the next day).
export function localDayEndMs(dayNum) {
  const { y, m, d } = ymd(dayNum);
  return new Date(y, m - 1, d + 1, 0, 0, 0, 0).getTime();
}
