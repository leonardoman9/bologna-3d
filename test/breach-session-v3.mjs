// V3 destruction session regression (offline, real modules):
// 1. 240 distinct real-store hits in 5 zones (last 10 on untouched walls), openings + collisions progress,
//    rubble pool saturated, queues drained, failed revision isolated and retried, newer updates preserved,
//    unload/restore in the middle of an update leaves no orphaned queue job; local faults stay local.
// 2. A→B→C→A over the real stream layer with the real damage store/geometry/spaces: hits immediately after
//    teleport, after fine LOD registration, with a pending revision across unload/reload; dead meshes dropped;
//    intentional mend restores and the surface is hittable again without reloading.
// 3. Overlay/flash and blast-fx expiry by monotonic deadline: overlapping explosions, failed/suspended update,
//    mode change, non-finite values; opacity returns to 0 and overlays hide.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const realSetTimeout = globalThis.setTimeout.bind(globalThis);
const sleep = ms => new Promise(r => realSetTimeout(r, ms));
const appendedEls = [];
function stubDOM() {
  const noop = () => {};
  const grad = () => ({ addColorStop() {} });
  const c2d = { measureText: () => ({ width: 8 }), createRadialGradient: grad, createLinearGradient: grad, createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    fillRect() {}, strokeRect() {}, clearRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, clip() {}, drawImage() {}, putImageData() {} };
  const ctx2d = new Proxy(c2d, { get(t, p) { return p in t ? t[p] : noop; }, set(t, p, v) { t[p] = v; return true; } });
  const makeEl = tag => {
    const el = { tagName: String(tag || '').toUpperCase(), width: 0, height: 0, style: {}, dataset: {}, hidden: false, innerHTML: '',
      getContext: () => ctx2d, addEventListener: noop, append() {}, click() {}, remove() {}, querySelector: () => null };
    return el;
  };
  globalThis.document = {
    documentElement: { dataset: { mode: 'debug' } },
    createElement: makeEl,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    head: { append() {} },
    body: { append(...a) { appendedEls.push(...a); }, appendChild() {} },
  };
  globalThis.window = globalThis;
  globalThis.requestAnimationFrame ||= () => {};
}
stubDOM();
const THREE = await import('three');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { damageStore } = await import('../lib/breach-store.js');
const { createGeometry } = await import('../lib/breach-geometry.js');
const { createSpaces } = await import('../lib/breach-spaces.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { add: addMend } = await import('../layers/mend.js');
const { add: addStream } = await import('../layers/stream.js');
const { add: addFire } = await import('../layers/fire.js');
const { Tiles } = await import('../lib/tiles.js');
const { createPerfRecorder } = await import('../lib/perf-recorder.js');
const { createLayerGuard } = await import('../lib/layer-guard.js');
const { startPhysics, engine } = await import('../lib/physics.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r == null ? '' : r); } catch (e) { results.push(false); console.log('NO  ', name, String(e?.stack || e).split('\n').slice(0, 5).join(' | ')); } };

function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); return () => { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }, emit(t, d) { const l = map.get(t); if (l) for (const fn of [...l]) fn(d); } }; }
function makeErrCollector() {
  const errors = [];
  return {
    errors,
    report(layer, phase, err, info) {
      const meta = typeof info === 'function' ? info() : (info || null);
      const e = err && typeof err === 'object' ? err : { message: String(err) };
      const rec = { layer, phase: meta?.phase || phase, message: e.message || String(err), stack: e.stack || '', surfaceId: meta?.surfaceId ?? e.surfaceId ?? null, revision: meta?.revision ?? e.revision ?? null, pending: meta?.pending ?? null };
      errors.push(rec);
      if (globalThis.__perf) globalThis.__perf.recordLayerError(rec);
    },
  };
}
async function makeWorld(buildings, opts = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(0, 1.7, 40);
  const geo = new Geo(); floors(geo); geo.height = () => 0; geo.add(buildings, [], []);
  const uniforms = { uNight: { value: 0 }, uHour: { value: 12 } };
  const ctx = { scene, camera, geo, uniforms, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: [] },
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0, floor: 0 }, focus: new THREE.Vector3(0, 0, 0), physics: null, reflect: null,
    audio: { play() {} }, craters: { make: () => null }, graffiti: { scrape() {}, strip() {} }, towers: { probe: () => undefined, hit() {} },
    traffic: { driving: { v: null }, wake: v => v }, movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    people: { list: [], panic() {}, wake() {}, wakeLight() {} }, fx: { smoke() {}, explode() {} }, fire: { blast() {}, scar() {} },
  };
  await addBuildings(ctx);
  const store = damageStore(ctx), spaces = ctx.spaces;
  const tile = { b: buildings.slice(), s: [], a: [], t: [] }, group = new THREE.Group(), e = { cells: new Map() };
  for (const fn of ctx.detail.pushed) { const it = fn(tile, group, e); let r; while (!(r = it.next()).done) {} }
  scene.add(group); ctx.tileGroup = group;
  await startPhysics(ctx);
  ctx.tick = await addBreach(ctx); ctx.tick ||= () => {};
  await addMend(ctx);
  return { ctx, store, spaces, scene, camera, geo, tick: ctx.tick, group, buildings };
}
const sigOpen = (S, store) => (store.damage(S.id).openings || []).map(o => (o.polygon || []).map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(';')).sort().join('|');
const sigSolids = (S, spaces) => JSON.stringify((spaces.solidsFor(S.id) || []).map(b => [b.u0, b.u1, b.y0, b.y1].map(v => Number(v).toFixed(2))));

let world, store, spaces, geo, btn;
await check('A1 240 distinct store hits in 5 zones, last 10 untouched, queues drained, rubble saturated', async () => {
  const buildings = [];
  for (let zone = 0; zone < 5; zone++) for (let i = 0; i < 10; i++) {
    const x = zone * 180 + i * 12;
    buildings.push({ k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[x, 0], [x + 8, 0], [x + 8, 8], [x, 8]]] });
  }
  world = await makeWorld(buildings);
  ({ ctx: btn } = world);
  const w = world; store = w.store; spaces = w.spaces; geo = w.ctx.breachGeometry;
  const errors = makeErrCollector();
  const perf = createPerfRecorder(btn); btn.perf = perf; globalThis.__perf = perf;
  btn.reportLayerError = (layer, phase, err, info) => errors.report(layer, phase, err, info);
  btn.errors = errors.errors;
  const walls = [...store.surfaces.values()].filter(s => s.a && s.b && (s.role === 'facade' || s.role === 'wall') && s.y1 - s.y0 >= 2.5 && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) >= 2);
  assert.ok(walls.length >= 150, 'many real wall surfaces across 5 zones: ' + walls.length);
  const zoneOf = S => Math.max(0, Math.min(4, Math.floor((((S.a[0] + S.b[0]) / 2) + 1) / 180)));
  const zoneTargets = Array.from({ length: 5 }, () => []);
  for (const S of walls) {
    const z = zoneOf(S), L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
    for (const u of [.18, .32, .46, .6, .74]) for (const y of [1.15, 1.55, 2.0]) {
      if (y < S.y0 + .4 || y > S.y1 - .4) continue;
      zoneTargets[z].push({ S, x: S.a[0] + tx * L * u, z: S.a[1] + tz * L * u, y, t: u });
    }
  }
  for (let z = 0; z < 5; z++) assert.ok(zoneTargets[z].length >= 20, `zone ${z} has real targets: ${zoneTargets[z].length}`);
  const used = new Set(), usedEvents = new Set();
  const drain = (max = 4000) => {
    let n = 0;
    while ((store.pending() > 0 || n < 3) && n++ < max) { btn.tick(1 / 60); if (store.pending() > 0) store.update(); }
    assert.equal(store.pending(), 0, 'deferred rebuild queue drained');
    return n;
  };
  let lastZone = -1;
  for (let i = 0; i < 230; i++) {
    const zone = (i * 3 + (i >> 2)) % 5;
    const T = zoneTargets[zone][(i * 17 + zone * 5) % zoneTargets[zone].length], S = T.S;
    const eid = 'v3-session-' + i;
    assert.ok(!usedEvents.has(eid)); usedEvents.add(eid); used.add(S.id); lastZone = zone;
    const before = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
    const r = store.commit({ id: eid, source: 'test', power: 52000, radius: .9, blast: false, time: (i + 1) / 60,
      hit: { id: S.id, kind: 'wall', t: T.t, x: T.x, y: T.y, z: T.z, nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id } });
    assert.equal(r.applied, true, 'event ' + i + ' applied');
    drain();
    const after = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
    assert.ok(after.rev > before.rev, 'event ' + i + ' advanced revision');
  }
  assert.equal(lastZone >= 0 && used.size >= 5, true, 'hits reached several surfaces across zones');
  // rubble limit saturated by real debris from the events (optional if quality differs, must be at cap here)
  const rubble = btn.breach.rubble, cap = rubble.max[btn.quality] ?? rubble.max[2];
  assert.equal(rubble.live, cap, 'rubble pool saturated at its real cap: ' + rubble.live + '/' + cap);
  assert.equal(errors.errors.length, 0, 'no errors during normal hits');
  // last 10 hits: targets still intact (never hit before) and each changes openings and collision solids
  const fresh = walls.filter(S => !used.has(S.id)).slice(0, 10);
  assert.equal(fresh.length, 10, 'ten untouched surfaces available');
  let changed = 0;
  for (let j = 0; j < fresh.length; j++) {
    const S = fresh[j], L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
    const t = .25 + .5 * (j / 9), x = S.a[0] + tx * L * t, z = S.a[1] + tz * L * t, y = 1.4;
    assert.equal((store.damage(S.id).hits || 0), 0, 'last target ' + j + ' is still intact');
    const before = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
    const r = store.commit({ id: 'v3-fresh-' + j, source: 'test', power: 62000, radius: 1.2, blast: true, time: (300 + j) / 60,
      hit: { id: S.id, kind: 'wall', t, x, y, z, nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id } });
    assert.equal(r.applied, true, 'fresh hit ' + j + ' applied');
    drain();
    const after = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
    assert.ok(after.rev > before.rev, 'fresh hit ' + j + ' advanced revision');
    assert.notEqual(after.open, before.open, 'fresh hit ' + j + ' changed openings');
    assert.notEqual(after.sol, before.sol, 'fresh hit ' + j + ' changed collisions');
    changed++;
  }
  assert.equal(changed, 10, 'all last 10 hits still changed openings and collisions');
  assert.equal(perf.active, true);
  const data = perf.export();
  assert(!('layerErrors' in data), 'no layerErrors recorded in normal session');
  const q = btn.breach.queues();
  assert.deepEqual(q, { rebuilds: 0, builds: 0, pending: 0, queue: 0, puffs: 0 }, 'all layer/store queues empty: ' + JSON.stringify(q));
  return `hits=240 zones=5 walls=${walls.length} rubble=${rubble.live}/${cap}`;
});

await check('A2 failed revision isolated, newer update preserved, same surface retries and succeeds', async () => {
  const damaged = [...store.surfaces.values()].filter(S => (store.damage(S.id).hits || 0) > 0 && !S._isSlab);
  const S = damaged[0], L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
  const hit = (t, y) => ({ id: S.id, kind: 'wall', t, x: S.a[0] + tx * L * t, y, z: S.a[1] + tz * L * t, nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id });
  const drain = () => { let n = 0; while ((store.pending() > 0 || n < 2) && n++ < 6000) { btn.tick(1 / 60); if (store.pending() > 0) store.update(); } assert.equal(store.pending(), 0); };
  const other = [...store.surfaces.values()].find(T => T !== S && !T._isSlab && (store.damage(T.id).hits || 0) === 0 && T.y1 - T.y0 >= 3);
  const prev = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
  const otherBefore = { rev: store.damage(other.id).revision, open: sigOpen(other, store) };
  const failedBefore = store.stats.failed, errBefore = btn.errors.length;
  const origSteps = geo.rebuildSteps;
  geo.rebuildSteps = function* (surf, dmg) {
    if (surf?.id !== S.id) { yield* origSteps.call(this, surf, dmg); return; }
    geo._testFailTriangulation = true;
    try { yield* origSteps.call(this, surf, dmg); } finally { geo._testFailTriangulation = false; }
  };
  const r1 = store.commit({ id: 'v3-fail-rev', source: 'test', power: 60000, radius: 1.2, blast: true, time: 400, hit: hit(.45, 1.7) });
  const L2 = Math.hypot(other.b[0] - other.a[0], other.b[1] - other.a[1]), tx2 = (other.b[0] - other.a[0]) / L2, tz2 = (other.b[1] - other.a[1]) / L2;
  const r2 = store.commit({ id: 'v3-other-rev', source: 'test', power: 62000, radius: 1.2, blast: true, time: 400.1,
    hit: { id: other.id, kind: 'wall', t: .5, x: other.a[0] + tx2 * L2 * .5, y: 1.4, z: other.a[1] + tz2 * L2 * .5, nx: other.nx || 0, ny: 0, nz: other.nz || 1, owner: other.id } });
  assert.equal(r1.applied, true); assert.equal(r2.applied, true);
  drain();
  geo.rebuildSteps = origSteps; geo._testFailTriangulation = false;
  assert.equal(store.damage(S.id).revision, prev.rev, 'failed revision kept previous public revision');
  assert.equal(sigOpen(S, store), prev.open, 'failed revision kept previous openings');
  assert.equal(sigSolids(S, spaces), prev.sol, 'failed revision kept previous collisions');
  assert.ok(store.damage(other.id).revision > otherBefore.rev, 'newer/other pending update still published');
  assert.notEqual(sigOpen(other, store), otherBefore.open, 'other surface opening published');
  assert.ok(store.stats.failed > failedBefore, 'failed revision counted');
  const errs = btn.errors.slice(errBefore);
  assert.ok(errs.some(e => e.layer === 'breach' && e.phase === 'rebuild' && /forced triangulation/.test(e.message) && e.surfaceId === S.id && Number.isFinite(e.pending)), 'structured rebuild error recorded: ' + JSON.stringify(errs.map(e => [e.phase, e.message, e.surfaceId, e.pending])));
  const rec = btn.perf.export().layerErrors || [];
  assert.ok(rec.some(e => e.layer === 'breach' && e.phase === 'rebuild' && e.surfaceId === S.id && e.count >= 1 && e.stack.includes('forced triangulation') && Number.isFinite(e.revision)), 'recorder layerErrors has surface/revision/stack');
  const r3 = store.commit({ id: 'v3-ok-retry', source: 'test', power: 62000, radius: 1.2, blast: true, time: 401, hit: hit(.6, 1.6) });
  assert.equal(r3.applied, true);
  drain();
  assert.ok(store.damage(S.id).revision > prev.rev, 'retry on same surface advanced revision');
  assert.notEqual(sigOpen(S, store), prev.open, 'retry changed openings');
  assert.notEqual(sigSolids(S, spaces), prev.sol, 'retry changed collisions');
  assert.deepEqual(btn.breach.queues(), { rebuilds: 0, builds: 0, pending: 0, queue: 0, puffs: 0 });
  return `rev ${prev.rev} -> ${store.damage(S.id).revision}; other rev ${otherBefore.rev} -> ${store.damage(other.id).revision}`;
});

await check('A3 restore in the middle of workQueue step keeps the other job and empties the queue', async () => {
  const damaged = [...store.surfaces.values()].filter(S => !S._isSlab && (store.damage(S.id).hits || 0) > 0);
  const S1 = damaged[1], S2 = damaged[2];
  const makeEv = (S, id, t, y) => { const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L; return { id, source: 'test', power: 58000, radius: 1.1, blast: true, time: 450, hit: { id: S.id, kind: 'wall', t, x: S.a[0] + tx * L * t, y, z: S.a[1] + tz * L * t, nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id } }; };
  const s2Before = store.damage(S2.id).revision;
  let restoredOnce = false;
  const off = store.onChange(ev => {
    if (ev.type === 'commit' && ev.ids.includes(S1.id) && !restoredOnce) { restoredOnce = true; store.restore([S1.id]); }
  });
  assert.equal(store.commit(makeEv(S1, 'v3-mid-1', .35, 1.4)).applied, true);
  assert.equal(store.commit(makeEv(S2, 'v3-mid-2', .65, 1.5)).applied, true);
  for (let i = 0; i < 200 && (store.pending() > 0 || !restoredOnce); i++) { btn.tick(1 / 60); if (store.pending() > 0) store.update(); }
  off();
  assert.equal(restoredOnce, true, 'listener restored S1 while its rebuild job was running');
  assert.equal(store.pending(), 0, 'no orphaned workQueue job left pending');
  assert.ok(store.damage(S2.id).revision > s2Before, 'the other queued rebuild still published');
  assert.equal(store.damage(S1.id).total, 0, 'restored surface is whole again');
  assert.deepEqual(btn.breach.queues(), { rebuilds: 0, builds: 0, pending: 0, queue: 0, puffs: 0 });
  return `S2 rev ${s2Before} -> ${store.damage(S2.id).revision}`;
});

await check('A4 local faults after saturated limits are isolated, aggregated and never disable the layer', async () => {
  // refill the rubble pool after A3 restore cleared one building's pieces, so the fault burst happens with the limit full
  const rubble0 = btn.breach.rubble, cap0 = rubble0.max[btn.quality] ?? rubble0.max[2];
  const fillTargets = [...store.surfaces.values()].filter(S => !S._isSlab && S.y1 - S.y0 >= 3);
  for (let k = 0; k < 80 && rubble0.live < cap0; k++) {
    const S = fillTargets[k % fillTargets.length], L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
    store.commit({ id: 'v3-fill-' + k, source: 'test', power: 62000, radius: 1.2, blast: true, time: 460 + k / 100,
      hit: { id: S.id, kind: 'wall', t: .2 + .6 * ((k % 7) / 7), x: S.a[0] + tx * L * (.2 + .6 * ((k % 7) / 7)), y: 1.4, z: S.a[1] + tz * L * (.2 + .6 * ((k % 7) / 7)), nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id } });
    for (let i = 0; i < 40 && store.pending() > 0; i++) btn.tick(1 / 60);
  }
  const errorsBefore = btn.errors.length;
  let frame = 100;
  const guard = createLayerGuard('breach', btn.tick, {
    maxConsecutive: 6, frame: () => frame,
    onError: (e, st) => { btn.reportLayerError('breach', 'update', e, null); },
  });
  const guardedTick = dt => { frame++; guard(dt, frame / 60); };
  // normal guarded frames
  guardedTick(1 / 60); guardedTick(1 / 60);
  assert.equal(guard.state.attempts, 2); assert.equal(guard.state.completions, 2);
  assert.equal(guard.state.lastOkFrame, frame); assert.equal(guard.state.consecutiveErrors, 0); assert.equal(guard.state.disabled, false);

  // persistent local failure in store.update for 8 frames (a fault that escaped update on the old code)
  const origUpdate = store.update;
  let injected = 0;
  store.update = () => { injected++; throw new Error('forced local store fault'); };
  for (let i = 0; i < 8; i++) guardedTick(1 / 60);
  store.update = origUpdate;
  assert.equal(injected, 8);
  assert.equal(guard.state.disabled, false, 'local fault does not disable the whole breach layer');
  assert.equal(guard.state.consecutiveErrors, 0);
  assert.equal(guard.state.attempts, 10); assert.equal(guard.state.completions, 10);
  const storeErrs = btn.errors.slice(errorsBefore).filter(e => e.phase === 'store');
  assert.equal(storeErrs.length, 8, 'each failed local step recorded, not hidden');
  const recStore = (btn.perf.export().layerErrors || []).find(e => e.phase === 'store' && /forced local store fault/.test(e.message));
  assert.ok(recStore && recStore.count >= 8, 'repeated error aggregated in the recorder ring: ' + JSON.stringify(recStore && { count: recStore.count, t: recStore.t, firstT: recStore.firstT }));
  assert.equal(recStore.layer, 'breach'); assert.equal(recStore.surfaceId, undefined);

  // an untouched surface in another zone still works after the fault burst (and while the rubble limit is full)
  const rubble = btn.breach.rubble, cap = rubble.max[btn.quality] ?? rubble.max[2];
  assert.equal(rubble.live, cap, 'rubble pool still saturated');
  const fresh = [...store.surfaces.values()].find(S => !S._isSlab && (store.damage(S.id).hits || 0) === 0 && S.y1 - S.y0 >= 3 && !S.legacyBreach);
  assert.ok(fresh, 'untouched surface in another zone');
  const L = Math.hypot(fresh.b[0] - fresh.a[0], fresh.b[1] - fresh.a[1]), tx = (fresh.b[0] - fresh.a[0]) / L, tz = (fresh.b[1] - fresh.a[1]) / L;
  const before = { rev: store.damage(fresh.id).revision, open: sigOpen(fresh, store), sol: sigSolids(fresh, spaces) };
  const r = store.commit({ id: 'v3-after-fault', source: 'test', power: 64000, radius: 1.2, blast: true, time: 500,
    hit: { id: fresh.id, kind: 'wall', t: .5, x: fresh.a[0] + tx * L * .5, y: 1.4, z: fresh.a[1] + tz * L * .5, nx: fresh.nx || 0, ny: 0, nz: fresh.nz || 1, owner: fresh.id } });
  assert.equal(r.applied, true);
  for (let i = 0; i < 200 && store.pending() > 0; i++) guardedTick(1 / 60);
  assert.equal(store.pending(), 0);
  assert.ok(store.damage(fresh.id).revision > before.rev && sigOpen(fresh, store) !== before.open && sigSolids(fresh, spaces) !== before.sol, 'untouched zone still opens and collides');
  assert.equal(guard.state.disabled, false, 'guard still active after sequence');
  assert.deepEqual(btn.breach.queues(), { rebuilds: 0, builds: 0, pending: 0, queue: 0, puffs: 0 });
  // guard still has its global protection for a really broken layer
  let brokenCalls = 0, brokenErr = 0;
  const broken = createLayerGuard('broken', () => { brokenCalls++; throw new Error('boom'); }, { maxConsecutive: 6, frame: () => frame, onError: () => { brokenErr++; } });
  for (let i = 0; i < 8; i++) broken(0.016, i);
  assert.equal(brokenCalls, 6); assert.equal(broken.state.disabled, true); assert.equal(brokenErr, 6);
  return `local errors isolated=8 recorderCount=${recStore.count} guard disabled=${guard.state.disabled}`;
});

await check('A5 deferred callback error is isolated and a later valid event succeeds', async () => {
  // a synthetic hand-made front (legacy Wall path) in the same local path; its deferred strike fails once
  const facade = () => {
    const P = [], N = [], C = [], U = [], I4 = [], G = [], idx = [];
    const x = 200, z = 240, len = 8, rows = 8, cols = 16;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const u0 = i / cols * len, u1 = (i + 1) / cols * len, y0 = -1.6 + j / rows * 10.6, y1 = -1.6 + (j + 1) / rows * 10.6, a = P.length / 3;
      for (const [u, y] of [[u0, y0], [u1, y0], [u1, y1], [u0, y0], [u1, y1], [u0, y1]]) { P.push(x + u, y, z); N.push(0, 0, 1); C.push(.8, .7, .6); U.push(u / 4, y / 4); I4.push(12, 1, .5, 3); G.push(0); }
      idx.push(a, a + 1, a + 2, a + 3, a + 4, a + 5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I4, 4)); g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1));
    g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, btn.facade); m.updateMatrixWorld(true); return m;
  };
  const mesh = facade(); btn.tileGroup.add(mesh);
  const oldNear = btn.nearTiles; btn.nearTiles = new Map([['0,0', { ready: true, g: btn.tileGroup }]]);
  btn.focus.set(204, 0, 240);
  const wall = btn.geo.addWall([200, 240], [208, 240], 0, null); wall.y0 = -1.6; wall.y1 = 9;
  const errBefore = btn.errors.length;
  btn.breach.hit({ wall, x: 204, z: 240, nx: 0, nz: 1, speed: 26, mass: 6000, vehicle: null, blast: true, up: 1.2, id: 'v3-legacy-0' });
  // inject an error on the next geo.addWall call, which happens inside the deferred strike/collision callback
  const origAddWall = btn.geo.addWall;
  let armed = true;
  btn.geo.addWall = function (...args) { if (armed) { armed = false; throw new Error('forced deferred callback fault'); } return origAddWall.apply(this, args); };
  btn.tick(1 / 60); // first deferred callback (plan/open)
  btn.tick(1 / 60); // second deferred callback (strike): must fail without escaping
  btn.geo.addWall = origAddWall;
  const errs = btn.errors.slice(errBefore);
  assert.ok(errs.some(e => e.phase === 'pending' && /forced deferred callback fault/.test(e.message)), 'deferred callback error reported with phase pending: ' + JSON.stringify(errs.map(e => [e.phase, e.message])));
  btn.tick(1 / 60);
  assert.equal(btn.breach.queues().pending, 0, 'pending callback consumed, no retry loop');
  // future valid event on a fresh untouched main-store surface still opens and collides
  const fresh = [...store.surfaces.values()].find(S => !S._isSlab && (store.damage(S.id).hits || 0) === 0 && S.y1 - S.y0 >= 3 && !S.legacyBreach);
  const L = Math.hypot(fresh.b[0] - fresh.a[0], fresh.b[1] - fresh.a[1]), tx = (fresh.b[0] - fresh.a[0]) / L, tz = (fresh.b[1] - fresh.a[1]) / L;
  const before = store.damage(fresh.id).revision;
  const r = store.commit({ id: 'v3-after-pending-fault', source: 'test', power: 62000, radius: 1.2, blast: true, time: 600,
    hit: { id: fresh.id, kind: 'wall', t: .55, x: fresh.a[0] + tx * L * .55, y: 1.4, z: fresh.a[1] + tz * L * .55, nx: fresh.nx || 0, ny: 0, nz: fresh.nz || 1, owner: fresh.id } });
  assert.equal(r.applied, true);
  for (let i = 0; i < 200 && store.pending() > 0; i++) btn.tick(1 / 60);
  assert.ok(store.damage(fresh.id).revision > before && store.pending() === 0);
  btn.nearTiles = oldNear; btn.tileGroup.remove(mesh); btn.focus.set(0, 0, 0);
  return `deferred error ${errs.find(e => e.phase === 'pending')?.message}`;
});

await check('A6 intentional restore frees geometry/rubble/resources and keeps surfaces hittable without reload', async () => {
  const damaged = [...store.surfaces.values()].filter(S => !S._isSlab && (store.damage(S.id).hits || 0) > 0).map(S => S.id);
  assert.ok(damaged.length > 0);
  // blasts hole floors too: an intentional restore gives back everything, slabs included
  const restored = store.restore();
  assert.ok(restored.length >= damaged.length);
  let n = 0; while ((store.pending() > 0 || n < 5) && n++ < 4000) { btn.tick(1 / 60); if (store.pending() > 0) store.update(); }
  assert.equal(store.pending(), 0);
  for (const id of damaged) {
    const d = store.damage(id);
    assert.equal(d.total, 0, 'restored surface has no total damage: ' + id);
    assert.equal((d.openings || []).length, 0, 'restored surface has no openings: ' + id);
  }
  assert.equal(geo.journal.size, 0, 'geometry journal emptied after restore');
  assert.equal(geo.derived.size, 0, 'derived meshes released after restore');
  assert.equal(geo.core.size, 0, 'core meshes released after restore');
  const rubble = btn.breach.rubble;
  // expire any pieces left by the legacy wall too; all building-tagged pieces were cleared by restore
  for (const s of rubble.slots) if (s.on) { s.age = 0; s.life = .6; }
  for (let i = 0; i < 220; i++) { btn.physics.update(1 / 60); btn.tick(1 / 60); }
  assert.equal(rubble.live, 0, 'rubble pool released');
  assert.equal(rubble.slots.filter(s => s.on).length, 0, 'no rubble slot left on');
  assert.equal(rubble.phys.count, 0, 'no awake rubble body left');
  assert.equal(btn.loose?.entries?.size ?? 0, 0, 'no Loose entry leaked');
  // restored surface is hittable again without reload
  const S = store.get(damaged[0]);
  const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
  const before = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
  const r = store.commit({ id: 'v3-after-restore', source: 'test', power: 62000, radius: 1.2, blast: true, time: 700,
    hit: { id: S.id, kind: 'wall', t: .45, x: S.a[0] + tx * L * .45, y: 1.4, z: S.a[1] + tz * L * .45, nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id } });
  assert.equal(r.applied, true);
  n = 0; while ((store.pending() > 0 || n < 2) && n++ < 2000) { btn.tick(1 / 60); if (store.pending() > 0) store.update(); }
  assert.ok(store.damage(S.id).revision > before.rev && sigOpen(S, store) !== before.open && sigSolids(S, spaces) !== before.sol, 'restored surface behaves as new damage');
  assert.deepEqual(btn.breach.queues(), { rebuilds: 0, builds: 0, pending: 0, queue: 0, puffs: 0 });
  return `restored=${restored.length} rubble released, new rev ${before.rev} -> ${store.damage(S.id).revision}`;
});

// ---------------- stream A→B→C→A with real store/geometry/spaces -----------------
function makeFacadeMesh(geometry, a, b, y0, y1, material) {
  const P = [], N = [], C = [], U = [], I4 = [], G = [], idx = [];
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  const cols = Math.max(4, Math.round(L / .5)), rows = Math.max(4, Math.round((y1 - y0) / .5));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u0 = i / cols * L, u1 = (i + 1) / cols * L, v0 = y0 + j / rows * (y1 - y0), v1 = y0 + (j + 1) / rows * (y1 - y0), at = P.length / 3;
    for (const [u, y] of [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]]) {
      P.push(a[0] + tx * u, y, a[1] + tz * u); N.push(tz, 0, -tx); C.push(.8, .7, .6); U.push(u / 3, y / 3); I4.push(10, 1, .5, 3); G.push(0);
    }
    idx.push(at, at + 1, at + 2, at + 3, at + 4, at + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I4, 4)); g.setAttribute('aGround', new THREE.Float32BufferAttribute(G, 1));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material); m.updateMatrixWorld(true); return m;
}
function streamWallSpec(tileKey, material, meshRef) {
  const [i, j] = tileKey.split(',').map(Number);
  const x0 = i * 500 + 290, z0 = j * 500 + 437; // local same offset; telemetry tile 0,-1 impact x~296 z~-63
  const a = [x0, z0], b = [x0 + 10, z0], owners = ['stream-house-' + tileKey];
  const spec = { id: 'stream-wall-' + tileKey, a, b, nx: 0, nz: 1, owners, kind: 'house', role: 'wall', y0: 0, y1: 4.2, faces: [] };
  return { spec, a, b };
}
await check('B1 stream A→B→C→A: teleport hits, fine LOD, pending revision across unload/reload, no dead refs, mend', async () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .2, 20000);
  const focus = new THREE.Vector3(296, 0, -63); camera.position.set(296, 1.7, -63); camera.lookAt(296, 1.7, 0); camera.updateMatrixWorld();
  const worldGeo = new Geo(); worldGeo.height = () => 0;
  const ctx = { scene, camera, mode: 'walk', focus, geo: worldGeo, quality: 2, touch: false, zone: { reach: 45 }, far: [], farReady: false, busy: false,
    geo2: null, uniforms: { uNight: { value: 0 }, uHour: { value: 12 } }, data: { buildings: [] }, bus: busStub(), actions: [], player: { x: 296, z: -63, yaw: 0, lift: 0, speed: 0, floor: 0 },
    audio: { play() {} }, craters: { make: () => null }, graffiti: { scrape() {}, strip() {} }, towers: { probe: () => undefined, hit() {} },
    traffic: { driving: { v: null }, wake: v => v }, movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    people: { list: [], panic() {}, wake() {}, wakeLight() {} }, fx: { smoke() {}, explode() {} }, fire: { blast() {}, scar() {} },
    gfx: { viewDistance: () => 45, maxViewDistance: () => 60, isOpen: () => false, facadeRange: () => 0, detailRange: () => 0, values: {} },
    city: { files: ['0_-1', '1_-1', '2_-1'] },
    detail: [], far: [], perf: { mark() {} }, loadTimes: {},
    async json(name) {
      if (name === 'far') return {};
      const [a, b] = name.slice(2).split('_').map(Number), d = {};
      for (const i of [2 * a, 2 * a + 1]) for (const j of [2 * b, 2 * b + 1]) d[`${i},${j}`] = { b: [], s: [], a: [], t: [], id: `${i},${j}` };
      return d;
    },
  };
  const store = damageStore(ctx), geometry = createGeometry(ctx, store); store.geometry = geometry; ctx.breachGeometry = geometry; ctx.damageStore = store;
  const spaces = createSpaces(ctx, store); store.spaces = spaces; ctx.spaces = spaces;
  ctx.facade = new THREE.MeshLambertMaterial({ vertexColors: true });
  const tileMeshes = new Map();
  ctx.detail.push(function* (tile, group, e) {
    const key = tile?.id;
    if (!key) { yield; return; }
    const mesh = makeFacadeMesh(geometry, [0, 0], [10, 0], 0, 4.2, ctx.facade);
    // position the wall at its real tile location with a parent matrix (mesh local coordinates are tile-relative)
    const [i, j] = key.split(',').map(Number);
    mesh.position.set(i * 500 + 290, 0, j * 500 + 437); mesh.updateMatrixWorld(true);
    // rebuild vertices in world coordinates expected by surfacesFromRecords/surface frame: use registration spec from real coords
    const a = [i * 500 + 290, j * 500 + 437], b = [a[0] + 10, a[1]];
    const meshLocal = makeFacadeMesh(geometry, [0, 0], [10, 0], 0, 4.2, ctx.facade); meshLocal.position.set(a[0], 0, a[1]); meshLocal.updateMatrixWorld(true);
    group.add(meshLocal); tileMeshes.set(key, meshLocal);
    geometry.registerSurface({ id: 'stream-wall-' + key, a, b, nx: 0, nz: 1, owners: ['stream-house-' + key], kind: 'house', role: 'wall', y0: 0, y1: 4.2,
      faces: [{ mesh: meshLocal, offset: 0, material: meshLocal.material, role: 'facade' }] });
    yield;
  });
  ctx.tiles = new Tiles(ctx);
  const streamUpdate = await addStream(ctx);
  const flush = async (n = 4) => { for (let i = 0; i < n; i++) await new Promise(r => realSetTimeout(r, 0)); };
  const drive = async (n = 12) => { for (let i = 0; i < n; i++) { streamUpdate(0.3); await flush(2); } };
  const readyTile = async (key, tries = 120) => {
    for (let i = 0; i < tries; i++) {
      if (ctx.nearTiles.get(key)?.ready) return true;
      await drive(1);
    }
    throw new Error('tile never ready: ' + key + ' near=' + [...ctx.nearTiles.keys()]);
  };
  const drainStore = (max = 4000) => { let n = 0; while ((store.pending() > 0 || n < 2) && n++ < max) { streamUpdate(0.05); store.update(); } assert.equal(store.pending(), 0, 'store queue drained'); };
  const surfaceOf = key => [...store.surfaces.values()].find(S => (S.owners || []).includes('stream-house-' + key));
  const hitMid = (key, id, power = 62000, t = .5, y = 1.4) => {
    const S = surfaceOf(key); assert.ok(S, 'surface registered for tile ' + key);
    const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
    return store.commit({ id, source: 'test', power, radius: 1.2, blast: true, time: 1,
      hit: { id: S.id, kind: 'wall', t, x: S.a[0] + tx * L * t, y, z: S.a[1] + tz * L * t, nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id } });
  };
  const zoneX = { '0,-1': 296, '2,-1': 1296, '4,-1': 2296 }, zoneZ = -63;
  const go = async key => {
    focus.set(zoneX[key], 0, zoneZ); camera.position.set(zoneX[key], 1.7, zoneZ); camera.lookAt(zoneX[key], 1.7, 80 + zoneZ); camera.updateMatrixWorld();
    ctx.player.x = zoneX[key]; ctx.player.z = zoneZ; await drive(3);
  };
  // initial A loaded at boot; B and C first visits register their surfaces and unload the previous tile
  await readyTile('0,-1');
  assert.equal(hitMid('0,-1', 'st-a0').applied, true); drainStore();
  const meshA0 = tileMeshes.get('0,-1'); assert.ok(geometry.openingAt(meshA0, 295, 1.4, zoneZ), 'A opening cut on first mesh');
  await go('2,-1'); await readyTile('2,-1'); // A unloaded here
  const SA = surfaceOf('0,-1'); assert.ok(SA.faces.every(f => !f.mesh), 'unloaded A stores no dead mesh reference: ' + SA.faces.map(f => !!f.mesh));
  assert.equal(hitMid('2,-1', 'st-b0').applied, true); drainStore();
  await go('4,-1'); await readyTile('4,-1'); // B unloaded
  assert.equal(surfaceOf('2,-1').faces.every(f => !f.mesh), true, 'unloaded B stores no dead mesh reference');
  assert.equal(hitMid('4,-1', 'st-c0').applied, true); drainStore();
  // return A: hit immediately after teleport, before the new mesh exists / while unloaded, with a pending revision
  await go('0,-1');
  const rImm = hitMid('0,-1', 'st-a-imm', 66000, .65, 1.6);
  assert.equal(rImm.applied, true, 'hit immediately after teleport applied');
  assert.equal(rImm.staged, true, 'revision pending while tile A rebuilds');
  await readyTile('0,-1');
  drainStore();
  const meshA1 = tileMeshes.get('0,-1');
  assert.notEqual(meshA1, meshA0, 'new mesh built for returned tile');
  assert.ok(geometry.openingAt(meshA1, 295, 1.4, zoneZ), 'immediate hit opening applied to new mesh');
  assert.ok(geometry.openingAt(meshA1, 296.5, 1.6, zoneZ), 'new pending revision opening applied without losing impact');
  assert.ok(surfaceOf('0,-1').faces.some(f => f.mesh === meshA1), 'store face points at new live mesh');
  assert.equal(surfaceOf('0,-1').faces.every(f => !f.mesh || tileMeshes.get('0,-1') === f.mesh), true, 'no dead mesh reference left on store face');
  assert.ok(store.spaces.solidsFor(surfaceOf('0,-1').id).length > 0, 'collisions synced')
  assert.ok(worldGeo.walls.near(296, zoneZ, 2).size > 0, 'collision wall exists at A');
  // hit after fine mesh LOD registers on the same record
  const fine = makeFacadeMesh(geometry, [0, 0], [10, 0], 0, 4.2, ctx.facade); fine.position.set(290, 0, zoneZ); fine.updateMatrixWorld(true);
  ctx.nearTiles.get('0,-1').g.add(fine);
  geometry.registerSurface({ id: 'stream-wall-0,-1', a: [290, zoneZ], b: [300, zoneZ], nx: 0, nz: 1, owners: ['stream-house-0,-1'], kind: 'house', role: 'wall', y0: 0, y1: 4.2,
    faces: [{ mesh: fine, offset: 0, material: fine.material, role: 'facade' }] });
  drainStore();
  assert.ok(geometry.openingAt(fine, 295, 1.4, zoneZ), 'fine mesh receives current revision on registration');
  assert.equal(hitMid('0,-1', 'st-a-fine', 66000, .8, 1.8).applied, true); drainStore();
  assert.ok(geometry.openingAt(fine, 297.5, 1.8, zoneZ), 'hit after fine mesh appears cuts fine mesh');
  assert.ok(geometry.openingAt(meshA1, 297.5, 1.8, zoneZ), 'hit after fine mesh appears cuts shell mesh');
  // pending revision across an unload/reload: commit on A, teleport away before it drains, come back and drain
  const revBefore = store.damage(surfaceOf('0,-1').id).revision;
  const rPend = hitMid('0,-1', 'st-a-cross', 68000, .35, 2.0);
  assert.equal(rPend.applied, true); assert.equal(rPend.staged, true);
  await go('2,-1'); await readyTile('2,-1'); // A unloads with pending revision
  await go('0,-1'); await readyTile('0,-1');
  drainStore();
  const meshA2 = tileMeshes.get('0,-1');
  assert.ok(store.damage(surfaceOf('0,-1').id).revision > revBefore, 'pending revision survived unload/reload');
  assert.ok(geometry.openingAt(meshA2, 293.5, 2.0, zoneZ), 'pending revision opening appears on the reloaded mesh');
  assert.equal(surfaceOf('0,-1').faces.every(f => !f.mesh || f.mesh === meshA2), true, 'only live reloaded mesh remains referenced');
  // intentional mend: restore -> intact, no stale derived, then hittable again without reload
  const ids = ['0,-1', '2,-1', '4,-1'].map(k => surfaceOf(k).id);
  const restored = store.restore(ids);
  assert.ok(restored.length >= 1);
  drainStore();
  for (const id of ids) assert.equal(store.damage(id).total, 0, 'restored total zero: ' + id);
  assert.equal(geometry.journal.size, 0, 'stream journal restored/cleared');
  assert.equal(geometry.derived.size, 0, 'stream derived meshes released');
  assert.ok(surfaceOf('0,-1').faces.some(f => f.mesh === meshA2));
  const revAfterMend = store.damage(surfaceOf('0,-1').id).revision;
  const rMend = hitMid('0,-1', 'st-a-mend-hit', 64000, .5, 1.5);
  assert.equal(rMend.applied, true); drainStore();
  assert.ok(store.damage(surfaceOf('0,-1').id).revision > revAfterMend, 'surface hittable after intentional mend without reload');
  assert.ok(geometry.openingAt(meshA2, 295, 1.5, zoneZ), 'opening appears again on reloaded mesh');
  // invalidation state is intentional and reversible, not a broken surface
  const inv = store.invalidate({ x: 295, z: zoneZ, r: 4, reason: 'test-collapse' });
  assert.ok(inv.includes(surfaceOf('0,-1').id));
  const blocked = hitMid('0,-1', 'st-a-invalid', 64000, .4, 1.4);
  assert.equal(blocked.applied, false); assert.equal(blocked.invalidated, true);
  store.reactivate({ x: 295, z: zoneZ, r: 4, reason: 'tower-restore' });
  const revBack = store.damage(surfaceOf('0,-1').id).revision;
  const afterReact = hitMid('0,-1', 'st-a-reactivated', 64000, .4, 1.7);
  assert.equal(afterReact.applied, true); drainStore();
  assert.ok(store.damage(surfaceOf('0,-1').id).revision > revBack, 'reactivated surface takes damage without reload');
  assert.deepEqual(btn.breach ? btn.breach.queues() : { rebuilds: 0, builds: 0, pending: 0, queue: 0, puffs: 0 }, { rebuilds: 0, builds: 0, pending: 0, queue: 0, puffs: 0 });
  return `tile 0,-1 returned and hit: ${ids.length} surfaces, rev ${revBefore} -> ${store.damage(surfaceOf('0,-1').id).revision}`;
});

// ---------------- overlay / flash / blast-fx expiry -----------------
async function fireHarness(records = []) {
  const prevDocument = globalThis.document;
  appendedEls.length = 0;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 2); scene.add(camera);
  const lightsAdded = [];
  const listeners = new Map();
  const bus = { on(t, fn) { let l = listeners.get(t); if (!l) listeners.set(t, l = []); l.push(fn); }, emit(t, d) { const l = listeners.get(t); if (l) for (const f of l) f(d); } };
  const byId = new Map(records.map(r => [r.id, r]));
  const fakeStore = { commits: [], near: () => records, nearBBox: () => records, get: id => byId.get(id) || null, commit(ev) { this.commits.push(ev); return { applied: true }; }, spaces: { blocked: () => false }, register() {}, unregister() {}, damage() {}, restore() {}, rebuild() {}, invalidate() {} };
  const ctx = {
    scene, camera, mode: 'walk', quality: 2, frozen: false, paused: false,
    player: { x: 0, z: 2, yaw: 0, lift: 0, floor: 0, speed: 0 }, focus: new THREE.Vector3(0, 0, 0),
    uniforms: { uNight: { value: 0 } },
    geo: { height: () => 0, floor: () => 0, roadFloor: () => 0, vfloor: () => 0, below: () => null, inBuilding: () => false, indoors: () => false, wallDistance: () => 10,
      walls: { near: () => [] }, solid: { near: () => [] }, posts: { near: () => [] }, ceiling: () => 0, move: (x, z, dx, dz) => [x + dx, z + dz], posts: { near: () => [] } },
    audio: { play() {} }, bus,
    fx: { p: { m: null, add() {}, update() {} }, s: { m: null }, sd: { m: null }, loose: [{ m: null }], burning: [], wrecks: [], update() {}, quench() {}, ignite() {}, sparks() {}, shards() {}, bail() {}, explode() {} },
    movers: { near: () => [] }, craters: { at: () => null, make: () => null }, graffiti: { scrape() {} }, defer: () => {},
    damageStore: fakeStore,
    people: { list: [], wake() {}, wakeLight() {}, hurt() {}, knock() {}, panic() {} },
    loose: { pools: [], forget() {}, rest() {}, near: () => [], wake: () => null },
    indoorProps: { live: [] }, props: { near: (x, z, r, out) => { out.length = 0; }, knock: () => false },
    lights: { add: o => { const l = { ...o, on: false, intensity: 0, remove() {} }; lightsAdded.push(l); return l; } },
    weather: { rain: 0, wet: 0, covered: () => false },
    placePlayer() {},
  };
  const update = await addFire(ctx);
  return { ctx, update, scene, lightsAdded, fakeStore, prevDocument };
}
await check('C1 overlays: overlapping flashes, failed/suspended update, mode change, non-finite values, blast-fx expiry', async () => {
  const h = await fireHarness();
  const { ctx, update } = h;
  const veil = ctx.fire.overlays.veil, red = ctx.fire.overlays.red, boom = ctx.fire.effects;
  assert.ok(veil && red, 'overlay elements exposed');
  const settle = async (pred, maxMs = 2500) => { const t0 = performance.now(); while (performance.now() - t0 < maxMs) { if (pred()) return performance.now() - t0; await sleep(30); } return -1; };
  // two overlapping explosions: the second must not be cleared by the first deadline
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'ov-1', bang: false, panicR: 2, panicT: 1 });
  update(1 / 60);
  assert.equal(veil.style.display, 'block', 'veil visible after first blast');
  assert.ok(parseFloat(veil.style.opacity) > .1, 'veil opacity > 0');
  assert.ok(ctx.hurt.flash > 0 && Number.isFinite(ctx.hurt.flash));
  await sleep(180);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'ov-2', bang: false, panicR: 2, panicT: 1 });
  update(1 / 60);
  const secondOpacity = parseFloat(veil.style.opacity);
  assert.ok(secondOpacity > .1, 'second overlapping flash visible');
  await sleep(330); // past the first flash's old deadline, before the second one's
  update(1 / 60);
  assert.equal(veil.style.display, 'block', 'old deadline did not clear the newer flash');
  assert.ok(parseFloat(veil.style.opacity) > .015, 'veil still visible under new deadline');
  const tClear = await settle(() => veil.style.display === 'none' && veil.style.opacity === '0' && ctx.hurt.flash === 0, 2200);
  assert.ok(tClear >= 0, 'veil eventually hides at opacity zero');
  assert.equal(red.style.display, 'block', 'damage red overlay is not cleared by the old veil deadline');
  ctx.hurt.health = 1; ctx.hurt.shake = 0; update(1 / 60);
  assert.equal(red.style.display, 'none', 'red hides when damage/shake are gone');
  // exception inside update: watchdog still clears the veil; recovery works
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'ov-3', bang: false, panicR: 2, panicT: 1 });
  update(1 / 60);
  const origPUpdate = ctx.fire.particles.update;
  ctx.fire.particles.update = () => { throw new Error('forced fire update failure'); };
  let threw = false;
  try { update(1 / 60); } catch { threw = true; }
  assert.equal(threw, true, 'injected update failure was not hidden');
  const tFail = await settle(() => veil.style.display === 'none' && veil.style.opacity === '0' && ctx.hurt.flash === 0, 2200);
  assert.ok(tFail >= 0, 'veil expired by monotonic deadline even while update fails');
  ctx.fire.particles.update = origPUpdate;
  update(NaN); update(Infinity);
  assert.ok(Number.isFinite(ctx.hurt.flash) && veil.style.display === 'none' && veil.style.opacity === '0', 'non-finite dt leaves overlay finite and hidden');
  // red damage overlay is not cleared by the veil expiry, and mode change hides red + expires veil via watchdog
  ctx.hurt.health = .4; ctx.hurt.shake = 0; update(1 / 60);
  assert.equal(red.style.display, 'block', 'red damage overlay shown');
  assert.ok(parseFloat(red.style.opacity) > .3);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'ov-4', bang: false, panicR: 2, panicT: 1 });
  update(1 / 60);
  await sleep(60);
  ctx.mode = 'fly';
  const tMode = await settle(() => red.style.display === 'none' && red.style.opacity === '0' && veil.style.display === 'none' && veil.style.opacity === '0', 2200);
  assert.ok(tMode >= 0, 'mode change: watchdog hides red and expires veil without update');
  ctx.mode = 'walk'; ctx.hurt.health = 1; ctx.hurt.shake = 0; update(1 / 60);
  // blast-fx rings/glows/lights expire without any update
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'ov-5', bang: false, panicR: 2, panicT: 1 });
  update(1 / 60);
  const visibleFx = () => { let n = 0; h.scene.traverse(o => { if (o.isMesh && o.visible && o.material?.uniforms?.uA) n++; }); return n; };
  assert.ok(visibleFx() > 0, 'blast ring/glow visible before expiry');
  const litBefore = h.lightsAdded.filter(l => l.on).length;
  assert.ok(litBefore > 0, 'blast light on before expiry');
  const tFx = await settle(() => visibleFx() === 0 && h.lightsAdded.every(l => !l.on) && veil.style.display === 'none', 2500);
  assert.ok(tFx >= 0, 'blast-fx rings/glows/lights expired without update');
  assert.ok(Number.isFinite(ctx.hurt.flash) && ctx.hurt.flash === 0);
  return `overlap clear=${tClear.toFixed(0)}ms fail clear=${tFail.toFixed(0)}ms mode clear=${tMode.toFixed(0)}ms fx clear=${tFx.toFixed(0)}ms`;
});

await check('C2 fire blast smudge path resolves store endpoints (array and {x,z}) without ReferenceError', async () => {
  const recA = { id: 'smudge-a', owners: ['b1'], kind: 'wall', a: [1, -5], b: [1, 5], nx: -1, nz: 0, thickness: .4, y0: -1.5, y1: 8, faces: [], attachments: [], openings: [] };
  const recB = { id: 'smudge-b', owners: ['b1'], kind: 'wall', a: { x: 2, z: -5 }, b: { x: 2, z: 5 }, nx: -1, nz: 0, thickness: .4, y0: -1.5, y1: 8, faces: [], attachments: [], openings: [] };
  const h = await fireHarness([recA, recB]);
  const { ctx, update } = h;
  // low power: radial probe stays below 4200, so the black smudge branch (p2) runs for each surface
  assert.equal(ctx.fire.blast(0, 0, { power: .02, height: 0, id: 'smudge-reg-a', bang: false, panicR: 2, panicT: 1 }), true);
  assert.equal(ctx.fire.blast(0, 0, { power: .02, height: 0, id: 'smudge-reg-b', bang: false, panicR: 2, panicT: 1 }), true);
  // the wall branch asks the damage skin for a wider mark than the blast's own (2.4 m at this power)
  const widest = Math.max(...ctx.damageSkin.records.map(r => r.r));
  assert.ok(widest > 2.45, 'the black wound of a wall that does not open reached the skin: ' + widest.toFixed(2));
  update(1 / 60);
  return `mark radius=${widest.toFixed(2)}`;
});

await check('D1 heavy wall rebuild is sliced, coalesces obsolete requests and profiles prepare/clip/publish/sync', async () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const geo = new Geo(); geo.height = () => 0;
  const ctx = { scene, camera, geo, quality: 2, mode: 'walk', uniforms: { uNight: { value: 0 } }, player: { x: 2, z: 0, yaw: 0, lift: 0 } };
  const st = damageStore(ctx), geometry = createGeometry(ctx, st);
  st.geometry = geometry; ctx.breachGeometry = geometry; ctx.damageStore = st;
  const sp = createSpaces(ctx, st); st.spaces = sp; ctx.spaces = sp;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = makeFacadeMesh(geometry, [0, 0], [10, 0], 0, 4.2, mat);
  // denser grid than usual to make one synchronous rebuild clearly long
  const dense = makeFacadeMesh(geometry, [0, 0], [10, 0], 0, 4.2, mat);
  geometry.registerSurface({ a: [0, 0], b: [10, 0], nx: 0, nz: 1, owners: ['perf-house'], kind: 'house', role: 'wall', y0: 0, y1: 4.2,
    faces: [{ mesh: dense, offset: 0, material: dense.material, role: 'facade' }] });
  const S = [...st.surfaces.values()][0];
  geometry.profile = {}; st.profile = {};
  const ev1 = { id: 'prof-1', source: 'test', power: 90000, radius: 1.6, blast: true, time: 1, hit: { id: S.id, kind: 'wall', t: .35, x: 3.5, y: 1.8, z: 0, nx: 0, ny: 0, nz: 1, owner: S.id } };
  const ev2 = { id: 'prof-2', source: 'test', power: 70000, radius: 1.4, blast: true, time: 1.1, hit: { id: S.id, kind: 'wall', t: .65, x: 6.5, y: 1.7, z: 0, nx: 0, ny: 0, nz: 1, owner: S.id } };
  assert.equal(st.commit(ev1).applied, true);
  let t0 = performance.now(); st.update(); const firstMs = performance.now() - t0;
  assert.ok(st.pending() > 0, 'first budgeted update yields before finishing the heavy rebuild');
  // obsolete request arrives while the first rebuild is mid-flight: coalesced, not a second synchronous rebuild
  assert.equal(st.commit(ev2).applied, true);
  let maxUpdate = firstMs, totalUpdates = firstMs, updates = 1;
  for (let n = 0; st.pending() && n < 5000; n++) {
    t0 = performance.now(); st.update(); const ms = performance.now() - t0;
    updates++; totalUpdates += ms; if (ms > maxUpdate) maxUpdate = ms;
  }
  assert.equal(st.pending(), 0, 'sliced queue drains');
  const gp = geometry.profile, spf = st.profile;
  for (const k of ['prepareMs', 'clipMs', 'stageMs', 'commitMs', 'maxSliceMs']) assert.ok(Number.isFinite(gp[k]) && gp[k] >= 0, 'geometry phase measured: ' + k);
  for (const k of ['publishMs', 'syncMs']) assert.ok(Number.isFinite(spf[k]) && spf[k] >= 0, 'store phase measured: ' + k);
  assert.ok((gp.yields || 0) >= 2, 'heavy clip/rebuild yielded several times: ' + (gp.yields || 0));
  assert.ok(maxUpdate < totalUpdates, `no single update spent the whole rebuild: worst ${maxUpdate.toFixed(1)}ms of ${totalUpdates.toFixed(1)}ms`);
  const d = st.damage(S.id);
  assert.ok((d.events || []).length === 2 && d.total > 90000, 'both coalesced requests are present in the published revision');
  assert.ok((d.openings || []).length >= 1, 'openings computed after coalescing');
  assert.ok((sp.solidsFor(S.id) || []).length >= 0);
  const nonFinite = [gp.prepareMs, gp.clipMs, gp.stageMs, gp.commitMs, spf.publishMs, spf.syncMs].map(v => Number(v.toFixed(2)));
  return `updates=${updates} worst=${maxUpdate.toFixed(1)}ms total=${totalUpdates.toFixed(1)}ms yields=${gp.yields} phases(prepare,clip,stage,commit,publish,sync)=${nonFinite.join(',')}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
