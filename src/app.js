// Boot, routing, service worker. Routes: #/ (agenda) · #/new (add) · #/p/<id> (edit if id exists, else add)
import { loadState, state, onChange, takeDueReminders, replacePeople, updateSettings } from './store.js';
import { renderAgenda } from './ui/agenda.js';
import { renderPersonScreen } from './ui/person.js';
import { openMenu, applyTheme } from './ui/menu.js';
import { renderDebug } from './ui/debug.js';
import { h, fill, toast } from './ui/dom.js';
import { detectPlatform, protectStorage, reminderStrategy, enableBackgroundReminders } from './platform.js';
import { getLookup } from './calendars.js';
import { resolveNameday, namesOn } from './core/namedays.js';
import { parseMmdd, todayDn, ymd, mmdd } from './core/dates.js';
import { T } from './texts.js';

const view = document.getElementById('view');
const topbar = document.getElementById('topbar');
let screen = null; // { flush } while the person screen is open
let prevRoute = null;
let cameFromAgenda = false;
let due = [];
let renderedDay = todayDn();
let installPrompt = null;
let strategy = 'calendar';
let todayNames = null;

function route() {
  const m = /^#\/p\/(.+)$/.exec(location.hash);
  if (m) return { name: 'person', id: decodeURIComponent(m[1]) };
  if (location.hash === '#/new') return { name: 'person', id: null };
  if (location.hash === '#/debug') return { name: 'debug' };
  return { name: 'agenda' };
}

function goHome() {
  if (cameFromAgenda) history.back();
  else location.replace('#/');
}

async function render() {
  await screen?.flush(); // autosave when leaving an edit screen any way (Android back, swipe…)
  screen = null;
  const r = route();
  cameFromAgenda = r.name === 'person' && prevRoute === 'agenda' ? true : r.name === 'person' ? cameFromAgenda : false;
  prevRoute = r.name;
  renderedDay = todayDn();
  topbar.hidden = r.name !== 'agenda';
  if (r.name === 'person') screen = renderPersonScreen(view, r.id, { goHome });
  else if (r.name === 'debug') renderDebug(view, { goHome });
  else renderAgenda(view, { due, cards: [installCard(), reminderCard()], todayNames });
  window.scrollTo(0, 0);
}

const DAY = 86400000;
const backupOverdue = () => state.people.length >= 3 && (!state.settings.lastBackupAt || Date.now() - state.settings.lastBackupAt > 60 * DAY);
const calendarStale = () => strategy === 'calendar' && state.settings.calendarExportAt && state.dataChangedAt > state.settings.calendarExportAt;

// The ⋯ button gets a small dot when a backup is overdue or the calendar copy is out of date.
function drawTopbar() {
  fill(topbar, h('div', { class: 'brand' }, h('span', { class: 'brand-name' }, T.appName), h('span', { class: 'brand-flower', 'aria-hidden': 'true' }, '🌸')),
    h('button', { class: 'icon-btn' + (backupOverdue() || calendarStale() ? ' dot' : ''), type: 'button', 'aria-label': 'Menu', onclick: () => openMenu({ onImported: afterImport, installPrompt }) }, '⋯'),
  );
}

function installCard() {
  const { os, standalone } = detectPlatform();
  if (standalone || localStorage.getItem('petal-install-dismissed')) return null;
  const dismiss = (e) => {
    localStorage.setItem('petal-install-dismissed', '1');
    e.currentTarget.closest('.install').remove();
  };
  if (os === 'ios') {
    return h('section', { class: 'install' },
      h('strong', {}, '📲 Put Petal on your Home Screen'),
      h('p', {}, 'Tap Share ', h('span', { class: 'kbd' }, '⬆︎'), ' → “Add to Home Screen” → keep “Open as Web App” on → Add.'),
      h('p', { class: 'muted' }, 'Add your people after installing: the Home Screen app has its own storage, separate from Safari.'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: dismiss }, 'Got it'));
  }
  if (os === 'android' && installPrompt) {
    return h('section', { class: 'install' },
      h('strong', {}, '📲 Install Petal'),
      h('p', {}, 'Installed, Petal opens like an app and can remind you in the background.'),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn primary small', type: 'button', onclick: async () => { await installPrompt.prompt(); installPrompt = null; render(); } }, 'Install'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: dismiss }, 'Later')));
  }
  return null;
}

// One-time nudge after the first person: set up reminders (they are not on by default).
function reminderCard() {
  if (!state.people.length || localStorage.getItem('petal-reminder-card-dismissed')) return null;
  const s = state.settings;
  const dismiss = (e) => {
    localStorage.setItem('petal-reminder-card-dismissed', '1');
    e.currentTarget.closest('.install').remove();
  };
  if (strategy === 'background' && !s.backgroundReminders) {
    return h('section', { class: 'install' },
      h('strong', {}, '🔔 Turn on reminders'),
      h('p', {}, 'Petal can nudge you before birthdays and name days.'),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn primary small', type: 'button', onclick: async () => {
          const r = await enableBackgroundReminders();
          if (r.ok) { await updateSettings({ backgroundReminders: true }); toast('Reminders on 🔔'); render(); }
          else toast(r.reason === 'blocked' ? 'Notifications are blocked in your phone settings' : 'Open Petal from the home screen icon first');
        } }, 'Turn on'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: dismiss }, 'Not now')));
  }
  if (strategy === 'calendar' && !s.calendarExportAt) {
    return h('section', { class: 'install' },
      h('strong', {}, '🔔 Get reminders'),
      h('p', {}, 'Add Petal’s reminders to your Calendar app so your phone alerts you, even offline.'),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn primary small', type: 'button', onclick: () => openMenu({ onImported: afterImport, installPrompt }) }, 'Show me'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: dismiss }, 'Not now')));
  }
  return null;
}

// "Ādams, Ieva" from the official list (+ a note on the day of unlisted names).
async function loadTodayNames() {
  try {
    const lookup = await getLookup(state.settings.calendar);
    const t = ymd(todayDn());
    const key = mmdd(t.m, t.d);
    const names = [...namesOn(key, lookup.calendar).official];
    if (lookup.calendar.unlistedDay?.date === key) names.push('everyone whose name is not in the calendar 🎉');
    todayNames = names.length ? names.join(', ') : null;
    const el = document.getElementById('today-names');
    if (el) fill(el, todayNames ? ['🌸 Name days today: ', h('strong', {}, todayNames)] : null);
  } catch {
    todayNames = null; // offline before first install: just skip the line
  }
}

// Re-run name-day lookups for 'auto' people (new calendar data, imports). One save for all changes.
async function refreshAutoNamedays() {
  let changed = false;
  const next = [];
  for (const p of state.people) {
    if (p.nameday.mode === 'auto') {
      const best = resolveNameday(p.firstName, await getLookup(p.nameday.calendar))[0];
      const md = best ? parseMmdd(best.key) : null;
      if (md && (md.month !== p.nameday.month || md.day !== p.nameday.day || best.tier !== p.nameday.tier)) {
        next.push({ ...p, nameday: { ...p.nameday, month: md.month, day: md.day, name: best.name, tier: best.tier }, updatedAt: Date.now() });
        changed = true;
        continue;
      }
    }
    next.push(p);
  }
  if (changed) await replacePeople(next);
  return changed;
}

async function afterImport() {
  await refreshAutoNamedays();
  render();
}

async function checkDue() {
  due = (await takeDueReminders()).filter((d) => d.daysLeft > 0); // today's events are already in "Today"
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A new version took over. Reload only if an older one was running and nobody is editing.
    if (!hadController || reloading || route().name !== 'agenda') return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'open-person') location.hash = `#/p/${encodeURIComponent(e.data.id)}`;
  });
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker failed', err));
}

async function boot() {
  try {
    await loadState();
  } catch (err) {
    fill(view, h('p', { class: 'form-error' }, 'Petal cannot open its storage on this browser (private mode?). Nothing will be saved.'));
    console.error(err);
  }
  applyTheme();
  strategy = await reminderStrategy().catch(() => 'calendar');
  drawTopbar();
  onChange(drawTopbar);
  await checkDue();
  window.addEventListener('hashchange', render);
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e;
    if (route().name === 'agenda') render();
  });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') {
      await screen?.flush();
      return;
    }
    await checkDue();
    if (renderedDay !== todayDn()) await loadTodayNames();
    if (route().name === 'agenda' && (due.length || renderedDay !== todayDn())) render();
  });
  await render();
  loadTodayNames();
  registerServiceWorker();
  if (state.people.length) protectStorage();
  if ((await refreshAutoNamedays().catch(() => false)) && route().name === 'agenda') render();
}

boot();
