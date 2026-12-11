// #/debug — diagnostics for testing on real phones (screenshot it when something is off).
import { h, fill } from './dom.js';
import { detectPlatform, reminderStrategy } from '../platform.js';
import { state } from '../store.js';
import '../shared/kv.js';
import '../shared/due.js';

export async function renderDebug(view, { goHome }) {
  const KV = globalThis.PetalKV;
  const reg = await navigator.serviceWorker?.getRegistration();
  const perm = async (name) => (await navigator.permissions?.query({ name }).catch(() => null))?.state ?? 'n/a';
  const [schedule, delivered, est] = await Promise.all([KV.get('schedule'), KV.get('delivered'), navigator.storage?.estimate?.()]);
  const rows = [
    ['Platform', JSON.stringify(detectPlatform())],
    ['Reminder strategy', await reminderStrategy()],
    ['Version (cache)', (await caches.keys()).filter((k) => k.startsWith('petal-')).join(', ') || 'none'],
    ['Service worker', reg ? (reg.active ? 'active' : 'installing') : 'none'],
    ['Notifications', 'Notification' in window ? Notification.permission : 'unsupported'],
    ['Periodic sync permission', await perm('periodic-background-sync')],
    ['Periodic sync tags', reg?.periodicSync ? (await reg.periodicSync.getTags()).join(', ') || 'none' : 'unsupported'],
    ['Storage persisted', String((await navigator.storage?.persisted?.()) ?? 'n/a')],
    ['Storage used', est ? `${(est.usage / 1024).toFixed(0)} KB` : 'n/a'],
    ['People', String(state.people.length)],
    ['Schedule entries', String(schedule?.length ?? 0)],
    ['Delivered log', String(Object.keys(delivered ?? {}).length)],
    ['User agent', navigator.userAgent],
  ];
  const next = (schedule ?? []).filter((e) => e.fireAt > Date.now()).slice(0, 10);
  fill(view,
    h('header', { class: 'screen-head' }, h('button', { class: 'btn ghost small', type: 'button', onclick: goHome }, '‹ Back'), h('h1', {}, 'Diagnostics'), h('span', {})),
    h('section', { class: 'panel' }, h('table', { class: 'debug' }, rows.map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v))))),
    h('section', { class: 'panel' }, h('span', { class: 'label' }, 'Next reminders'),
      next.length ? h('ol', { class: 'debug-list' }, next.map((e) => h('li', {}, `${new Date(e.fireAt).toLocaleString()} — ${globalThis.PetalDue.titleFor(e, e.fireAt)}`))) : h('p', { class: 'muted' }, 'none')),
  );
}
