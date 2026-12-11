// The UI language at runtime. Every user-facing word comes from a dictionary in ./i18n/ (en.js is the
// reference); dates and "in 3 days" come from Intl in the same language.
// T, fmt, LANG and LOCALE are live bindings: after setLanguage(), every module reads the new values,
// as long as it reads them when it draws (T.agenda.all), not once at load.
import { ymd, ageOn, todayDn, turningAge, nextObservanceDn } from './core/dates.js';
import { zodiacFor } from './core/zodiac.js';
import { fullName } from './core/person.js';
import { LANGUAGES, resolveLanguage, localeFor, dictionary } from './i18n/index.js';

export { LANGUAGES };
export let LANG = 'en';
export let LOCALE = 'en-GB';
export let T = dictionary('en');
export let fmt = makeFmt(LOCALE);

// setting: 'auto' (the device's languages) or a language id. Returns the language now in use.
// Callers that save data afterwards (the reminder schedule) get it in this language.
export function setLanguage(setting = 'auto') {
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
  LANG = resolveLanguage(setting, preferred);
  LOCALE = localeFor(LANG, preferred);
  T = dictionary(LANG);
  fmt = makeFmt(LOCALE);
  document.documentElement.lang = LANG;
  document.title = T.docTitle;
  return LANG;
}
setLanguage(); // until the saved choice is loaded (store.loadState applies it)

function makeFmt(locale) {
  const fDayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' });
  const fShort = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const fShortYear = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const fFull = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const fMonth = new Intl.DateTimeFormat(locale, { month: 'long' });
  const fRel = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const local = (dayNum) => {
    const { y, m, d } = ymd(dayNum);
    return new Date(y, m - 1, d);
  };
  return {
    dayMonth: (month, day) => fDayMonth.format(new Date(2000, month - 1, day)),
    monthName: (month) => fMonth.format(new Date(2000, month - 1, 1)),
    // "Sat, 13 Dec": adds the year when it is not this year
    date: (dayNum) => (ymd(dayNum).y === ymd(todayDn()).y ? fShort : fShortYear).format(local(dayNum)),
    // "18 December 1996"
    fullDate: (y, m, d) => fFull.format(new Date(y, m - 1, d)),
    // "today" / "tomorrow" / "in 5 days" / "in 3 weeks" / "in 4 months"
    inDays: (n) => (n < 14 ? fRel.format(n, 'day') : n < 60 ? fRel.format(Math.round(n / 7), 'week') : fRel.format(Math.round(n / 30.4), 'month')),
  };
}

// "1 week before · 09:00"
export const reminderLabel = (r) => `${T.reminders.when(r.days)} · ${r.time}`;

// A zodiac sign with its name and vibe words in the current language.
export const zodiacText = (sign) => ({ ...sign, ...T.zodiac[sign.id] });

// Texts for one reminder schedule entry (see core/reminders.js), written in the current language.
// {in} in `future` becomes "in 3 days" when the reminder is shown, in tpl.locale (see shared/due.js).
export function describeEvent(p, ev) {
  const E = T.event;
  const first = p.firstName;
  const when = fmt.date(ev.dn);
  if (ev.kind === 'birthday') {
    const age = p.birth.year ? turningAge(p.birth.year, ev.dn) : null;
    const gifts = p.gifts.filter((g) => !g.given).length;
    return {
      tpl: { today: E.birthdayToday(first, age), tomorrow: E.birthdayTomorrow(first), future: E.birthdayLater(first), locale: LOCALE },
      body: [when, age ? T.turns(age) : null, gifts ? E.giftIdeas(gifts) : null].filter(Boolean).join(' · '),
    };
  }
  return {
    tpl: { today: E.namedayToday(first), tomorrow: E.namedayTomorrow(first), future: E.namedayLater(first), locale: LOCALE },
    body: `${when} · ${fullName(p)}`,
  };
}

// Texts for exported calendar events (core/ics.js peopleToEvents).
export const icsTexts = {
  summary: (p, kind) => (kind === 'birthday' ? `🎂 ${fullName(p)}` : T.ics.namedaySummary(fullName(p))),
  description: (p, kind) => {
    if (kind !== 'birthday') return T.ics.addedBy;
    const { month, day, year } = p.birth;
    const z = zodiacText(zodiacFor(month, day));
    const born = year ? T.ics.born(fmt.fullDate(year, month, day)) : T.ics.birthdayOn(fmt.dayMonth(month, day));
    return `${born} · ${z.glyph} ${z.name}\n${T.ics.addedBy}`;
  },
};

// "30 years old · turns 31 in 93 days" (used on the person screen)
export function ageLine(p, today = todayDn()) {
  if (!p.birth) return '';
  const next = nextObservanceDn(p.birth.month, p.birth.day, today);
  const left = fmt.inDays(next - today);
  if (!p.birth.year) return T.person.birthdayWhen(left);
  return T.person.ageNext(ageOn(p.birth, today), turningAge(p.birth.year, next), left);
}
