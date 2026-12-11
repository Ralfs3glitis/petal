import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, resolveLanguage, localeFor, dictionary } from '../src/i18n/index.js';
import '../src/shared/due.js';

const { titleFor } = globalThis.PetalDue;

// { key: 'string' | 'function' | 'array:4' | { nested } }: what a translation must provide.
const shape = (o) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? `array:${v.length}` : v && typeof v === 'object' ? shape(v) : typeof v]));

test('every language has every text English has, of the same kind', () => {
  const english = shape(LANGUAGES[0].dict);
  for (const lang of LANGUAGES.slice(1)) assert.deepEqual(shape(lang.dict), english, `${lang.id} differs from en`);
});

test('languages are registered properly', () => {
  assert.equal(LANGUAGES[0].id, 'en');
  assert.equal(new Set(LANGUAGES.map((l) => l.id)).size, LANGUAGES.length);
  for (const l of LANGUAGES) {
    assert.match(l.id, /^[a-z]{2,3}$/);
    assert.ok(l.name && l.dict, l.id);
    assert.doesNotThrow(() => new Intl.DateTimeFormat(l.locale), l.locale);
  }
});

test('picking the language', () => {
  assert.equal(resolveLanguage('lv', ['en-US']), 'lv'); // a saved choice wins
  assert.equal(resolveLanguage('auto', ['lv-LV', 'en']), 'lv');
  assert.equal(resolveLanguage('auto', ['de-DE', 'en-GB']), 'en');
  assert.equal(resolveLanguage('auto', ['de-DE']), 'en'); // nothing we speak: English
  assert.equal(resolveLanguage('xx', ['lv']), 'lv'); // unknown (newer backup): like auto
  assert.equal(localeFor('en', ['en-US', 'lv']), 'en-US'); // keeps the device's regional format
  assert.equal(localeFor('en', ['lv-LV']), 'en-GB');
  assert.equal(localeFor('lv', ['en-US']), 'lv-LV');
});

test('a partial translation falls back to English per text', () => {
  const lv = dictionary('lv');
  assert.equal(lv.agenda.all, 'Visi');
  assert.equal(dictionary('nope').agenda.all, 'All');
});

test('Latvian number agreement', () => {
  const lv = dictionary('lv');
  assert.equal(lv.reminders.when(0), 'Pašā dienā');
  assert.equal(lv.reminders.when(1), '1 dienu iepriekš');
  assert.equal(lv.reminders.when(3), '3 dienas iepriekš');
  assert.equal(lv.reminders.when(11), '11 dienas iepriekš');
  assert.equal(lv.reminders.when(21), '21 dienu iepriekš');
  assert.equal(lv.reminders.when(7), '1 nedēļu iepriekš');
  assert.equal(lv.person.ageNext(21, 22, 'rīt'), '21 gads · 22. dzimšanas diena rīt');
  assert.equal(lv.person.ageNext(30, 31, 'rīt'), '30 gadi · 31. dzimšanas diena rīt');
  assert.equal(lv.event.giftIdeas(1), '🎁 1 ideja');
  assert.equal(lv.event.giftIdeas(2), '🎁 2 idejas');
});

test('reminder titles count the days in the reminder’s own language', () => {
  const entry = (locale, future) => ({ eventDay: '2026-12-31', tpl: { today: 'today', tomorrow: 'tomorrow', future, locale } });
  const on = (day) => new Date(2026, 11, day, 12).getTime();
  const lv = dictionary('lv').event;
  const en = dictionary('en').event;
  assert.equal(titleFor(entry('lv', lv.birthdayLater('Anna')), on(26)), '🎂 Anna svin dzimšanas dienu pēc 5 dienām');
  assert.equal(titleFor(entry('lv', lv.namedayLater('Jānis')), on(29)), '🌸 Jānis svin vārda dienu parīt');
  assert.equal(titleFor(entry('lv', '{in}'), on(10)), 'pēc 21 dienas');
  assert.equal(titleFor(entry('en-GB', en.birthdayLater('Anna')), on(26)), "🎂 Anna's birthday in 5 days");
  assert.equal(titleFor(entry(undefined, 'in {n} days'), on(26)), 'in 5 days'); // schedules saved by older versions
});
