import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as I from '../src/core/ics.js';
import { newPersonDraft } from '../src/core/person.js';
import { makeBackup, readBackup, defaultSettings } from '../src/core/backup.js';

const texts = {
  summary: (p, k) => (k === 'birthday' ? `🎂 ${p.firstName} ${p.lastName}` : `🌸 ${p.firstName} ${p.lastName} — name day`),
  description: (p, k) => (k === 'birthday' ? 'Born, with; commas\nand lines' : ''),
};

function people() {
  const a = newPersonDraft();
  Object.assign(a, { id: 'a1', firstName: 'Anna', lastName: 'Bērziņa', birth: { day: 14, month: 3, year: 1996 }, updatedAt: 5 });
  a.nameday = { mode: 'auto', calendar: 'lv', month: 7, day: 26, name: 'Anna', tier: 'official' };
  a.gifts = [{ id: 'g1', text: 'Book about cats 🐱', given: null, added: '2026-12-01' }];
  const l = newPersonDraft();
  Object.assign(l, { id: 'l1', firstName: 'Leap', lastName: '', birth: { day: 29, month: 2, year: null }, updatedAt: 5 });
  l.nameday = { mode: 'none', calendar: 'lv', month: null, day: null, name: null, tier: null };
  return [a, l];
}

test('alarm triggers', () => {
  assert.equal(I.alarmTrigger(0, '09:00'), 'PT9H');
  assert.equal(I.alarmTrigger(1, '09:00'), '-PT15H');
  assert.equal(I.alarmTrigger(7, '09:00'), '-P6DT15H');
  assert.equal(I.alarmTrigger(1, '00:00'), '-P1D');
  assert.equal(I.alarmTrigger(0, '00:00'), 'PT0S');
  assert.equal(I.alarmTrigger(3, '18:30'), '-P2DT5H30M');
  for (const [d, t] of [[0, '09:00'], [1, '09:00'], [7, '09:00'], [1, '00:00'], [3, '18:30'], [30, '23:59']]) {
    assert.deepEqual(I.triggerToReminder(I.parseDuration(I.alarmTrigger(d, t))), { days: d, time: t });
  }
  assert.equal(I.parseDuration('-P1W'), -10080);
  assert.equal(I.parseDuration('nonsense'), null);
});

test('escaping and folding', () => {
  assert.equal(I.escapeText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
  assert.equal(I.unescapeText(I.escapeText('a,b;c\\d\ne')), 'a,b;c\\d\ne');
  const long = 'SUMMARY:' + 'ā'.repeat(100) + '🎂'.repeat(10);
  const folded = I.foldLine(long);
  for (const line of folded.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.equal(folded.replace(/\r\n /g, ''), long);
});

test('export structure', () => {
  const ics = I.buildIcs({ events: I.peopleToEvents(people(), texts, new Date(2026, 11, 11)), calName: 'Petal', now: new Date(Date.UTC(2026, 11, 11, 12)) });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(ics), 'only CRLF line endings');
  assert.match(ics, /DTSTART;VALUE=DATE:19960314\r\nDTEND;VALUE=DATE:19960315\r\nRRULE:FREQ=YEARLY\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20240229\r\nDTEND;VALUE=DATE:20240301\r\nRRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20260726/);
  assert.match(ics, /TRIGGER:-P6DT15H\r\n/);
  assert.match(ics, /DESCRIPTION:Born\\, with\\; commas\\nand lines/);
  assert.match(ics, /DTSTAMP:20261211T120000Z/);
  assert.ok(!ics.includes('X-PETAL-BACKUP'));
});

test('round trip without backup (calendar-only file)', () => {
  const ics = I.buildIcs({ events: I.peopleToEvents(people(), texts, new Date(2026, 11, 11)), calName: 'Petal' });
  const r = I.readIcs(ics);
  assert.equal(r.backupJson, null);
  assert.equal(r.foreign.length, 0);
  const a = r.people.find((p) => p.id === 'a1');
  assert.equal(a.lastName, 'Bērziņa');
  assert.deepEqual(a.birth, { year: 1996, month: 3, day: 14 });
  assert.deepEqual(a.reminders.birthday, [{ days: 7, time: '09:00' }, { days: 0, time: '09:00' }]);
  assert.equal(a.nameday.month, 7);
  const l = r.people.find((p) => p.id === 'l1');
  assert.deepEqual(l.birth, { year: null, month: 2, day: 29 });
});

test('round trip with embedded backup keeps gift ideas', () => {
  const state = { people: people(), settings: defaultSettings() };
  const b64 = I.toBase64Utf8(JSON.stringify(makeBackup(state)));
  const ics = I.buildIcs({ events: I.peopleToEvents(state.people, texts), calName: 'Petal', backupB64: b64 });
  const r = I.readIcs(ics);
  const restored = readBackup(r.backupJson);
  assert.equal(restored.people.length, 2);
  assert.equal(restored.people[0].gifts[0].text, 'Book about cats 🐱');
});

test('foreign calendar files', () => {
  const foreign = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Other//EN',
    'BEGIN:VEVENT', 'UID:x1', 'DTSTART;VALUE=DATE:20200314', 'RRULE:FREQ=YEARLY', "SUMMARY:🎂 Marta Kalniņa's Birthday", 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:x2', 'DTSTART:20250101', 'SUMMARY:Pēteris vārda diena', 'BEGIN:VALARM', 'TRIGGER:-PT15H', 'ACTION:DISPLAY', 'END:VALARM', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:x3', 'DTSTART:20261211T100000Z', 'SUMMARY:Dentist', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:x4', 'DTSTART;VALUE=DATE:20190501', 'RRULE:FREQ=YEARLY', 'SUMMARY:Toms', 'END:VEVENT',
    'END:VCALENDAR',
  ].join('\n'); // LF only on purpose: the parser must cope
  const r = I.readIcs(foreign);
  assert.deepEqual(r.foreign.map((p) => [p.firstName, p.lastName]), [['Marta', 'Kalniņa'], ['Pēteris', ''], ['Toms', '']]);
  assert.deepEqual(r.foreign[0].birth, { year: null, month: 3, day: 14 });
  assert.equal(r.foreign[1].nameday.mode, 'manual');
  assert.deepEqual(r.foreign[1].reminders.nameday, [{ days: 1, time: '09:00' }]);
  assert.equal(r.foreign[0].reminders, null);
});

test('cleanSummaryName', () => {
  assert.equal(I.cleanSummaryName('Birthday: Anna'), 'Anna');
  assert.equal(I.cleanSummaryName('Anna – dzimšanas diena (30)'), 'Anna');
  assert.equal(I.cleanSummaryName('🎉 Jānis Ozols bday 🎉'), 'Jānis Ozols');
});

test('rejects non-calendars', () => {
  assert.throws(() => I.readIcs('hello'), /Not a calendar file/);
});
