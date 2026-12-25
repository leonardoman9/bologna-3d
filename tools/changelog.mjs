// The game's changelog (CHANGELOG.json, newest first; shown in the menu). Every push or pull request to main adds a version.
//   node tools/changelog.mjs "what changed" ["another thing"]     new patch version (--minor or --major for the others)
//   node tools/changelog.mjs --check <base> [<head>]              fails if head changes files without a newer version
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';

const FILE = new URL('../CHANGELOG.json', import.meta.url);
const parts = v => { const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v); if (!m) throw new Error(`versione non valida: ${v}`); return m.slice(1).map(Number); };
const newer = (a, b) => { const x = parts(a), y = parts(b), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
function valid(list) {
  if (!Array.isArray(list) || !list.length) throw new Error('CHANGELOG.json: nessuna versione');
  list.forEach((e, i) => {
    parts(e.version); if (!/^\d{4}-\d\d-\d\d$/.test(e.date)) throw new Error(`${e.version}: data mancante`);
    if (!e.changes?.length || e.changes.some(c => typeof c !== 'string' || !c.trim())) throw new Error(`${e.version}: nessun cambiamento scritto`);
    if (i && !newer(list[i - 1].version, e.version)) throw new Error(`${e.version}: le versioni vanno dalla più nuova alla più vecchia`);
  });
  return list;
}

const args = process.argv.slice(2);
try {
  if (args[0] === '--check') {
    const [, base, head = 'HEAD'] = args;
    const read = ref => { try { return JSON.parse(git('show', `${ref}:CHANGELOG.json`)); } catch { return null; } };
    if (!git('diff', '--name-only', base, head).trim()) process.exit(0);
    const now = valid(read(head) || []), before = read(base);
    if (before && !newer(now[0].version, before[0].version)) throw new Error(`manca la voce di changelog: la versione è ancora ${now[0].version}.\nAggiungila con: node tools/changelog.mjs "cosa è cambiato"  (poi git add CHANGELOG.json e commit)`);
  } else {
    const level = args.includes('--major') ? 0 : args.includes('--minor') ? 1 : 2, changes = args.filter(a => !a.startsWith('--'));
    if (!changes.length) throw new Error('uso: node tools/changelog.mjs [--minor|--major] "cosa è cambiato" …');
    const list = valid(JSON.parse(readFileSync(FILE, 'utf8'))), v = parts(list[0].version); v[level]++; v.fill(0, level + 1);
    const d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    list.unshift({ version: v.join('.'), date, changes });
    writeFileSync(FILE, JSON.stringify(list, null, 2) + '\n'); console.log(`CHANGELOG.json: ${v.join('.')}`);
  }
} catch (e) { console.error(e.message); process.exit(1); }
