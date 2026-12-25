// The game's changelog (CHANGELOG.json, newest first; shown in the menu). Every push or pull request to main adds a version.
// Work goes to develop by pull request, adding lines to CHANGELOG-next.json; going from develop to main they become a version.
//   node tools/changelog.mjs --next "what changed" …      lines for the next version
//   node tools/changelog.mjs --release ["summary" …]      a new patch version from those lines, or from the ones given (--minor, --major)
//   node tools/changelog.mjs --check <base> <head> main|develop
import { readFileSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';

const FILE = new URL('../CHANGELOG.json', import.meta.url), NEXT = new URL('../CHANGELOG-next.json', import.meta.url);
const save = (url, data) => writeFileSync(url, JSON.stringify(data, null, 2) + '\n');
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
    const [, base, head = 'HEAD', target = 'main'] = args;
    if (/^0+$/.test(base)) process.exit(0);      // a branch that is just being created
    const read = (ref, f) => { try { return JSON.parse(git('show', `${ref}:${f}`)); } catch { return null; } };
    if (!git('diff', '--name-only', base, head).trim()) process.exit(0);
    const now = valid(read(head, 'CHANGELOG.json') || []), before = read(base, 'CHANGELOG.json'), next = read(head, 'CHANGELOG-next.json') || [], had = read(base, 'CHANGELOG-next.json') || [];
    const released = !before || newer(now[0].version, before[0].version);
    if (target === 'main') {
      if (!released) throw new Error(`verso main serve la versione nuova con il changelog complessivo (ora è ${now[0].version}):\n  node tools/changelog.mjs --release`);
      if (next.length) throw new Error(`CHANGELOG-next.json ha ancora ${next.length} righe fuori dalla versione: node tools/changelog.mjs --release`);
    } else if (!released && !next.some(l => !had.includes(l))) throw new Error('verso develop servono le righe del changelog:\n  node tools/changelog.mjs --next "cosa è cambiato"');
  } else {
    const lines = args.filter(a => !a.startsWith('--')), next = JSON.parse(readFileSync(NEXT, 'utf8'));
    if (args.includes('--next')) {
      if (!lines.length) throw new Error('uso: node tools/changelog.mjs --next "cosa è cambiato" …');
      save(NEXT, [...next, ...lines]); console.log(`CHANGELOG-next.json: ${next.length + lines.length} righe`);
    } else if (args.includes('--release')) {
      const changes = lines.length ? lines : next; if (!changes.length) throw new Error('niente da pubblicare: CHANGELOG-next.json è vuoto');
      const level = args.includes('--major') ? 0 : args.includes('--minor') ? 1 : 2, list = valid(JSON.parse(readFileSync(FILE, 'utf8'))), v = parts(list[0].version); v[level]++; v.fill(0, level + 1);
      const d = new Date(), date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
      const version = v.join('.'), index = new URL('../index.html', import.meta.url), html = readFileSync(index, 'utf8');
      const updated = html.replace(/(<meta (?:property="og:description"|name="twitter:description") content=")Versione [^"]+("\s*\/?>)/g, `$1Versione ${version}$2`);
      if ((updated.match(new RegExp(`Versione ${version.replaceAll('.', '\\.')}`, 'g')) || []).length < 2) throw new Error('metadati della versione per l’anteprima mancanti in index.html');
      list.unshift({ version, date, changes }); save(FILE, list); save(NEXT, []); writeFileSync(index, updated); console.log(`CHANGELOG.json: ${version}`);
    } else throw new Error('uso: node tools/changelog.mjs --next "…" | --release ["…"] | --check <base> <head> main|develop');
  }
} catch (e) { console.error(e.message); process.exit(1); }
