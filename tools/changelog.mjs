// The game's changelog (CHANGELOG.json, newest first; shown in the menu). Every push or pull request to main adds a version.
// Work goes to develop by pull request, adding lines to CHANGELOG-next.json; going from develop to main they become a version.
// New things and fixes are always kept apart: { features: [...], fixes: [...] }. Versions before 0.1.0 have a single `changes`.
//   node tools/changelog.mjs --next --feature "something new" … --fix "something fixed" …      lines for the next version
//   node tools/changelog.mjs --release                    a new patch version from those lines (--minor, --major)
//   node tools/changelog.mjs --release --version 0.4.0.1  a release with an extra fourth number, when asked for
//   node tools/changelog.mjs --release --feature "…" --fix "…"      … or from the ones given instead
//   node tools/changelog.mjs --check <base> <head> main|develop
// Every release from 0.4.3 has a title saying what it is for: that of its plan (piani/release/<version>.json), or
//   node tools/changelog.mjs --release --title "Fondamenta visive"
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';

const FILE = new URL('../CHANGELOG.json', import.meta.url), NEXT = new URL('../CHANGELOG-next.json', import.meta.url);
const save = (url, data) => writeFileSync(url, JSON.stringify(data, null, 2) + '\n');
const parts = v => { const m = /^(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/.exec(v); if (!m) throw new Error(`versione non valida: ${v}`); return [m[1], m[2], m[3], m[4]].map(n => +(n || 0)); };
const newer = (a, b) => { const x = parts(a), y = parts(b), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const KINDS = ['features', 'fixes'], SPLIT = '0.1.0', TITLED = '0.4.3';
// a title says what the release is for: «Versione 0.5.0» or a bare number says nothing
const titled = t => typeof t === 'string' && !!t.trim() && !/^\s*(versione|release|v)?\s*[\d.]+\s*$/i.test(t);
const planTitle = v => { try { return JSON.parse(readFileSync(new URL(`../piani/release/${v}.json`, import.meta.url), 'utf8')).title; } catch { return undefined; } };
const HOW = 'node tools/changelog.mjs --next --feature "cosa c’è di nuovo" --fix "cosa è stato corretto"';
const empty = () => ({ features: [], fixes: [] });
const lines = v => Array.isArray(v) ? v : v?.changes || KINDS.flatMap(k => v?.[k] || []);      // (an old list or entry, or the two lists)
const text = l => Array.isArray(l) && l.every(c => typeof c === 'string' && c.trim());
function split(next) {      // CHANGELOG-next.json as it must be
  if (Array.isArray(next) || !next || Object.keys(next).some(k => !KINDS.includes(k)) || !KINDS.every(k => text(next[k])))
    throw new Error(`CHANGELOG-next.json deve tenere separate novità e correzioni: {"features": [...], "fixes": [...]}\n  ${HOW}`);
  return next;
}
// `--feature a b --fix c` -> the two lists; a line that says neither is refused
function given(args) {
  const out = empty(); let kind = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--version' || a === '--title') { i++; continue; }
    if (a === '--feature' || a === '--fix') kind = a === '--fix' ? 'fixes' : 'features';
    else if (!a.startsWith('--')) { if (!kind) throw new Error(`ogni riga va sotto --feature o --fix: «${a}»\n  ${HOW}`); out[kind].push(a); }
  }
  return out;
}
function valid(list) {
  if (!Array.isArray(list) || !list.length) throw new Error('CHANGELOG.json: nessuna versione');
  list.forEach((e, i) => {
    parts(e.version); if (!/^\d{4}-\d\d-\d\d$/.test(e.date)) throw new Error(`${e.version}: data mancante`);
    if (!newer(TITLED, e.version) && !titled(e.title)) throw new Error(`${e.version}: manca il titolo della release`);
    if (newer(SPLIT, e.version)) { if (!e.changes?.length || !text(e.changes)) throw new Error(`${e.version}: nessun cambiamento scritto`); }
    else if (e.changes || !KINDS.every(k => text(e[k])) || !lines(e).length) throw new Error(`${e.version}: servono "features" e "fixes" separati, e almeno una riga`);
    if (i && !newer(list[i - 1].version, e.version)) throw new Error(`${e.version}: le versioni vanno dalla più nuova alla più vecchia`);
  });
  return list;
}

const args = process.argv.slice(2);
try {
  if (args[0] === '--check') {
    const [, base, head = 'HEAD', target = 'main'] = args;
    if (/^0+$/.test(base)) process.exit(0);      // a branch that is just being created
    const read = (ref, f) => { try { return JSON.parse(git('show', `${ref}:${f}`)); } catch { return null; } };
    if (!git('diff', '--name-only', base, head).trim()) process.exit(0);
    const now = valid(read(head, 'CHANGELOG.json') || []), before = read(base, 'CHANGELOG.json'), next = split(read(head, 'CHANGELOG-next.json') || empty()), had = lines(read(base, 'CHANGELOG-next.json'));
    const released = !before || newer(now[0].version, before[0].version);
    if (target === 'main') {
      if (!released) throw new Error(`verso main serve la versione nuova con il changelog complessivo (ora è ${now[0].version}):\n  node tools/changelog.mjs --release`);
      if (lines(next).length) throw new Error(`CHANGELOG-next.json ha ancora ${lines(next).length} righe fuori dalla versione: node tools/changelog.mjs --release`);
    // (a version prepared and not yet on main may still take the line of a last fix)
    } else if (!released && !lines(next).some(l => !had.includes(l)) && !lines(now[0]).some(l => !lines(before[0]).includes(l) && !had.includes(l))) throw new Error(`verso develop servono le righe del changelog:\n  ${HOW}`);
  } else {
    const added = given(args), next = split(JSON.parse(readFileSync(NEXT, 'utf8')));
    if (args.includes('--next')) {
      if (!lines(added).length) throw new Error(`uso: ${HOW}`);
      for (const k of KINDS) next[k].push(...added[k]);
      save(NEXT, next); console.log(`CHANGELOG-next.json: ${next.features.length} novità, ${next.fixes.length} correzioni`);
    } else if (args.includes('--release')) {
      const changes = lines(added).length ? added : next; if (!lines(changes).length) throw new Error('niente da pubblicare: CHANGELOG-next.json è vuoto');
      const vi = args.indexOf('--version'), own = vi >= 0 ? args[vi + 1] : null;
      if (vi >= 0 && (!own || own.startsWith('--'))) throw new Error('--version vuole una versione, per esempio 0.4.0.1');
      if (own) parts(own);
      const level = args.includes('--major') ? 0 : args.includes('--minor') ? 1 : 2, list = valid(JSON.parse(readFileSync(FILE, 'utf8')));
      const [a, b, c] = parts(list[0].version), v = level === 0 ? [a + 1, 0, 0] : level === 1 ? [a, b + 1, 0] : [a, b, c + 1];      // (an extra fourth number is left behind)
      const d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
      const version = own || v.join('.'), index = new URL('../index.html', import.meta.url), html = readFileSync(index, 'utf8');
      const updated = html.replace(/(<meta (?:property="og:description"|name="twitter:description") content=")Versione [^"]+("\s*\/?>)/g, `$1Versione ${version}$2`);
      if ((updated.match(new RegExp(`Versione ${version.replaceAll('.', '\\.')}`, 'g')) || []).length < 2) throw new Error('metadati della versione per l’anteprima mancanti in index.html');
      const ti = args.indexOf('--title'), title = (ti >= 0 ? args[ti + 1] : planTitle(version))?.trim();
      if (!titled(title)) throw new Error(`release ${version}: serve un titolo che dica a cosa serve: --title "…" oppure "title" in piani/release/${version}.json`);
      list.unshift({ version, title, date, ...changes }); valid(list); save(FILE, list); save(NEXT, empty()); writeFileSync(index, updated); console.log(`CHANGELOG.json: ${version}`);
    } else throw new Error('uso: node tools/changelog.mjs --next --feature "…" --fix "…" | --release | --check <base> <head> main|develop');
  }
} catch (e) { console.error(e.message); process.exit(1); }
