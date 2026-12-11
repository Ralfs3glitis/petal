// Builds data/calendars/lv.json and data/calendars/lv-extended.json from the pinned source.
// Run once (and again only when you deliberately update the pin):
//   node scripts/build-namedays.mjs
// Offline/testing: node scripts/build-namedays.mjs <official.json> <extended.json>
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMIT = '3b9cfefdf17ff0ebee61bac4f38ebb0383f5b993'; // CaptSolo/lv-namedays, 2026 lists
const BASE = `https://raw.githubusercontent.com/CaptSolo/lv-namedays/${COMMIT}/src/lv_namedays/data/`;
const SOURCES = {
  official: { file: 'tradic_vardadienu_saraksts.json', sha256: '7d4076946d7206c05591129561fd25ad3b61c1413194f36b33ba51c6e86460eb' },
  extended: { file: 'paplasinatais_saraksts.json', sha256: 'd2bfe9657e1cdf4001b7349ebc2b95ecbcc4ade89ab7c92db8a8cfa6ab06bf03' },
};
const UNLISTED_PHRASE = 'Visu neparasto un kalendāros neierakstīto vārdu diena';
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'calendars');

async function load(kind, localPath) {
  const buf = localPath ? readFileSync(localPath) : Buffer.from(await (await fetch(BASE + SOURCES[kind].file)).arrayBuffer());
  const hash = createHash('sha256').update(buf).digest('hex');
  if (hash !== SOURCES[kind].sha256) throw new Error(`${kind}: sha256 mismatch (${hash}). Source changed - review it, then update the pin.`);
  return JSON.parse(buf.toString('utf8'));
}

function allKeys() {
  const keys = [];
  for (let m = 1; m <= 12; m++) {
    const days = new Date(Date.UTC(2000, m, 0)).getUTCDate();
    for (let d = 1; d <= days; d++) keys.push(`${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return keys; // 366 keys incl. 02-29
}

function clean(raw, label) {
  const out = {};
  let unlisted = null;
  for (const key of allKeys()) {
    if (!Array.isArray(raw[key])) throw new Error(`${label}: missing day ${key}`);
    const names = [];
    for (const entry of raw[key]) {
      const s = String(entry).normalize('NFC').trim();
      if (s === '' || s === '-' || s === '–') continue;
      if (s === UNLISTED_PHRASE) { unlisted = key; continue; }
      if (!/^\p{L}[\p{L}'’-]*$/u.test(s)) throw new Error(`${label}: unexpected entry ${key} ${JSON.stringify(s)}`);
      names.push(s);
    }
    out[key] = names;
  }
  if (Object.keys(raw).length !== 366) throw new Error(`${label}: expected 366 days`);
  return { days: out, unlisted };
}

const [offPath, extPath] = process.argv.slice(2);
const official = clean(await load('official', offPath), 'official');
const extendedAll = clean(await load('extended', extPath), 'extended');
if (official.unlisted !== '05-22') throw new Error('unlisted-names day not found on 05-22');

// Extended file keeps only names that are NOT already in the official list.
const officialNames = new Set(Object.values(official.days).flat().map((n) => n.toLowerCase()));
const extendedOnly = {};
let extCount = 0;
for (const [key, names] of Object.entries(extendedAll.days)) {
  extendedOnly[key] = names.filter((n) => !officialNames.has(n.toLowerCase()));
  extCount += extendedOnly[key].length;
}
// A name must map to exactly one date inside each file.
for (const [label, days] of [['official', official.days], ['extended', extendedOnly]]) {
  const seen = new Map();
  for (const [key, names] of Object.entries(days)) for (const n of names) {
    const k = n.toLowerCase();
    if (seen.has(k) && seen.get(k) !== key) throw new Error(`${label}: ${n} on ${seen.get(k)} and ${key}`);
    seen.set(k, key);
  }
}

const meta = {
  source: `Valsts valodas centrs (Latvian State Language Centre) name day lists, via github.com/CaptSolo/lv-namedays @ ${COMMIT.slice(0, 7)}`,
  license: 'Source repository MIT License, Copyright (c) 2025 CaptSolo',
  updated: '2025-12-25',
};
const lv = {
  format: 1,
  id: 'lv',
  name: 'Latvia',
  nativeName: 'Latvija',
  flag: '🇱🇻',
  locale: 'lv',
  ...meta,
  unlistedDay: { date: '05-22', label: 'Day of all unusual and uncalendared names', nativeLabel: UNLISTED_PHRASE },
  extendedFile: 'lv-extended.json',
  days: official.days,
};
const lvExt = { format: 1, id: 'lv', tier: 'extended', ...meta, days: extendedOnly };
const index = { format: 1, calendars: [{ id: 'lv', name: 'Latvia', nativeName: 'Latvija', flag: '🇱🇻', file: 'lv.json' }] };

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, 'lv.json'), JSON.stringify(lv));
writeFileSync(join(OUT_DIR, 'lv-extended.json'), JSON.stringify(lvExt));
writeFileSync(join(OUT_DIR, 'index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`lv.json: ${Object.values(official.days).flat().length} names; lv-extended.json: ${extCount} extra names`);
