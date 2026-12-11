// Builds the reminder schedule that both the page and the service worker read.
// The page recomputes it after every change and on every launch, and stores it in IndexedDB
// under the key 'schedule'. The service worker never does date maths; it only filters this list.
import { nextObservanceDn, localTimeMs, localDayEndMs, isoFromDn, todayDn } from './dates.js';
import { hasNameday } from './person.js';

export const HORIZON_DAYS = 400; // a bit over a year, so everyone's next events are covered

// Each upcoming celebration of a person inside [today, today + horizonDays].
export function personEvents(p, today, horizonDays = HORIZON_DAYS) {
  const out = [];
  const add = (kind, month, day) => {
    const first = nextObservanceDn(month, day, today);
    const second = nextObservanceDn(month, day, first + 1);
    for (const d of [first, second]) if (d <= today + horizonDays) out.push({ kind, dn: d });
  };
  if (p.birth) add('birthday', p.birth.month, p.birth.day);
  if (hasNameday(p)) add('nameday', p.nameday.month, p.nameday.day);
  return out;
}

// describe(person, event) -> { tpl: { today, tomorrow, future }, body }
// `future` contains "{n}" for the number of days left, e.g. "🎂 Anna's birthday in {n} days".
// Titles are picked at delivery time, so a late reminder still says the right number of days.
export function buildSchedule(people, describe, now = new Date(), horizonDays = HORIZON_DAYS) {
  const today = todayDn(now);
  const nowMs = now.getTime();
  const out = [];
  for (const p of people) {
    for (const ev of personEvents(p, today, horizonDays)) {
      const endAt = localDayEndMs(ev.dn);
      if (endAt <= nowMs) continue;
      const eventDay = isoFromDn(ev.dn);
      const text = describe(p, ev);
      for (const r of p.reminders?.[ev.kind] ?? []) {
        out.push({
          id: `${p.id}|${ev.kind}|${eventDay}|${r.days}|${r.time}`,
          eventKey: `${p.id}|${ev.kind}|${eventDay}`,
          personId: p.id,
          kind: ev.kind,
          eventDay,
          fireAt: localTimeMs(ev.dn, r.time, r.days),
          endAt,
          tpl: text.tpl,
          body: text.body,
        });
      }
    }
  }
  return out.sort((a, b) => a.fireAt - b.fireAt);
}
