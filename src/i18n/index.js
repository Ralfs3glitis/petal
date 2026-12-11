// UI languages. Each language is one dictionary file in this folder; en.js is the reference.
// To add a language:
//   1. Copy en.js to <id>.js (for example de.js) and translate every text. Keep the keys. Functions get
//      the same arguments and return the whole phrase, so each language can order and inflect words its own way.
//   2. Add it to LANGUAGES below: id, its name in its own language, the locale for dates, the dictionary.
//   3. Add './src/i18n/<id>.js' to ASSETS in sw.js.
//   4. npm test (fails if a text is missing) and npm run check.
// The language buttons in the menu are built from LANGUAGES, so nothing else needs to change.
import en from './en.js';
import lv from './lv.js';

export const LANGUAGES = [
  { id: 'en', name: 'English', locale: 'en-GB', dict: en },
  { id: 'lv', name: 'Latviešu', locale: 'lv-LV', dict: lv },
];

const base = (tag) => String(tag ?? '').toLowerCase().split('-')[0];
const known = (id) => LANGUAGES.some((l) => l.id === id);

// A saved choice ('en', 'lv', …) wins. 'auto', or a language this version doesn't have (say, from a newer
// backup), means: the first of the device's languages that Petal speaks, else English.
export function resolveLanguage(setting, preferred = []) {
  if (known(setting)) return setting;
  for (const tag of preferred) if (known(base(tag))) return base(tag);
  return LANGUAGES[0].id;
}

// Dates keep the device's regional format when it speaks that language (en-US in the US, en-GB in the UK);
// otherwise the language's own default.
export function localeFor(id, preferred = []) {
  return preferred.find((tag) => base(tag) === id) ?? (LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0]).locale;
}

// The texts for `id`. English fills any gap, so a half-translated language still works.
export function dictionary(id) {
  const lang = LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0];
  return lang.dict === en ? en : merge(en, lang.dict);
}

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function merge(fallback, texts) {
  const out = { ...fallback };
  for (const [key, value] of Object.entries(texts)) out[key] = isPlain(value) && isPlain(fallback[key]) ? merge(fallback[key], value) : value;
  return out;
}
