// Full-fidelity backup object (embedded in exported .ics files) + merging.
import { sanitizePerson, samePerson, DEFAULT_REMINDERS, cleanReminders } from './person.js';

export const BACKUP_FORMAT = 1;

export function defaultSettings() {
  return {
    calendar: 'lv',
    defaultReminders: JSON.parse(JSON.stringify(DEFAULT_REMINDERS)),
    theme: 'auto', // 'auto' | 'light' | 'dark'
    lang: 'auto', // 'auto' (the device's languages) | a language id from src/i18n ('en', 'lv', …)
    backgroundReminders: false, // Android: user switched background notifications on
    lastBackupAt: null, // ms
    calendarExportAt: null, // ms of the last "Add to Calendar"
  };
}

export function makeBackup(state, now = new Date()) {
  return { app: 'petal', format: BACKUP_FORMAT, exportedAt: now.toISOString(), people: state.people, settings: state.settings };
}

// keepDevice = true when loading this device's own saved state. Imports use false, so
// device-specific fields (background reminders switch, timestamps) never travel between phones.
export function sanitizeSettings(raw, keepDevice = false) {
  const s = defaultSettings();
  if (!raw || typeof raw !== 'object') return s;
  if (/^[a-z0-9-]{1,20}$/.test(String(raw.calendar ?? ''))) s.calendar = raw.calendar;
  if (['auto', 'light', 'dark'].includes(raw.theme)) s.theme = raw.theme;
  // Any well-formed id: a language this version lacks falls back to 'auto' when it is applied.
  if (/^(auto|[a-z]{2,3})$/.test(String(raw.lang ?? ''))) s.lang = raw.lang;
  if (raw.defaultReminders && typeof raw.defaultReminders === 'object') {
    s.defaultReminders = { birthday: cleanReminders(raw.defaultReminders.birthday), nameday: cleanReminders(raw.defaultReminders.nameday) };
  }
  if (keepDevice) {
    s.backgroundReminders = raw.backgroundReminders === true;
    for (const k of ['lastBackupAt', 'calendarExportAt']) s[k] = Number.isFinite(raw[k]) ? raw[k] : null;
  }
  return s;
}

// English message plus a `code` the UI translates (src/i18n/<lang>.js, `errors`).
const fail = (code, message) => Object.assign(new Error(message), { code });

// Throws a friendly Error if `json` is not a Petal backup this version can read.
export function readBackup(json, now = new Date()) {
  let obj;
  try {
    obj = JSON.parse(json);
  } catch {
    throw fail('backup-damaged', 'The backup inside this file is damaged');
  }
  if (!obj || obj.app !== 'petal') throw fail('not-petal-backup', 'This is not a Petal backup');
  if (!Number.isInteger(obj.format) || obj.format > BACKUP_FORMAT) throw fail('backup-too-new', 'This backup comes from a newer version of Petal — update the app first');
  const people = (Array.isArray(obj.people) ? obj.people : []).map((p) => sanitizePerson(p, now)).filter(Boolean);
  return { people, settings: sanitizeSettings(obj.settings) };
}

// Same id: the newer updatedAt wins. New ids are added. Nothing is ever deleted.
export function mergeById(current, incoming) {
  const byId = new Map(current.map((p) => [p.id, p]));
  let added = 0, updated = 0, unchanged = 0;
  for (const p of incoming) {
    const cur = byId.get(p.id);
    if (!cur) { byId.set(p.id, p); added++; }
    else if ((p.updatedAt ?? 0) > (cur.updatedAt ?? 0)) { byId.set(p.id, p); updated++; }
    else unchanged++;
  }
  return { people: [...byId.values()], added, updated, unchanged };
}

// For files from other apps (no stable ids): skip people who are already here.
export function splitDuplicates(current, incoming) {
  const fresh = [];
  const dupes = [];
  for (const p of incoming) (current.some((c) => samePerson(c, p)) || fresh.some((c) => samePerson(c, p)) ? dupes : fresh).push(p);
  return { fresh, dupes };
}
