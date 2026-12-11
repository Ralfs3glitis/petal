import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLookup, findCandidates, resolveNameday, fold } from '../src/core/namedays.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../data/calendars/${f}`, import.meta.url), 'utf8'));
const lv = read('lv.json');
const lvExt = read('lv-extended.json');
const full = makeLookup(lv, lvExt);
const officialOnly = makeLookup(lv);

test('calendar file shape', () => {
  assert.equal(Object.keys(lv.days).length, 366);
  assert.deepEqual(lv.days['02-29'], []);
  assert.deepEqual(lv.days['05-22'], ['Emīlija']);
  assert.deepEqual(lv.unlistedDay.date, '05-22');
  assert.deepEqual(lv.days['06-24'], ['Jānis']);
  assert.deepEqual(lv.days['12-24'], ['Ādams', 'Ieva']);
  for (const names of Object.values(lv.days)) for (const n of names) assert.match(n, /^\p{L}[\p{L}'’-]*$/u);
});

test('exact, case-insensitive and diacritic-insensitive lookups', () => {
  assert.equal(findCandidates('Jānis', full)[0].key, '06-24');
  assert.equal(findCandidates('  jānis ', full)[0].key, '06-24');
  assert.equal(findCandidates('Liga', full)[0].key, '06-23'); // Līga
  assert.equal(findCandidates('karlis', full)[0].key, '01-28'); // Kārlis
});

test('"Janis" prefers official Jānis but offers extended Janis', () => {
  const c = findCandidates('Janis', full);
  assert.deepEqual(c.map((x) => [x.key, x.name, x.tier]), [['06-24', 'Jānis', 'official'], ['08-27', 'Janis', 'extended']]);
});

test('double names give one candidate per name', () => {
  const c = findCandidates('Anna Marija', full);
  assert.deepEqual(c.slice(0, 2).map((x) => x.key), ['07-26', '07-22']);
});

test('extended-only names and the unlisted-names day', () => {
  assert.deepEqual(findCandidates('Ivija', officialOnly), []);
  assert.equal(findCandidates('Ivija', full)[0].tier, 'extended');
  const none = resolveNameday('Zxqwy', full);
  assert.deepEqual(none, [{ key: '05-22', name: null, tier: 'unlisted' }]);
});

test('fold', () => {
  assert.equal(fold('Žanna Ķēniņa'), 'zanna kenina');
});
