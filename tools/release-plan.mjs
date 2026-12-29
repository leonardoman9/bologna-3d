// Piano delle release future (piani/release/*.json) e ROADMAP.md generato.
// Si usa dalla skill /release-plan e dai controlli automatici (hook pre-push e GitHub Action).
//   node tools/release-plan.mjs render
//   node tools/release-plan.mjs check
//   node tools/release-plan.mjs add 0.5.0 "Titolo voce" [--id id] [--area grafica] [--kind feature|fix] [--todo "riferimento TODO"] [--changelog "riga"] [--nonblocking]
//   node tools/release-plan.mjs done <id> --changelog "riga per il changelog"
//   node tools/release-plan.mjs move <id> <versione-destinazione>
//   node tools/release-plan.mjs prepare <versione>
//   node tools/release-plan.mjs --check <base> <head> main|develop
//
// Regole: le voci non si cancellano, si spostano con `move` (restano visibili nel diff e nella release dopo).
// Una release è pubblicabile solo quando tutte le voci bloccanti del suo piano sono `done`, ognuna ha la sua
// riga di changelog e i piani precedenti sono già stati rilasciati (o annullati).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = process.env.BOLOGNA_ROOT || fileURLToPath(new URL('..', import.meta.url));
const PLAN_DIR = 'piani/release';
const ROADMAP = 'ROADMAP.md';
const STATUSES = ['todo', 'in-progress', 'done'];
const KINDS = ['feature', 'fix'];
const PLAN_STATUSES = ['planned', 'released', 'cancelled'];
const POST = 'post-1.0';
const HOW = 'node tools/release-plan.mjs --help';

const isStr = v => typeof v === 'string' && v.trim().length > 0;
const same = (a, b) => a.trim() === b.trim();
const isPost = v => v === POST;
const versionRe = /^\d+\.\d+\.\d+$/;

export function isVersion(v) { return versionRe.test(v); }
export function parseVersion(v) {
  if (v === POST) return [Infinity, 0, 0];
  if (!versionRe.test(v)) throw new Error(`versione non valida: «${v}» (usa X.Y.Z o "${POST}")`);
  return v.split('.').map(Number);
}
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}
const byVersion = (a, b) => compareVersions(a.version, b.version);

function git(args, root = ROOT, opts = {}) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}
function gitShow(ref, file, root = ROOT) {
  try { return git(['show', `${ref}:${file}`], root); } catch { return null; }
}
function gitList(ref, prefix, root = ROOT) {
  try {
    return git(['ls-tree', '-r', '--name-only', ref, '--', prefix], root).split('\n').map(s => s.trim()).filter(Boolean);
  } catch { return []; }
}
function readJsonFile(file) {
  const raw = readFileSync(file, 'utf8');
  try { return JSON.parse(raw); } catch (e) { throw new Error(`${file}: JSON non valido (${e.message})`); }
}
function writePlan(root, plan) {
  const file = path.join(root, PLAN_DIR, `${plan.version}.json`);
  writeFileSync(file, JSON.stringify(plan, null, 2) + '\n');
}
function slugify(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'voce';
}

export function loadPlansFromFs(root = ROOT) {
  const dir = path.join(root, PLAN_DIR);
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort();
  const plans = [];
  for (const f of files) {
    const plan = readJsonFile(path.join(dir, f));
    if (!plan || typeof plan !== 'object') throw new Error(`${PLAN_DIR}/${f}: piano non valido`);
    const v = f.replace(/\.json$/, '');
    if (plan.version !== undefined && plan.version !== v) throw new Error(`${PLAN_DIR}/${f}: version «${plan.version}» diversa dal nome file «${v}»`);
    plan.version = v;
    plans.push(plan);
  }
  return plans.sort(byVersion);
}
export function loadPlansFromGit(ref, root = ROOT) {
  const files = gitList(ref, PLAN_DIR, root).filter(f => f.endsWith('.json'));
  const plans = [];
  for (const f of files) {
    const raw = gitShow(ref, f, root);
    const plan = JSON.parse(raw);
    plan.version = path.basename(f, '.json');
    plans.push(plan);
  }
  return plans.sort(byVersion);
}

export function validatePlans(plans) {
  const errors = [], ids = new Map(), versions = new Set();
  for (const plan of plans) {
    const v = plan.version;
    if (versions.has(v)) errors.push(`versione duplicata: ${v}`);
    versions.add(v);
    if (v !== POST && !isVersion(v)) errors.push(`piano ${v}: versione non valida`);
    if (!isStr(plan.title)) errors.push(`piano ${v}: manca il titolo`);
    if (plan.note !== undefined && plan.note !== null && typeof plan.note !== 'string') errors.push(`piano ${v}: note deve essere una stringa`);
    if (!PLAN_STATUSES.includes(plan.status)) errors.push(`piano ${v}: stato «${plan.status}» non valido (${PLAN_STATUSES.join(', ')})`);
    if (!Array.isArray(plan.items)) { errors.push(`piano ${v}: manca l'elenco items`); continue; }
    for (const it of plan.items) {
      const where = `piano ${v} voce ${it?.id || '?'}`;
      if (!it || typeof it !== 'object') { errors.push(`${where}: voce non valida`); continue; }
      if (!/^[a-z0-9][a-z0-9-]*$/.test(it.id || '')) errors.push(`${where}: id non valido (minuscole, numeri e trattini)`);
      if (ids.has(it.id)) errors.push(`${where}: id duplicato (già in ${ids.get(it.id)})`);
      else ids.set(it.id, v);
      if (!isStr(it.title)) errors.push(`${where}: manca il titolo`);
      if (!isStr(it.area)) errors.push(`${where}: manca l'area`);
      if (!KINDS.includes(it.kind)) errors.push(`${where}: kind «${it.kind}» non valido (${KINDS.join(', ')})`);
      if (typeof it.blocking !== 'boolean') errors.push(`${where}: blocking deve essere true o false`);
      if (!STATUSES.includes(it.status)) errors.push(`${where}: stato «${it.status}» non valido (${STATUSES.join(', ')})`);
      if (it.changelog !== undefined && typeof it.changelog !== 'string') errors.push(`${where}: changelog deve essere una stringa`);
      if (it.status === 'done' && !isStr(it.changelog)) errors.push(`${where}: una voce done deve avere la riga changelog`);
      if (it.movedFrom !== undefined && it.movedFrom !== null && !isVersion(it.movedFrom) && it.movedFrom !== POST) errors.push(`${where}: movedFrom non valido`);
      if (it.todo !== undefined && it.todo !== null && typeof it.todo !== 'string') errors.push(`${where}: todo deve essere una stringa`);
      if (it.note !== undefined && it.note !== null && typeof it.note !== 'string') errors.push(`${where}: note deve essere una stringa`);
    }
    if (plan.status === 'released') {
      for (const it of plan.items || []) if (it.blocking && it.status !== 'done') errors.push(`piano ${v} già rilasciato ma la voce ${it.id} non è done`);
    }
  }
  return errors;
}

export function renderRoadmap(plans) {
  const lines = [
    '# ROADMAP — Piano delle release',
    '',
    '<!-- File generato da `node tools/release-plan.mjs render`: non modificarlo a mano. -->',
    '',
    'Le voci si aggiornano nel piano `piani/release/<versione>.json`; quando una voce slitta si sposta con',
    '`node tools/release-plan.mjs move <id> <versione>` e resta visibile nella release successiva.',
    'Le voci `post-1.0` sono quelle da fare con calma quando ci sarà la community e non bloccano la 1.0.0.',
    '',
  ];
  if (!plans.length) lines.push('_Nessun piano release._', '');
  for (const plan of plans) {
    const label = isPost(plan.version) ? 'post-1.0' : plan.version;
    lines.push(`## ${label} — ${plan.title} \`${plan.status}\``, '');
    if (isPost(plan.version)) lines.push('Da fare con calma, quando ci sarà la community: non bloccano le release precedenti.', '');
    if (plan.note) lines.push(plan.note, '');
    if (plan.releasedAt) lines.push(`Rilasciata il ${plan.releasedAt}.`, '');
    if (!plan.items.length) lines.push('_Nessuna voce._', '');
    for (const it of plan.items) {
      const mark = it.status === 'done' ? 'x' : it.status === 'in-progress' ? '~' : ' ';
      const blocking = it.blocking ? 'bloccante' : 'non bloccante';
      const moved = it.movedFrom ? ` · spostata da ${it.movedFrom}` : '';
      lines.push(`- [${mark}] **${it.title}** (\`${it.id}\`) — ${it.area} · ${it.kind} · ${blocking} · ${it.status}${moved}`);
      if (it.todo) lines.push(`  - TODO: ${it.todo}`);
      if (it.changelog) lines.push(`  - Changelog: ${it.changelog}`);
      if (it.note) lines.push(`  - Nota: ${it.note}`);
    }
    lines.push('');
  }
  return lines.join('\n').replace(/\n+$/, '') + '\n';
}

export function checkWorkingTree(root = ROOT) {
  const plans = loadPlansFromFs(root);
  const errors = validatePlans(plans);
  const roadmapFile = path.join(root, ROADMAP);
  if (!existsSync(roadmapFile)) errors.push(`${ROADMAP} manca: esegui node tools/release-plan.mjs render`);
  else if (readFileSync(roadmapFile, 'utf8') !== renderRoadmap(plans)) errors.push(`${ROADMAP} non è aggiornato: esegui node tools/release-plan.mjs render`);
  return { plans, errors };
}

function findItem(plans, id) {
  for (const plan of plans) {
    const i = plan.items.findIndex(x => x.id === id);
    if (i >= 0) return { plan, item: plan.items[i], index: i };
  }
  return null;
}

function readChangelog(ref, root = ROOT) {
  const raw = gitShow(ref, 'CHANGELOG.json', root);
  if (!raw) return [];
  const list = JSON.parse(raw);
  if (!Array.isArray(list) || !list.length || !isVersion(list[0].version)) throw new Error('CHANGELOG.json non valido');
  return list;
}

export function checkRange(base, head, target, root = ROOT) {
  const errors = [];
  if (/^0+$/.test(base || '')) return errors;      // branch appena creato
  if (!['main', 'develop'].includes(target)) return errors;
  const headPlans = loadPlansFromGit(head, root);
  const basePlans = loadPlansFromGit(base, root);
  errors.push(...validatePlans(headPlans));
  const roadmap = gitShow(head, ROADMAP, root);
  if (headPlans.length) {
    if (roadmap === null) errors.push(`${ROADMAP} manca nel commit ${head.slice(0, 7)}: esegui node tools/release-plan.mjs render`);
    else if (roadmap !== renderRoadmap(headPlans)) errors.push(`${ROADMAP} non è aggiornato: esegui node tools/release-plan.mjs render`);
  }
  const baseIds = new Map(), headIds = new Map();
  for (const p of basePlans) for (const it of p.items) baseIds.set(it.id, p);
  for (const p of headPlans) for (const it of p.items) headIds.set(it.id, p);

  if (target === 'develop') {
    // I piani già rilasciati non si modificano.
    for (const bp of basePlans) {
      if (bp.status !== 'released') continue;
      const hp = headPlans.find(p => p.version === bp.version);
      if (!hp) { errors.push(`piano già rilasciato rimosso: ${bp.version}`); continue; }
      if (JSON.stringify(hp) !== JSON.stringify(bp)) errors.push(`piano già rilasciato ${bp.version}: non si modifica`);
    }
    // Nessuna voce cancellata senza spostarla in un'altra release.
    for (const [id, bp] of baseIds) {
      if (!headIds.has(id)) errors.push(`voce ${id} rimossa dal piano ${bp.version} senza spostarla: usa move <id> <versione>`);
    }
    // Una voce spostata deve stare in un piano diverso, non sparire.
    for (const [id, bp] of baseIds) {
      const hp = headIds.get(id);
      if (hp && hp.version !== bp.version && bp.status === 'released') errors.push(`voce ${id}: non si sposta da un piano già rilasciato (${bp.version})`);
    }
  }

  if (target === 'main') {
    const baseCl = readChangelog(base, root), headCl = readChangelog(head, root);
    const bv = baseCl[0]?.version, hv = headCl[0]?.version;
    if (!hv) errors.push('CHANGELOG.json: nessuna versione');
    else if (bv && compareVersions(hv, bv) > 0) {
      const semverPlans = headPlans.filter(p => isVersion(p.version));
      const minPlan = semverPlans[0]?.version;
      if (minPlan && compareVersions(hv, minPlan) >= 0) {
        const plan = semverPlans.find(p => p.version === hv);
        if (!plan) errors.push(`release ${hv}: manca piani/release/${hv}.json`);
        else {
          if (plan.status !== 'released') errors.push(`release ${hv}: il piano deve essere "released" (usa node tools/release-plan.mjs prepare ${hv})`);
          for (const it of plan.items) {
            if (it.blocking && it.status !== 'done') errors.push(`release ${hv}: voce bloccante ancora aperta: ${it.id} (${it.title}) — completala o spostala con move`);
            if (it.status === 'done') {
              const list = it.kind === 'fix' ? headCl[0].fixes || [] : headCl[0].features || [];
              if (!it.changelog || !list.some(l => same(l, it.changelog))) errors.push(`release ${hv}: manca nel changelog la riga della voce ${it.id}: «${it.changelog || ''}»`);
            }
          }
          for (const earlier of semverPlans.filter(p => compareVersions(p.version, hv) < 0)) {
            if (earlier.status !== 'released' && earlier.status !== 'cancelled') errors.push(`release ${hv}: il piano precedente ${earlier.version} non è ancora released/cancelled`);
          }
        }
      }
    }
  }
  return errors;
}

function renderToDisk(root) {
  const plans = loadPlansFromFs(root);
  const errors = validatePlans(plans);
  if (errors.length) throw new Error(errors.join('\n'));
  writeFileSync(path.join(root, ROADMAP), renderRoadmap(plans));
  return plans;
}
function parseFlags(argv) {
  const flags = {}, positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--nonblocking') flags.nonblocking = true;
    else if (a.startsWith('--')) {
      const key = a.slice(2);
      const val = argv[++i];
      if (val === undefined) throw new Error(`manca il valore per ${a}`);
      flags[key] = val;
    } else positional.push(a);
  }
  return { flags, positional };
}
function today() {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function usage() {
  return [
    'Uso:',
    '  node tools/release-plan.mjs render',
    '  node tools/release-plan.mjs check',
    '  node tools/release-plan.mjs add <versione> "<titolo>" [--id id] [--area area] [--kind feature|fix] [--todo "voce TODO"] [--changelog "riga"] [--nonblocking]',
    '  node tools/release-plan.mjs done <id> --changelog "riga per il changelog"',
    '  node tools/release-plan.mjs move <id> <versione-destinazione> [--reason "motivo"]',
    '  node tools/release-plan.mjs prepare <versione>',
    '  node tools/release-plan.mjs list',
    '  node tools/release-plan.mjs --check <base> <head> main|develop',
  ].join('\n');
}

export function run(argv, root = ROOT) {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(usage()); return; }
  if (cmd === 'render') {
    const plans = renderToDisk(root);
    console.log(`ROADMAP.md aggiornato (${plans.length} piani).`);
    return;
  }
  if (cmd === 'list') {
    const plans = loadPlansFromFs(root);
    const errors = validatePlans(plans);
    if (errors.length) throw new Error(errors.join('\n'));
    for (const p of plans) {
      console.log(`${p.version} — ${p.title} (${p.status})`);
      for (const it of p.items) console.log(`  [${it.status === 'done' ? 'x' : it.status === 'in-progress' ? '~' : ' '}] ${it.id} — ${it.title}${it.blocking ? '' : ' (non bloccante)'}${it.movedFrom ? ` (da ${it.movedFrom})` : ''}`);
    }
    return;
  }
  if (cmd === 'check' || cmd === '--check') {
    if (rest.length >= 3) {
      const errors = checkRange(rest[0], rest[1], rest[2], root);
      if (errors.length) { console.error(errors.map(e => `release-plan: ${e}`).join('\n')); process.exitCode = 1; return; }
      console.log('release-plan: ok');
      return;
    }
    const { errors } = checkWorkingTree(root);
    if (errors.length) { console.error(errors.map(e => `release-plan: ${e}`).join('\n')); process.exitCode = 1; return; }
    console.log('release-plan: ok');
    return;
  }
  if (cmd === 'add') {
    const { flags, positional } = parseFlags(rest);
    const [version, ...titleParts] = positional;
    const title = titleParts.join(' ').trim();
    if (!version || !title) throw new Error(`servono versione e titolo.\n${HOW}`);
    const plans = loadPlansFromFs(root);
    const plan = plans.find(p => p.version === version);
    if (!plan) throw new Error(`piano ${version} inesistente: crea prima piani/release/${version}.json`);
    if (plan.status === 'released') throw new Error(`il piano ${version} è già rilasciato: non si modifica`);
    let id = flags.id || slugify(title);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`id non valido: ${id}`);
    let base = id, n = 2;
    while (findItem(plans, id)) id = `${base}-${n++}`;
    const item = {
      id, title, area: flags.area || 'generale', kind: flags.kind || 'feature', blocking: !flags.nonblocking,
      status: 'todo', todo: flags.todo || '', changelog: flags.changelog || '', movedFrom: null,
    };
    plan.items.push(item);
    writePlan(root, plan);
    renderToDisk(root);
    console.log(`Aggiunta voce ${id} a ${version}.`);
    return;
  }
  if (cmd === 'done') {
    const { flags, positional } = parseFlags(rest);
    const id = positional[0];
    if (!id) throw new Error(`serve l'id della voce.\n${HOW}`);
    const plans = loadPlansFromFs(root), found = findItem(plans, id);
    if (!found) throw new Error(`voce ${id} non trovata`);
    if (found.plan.status === 'released') throw new Error(`il piano ${found.plan.version} è già rilasciato`);
    if (flags.changelog !== undefined) found.item.changelog = flags.changelog;
    if (!isStr(found.item.changelog)) throw new Error(`voce ${id}: serve --changelog "riga per il changelog"`);
    found.item.status = 'done';
    writePlan(root, found.plan);
    renderToDisk(root);
    console.log(`Voce ${id} segnata done in ${found.plan.version}.`);
    return;
  }
  if (cmd === 'move') {
    const { flags, positional } = parseFlags(rest);
    const [id, target] = positional;
    if (!id || !target) throw new Error(`servono id e versione destinazione.\n${HOW}`);
    const plans = loadPlansFromFs(root), found = findItem(plans, id);
    if (!found) throw new Error(`voce ${id} non trovata`);
    if (found.plan.status === 'released') throw new Error(`il piano ${found.plan.version} è già rilasciato: non si sposta`);
    if (found.item.status === 'done') throw new Error(`voce ${id} è già done: non si sposta`);
    const dest = plans.find(p => p.version === target);
    if (!dest) throw new Error(`piano destinazione ${target} inesistente (crea prima piani/release/${target}.json)`);
    if (dest.version === found.plan.version) throw new Error(`la voce ${id} è già in ${target}`);
    if (dest.status === 'released') throw new Error(`il piano destinazione ${target} è già rilasciato`);
    const [item] = found.plan.items.splice(found.index, 1);
    item.movedFrom = found.plan.version;
    if (flags.reason) item.note = flags.reason;
    item.status = item.status === 'done' ? 'todo' : item.status;
    dest.items.push(item);
    writePlan(root, found.plan); writePlan(root, dest);
    renderToDisk(root);
    console.log(`Voce ${id} spostata da ${found.plan.version} a ${target}.`);
    return;
  }
  if (cmd === 'prepare') {
    const version = rest[0];
    if (!version) throw new Error(`serve la versione da preparare.\n${HOW}`);
    const plans = loadPlansFromFs(root), plan = plans.find(p => p.version === version);
    if (!plan) throw new Error(`piano ${version} inesistente`);
    if (!isVersion(version)) throw new Error(`prepare vuole una versione X.Y.Z, non ${version}`);
    if (plan.status !== 'planned') throw new Error(`il piano ${version} è già ${plan.status}`);
    const errors = validatePlans(plans);
    if (errors.length) throw new Error(errors.join('\n'));
    for (const earlier of plans.filter(p => isVersion(p.version) && compareVersions(p.version, version) < 0)) {
      if (earlier.status !== 'released' && earlier.status !== 'cancelled') throw new Error(`prima di ${version} va rilasciato o annullato il piano ${earlier.version} (ora ${earlier.status})`);
    }
    const blocking = plan.items.filter(it => it.blocking && it.status !== 'done');
    if (blocking.length) throw new Error(`release ${version}: voci bloccanti ancora aperte: ${blocking.map(i => i.id).join(', ')}`);
    const done = plan.items.filter(it => it.status === 'done');
    if (!done.length) throw new Error(`release ${version}: nessuna voce done`);
    const nextRaw = existsSync(path.join(root, 'CHANGELOG-next.json')) ? JSON.parse(readFileSync(path.join(root, 'CHANGELOG-next.json'), 'utf8')) : { features: [], fixes: [] };
    const merge = (base, extra) => { const out = []; for (const l of [...(base || []), ...extra]) if (isStr(l) && !out.some(x => same(x, l))) out.push(l); return out; };
    const features = merge(nextRaw.features, done.filter(it => it.kind === 'feature').map(it => it.changelog));
    const fixes = merge(nextRaw.fixes, done.filter(it => it.kind === 'fix').map(it => it.changelog));
    if (!features.length && !fixes.length) throw new Error(`release ${version}: nessuna riga di changelog`);
    const args = [path.join(root, 'tools/changelog.mjs'), '--release', '--version', version];
    if (features.length) args.push('--feature', ...features);
    if (fixes.length) args.push('--fix', ...fixes);
    execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
    plan.status = 'released'; plan.releasedAt = today();
    writePlan(root, plan);
    renderToDisk(root);
    console.log(`Release ${version} preparata; piano aggiornato.`);
    return;
  }
  throw new Error(`comando sconosciuto: ${cmd}\n${HOW}`);
}

// CLI (importato dai test senza eseguire nulla)
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { run(process.argv.slice(2)); }
  catch (e) { console.error(`release-plan: ${e.message}`); process.exitCode = 1; }
}
