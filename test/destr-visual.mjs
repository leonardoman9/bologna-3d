// Visual regression runner for the destruction comparison (QA).
// Usage:
//   node test/destr-visual.mjs --url http://127.0.0.1:8151/ --version candidate --out reports/distr-visual
//   node test/destr-visual.mjs --html reports/distr-visual   (rebuild the comparison page only)
// Uses only the local CDP helper (test/chrome.mjs), 1440x900, default quality 2, fixed time 11.
// One headless browser at a time; it is always closed at the end.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';
import { SCENARIOS, PLAYER_PRELUDE } from './destr-scenarios.js';

const args = process.argv.slice(2);
const opt = (name, def = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const outDir = path.resolve(opt('--out', path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'reports', 'distr-visual')));
const url = opt('--url');
const version = opt('--version', 'candidate');
const only = opt('--scenarios');

function buildHtml() {
  const manifestPath = path.join(outDir, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { runs: [] };
  const versions = [];
  for (const r of manifest.runs) if (!versions.find(v => v.id === r.version)) versions.push({ id: r.version, label: r.label || r.version, url: r.url });
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const byScenario = new Map();
  for (const r of manifest.runs) for (const sc of r.scenarios || []) {
    const k = sc.id; if (!byScenario.has(k)) byScenario.set(k, { id: k, title: sc.title || k, versions: new Map() });
    byScenario.get(k).versions.set(r.version, sc);
  }
  const rel = p => path.relative(outDir, p).split(path.sep).join('/');
  const rows = [...byScenario.values()].map(sc => {
    const cols = versions.map(v => {
      const s = sc.versions.get(v.id);
      if (!s) return `<td class="missing">non acquisito</td>`;
      if (s.error) return `<td class="missing">errore: ${esc(s.error)}</td>`;
      const shots = s.shots || [];
      return `<td>${shots.map(sh => sh.ok ? `<figure><img loading="lazy" src="${rel(sh.file)}" width="480"><figcaption>${esc(sh.label)} · ${esc(sh.t)}</figcaption></figure>` : `<p class="missing">${esc(sh.label)}: ${esc(sh.error || 'fallito')}</p>`).join('')}</td>`;
    }).join('');
    return `<section><h2>${esc(sc.title)}</h2><div class="grid" style="grid-template-columns:repeat(${versions.length},minmax(0,1fr))">${cols}</div></section>`;
  }).join('\n');
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Confronto distruzione Bologna 3D</title>
<style>body{font:14px system-ui,sans-serif;background:#141517;color:#eee;margin:20px}h1{font-size:20px}h2{font-size:16px;margin:26px 0 10px}.grid{display:grid;gap:12px}td{vertical-align:top;background:#1d2024;border-radius:8px;padding:8px}figure{margin:0 0 10px}img{width:100%;height:auto;display:block;border-radius:4px}figcaption{color:#9aa;font-size:11px;margin-top:3px}.missing{color:#f88}.head{display:grid;gap:12px;font-weight:700;margin-top:8px}.note{color:#9aa;font-size:12px;max-width:900px}code{color:#cde}</style></head><body>
<h1>Confronto visivo distruzione — ${esc(versions.map(v => v.label).join(' | '))}</h1>
<p class="note">Stesse condizioni per tutte le versioni: 1440×900, qualità 2, ora 11, obiettivo e input registrati nel manifest. Le immagini sono solo evidenza: nessuna valutazione estetica è inventata dal runner; il giudizio 0–5 resta a Codex e Leonardo.</p>
<div class="head" style="grid-template-columns:repeat(${versions.length},minmax(0,1fr))">${versions.map(v => `<div>${esc(v.label)} <span class="note">${esc(v.url || '')}</span></div>`).join('')}</div>
${rows || '<p>Nessuna acquisizione.</p>'}
</body></html>`;
  fs.writeFileSync(path.join(outDir, 'index.html'), html);
  return manifest;
}

if (opt('--html')) {
  const m = buildHtml();
  console.log('index.html aggiornato:', path.join(outDir, 'index.html'), 'run:', m.runs.length);
  process.exit(0);
}
if (!url) { console.error('uso: node test/destr-visual.mjs --url URL --version NOME [--out DIR] [--scenarios id,id]'); process.exit(2); }

fs.mkdirSync(outDir, { recursive: true });
const manifestPath = path.join(outDir, 'manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { runs: [] };
const label = opt('--label', version);
const wanted = only ? new Set(only.split(',').map(s => s.trim())) : null;
const scenarios = SCENARIOS.filter(s => !wanted || wanted.has(s.id));

const g = await open(url + 'play/?modo=prova', { size: '1440,900', args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
try { await g.send('Page.bringToFront'); await g.send('Page.setWebLifecycleState', { state: 'active' }); await g.send('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch { /* optional */ }
const run = { version, label, url, at: new Date().toISOString(), scenarios: [] };
const pageSleep = ms => g.evaluate(`new Promise(r => setTimeout(r, ${Math.max(0, Math.round(ms))}))`);
try {
  await g.until('window.bologna && bologna.farReady && bologna.bootDone', 300000);
  const prelude = `${PLAYER_PRELUDE}\nconst sleep = ms => new Promise(r => setTimeout(r, ms)); const b = bologna;`;
  for (const sc of scenarios) {
    const dir = path.join(outDir, version, sc.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const entry = { id: sc.id, title: sc.title, meta: null, shots: [], errors: [] };
    const evalIn = async code => g.evaluate(`(async () => { ${prelude}\n${code}\n })()`);
    try {
      const meta = await evalIn(sc.prepare);
      entry.meta = meta;
      const shot = async (name, labelText) => {
        const t0 = Date.now();
        try {
          const { data } = await g.send('Page.captureScreenshot', { format: 'png' });
          const file = path.join(dir, name + '.png'); fs.writeFileSync(file, Buffer.from(data, 'base64'));
          entry.shots.push({ name, label: labelText, t: '0 ms', file, ok: true });
        } catch (e) { entry.shots.push({ name, label: labelText, ok: false, error: String(e.message || e) }); }
      };
      await shot('00-prima', 'prima');
      const repeats = sc.repeat || 1;
      for (let i = 0; i < repeats; i++) {
        if (i > 0) await pageSleep(sc.gap || 1200);
        const tr = await evalIn(sc.trigger);
        if (tr && tr.fired === false) throw new Error('trigger non ha sparato');
        if (i === repeats - 1) var tStart = Date.now();
      }
      const times = (sc.timeline || [100, 300, 1000, 5000]).slice().sort((a, b) => a - b);
      let elapsed = 0;
      for (const ms of times) {
        const wait = Math.max(0, ms - elapsed); if (wait) await pageSleep(wait);
        elapsed = ms;
        const t = Date.now() - (typeof tStart !== 'undefined' ? tStart : Date.now());
        const name = String(ms).padStart(5, '0') + 'ms';
        const before = entry.shots.length;
        await shot(name, `${ms} ms`);
        if (entry.shots.length > before) entry.shots[entry.shots.length - 1].t = t + ' ms';
      }
      if (sc.alternate) {
        try { await evalIn(sc.alternate); await shot('90-laterale', 'vista laterale (5 s)'); } catch (e) { entry.errors.push('alternate: ' + e.message); }
      }
      const errs = g.errors.filter(e => !/tobacconists placed/.test(e));
      entry.console = errs.slice(0, 8);
    } catch (e) {
      entry.error = String(e.message || e).split('\n')[0];
      entry.shots.push({ name: 'errore', label: 'errore', ok: false, error: entry.error });
      console.error('SCENARIO FALLITO', sc.id, entry.error);
    }
    run.scenarios.push(entry);
    console.log(`${sc.id}: ${entry.error ? 'FALLITO ' + entry.error : entry.shots.filter(s => s.ok).length + ' scatti'}`);
  }
} catch (e) {
  run.error = String(e.message || e).split('\n')[0];
  console.error('RUN FALLITO', run.error);
} finally {
  await g.close().catch(() => {});
}
manifest.runs = manifest.runs.filter(r => r.version !== version); manifest.runs.push(run);
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
buildHtml();
console.log('manifest:', manifestPath, '— pagina:', path.join(outDir, 'index.html'));
process.exit(run.error || run.scenarios.some(s => s.error) ? 1 : 0);
