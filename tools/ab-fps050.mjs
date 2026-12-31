// TEMPORARY (0.5.0 fps work, to be removed with the ctx.diag switches): old against new in the same session, in a real
// window. One load; for each scene the five configurations (all old, only occlusion, only scans, only crowd, all new)
// are measured in turn, four rounds, the order rotated each round. Then, with the game paused, the picture of all old
// and all new is compared pixel by pixel (with a second «all old» as the noise floor). About 13 minutes.
//
//   UNCAPPED=1 node tools/ab-fps050.mjs [out.json]          (Mac idle, nothing else heavy; the window stays in front)
//   SCENE=maggiore ROUNDS=2 node tools/ab-fps050.mjs        (a shorter go)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { talk } from '../test/chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(process.argv[2] || join(root, 'piani/perf/ab-fps050.json'));
const ROUNDS = +(process.env.ROUNDS || 4), SETTLE = 2000, MEASURE = 6000, WARM = 8000;
const CONFIGS = { vecchio: [false, false, false], occlusione: [true, false, false], scansioni: [false, true, false], folla: [false, false, true], nuovo: [true, true, true] };
// [name, where (x, z, yaw), hour, walk towards (x, z) at m/s]
const SCENES = [['maggiore', [10, 40, 0], 11], ['guida', [-300, -250, -1.57], 17, [420, -300], 14], ['guidanotte', [-37, -120, -.21], 22, [139, -950], 12], ['stazione', [-12, -1364, 0], 8]]
  .filter(s => !process.env.SCENE || process.env.SCENE.split(',').includes(s[0]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

const port = await freePort(), debug = await freePort(), profile = mkdtempSync(join(tmpdir(), 'bo-ab-'));
const server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' });
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [`--user-data-dir=${profile}`, `--remote-debugging-port=${debug}`, '--window-position=0,0', '--window-size=1470,920', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(process.env.UNCAPPED ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), 'about:blank'], { stdio: 'ignore' });
let sock = null;
const stop = () => { try { sock?.close(); } catch {} chrome.kill(); server.kill(); setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} }, 800); };
process.on('SIGINT', () => { stop(); setTimeout(() => process.exit(130), 1200); });

// runs in the page: one window of measuring, along the way of the scene if it has one
const inPage = `window.__ab = async (scene, on, settle, measure) => {
  const b = window.bologna, [, at, , to, speed] = scene, d = (b.diag ||= {});
  [d.occlusion, d.scans, d.crowd] = on;
  let gone = 0, going = true, queries = 0, skipped = 0, n = 0, record = false, last = performance.now();
  const L = to ? Math.hypot(to[0] - at[0], to[1] - at[1]) : 0, yaw = to ? Math.atan2(-(to[0] - at[0]), -(to[1] - at[1])) : at[2];
  b.placePlayer(at[0], at[1], yaw);
  const tick = now => { if (!going) return; const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    if (to) { gone = (gone + speed * dt) % L; b.placePlayer(at[0] + (to[0] - at[0]) * gone / L, at[1] + (to[1] - at[1]) * gone / L, yaw); }
    if (record) { queries += b.occlusion.stats.queries; skipped += b.occlusion.stats.skipped; n++; }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  await new Promise(r => setTimeout(r, settle));
  b.perf.clear(); record = true;
  await new Promise(r => setTimeout(r, measure));
  record = false; going = false;
  const x = b.perf.export(), c = name => x.columns.indexOf(name), rows = x.frames;
  const get = (f, name) => Array.isArray(f) ? f[c(name)] : f[name];
  const dts = rows.map(f => get(f, 'dt')).filter(v => v > 0).sort((a, z) => a - z), sum = dts.reduce((a, v) => a + v, 0);
  const layers = {};
  for (const s of b.perf.summary().topLayers) layers[s.name] = s.avgMs;
  const mean = name => { const v = rows.map(f => get(f, name)).filter(Number.isFinite); return v.length ? v.reduce((a, q) => a + q, 0) / v.length : null; };
  return { frames: dts.length, fps: 1000 * dts.length / sum, p95: dts[Math.floor(dts.length * .95)], p99: dts[Math.floor(dts.length * .99)], cpu: Object.values(layers).reduce((a, v) => a + v, 0),
    people: layers.people || 0, cull: layers._cull || 0, breach: layers._breach || 0, render: layers._render || 0, calls: mean('calls'), gpu: mean('gpu'), queries: queries / Math.max(1, n), skipped: skipped / Math.max(1, n), peopleOnStreet: mean('people') };
};
window.__diff = async (a, z) => {
  const read = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; };
  const p = await read(a), q = await read(z); let n = 0;
  for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 6) n++;
  return n;
};`;

const median = v => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 : null; };
const result = { when: new Date().toISOString(), uncapped: !!process.env.UNCAPPED, rounds: ROUNDS, scenes: {} };
try {
  let ws = null;
  for (let i = 0; i < 100 && !ws; i++) { await sleep(200); ws = await fetch(`http://127.0.0.1:${debug}/json/version`).then(r => r.json()).then(j => j.webSocketDebuggerUrl).catch(() => null); }
  if (!ws) throw new Error('Chrome did not answer');
  sock = new WebSocket(ws); await new Promise(r => sock.onopen = r);
  const page = await talk(sock, { url: `http://127.0.0.1:${port}/play/?modo=prova&trace&dynres=0&guidafluida=1` });
  await page.until('!!window.bologna && window.bologna.farReady && window.bologna.bootDone !== false', 180000);
  await page.evaluate(inPage);
  await page.evaluate(`(() => { const b = bologna, R = b.renderer; R.setPixelRatio(1080.5 / innerHeight); dispatchEvent(new Event('resize')); R.setPixelRatio(1080.5 / innerHeight); b.density = 3; b.trafficDensity = 3; })()`);
  for (const scene of SCENES) {
    const [name, at, hour] = scene;
    await page.evaluate(`(() => { const b = bologna; b.weather?.set?.('clear'); b.setTime(${hour}); b.placePlayer(${at.join()}); })()`);
    await sleep(WARM);
    const runs = Object.fromEntries(Object.keys(CONFIGS).map(k => [k, []])), keys = Object.keys(CONFIGS);
    for (let r = 0; r < ROUNDS; r++) for (let i = 0; i < keys.length; i++) {
      const k = keys[(i + r) % keys.length];
      await page.evaluate(`bologna.setTime(${hour})`);
      runs[k].push(await page.evaluate(`__ab(${JSON.stringify(scene)}, ${JSON.stringify(CONFIGS[k])}, ${SETTLE}, ${MEASURE})`));
    }
    // paused, from the same place: the picture and what is left out, old against new
    await page.evaluate(`(() => { const b = bologna; b.placePlayer(${at.join()}); b.setTime(${hour}); })()`); await sleep(2000);
    await page.evaluate('bologna.paused = true');
    const take = async on => {
      await page.evaluate(`(() => { const d = bologna.diag; [d.occlusion, d.scans, d.crowd] = ${JSON.stringify(on)}; })()`); await sleep(2000);
      const picture = (await page.send('Page.captureScreenshot', { format: 'png' })).data;
      const sets = await page.evaluate(`(() => { const off = []; bologna.scene.traverse(o => { if (o.userData.farOff) off.push(o.id); }); return { farOff: off.sort((a, b) => a - b).join(), skipped: bologna.occlusion.stats.skipped }; })()`);
      return { picture, sets };
    };
    const a = await take(CONFIGS.vecchio), b = await take(CONFIGS.nuovo), c = await take(CONFIGS.vecchio);
    const same = { pixelsOldNew: await page.evaluate(`__diff('${a.picture}', '${b.picture}')`), pixelsOldOld: await page.evaluate(`__diff('${a.picture}', '${c.picture}')`),
      sameFarOff: a.sets.farOff === b.sets.farOff, skipped: [a.sets.skipped, b.sets.skipped] };
    if (same.pixelsOldNew > same.pixelsOldOld) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out.replace(/\.json$/, `-${name}-vecchio.png`), Buffer.from(a.picture, 'base64')); writeFileSync(out.replace(/\.json$/, `-${name}-nuovo.png`), Buffer.from(b.picture, 'base64')); }
    await page.evaluate('bologna.paused = false');
    const table = Object.fromEntries(keys.map(k => [k, Object.fromEntries(Object.keys(runs[k][0]).map(m => [m, median(runs[k].map(x => x[m]))]))]));
    result.scenes[name] = { same, table, runs };
    mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(result, null, 1));
    console.log(`\n=== ${name} (mediane di ${ROUNDS} giri)`);
    console.table(Object.fromEntries(keys.map(k => [k, Object.fromEntries(['fps', 'p95', 'cpu', 'people', 'cull', 'breach', 'render', 'calls', 'queries', 'skipped', 'peopleOnStreet'].map(m => [m, table[k][m] === null ? '-' : +table[k][m].toFixed(2)]))])));
    console.log(`immagine ferma: pixel diversi vecchio/nuovo ${same.pixelsOldNew} (vecchio/vecchio ${same.pixelsOldOld}); lontani tolti uguali: ${same.sameFarOff}; nascosti ${same.skipped.join(' / ')}`);
  }
  if (page.errors.length) console.log('errori nella pagina:\n' + page.errors.slice(0, 20).join('\n'));
  console.log('\n' + out);
} finally { stop(); }
