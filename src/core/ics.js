// iCalendar (RFC 5545) export + import. Pure functions, no DOM.
import { dn, ymd, pad2, isLeapYear, isValidDate, isValidMonthDay } from './dates.js';
import { cleanReminders } from './person.js';

const CRLF = '\r\n';

// ---------- text helpers ----------

export function escapeText(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

export function unescapeText(s) {
  return String(s).replace(/\\([\\;,nN])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
}

const utf8Len = (cp) => (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4);

// Lines longer than 75 octets are folded: CRLF + one space. Never splits a code point.
export function foldLine(line) {
  const parts = [];
  let cur = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = utf8Len(ch.codePointAt(0));
    if (bytes + b > limit) {
      parts.push(cur);
      cur = '';
      bytes = 0;
      limit = 74; // continuation lines start with a space, which counts
    }
    cur += ch;
    bytes += b;
  }
  parts.push(cur);
  return parts.join(CRLF + ' ');
}

export function toBase64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64Utf8(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

// ---------- alarms ----------

// Offset from the start of an all-day event (00:00) to `days` days before at local `time`.
// (0,'09:00') -> 'PT9H', (1,'09:00') -> '-PT15H', (7,'09:00') -> '-P6DT15H', (1,'00:00') -> '-P1D'
export function alarmTrigger(days, time) {
  const [hh, mm] = time.split(':').map(Number);
  let mins = -days * 1440 + hh * 60 + mm;
  if (mins === 0) return 'PT0S';
  const sign = mins < 0 ? '-' : '';
  mins = Math.abs(mins);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  let out = `${sign}P${d ? d + 'D' : ''}`;
  if (h || m) out += `T${h ? h + 'H' : ''}${m ? m + 'M' : ''}`;
  return out;
}

// '-P6DT15H' -> -9540 (minutes). Returns null if it is not a duration.
export function parseDuration(s) {
  const r = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(s).trim());
  if (!r || s.trim() === 'P' || /T$/.test(s.trim())) return null;
  const mins = (+(r[2] || 0)) * 10080 + (+(r[3] || 0)) * 1440 + (+(r[4] || 0)) * 60 + (+(r[5] || 0)) + Math.floor((+(r[6] || 0)) / 60);
  return r[1] === '-' ? -mins : mins;
}

// Inverse of alarmTrigger for all-day events. -900 -> { days: 1, time: '09:00' }
export function triggerToReminder(mins) {
  const days = Math.max(0, Math.ceil(-mins / 1440));
  const t = mins + days * 1440;
  if (t < 0 || t >= 1440) return null;
  return { days, time: `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}` };
}

// ---------- export ----------

const compact = (y, m, d) => `${String(y).padStart(4, '0')}${pad2(m)}${pad2(d)}`;

function utcStamp(date) {
  const p = (n) => pad2(n);
  return `${date.getUTCFullYear()}${p(date.getUTCMonth() + 1)}${p(date.getUTCDate())}T${p(date.getUTCHours())}${p(date.getUTCMinutes())}${p(date.getUTCSeconds())}Z`;
}

function lastLeapYear(y) {
  while (!isLeapYear(y)) y--;
  return y;
}

// texts.summary(person, kind) / texts.description(person, kind) give localised strings.
export function peopleToEvents(people, texts, now = new Date()) {
  const year = now.getFullYear();
  const events = [];
  for (const p of people) {
    const base = { personId: p.id, first: p.firstName, last: p.lastName };
    if (p.birth) {
      const { day, month } = p.birth;
      const y = p.birth.year ?? (month === 2 && day === 29 ? lastLeapYear(year) : year);
      events.push({
        ...base,
        uid: `${p.id}-birthday@petal`,
        kind: 'birthday',
        y, month, day,
        birth: p.birth.year ? `${p.birth.year}-${pad2(month)}-${pad2(day)}` : `--${pad2(month)}-${pad2(day)}`,
        summary: texts.summary(p, 'birthday'),
        description: texts.description(p, 'birthday'),
        alarms: p.reminders?.birthday ?? [],
      });
    }
    if (p.nameday && p.nameday.mode !== 'none' && isValidMonthDay(p.nameday.month, p.nameday.day)) {
      const { day, month } = p.nameday;
      events.push({
        ...base,
        uid: `${p.id}-nameday@petal`,
        kind: 'nameday',
        y: month === 2 && day === 29 ? lastLeapYear(year) : year,
        month, day,
        namedayMode: p.nameday.mode,
        calendar: p.nameday.calendar,
        summary: texts.summary(p, 'nameday'),
        description: texts.description(p, 'nameday'),
        alarms: p.reminders?.nameday ?? [],
      });
    }
  }
  return events;
}

// backupB64: base64 of the full backup JSON, or null for a calendar-only file.
export function buildIcs({ events, calName, backupB64 = null, now = new Date() }) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Petal//Birthdays and Name Days//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + escapeText(calName)];
  if (backupB64) for (let i = 0; i < backupB64.length; i += 4096) L.push('X-PETAL-BACKUP:' + backupB64.slice(i, i + 4096));
  const stamp = utcStamp(now);
  for (const e of events) {
    const end = ymd(dn(e.y, e.month, e.day) + 1);
    L.push(
      'BEGIN:VEVENT',
      'UID:' + e.uid,
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + compact(e.y, e.month, e.day),
      'DTEND;VALUE=DATE:' + compact(end.y, end.m, end.d),
      // Feb 29: "last day of February" = Feb 29 in leap years, Feb 28 otherwise.
      e.month === 2 && e.day === 29 ? 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1' : 'RRULE:FREQ=YEARLY',
      'SUMMARY:' + escapeText(e.summary),
    );
    if (e.description) L.push('DESCRIPTION:' + escapeText(e.description));
    L.push(
      'CATEGORIES:' + (e.kind === 'birthday' ? 'Birthday' : 'Name day'),
      'TRANSP:TRANSPARENT',
      'X-PETAL-ID:' + e.personId,
      'X-PETAL-KIND:' + e.kind,
      'X-PETAL-FIRST:' + escapeText(e.first),
    );
    if (e.last) L.push('X-PETAL-LAST:' + escapeText(e.last));
    if (e.birth) L.push('X-PETAL-BIRTH:' + e.birth);
    if (e.namedayMode) L.push('X-PETAL-NAMEDAY-MODE:' + e.namedayMode, 'X-PETAL-CALENDAR:' + e.calendar);
    for (const a of e.alarms) {
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeText(e.summary), 'TRIGGER:' + alarmTrigger(a.days, a.time), 'END:VALARM');
    }
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(foldLine).join(CRLF) + CRLF;
}

// ---------- import ----------

function splitUnquoted(s, sep) {
  const out = [];
  let cur = '';
  let q = false;
  for (const c of s) {
    if (c === '"') q = !q;
    if (c === sep && !q) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

function parseLine(line) {
  let q = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') q = !q;
    else if (line[i] === ':' && !q) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return null;
  const [name, ...rawParams] = splitUnquoted(line.slice(0, colon), ';');
  const params = {};
  for (const p of rawParams) {
    const eq = p.indexOf('=');
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

// Generic component tree: { name, props: [{name, params, value}], children: [...] }
export function parseIcs(text) {
  const lines = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const root = { name: 'ROOT', props: [], children: [] };
  const stack = [root];
  for (const line of lines) {
    if (!line.trim()) continue;
    const p = parseLine(line);
    if (!p) continue;
    const top = stack[stack.length - 1];
    if (p.name === 'BEGIN') {
      const c = { name: p.value.trim().toUpperCase(), props: [], children: [] };
      top.children.push(c);
      stack.push(c);
    } else if (p.name === 'END') {
      if (stack.length > 1) stack.pop();
    } else top.props.push(p);
  }
  return root;
}

const prop = (c, name) => c.props.find((p) => p.name === name);
const text = (c, name) => {
  const p = prop(c, name);
  return p ? unescapeText(p.value).trim() : '';
};

// DTSTART -> { year, month, day, allDay } in local terms.
function readStart(c) {
  const p = prop(c, 'DTSTART');
  if (!p) return null;
  const r = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(p.value.trim());
  if (!r) return null;
  let [y, m, d] = [+r[1], +r[2], +r[3]];
  if (r[7]) {
    // UTC time: convert to the device's local date (usually an all-day event exported as UTC).
    const t = new Date(Date.UTC(y, m - 1, d, +r[4], +r[5], +r[6]));
    [y, m, d] = [t.getFullYear(), t.getMonth() + 1, t.getDate()];
  }
  if (!isValidDate(y, m, d)) return null;
  return { year: y, month: m, day: d, allDay: !r[4] || p.params.VALUE === 'DATE' };
}

function readAlarms(c) {
  const out = [];
  for (const a of c.children.filter((x) => x.name === 'VALARM')) {
    const t = prop(a, 'TRIGGER');
    if (!t || t.params.VALUE === 'DATE-TIME' || (t.params.RELATED && t.params.RELATED.toUpperCase() === 'END')) continue;
    const mins = parseDuration(t.value);
    const r = mins == null ? null : triggerToReminder(mins);
    if (r) out.push(r);
  }
  return cleanReminders(out);
}

const BDAY = 'birthday|bday|b-day|geburtstag|urodziny|gimtadienis|dzimšanas\\s+diena|dz\\.\\s*d\\.';
const NAMEDAY = 'name\\s*day|nameday|vārda\\s*diena|vārdadiena|namenstag|imieniny|meniny|svátek|nimipäev|namnsdag';
const IS_BDAY = new RegExp(BDAY, 'iu');
const IS_NAMEDAY = new RegExp(NAMEDAY, 'iu');
const STRIP_BDAY = new RegExp(`(['’]s\\s+)?(${BDAY})`, 'giu');
const STRIP_NAMEDAY = new RegExp(`(['’]s\\s+)?(${NAMEDAY})`, 'giu');

// "🎂 Anna Bērziņa's Birthday (30)" -> "Anna Bērziņa"
export function cleanSummaryName(summary) {
  return summary
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, ' ')
    .replace(STRIP_BDAY, ' ')
    .replace(STRIP_NAMEDAY, ' ')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:|·•,]+|[\s\-–—:|·•,]+$/g, '')
    .trim();
}

function splitName(full) {
  const parts = full.split(' ');
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

// Returns { backupJson, people } where people come from Petal's own X-PETAL-* events, and
// `foreign` from other apps' yearly all-day events (reminders: null = use the app defaults).
export function readIcs(textIn) {
  const root = parseIcs(textIn);
  const cal = root.children.find((c) => c.name === 'VCALENDAR');
  if (!cal) throw Object.assign(new Error('Not a calendar file'), { code: 'not-calendar' }); // code: for the UI's language
  const chunks = cal.props.filter((p) => p.name === 'X-PETAL-BACKUP').map((p) => p.value.trim());
  const backupJson = chunks.length ? fromBase64Utf8(chunks.join('')) : null;

  const own = new Map();
  const foreign = [];
  for (const ev of cal.children.filter((c) => c.name === 'VEVENT')) {
    const start = readStart(ev);
    if (!start) continue;
    const id = text(ev, 'X-PETAL-ID');
    if (id) {
      const p = own.get(id) ?? { id, firstName: text(ev, 'X-PETAL-FIRST'), lastName: text(ev, 'X-PETAL-LAST'), birth: null, nameday: { mode: 'none' }, reminders: { birthday: [], nameday: [] }, gifts: [] };
      const kind = text(ev, 'X-PETAL-KIND');
      if (kind === 'birthday') {
        const b = /^(?:(\d{4})|--)-?(\d{2})-(\d{2})$/.exec(text(ev, 'X-PETAL-BIRTH'));
        p.birth = b ? { year: b[1] ? +b[1] : null, month: +b[2], day: +b[3] } : { year: null, month: start.month, day: start.day };
        p.reminders.birthday = readAlarms(ev);
      } else if (kind === 'nameday') {
        const mode = text(ev, 'X-PETAL-NAMEDAY-MODE') === 'manual' ? 'manual' : 'auto';
        p.nameday = { mode, calendar: text(ev, 'X-PETAL-CALENDAR') || 'lv', month: start.month, day: start.day, name: null, tier: mode === 'manual' ? 'manual' : null };
        p.reminders.nameday = readAlarms(ev);
      }
      own.set(id, p);
      continue;
    }
    const summary = text(ev, 'SUMMARY');
    const categories = text(ev, 'CATEGORIES');
    const rrule = (prop(ev, 'RRULE')?.value ?? '').toUpperCase();
    const isNameday = IS_NAMEDAY.test(summary + ' ' + categories);
    const isBday = IS_BDAY.test(summary + ' ' + categories);
    const yearly = rrule.includes('FREQ=YEARLY');
    if (!(isNameday || isBday || (yearly && start.allDay))) continue;
    const name = cleanSummaryName(summary);
    if (!name) continue;
    const alarms = readAlarms(ev);
    const person = { ...splitName(name), birth: null, nameday: null, reminders: null, gifts: [] };
    if (isNameday) {
      person.nameday = { mode: 'manual', calendar: 'lv', month: start.month, day: start.day, name: null, tier: 'manual' };
      if (alarms.length) person.reminders = { birthday: [], nameday: alarms };
    } else {
      person.birth = { year: null, month: start.month, day: start.day };
      // nameday stays null -> sanitizePerson gives mode 'auto', so the app looks it up by first name
      if (alarms.length) person.reminders = { birthday: alarms, nameday: [] };
    }
    foreign.push(person);
  }
  return { backupJson, people: [...own.values()], foreign };
}
