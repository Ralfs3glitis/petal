// Which phone are we on, is the app installed, and which reminder strategy works here.
export function detectPlatform() {
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return { os: ios ? 'ios' : android ? 'android' : 'other', standalone };
}

// 'background' : Android/Chromium installed app — the service worker shows notifications (approximate time)
// 'install'    : Android/Chromium in a browser tab — install first, then background works
// 'calendar'   : iPhone and everything else — reminders go into the phone's Calendar app (.ics with alarms)
export async function reminderStrategy() {
  const { os, standalone } = detectPlatform();
  if (os === 'ios') return 'calendar';
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg || !('periodicSync' in reg) || !('Notification' in window)) return 'calendar';
  if (!standalone) return 'install';
  return 'background';
}

// Asks for notification permission (MUST be called from a tap) and registers the daily check.
export async function enableBackgroundReminders() {
  if ((await Notification.requestPermission()) !== 'granted') return { ok: false, reason: 'blocked' };
  const reg = await navigator.serviceWorker.ready;
  const status = await navigator.permissions.query({ name: 'periodic-background-sync' }).catch(() => ({ state: 'denied' }));
  if (status.state !== 'granted') return { ok: false, reason: 'not-installed' };
  await reg.periodicSync.register('petal-reminders', { minInterval: 12 * 60 * 60 * 1000 });
  return { ok: true };
}

export async function disableBackgroundReminders() {
  const reg = await navigator.serviceWorker.ready;
  await reg.periodicSync?.unregister('petal-reminders');
}

// Ask the browser not to evict our data. Home Screen apps are usually granted this silently.
export async function protectStorage() {
  if (!navigator.storage?.persist) return false;
  return (await navigator.storage.persisted()) || navigator.storage.persist();
}
