// Name-day lookup. Pure functions: the calendar JSON is loaded elsewhere and passed in.
//
// Calendar file (data/calendars/<id>.json):
//   { format: 1, id, name, locale, source, license, updated,
//     unlistedDay: { date: 'MM-DD', label } | null,   // day for names that are in no list
//     extendedFile: '<id>-extended.json' | null,      // optional second, bigger list
//     days: { 'MM-DD': ['Name', ...], ... } }          // all 366 keys, arrays may be empty
// Extended file: { format: 1, id, tier: 'extended', days: { 'MM-DD': [...] } }

export const norm = (s) => String(s ?? '').normalize('NFC').trim().toLowerCase();

// Diacritic-insensitive form: "Jānis" -> "janis", "Žanna" -> "zanna".
export const fold = (s) => norm(s).normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC');

function push(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

export function indexDays(days, tier) {
  const exact = new Map();
  const folded = new Map();
  for (const [key, names] of Object.entries(days)) {
    for (const name of names) {
      const hit = { key, name, tier };
      push(exact, norm(name), hit);
      push(folded, fold(name), hit);
    }
  }
  return { exact, folded };
}

// Build once per calendar and keep it in memory.
export function makeLookup(calendar, extended = null) {
  const main = indexDays(calendar.days, 'official');
  const ext = extended ? indexDays(extended.days, 'extended') : null;
  // Priority: official exact, official without diacritics, extended exact, extended without diacritics.
  // So "Janis" -> Jānis (06-24, official) first, and Janis (08-27, extended) as an alternative.
  const passes = [
    [main.exact, norm],
    [main.folded, fold],
  ];
  if (ext) passes.push([ext.exact, norm], [ext.folded, fold]);
  return { calendar, passes };
}

// "Anna Marija" -> ["anna marija", "anna", "marija"]; "Anna-Marija" likewise.
export function nameTokens(firstName) {
  const full = norm(firstName);
  return [...new Set([full, ...full.split(/[\s-]+/)])].filter(Boolean);
}

// All matching dates, best first, one entry per date: [{ key: 'MM-DD', name, tier }].
export function findCandidates(firstName, lookup) {
  const tokens = nameTokens(firstName);
  const out = [];
  const seen = new Set();
  for (const [map, keyFn] of lookup.passes) {
    for (const token of tokens) {
      for (const hit of map.get(keyFn(token)) ?? []) {
        if (!seen.has(hit.key)) {
          seen.add(hit.key);
          out.push(hit);
        }
      }
    }
  }
  return out;
}

// Candidates, or the calendar's "unlisted names" day when nothing matches.
export function resolveNameday(firstName, lookup) {
  const found = findCandidates(firstName, lookup);
  if (found.length) return found;
  const u = lookup.calendar.unlistedDay;
  return u ? [{ key: u.date, name: null, tier: 'unlisted' }] : [];
}

// Names celebrated on a date (used for a "Today's name days" line in the agenda header).
export function namesOn(key, calendar, extended = null) {
  return { official: calendar.days[key] ?? [], extended: extended?.days[key] ?? [] };
}
