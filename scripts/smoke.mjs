// End-to-end smoke test in a real (headless) Chromium. Dev-only, never shipped.
//   npm install            (installs puppeteer-core, the only dev dependency)
//   npm run smoke          (or: CHROME_PATH=/path/to/chrome node scripts/smoke.mjs [siteDir])
// Screenshots land in .smoke/ (git-ignored). Look at them: the app must look cute, not just pass.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readIcs } from '../src/core/ics.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, '.smoke');
const DL = join(OUT, 'downloads');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(DL, { recursive: true });
const PORT = 8123;
const ORIGIN = `http://localhost:${PORT}`;
const server = spawn(process.execPath, [join(ROOT, 'scripts/serve.mjs'), ...process.argv.slice(2)], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
// Wait until OUR server listens. If the port is taken (say, a server left over from an aborted run),
// stop here: otherwise the test would silently run against whatever code that other server serves.
await new Promise((resolve, reject) => {
  server.stdout.on('data', (d) => String(d).includes(`:${PORT}/`) && resolve());
  server.on('exit', (code) => reject(new Error(`the test server did not start (is port ${PORT} in use?), exit code ${code}`)));
});

const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/chromium', headless: true, userDataDir: join(OUT, 'profile') });
const results = [];
const problems = [];
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (page, name, fullPage = true) => page.screenshot({ path: join(OUT, `${name}.png`), fullPage });

async function newPhone(userAgent) {
  const page = await browser.newPage();
  await page.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent });
  page.on('console', (m) => ['error', 'warn'].includes(m.type()) && problems.push(`console.${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  return page;
}
const people = (page) => page.evaluate(async () => (await import('./src/store.js')).state.people);

try {
  await browser.defaultBrowserContext().overridePermissions(ORIGIN, ['notifications']);
  const page = await newPhone(ANDROID);
  await (await page.createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });

  // 1. First visit: empty state, service worker takes control, cache exists
  await page.goto(`${ORIGIN}/petal/`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.empty');
  await shot(page, '1-empty', false);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload({ waitUntil: 'networkidle0' });
  ok('service worker controls the page', await page.evaluate(() => Boolean(navigator.serviceWorker.controller)));
  ok('cache created', (await page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('petal-')))).length === 1);

  // 2. Add a person through the UI (day picked before month on purpose)
  await page.click('.fab');
  await page.waitForSelector('.screen-head h1');
  ok('add mode', (await page.$eval('.screen-head h1', (e) => e.textContent)) === 'New person');
  const [first, last] = await page.$$('.panel .field input');
  await first.type('Anna');
  await last.type('Bērziņa');
  const [daySel, monthSel] = await page.$$('.row3 select');
  await daySel.select('18');
  await monthSel.select('12');
  await page.type('.row3 input', '1996');
  await page.waitForFunction(() => document.querySelector('.stack select')?.selectedOptions[0]?.textContent.includes('Anna'), { timeout: 3000 });
  ok('name day found automatically', true, await page.$eval('.stack select', (s) => s.selectedOptions[0].textContent));
  await page.type('.gift-input', 'Book about cats');
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, '2-add');
  await page.click('.screen-head .btn.primary');
  await page.waitForSelector('.card');
  ok('person appears in the agenda', (await page.$$eval('.card-name', (els) => els.map((e) => e.textContent))).includes('Anna Bērziņa'));

  // 3. More people (through the store, same module instance as the app)
  await page.evaluate(async () => {
    const store = await import('./src/store.js');
    const { newPersonDraft } = await import('./src/core/person.js');
    const now = new Date();
    const at = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return { day: d.getDate(), month: d.getMonth() + 1 }; };
    const mk = (firstName, lastName, birth, nd, gifts = []) => {
      const p = newPersonDraft(store.state.settings);
      Object.assign(p, { firstName, lastName, birth });
      p.nameday = nd ? { mode: 'manual', calendar: 'lv', ...nd, name: null, tier: 'manual' } : { ...p.nameday, mode: 'none' };
      p.gifts = gifts.map((text, i) => ({ id: `g${i}${firstName}`, text, given: null, added: '2026-12-01' }));
      return p;
    };
    await store.addPeople([
      mk('Līga', 'Ozola', { ...at(0), year: 1999 }, null, ['Pastel scarf', 'Concert tickets']),
      mk('Jānis', 'Kalniņš', { ...at(3), year: 1990 }, at(1)),
      mk('Marta', 'Liepa', { ...at(40), year: null }, at(3)),
      mk('Kārlis', '', null, null),
    ]);
  });
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('.day.today');
  await page.waitForFunction(() => document.getElementById('today-names')?.textContent.length > 0, { timeout: 3000 }).catch(() => {});
  const isFeb29 = new Date().getMonth() === 1 && new Date().getDate() === 29; // the only day without names
  ok("today's name days line", isFeb29 || (await page.$eval('#today-names', (e) => e.textContent)).includes('Name days today'));
  await shot(page, '3-agenda');

  // 4. Edit mode through #/p/<id>, autosave, unknown id -> add mode, delete stays deleted
  const anna = (await people(page)).find((p) => p.firstName === 'Anna');
  await page.evaluate((id) => { location.hash = `#/p/${id}`; }, anna.id);
  await page.waitForSelector('.gift-text');
  ok('edit mode, prefilled', (await page.$eval('.screen-head h1', (e) => e.textContent)) === 'Edit' && (await page.$eval('.panel .field input', (e) => e.value)) === 'Anna');
  await page.type('.gift-input', 'Pink teapot');
  await page.keyboard.press('Enter');
  await sleep(700);
  await shot(page, '4-edit');
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('.gift-text');
  ok('gift idea autosaved', (await page.$$eval('.gift-text', (els) => els.map((e) => e.textContent))).includes('Pink teapot'));
  // "Pick a date…" once snapped back to the candidate with the same date and never showed the selects
  await page.waitForFunction(() => document.querySelector('.stack select')?.selectedOptions[0]?.textContent.includes('Anna'), { timeout: 3000 });
  await page.select('.stack select', 'manual');
  ok('"Pick a date…" shows day + month', (await page.$$('.stack .row2 select')).length === 2);
  await page.evaluate(() => { location.hash = '#/p/no-such-id'; });
  await page.waitForFunction(() => document.querySelector('.screen-head h1')?.textContent === 'New person');
  ok('unknown id opens add mode', true);
  const karlis = (await people(page)).find((p) => p.firstName === 'Kārlis');
  await page.evaluate((id) => { location.hash = `#/p/${id}`; }, karlis.id);
  await page.waitForSelector('.btn.danger.wide');
  await page.click('.btn.danger.wide');
  await page.waitForSelector('dialog.dialog[open]');
  await page.click('dialog.dialog .btn.danger');
  await page.waitForSelector('.fab');
  await sleep(500);
  ok('deleted person stays deleted', !(await people(page)).some((p) => p.firstName === 'Kārlis'));

  // 5. Service worker delivers due reminders once (quiet hours faked off)
  await page.evaluate(async () => { await import('./src/shared/kv.js'); await globalThis.PetalKV.set('delivered', {}); });
  const sw = await (await browser.waitForTarget((t) => t.type() === 'service_worker')).worker();
  const run = () => sw.evaluate(async () => {
    const real = Date.prototype.getHours;
    Date.prototype.getHours = function () { return 12; };
    try { await notifyDue(); } finally { Date.prototype.getHours = real; }
    const shown = await self.registration.getNotifications();
    shown.forEach((n) => n.close());
    return shown.map((n) => n.title);
  });
  const firstRun = await run();
  ok('service worker shows due reminders', firstRun.length > 0, firstRun.join(' | '));
  ok('no duplicates on the next run', (await run()).length === 0);
  // More than 5 due in one wake-up: the rest must stay pending (next wake-up or banner), not vanish unseen.
  // Checked through the delivered log, not getNotifications(), which can lag behind in headless Chromium.
  await page.evaluate(async () => {
    const store = await import('./src/store.js');
    const { newPersonDraft } = await import('./src/core/person.js');
    const d = new Date();
    d.setDate(d.getDate() + 2);
    await store.addPeople(Array.from({ length: 6 }, (_, i) => {
      const p = newPersonDraft(store.state.settings);
      Object.assign(p, { firstName: `Extra${i}`, birth: { day: d.getDate(), month: d.getMonth() + 1, year: 1990 } });
      p.nameday = { ...p.nameday, mode: 'none' };
      return p;
    }));
    await globalThis.PetalKV.set('delivered', {});
  });
  await run();
  const pending = await sw.evaluate(async () => PetalDue.pickDue(await PetalKV.get('schedule'), (await PetalKV.get('delivered')) || {}, Date.now()).filter((g) => !g.silent).length);
  ok('more than 5 due: the rest wait for the next wake-up', pending > 0, `${pending} still pending`);
  await run();
  await page.evaluate(async () => {
    const store = await import('./src/store.js');
    await store.replacePeople(store.state.people.filter((p) => !p.firstName.startsWith('Extra')));
  });

  // 6. Backup export (download) contains everything
  await page.evaluate(async () => (await import('./src/io.js')).saveBackup());
  await sleep(800);
  const file = readdirSync(DL).find((f) => /^petal-backup-.*\.ics$/.test(f));
  ok('backup downloaded', Boolean(file), file);
  if (file) ok('backup has gift ideas', readIcs(readFileSync(join(DL, file), 'utf8')).backupJson.includes('Pink teapot'));

  // 7. Import a Google-style .ics and a Latvian-Excel .csv
  const importText = async (name, type, text) => {
    const done = page.evaluate((n, t, x) => import('./src/io.js').then((io) => io.importFile(new File([x], n, { type: t }))), name, type, text);
    // If a step below throws, this evaluate is still pending when the browser closes; without a handler
    // its rejection would abort the whole run before the PASS/FAIL list is printed.
    done.catch(() => {});
    await page.waitForSelector('dialog.dialog[open]');
    await page.click('dialog.dialog .btn.primary');
    return done;
  };
  await importText('g.ics', 'text/calendar', 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:x\r\nDTSTART;VALUE=DATE:20200314\r\nRRULE:FREQ=YEARLY\r\nSUMMARY:Dace Kalniņa\'s birthday\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
  await importText('p.csv', 'text/csv', 'vārds;uzvārds;dzimšanas diena\nPēteris;Ozols;29.06.1990.\n');
  const imported = (await people(page)).filter((p) => ['Dace', 'Pēteris'].includes(p.firstName));
  ok('imports from other apps', imported.length === 2, imported.map((p) => `${p.firstName} ${p.birth?.day}.${p.birth?.month}.`).join(', '));
  // A Petal calendar file (events only, no gift ideas) must never overwrite people who are already here
  const calendarFile = await page.evaluate(async () => {
    const { peopleToEvents, buildIcs } = await import('./src/core/ics.js');
    const { icsTexts } = await import('./src/texts.js');
    const { state } = await import('./src/store.js');
    return buildIcs({ events: peopleToEvents(state.people, icsTexts), calName: 'Petal' });
  });
  await importText('petal-calendar.ics', 'text/calendar', calendarFile);
  ok('calendar file import keeps gift ideas', (await people(page)).find((p) => p.firstName === 'Anna').gifts.length === 2);

  // 8. Menu: default reminders editor; diagnostics; dark theme
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForSelector('.topbar .icon-btn');
  await page.click('.topbar .icon-btn');
  await page.waitForSelector('#sheet[open]');
  await sleep(300);
  await shot(page, '5-menu', false);
  const group = await page.evaluateHandle(() => [...document.querySelectorAll('#sheet .rem-group')].find((g) => g.textContent.includes('Birthdays')));
  await (await group.$('.chips > button.chip')).click();
  await (await group.$('.adder select')).select('custom');
  await (await group.$('.adder input[inputmode="numeric"]')).type('3');
  await (await group.$('.adder .btn.primary')).click();
  await sleep(300);
  ok('default reminders editable', (await page.evaluate(async () => (await import('./src/store.js')).state.settings.defaultReminders.birthday)).some((r) => r.days === 3));
  await page.keyboard.press('Escape');
  // Restoring a backup: "People only" keeps this device's settings, "Restore all" brings back the backup's.
  // The backup from step 6 predates the 3-day default reminder added just above.
  if (file) {
    const backupText = readFileSync(join(DL, file), 'utf8');
    const restore = async (choice) => {
      const done = page.evaluate((x) => import('./src/io.js').then((io) => io.importFile(new File([x], 'petal-backup.ics', { type: 'text/calendar' }))), backupText);
      done.catch(() => {}); // see importText
      await page.waitForSelector('dialog.dialog[open]');
      await page.click(`dialog.dialog .btn[data-choice="${choice}"]`);
      return done;
    };
    const hasThreeDays = () => page.evaluate(async () => (await import('./src/store.js')).state.settings.defaultReminders.birthday.some((r) => r.days === 3));
    await restore('people');
    ok('restore "People only" keeps this device\'s settings', await hasThreeDays());
    await restore('all');
    ok('restore "Restore all" brings back the backup\'s settings', !(await hasThreeDays()));
  }
  await page.evaluate(() => { location.hash = '#/debug'; });
  await page.waitForSelector('table.debug');
  ok('diagnostics screen', true);
  await page.evaluate(async () => { const s = await import('./src/store.js'); await s.updateSettings({ theme: 'dark' }); (await import('./src/ui/menu.js')).applyTheme(); location.hash = '#/'; });
  await page.waitForSelector('.card');
  await shot(page, '6-dark');
  await page.evaluate(async () => { const s = await import('./src/store.js'); await s.updateSettings({ theme: 'auto' }); (await import('./src/ui/menu.js')).applyTheme(); });

  // 8b. Language: Latviešu from the menu. The screen, <html lang> and the saved reminder texts follow; then back.
  const pickLanguage = async (id) => {
    await page.click('.topbar .icon-btn');
    await page.waitForSelector('#sheet[open]');
    await page.click(`#sheet button[lang="${id}"]`);
    await page.waitForFunction((l) => document.documentElement.lang === l && document.querySelector(`#sheet button[lang="${l}"].on`), {}, id);
  };
  await pickLanguage('lv');
  await sleep(300);
  await shot(page, '8-latvian-menu', false);
  await page.keyboard.press('Escape');
  const lv = await page.evaluate(async () => ({
    chips: document.querySelector('.controls .chips')?.textContent ?? '',
    reminders: (await globalThis.PetalKV.get('schedule')).map((e) => e.tpl.future).join(' '),
  }));
  ok('language: Latvian everywhere', lv.chips.includes('Visi') && lv.reminders.includes('svin'), lv.chips);
  await shot(page, '8-latvian');
  await pickLanguage('en');
  await page.keyboard.press('Escape');
  ok('language: back to English', (await page.$eval('.controls .chips', (c) => c.textContent)).includes('All'));

  // 9. Offline
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.card', { timeout: 5000 });
  ok('works offline', true);
  await page.setOfflineMode(false);

  // 10. iPhone: install card + calendar reminders card (fresh profile via incognito context)
  const ctx = await browser.createBrowserContext();
  const ios = await ctx.newPage();
  await ios.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: IPHONE });
  await ios.goto(`${ORIGIN}/petal/`, { waitUntil: 'networkidle0' });
  await ios.evaluate(async () => {
    const store = await import('./src/store.js');
    const { newPersonDraft } = await import('./src/core/person.js');
    const p = newPersonDraft(store.state.settings);
    Object.assign(p, { firstName: 'Ieva', birth: { day: 24, month: 12, year: 2000 } });
    await store.savePerson(p);
  });
  await ios.reload({ waitUntil: 'networkidle0' });
  await ios.waitForSelector('.card');
  const cards = await ios.$$eval('.install strong', (els) => els.map((e) => e.textContent));
  ok('iPhone: install + calendar cards', cards.some((c) => c.includes('Home Screen')) && cards.some((c) => c.includes('Get reminders')), cards.join(' | '));
  await shot(ios, '7-iphone', false);
  await ctx.close();
} catch (e) {
  results.push('CRASH ' + (e.stack || e.message));
} finally {
  await browser.close();
  server.kill();
}
console.log(results.join('\n'));
console.log(problems.length ? 'PROBLEMS:\n' + [...new Set(problems)].join('\n') : 'no console errors');
console.log(`screenshots: ${OUT}`);
process.exit(results.some((r) => !r.startsWith('PASS')) || problems.length ? 1 : 0);
