// Person model: creation, validation and sanitising of untrusted (imported) data.
import { isValidDate, isValidMonthDay, isValidTime, todayDn, isoFromDn } from './dates.js';
import { fold } from './namedays.js';

export const LIMITS = { name: 60, gift: 200, gifts: 100, reminders: 8, maxDaysBefore: 90 };

export const DEFAULT_REMINDERS = Object.freeze({
  birthday: [{ days: 7, time: '09:00' }, { days: 0, time: '09:00' }],
  nameday: [{ days: 0, time: '09:00' }],
});

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

const clone = (v) => JSON.parse(JSON.stringify(v));

// Blank person for the add screen. Default reminders are COPIED in (TaskNotes-style defaults):
// changing the defaults later does not touch existing people.
export function newPersonDraft(settings) {
  return {
    id: newId(),
    firstName: '',
    lastName: '',
    birth: null, // { day, month, year|null }
    nameday: { mode: 'auto', calendar: settings?.calendar ?? 'lv', month: null, day: null, name: null, tier: null },
    reminders: clone(settings?.defaultReminders ?? DEFAULT_REMINDERS),
    gifts: [], // { id, text, given: year|null, added: 'YYYY-MM-DD' }
    createdAt: 0,
    updatedAt: 0,
  };
}

export const fullName = (p) => [p.firstName, p.lastName].filter(Boolean).join(' ');

export function initials(p) {
  const a = [...(p.firstName || '?')][0] ?? '?';
  const b = [...(p.lastName || '')][0] ?? '';
  return (a + b).toUpperCase();
}

// Stable pastel colour index 0..5 for the avatar circle.
export function hueIndex(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h % 6;
}

export function hasNameday(p) {
  return p.nameday && p.nameday.mode !== 'none' && isValidMonthDay(p.nameday.month, p.nameday.day);
}

// English messages; the UI passes its own language's (src/i18n/<lang>.js, `validation`).
export const VALIDATION_MESSAGES = {
  firstName: 'Please add a first name',
  tooLong: (max) => `Max ${max} characters`,
  noSuchDay: 'That day does not exist',
  yearRange: (max) => `Year must be 1900–${max}`,
  noFeb29: (year) => `${year} has no February 29`,
  pickDayMonth: 'Pick a day and a month',
  badReminder: 'A reminder is invalid',
};

// Returns {} when valid, otherwise { field: 'message' } for the form to show.
export function validatePerson(p, now = new Date(), msg = VALIDATION_MESSAGES) {
  const errors = {};
  const first = p.firstName.trim();
  if (!first) errors.firstName = msg.firstName;
  else if (first.length > LIMITS.name) errors.firstName = msg.tooLong(LIMITS.name);
  if (p.lastName.trim().length > LIMITS.name) errors.lastName = msg.tooLong(LIMITS.name);
  if (p.birth) {
    const { day, month, year } = p.birth;
    if (!isValidMonthDay(month, day)) errors.birth = msg.noSuchDay;
    else if (year != null) {
      if (!Number.isInteger(year) || year < 1900 || year > now.getFullYear()) errors.birth = msg.yearRange(now.getFullYear());
      else if (!isValidDate(year, month, day)) errors.birth = msg.noFeb29(year);
    }
  }
  if (p.nameday?.mode === 'manual' && !isValidMonthDay(p.nameday.month, p.nameday.day)) errors.nameday = msg.pickDayMonth;
  for (const kind of ['birthday', 'nameday']) {
    for (const r of p.reminders[kind]) {
      if (!Number.isInteger(r.days) || r.days < 0 || r.days > LIMITS.maxDaysBefore || !isValidTime(r.time)) errors.reminders = msg.badReminder;
    }
  }
  return errors;
}

// Normalise reminders: valid only, no duplicates, sorted far-to-near.
export function cleanReminders(list) {
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const days = Number(r?.days);
    const time = String(r?.time ?? '');
    if (!Number.isInteger(days) || days < 0 || days > LIMITS.maxDaysBefore || !isValidTime(time)) continue;
    const key = `${days}|${time}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ days, time });
  }
  return out.sort((a, b) => b.days - a.days || a.time.localeCompare(b.time)).slice(0, LIMITS.reminders);
}

const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

// Turns anything (e.g. from an imported file) into a valid person, or null.
export function sanitizePerson(raw, now = new Date()) {
  if (!raw || typeof raw !== 'object') return null;
  const firstName = str(raw.firstName, LIMITS.name);
  if (!firstName) return null;
  const p = newPersonDraft();
  p.id = /^[\w-]{1,64}$/.test(String(raw.id ?? '')) ? String(raw.id) : newId();
  p.firstName = firstName;
  p.lastName = str(raw.lastName, LIMITS.name);
  const b = raw.birth;
  if (b && isValidMonthDay(Number(b.month), Number(b.day))) {
    const year = b.year == null || b.year === '' ? null : Number(b.year);
    const okYear = year != null && Number.isInteger(year) && year >= 1900 && year <= now.getFullYear() && isValidDate(year, Number(b.month), Number(b.day));
    p.birth = { day: Number(b.day), month: Number(b.month), year: okYear ? year : null };
  }
  const n = raw.nameday;
  if (n && typeof n === 'object') {
    const mode = ['auto', 'manual', 'none'].includes(n.mode) ? n.mode : 'auto';
    const valid = isValidMonthDay(Number(n.month), Number(n.day));
    p.nameday = {
      mode,
      calendar: /^[a-z0-9-]{1,20}$/.test(String(n.calendar ?? '')) ? n.calendar : 'lv',
      month: valid ? Number(n.month) : null,
      day: valid ? Number(n.day) : null,
      name: n.name == null ? null : str(n.name, LIMITS.name),
      tier: ['official', 'extended', 'unlisted', 'manual'].includes(n.tier) ? n.tier : null,
    };
    if (mode === 'manual' && !valid) p.nameday.mode = 'auto';
  }
  if (raw.reminders && typeof raw.reminders === 'object') {
    p.reminders = { birthday: cleanReminders(raw.reminders.birthday), nameday: cleanReminders(raw.reminders.nameday) };
  }
  p.gifts = (Array.isArray(raw.gifts) ? raw.gifts : [])
    .map((g) => ({
      id: /^[\w-]{1,64}$/.test(String(g?.id ?? '')) ? String(g.id) : newId(),
      text: str(g?.text, LIMITS.gift),
      given: Number.isInteger(g?.given) && g.given >= 1900 && g.given <= 2200 ? g.given : null,
      added: /^\d{4}-\d{2}-\d{2}$/.test(String(g?.added ?? '')) ? g.added : isoFromDn(todayDn(now)),
    }))
    .filter((g) => g.text)
    .slice(0, LIMITS.gifts);
  p.createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : now.getTime();
  p.updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : now.getTime();
  return p;
}

// Same person? Used to skip duplicates when importing files from other apps.
export function samePerson(a, b) {
  if (fold(fullName(a)) !== fold(fullName(b))) return false;
  if (!a.birth || !b.birth) return true;
  return a.birth.month === b.birth.month && a.birth.day === b.birth.day;
}
