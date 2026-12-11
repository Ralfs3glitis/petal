import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/core/dates.js';

test('day numbers round-trip', () => {
  assert.equal(D.dn(1970, 1, 1), 0);
  assert.deepEqual(D.ymd(D.dn(2026, 12, 11)), { y: 2026, m: 12, d: 11 });
  assert.equal(D.isoFromDn(D.dn(2027, 3, 14)), '2027-03-14');
  assert.equal(D.dnFromIso('2026-02-29'), null);
  assert.equal(D.dnFromIso('2024-02-29'), D.dn(2024, 2, 29));
});

test('todayDn uses the local calendar', () => {
  const now = new Date(2026, 11, 11, 23, 59); // local 11 Dec 23:59
  assert.equal(D.todayDn(now), D.dn(2026, 12, 11));
});

test('next observance: today counts, Feb 29 falls back to Feb 28', () => {
  const today = D.dn(2026, 12, 11);
  assert.equal(D.nextObservanceDn(12, 11, today), today);
  assert.equal(D.nextObservanceDn(12, 10, today), D.dn(2027, 12, 10));
  assert.equal(D.nextObservanceDn(2, 29, today), D.dn(2027, 2, 28));
  assert.equal(D.nextObservanceDn(2, 29, D.dn(2027, 3, 1)), D.dn(2028, 2, 29));
});

test('ages', () => {
  const b = { day: 14, month: 3, year: 1996 };
  assert.equal(D.turningAge(1996, D.dn(2027, 3, 14)), 31);
  assert.equal(D.ageOn(b, D.dn(2027, 3, 13)), 30);
  assert.equal(D.ageOn(b, D.dn(2027, 3, 14)), 31);
  const leap = { day: 29, month: 2, year: 2000 };
  assert.equal(D.ageOn(leap, D.dn(2027, 2, 27)), 26);
  assert.equal(D.ageOn(leap, D.dn(2027, 2, 28)), 27);
});

test('validation', () => {
  assert.ok(D.isValidMonthDay(2, 29));
  assert.ok(!D.isValidMonthDay(2, 30));
  assert.ok(!D.isValidMonthDay(13, 1));
  assert.ok(!D.isValidDate(2026, 2, 29));
  assert.ok(D.isValidTime('09:05'));
  assert.ok(!D.isValidTime('24:00'));
});

test('local reminder times survive month boundaries', () => {
  const ms = D.localTimeMs(D.dn(2027, 3, 3), '09:00', 7);
  const t = new Date(ms);
  assert.deepEqual([t.getFullYear(), t.getMonth() + 1, t.getDate(), t.getHours(), t.getMinutes()], [2027, 2, 24, 9, 0]);
  const end = new Date(D.localDayEndMs(D.dn(2026, 12, 31)));
  assert.deepEqual([end.getFullYear(), end.getMonth() + 1, end.getDate(), end.getHours()], [2027, 1, 1, 0]);
});
