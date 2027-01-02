// node scripts/lang.mjs [--write]: every English text the app shows (t('...') and _t('...') in src, data-t in index.html)
// against each translation file in src/lang. Fails when a file is missing a text or has one the app no longer uses
// (its English changed, so the translation must be looked at again). --write (npm run lang) brings every file up to
// date: new texts are added with an empty translation (shown in English until filled in), unused ones are dropped.
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const unescape = (s) => s.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c));
const keys = new Map();   // text -> first place it's used, so the files read in the app's order
const add = (text, where) => { if (!keys.has(text)) keys.set(text, where); };
const bad = [];

// index.html: the text of elements marked data-t (when it has letters), and their title / aria-label / placeholder.
// Same rules as the browser side (src/i18n.js).
const html = read('index.html');
for (const m of html.matchAll(/<(\w+)([^>]*\sdata-t(?:\s[^>]*)?)>([^<]*)(<\/\1>)?/g)) {
  const [, , attrs, text, close] = m;
  if (close && /\p{L}/u.test(text)) add(text, 'index.html');
  for (const a of attrs.matchAll(/\s(title|aria-label|placeholder)="([^"]*)"/g)) add(a[2], 'index.html');
}

const files = fs.readdirSync(new URL('src/', root)).filter((f) => f.endsWith('.js')).sort();
for (const f of files) {
  // Comments mention t('...') too: blank them out (only whole-line ones, so a '//' inside a string is safe).
  const src = read(`src/${f}`).replace(/^\s*(\/\/|\/?\*).*$/gm, '');
  // t('...') / t("...") / t(`...`): the key is the plain string. A ${...} in it can't be a key.
  for (const m of src.matchAll(/(?<![\w$.])_?t\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    if (m[1] === '`' && m[2].includes('${')) bad.push(`src/${f}: t(\`${m[2]}\`) has \${...} in it: use {name} and pass { name }`);
    else add(unescape(m[2]), `src/${f}`);
  }
  // t(something else): fine for a variable holding marked text (t(p.label)), but a template or a + can't be found.
  for (const m of src.matchAll(/(?<![\w$.])_?t\(\s*([^'"`\s)][^,)]*?(?:\+|\$\{))/g)) bad.push(`src/${f}: t(${m[1]}...) builds its text: write it out whole`);
}

// Every language in the menu (src/i18n.js LANGS) has a file, and every file is in the menu.
const codes = [...read('src/i18n.js').match(/export const LANGS = \{([^}]*)\}/)[1].matchAll(/'?([\w-]+)'?:/g)].map((m) => m[1]).filter((c) => c !== 'en');
const langFiles = fs.readdirSync(new URL('src/lang/', root)).filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5));
for (const c of codes) if (!langFiles.includes(c)) bad.push(`src/i18n.js lists ${c} but src/lang/${c}.json is missing (create it with {} and run npm run lang)`);
for (const c of langFiles) if (!codes.includes(c)) bad.push(`src/lang/${c}.json is not in LANGS in src/i18n.js`);

const write = process.argv.includes('--write');
let failed = false;
const langDir = new URL('src/lang/', root);
for (const f of fs.readdirSync(langDir).filter((n) => n.endsWith('.json')).sort()) {
  const file = new URL(f, langDir);
  const table = JSON.parse(fs.readFileSync(file, 'utf8'));
  const missing = [...keys.keys()].filter((k) => !(k in table));
  const unused = Object.keys(table).filter((k) => !keys.has(k));
  const done = [...keys.keys()].filter((k) => table[k]).length;
  // A translation keeps the {names} the app fills in, and adds no HTML (some texts go into the page as HTML).
  const names = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const [k, v] of Object.entries(table)) {
    if (typeof v !== 'string') { bad.push(`${f}: "${k}" isn't text`); continue; }
    if (v && names(v) !== names(k)) bad.push(`${f}: "${k}" -> "${v}": keep {${names(k)}} as they are`);
    if (/[<>&]/.test(v) && !/[<>&]/.test(k)) bad.push(`${f}: "${k}" -> "${v}": no <, > or & in a translation`);
  }
  if (write) {
    fs.writeFileSync(file, `${JSON.stringify(Object.fromEntries([...keys.keys()].map((k) => [k, table[k] || ''])), null, 2)}\n`);
    console.log(`${f}: ${done} of ${keys.size} translated (${missing.length} added, ${unused.length} removed)`);
  } else {
    console.log(`${f}: ${done} of ${keys.size} translated`);
    if (missing.length || unused.length) {
      failed = true;
      for (const k of missing) console.error(`  ${f} is missing "${k}" (${keys.get(k)})`);
      for (const k of unused) console.error(`  ${f} has "${k}", which the app no longer uses${table[k] ? ' (its English changed? the translation needs looking at)' : ''}`);
      console.error(`  run: npm run lang`);
    }
  }
}
for (const b of bad) console.error(b);
if ((failed && !write) || bad.length) process.exit(1);
