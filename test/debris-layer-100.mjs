// 100 distinct real-store events through the real breach layer (layers/breach.js) over several buildings:
// openings and collisions keep changing on the last hits, deferred rebuild queues drain, restores / change of zone
// put everything back and the layer's rubble pool releases expired bodies (no Loose or physics leak).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
function stubDOM() {
  const noop = () => {};
  const ctx2d = new Proxy({ measureText: () => ({ width: 8 }) }, { get(t, p) { return p in t ? t[p] : noop; }, set(t, p, v) { t[p] = v; return true; } });
  const canvas = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d, addEventListener: noop });
  globalThis.document = { documentElement: { dataset: { mode: 'debug' } }, createElement: canvas, querySelector: () => null, addEventListener: noop, body: { appendChild: noop } };
  globalThis.window = globalThis;
  globalThis.requestAnimationFrame ||= () => {};
}
stubDOM();
const THREE = await import('three');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { damageStore } = await import('../lib/breach-store.js');
const { add: addBuildings } = await import('../layers/buildings.js');
const { add: addBreach } = await import('../layers/breach.js');
const { add: addMend } = await import('../layers/mend.js');
const { startPhysics } = await import('../lib/physics.js');

function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); }, emit(t, d) { const l = map.get(t); if (l) for (const fn of l) fn(d); } }; }
async function makeWorld(buildings) {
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
function drain(w, max = 2500) {
  let n = 0;
  while ((w.store.pending() > 0 || n < 3) && n++ < max) { w.tick(1 / 60); if (w.store.pending() > 0) w.store.update(); }
  assert.equal(w.store.pending(), 0, 'deferred rebuild queue drained');
  return n;
}
const sigOpen = (S, store) => (store.damage(S.id).openings || []).map(o => (o.polygon || []).map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(';')).sort().join('|');
const sigSolids = (S, spaces) => JSON.stringify((spaces.solidsFor(S.id) || []).map(b => [b.u0, b.u1, b.y0, b.y1].map(v => Number(v).toFixed(2))));

const build = Array.from({ length: 6 }, (_, i) => ({ k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[i * 8, 0], [i * 8 + 8, 0], [i * 8 + 8, 8], [i * 8, 8]]] }));
const w = await makeWorld(build);
const { ctx, store, spaces } = w;
const walls = [...store.surfaces.values()].filter(s => s.a && s.b && (s.role === 'facade' || s.role === 'wall') && s.y1 - s.y0 >= 2.5 && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) >= 2);
assert.ok(walls.length >= 6, 'several real wall surfaces registered on multiple buildings: ' + walls.length);
const targets = [];
for (let k = 0; k < 6; k++) for (const S of walls) {
  const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]);
  const u = L * (.14 + .72 * (k / 5));
  const y = 1.25 + (k % 3) * .4;
  if (y < S.y0 + .4 || y > S.y1 - .4) continue;
  const tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
  targets.push({ S, x: S.a[0] + tx * u, z: S.a[1] + tz * u, y, t: u / L });
}
assert.ok(targets.length >= 100, 'enough distinct real targets: ' + targets.length);
let changedLast = 0;
for (let i = 0; i < 100; i++) {
  if (i === 50) {
    // change of zone: everything far and out of sight is restored, then hits must keep working
    w.camera.position.set(1500, 2, 1500); w.camera.lookAt(2500, 2, 2500); ctx.focus.set(0, 0, -900);
    ctx.mendFar(); drain(w);
    const left = [...store.surfaces.values()].filter(s => (store.damage(s.id).hits || 0) > 0).length;
    assert.equal(left, 0, 'all damage restored after change of zone');
    w.camera.position.set(0, 1.7, 40); w.camera.lookAt(0, 1.7, 0); ctx.focus.set(0, 0, 0);
  }
  const T = targets[i], S = T.S;
  const before = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
  const r = store.commit({
    id: 'layer-ev-' + i, source: 'test', power: 50000, radius: .8, blast: false, time: i + 1,
    hit: { id: S.id, kind: 'wall', t: T.t, x: T.x, y: T.y, z: T.z, nx: S.nx || 0, ny: 0, nz: S.nz || 1, owner: S.id },
  });
  assert.equal(r.applied, true, 'event ' + i + ' applied');
  drain(w);
  const after = { rev: store.damage(S.id).revision, open: sigOpen(S, store), sol: sigSolids(S, spaces) };
  assert.ok(after.rev > before.rev, 'event ' + i + ' advanced revision');
  if (i >= 90) {
    assert.notEqual(after.open, before.open, 'last hit #' + i + ' changed openings');
    assert.notEqual(after.sol, before.sol, 'last hit #' + i + ' changed collision solids');
    changedLast++;
  }
}
assert.equal(changedLast, 10, 'all last 10 hits still changed openings and collisions');
assert.equal(store.pending(), 0, 'queues empty after 100 events');
// expire the layer's rubble pieces quickly and drive the real layer loop: bodies must be released
const rubble = ctx.breach.rubble;
let spawned = 0;
for (const s of rubble.slots) if (s.on) { s.age = 0; s.life = .6; spawned++; }
assert.ok(spawned > 0, 'real layer scatterOpening spawned rubble through new Pieces: ' + spawned);
for (let i = 0; i < 240; i++) { w.tick(1 / 60); ctx.physics.update(1 / 60); }
assert.equal(rubble.live, 0, 'expired rubble disposed');
assert.equal(rubble.slots.filter(s => s.on).length, 0, 'no rubble slot left on');
assert.equal(rubble.phys.count, 0, 'no awake rubble body left');
assert.equal(rubble.phys.w.resting.size, 0, 'no resting rubble collider left');
assert.equal(rubble.phys.w.awake.size, 0, 'no rubble body left in Rapier world');
assert.equal(ctx.loose.entries.size, 0, 'no Loose entry leaked by layer rubble');
assert.equal(rubble.slabSupport.cells.size, 0, 'no local slab collider left behind');
assert.equal(store.stats.failed, 0, 'no failed rebuild during 100 events');
console.log('ok   100 layer events over', walls.length, 'walls of 6 buildings; rubble spawned', spawned, 'then released');
