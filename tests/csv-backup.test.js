import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/core/csv.js';
import { newPersonDraft, sanitizePerson, validatePerson } from '../src/core/person.js';
import { mergeById, splitDuplicates, readBackup } from '../src/core/backup.js';

test('parse quoted fields, CRLF, BOM, semicolons', () => {
  assert.deepEqual(C.parseCsv('﻿a,b\r\n"x, ""y""","line1\nline2"\r\n'), [['a', 'b'], ['x, "y"', 'line1\nline2']]);
  assert.equal(C.detectDelimiter('vārds;uzvārds;dzimšanas diena\n'), ';');
  assert.deepEqual(C.parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']]);
});

test('loose dates', () => {
  assert.deepEqual(C.parseLooseDate('1996-03-14'), { year: 1996, month: 3, day: 14, ambiguous: false });
  assert.deepEqual(C.parseLooseDate('--03-14'), { year: null, month: 3, day: 14, ambiguous: false });
  assert.deepEqual(C.parseLooseDate('14.03.1996.'), { year: 1996, month: 3, day: 14, ambiguous: false });
  assert.deepEqual(C.parseLooseDate('14.03.'), { year: null, month: 3, day: 14, ambiguous: false });
  assert.deepEqual(C.parseLooseDate('3/14/1996'), { year: 1996, month: 3, day: 14, ambiguous: false });
  assert.equal(C.parseLooseDate('04/05/1996').ambiguous, true);
  assert.deepEqual(C.parseLooseDate('1604-02-29'), { year: null, month: 2, day: 29, ambiguous: false });
  assert.equal(C.parseLooseDate('2026-02-29'), null);
  assert.equal(C.parseLooseDate('soon'), null);
});

test('Petal CSV round trip', () => {
  const p = newPersonDraft();
  Object.assign(p, { firstName: 'Anna', lastName: 'Bērziņa, "Annija"', birth: { day: 14, month: 3, year: null } });
  p.gifts = [{ id: 'g', text: 'Scarf', given: 2026, added: '2026-01-01' }, { id: 'h', text: 'Tea', given: null, added: '2026-01-01' }];
  const csv = C.peopleToCsv([p], () => 'Pisces');
  const { people, warnings } = C.csvToPeople(csv);
  assert.deepEqual(warnings, []);
  assert.equal(people[0].lastName, 'Bērziņa, "Annija"');
  assert.deepEqual(people[0].birth, { year: null, month: 3, day: 14 });
  assert.deepEqual(people[0].reminders.birthday, [{ days: 7, time: '09:00' }, { days: 0, time: '09:00' }]);
  assert.deepEqual(people[0].gifts, [{ text: 'Scarf', given: 2026 }, { text: 'Tea', given: null }]);
});

test('Google Contacts style CSV', () => {
  const csv = 'First Name,Middle Name,Last Name,Birthday\nMarta,,Kalniņa,--05-02\nToms,,Ozols,1990-07-01\n,,Nobody,2000-01-01\n';
  const { people } = C.csvToPeople(csv);
  assert.deepEqual(people.map((p) => [p.firstName, p.birth?.month, p.reminders]), [['Marta', 5, null], ['Toms', 7, null]]);
});

test('sanitize hostile input', () => {
  assert.equal(sanitizePerson({ firstName: '   ' }), null);
  const p = sanitizePerson({ id: '<script>', firstName: '<b>Hi</b>\u0000', birth: { day: 31, month: 2, year: 1990 }, gifts: [{ text: 'x'.repeat(500), given: 'no' }] });
  assert.notEqual(p.id, '<script>');
  assert.equal(p.firstName, '<b>Hi</b>'); // kept as text; the UI must never put it into innerHTML
  assert.equal(p.birth, null);
  assert.equal(p.gifts[0].text.length, 200);
  assert.equal(p.gifts[0].given, null);
  assert.equal(p.nameday.mode, 'auto');
});

test('validatePerson', () => {
  const p = newPersonDraft();
  assert.ok(validatePerson(p).firstName);
  p.firstName = 'Anna';
  p.birth = { day: 29, month: 2, year: 2023 };
  assert.match(validatePerson(p, new Date(2026, 0, 1)).birth, /no February 29/);
  p.birth.year = 2024;
  assert.deepEqual(validatePerson(p, new Date(2026, 0, 1)), {});
});

test('merging', () => {
  const a = { id: '1', firstName: 'A', lastName: '', birth: null, updatedAt: 1 };
  const a2 = { ...a, firstName: 'A2', updatedAt: 2 };
  const b = { id: '2', firstName: 'B', lastName: '', birth: null, updatedAt: 1 };
  const r = mergeById([a], [a2, b]);
  assert.deepEqual([r.added, r.updated, r.unchanged], [1, 1, 0]);
  assert.equal(r.people.find((p) => p.id === '1').firstName, 'A2');
  const d = splitDuplicates([a], [{ firstName: 'a', lastName: '', birth: null }, { firstName: 'C', lastName: '', birth: null }]);
  assert.deepEqual([d.fresh.length, d.dupes.length], [1, 1]);
  assert.throws(() => readBackup('{"app":"petal","format":99}'), /newer version/);
  assert.throws(() => readBackup('{"app":"other","format":1}'), /not a Petal backup/);
});
