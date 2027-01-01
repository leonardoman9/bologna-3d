// The same deterministic, browser-free checks locally and in GitHub Actions.
// Real browser play-throughs and GPU release measurements have their own entry points.
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const files = execFileSync('git', ['ls-files', '-z', '--', 'main.js', 'lib', 'layers'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(file => /\.(m?js)$/.test(file));
const failures = [];
function run(args, label) {
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env: { ...process.env, UNIT_ONLY: '1' },
    stdio: 'inherit',
    timeout: 120000,
  });
  if (result.status !== 0 || result.error) {
    failures.push(label);
    if (result.error) console.error(result.error.message);
  }
}

console.log(`Controllo sintassi dei ${files.length} moduli del gioco`);
for (const file of files) run(['--check', file], file);

const tests = [
  'piani', 'plan-registry', 'breach-geometry-v2', 'breach-ghost',
  'breach-portanova', 'breach-shock', 'breach-shared', 'breach-curated',
  'glass', 'glass-blast', 'rollover', 'vehicle-handling', 'traffic-lod',
  'far-traffic', 'crowd-lod', 'density', 'matrix-sleep', 'gfx', 'dynres',
  'weather', 'perf-recorder', 'passo-lento', 'missioni', 'release-plan', 'release-perf',
];
for (const name of tests) {
  console.log(`\n--- ${name} ---`);
  run([`test/${name}.mjs`], name);
}
console.log(failures.length ? `Falliti: ${failures.join(', ')}` : `Tutti i moduli e i ${tests.length} gruppi di test sono verdi`);
process.exitCode = failures.length ? 1 : 0;
