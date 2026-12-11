// Build guard, run locally and in CI:  node scripts/check-site.mjs
// Fails when: a site file is missing from sw.js ASSETS (it would break offline), ASSETS lists a file
// that does not exist, code uses an absolute path (breaks on github.io/<repo>/), or the app gets too big.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SITE = ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js', 'src', 'data', 'icons'];
const BUDGET_CODE_GZ = 60 * 1024; // html + css + js, gzipped per file (prototype: ~45 KB)
const BUDGET_DATA_GZ = 30 * 1024; // name-day calendars, gzipped
const BUDGET_LANG_GZ = 6 * 1024; // EACH UI language dictionary (src/i18n/<id>.js), gzipped; not part of "code"

const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : [p]);
const files = SITE.flatMap((p) => walk(join(ROOT, p))).map((f) => relative(ROOT, f).split(sep).join('/'));
const errors = [];

const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const assets = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const listed = new Set(assets.filter((a) => a !== './').map((a) => a.replace(/^\.\//, '')));
for (const f of files) if (f !== 'sw.js' && !listed.has(f)) errors.push(`sw.js ASSETS is missing '${'./' + f}'`);
for (const a of listed) if (!existsSync(join(ROOT, a))) errors.push(`sw.js ASSETS lists '${a}' but the file does not exist`);

for (const f of files.filter((x) => /\.(html|js|css|webmanifest)$/.test(x))) {
  const text = readFileSync(join(ROOT, f), 'utf8');
  for (const m of text.matchAll(/(?:href|src|url)\s*[=(:]\s*["'`]?\/(?!\/)[\w.-]+/g)) errors.push(`${f}: absolute path ${m[0]} (use ./ relative paths)`);
  for (const m of text.matchAll(/(?:fetch|register|importScripts|import)\(\s*["'`]\/(?!\/)/g)) errors.push(`${f}: absolute path in ${m[0]}`);
  if (f.endsWith(".js") && /\.(innerHTML|outerHTML)\s*=|\.insertAdjacentHTML\(/.test(text)) errors.push(`${f}: innerHTML/insertAdjacentHTML is not allowed (use h())`);
}

const gz = (list) => list.reduce((n, f) => n + gzipSync(readFileSync(join(ROOT, f))).length, 0);
const langs = files.filter((f) => /^src\/i18n\/(?!index\.js$)[^/]+\.js$/.test(f)); // one per language
const code = files.filter((f) => /\.(html|css|js|webmanifest)$/.test(f) && !langs.includes(f));
const data = files.filter((f) => f.startsWith('data/'));
const codeGz = gz(code);
const dataGz = gz(data);
if (codeGz > BUDGET_CODE_GZ) errors.push(`code is ${codeGz} B gzipped, budget ${BUDGET_CODE_GZ} B`);
if (dataGz > BUDGET_DATA_GZ) errors.push(`data is ${dataGz} B gzipped, budget ${BUDGET_DATA_GZ} B`);
for (const f of langs) if (gz([f]) > BUDGET_LANG_GZ) errors.push(`${f} is ${gz([f])} B gzipped, budget ${BUDGET_LANG_GZ} B per language`);

console.log(`${files.length} site files · code ${(codeGz / 1024).toFixed(1)} KB gz · ${langs.length} languages ${(gz(langs) / 1024).toFixed(1)} KB gz · data ${(dataGz / 1024).toFixed(1)} KB gz · icons ${(files.filter((f) => f.startsWith('icons/')).reduce((n, f) => n + statSync(join(ROOT, f)).size, 0) / 1024).toFixed(1)} KB`);
if (errors.length) {
  console.error('✖ ' + errors.join('\n✖ '));
  process.exit(1);
}
console.log('✔ site check passed');
