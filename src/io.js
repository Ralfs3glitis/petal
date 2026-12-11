// Export / import flows. Everything stays on the device: files are created in memory and handed
// to the OS (download or share sheet). Nothing is uploaded anywhere.
import { h, confirmDialog, choiceDialog, toast } from './ui/dom.js';
import { peopleToEvents, buildIcs, readIcs, toBase64Utf8 } from './core/ics.js';
import { peopleToCsv, csvToPeople } from './core/csv.js';
import { makeBackup, readBackup, mergeById, splitDuplicates } from './core/backup.js';
import { sanitizePerson, fullName } from './core/person.js';
import { zodiacFor } from './core/zodiac.js';
import { isoFromDn, todayDn } from './core/dates.js';
import { state, addPeople, replacePeople, updateSettings } from './store.js';
import { icsTexts, T, zodiacText, setLanguage } from './texts.js';
import { detectPlatform } from './platform.js';

const stamp = () => {
  const d = new Date();
  return `${isoFromDn(todayDn(d))}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
};

// share = true: open the share sheet (iPhone: "Save to Files"). Otherwise a normal download.
export async function deliverFile(name, mime, text, share = false) {
  const file = new File([text], name, { type: mime });
  if (share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false; // user closed the sheet
    }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

// iPhone: how "Add reminders to my calendar" hands the file to iOS.
// 'download' -> Safari shows the Calendar "Add All" sheet (expected). If a real iPhone in Home Screen
// mode shows a plain file preview instead, switch to 'share' (share sheet -> Calendar / Save to Files).
const IOS_CALENDAR_DELIVERY = 'download';

// Calendar-only file (no hidden backup): for Apple Calendar / Google Calendar reminders.
export async function addToCalendar() {
  const ics = buildIcs({ events: peopleToEvents(state.people, icsTexts), calName: T.files.calendarName });
  const share = detectPlatform().os === 'ios' && IOS_CALENDAR_DELIVERY === 'share';
  // The timestamp in the name matters: iOS hides "Add All" for a file name it has imported before.
  if (await deliverFile(`petal-calendar-${stamp()}.ics`, 'text/calendar', ics, share)) await updateSettings({ calendarExportAt: Date.now() });
}

// Full backup: a normal calendar file PLUS every Petal detail (gift ideas, reminders, settings).
export async function saveBackup() {
  const b64 = toBase64Utf8(JSON.stringify(makeBackup(state)));
  const ics = buildIcs({ events: peopleToEvents(state.people, icsTexts), calName: T.files.backupCalendarName, backupB64: b64 });
  if (await deliverFile(`petal-backup-${stamp()}.ics`, 'text/calendar', ics, detectPlatform().os === 'ios')) await updateSettings({ lastBackupAt: Date.now() });
}

export async function exportCsv() {
  const csv = peopleToCsv(state.people, (p) => (p.birth ? zodiacText(zodiacFor(p.birth.month, p.birth.day)).name : ''));
  await deliverFile(`petal-people-${stamp()}.csv`, 'text/csv', csv, detectPlatform().os === 'ios');
}

export function pickFile() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: '.ics,.csv,text/calendar,text/csv', onchange: () => resolve(input.files[0] ?? null) });
    input.click();
  });
}

const withDefaults = (p) => ({ ...p, reminders: p.reminders ?? state.settings.defaultReminders });
const preview = (list) => list.slice(0, 6).map(fullName).join(', ') + (list.length > 6 ? ` ${T.files.more(list.length - 6)}` : '');

// Returns true when something was imported (caller then re-resolves name days and re-renders).
export async function importFile(file) {
  if (!file) return false;
  if (file.size > 5 * 1024 * 1024) {
    toast(T.files.tooBig);
    return false;
  }
  const text = await file.text();
  try {
    if (/^﻿?\s*BEGIN:VCALENDAR/i.test(text)) {
      const r = readIcs(text);
      if (r.backupJson) {
        const backup = readBackup(r.backupJson);
        const m = mergeById(state.people, backup.people);
        // "Restore all": the people plus the backup's settings (restoring your own phone).
        // "People only": the people and their data; this device keeps its settings (moving people between devices).
        // Device-only settings (background reminders, backup and calendar dates) never travel: see sanitizeSettings.
        const choice = await choiceDialog(T.files.restoreQuestion(m.added, m.updated), [
          { label: T.files.peopleOnly, value: 'people' },
          { label: T.files.restoreAll, value: 'all', kind: 'primary' },
        ]);
        if (!choice) return false;
        await replacePeople(m.people);
        if (choice === 'all') {
          const { calendar, defaultReminders, theme, lang } = backup.settings;
          setLanguage(lang); // first, so the reminders saved next are worded in it
          await updateSettings({ calendar, defaultReminders, theme, lang });
        }
        toast(choice === 'all' ? T.files.backupRestored : T.files.peopleRestored);
        return true;
      }
      if (r.people.length) {
        // Calendar files carry no edit times and no gift ideas. updatedAt 0 = "older than anything here", so
        // people already on this phone stay as they are (gift ideas included); only missing people are added.
        const own = r.people.map((p) => sanitizePerson({ ...p, updatedAt: 0 })).filter(Boolean);
        const m = mergeById(state.people, own);
        if (!(await confirmDialog(T.files.importCalendarQuestion(own.length, m.added), T.files.import))) return false;
        await replacePeople(m.people);
        return true;
      }
      return importForeign(r.foreign.map(withDefaults), []);
    }
    const { people, warnings } = csvToPeople(text, T.csv);
    return importForeign(people.map(withDefaults), warnings);
  } catch (e) {
    if (!e.code) console.error(e); // not one of core's friendly errors: keep the details for debugging
    toast(T.errors[e.code] ?? T.files.couldNotRead);
    return false;
  }
}

async function importForeign(list, warnings) {
  const clean = list.map((p) => sanitizePerson(p)).filter(Boolean);
  const { fresh, dupes } = splitDuplicates(state.people, clean);
  if (fresh.length === 0) {
    toast(clean.length ? T.files.everyoneHere : T.files.nothingFound);
    return false;
  }
  const msg = `${T.files.addQuestion(fresh.length, preview(fresh), dupes.length)}${warnings.length ? `\n\n⚠️ ${warnings.slice(0, 3).join('\n⚠️ ')}` : ''}`;
  if (!(await confirmDialog(msg, T.add))) return false;
  await addPeople(fresh);
  toast(T.files.added(fresh.length));
  return true;
}
