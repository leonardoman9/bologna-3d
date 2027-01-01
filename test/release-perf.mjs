// Verify the release gate in a tiny Git repository, without launching a GPU benchmark.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FINGERPRINT_VERSION, changedInputs, fingerprint, legacyFingerprint } from '../tools/release-perf-fingerprint.mjs';

const root = mkdtempSync(join(tmpdir(), 'bologna-perf-test-'));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function write(file, text) {
  const full = join(root, file);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, text);
}
function commit() {
  git('add', '-A');
  git('commit', '-qm', 'Fixture change');
  return git('rev-parse', 'HEAD');
}
const scenes = Object.fromEntries(['indipendenza', 'indiguida', 'guidasparo', 'razzi', 'maggiore'].map(name => [name, { fps: 60, long: 0, max: 20, heapMB: 100 }]));
function record(version, data) {
  write('CHANGELOG.json', JSON.stringify([{ version }]));
  write(`piani/perf/release/${version}.json`, JSON.stringify({ version, date: '2027-01-02', scenes, ...data }));
}
function check(ok, expectedMessage) {
  const r = spawnSync(process.execPath, ['tools/release-perf.mjs', 'check'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, ok ? 0 : 1, r.stdout + r.stderr);
  if (expectedMessage) assert.match(r.stderr, expectedMessage);
}
try {
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  mkdirSync(join(root, 'tools'));
  for (const file of ['release-perf.mjs', 'release-perf-fingerprint.mjs']) {
    copyFileSync(new URL('../tools/' + file, import.meta.url), join(root, 'tools', file));
  }
  write('main.js', 'initial');
  write('data/city.json', '{}');
  write('textures/wall.webp', 'texture');
  write('sounds/car.ogg', 'sound');
  write('models/car.glb', 'car');
  write('tools/perf-page.js', 'test scenario');
  write('README.md', 'documentation');
  write('lib/story/testi/dialogo.md', 'dialogue');
  write('models/CREDITS.txt', 'credit');
  const measuredCommit = commit(), oldCode = legacyFingerprint(root, measuredCommit), code = fingerprint(root, measuredCommit);
  record('0.4.6', { commit: measuredCommit, code: oldCode });
  commit();
  check(true);
  console.log('ok   misura storica verificata sul commit realmente misurato');

  write('README.md', 'new documentation');
  write('lib/story/testi/dialogo.md', 'new dialogue');
  write('models/CREDITS.txt', 'new credit');
  assert.deepEqual(changedInputs(root), []);
  commit();
  assert.equal(fingerprint(root), code);
  check(true);
  console.log('ok   documentazione, dialoghi, crediti e changelog non invalidano la misura');

  for (const file of ['data/city.json', 'textures/wall.webp', 'sounds/car.ogg', 'models/car.glb', 'tools/perf-page.js', 'main.js']) {
    write(file, 'changed');
    assert.deepEqual(changedInputs(root), [file]);
    git('add', file);
    assert.deepEqual(changedInputs(root), [file]);
    commit();
    assert.notEqual(fingerprint(root), code);
    check(false, /va rifatta/);
    git('restore', '--source', measuredCommit, file);
    commit();
    check(true);
    console.log('ok   modifica a ' + file + ' invalida la misura');
  }
  write('data/new-tile.json', '{}');
  assert.deepEqual(changedInputs(root), ['data/new-tile.json']);
  rmSync(join(root, 'data/new-tile.json'));

  record('0.5.0', { commit: measuredCommit, code: oldCode });
  commit();
  check(false, /va rifatta/);
  record('0.5.0', { commit: git('rev-parse', 'HEAD'), code: fingerprint(root), fingerprintVersion: FINGERPRINT_VERSION });
  commit();
  check(true);
  write('textures/wall.webp', 'new version');
  commit();
  check(false, /va rifatta/);
  console.log('ok   le nuove release usano l’impronta comprensiva degli asset');
  console.log('tutto a posto');
} finally {
  rmSync(root, { recursive: true, force: true });
}
