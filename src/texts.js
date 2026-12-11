// All user-facing words live here (English). Dates use the phone's language via Intl, for free.
// To add Latvian later: copy T into T_LV, translate, and pick one based on navigator.language.
import { ymd, ageOn, todayDn, turningAge, nextObservanceDn } from './core/dates.js';
import { zodiacFor } from './core/zodiac.js';
import { fullName } from './core/person.js';

export const LOCALE = navigator.language || 'en-GB';

const fDayMonth = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long' });
const fShort = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
const fShortYear = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fMonth = new Intl.DateTimeFormat(LOCALE, { month: 'long' });
const fRel = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
const local = (dayNum) => {
  const { y, m, d } = ymd(dayNum);
  return new Date(y, m - 1, d);
};

export const fmt = {
  dayMonth: (month, day) => fDayMonth.format(new Date(2000, month - 1, day)),
  monthName: (month) => fMonth.format(new Date(2000, month - 1, 1)),
  // "Sat, 13 Dec" — adds the year when it is not this year
  date: (dayNum) => (ymd(dayNum).y === ymd(todayDn()).y ? fShort : fShortYear).format(local(dayNum)),
  // "today" / "tomorrow" / "in 5 days" / "in 3 weeks" / "in 4 months"
  inDays: (n) => (n < 14 ? fRel.format(n, 'day') : n < 60 ? fRel.format(Math.round(n / 7), 'week') : fRel.format(Math.round(n / 30.4), 'month')),
};

export const T = {
  appName: 'Petal',
  tagline: 'birthdays & name days',
  today: 'Today',
  tomorrow: 'Tomorrow',
  add: 'Add',
  save: 'Save',
  cancel: 'Cancel',
  back: 'Back',
  delete: 'Delete',
  newPerson: 'New person',
  editPerson: 'Edit',
  firstName: 'First name',
  lastName: 'Last name',
  birthday: 'Birthday',
  nameday: 'Name day',
  day: 'Day',
  month: 'Month',
  yearOptional: 'Year (optional)',
  noNameday: 'No name day',
  pickDate: 'Pick a date…',
  remindersFor: (kind) => (kind === 'birthday' ? 'Birthday reminders' : 'Name day reminders'),
  addReminder: '+ Reminder',
  giftIdeas: 'Gift ideas',
  giftPlaceholder: 'Add an idea…',
  given: (year) => `given ${year}`,
  emptyTitle: 'No one here yet',
  emptyBody: 'Add the people you love and Petal will remind you before their birthdays and name days.',
  addFirst: 'Add your first person',
  noDates: 'No dates yet',
  turns: (n) => `turns ${n}`,
  yearsOld: (n) => `${n} years old`,
  confirmDelete: (name) => `Delete ${name}? Their gift ideas go too.`,
  discard: 'Discard your changes?',
  saved: 'Saved 💗',
  deleted: 'Deleted',
  reminderLabel: (r) => `${r.days === 0 ? 'On the day' : r.days === 1 ? '1 day before' : r.days === 7 ? '1 week before' : r.days === 14 ? '2 weeks before' : r.days === 30 ? '1 month before' : `${r.days} days before`} · ${r.time}`,
  tier: { official: 'calendar', extended: 'extended list', unlisted: 'day of unlisted names', manual: 'picked by you' },
};

// Texts for one reminder schedule entry (see core/reminders.js). {n} = days left.
export function describeEvent(p, ev) {
  const first = p.firstName;
  const when = fmt.date(ev.dn);
  if (ev.kind === 'birthday') {
    const age = p.birth.year ? turningAge(p.birth.year, ev.dn) : null;
    const gifts = p.gifts.filter((g) => !g.given).length;
    return {
      tpl: {
        today: age ? `🎂 ${first} turns ${age} today!` : `🎂 It's ${first}'s birthday today!`,
        tomorrow: `🎂 ${first}'s birthday is tomorrow`,
        future: `🎂 ${first}'s birthday in {n} days`,
      },
      body: [when, age ? `turns ${age}` : null, gifts ? `🎁 ${gifts} gift idea${gifts > 1 ? 's' : ''}` : null].filter(Boolean).join(' · '),
    };
  }
  return {
    tpl: {
      today: `🌸 ${first}'s name day is today`,
      tomorrow: `🌸 ${first}'s name day is tomorrow`,
      future: `🌸 ${first}'s name day in {n} days`,
    },
    body: `${when} · ${fullName(p)}`,
  };
}

// Texts for exported calendar events (core/ics.js peopleToEvents).
export const icsTexts = {
  summary: (p, kind) => (kind === 'birthday' ? `🎂 ${fullName(p)}` : `🌸 ${fullName(p)} · name day`),
  description: (p, kind) => {
    if (kind !== 'birthday') return 'Added by Petal';
    const z = zodiacFor(p.birth.month, p.birth.day);
    const born = p.birth.year ? `Born ${fmt.dayMonth(p.birth.month, p.birth.day)} ${p.birth.year}` : `Birthday ${fmt.dayMonth(p.birth.month, p.birth.day)}`;
    return `${born} · ${z.glyph} ${z.name}\nAdded by Petal`;
  },
};

// "30 years old · turns 31 in 93 days" (used on the person screen)
export function ageLine(p, today = todayDn()) {
  if (!p.birth) return '';
  const next = nextObservanceDn(p.birth.month, p.birth.day, today);
  const left = fmt.inDays(next - today);
  if (!p.birth.year) return `Birthday ${left}`;
  return `${T.yearsOld(ageOn(p.birth, today))} · ${T.turns(turningAge(p.birth.year, next))} ${left}`;
}
