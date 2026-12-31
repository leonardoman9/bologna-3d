// The test copies of the game on Archleo, seen only from the VPN (README.md, "Copie di prova").
//   node tools/pubblica-prova.mjs staging [ramo]          sends the branch there, checks that it loads and puts it on staging
//   node tools/pubblica-prova.mjs indietro staging|develop
//   node tools/pubblica-prova.mjs stato
import { spawnSync, execFileSync } from 'node:child_process';
const HOST = process.env.PROVE_HOST || 'archleo', [what = 'stato', arg] = process.argv.slice(2);
const run = (cmd, args) => { const r = spawnSync(cmd, args, { stdio: 'inherit' }); if (r.status) process.exit(r.status || 1); };
const there = (...a) => run('ssh', [HOST, 'bologna-prove/pubblica.sh', ...a]);
if (what === 'staging') {
  const branch = arg || execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim();
  if (!/^[A-Za-z0-9._/-]+$/.test(branch)) { console.log('Serve il nome di un ramo.'); process.exit(1); }
  run('git', ['push', '--force', `${HOST}:bologna-prove/repo.git`, `${branch}:refs/heads/${branch}`]);
  console.log('Controllo che si carichi fino in fondo: circa due minuti.'); there('staging', branch);
} else if (what === 'indietro' && ['staging', 'develop'].includes(arg)) there('indietro', arg);
else if (what === 'stato') there('stato');
else { console.log('uso: staging [ramo] | indietro staging|develop | stato'); process.exit(1); }
