// Agenda model: every person's next birthday and next name day, nearest first, grouped by date.
import { nextObservanceDn, turningAge } from './dates.js';
import { zodiacFor } from './zodiac.js';
import { fold } from './namedays.js';
import { fullName, hasNameday } from './person.js';

const collator = new Intl.Collator(undefined, { sensitivity: 'base' });

// filter: 'all' | 'birthday' | 'nameday'; query: free text matched against the full name.
export function buildAgenda(people, today, { filter = 'all', query = '' } = {}) {
  const q = fold(query);
  const items = [];
  const undated = [];
  for (const p of people) {
    if (q && !fold(fullName(p)).includes(q)) continue;
    if (!p.birth && !hasNameday(p)) {
      undated.push(p);
      continue;
    }
    const openGifts = p.gifts.filter((g) => !g.given).length;
    if (p.birth && filter !== 'nameday') {
      const d = nextObservanceDn(p.birth.month, p.birth.day, today);
      items.push({
        kind: 'birthday',
        dn: d,
        person: p,
        turning: p.birth.year ? turningAge(p.birth.year, d) : null,
        zodiac: zodiacFor(p.birth.month, p.birth.day),
        openGifts,
      });
    }
    if (hasNameday(p) && filter !== 'birthday') {
      items.push({ kind: 'nameday', dn: nextObservanceDn(p.nameday.month, p.nameday.day, today), person: p, turning: null, zodiac: null, openGifts });
    }
  }
  items.sort(
    (a, b) =>
      a.dn - b.dn ||
      (a.kind === b.kind ? 0 : a.kind === 'birthday' ? -1 : 1) ||
      collator.compare(fullName(a.person), fullName(b.person)),
  );
  const groups = [];
  for (const it of items) {
    const last = groups[groups.length - 1];
    if (last && last.dn === it.dn) last.items.push(it);
    else groups.push({ dn: it.dn, daysAway: it.dn - today, items: [it] });
  }
  undated.sort((a, b) => collator.compare(fullName(a), fullName(b)));
  return { groups, undated };
}
