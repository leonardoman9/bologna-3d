// V3 offline checks with real Rapier: separate loose timings keys, furniture/support conversion with non-zero terrain and
// generated rooms, SlabSupports clipping/footprints/fast fragments/overlapping floors, step-over of low debris in
// lib/lying.js, and bounded cells/bodies/references over 200 events with restore and unload.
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
  globalThis.window = globalThis; globalThis.requestAnimationFrame ||= () => {};
}
stubDOM();
const THREE = await import('three');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { damageStore } = await import('../lib/breach-store.js');
const { createSpaceRooms } = await import('../lib/breach-space-rooms.js');
const { indoorProps } = await import('../lib/indoor.js');
const { Pieces, DEBRIS_GROUPS } = await import('../lib/debris-pieces.js');
const { startPhysics } = await import('../lib/physics.js');
const { Movers } = await import('../lib/shared.js');
const { add: addBuildings } = await import('../layers/buildings.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 5).join(' | ')); } };
const STEP = 1 / 60;
const pieceTop = s => { const a = s.last; return a[13] + .5 * (Math.abs(a[1]) + Math.abs(a[5]) + Math.abs(a[9])); };
const pieceBottom = s => { const a = s.last; return a[13] - .5 * (Math.abs(a[1]) + Math.abs(a[5]) + Math.abs(a[9])); };
const propBottom = p => { const e = new THREE.Matrix4().makeRotationFromQuaternion(p.q).elements; let bottom = Infinity; for (const [cx, cy, cz, hx, hy, hz] of p.boxes) { const y = p.at.y + e[1] * cx + e[5] * cy + e[9] * cz, ext = Math.abs(e[1]) * hx + Math.abs(e[5]) * hy + Math.abs(e[9]) * hz; bottom = Math.min(bottom, y - ext); } return Number.isFinite(bottom) ? bottom : p.at.y - p.height / 2; };

function busStub() { const map = new Map(); return { on(t, fn) { let l = map.get(t); if (!l) map.set(t, l = []); l.push(fn); }, emit(t, d) { const l = map.get(t); if (l) for (const fn of l) fn(d); } }; }
const building = { k: 'house', h: 9.9, st: 0, r: .52, w: ['0000'], p: [[[0, 0], [9, 0], [9, 7], [0, 7]]] };
const TERRAIN = 12.5;

async function makeBuildingWorld(opt = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const geo = new Geo(); floors(geo); geo.height = () => opt.terrain ?? TERRAIN; geo.add([building], [], []);
  const ctx = { scene, camera, geo, uniforms: { uNight: { value: 0 }, uHour: { value: 12 } }, quality: 2, mode: 'walk', touch: false,
    detail: { pushed: [], push(fn) { this.pushed.push(fn); } }, far: [], bus: busStub(), actions: [], data: { buildings: [] },
    player: { x: 4.5, z: 3.5, yaw: 0, lift: 0, speed: 0, floor: 0, perched: false }, focus: new THREE.Vector3(4.5, 0, 3.5), physics: null, reflect: null,
    audio: { play() {} }, craters: { make: () => null }, graffiti: { scrape() {}, strip() {} }, towers: { probe: () => undefined, hit() {} },
    traffic: { driving: { v: null }, wake: v => v }, movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    people: { list: [], panic() {}, wake() {}, wakeLight() {} }, fx: { smoke() {}, explode() {} }, fire: { blast() {}, scar() {} },
    walker: { get() { return { x: this.ctx.player.x, z: this.ctx.player.z, yaw: 0, pitch: 0 }; }, set(x, z) { this.ctx.player.x = x; this.ctx.player.z = z; } } };
  ctx.walker.ctx = ctx;
  await addBuildings(ctx);
  const store = damageStore(ctx), spaces = ctx.spaces, geometry = ctx.breachGeometry;
  for (let f = 0; f < 3; f++) spaces.ensureFloor(building, f);
  const slabs = spaces.slabsForBuilding(building);
  let spaceRooms = null;
  if (opt.rooms) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    spaceRooms = createSpaceRooms(ctx, store, spaces, geometry, { inside: material }, {});
    for (let f = 0; f < 3; f++) { const plan = spaces.planFor(building, f); for (const sp of plan?.spaces || []) spaceRooms.ensureRoom(sp); }
  }
  await startPhysics(ctx);
  ctx.indoorProps = indoorProps(ctx); ctx.indoorProps.start();
  return { ctx, store, spaces, geometry, slabs, spaceRooms, scene, camera, geo };
}
function stepStreet(w, pieces, frames, indoor, dt = STEP) {
  for (let i = 0; i < frames; i++) { w.ctx.physics.update(dt); pieces.update(dt); if (indoor) indoor.update(dt); }
}
function stepIndoor(w, frames, dt = STEP) {
  const cam = w.ctx.camera; cam.position.set(w.ctx.player.x, 1.7 + 3.2, w.ctx.player.z);
  for (let i = 0; i < frames; i++) { w.ctx.physics.update(dt); w.ctx.indoorProps.update(dt); }
}

// ---- item 1: loose layer timing breakdown only while profiling ----------------------------------------------
await check('L0 loose layer records loose/fittings/indoorProps breakdown only while profiling, reusing the profile object', async () => {
  const { add: addLoose } = await import('../layers/loose.js');
  const calls = [];
  const base = { loose: { update: () => calls.push('loose') }, fittings: { update: () => calls.push('fittings') }, indoorProps: { update: () => calls.push('indoor') } };
  const ctxOff = { ...base }; const off = await addLoose(ctxOff); off(1 / 60);
  assert.deepEqual(calls, ['loose', 'fittings', 'indoor'], 'all three subsystems updated');
  assert.equal(ctxOff.prof, undefined, 'no profile keys without profiling');
  const prof = {}; const ctxOn = { ...base, perf: { prof } };
  const on = await addLoose(ctxOn); on(1 / 60);
  assert.equal(calls.length, 6, 'three more updates');
  assert.ok(prof._looseUpdate >= 0 && prof._fittingsUpdate >= 0 && prof._indoorPropsUpdate >= 0, 'breakdown keys present');
  assert.equal(prof.loose, undefined, 'no duplicated loose total from the layer itself');
  return `keys=${Object.keys(prof).join(',')}`;
});

// ---- item 4: step-over small debris in lib/lying.js ----------------------------------------------------------
async function makeStepWorld(height, opt = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.position.set(5, 1.7, 5); scene.add(camera);
  const geo = opt.geo || { height: () => 0, inBuilding: () => null, floor: () => 0, ceiling: () => opt.ceil ?? Infinity, free: () => true, penetrates: () => false, walls: { m: new Map() }, posts: { m: new Map() }, solid: { near: () => [] }, storeys: [] };
  const movers = new Movers();
  const ctx = { scene, camera, geo, quality: 2, mode: 'walk', bus: { on() {}, emit() {} }, uniforms: { uNight: { value: 0 } },
    player: { x: 5, z: 5, yaw: 0, lift: 0, speed: 0, floor: 0, perched: false }, focus: new THREE.Vector3(5, 0, 5), movers,
    damageStore: opt.store || null,
    walker: { get() { return { x: ctx.player.x, z: ctx.player.z, yaw: 0, pitch: 0 }; }, set(x, z) { ctx.player.x = x; ctx.player.z = z; } } };
  await startPhysics(ctx);
  const p = new Pieces(ctx, [4, 8, 16]);
  const c = new THREE.Color(0x8a4a33);
  const s = p.add(0, height / 2 + .03, 0, 0, .4, height, .3, 60, c, 0, 0, 0, 'stone', 'house');
  if (opt.kind) s.kind = opt.kind;
  for (let i = 0; i < 240; i++) { ctx.physics.update(STEP); p.update(STEP); }
  ctx.loose.ppx = -1; ctx.loose.ppz = 0; ctx.player.x = -1; ctx.player.z = 0;
  return { ctx, p, s };
}
function walkAcross(ctx, from, to, speed) {
  ctx.player.x = from; ctx.player.z = 0; ctx.player.floor = 0; ctx.player.lift = 0; ctx.player.perched = false; ctx.loose.ppx = from; ctx.loose.ppz = 0;
  for (let i = 0; i < 120; i++) {
    const d = Math.sign(to - from) * Math.min(Math.abs(to - from), speed / 60);
    ctx.player.x += d; ctx.loose.update(STEP); ctx.player.z = 0; ctx.loose.ppz = 0;
    if ((to - from) * (ctx.player.x - to) >= 0) break;
  }
  return ctx.player.x;
}
await check('L1 low debris (0.10 and 0.24 m) is stepped over both ways walking and running, without waking or pushing it', async () => {
  for (const h of [.10, .24]) {
    const { ctx, s } = await makeStepWorld(h);
    const top = pieceTop(s), y0 = s.ry, entry = ctx.loose.entries.get(s);
    assert.ok(entry, 'piece rests as a lying entry');
    for (const [from, to, sp] of [[1, -1, 5.2], [-1, 1, 5.2], [1, -1, 9.5], [-1, 1, 9.5]]) {
      const x = walkAcross(ctx, from, to, sp);
      assert.ok((to - from) * (x - to) >= -1e-6, `h=${h} speed=${sp} crossed from ${from} to ${to}: x=${x.toFixed(3)}`);
      assert.ok(ctx.loose.entries.has(s), 'debris is still lying there (not woken/shoved)');
      assert.ok(Math.abs(s.ry - y0) < 1e-6, 'debris height unchanged');
    }
    assert.ok(Math.abs(top - h) < .03, 'piece top matches requested height: ' + top.toFixed(3));
  }
  return '0.10/0.24 cross both ways at 5.2 and 9.5 m/s';
});
await check('L2 obstacles at 0.26 and 0.50 m block; low ceiling and parapet/structural kind are never stepped over', async () => {
  for (const h of [.26, .50]) {
    const { ctx } = await makeStepWorld(h);
    for (const [from, to, sp] of [[1, -1, 5.2], [-1, 1, 5.2], [1, -1, 9.5], [-1, 1, 9.5]]) {
      const x = walkAcross(ctx, from, to, sp);
      assert.ok((to - from) * (x - to) < -1e-3, `h=${h} must block (${from}->${to} at ${sp}): x=${x.toFixed(3)}`);
    }
  }
  { const { ctx } = await makeStepWorld(.10, { ceil: 1.5 });
    assert.ok(walkAcross(ctx, -1, 1, 5.2) < .5, 'low ceiling prevents automatic step-over'); }
  { const { ctx } = await makeStepWorld(.20, { kind: 'parapet' });
    assert.ok(walkAcross(ctx, -1, 1, 5.2) < .5, 'structural/parapet kind is not stepped over'); }
  return '0.26/0.50, ceiling 1.5, parapet all block';
});
await check('L3 overlapping/stacked debris: pile top counts, and low overlapping pair within 0.25 m still passes', async () => {
  // two real pieces on two real store slabs: lower on the ground, upper on a thin slab at 0.15 m above it
  const slabStore = (() => {
    const slabs = new Map(), damages = new Map();
    const upper = { id: 'stack-thin', _isSlab: true, polygon: [[-2, -2], [2, -2], [2, 2], [-2, 2]], y0: .12, y1: .15, holes: [], owners: ['h'] };
    slabs.set(upper.id, upper);
    const inBox = (s, x, z, r = 0) => { const p = s.polygon; const xs = p.map(q => q[0]), zs = p.map(q => q[1]); return x >= Math.min(...xs) - r && x <= Math.max(...xs) + r && z >= Math.min(...zs) - r && z <= Math.max(...zs) + r; };
    return { slabs, get: id => slabs.get(id) || null, damage: id => damages.get(id) || { openings: [] }, near: (x, z, r = 0) => [...slabs.values()].filter(s => inBox(s, x, z, r)) };
  })();
  const { ctx, p } = await makeStepWorld(.10, { store: slabStore });
  // upper piece (taller, 0.15 m) resting on the thin slab at top .15, overlapping the lower piece at x=0
  const s2 = p.add(.02, .15 + .075 + .03, 0, 0, .38, .15, .28, 60, new THREE.Color(0x8a4a33), 0, 0, 0, 'stone', 'house');
  for (let i = 0; i < 240; i++) { ctx.physics.update(STEP); p.update(STEP); }
  const top2 = pieceTop(s2);
  assert.ok(Math.abs(top2 - .30) < .03, 'upper piece rests on the thin slab near 0.30 m, got ' + top2.toFixed(3));
  assert.ok(walkAcross(ctx, -1, 1, 5.2) < .5, 'stacked pile top > 0.25 blocks');
  // two overlapping ground debris (same height, both within 0.25 individually): cumulative pile height blocks
  const w2 = await makeStepWorld(.15);
  const extra = w2.p.add(.02, .15 / 2 + .03, 0, 0, .4, .15, .3, 60, new THREE.Color(0x8a4a33), 0, 0, 0, 'stone', 'house');
  for (let i = 0; i < 200; i++) { w2.ctx.physics.update(STEP); w2.p.update(STEP); }
  assert.ok(pieceTop(w2.s) <= .19 && pieceTop(extra) <= .19, 'both overlapping pieces are individually low');
  assert.ok(walkAcross(w2.ctx, -1, 1, 5.2) < .5, 'two overlapping low pieces add up to a taller pile and block');
  // two overlapping thinner pieces whose cumulative height stays under 0.25 still pass
  const w3 = await makeStepWorld(.10);
  const extra3 = w3.p.add(.02, .10 / 2 + .03, 0, 0, .4, .10, .3, 60, new THREE.Color(0x8a4a33), 0, 0, 0, 'stone', 'house');
  for (let i = 0; i < 200; i++) { w3.ctx.physics.update(STEP); w3.p.update(STEP); }
  assert.ok((walkAcross(w3.ctx, -1, 1, 5.2) > .9) && (walkAcross(w3.ctx, 1, -1, 9.5) < -.9), 'two low overlapping pieces under 0.25 pass both ways');
  return `pile top=${top2.toFixed(2)} blocks; overlap sum blocks .15+.15, passes .10+.10`;
});
await check('L4 walls/solid intervals at ground are not bypassed by stepping over debris', async () => {
  const geo = new Geo(); geo.height = () => 0; geo.floor = () => 0; geo.ceiling = () => Infinity;
  geo.addWall([0, -2], [0, 2], 0, null, 0, .2);      // a real low wall / ground solid interval
  const { ctx } = await makeStepWorld(.10, { geo });
  const x = walkAcross(ctx, -1, 1, 5.2);
  assert.ok(x < -.05, 'wall at x=0 stops the walker even with low debris before it: x=' + x.toFixed(3));
  return 'blocked at x=' + x.toFixed(2);
});

// ---- item 3: SlabSupports clipping, thin holes, fast fragments, overlapping floors ----------------------------
await check('S1 SlabSupports clips cells against a thin hole and a piece over the slit falls to the first intact slab below', async () => {
  const w = await makeBuildingWorld({ terrain: TERRAIN });
  const p = new Pieces(w.ctx, [12, 20, 32]);
  const l0 = w.slabs[0], l1 = w.slabs[1], l2 = w.slabs[2];
  const c = new THREE.Color(0x8a4a33);
  // a small fragment on the top floor slab (l2, top l2.y1) directly above a thin slit
  const h = .05, x = 4.0000001, z = 3.0000001;
  const s = p.add(x, l2.y1 + h / 2 + .03, z, 0, .06, h, .06, .2, c, 0, 0, 0, 'stone', 'house');
  stepStreet(w, p, 120, w.ctx.indoorProps);
  assert.ok(Math.abs(pieceBottom(s) - l2.y1) < .08, 'rests on upper slab first: ' + pieceBottom(s).toFixed(3) + ' vs ' + l2.y1);
  // thin hole 0.10 m wide crossing the cell under the fragment (real spaces/store notification)
  const slit = [[x - .05, z - .45], [x + .05, z - .45], [x + .05, z + .45], [x - .05, z + .45]];
  const res = w.spaces.openSlab(l2.id, slit);
  assert.ok(res && res.created, 'real thin slab hole created');
  stepStreet(w, p, 150, w.ctx.indoorProps);
  const bottom = pieceBottom(s);
  assert.ok(Math.abs(bottom - l1.y1) < .1, 'fragment fell through the thin hole and stopped on the intact slab below: bottom=' + bottom.toFixed(3) + ' expected~' + l1.y1.toFixed(2));
  assert.ok(bottom < l2.y1 - .5, 'not suspended over the slit');
  const cells = [...p.slabSupport.cells.values()];
  assert.ok(cells.length > 0, 'local slab cells exist under live debris (not zero: only really empty cells are omitted)');
  return `upper ${l2.y1.toFixed(2)} -> lower ${bottom.toFixed(2)}`;
});
await check('S2 pieces crossing cell borders rest stably; holes beneath only the cut part do not leave full-cell shelves; fast fragments stay on the slab', async () => {
  const w = await makeBuildingWorld({ terrain: TERRAIN });
  const p = new Pieces(w.ctx, [16, 28, 40]);
  const l1 = w.slabs[1], l2 = w.slabs[2];
  const c = new THREE.Color(0x8a4a33);
  // piece centred on a 0.5 m cell border (x=3.0) and another on a z border: both rest stably
  const a = p.add(3.0, l1.y1 + .08 + .03, 2.0, 0, .4, .16, .24, 6, c, 0, 0, 0, 'stone', 'house');
  const b = p.add(1.2, l1.y1 + .08 + .03, 3.0, .4, .4, .16, .24, 6, c, 0, 0, 0, 'stone', 'house');
  stepStreet(w, p, 180, w.ctx.indoorProps);
  assert.ok(Math.abs(pieceBottom(a) - l1.y1) < .08 && Math.abs(pieceBottom(b) - l1.y1) < .08, 'border pieces rest on l1: ' + pieceBottom(a).toFixed(3) + ' / ' + pieceBottom(b).toFixed(3));
  // a hole in l2 far from a piece must not appear as full cell shelves in the cell rectangles overlapping it
  w.spaces.openSlab(l2.id, [[5.4, 5.4], [6.2, 5.4], [6.2, 6.2], [5.4, 6.2]]);
  // fast fragment fired horizontally from outside the slab onto l1 (prediction must lay cells before next sync)
  const fast = p.add(-1.8, l1.y1 + .25, 4.5, 0, .3, .16, .2, 5, c, 14, 0, 0, 'stone', 'house');
  stepStreet(w, p, 240, w.ctx.indoorProps);
  const fastBottom = pieceBottom(fast);
  assert.ok(Math.abs(fastBottom - l1.y1) < .1 || (fast.rx > 8.9 || fast.rx < .1), 'fast fragment landed on the slab (or left the building edge), not through it: bottom=' + fastBottom.toFixed(3) + ' x=' + fast.rx.toFixed(2));
  // cells over the l2 hole are clipped: their rectangles never cover the hole interior
  for (const cell of p.slabSupport.cells.values()) {
    if (cell.slabId !== l2.id) continue;
    for (const q of cell.rects) {
      const overlap = Math.min(q.x1, 6.2) - Math.max(q.x0, 5.4) > .02 && Math.min(q.z1, 6.2) - Math.max(q.z0, 5.4) > .02;
      assert.ok(!overlap, 'cell rect must not bridge the real hole: ' + JSON.stringify(q));
    }
  }
  return `fast bottom=${fastBottom.toFixed(2)} cells=${p.slabSupport.cells.size}`;
});
await check('S3 fade stays anchored and cells/colliders/references are released on fade, clear and mend', async () => {
  const w = await makeBuildingWorld({ terrain: TERRAIN });
  const p = new Pieces(w.ctx, [8, 12, 20]);
  const l1 = w.slabs[1], c = new THREE.Color(0x8a4a33);
  const total0 = w.ctx.physics.world.colliders.len();
  const s = p.add(3.5, l1.y1 + .08 + .03, 2.5, 0, .4, .16, .12, 6, c, 0, 0, 0, 'stone', 'house');
  stepStreet(w, p, 180, w.ctx.indoorProps);
  assert.ok(p.slabSupport.cells.size > 0 && w.ctx.loose.entries.size === 1, 'piece has cells and one lying entry');
  assert.ok(Math.abs(pieceBottom(s) - l1.y1) < .08, 'rests on slab: ' + pieceBottom(s).toFixed(3));
  const bottom0 = pieceBottom(s), restY = s.ry;
  s.life = s.age + .8;                    // enters fade soon
  stepStreet(w, p, 20, w.ctx.indoorProps);
  const part = p.parts[s.i % 4], arr = part.instanceMatrix.array, base = (s.i / 4 | 0) * 16;
  const y = arr[base + 13], ext = .5 * (Math.abs(arr[base + 1]) + Math.abs(arr[base + 5]) + Math.abs(arr[base + 9]));
  assert.ok(Math.abs((y - ext) - bottom0) < .1, 'fade bottom stays anchored to its support: ' + (y - ext).toFixed(3) + ' vs ' + bottom0.toFixed(3));
  assert.equal(p.slabSupport.cells.size, 0, 'fading piece has no local slab cells');
  stepStreet(w, p, 90, w.ctx.indoorProps);
  assert.equal(p.live, 0, 'faded piece released');
  assert.equal(w.ctx.loose.entries.size, 0, 'no loose entry left');
  assert.equal(w.ctx.physics.world.colliders.len(), total0, 'all local slab colliders removed after expiry');
  // a new piece on a restored/mended slab lays cells again and rests at the right height; then clear releases all
  const s2 = p.add(3.5, l1.y1 + .08 + .03, 2.5, 0, .4, .16, .12, 6, c, 0, 0, 0, 'stone', 'house');
  stepStreet(w, p, 120, w.ctx.indoorProps);
  assert.ok(Math.abs(pieceBottom(s2) - l1.y1) < .08, 'new piece rests on slab');
  p.clearWhere(t => t === 'house');
  assert.equal(p.slabSupport.cells.size, 0, 'clearWhere drops slab cells');
  assert.equal(w.ctx.loose.entries.size, 0, 'clearWhere drops loose entries');
  assert.equal(w.ctx.physics.world.colliders.len(), total0, 'clearWhere removes all local colliders');
  return `anchored ${restY.toFixed(2)} -> ${y.toFixed(2)}; colliders back to ${total0}`;
});

// ---- item 2/5: generated rooms, real furniture, three levels, non-zero terrain, sequential support loss --------
await check('V1 generated rooms with real furniture on three floors and terrain=12.5: props rest on drawn floor, fixed and supported', async () => {
  const w = await makeBuildingWorld({ terrain: TERRAIN, rooms: true });
  const I = w.ctx.indoorProps;
  stepIndoor(w, 20);
  assert.ok(I.props.length > 10, 'generated furniture exists: ' + I.props.length);
  const byFloor = [0, 1, 2].map(f => I.props.filter(p => Math.abs(p.floor - (TERRAIN + w.slabs[f].y1 + .012)) < .12));
  for (let f = 0; f < 3; f++) assert.ok(byFloor[f].length > 0, 'floor ' + f + ' has furniture');
  for (const f of [0, 1, 2]) {
    const floorY = w.slabs[f].y1 + .012;
    for (const p of byFloor[f]) {
      assert.ok(Math.abs((p.at.y - p.height / 2) - (TERRAIN + floorY)) < .04, `prop rests on drawn floor ${f} (terrain added once): bottom=${(p.at.y - p.height / 2).toFixed(3)} expected=${(TERRAIN + floorY).toFixed(3)}`);
      assert.equal(p.support?.kind, 'slab', 'supported by the real slab record');
      assert.equal(p.support?.id, w.slabs[f].id, 'support slab matches floor');
      assert.equal(p.supportNode?.lost, false, 'support graph holds');
      assert.ok(p.rb && p.rb.isFixed(), 'furniture waits fixed on its floor, not floating/falling');
    }
  }
  // moving the walker around must not wake anything
  const before = I.props.map(p => [p.at.x, p.at.y, p.at.z]);
  for (let i = 0; i < 60; i++) { w.ctx.player.x = 4.5 + Math.sin(i * .1); w.ctx.camera.position.set(w.ctx.player.x, 1.7 + 3.2, 3.5); w.ctx.physics.update(STEP); I.update(STEP); }
  for (let k = 0; k < I.props.length; k++) { const p = I.props[k]; assert.ok(Math.abs(p.at.x - before[k][0]) + Math.abs(p.at.y - before[k][1]) + Math.abs(p.at.z - before[k][2]) < 1e-4, 'prop stays put while support holds'); }
  return `floors=${byFloor.map(a => a.length).join('/')} props=${I.props.length}`;
});
await check('V2 removing supports in sequence: floor2 furniture and large+small debris fall to floor1, then ground, stop on first intact floor and do not sink; restore and unload clean up', async () => {
  const w = await makeBuildingWorld({ terrain: TERRAIN, rooms: true });
  const I = w.ctx.indoorProps;
  stepIndoor(w, 20);
  const l0 = w.slabs[0], l1 = w.slabs[1], l2 = w.slabs[2];
  const p = new Pieces(w.ctx, [12, 24, 40]);
  const c = new THREE.Color(0x8a4a33);
  // choose the top-floor prop farthest from room walls (a table near the middle): a piece must not land on an interior wall top
  const pointInRing = (x, z, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (((a[1] > z) !== (b[1] > z)) && x < (b[0] - a[0]) * (z - a[1]) / ((b[1] - a[1]) || 1e-12) + a[0]) c = !c; } return c; };
  const roomOf = (x, z) => { for (const r of w.spaceRooms.rooms.values()) { const rings = Array.isArray(r.space.polygon[0][0]) ? r.space.polygon : [r.space.polygon]; if (pointInRing(x, z, rings[0])) return rings[0]; } return null; };
  const edgeDist = (x, z, ring) => { let best = Infinity; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[j], b = ring[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); best = Math.min(best, Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz)); } return best; };
  let topProp = null, bestScore = -1;
  for (const q of I.props) {
    if (Math.abs(q.floor - (TERRAIN + l2.y1 + .012)) >= .12) continue;
    const ring = roomOf(q.at.x, q.at.z); if (!ring) continue;
    const clear = edgeDist(q.at.x, q.at.z, ring);
    let columnClear = true;
    for (const r of I.props) if (r !== q && Math.abs(r.floor - q.floor) > 1 && Math.hypot(r.at.x - q.at.x, r.at.z - q.at.z) < 1.2) columnClear = false;
    const score = clear + (columnClear ? 10 : 0);
    if (clear >= .45 && score > bestScore) { bestScore = score; topProp = q; }
  }
  if (!topProp) for (const q of I.props) { if (Math.abs(q.floor - (TERRAIN + l2.y1 + .012)) >= .12) continue; const ring = roomOf(q.at.x, q.at.z); if (!ring) continue; const clear = edgeDist(q.at.x, q.at.z, ring); if (clear > bestScore) { bestScore = clear; topProp = q; } }
  assert.ok(topProp, 'top-floor furniture exists');
  const px = topProp.at.x, pz = topProp.at.z;
  const x0 = Math.max(.9, Math.min(8.1, px)), z0 = Math.max(.9, Math.min(6.1, pz));
  // keep the lower floors clear under the test column (other generated rooms stay furnished)
  for (const r of [...I.props]) if (r !== topProp && r.floor < topProp.floor - 1 && Math.hypot(r.at.x - x0, r.at.z - z0) < 1.5) I.drop(r);
  const big = p.add(x0 + .25, l2.y1 + .25 / 2 + .03, z0, 0, .5, .25, .4, 60, c, 0, 0, 0, 'stone', 'house');
  const small = p.add(x0 - .2, l2.y1 + .12 / 2 + .03, z0 - .15, 0, .18, .12, .16, 2, c, 0, 0, 0, 'stone', 'house');
  stepStreet(w, p, 220, I);
  assert.ok(Math.abs(pieceBottom(big) - l2.y1) < .09, 'big piece rests on l2: ' + pieceBottom(big).toFixed(3));
  assert.ok(Math.abs(pieceBottom(small) - l2.y1) < .09, 'small piece rests on l2: ' + pieceBottom(small).toFixed(3));
  assert.ok(topProp.rb.isFixed() && Math.abs(propBottom(topProp) - (TERRAIN + l2.y1 + .012)) < .04, 'top furniture on l2 before damage');
  const poly = [[x0 - .8, z0 - .8], [x0 + .8, z0 - .8], [x0 + .8, z0 + .8], [x0 - .8, z0 + .8]];
  assert.ok(w.spaces.openSlab(l2.id, poly)?.created, 'l2 hole created under all three');
  assert.equal(topProp.supportNode.lost, true, 'furniture lost its real slab support');
  assert.equal(topProp.rb.isFixed(), false, 'furniture is dynamic after support loss');
  stepStreet(w, p, 260, I);
  // all rest on l1 (first valid floor below the hole), none cross intact l1
  const bigBottom1 = pieceBottom(big), smallBottom1 = pieceBottom(small);
  assert.ok(Math.abs(bigBottom1 - l1.y1) < .1, 'big piece stopped on l1: bottom=' + bigBottom1.toFixed(3) + ' vs ' + l1.y1.toFixed(2));
  assert.ok(Math.abs(smallBottom1 - l1.y1) < .1, 'small piece stopped on l1: bottom=' + smallBottom1.toFixed(2));
  const propBottom1 = propBottom(topProp);
  assert.ok(Math.abs(propBottom1 - (TERRAIN + l1.y1)) < .14, 'furniture landed on l1: bottom=' + propBottom1.toFixed(3) + ' expected=' + (TERRAIN + l1.y1).toFixed(2));
  assert.equal(topProp.falling, false, 'furniture landing settled support state');
  // stable heights over more frames (no drift through the floor)
  const beforeStable = [bigBottom1, smallBottom1, propBottom1];
  stepStreet(w, p, 120, I);
  assert.ok(Math.abs(pieceBottom(big) - beforeStable[0]) < .03 && Math.abs(pieceBottom(small) - beforeStable[1]) < .03 && Math.abs(propBottom(topProp) - beforeStable[2]) < .05, 'heights stable on l1');
  // open l1 under where everything actually lies now: all falls to slab l0 / ground (absolute terrain), not below the city
  let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
  for (const [x, z] of [[big.rx, big.rz], [small.rx, small.rz], [topProp.at.x, topProp.at.z]]) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
  bx0 = Math.max(.15, bx0 - .8); bz0 = Math.max(.15, bz0 - .8); bx1 = Math.min(8.85, bx1 + .8); bz1 = Math.min(6.85, bz1 + .8);
  const poly1 = [[bx0, bz0], [bx1, bz0], [bx1, bz1], [bx0, bz1]];
  assert.ok(w.spaces.openSlab(l1.id, poly1)?.created, 'l1 hole created sequentially');
  stepStreet(w, p, 300, I);
  assert.ok(Math.abs(pieceBottom(big) - l0.y1) < .12, 'big piece stopped on ground slab l0: bottom=' + pieceBottom(big).toFixed(3));
  assert.ok(Math.abs(pieceBottom(small) - l0.y1) < .12, 'small piece stopped on l0: ' + pieceBottom(small).toFixed(3));
  const propBottom0 = propBottom(topProp);
  assert.ok(Math.abs(propBottom0 - (TERRAIN + l0.y1)) < .16, 'furniture stopped on ground level (not below terrain): bottom=' + propBottom0.toFixed(3) + ' expected=' + (TERRAIN + l0.y1).toFixed(2));
  assert.ok(propBottom0 > TERRAIN - .08, 'nothing sank under the city terrain');
  assert.equal(topProp.falling, false, 'furniture settled on ground');
  // restore: holes close, new debris sits on the upper slab again, then rooms/mend unload releases props and nodes
  const restored = w.store.restore([l2.id, l1.id]);
  assert.ok(restored.includes(l2.id) && restored.includes(l1.id), 'store restored both slabs');
  assert.equal((w.store.get(l2.id).holes || []).length, 0, 'mend cleared l2 holes');
  w.spaceRooms?.restore(restored);
  const after = p.add(x0 + .4, l2.y1 + .08 + .03, z0 + .25, 0, .3, .16, .12, 6, c, 0, 0, 0, 'stone', 'house');
  stepStreet(w, p, 180, I);
  assert.ok(Math.abs(pieceBottom(after) - l2.y1) < .09, 'after restore/rebuild new piece rests on l2 again: ' + pieceBottom(after).toFixed(3));
  p.clearWhere(() => true);
  assert.equal(p.slabSupport.cells.size, 0, 'no slab cells left after clearing debris');
  assert.equal(w.ctx.loose.entries.size, 0, 'no lying references left');
  assert.equal(p.phys.count, 0, 'no awake pieces left');
  // unload the rooms: props, bodies and support nodes are gone
  w.spaceRooms.clear();
  if (w.ctx.indoorProps.live.size) stepIndoor(w, 2);
  assert.equal(I.props.length, 0, 'unloaded rooms dropped all furniture props');
  assert.equal(I.live.size, 0, 'unloaded rooms left no live indoor bodies');
  assert.equal(I.support.nodes.size, 0, 'unloaded rooms left no support nodes');
  for (const r of w.spaceRooms.rooms.values()) assert.fail('room record left after clear');
  assert.ok(!w.scene.children.some(o => o.userData?.breachSpace || o.name === 'breach-space'), 'room group removed from scene');
  return `l2 -> l1 (${propBottom1.toFixed(2)}) -> l0 (${propBottom0.toFixed(2)}); restored and unloaded`;
});
await check('V3 200 slab damage/restore events: cells, bodies and references stay bounded; no continuous growth', async () => {
  const w = await makeBuildingWorld({ terrain: TERRAIN });
  const p = new Pieces(w.ctx, [8, 12, 20]);
  const l2 = w.slabs[2], c = new THREE.Color(0x8a4a33);
  const baseColliders = w.ctx.physics.world.colliders.len();
  const s = p.add(7.4, l2.y1 + .08 + .03, 1.2, 0, .4, .16, .12, 6, c, 0, 0, 0, 'stone', 'house');
  stepStreet(w, p, 160, w.ctx.indoorProps);
  assert.ok(Math.abs(pieceBottom(s) - l2.y1) < .09, 'piece rests on l2: ' + pieceBottom(s).toFixed(3));
  const initialCells = p.slabSupport.cells.size;
  let maxCells = initialCells, maxColliders = baseColliders, maxEntries = w.ctx.loose.entries.size, maxBodies = p.phys.count;
  assert.ok(initialCells > 0 && initialCells <= 120, 'cells start bounded: ' + initialCells);
  for (let i = 0; i < 200; i++) {
    const cx = 1.2 + (i % 7) * .35, cz = 4.4 + (i % 5) * .35, r = .18 + (i % 3) * .04;
    const poly = [[cx - r, cz - r], [cx + r, cz - r], [cx + r, cz + r], [cx - r, cz + r]];
    const res = w.spaces.openSlab(l2.id, poly);
    if (res) assert.ok(res.created, 'event ' + i + ' created a hole');
    stepStreet(w, p, 2, w.ctx.indoorProps);
    w.store.restore([l2.id]);
    stepStreet(w, p, 2, w.ctx.indoorProps);
    if (i % 25 === 24) {
      maxCells = Math.max(maxCells, p.slabSupport.cells.size);
      maxColliders = Math.max(maxColliders, w.ctx.physics.world.colliders.len());
      maxEntries = Math.max(maxEntries, w.ctx.loose.entries.size);
      maxBodies = Math.max(maxBodies, p.phys.count);
    }
  }
  // restore of l2 triggered by store.restore fires SupportGraph evaluate; SlabSupports must have rebuilt/removed cleanly
  w.store.restore([l2.id]);
  stepStreet(w, p, 30, w.ctx.indoorProps);
  assert.ok(p.slabSupport.cells.size <= 120, 'slab cells bounded after 200 events: ' + p.slabSupport.cells.size + ' max=' + maxCells);
  assert.ok(w.ctx.physics.world.colliders.len() <= baseColliders + 120, 'colliders bounded: ' + w.ctx.physics.world.colliders.len() + ' max=' + maxColliders);
  assert.ok(w.ctx.loose.entries.size <= 4, 'lying entries bounded: ' + w.ctx.loose.entries.size + ' max=' + maxEntries);
  assert.equal(p.slots.length, p.max[2], 'pool slots never grow');
  assert.ok(maxBodies <= 2, 'awake bodies bounded');
  assert.ok(Math.abs(pieceBottom(s) - l2.y1) < .1, 'piece still on its slab after 200 events');
  p.clearWhere(() => true);
  assert.equal(p.slabSupport.cells.size, 0, 'cells cleared after 200 events');
  assert.equal(w.ctx.physics.world.colliders.len(), baseColliders, 'all local colliders removed after clear');
  return `cells ${initialCells}/${maxCells}, colliders ${baseColliders}/${maxColliders}, entries max ${maxEntries}`;
});

await check('L9 a car ploughs through stacked debris: waking a support must not break the list being walked', async () => {
  const { ctx, p } = await makeStepWorld(.2);
  const col = new THREE.Color(0x8a4a33);
  const add = (x, z, y) => p.add(x, y, z, 0, .4, .2, .3, 60, col, 0, 0, 0, 'stone', 'house');
  const all = [add(0, 0, .35), add(0, 0, .57), add(0, .8, .13), add(0, -.8, .13), add(.7, .5, .13), add(.7, -.5, .13)];
  for (let i = 0; i < 300; i++) { ctx.physics.update(STEP); p.update(STEP); }
  const lying = ctx.loose.entries.size;
  assert.ok(lying >= 5, 'the pile is lying still: ' + lying);
  const m = { x: -1.6, z: 0, vx: 8, vz: 0, yaw: -Math.PI / 2, hl: 2.15, hw: .91, kind: 'car', ref: null };
  const bodies = () => p.phys.count;
  for (let i = 0; i < 30; i++) { ctx.loose.awake.length = 0; for (const b of p.phys.bodies || []) if (b.on) ctx.loose.awake.push(b); ctx.loose.vehicle(m, STEP); ctx.physics.update(STEP); p.update(STEP); m.x += m.vx * STEP; }
  assert.ok(ctx.loose.woken >= 2, 'the car woke the pile: ' + ctx.loose.woken);
  assert.ok(bodies() <= all.length + 1, 'no piece woken into two bodies: ' + bodies());
  const sound = when => {
    const live = p.phys.bodies.filter(b => b.on);
    assert.equal(p.phys.count, live.length, when + ': body count matches the live slots');
    for (const b of live) assert.ok(b.rb, when + ': a live body has its rigid body');
    for (const q of all) if (q.body) assert.ok(q.body.on && q.body.o === q, when + ': a piece owns the body it points to');
  };
  sound('after the car');
  // let it all lie down again, then take the supports away one by one, as blasts and restores do
  for (let i = 0; i < 400; i++) { ctx.physics.update(STEP); p.update(STEP); ctx.loose.update(STEP); }
  for (const q of [...ctx.loose.entries.keys()]) { if (!ctx.loose.entries.has(q)) continue; const e = ctx.loose.entries.get(q); ctx.loose.wake(e); sound('waking a support');
    for (let i = 0; i < 90; i++) { ctx.physics.update(STEP); p.update(STEP); ctx.loose.update(STEP); sound('settling'); } }
  // what wakeAt does: it walks near(), which also returns bodies; one put to sleep on the way must not be "woken" as an entry
  const q = [...ctx.loose.entries.keys()][0]; ctx.loose.wake(ctx.loose.entries.get(q));
  const flying = q.body; p.phys.sleep(flying);
  assert.equal(ctx.loose.wake(flying), null, 'a body is not a lying entry');
  sound('after waking a stale body');
  return `lying=${lying}, woken=${ctx.loose.woken}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
