import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zodiacFor, SIGNS } from '../src/core/zodiac.js';

test('sign boundaries', () => {
  const cases = [
    [1, 1, 'capricorn'], [1, 19, 'capricorn'], [1, 20, 'aquarius'], [2, 18, 'aquarius'], [2, 19, 'pisces'],
    [2, 29, 'pisces'], [3, 20, 'pisces'], [3, 21, 'aries'], [4, 19, 'aries'], [4, 20, 'taurus'], [5, 20, 'taurus'],
    [5, 21, 'gemini'], [6, 20, 'gemini'], [6, 21, 'cancer'], [7, 22, 'cancer'], [7, 23, 'leo'], [8, 22, 'leo'],
    [8, 23, 'virgo'], [9, 22, 'virgo'], [9, 23, 'libra'], [10, 22, 'libra'], [10, 23, 'scorpio'], [11, 21, 'scorpio'],
    [11, 22, 'sagittarius'], [12, 21, 'sagittarius'], [12, 22, 'capricorn'], [12, 31, 'capricorn'],
  ];
  for (const [m, d, id] of cases) assert.equal(zodiacFor(m, d).id, id, `${m}-${d}`);
});

test('every day of the year has a sign and all 12 signs are used', () => {
  const used = new Set();
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= new Date(Date.UTC(2000, m, 0)).getUTCDate(); d++) used.add(zodiacFor(m, d).id);
  assert.equal(used.size, SIGNS.length);
});
