// The "⋯" sheet: reminders setup, backup/calendar files, look, language, about. Out of the way on purpose.
import { h, fill, toast } from './dom.js';
import { state, updateSettings } from '../store.js';
import { reminderStrategy, enableBackgroundReminders, disableBackgroundReminders, detectPlatform } from '../platform.js';
import { addToCalendar, saveBackup, exportCsv, pickFile, importFile } from '../io.js';
import { T, LANG, LOCALE, LANGUAGES, setLanguage } from '../texts.js';
import { reminderEditor } from './reminders.js';

let menuArgs = {};

const when = (ms) => (ms ? new Date(ms).toLocaleDateString(LOCALE) : T.never);

// args: { onImported, onLanguage, installPrompt } from app.js
export async function openMenu(args = menuArgs) {
  menuArgs = args;
  const { onImported, onLanguage, installPrompt } = args;
  const M = T.menu;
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
    background: section(M.remindersTitle,
      h('p', { class: 'muted' }, M.backgroundExplain),
      state.settings.backgroundReminders
        ? action(M.backgroundOn, M.backgroundOnHint, async () => { await disableBackgroundReminders(); await updateSettings({ backgroundReminders: false }); close(); toast(T.notify.remindersOff); })
        : action(M.turnOnBackground, M.turnOnBackgroundHint, async () => {
            const r = await enableBackgroundReminders();
            if (r.ok) { await updateSettings({ backgroundReminders: true }); toast(T.notify.remindersOn); close(); }
            else toast(r.reason === 'blocked' ? T.notify.blocked : T.notify.openFromIcon);
          }),
      action(M.testNotification, null, async () => {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(T.notify.testTitle, { body: T.notify.testBody, icon: './icons/icon-192.png', badge: './icons/badge-96.png' });
      }),
      action(M.alsoCalendar, M.alsoCalendarHint, addToCalendar),
    ),
    install: section(M.remindersTitle,
      h('p', { class: 'muted' }, M.installFirst),
      installPrompt ? action(M.installPetal, null, () => installPrompt.prompt()) : h('p', { class: 'muted' }, M.chromeHint),
    ),
    calendar: section(M.remindersTitle,
      h('p', { class: 'muted' }, detectPlatform().os === 'ios' ? M.iosCalendarExplain : M.calendarExplain),
      action(calendarStale ? M.updateCalendar : M.addToCalendar, calendarStale ? M.updateCalendarHint : M.lastAdded(when(state.settings.calendarExportAt)), addToCalendar),
      h('details', { class: 'howto' },
        h('summary', {}, M.howTitle),
        h('ol', {}, M.howSteps.map((step) => h('li', {}, step))),
      ),
    ),
  }[strategy];

  sheet.setAttribute('aria-label', T.menu);
  fill(sheet, h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }),
    h('div', { class: 'sheet-head' }, h('strong', {}, `${T.appName} 🌸`), h('button', { class: 'icon-btn small', type: 'button', 'aria-label': T.close, onclick: close }, '✕')),
    reminders,
    section(M.backupTitle,
      h('p', { class: 'muted' }, M.backupStatus(when(state.settings.lastBackupAt), persisted)),
      action(M.saveBackup, M.saveBackupHint, saveBackup),
      action(M.exportCsv, null, exportCsv),
      action(M.import, M.importHint, async () => {
        const file = await pickFile();
        close();
        if (await importFile(file)) {
          applyTheme(); // "Restore all" can bring back a different look
          onImported();
        }
      }),
    ),
    section(M.defaultsTitle,
      reminderEditor(M.birthdays, state.settings.defaultReminders.birthday, setDefaults('birthday')),
      reminderEditor(M.namedays, state.settings.defaultReminders.nameday, setDefaults('nameday')),
    ),
    section(M.lookTitle,
      h('div', { class: 'chips' }, ['auto', 'light', 'dark'].map((v) =>
        h('button', { class: 'chip' + (state.settings.theme === v ? ' on' : ''), type: 'button', onclick: async () => { await updateSettings({ theme: v }); applyTheme(); redraw(); } }, M.themes[v]))),
    ),
    // One button per language in src/i18n/index.js, each labelled in its own language.
    section(M.languageTitle,
      h('div', { class: 'chips' }, LANGUAGES.map((l) =>
        h('button', {
          class: 'chip' + (LANG === l.id ? ' on' : ''), type: 'button', lang: l.id, 'aria-pressed': String(LANG === l.id),
          onclick: async () => {
            setLanguage(l.id);
            await updateSettings({ lang: l.id }); // also rewrites the reminder texts in the new language
            await onLanguage?.();
            redraw();
          },
        }, l.name))),
    ),
    section(M.aboutTitle,
      h('p', { class: 'muted' }, M.aboutPrivacy),
      h('p', { class: 'muted' }, M.aboutData),
      h('a', { class: 'muted', href: '#/debug', onclick: close }, M.diagnostics),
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
