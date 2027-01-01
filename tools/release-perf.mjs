// The frame rate of every release, measured and written down. GitHub has no Mac GPU: the measure is taken on the
// author's Mac (about 13 minutes, the computer left alone) and GitHub only checks that it is there and of this code.
//   node tools/release-perf.mjs measure <version>     fixed scenes at 1080 rows, a warm-up and 3 rounds; writes piani/perf/release/
//   node tools/release-perf.mjs render              regenerates the report from saved measurements
//   node tools/release-perf.mjs check                 the version on top of CHANGELOG.json is measured, not much slower
//   node tools/release-perf.mjs accept <version> "why"   the author lets a slower release through, with the reason
import { execFileSync, spawnSync } from 'node:child_process';
import { FINGERPRINT_VERSION, fingerprint, legacyFingerprint, changedInputs } from './release-perf-fingerprint.mjs';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), dir = join(root, 'piani/perf/release'), FIRST = '0.4.4';
const LAST_LEGACY = '0.4.6';
const SCENES = { indipendenza: 'Indipendenza, fermo', indiguida: 'Indipendenza, in guida', guidasparo: 'Guida con scoppi', razzi: 'Piazza Maggiore, razzi', maggiore: 'Piazza Maggiore' };
const ROUNDS = 3, DROP = .10, PAUSE = 30;
const read = f => JSON.parse(readFileSync(f, 'utf8'));
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });

const median = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const order = v => v.split('.').map(n => n.padStart(4, '0')).join('.');
const measured = () => existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.json')).map(f => read(join(dir, f))).sort((a, b) => order(a.version).localeCompare(order(b.version))) : [];
const before = v => measured().filter(m => order(m.version) < order(v)).at(-1);
const slower = (m, p) => !p ? [] : Object.keys(SCENES).filter(k => p.scenes[k] && m.scenes[k] && m.scenes[k].fps < p.scenes[k].fps * (1 - DROP));
const fail = why => { console.error('prestazioni: ' + why); process.exit(1); };

function render() {
  const rows = measured().reverse().map(m => `| ${m.version} | ${m.date} | ${Object.keys(SCENES).map(k => {
    const s = m.scenes[k], p = before(m.version)?.scenes[k]; if (!s) return '—';
    return `${s.fps}${p ? ` (${s.fps >= p.fps ? '+' : ''}${Math.round((s.fps / p.fps - 1) * 100)}%)` : ''} · ${s.long}% · ${Math.round(s.max)} ms`;
  }).join(' | ')} | ${m.scenes.maggiore?.heapMB ?? '—'} MB | ${[m.exception, m.note].filter(Boolean).join(' · ')} |`);
  writeFileSync(join(root, 'PRESTAZIONI.md'), `# Prestazioni per versione

Generato da \`tools/release-perf.mjs\`, non si modifica a mano. Sul Mac dell'autore, a 1080 righe, qualità «Elevata»,
senza il limite dello schermo, mediana di ${ROUNDS} giri dopo uno di riscaldamento. In ogni casella: **fotogrammi al secondo** (e differenza dalla
versione prima) · fotogrammi oltre 33 ms · blocco peggiore. Una versione più lenta di oltre il ${DROP * 100}% non va in \`main\`.

| Versione | Data | ${Object.values(SCENES).join(' | ')} | Memoria | Eccezione / nota |
|---|---|${Object.keys(SCENES).map(() => '---|').join('')}---|---|
${rows.join('\n')}
`);
}

const [cmd, version, why] = process.argv.slice(2);
if (cmd === 'measure') {
  if (!version) fail('manca la versione');
  const dirty = changedInputs(root);
  if (dirty.length) fail('ci sono modifiche al gioco non salvate in un commit: ' + dirty.slice(0, 5).join(', '));
  const measuredCommit = git('rev-parse', 'HEAD').trim(), measuredCode = fingerprint(root, measuredCommit);
  const runs = [];
  // round 0 only warms the Mac up: it has no fan, and a cold run is a fifth faster than the ones after it
  for (let n = 0; n <= ROUNDS; n++) {
    if (n > 0) spawnSync('sleep', [String(PAUSE)]);      // the Mac has no fan
    console.log(n ? `giro ${n} di ${ROUNDS}` : 'riscaldamento');
    const label = `release-giro-${n}`, out = join(root, `piani/perf/${label}.json`); rmSync(out, { force: true });
    spawnSync('node', ['tools/perf.mjs', label, 'chrome', Object.keys(SCENES).join(',')], { cwd: root, stdio: 'inherit', env: { ...process.env, UNCAPPED: '1', EXTRA: '&rows=1080&secs=15&warm=8' }, timeout: 600000 });
    if (!existsSync(out)) fail(`il giro ${n} non è finito`);
    if (n) runs.push(read(out)); rmSync(out);
  }
  const scenes = {};
  for (const k of Object.keys(SCENES)) {
    const m = runs.map(r => r.scenarios[k]); if (m.some(x => !x)) fail(`scena mancante: ${k}`);
    scenes[k] = { fps: median(m.map(x => x.fps)), long: +median(m.map(x => 100 * x.over33 / x.frames)).toFixed(1), max: median(m.map(x => x.max)), heapMB: median(m.map(x => x.heapMB)) };
  }
  mkdirSync(dir, { recursive: true });
  if (fingerprint(root) !== measuredCode || changedInputs(root).length) fail('il gioco è cambiato durante la misurazione: va rifatta');
  const result = { version, date: new Date().toISOString().slice(0, 10), commit: measuredCommit, code: measuredCode, fingerprintVersion: FINGERPRINT_VERSION, scenes };
  writeFileSync(join(dir, `${version}.json`), JSON.stringify(result, null, 1) + '\n'); render();
  const down = slower(result, before(version));
  console.log(down.length ? `più lenta in: ${down.map(k => SCENES[k]).join(', ')}` : 'misura scritta in PRESTAZIONI.md');
} else if (cmd === 'accept') {
  const f = join(dir, `${version}.json`); if (!why || !existsSync(f)) fail('serve una versione già misurata e il motivo');
  writeFileSync(f, JSON.stringify({ ...read(f), exception: why }, null, 1) + '\n'); render();
} else if (cmd === 'render') {
  render();
} else if (cmd === 'check') {
  const top = read(join(root, 'CHANGELOG.json'))[0].version;
  if (order(top) < order(FIRST)) process.exit(0);
  const m = measured().find(x => x.version === top);
  if (!m) fail(`la versione ${top} non è misurata: node tools/release-perf.mjs measure ${top}`);
  let matches = false;
  if (m.fingerprintVersion === FINGERPRINT_VERSION) matches = m.code === fingerprint(root);
  else if (m.fingerprintVersion === undefined && order(top) <= order(LAST_LEGACY)) {
    // Older releases were measured with a digest that excluded some assets. Check that the actual
    // recorded commit matches that digest and that all measured inputs are unchanged since that commit.
    try {
      if (/^[a-f0-9]{7,40}$/.test(m.commit || '') && m.code === legacyFingerprint(root, m.commit)) {
        matches = fingerprint(root, m.commit) === fingerprint(root);
      }
    } catch { /* the measured commit is unavailable or invalid */ }
  }
  if (!matches) fail(`la misura di ${top} è di un altro codice, asset o scenario: va rifatta`);
  const down = slower(m, before(top));
  if (down.length && !m.exception) fail(`${top} è più lenta di oltre il ${DROP * 100}% in: ${down.map(k => SCENES[k]).join(', ')}`);
  console.log('prestazioni: ok');
} else fail('uso: measure <versione> | render | check | accept <versione> "motivo"');
