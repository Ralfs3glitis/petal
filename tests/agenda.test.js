import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAgenda } from '../src/core/agenda.js';
import { newPersonDraft } from '../src/core/person.js';
import { dn } from '../src/core/dates.js';

const person = (id, first, birth, nameday) => {
  const p = newPersonDraft();
  Object.assign(p, { id, firstName: first, birth });
  p.nameday = nameday ? { mode: 'manual', calendar: 'lv', ...nameday, name: null, tier: 'manual' } : { mode: 'none', calendar: 'lv', month: null, day: null };
  return p;
};

test('nearest first, birthdays before name days on the same day, grouped by date', () => {
  const today = dn(2026, 12, 11);
  const people = [
    person('b', 'Bērziņš', { day: 1, month: 1, year: 2000 }, { month: 12, day: 11 }),
    person('a', 'Anna', { day: 11, month: 12, year: 1996 }, { month: 7, day: 26 }),
    person('c', 'Cilda', null, null),
  ];
  people[0].gifts = [{ id: 'g', text: 'Book', given: null, added: '2026-01-01' }];
  const { groups, undated } = buildAgenda(people, today);
  assert.equal(groups[0].daysAway, 0);
  assert.deepEqual(groups[0].items.map((i) => [i.person.id, i.kind]), [['a', 'birthday'], ['b', 'nameday']]);
  assert.equal(groups[0].items[0].turning, 30);
  assert.equal(groups[0].items[1].openGifts, 1);
  assert.equal(groups[1].dn, dn(2027, 1, 1));
  assert.equal(groups[1].items[0].turning, 27);
  assert.deepEqual(undated.map((p) => p.id), ['c']);
  assert.deepEqual(buildAgenda(people, today, { filter: 'nameday' }).groups.flatMap((g) => g.items.map((i) => i.kind)), ['nameday', 'nameday']);
  assert.equal(buildAgenda(people, today, { query: 'berz' }).groups.length, 2);
});
