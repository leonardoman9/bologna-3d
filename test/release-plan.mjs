// Test del piano release (tools/release-plan.mjs): comandi, render, controllo git e prepare.
// node test/release-plan.mjs — nessun browser, nessun file del repo modificato (usa una cartella temporanea).
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';

const tool = fileURLToPath(new URL('../tools/release-plan.mjs', import.meta.url));
const changelogTool = fileURLToPath(new URL('../tools/changelog.mjs', import.meta.url));
let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };

function plan(version, title, items = [], extra = {}) {
  return {
    schema: 1, version, title, status: 'planned', releasedAt: null, items, ...extra,
  };
}
function item(id, over = {}) {
  return {
    id, title: `Voce ${id}`, area: 'grafica', kind: 'feature', blocking: true,
    status: 'todo', todo: `TODO ${id}`, changelog: '', movedFrom: null, ...over,
  };
}
function writePlan(root, p) {
  mkdirSync(path.join(root, 'piani/release'), { recursive: true });
  writeFileSync(path.join(root, 'piani/release', `${p.version}.json`), JSON.stringify(p, null, 2) + '\n');
}
function readPlan(root, version) {
  return JSON.parse(readFileSync(path.join(root, 'piani/release', `${version}.json`), 'utf8'));
}
function makeRoot() {
  const root = mkdtempSync(path.join(tmpdir(), 'bologna-release-plan-'));
  mkdirSync(path.join(root, 'piani/release'), { recursive: true });
  mkdirSync(path.join(root, 'tools'), { recursive: true });
  copyFileSync(changelogTool, path.join(root, 'tools/changelog.mjs'));
  writeFileSync(path.join(root, 'CHANGELOG.json'), JSON.stringify([{ version: '0.4.2', date: '2026-12-28', features: ['x'], fixes: ['y'] }], null, 2) + '\n');
  writeFileSync(path.join(root, 'CHANGELOG-next.json'), JSON.stringify({ features: [], fixes: [] }, null, 2) + '\n');
  writeFileSync(path.join(root, 'index.html'), '<meta property="og:description" content="Versione 0.4.2">\n<meta name="twitter:description" content="Versione 0.4.2">\n');
  return root;
}
function run(root, args) {
  return spawnSync(process.execPath, [tool, ...args], { cwd: root, env: { ...process.env, BOLOGNA_ROOT: root }, encoding: 'utf8' });
}
function ok(root, args, name, note = '') {
  const r = run(root, args);
  check(name, r.status === 0, r.status === 0 ? note : (r.stderr || r.stdout).trim().split('\n')[0]);
  return r;
}
function bad(root, args, name, expected) {
  const r = run(root, args);
  check(name, r.status !== 0 && (!expected || (r.stderr + r.stdout).includes(expected)), r.status === 0 ? 'doveva fallire' : (r.stderr + r.stdout).trim().split('\n')[0]);
}
function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
function gitInit(root) {
  git(root, 'init', '-q');
  git(root, 'config', 'user.name', 'Test');
  git(root, 'config', 'user.email', 'test@example.com');
  git(root, 'config', 'commit.gpgsign', 'false');
}
function commit(root, msg) {
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', msg);
  return git(root, 'rev-parse', 'HEAD').trim();
}

// 1. render, add, done, move, check
{
  const root = makeRoot();
  try {
    writePlan(root, plan('0.5.0', 'Fondamenta', [item('a')]));
    writePlan(root, plan('0.6.0', 'Città', []));
    ok(root, ['render'], 'render crea ROADMAP.md');
    check('ROADMAP.md esiste', existsSync(path.join(root, 'ROADMAP.md')));
    ok(root, ['check'], 'check pulito');
    ok(root, ['add', '0.5.0', 'Seconda voce'], 'add aggiunge una voce');
    const p = readPlan(root, '0.5.0');
    check('add: id generato e changelog vuoto', p.items.some(i => i.id === 'seconda-voce' && i.changelog === ''));
    bad(root, ['done', 'seconda-voce'], 'done senza changelog rifiutato', 'serve --changelog');
    ok(root, ['move', 'seconda-voce', '0.6.0', '--reason', 'serve tempo'], 'move sposta una voce');
    const src = readPlan(root, '0.5.0'), dst = readPlan(root, '0.6.0');
    check('move: voce nella destinazione con movedFrom/note', !src.items.some(i => i.id === 'seconda-voce') && dst.items.some(i => i.id === 'seconda-voce' && i.movedFrom === '0.5.0' && i.note === 'serve tempo'));
    ok(root, ['done', 'a', '--changelog', 'Riga A'], 'done segna la voce');
    check('done: stato e changelog', readPlan(root, '0.5.0').items[0].status === 'done' && readPlan(root, '0.5.0').items[0].changelog === 'Riga A');
    check('ROADMAP mostra lo spostamento', readFileSync(path.join(root, 'ROADMAP.md'), 'utf8').includes('spostata da 0.5.0'));
    writeFileSync(path.join(root, 'ROADMAP.md'), 'a mano\n');
    bad(root, ['check'], 'check rifiuta ROADMAP non aggiornato', 'non è aggiornato');
    ok(root, ['render'], 'render ripristina ROADMAP');
    const broken = readPlan(root, '0.5.0'); broken.items[0].changelog = ''; writePlan(root, broken);
    bad(root, ['check'], 'check rifiuta done senza changelog', 'deve avere la riga changelog');
  } finally { rmSync(root, { recursive: true, force: true }); }
}

// 2. controlli git su develop: niente cancellazioni silenziose, spostamenti ammessi
{
  const root = makeRoot();
  try {
    gitInit(root);
    writePlan(root, plan('0.5.0', 'Fondamenta', [item('a')]));
    writePlan(root, plan('0.6.0', 'Città', []));
    ok(root, ['render'], 'git: render iniziale');
    const base = commit(root, 'base');
    // spostamento esplicito: ammesso
    ok(root, ['move', 'a', '0.6.0'], 'git: move verso 0.6.0');
    const moved = commit(root, 'sposta a in 0.6.0');
    ok(root, ['--check', base, moved, 'develop'], 'git develop: spostamento ammesso');
    // cancellazione silenziosa: rifiutata
    const p = readPlan(root, '0.6.0'); p.items = []; writePlan(root, p);
    ok(root, ['render'], 'git: render dopo rimozione');
    const gone = commit(root, 'rimuove a');
    bad(root, ['--check', moved, gone, 'develop'], 'git develop: voce rimossa rifiutata', 'senza spostarla');
    // piano rilasciato modificato: rifiutato
    const released = readPlan(root, '0.6.0');
    released.status = 'released'; released.releasedAt = '2026-12-29'; released.items = [item('a', { status: 'done', changelog: 'Riga A' })]; writePlan(root, released);
    ok(root, ['render'], 'git: render piano rilasciato');
    const rel = commit(root, 'rilascia 0.6.0');
    released.items[0].title = 'Titolo cambiato dopo il rilascio'; writePlan(root, released);
    ok(root, ['render'], 'git: render modifica piano rilasciato');
    const touched = commit(root, 'tocca piano rilasciato');
    bad(root, ['--check', rel, touched, 'develop'], 'git develop: piano rilasciato non si modifica', 'non si modifica');
  } finally { rmSync(root, { recursive: true, force: true }); }
}

// 3. prepare + controllo release su main
{
  const root = makeRoot();
  try {
    gitInit(root);
    writePlan(root, plan('0.5.0', 'Fondamenta', [item('a', { status: 'done', changelog: 'Riga A' })]));
    ok(root, ['render'], 'main: render iniziale');
    const base = commit(root, 'base');
    ok(root, ['prepare', '0.5.0'], 'prepare 0.5.0');
    const cl = JSON.parse(readFileSync(path.join(root, 'CHANGELOG.json'), 'utf8'));
    const nx = JSON.parse(readFileSync(path.join(root, 'CHANGELOG-next.json'), 'utf8'));
    check('prepare: versione e changelog', cl[0].version === '0.5.0' && cl[0].features.includes('Riga A') && cl[0].fixes.length === 0);
    check('prepare: CHANGELOG-next vuoto e piano released', nx.features.length === 0 && nx.fixes.length === 0 && readPlan(root, '0.5.0').status === 'released' && readPlan(root, '0.5.0').releasedAt);
    const rel = commit(root, 'rilascia 0.5.0');
    ok(root, ['--check', base, rel, 'main'], 'git main: release con piano released passa');
    // una release con voce bloccante aperta non passa
    const root2 = makeRoot();
    try {
      gitInit(root2);
      writePlan(root2, plan('0.5.0', 'Fondamenta', [item('a')]));
      ok(root2, ['render'], 'main negativo: render');
      const b2 = commit(root2, 'base');
      const cl2 = JSON.parse(readFileSync(path.join(root2, 'CHANGELOG.json'), 'utf8'));
      cl2.unshift({ version: '0.5.0', date: '2026-12-29', features: ['x'], fixes: [] });
      writeFileSync(path.join(root2, 'CHANGELOG.json'), JSON.stringify(cl2, null, 2) + '\n');
      const h2 = commit(root2, 'release senza piano');
      bad(root2, ['--check', b2, h2, 'main'], 'git main: release con piano non prepared rifiutata', 'released');
    } finally { rmSync(root2, { recursive: true, force: true }); }
  } finally { rmSync(root, { recursive: true, force: true }); }
}

// 4. prepare unisce le righe già presenti in CHANGELOG-next.json (release in corso)
{
  const root = makeRoot();
  try {
    writeFileSync(path.join(root, 'CHANGELOG-next.json'), JSON.stringify({ features: ['Riga già in next'], fixes: ['Fix già in next'] }, null, 2) + '\n');
    writePlan(root, plan('0.5.0', 'Fondamenta', [item('a', { status: 'done', changelog: 'Riga A' }), item('b', { kind: 'fix', status: 'done', changelog: 'Fix B' })]));
    ok(root, ['render'], 'merge: render');
    ok(root, ['prepare', '0.5.0'], 'prepare unisce CHANGELOG-next');
    const cl = JSON.parse(readFileSync(path.join(root, 'CHANGELOG.json'), 'utf8'))[0];
    check('prepare: righe esistenti + righe del piano', cl.features.includes('Riga già in next') && cl.features.includes('Riga A') && cl.fixes.includes('Fix già in next') && cl.fixes.includes('Fix B'));
  } finally { rmSync(root, { recursive: true, force: true }); }
}

console.log(failed ? `FALLITI: ${failed}` : 'tutti verdi');
process.exit(failed ? 1 : 0);
