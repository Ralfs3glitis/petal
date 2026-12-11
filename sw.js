/* Petal service worker. Classic script (not a module) so every browser can run it. */
importScripts('./src/shared/kv.js', './src/shared/due.js');

const VERSION = '__BUILD__'; // CI replaces this with the commit hash, which makes every deploy a new worker
const CACHE = 'petal-' + VERSION;

// EVERY file the app needs offline. scripts/check-site.mjs fails the build if one is missing.
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './src/app.js',
  './src/store.js',
  './src/texts.js',
  './src/calendars.js',
  './src/io.js',
  './src/platform.js',
  './src/ui/dom.js',
  './src/ui/agenda.js',
  './src/ui/menu.js',
  './src/ui/person.js',
  './src/ui/reminders.js',
  './src/ui/debug.js',
  './src/core/agenda.js',
  './src/core/backup.js',
  './src/core/csv.js',
  './src/core/dates.js',
  './src/core/ics.js',
  './src/core/namedays.js',
  './src/core/person.js',
  './src/core/reminders.js',
  './src/core/zodiac.js',
  './src/shared/due.js',
  './src/shared/kv.js',
  './src/i18n/index.js',
  './src/i18n/en.js',
  './src/i18n/lv.js',
  './data/calendars/index.json',
  './data/calendars/lv.json',
  './data/calendars/lv-extended.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/badge-96.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // cache: 'reload' skips the HTTP cache (GitHub Pages caches files for 10 minutes)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Only delete OUR old caches: other GitHub Pages projects on the same account share this origin.
      for (const key of await caches.keys()) if (key.startsWith('petal-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(caches.match('./index.html').then((hit) => hit || fetch(req)));
    return;
  }
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});

// Android (Chromium) only: the browser wakes us up roughly once or twice a day.
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'petal-reminders') event.waitUntil(notifyDue());
});

async function notifyDue() {
  const hour = new Date().getHours();
  if (hour < 8 || hour >= 22) return; // quiet hours: never buzz at night
  const [schedule, saved] = await Promise.all([PetalKV.get('schedule'), PetalKV.get('delivered')]);
  if (!Array.isArray(schedule) || schedule.length === 0) return;
  const delivered = saved || {};
  const now = Date.now();
  const due = PetalDue.pickDue(schedule, delivered, now);
  if (due.length === 0) return;
  // At most 5 alerts per wake-up. Only those (and silent groups) count as delivered: the rest wait for
  // the next wake-up or the in-app banner instead of being marked delivered unseen.
  const shown = due.filter((g) => !g.silent).slice(0, 5);
  for (const group of shown) {
    await self.registration.showNotification(PetalDue.titleFor(group.entry, now), {
      body: group.entry.body,
      tag: group.entry.eventKey, // a newer reminder for the same event replaces the older one
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      data: { personId: group.entry.personId },
    });
  }
  PetalDue.markDelivered(delivered, due.filter((g) => g.silent).concat(shown));
  PetalDue.prune(delivered, now);
  await PetalKV.set('delivered', delivered);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const id = (event.notification.data && event.notification.data.personId) || '';
  const url = new URL('./#/p/' + encodeURIComponent(id), self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (windows.length > 0) {
        await windows[0].focus();
        windows[0].postMessage({ type: 'open-person', id });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
