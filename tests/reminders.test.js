import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSchedule, personEvents } from '../src/core/reminders.js';
import { newPersonDraft } from '../src/core/person.js';
import { dn } from '../src/core/dates.js';
import '../src/shared/due.js';

const { pickDue, titleFor, markDelivered, prune, daysLeft } = globalThis.PetalDue;

const describe = (p, ev) => ({
  tpl: { today: `${p.firstName} ${ev.kind} today`, tomorrow: `${p.firstName} ${ev.kind} tomorrow`, future: `${p.firstName} ${ev.kind} in {n} days` },
  body: 'body',
});

function anna() {
  const p = newPersonDraft();
  p.id = 'anna';
  p.firstName = 'Anna';
  p.birth = { day: 18, month: 12, year: 1996 };
  p.nameday = { mode: 'auto', calendar: 'lv', month: 7, day: 26, name: 'Anna', tier: 'official' };
  return p; // default reminders: birthday 7 days + same day 09:00, nameday same day 09:00
}

test('events within the horizon', () => {
  const ev = personEvents(anna(), dn(2026, 12, 11), 400);
  assert.deepEqual(ev.map((e) => e.kind), ['birthday', 'birthday', 'nameday']);
});

test('schedule entries and due collapsing', () => {
  const now = new Date(2026, 11, 11, 10, 0); // 11 Dec 2026 10:00 local
  const s = buildSchedule([anna()], describe, now);
  const first = s[0];
  assert.equal(first.id, 'anna|birthday|2026-12-18|7|09:00');
  assert.equal(new Date(first.fireAt).getDate(), 11);
  // 7-day reminder (today 09:00) is due now
  let due = pickDue(s, {}, now.getTime());
  assert.equal(due.length, 1);
  assert.equal(titleFor(due[0].entry, now.getTime()), 'Anna birthday in 7 days');
  const delivered = markDelivered({}, due);
  assert.equal(pickDue(s, delivered, now.getTime()).length, 0);
  // Missed both birthday reminders: on the day only the closest shows, both get marked
  const later = new Date(2026, 11, 18, 12, 0).getTime();
  due = pickDue(s, {}, later);
  const bday = due.find((g) => g.entry.kind === 'birthday');
  assert.equal(bday.entry.id, 'anna|birthday|2026-12-18|0|09:00');
  assert.equal(bday.ids.length, 2);
  assert.equal(titleFor(bday.entry, later), 'Anna birthday today');
});

test('a stale reminder is silent when the on-the-day one comes later today', () => {
  const s = buildSchedule([anna()], describe, new Date(2026, 11, 10, 12));
  const night = new Date(2026, 11, 18, 0, 30).getTime(); // the birthday itself, 00:30
  let due = pickDue(s, {}, night).filter((g) => g.entry.kind === 'birthday');
  assert.equal(due.length, 1);
  assert.equal(due[0].silent, true); // missed "1 week before": stay quiet, 09:00 is coming
  const delivered = markDelivered({}, due);
  due = pickDue(s, delivered, new Date(2026, 11, 18, 9, 0).getTime()).filter((g) => g.entry.kind === 'birthday');
  assert.equal(due.length, 1);
  assert.equal(due[0].silent, false);
  assert.equal(titleFor(due[0].entry, new Date(2026, 11, 18, 9).getTime()), 'Anna birthday today');
  // Missed by 3 days but the next reminder is not today: show it now
  const late = pickDue(s, {}, new Date(2026, 11, 15, 12).getTime()).filter((g) => g.entry.kind === 'birthday');
  assert.equal(late[0].silent, false);
  assert.equal(titleFor(late[0].entry, new Date(2026, 11, 15, 12).getTime()), 'Anna birthday in 3 days');
});

test('early window and end of day', () => {
  const s = buildSchedule([anna()], describe, new Date(2026, 11, 11, 0, 30));
  const at = (h, d = 18) => new Date(2026, 11, d, h, 0).getTime();
  const onDay = s.filter((e) => e.id.endsWith('|0|09:00') && e.kind === 'birthday');
  assert.equal(pickDue(onDay, {}, at(5)).length, 0); // more than 3 h early
  assert.equal(pickDue(onDay, {}, at(6)).length, 1); // 3 h early is fine
  assert.equal(pickDue(onDay, {}, at(0, 19)).length, 0); // the day is over
});

test('daysLeft and prune', () => {
  const now = new Date(2026, 11, 11, 12).getTime();
  assert.equal(daysLeft('2026-12-18', now), 7);
  assert.equal(daysLeft('2026-12-11', now), 0);
  const d = prune({ a: '2026-09-01', b: '2026-12-01' }, now);
  assert.deepEqual(Object.keys(d), ['b']);
});
