// node test/stream-life.mjs — streaming tiles offline (Node, no browser): layers/stream.js + lib/tiles.js with real THREE from vendor.
import { registerHooks } from 'node:module';
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: new URL('../vendor/three.module.js', import.meta.url).href, shortCircuit: true } : next(name, context) });
const THREE = await import('three');
const { add } = await import('../layers/stream.js');
const { Tiles } = await import('../lib/tiles.js');

// Timers: keep the worker-pool idle timers and Tiles retry timers under control (no real waiting, no 15 s hang).
const realSetTimeout = globalThis.setTimeout.bind(globalThis), realClearTimeout = globalThis.clearTimeout.bind(globalThis), realSetImmediate = setImmediate;
const longTimers = [];
globalThis.setTimeout = (fn, ms, ...a) => { if (ms >= 1000) { const h = { fn, ms, live: true }; longTimers.push(h); return h; } return realSetTimeout(fn, ms, ...a); };
globalThis.clearTimeout = h => { if (h && typeof h === 'object' && 'live' in h) { h.live = false; return; } realClearTimeout(h); };
const tick = () => new Promise(r => realSetImmediate(r));
const flush = async (n = 5) => { for (let i = 0; i < n; i++) await tick(); };
const realNow = performance.now.bind(performance); let nowOffset = 0; performance.now = () => realNow() + nowOffset;

// Fake Worker for the far-city worker path (WorkerPool protocol: postMessage {id, task, data} -> onmessage {data:{id, ok, result}}).
let workerHandler = null;
class FakeWorker {
  constructor() { this.onmessage = null; this.onerror = null; this.terminated = false; }
  postMessage(msg) { realSetImmediate(() => { if (this.terminated) return; try { workerHandler?.(msg, data => { if (!this.terminated) this.onmessage?.({ data }); }); } catch (e) { this.onerror?.({ message: e.message, preventDefault() {} }); } }); }
  terminate() { this.terminated = true; }
}

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const test = async (name, fn) => { try { await fn(); } catch (e) { failed++; console.log(`NO   ${name}: eccezione ${e?.message || e}`); } };

const DEFAULT_FILES = ['-2_-2', '-2_-1', '-1_-2', '-1_-1', '-2_0', '-1_0', '0_-2', '0_-1', '0_0', '0_1', '1_1', '1_2', '2_1', '2_2'];
function makeCtx(opts = {}) {
  const x = opts.x ?? 100, z = opts.z ?? 100;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .2, 20000);
  camera.position.set(x, 1.7, z); camera.lookAt(x, 1.7, z + 100); camera.updateMatrixWorld();
  const marks = [], files = new Set(opts.files ?? DEFAULT_FILES);
  const gfx = { vd: opts.vd ?? 330, factor: opts.factor ?? 0.62, viewDistance() { return this.vd * this.factor; }, maxViewDistance() { return this.vd; }, isOpen: () => false };
  const ctx = {
    scene, camera, mode: 'walk', focus: new THREE.Vector3(x, 0, z),
    geo: { adds: [], add(b, s, t) { ctx.geo.adds.push(s?.[0] ?? '?'); }, height: () => 0 },
    city: { files }, perf: { mark(type, data) { marks.push({ type, ...(data || {}) }); } }, marks,
    loadTimes: {}, farReady: false, busy: false, gfx,
    json: async name => {
      if (name === 'far') {
        if (opts.farReject) throw new Error('far json down');
        const d = {}; for (const f of files) { const [a, b] = f.split('_').map(Number); for (const i of [2 * a, 2 * a + 1]) for (const j of [2 * b, 2 * b + 1]) d[`${i},${j}`] = { n: 1 }; }
        return d;
      }
      const [a, b] = name.slice(2).split('_').map(Number), d = {};
      for (const i of [2 * a, 2 * a + 1]) for (const j of [2 * b, 2 * b + 1]) d[`${i},${j}`] = { b: [], s: [`${i},${j}`], a: [], t: [], id: `${i},${j}` };
      return d;
    },
    detail: opts.detail ?? [], far: opts.far ?? [],
  };
  ctx.tiles = new Tiles(ctx);
  return ctx;
}
function tri() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); return g; }
function triIndexed() { const g = tri(); g.setIndex([0, 1, 2]); return g; }
function simpleFar() { const f = function* (d, g) { g.add(new THREE.Mesh(triIndexed(), new THREE.MeshBasicMaterial())); yield; }; return f; }
async function boot(ctx) { ctx._update = await add(ctx); await flush(4); }
async function drive(ctx, n = 6, dt = 0.3) { for (let i = 0; i < n; i++) { ctx._update(dt); await flush(4); } }
const dropMarks = (ctx, k) => ctx.marks.filter(m => m.type === 'tile-drop' && m.tile === k);
const failMarks = (ctx, k) => ctx.marks.filter(m => m.type === 'tile-build-fail' && m.tile === k);
const buildStarts = (ctx, k) => ctx.marks.filter(m => m.type === 'tile-build-start' && m.tile === k).length;
const meshesWithGeo = (scene, geom) => { let n = 0; scene.traverse(o => { if (o.geometry === geom) n++; }); return n; };

// ---- T1: a builder that throws must not reject add() and must clean its partial tile exactly once (+ backoff retry in play)
await test('T1 builder che lancia in avvio', async () => {
  const log = { off: 0 }, geoms = new Map();
  const detail = [function* (t, g, e) {
    const c = { dispose: 0 }, geom = tri(); geom.addEventListener('dispose', () => c.dispose++); geoms.set(t.id, { geom, c });
    g.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial()));
    const off = e.off; e.off = () => { log.off++; off?.(); };
    yield;
    if (t.id === '0,0') throw new Error('builder boom');
  }];
  const ctx = makeCtx({ detail });
  let err = null; try { await boot(ctx); } catch (e) { err = e; }
  check('T1a add() non rifiuta con builder che lancia', !err, err?.message || '');
  if (err) return;
  await drive(ctx, 4);
  const e = ctx.nearTiles.get('0,0');
  check('T1b il tile fallito non resta attivo né pronto', !(e && e.ready) && ctx.tileLife?.active('0,0') === false);
  check('T1c mark tile-build-fail con tile', failMarks(ctx, '0,0').length === 1, `n=${failMarks(ctx, '0,0').length}`);
  check('T1d e.off chiamato una sola volta', log.off === 1, `off=${log.off}`);
  const gg = geoms.get('0,0');
  check('T1e geometria del tile fallito disposta una volta e rimossa dalla scena', !!gg && gg.c.dispose === 1 && meshesWithGeo(ctx.scene, gg.geom) === 0, `disp=${gg?.c.dispose} mesh=${gg ? meshesWithGeo(ctx.scene, gg.geom) : '-'}`);
  check('T1f coda dispose vuota dopo qualche frame', ctx.tileLife?.counters().disposePending === 0, `pending=${ctx.tileLife?.counters().disposePending}`);
  const others = ['-1,0', '0,-1', '-1,-1'].filter(k => ctx.nearTiles.get(k)?.ready);
  check('T1g gli altri tile sono pronti', others.length === 3, others.join(' '));
});

await test('T1b errore in gioco: nessuna eccezione, backoff e retry', async () => {
  let fail = false, attempts = 0, offs = 0; const c = { dispose: 0 };
  const detail = [function* (t, g, e) {
    const mine = t.id === '4,4'; const geom = tri(); if (mine) geom.addEventListener('dispose', () => c.dispose++);
    g.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial()));
    const off = e.off; e.off = () => { if (mine) offs++; off?.(); };
    if (mine) attempts++;
    yield;
    if (fail && t.id === '4,4') throw new Error('play boom');
  }];
  const ctx = makeCtx({ detail });
  await boot(ctx); await drive(ctx, 2);
  fail = true; ctx.focus.set(2100, 0, 2100); // tile 4,4 (file 2_2)
  let threw = 0;
  for (let i = 0; i < 6; i++) { try { ctx._update(.3); } catch (e) { threw++; } await flush(3); }
  check('T1b-1 update non lancia eccezioni', threw === 0, `threw=${threw}`);
  check('T1b-2 tile 4,4 fallito una volta, mark tile-build-fail', attempts === 1 && failMarks(ctx, '4,4').length === 1, `attempts=${attempts} marks=${failMarks(ctx, '4,4').length}`);
  check('T1b-3 off una volta, geometria disposta una volta', offs === 1 && c.dispose === 1, `off=${offs} disp=${c.dispose}`);
  check('T1b-4 il tile non è attivo', ctx.tileLife?.active('4,4') === false);
  // within backoff (1 s) a new plan does not retry
  fail = false; nowOffset += 500; await drive(ctx, 4); // 1.2 s simulated? plan every .3 -> ~0.9 s elapsed in test time, backoff is 1 s real
  const early = attempts;
  nowOffset += 2000; await drive(ctx, 6);
  check('T1b-5 dopo il backoff il tile viene ricostruito e attivato', attempts >= 2 && ctx.nearTiles.get('4,4')?.ready === true && ctx.tileLife?.active('4,4') === true, `attempts ${early}->${attempts} ready=${ctx.nearTiles.get('4,4')?.ready}`);
  check('T1b-6 nessun nuovo tile-build-fail dopo il successo', failMarks(ctx, '4,4').length === 1);
});

// ---- T2: drop sync + tileLife + budgeted dispose queue + shared resources
await test('T2 drop, tileLife, risorse condivise', async () => {
  const rec = new Map(), events = [];
  const detail = [function* (t, g, e) {
    const r = { geom: 0, inst: 0, shared: 0, owned: 0, mat: 0 }; rec.set(t.id, r);
    const own = tri(); own.addEventListener('dispose', () => r.geom++);
    const mat = new THREE.MeshBasicMaterial(); mat.addEventListener('dispose', () => r.mat++);
    g.add(new THREE.Mesh(own, mat));
    const sharedGeo = tri(); sharedGeo.addEventListener('dispose', () => r.shared++);
    const inst = new THREE.InstancedMesh(sharedGeo, mat, 1); inst.dispose = () => { r.inst++; }; g.add(inst);
    const ownedGeo = tri(); ownedGeo.addEventListener('dispose', () => r.owned++);
    const inst2 = new THREE.InstancedMesh(ownedGeo, mat, 1); inst2.userData.owned = true; inst2.dispose = () => { r.inst++; }; g.add(inst2);
    const off = e.off; e.off = () => { r.off = (r.off || 0) + 1; off?.(); };
    yield;
  }];
  const ctx = makeCtx({ detail, far: [simpleFar()] });
  await boot(ctx); await drive(ctx, 3);
  check('T2a tileLife esposto con active/on/counters', !!ctx.tileLife && typeof ctx.tileLife.active === 'function' && typeof ctx.tileLife.on === 'function' && typeof ctx.tileLife.counters === 'function');
  if (!ctx.tileLife) return;
  ctx.tileLife.on((k, active, reason) => events.push([k, active, reason]));
  check('T2b tile del boot attivi e contati', ctx.tileLife.active('0,0') === true && ctx.tileLife.counters().ready >= 4 && ctx.tileLife.counters().near === ctx.nearTiles.size, JSON.stringify(ctx.tileLife.counters()));
  const before = events.length;
  ctx.focus.set(2100, 0, 2100); nowOffset += 0; ctx._update(.3); await flush(8);
  const left = ['0,0', '-1,0', '0,-1', '-1,-1'];
  const ev = events.slice(before);
  check('T2c ogni tile perso emette (k,false,range) una volta', left.every(k => ev.filter(e => e[0] === k && e[1] === false && e[2] === 'range').length === 1), JSON.stringify(ev));
  check('T2d mark tile-drop con reason=range', left.every(k => dropMarks(ctx, k).some(m => m.reason === 'range')), left.map(k => JSON.stringify(dropMarks(ctx, k))).join(' '));
  check('T2e far visibile subito per i tile persi', left.every(k => ctx.farTiles.get(k)?.visible === true), left.map(k => `${k}:${ctx.farTiles.get(k)?.visible}`).join(' '));
  check('T2f off una volta per tile e nessun tile vecchio in scena', left.every(k => rec.get(k).off === 1) && left.every(k => !ctx.nearTiles.has(k)), left.map(k => `${k}:${rec.get(k).off}`).join(' '));
  await drive(ctx, 3);
  check('T2g geometrie proprie disposte una volta; condivisa InstancedMesh non disposta; materiali mai', left.every(k => rec.get(k).geom === 1 && rec.get(k).owned === 1 && rec.get(k).shared === 0 && rec.get(k).inst === 2 && rec.get(k).mat === 0), JSON.stringify(left.map(k => rec.get(k))));
  check('T2h mark tile-build-start/end per il nuovo tile', buildStarts(ctx, '4,4') === 1 && ctx.tileLife.active('4,4') === true);
  // listener isolation + unsubscribe
  let got = 0; const un = ctx.tileLife.on(() => { throw new Error('listener boom'); });
  const un2 = ctx.tileLife.on(() => { got++; });
  ctx.focus.set(100, 0, 100); await drive(ctx, 3);
  check('T2i listener che lancia isolato, gli altri ricevono gli eventi', got > 0, `got=${got}`);
  un(); un2();
});

await test('T2b budget 2 ms/frame e backlog limitato con dispose lenti', async () => {
  const slow = new Map();
  const detail = [function* (t, g, e) {
    const c = { n: 0 }, geom = tri();
    geom.dispose = function () { const t0 = realNow(); while (realNow() - t0 < 3); c.n++; };
    slow.set(t.id, c); g.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial()));
    yield;
  }];
  const ctx = makeCtx({ detail, far: [simpleFar()] });
  await boot(ctx); await drive(ctx, 2);
  if (!ctx.tileLife) { check('T2b tileLife assente', false); return; }
  const was = ctx.tileLife.counters().ready;
  ctx.focus.set(2100, 0, 2100); ctx._update(.3); // one plan drops 4 ready tiles, drain disposes at most ~1 group (3 ms > 2 ms budget)
  const c1 = ctx.tileLife.counters();
  check('T2b-1 detach sincrono: nessun tile vecchio in near/scena, far acceso', !ctx.nearTiles.has('0,0') && ctx.farTiles.get('0,0')?.visible === true && slow.get('0,0').n + slow.get('-1,0').n + slow.get('0,-1').n + slow.get('-1,-1').n <= 1, `disposed=${['0,0', '-1,0', '0,-1', '-1,-1'].map(k => slow.get(k).n)}`);
  check('T2b-2 coda dispose differita: pending > 0 dopo il frame di drop e <= 8', c1.disposePending > 0 && c1.disposePending <= 8, `pending=${c1.disposePending} was=${was}`);
  let prev = c1.disposePending, maxPending = prev, okMono = true;
  for (let i = 0; i < 10 && ctx.tileLife.counters().disposePending > 0; i++) { ctx._update(.3); const p = ctx.tileLife.counters().disposePending; if (p > prev) okMono = false; prev = p; maxPending = Math.max(maxPending, p); await flush(2); }
  check('T2b-3 la coda si svuota nei frame successivi senza superare il backlog 8', prev === 0 && okMono && maxPending <= 8, `final=${prev} max=${maxPending}`);
  const tot = ['0,0', '-1,0', '0,-1', '-1,-1'].reduce((a, k) => a + slow.get(k).n, 0);
  check('T2b-4 ogni geometria disposta esattamente una volta', tot === 4, `tot=${tot}`);
});

// ---- T3: teleport/cancel during a build: cleanup once, never scene.add of the obsolete tile
await test('T3 annullamento in corso di build (teleport mappa)', async () => {
  const rec = new Map();
  const detail = [function* (t, g, e) {
    const r = { off: 0, disp: 0 }; rec.set(t.id, r);
    const geom = tri(); geom.addEventListener('dispose', () => r.disp++); r.geom = geom; g.add(new THREE.Mesh(geom, new THREE.MeshBasicMaterial()));
    const off = e.off; e.off = () => { r.off++; off?.(); };
    for (let i = 0; i < 400; i++) { const t0 = realNow(); while (realNow() - t0 < 0.02); } // ~8 ms before the first yield: the 5 ms slice ends with the tile pending
    yield;
    for (let i = 0; i < 100; i++) { const t0 = realNow(); while (realNow() - t0 < 0.02); }
    yield;
  }];
  const ctx = makeCtx({ detail, x: 100, z: 100 });
  await boot(ctx); await drive(ctx, 2); // boot completes all tiles (loop waits)
  ctx.focus.set(2100, 0, 2100); ctx._update(.3); await flush(3); ctx._update(.3); await flush(2); // first plan loads file 2_2, second starts building 4,4 (slow: yields after ~8 ms, slice is 5 ms)
  const inFlight = ['4,4', '5,4', '4,5', '5,5'].filter(k => ctx.nearTiles.has(k) && !ctx.nearTiles.get(k)?.ready);
  ctx.focus.set(-100, 0, 100); // jump away while pending
  for (let i = 0; i < 12; i++) { ctx._update(.3); await flush(3); }
  check('T3a c\'erano build in corso da annullare', inFlight.length > 0, inFlight.join(' '));
  check('T3b i tile obsoleti non sono mai diventati pronti né emessi come attivi', inFlight.every(k => !ctx.nearTiles.get(k)?.ready) && inFlight.every(k => !ctx.marks.some(m => m.type === 'tile-arrive' && m.tile === k)));
  check('T3c cleanup una volta per tile annullato (off e dispose)', inFlight.every(k => (rec.get(k)?.off || 0) === 1 && rec.get(k)?.disp === 1), JSON.stringify(inFlight.map(k => ({ k, off: rec.get(k)?.off, disp: rec.get(k)?.disp }))));
  check('T3d nessuna mesh dei tile annullati rimasta in scena', inFlight.every(k => meshesWithGeo(ctx.scene, rec.get(k)?.geom) === 0));
  check('T3e i tile della nuova zona sono pronti', ctx.nearTiles.get('0,0')?.ready === true || ctx.nearTiles.get('-1,0')?.ready === true, [...ctx.nearTiles.keys()].join(' '));
});

// ---- T4: worker/far path defensive
const farCalls = { build: 0, fallback: 0 };
function farWorkerBuilder() {
  function* gen(d, g) { farCalls.fallback++; g.add(new THREE.Mesh(triIndexed(), new THREE.MeshBasicMaterial())); yield; }
  gen.worker = 'test-far'; gen.payload = d => ({ n: d?.n ?? 0 }); gen.build = q => { farCalls.build++; return new THREE.Mesh(triIndexed(), new THREE.MeshBasicMaterial()); };
  return gen;
}
globalThis.Worker = FakeWorker;
await test('T4 worker parziale/risposta tardiva/forma inattesa (fallback main-thread)', async () => {
  farCalls.build = 0; farCalls.fallback = 0; const late = [];
  workerHandler = (msg, respond) => {
    const tiles = msg.data.tiles, res = [];
    for (let i = 0; i < tiles.length; i += 2) res.push({ k: tiles[i].k, q: { n: tiles[i].n } });
    res.push({ k: '99,99', q: { n: 0 } }, null); // unexpected key + null entry
    respond({ id: msg.id, ok: true, result: res });
    const miss = tiles.find((t, i) => i % 2 === 1); if (miss) late.push(() => respond({ id: msg.id, ok: true, result: [{ k: miss.k, q: { n: miss.n } }] }));
  };
  const ctx = makeCtx({ far: [farWorkerBuilder()] });
  let err = null; try { await boot(ctx); await drive(ctx, 10); } catch (e) { err = e; }
  check('T4a nessuna eccezione con risposta parziale/forma inattesa', !err, err?.message || '');
  check('T4b tutti i tile far costruiti (worker + fallback), farReady', (ctx.farTiles?.size ?? 0) > 0 && ctx.farReady === true, `far=${ctx.farTiles?.size} ready=${ctx.farReady}`);
  const total = farCalls.build + farCalls.fallback, expectTiles = ctx.farTiles?.size ?? 0;
  check('T4c i tile senza risposta usano il generatore main-thread', farCalls.fallback > 0 && total === expectTiles, `build=${farCalls.build} fallback=${farCalls.fallback} far=${expectTiles}`);
  const nBefore = ctx.farTiles.size; let lateErr = null;
  try { for (const f of late) f(); await flush(5); } catch (e) { lateErr = e; }
  check('T4d risposte tardive ignorate senza errori né duplicati', !lateErr && ctx.farTiles.size === nBefore, lateErr?.message || `far=${ctx.farTiles.size}`);
  check('T4e tile far aggiunti in scena una volta sola e nascosti se near pronto', new Set(ctx.scene.children.filter(o => o.isGroup && o.userData.k).map(o => o.userData.k)).size === nBefore, `groups=${new Set(ctx.scene.children.filter(o => o.isGroup && o.userData.k).map(o => o.userData.k)).size} far=${nBefore}`);
});

await test('T4b worker fallito e risultato non-array', async () => {
  farCalls.build = 0; farCalls.fallback = 0;
  let mode = 'reject';
  workerHandler = (msg, respond) => { if (mode === 'reject') respond({ id: msg.id, ok: false, error: 'worker ko' }); else respond({ id: msg.id, ok: true, result: { weird: true } }); };
  const ctx = makeCtx({ far: [farWorkerBuilder()] });
  let err = null; try { await boot(ctx); await drive(ctx, 10); } catch (e) { err = e; }
  check('T4b-1 worker che rifiuta: nessuna eccezione, fallback completo, farReady', !err && ctx.farReady === true && (ctx.farTiles?.size ?? 0) > 0 && farCalls.fallback === ctx.farTiles.size, `${err?.message || ''} fallback=${farCalls.fallback} far=${ctx.farTiles?.size}`);
  farCalls.build = 0; farCalls.fallback = 0; mode = 'weird';
  const ctx2 = makeCtx({ far: [farWorkerBuilder()] });
  let err2 = null; try { await boot(ctx2); await drive(ctx2, 10); } catch (e) { err2 = e; }
  check('T4b-2 risultato non-array: fallback completo senza eccezioni', !err2 && ctx2.farReady === true && farCalls.fallback === (ctx2.farTiles?.size ?? 0) && farCalls.fallback > 0, `${err2?.message || ''} fallback=${farCalls.fallback} far=${ctx2.farTiles?.size}`);
});

await test('T4c far che lancia o json far rifiutata: farReady comunque garantito', async () => {
  const bad = function* () { throw new Error('far boom'); };
  const ctx = makeCtx({ far: [bad] });
  let err = null, threw = 0;
  try { await boot(ctx); for (let i = 0; i < 8; i++) { try { ctx._update(.3); } catch (e) { threw++; } await flush(3); } } catch (e) { err = e; }
  check('T4c-1 generatore far che lancia: update non lancia e farReady diventa true', !err && threw === 0 && ctx.farReady === true, `err=${err?.message || ''} threw=${threw} ready=${ctx.farReady}`);
  const ctx2 = makeCtx({ far: [], farReject: true });
  let err2 = null; try { await boot(ctx2); await drive(ctx2, 4); } catch (e) { err2 = e; }
  check('T4c-2 json far rifiutata: nessuna eccezione e farReady true', !err2 && ctx2.farReady === true, `${err2?.message || ''} ready=${ctx2.farReady}`);
});
delete globalThis.Worker;

// ---- T5: border jitter, range drop/rebuild, view change
await test('T5 isteresi keep, jitter sul bordo, drop range e rebuild', async () => {
  const events = [];
  const detail = [function* (t, g, e) { g.add(new THREE.Mesh(tri(), new THREE.MeshBasicMaterial())); yield; }];
  const ctx = makeCtx({ detail, far: [simpleFar()], x: 295, z: 100 });
  await boot(ctx); await drive(ctx, 2);
  if (!ctx.tileLife) { check('T5 tileLife assente', false); return; }
  ctx.tileLife.on((k, active, reason) => events.push([k, active, reason]));
  ctx.focus.set(296, 0, 100); await drive(ctx, 3); // tile 1,0 at distance 204 enters (r = 330 * .62 = 204.6)
  check('T5a il tile 1,0 entra una volta quando la distanza scende sotto r', ctx.nearTiles.get('1,0')?.ready === true && buildStarts(ctx, '1,0') === 1, `ready=${ctx.nearTiles.get('1,0')?.ready} starts=${buildStarts(ctx, '1,0')}`);
  for (let i = 0; i < 12; i++) { ctx.focus.set(i % 2 ? 290 : 300, 0, 100); await drive(ctx, 1, .3); } // across r (295..300 < 204.6? distance 200..205): no drop while inside keep (464.6)
  check('T5b jitter attorno a r: nessun drop e nessun rebuild', dropMarks(ctx, '1,0').length === 0 && buildStarts(ctx, '1,0') === 1, `drops=${dropMarks(ctx, '1,0').length} starts=${buildStarts(ctx, '1,0')}`);
  ctx.focus.set(-100, 0, 100); await drive(ctx, 3); // tile 1,0 now 600 m > keep 464.6 -> one drop with reason range
  check('T5c oltre keep: un solo drop con reason=range e deattivazione', dropMarks(ctx, '1,0').length === 1 && dropMarks(ctx, '1,0')[0].reason === 'range' && events.filter(e => e[0] === '1,0' && e[1] === false && e[2] === 'range').length === 1, JSON.stringify(dropMarks(ctx, '1,0')));
  check('T5d far del tile 1,0 riacceso dopo il drop', ctx.farTiles.get('1,0')?.visible === true, `far=${ctx.farTiles.get('1,0')?.visible}`);
  ctx.focus.set(296, 0, 100); await drive(ctx, 4);
  check('T5e rientro in r: ricostruito una volta, attivato', buildStarts(ctx, '1,0') === 2 && ctx.nearTiles.get('1,0')?.ready === true && events.filter(e => e[0] === '1,0' && e[1] === true && e[2] === 'ready').length === 2, `starts=${buildStarts(ctx, '1,0')} events=${JSON.stringify(events.filter(e => e[0] === '1,0'))}`);
});

await test('T5b cambio distanza visuale: drop immediato reason=view, far acceso stesso frame', async () => {
  const events = [];
  const detail = [function* (t, g, e) { g.add(new THREE.Mesh(tri(), new THREE.MeshBasicMaterial())); yield; }];
  const ctx = makeCtx({ detail, far: [simpleFar()], x: 300, z: 100 });
  await boot(ctx); await drive(ctx, 2);
  if (!ctx.tileLife) { check('T5b tileLife assente', false); return; }
  ctx.tileLife.on((k, active, reason) => events.push([k, active, reason]));
  check('T5b-1 con vd 330 il tile 1,0 (200 m) è pronto', ctx.nearTiles.get('1,0')?.ready === true);
  ctx.gfx.vd = 200; // r = 124: tile 1,0 at 200 m must drop at once, tile 0,0 at 0 stays
  ctx._update(.3);
  check('T5b-2 drop immediato con reason=view', dropMarks(ctx, '1,0').length === 1 && dropMarks(ctx, '1,0')[0].reason === 'view' && events.some(e => e[0] === '1,0' && e[1] === false && e[2] === 'view'), JSON.stringify(dropMarks(ctx, '1,0')));
  check('T5b-3 far riacceso nello stesso frame, 0,0 resta attivo', ctx.farTiles.get('1,0')?.visible === true && ctx.tileLife.active('0,0') === true && ctx.scene.children.length >= 0);
  await drive(ctx, 3);
  check('T5b-4 nessuna ricostruzione mentre la distanza resta > r', buildStarts(ctx, '1,0') === 1, `starts=${buildStarts(ctx, '1,0')}`);
});

// ---- T6: Tiles.load idempotente (guardia subs.has)
await test('T6 Tiles.load doppio/retry senza geo.add duplicati', async () => {
  const added = [];
  const ctx = { city: { files: ['0_0'] }, geo: { add(b, s) { if (s[0] === '1,0' && !ctx._threw) { ctx._threw = true; throw new Error('geo boom'); } added.push(s[0]); } }, json: async () => ({ '0,0': { b: [], s: ['0,0'], a: [], t: [] }, '1,0': { b: [], s: ['1,0'], a: [], t: [] }, '0,1': { b: [], s: ['0,1'], a: [], t: [] }, '1,1': { b: [], s: ['1,1'], a: [], t: [] } }) };
  const T = new Tiles(ctx);
  const p1 = T.load('0_0'), p2 = T.load('0_0');
  check('T6a load concorrente restituisce la stessa promessa', p1 === p2);
  await p1;
  check('T6b primo tentativo parziale: aggiunge 0,0 e fallisce su 1,0', JSON.stringify(added) === JSON.stringify(['0,0']), JSON.stringify(added));
  const retry = longTimers.filter(h => h.live && h.ms === 3000).pop(); check('T6c retry programmato da Tiles.load', !!retry);
  if (retry) { retry.live = false; retry.fn(); }
  await T.load('0_0');
  const dup = added.filter(x => x === '0,0').length;
  check('T6d dopo il retry 0,0 non viene ri-registrato (nessun geo.add duplicato)', dup === 1 && added.length === 4 && added.includes('1,0') && added.includes('1,1') && T.subs.size === 4, JSON.stringify(added));
  check('T6e file segnato done dopo il retry', T.ready(0, 0) === true);
});

console.log(failed ? `\n${failed} controlli falliti` : '\ntutti i controlli superati');
process.exitCode = failed ? 1 : 0;
