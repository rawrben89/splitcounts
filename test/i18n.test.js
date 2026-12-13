'use strict';
// Every phrase the app shows has a French translation: tr()/th()/trn()/thn() calls in the browser code
// are checked against public/js/fr.js, and server messages and activity templates against lib/i18n.js.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// String literals passed to tr/th/trn/thn, outside any {vars} object; template literals are skipped.
function phrasesIn(src) {
  const out = [];
  const re = /(?<![\w$.])(?:tr|th|trn|thn)\(/g;
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length; let depth = 1; let brace = 0;
    while (i < src.length && depth > 0) {
      const c = src[i];
      if (c === "'" || c === '"' || c === '`') {
        let j = i + 1; let buf = '';
        while (src[j] !== c) { if (src[j] === '\\') { buf += src[j + 1]; j += 2; continue; } buf += src[j]; j++; }
        if (c !== '`' && brace === 0 && depth === 1 && buf) out.push(buf);
        i = j + 1; continue;
      }
      if (c === '(') depth++; else if (c === ')') depth--;
      else if (c === '{') brace++; else if (c === '}') brace--;
      i++;
    }
  }
  return out;
}

async function loadFr() {
  const mod = await import(path.join(ROOT, 'public/js/fr.js'));
  return mod.FR;
}

test('every browser phrase has a French translation', async () => {
  const FR = await loadFr();
  const files = fs.readdirSync(path.join(ROOT, 'public/js')).filter((f) => f.endsWith('.js') && f !== 'fr.js').map((f) => `public/js/${f}`);
  files.push('public/app.js');
  const missing = new Set();
  let count = 0;
  for (const f of files) for (const p of phrasesIn(read(f))) { count++; if (!(p in FR)) missing.add(`${f}: ${p}`); }
  assert.ok(count > 500, `expected many phrases, found ${count}`);
  assert.deepStrictEqual([...missing], []);
});

test('French phrases keep their {placeholders}', async () => {
  const FR = await loadFr();
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
  const bad = Object.entries(FR).filter(([en, fr]) => ph(en) !== ph(fr) && !/^This permanently deletes the group and its \{n\}/.test(en));
  assert.deepStrictEqual(bad, []);
});

test('every server message and activity template has a French translation', () => {
  const { FR } = require('../lib/i18n');
  const files = [...fs.readdirSync(path.join(ROOT, 'lib')).map((f) => `lib/${f}`), ...fs.readdirSync(path.join(ROOT, 'routes')).map((f) => `routes/${f}`), 'server.js'];
  const patterns = [
    /\bbad\('((?:[^'\\]|\\.)+)'/g,
    /HttpError\(\d+, '((?:[^'\\]|\\.)+)'/g,
    /\btpl: '((?:[^'\\]|\\.)+)'/g,
    /\bfield: '((?:[^'\\]|\\.)+)'/g,
    /'[a-z]+', '((?:[^'\\]|\\.)*\{?[^']* [^']*)'(?=, \{|\)|, t\b)/g,
    /(?:add|edit|delete): '((?:[^'\\]|\\.)+)'/g,
  ];
  const missing = new Set();
  let count = 0;
  for (const f of files) {
    if (f === 'lib/i18n.js' || f === 'lib/db.js') continue;
    const src = read(f);
    for (const re of patterns) for (const m of src.matchAll(re)) {
      const s = m[1].replace(/\\'/g, "'");
      count++;
      if (!(s in FR)) missing.add(`${f}: ${s}`);
    }
  }
  assert.ok(count > 80, `expected many server messages, found ${count}`);
  assert.deepStrictEqual([...missing], []);
});
