// The "⋯" sheet: reminders setup, backup/calendar files, look, about. Out of the way on purpose.
import { h, fill, toast } from './dom.js';
import { state, updateSettings } from '../store.js';
import { reminderStrategy, enableBackgroundReminders, disableBackgroundReminders, detectPlatform } from '../platform.js';
import { addToCalendar, saveBackup, exportCsv, pickFile, importFile } from '../io.js';
import { T } from '../texts.js';
import { reminderEditor } from './reminders.js';

let menuArgs = {};

const when = (ms) => (ms ? new Date(ms).toLocaleDateString() : 'never');

export async function openMenu(args = menuArgs) {
  menuArgs = args;
  const { onImported, installPrompt } = args;
  const sheet = document.getElementById('sheet');
  const redraw = () => openMenu(menuArgs);
  const setDefaults = (kind) => async (next) => {
    await updateSettings({ defaultReminders: { ...state.settings.defaultReminders, [kind]: next } });
    redraw();
  };
  const strategy = await reminderStrategy();
  const persisted = (await navigator.storage?.persisted?.()) ?? false;
  const calendarStale = state.settings.calendarExportAt && state.dataChangedAt > state.settings.calendarExportAt;

  const close = () => sheet.close();
  const section = (title, ...kids) => h('section', { class: 'sheet-section' }, h('h3', {}, title), ...kids);
  const action = (label, hint, onclick) =>
    h('button', { class: 'row-btn', type: 'button', onclick }, h('span', {}, label), hint ? h('small', { class: 'muted' }, hint) : null);

  const reminders = {
    background: section('🔔 Reminders',
      h('p', { class: 'muted' }, 'Android checks in the background about twice a day, so an alert can arrive a few hours after its time. For exact times, also add Petal to your calendar.'),
      state.settings.backgroundReminders
        ? action('Background reminders: on ✓', 'Tap to turn off', async () => { await disableBackgroundReminders(); await updateSettings({ backgroundReminders: false }); close(); toast('Background reminders off'); })
        : action('Turn on background reminders', 'Asks for notification permission', async () => {
            const r = await enableBackgroundReminders();
            if (r.ok) { await updateSettings({ backgroundReminders: true }); toast('Reminders on 🔔'); close(); }
            else toast(r.reason === 'blocked' ? 'Notifications are blocked in your phone settings' : 'Open Petal from the home screen icon first');
          }),
      action('Send a test notification', null, async () => {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification('Petal 🌸', { body: 'Notifications work!', icon: './icons/icon-192.png', badge: './icons/badge-96.png' });
      }),
      action('Also add to my calendar (.ics)', 'Exact-time alerts', addToCalendar),
    ),
    install: section('🔔 Reminders',
      h('p', { class: 'muted' }, 'Install Petal first, then it can remind you in the background.'),
      installPrompt ? action('Install Petal', null, () => installPrompt.prompt()) : h('p', { class: 'muted' }, 'Chrome menu ⋮ → “Add to Home screen” / “Install app”.'),
    ),
    calendar: section('🔔 Reminders',
      h('p', { class: 'muted' }, detectPlatform().os === 'ios'
        ? 'iPhone web apps cannot wake up in the background, so Petal hands its reminders to the Calendar app. It alerts you even offline.'
        : 'This browser cannot remind you in the background, so Petal hands its reminders to your calendar app.'),
      action(calendarStale ? 'Update my calendar ✨' : 'Add reminders to my calendar', calendarStale ? 'You changed things since the last time' : `Last added: ${when(state.settings.calendarExportAt)}`, addToCalendar),
      h('details', { class: 'howto' },
        h('summary', {}, 'How does this work?'),
        h('ol', {},
          h('li', {}, 'In the Calendar app, add a new calendar called “Petal”.'),
          h('li', {}, 'Tap “Add reminders to my calendar” above.'),
          h('li', {}, 'Choose the “Petal” calendar, then tap “Add All”.'),
          h('li', {}, 'Changed something? Delete the “Petal” calendar in Calendar, create it again, and repeat.'),
        ),
      ),
    ),
  }[strategy];

  fill(sheet, h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }),
    h('div', { class: 'sheet-head' }, h('strong', {}, `${T.appName} 🌸`), h('button', { class: 'icon-btn small', type: 'button', 'aria-label': 'Close', onclick: close }, '✕')),
    reminders,
    section('💾 Backup',
      h('p', { class: 'muted' }, `Your people live only on this phone. Last backup: ${when(state.settings.lastBackupAt)}.${persisted ? ' Storage is protected ✓' : ''}`),
      action('Save a backup (.ics)', 'Everything, gift ideas too. Calendar apps can open it.', saveBackup),
      action('Export a spreadsheet (.csv)', null, exportCsv),
      action('Import (.ics or .csv)', 'Petal backups, Google/Apple calendar files, contact sheets', async () => {
        const file = await pickFile();
        close();
        if (await importFile(file)) {
          applyTheme(); // "Restore all" can bring back a different look
          onImported();
        }
      }),
    ),
    section('⏰ Reminders for new people',
      reminderEditor('🎂 Birthdays', state.settings.defaultReminders.birthday, setDefaults('birthday')),
      reminderEditor('🌸 Name days', state.settings.defaultReminders.nameday, setDefaults('nameday')),
    ),
    section('🎨 Look',
      h('div', { class: 'chips' }, [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Night']].map(([v, label]) =>
        h('button', { class: 'chip' + (state.settings.theme === v ? ' on' : ''), type: 'button', onclick: async () => { await updateSettings({ theme: v }); applyTheme(); redraw(); } }, label))),
    ),
    section('💗 About',
      h('p', { class: 'muted' }, 'Petal keeps everything on this device. No accounts, no servers, no tracking.'),
      h('p', { class: 'muted' }, 'Latvian name days: Valsts valodas centrs lists via CaptSolo/lv-namedays (MIT).'),
      h('a', { class: 'muted', href: '#/debug', onclick: close }, 'Diagnostics'),
    ),
  );
  if (!sheet.open) sheet.showModal();
}

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

// 'auto' follows the phone; also recolours the status bar via <meta name="theme-color">.
export function applyTheme() {
  const t = state.settings.theme;
  const dark = t === 'dark' || (t === 'auto' && darkQuery.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1E1519' : '#FFF7FA');
}
darkQuery.addEventListener('change', applyTheme);
