// Loads name-day calendars on demand (served from the service-worker cache after install).
import { makeLookup } from './core/namedays.js';

const BASE = './data/calendars/';
let indexPromise = null;
const lookups = new Map(); // id -> Promise<lookup>

async function getJson(file) {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`Could not load ${file}`);
  return res.json();
}

// [{ id, name, nativeName, flag, file }]
export function listCalendars() {
  indexPromise ??= getJson('index.json').then((j) => j.calendars);
  return indexPromise;
}

// Main + extended list together; built once, then reused.
export function getLookup(id) {
  if (!lookups.has(id)) {
    const p = (async () => {
      const entry = (await listCalendars()).find((c) => c.id === id);
      if (!entry) throw new Error(`Unknown calendar "${id}"`);
      const cal = await getJson(entry.file);
      const ext = cal.extendedFile ? await getJson(cal.extendedFile) : null;
      return makeLookup(cal, ext);
    })();
    p.catch(() => lookups.delete(id)); // allow a retry after a network error
    lookups.set(id, p);
  }
  return lookups.get(id);
}
