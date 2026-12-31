// node test/veicoli-foto.mjs [--out folder] [--per 6] [names or a /regex/ ...] — pictures of the vehicles, for a person to look at: the same eleven of each
// (outside, open, broken, mended, driven, looking down, fast, thrown over, the light shape used from far away). One sheet
// every few vehicles, and what went wrong in notes.json. It judges nothing by itself but errors: the sheets must be looked at.
import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('..', import.meta.url)), args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args.splice(i, 2)[1]; };
const out = opt('--out', join(root, 'reports', 'veicoli')), per = +opt('--per', 6); mkdirSync(out, { recursive: true });
const all = [...readFileSync(join(root, 'lib/model-cars.js'), 'utf8').matchAll(/^  '([a-z0-9-]+)': (?:car|two)\(/gm)].map(m => m[1]);
const names = args.length ? all.filter(n => args.some(a => a.startsWith('/') ? new RegExp(a.slice(1, -1)).test(n) : a === n)) : all, page = readFileSync(join(root, 'test/veicoli-foto.js'), 'utf8'), notes = {}; let failed = 0;
for (let i = 0; i < names.length; i += per) {
  const some = names.slice(i, i + per), file = join(out, 'pagina.js'); writeFileSync(file, `const NAMES = ${JSON.stringify(some)};\n${page}`);
  const said = join(out, 'pagina.txt'), fd = openSync(said, 'w'), r = spawnSync('node', [join(root, 'tools/vivo.mjs'), file], { encoding: 'utf8', stdio: ['ignore', fd, 'pipe'] }); closeSync(fd); r.stdout = readFileSync(said, 'utf8'); const m = /\{"notes".*\}/.exec(r.stdout); if (!m) { console.log('NO  ', some.join(' '), r.stdout.slice(0, 400), r.stderr.slice(0, 300)); failed++; continue; }
  const d = JSON.parse(m[0]), n = String(i / per + 1).padStart(2, '0'); writeFileSync(join(out, `foglio-${n}.jpg`), Buffer.from(d.img.split(',')[1], 'base64')); Object.assign(notes, d.notes);
  for (const k in d.notes) { const bad = d.notes[k].errore || d.notes[k].console?.join(' | ') || d.notes[k].guida; if (bad) failed++; console.log(bad ? 'NO  ' : 'ok  ', k, `foglio ${n}`, bad || ''); }
}
writeFileSync(join(out, 'notes.json'), JSON.stringify(notes, null, 1)); spawnSync('node', [join(root, 'tools/vivo.mjs'), 'stop']);
console.log(`${names.length} mezzi, fogli in ${out}${failed ? `, ${failed} con errori` : ''}`); process.exit(failed ? 1 : 0);
