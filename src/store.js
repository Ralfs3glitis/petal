// App state + persistence. The ONLY module that writes to IndexedDB from the page.
import './shared/kv.js';
import './shared/due.js';
import { defaultSettings, sanitizeSettings } from './core/backup.js';
import { sanitizePerson } from './core/person.js';
import { buildSchedule } from './core/reminders.js';
import { describeEvent, setLanguage } from './texts.js';

const KV = globalThis.PetalKV;
const Due = globalThis.PetalDue;
export const SCHEMA = 1;

export const state = { schema: SCHEMA, people: [], settings: defaultSettings(), dataChangedAt: 0 };

const listeners = new Set();
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Upgrades older saved data step by step. Add a new `if` block when SCHEMA goes up.
function migrate(saved) {
  const s = { ...saved };
  // if (s.schema === 1) { /* change shape */ s.schema = 2; }
  return s;
}

export async function loadState() {
  const saved = await KV.get('state');
  if (saved) {
    const s = migrate(saved);
    state.people = (s.people ?? []).map((p) => sanitizePerson(p)).filter(Boolean);
    state.settings = sanitizeSettings(s.settings, true);
    state.dataChangedAt = s.dataChangedAt ?? 0;
  }
  setLanguage(state.settings.lang); // before the schedule: its reminder texts are written in this language
  await KV.set('schedule', buildSchedule(state.people, describeEvent)); // roll forward on every launch
}

const snapshot = () => JSON.parse(JSON.stringify(state));

async function persist(dataChanged = true) {
  if (dataChanged) state.dataChangedAt = Date.now();
  await KV.setMany([
    ['state', snapshot()],
    ['schedule', buildSchedule(state.people, describeEvent)],
  ]);
  listeners.forEach((fn) => fn());
}

export const getPerson = (id) => state.people.find((p) => p.id === id) ?? null;

export async function savePerson(person) {
  const now = Date.now();
  person.updatedAt = now;
  person.createdAt ||= now;
  const i = state.people.findIndex((p) => p.id === person.id);
  if (i >= 0) state.people[i] = person;
  else state.people.push(person);
  await persist();
  await acknowledgeDue(person.id); // you are looking at them right now: no catch-up alert
}

export async function deletePerson(id) {
  state.people = state.people.filter((p) => p.id !== id);
  await persist();
}

export async function addPeople(list) {
  state.people.push(...list);
  await persist();
}

export async function replacePeople(list) {
  state.people = list;
  await persist();
}

export async function updateSettings(patch, dataChanged = false) {
  Object.assign(state.settings, patch);
  await persist(dataChanged);
}

// Reminders that are due right now (for the in-app banner). Marks them delivered so the
// service worker will not notify about them again.
export async function takeDueReminders(now = Date.now()) {
  const [schedule, saved] = await Promise.all([KV.get('schedule'), KV.get('delivered')]);
  const delivered = saved ?? {};
  const due = Due.pickDue(schedule ?? [], delivered, now);
  if (due.length) {
    Due.markDelivered(delivered, due);
    Due.prune(delivered, now);
    await KV.set('delivered', delivered);
  }
  return due.filter((g) => !g.silent).map((g) => ({ ...g.entry, title: Due.titleFor(g.entry, now), daysLeft: Due.daysLeft(g.entry.eventDay, now) }));
}

// After a language switch: the same due reminders, worded from the rebuilt schedule.
export async function relabelDue(items, now = Date.now()) {
  if (!items.length) return items;
  const schedule = (await KV.get('schedule')) ?? [];
  return items.map((d) => {
    const e = schedule.find((x) => x.id === d.id);
    return e ? { ...e, title: Due.titleFor(e, now), daysLeft: d.daysLeft } : d;
  });
}

async function acknowledgeDue(personId, now = Date.now()) {
  const [schedule, saved] = await Promise.all([KV.get('schedule'), KV.get('delivered')]);
  const delivered = saved ?? {};
  const due = Due.pickDue((schedule ?? []).filter((e) => e.personId === personId), delivered, now);
  if (due.length) await KV.set('delivered', Due.markDelivered(delivered, due));
}
