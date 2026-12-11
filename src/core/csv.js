// CSV (RFC 4180) export + import of the people table. Pure functions.
import { pad2, isValidDate, isValidMonthDay } from './dates.js';
import { cleanReminders } from './person.js';

function countOutsideQuotes(line, ch) {
  let n = 0;
  let q = false;
  for (const c of line) {
    if (c === '"') q = !q;
    else if (c === ch && !q) n++;
  }
  return n;
}

// Latvian/European Excel uses ';' — pick whichever separator the header line uses most.
export function detectDelimiter(text) {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const best = [',', ';', '\t'].map((d) => [d, countOutsideQuotes(first, d)]).sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : ',';
}

export function parseCsv(input, delimiter) {
  const text = String(input).replace(/^﻿/, '');
  const d = delimiter ?? detectDelimiter(text);
  const rows = [];
  let row = [];
  let field = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"' && field === '') q = true;
    else if (c === d) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}

export function toCsv(rows, d = ',') {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",;\t\r\n]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM so Excel opens UTF-8 (ā, č, ē, ģ, ī, ķ, ļ, ņ, š, ū, ž) correctly.
  return '﻿' + rows.map((r) => r.map(cell).join(d)).join('\r\n') + '\r\n';
}

// '1996-03-14' | '--03-14' | '14.03.1996' | '14.03.' | '19960314' | '14/03/1996' | '3/14/1996'
// -> { year|null, month, day, ambiguous } or null. Apple's "year unknown" marker 1604 -> null.
export function parseLooseDate(input) {
  const s = String(input ?? '').trim();
  let y = null, m, d, ambiguous = false, r;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(s))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = /^--(\d{2})-?(\d{2})$/.exec(s))) [m, d] = [+r[1], +r[2]];
  else if ((r = /^(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4})\.?)?$/.exec(s))) [d, m, y] = [+r[1], +r[2], r[3] ? +r[3] : null];
  else if ((r = /^(\d{4})(\d{2})(\d{2})$/.exec(s))) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) {
    const [a, b] = [+r[1], +r[2]];
    y = +r[3];
    if (a > 12) [d, m] = [a, b];
    else if (b > 12) [m, d] = [a, b];
    else { [d, m] = [a, b]; ambiguous = a !== b; } // assume day-first (Europe), flag it
  } else return null;
  if (y === 1604) y = null;
  if (y != null && !isValidDate(y, m, d)) return null;
  if (y == null && !isValidMonthDay(m, d)) return null;
  return { year: y, month: m, day: d, ambiguous };
}

const fmtBirth = (b) => (b ? (b.year ? `${b.year}-${pad2(b.month)}-${pad2(b.day)}` : `--${pad2(b.month)}-${pad2(b.day)}`) : '');
const fmtReminders = (list) => list.map((r) => `${r.days}d@${r.time}`).join(' ');
const parseReminders = (s) =>
  cleanReminders(String(s ?? '').split(/[\s,;]+/).filter(Boolean).map((x) => {
    const r = /^(\d+)d@(\d{2}:\d{2})$/.exec(x);
    return r ? { days: +r[1], time: r[2] } : null;
  }).filter(Boolean));

export const CSV_HEADER = ['first_name', 'last_name', 'birthday', 'nameday', 'nameday_mode', 'zodiac', 'birthday_reminders', 'nameday_reminders', 'gift_ideas'];

// zodiacName(person) -> string, supplied by the caller (keeps this module independent).
export function peopleToCsv(people, zodiacName = () => '') {
  const rows = [CSV_HEADER];
  for (const p of people) {
    const nd = p.nameday && p.nameday.mode !== 'none' && p.nameday.month ? `--${pad2(p.nameday.month)}-${pad2(p.nameday.day)}` : '';
    const gifts = p.gifts.map((g) => (g.given ? `[given ${g.given}] ${g.text}` : g.text)).join(' | ');
    rows.push([p.firstName, p.lastName, fmtBirth(p.birth), nd, p.nameday?.mode ?? 'auto', zodiacName(p), fmtReminders(p.reminders.birthday), fmtReminders(p.reminders.nameday), gifts]);
  }
  return toCsv(rows);
}

const ALIASES = {
  first: ['first_name', 'first name', 'firstname', 'given name', 'given_name', 'vārds', 'vards', 'name'],
  middle: ['middle name', 'middle_name', 'additional name'],
  last: ['last_name', 'last name', 'lastname', 'family name', 'family_name', 'surname', 'uzvārds', 'uzvards'],
  full: ['full name', 'full_name', 'display name', 'subject'],
  birthday: ['birthday', 'birth date', 'birth_date', 'birthdate', 'date of birth', 'dob', 'bday', 'dzimšanas diena', 'dzimsanas diena', 'start date'],
  nameday: ['nameday', 'name day', 'name_day', 'vārda diena', 'varda diena'],
  namedayMode: ['nameday_mode'],
  bRem: ['birthday_reminders'],
  nRem: ['nameday_reminders'],
  gifts: ['gift_ideas', 'gift ideas', 'gifts', 'dāvanas', 'davanas'],
};

// English warnings; the UI passes its own language's (src/i18n/<lang>.js, `csv`).
export const CSV_MESSAGES = {
  noRows: 'The file has no data rows',
  noNameColumn: 'Could not find a name column (e.g. "first_name" or "First Name")',
  badDate: (row, value) => `Row ${row}: could not read the date "${value}"`,
  dayMonth: (row, value) => `Row ${row}: "${value}" read as day/month`,
};

// Rows -> { people, warnings }. Understands Petal's own CSV, Google Contacts CSV and simple
// hand-made sheets. People get reminders: null (= app defaults) unless the file has them.
export function csvToPeople(text, msg = CSV_MESSAGES) {
  const rows = parseCsv(text);
  if (rows.length < 2) return { people: [], warnings: [msg.noRows] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = {};
  for (const [key, names] of Object.entries(ALIASES)) {
    const i = header.findIndex((h) => names.includes(h));
    if (i >= 0) col[key] = i;
  }
  if (col.first == null && col.full == null) return { people: [], warnings: [msg.noNameColumn] };
  const people = [];
  const warnings = [];
  rows.slice(1).forEach((r, idx) => {
    const get = (k) => (col[k] == null ? '' : (r[col[k]] ?? '').trim());
    let firstName = get('first');
    let lastName = get('last');
    if (!firstName && get('full')) {
      const parts = get('full').split(/\s+/);
      firstName = parts[0];
      lastName = lastName || parts.slice(1).join(' ');
    }
    if (!firstName) return;
    const line = idx + 2;
    const b = get('birthday') ? parseLooseDate(get('birthday')) : null;
    if (get('birthday') && !b) warnings.push(msg.badDate(line, get('birthday')));
    if (b?.ambiguous) warnings.push(msg.dayMonth(line, get('birthday')));
    const n = get('nameday') ? parseLooseDate(get('nameday')) : null;
    const mode = ['auto', 'manual', 'none'].includes(get('namedayMode')) ? get('namedayMode') : n ? 'manual' : 'auto';
    const hasRem = col.bRem != null || col.nRem != null;
    people.push({
      firstName,
      lastName,
      birth: b ? { year: b.year, month: b.month, day: b.day } : null,
      nameday: { mode, calendar: 'lv', month: n?.month ?? null, day: n?.day ?? null, name: null, tier: mode === 'manual' ? 'manual' : null },
      reminders: hasRem ? { birthday: parseReminders(get('bRem')), nameday: parseReminders(get('nRem')) } : null,
      gifts: get('gifts')
        ? get('gifts').split(' | ').map((t) => {
            const g = /^\[given (\d{4})\] (.*)$/.exec(t.trim());
            return g ? { text: g[2], given: +g[1] } : { text: t.trim(), given: null };
          })
        : [],
    });
  });
  return { people, warnings };
}
