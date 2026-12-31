// Offline checks for the unified shockwave (lib/shockwave.js + layers/fire.js) and external-ground craters
// (lib/craters.js): continuous outdoor terrain including off-road grass/pavement, structural obstacle refusal,
// edge shrink/clipped soot, fusion footprint validation without mutations on refusal, closed/open doors,
// levels, direct/radial dedupe, material force, columns, panes.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const THREE = await import('three');
const { createCraters } = await import('../lib/craters.js');
await import('../lib/weapon-bazooka.js');
const { add: addFire } = await import('../layers/fire.js');
const { createBazooka } = await import('../lib/weapon-bazooka.js');

const results = [];
const checks = [];
const check = (name, fn) => checks.push([name, fn]);
const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

// ---------------- craters on real street only
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
function craterHarness(feature = null, opts = {}) {
  const scene = new THREE.Scene(), list = [], counts = { roadFloor: 0, floor: 0 };
  const geo = {
    roadFloor: () => { counts.roadFloor++; return 0; }, streetFloor: null, storeys: [],
    inBuilding(x, z) { return list.find(b => b.kind === 'solid' && inRect(b, x, z)) || null; },
    indoors: () => false, wallDistance: () => 10,
  };
  const inRect = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
  geo.solid = { near(x, z, r = 0) { return new Set(list.filter(b => x + r >= b.x0 && x - r <= b.x1 && z + r >= b.z0 && z - r <= b.z1)); } };
  if (opts.roads) geo.roads = { _near(x, z, r) { return opts.roads.filter(q => {
    const x0 = Math.min(q.a[0], q.b[0]), x1 = Math.max(q.a[0], q.b[0]), z0 = Math.min(q.a[1], q.b[1]), z1 = Math.max(q.a[1], q.b[1]);
    return x + r >= x0 && x - r <= x1 && z + r >= z0 && z - r <= z1;
  }); } };
  geo.floor = (x, z) => { counts.floor++; return geo.streetFloor ? geo.streetFloor(x, z) : 0; };
  geo.vfloor = () => 0;
  if (feature) {
    const { kind, x0, x1 = 20, z0 = -20, z1 = 20 } = feature;
    if (kind === 'storey') geo.storeys.push({ has: (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1, floor: () => -.1, cut: () => false });
    else if (kind === 'own') geo.streetFloor = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1 ? .16 : 0;
    else {
      const b = { kind, x0, x1, z0, z1, p: [rect(x0, x1, z0, z1)], w: [[]], gf: { g: [], f: [], q: [] } };
      if (kind === 'portico') b.gf.f = [[rect(x0, x1, z0, z1)]];
      if (kind === 'passage') b.gf.q = [[rect(x0, x1, z0, z1)]];
      if (kind === 'solid') b.gf.g = [[rect(x0, x1, z0, z1)]];
      list.push(b);
    }
  }
  const ctx = { scene, geo, groundMaterial: new THREE.MeshBasicMaterial(), paintMaterial: new THREE.MeshBasicMaterial(), terrainDepth: new THREE.MeshBasicMaterial(), fx: { smoke() {} } };
  const craters = createCraters(ctx);
  return { geo, craters, scene, counts };
}

check('C1 crater refuses portico floors, passages, storeys, own floors and solid interiors', () => {
  const open = craterHarness(); assert.equal(open.craters.canMake(0, 0, 2.4), true); assert.ok(open.craters.make(0, 0, 2.4));
  for (const kind of ['portico', 'passage', 'solid', 'storey', 'own']) {
    const h = craterHarness({ kind, x0: -20 });
    assert.equal(h.craters.canMake(0, 0, 2.4), false, `${kind} center refused`);
    assert.equal(h.craters.make(0, 0, 2.4), null, `${kind} make refused`);
    assert.equal(h.craters.list.length, 0, `${kind} no field created`);
  }
  return 'portico/passage/storey/own/solid refused';
});

check('C2 craters shrink at a portico edge and refuse when even the minimum does not fit', () => {
  const h = craterHarness({ kind: 'portico', x0: 2 });
  const c = h.craters.make(0, 0, 2.4); assert.ok(c, 'edge crater created');
  assert.ok(c.r >= 1.1 && c.r < 2.4, `radius reduced from 2.4 to ${c.r.toFixed(3)}`);
  // soot/mask footprint of the reduced crater stays on the street side of the portico edge
  assert.ok(c.r * 1.65 <= 2 + .125, `soot radius ${(c.r * 1.65).toFixed(3)} near portico edge 2`);
  const h2 = craterHarness({ kind: 'portico', x0: 1.7 });
  assert.equal(h2.craters.make(0, 0, 2.4), null, 'too close to fit minimum radius');
  assert.equal(h2.craters.list.length, 0);
  return `edge r=${c.r.toFixed(3)}; too-close refused`;
});

check('C3 fusion validates the whole final footprint; shrinks when it fits, refuses without mutating', () => {
  // old crater at 0 (r 2.4, soot reaches ~3.96); portico starts at 5.5 => new one at 3 must shrink to fit
  const h = craterHarness({ kind: 'portico', x0: 5.5 });
  const a = h.craters.make(0, 0, 2.4); assert.ok(a); h.craters.update(1);
  const d0 = h.craters.depth(0, 0), oldMaxX = a.x0 + (a.cols - 1) * .125;
  const b = h.craters.make(3, 0, 2.4); assert.equal(b, a, 'fused into one field');
  assert.ok(b.r < 2.4 && b.r >= 1.1, `fused impact radius reduced to ${b.r.toFixed(3)}`);
  assert.equal(h.craters.list.length, 1);
  assert.ok(Math.abs(h.craters.depth(0, 0) - d0) < .02, 'old bowl preserved during fusion');
  h.craters.update(1);
  assert.ok(h.craters.depth(3, 0) < -.2, 'valid part of the new impact is dug');
  assert.ok(b.x0 + (b.cols - 1) * .125 > oldMaxX, 'grid extended');

  // old crater at 0 valid (soot 3.96), portico at 4.5: new impact at 3 cannot fit even at 1.1 => refuse,
  // and nothing of the old field may change (state untouched)
  const r = craterHarness({ kind: 'portico', x0: 4.5 });
  const old = r.craters.make(0, 0, 2.4); assert.ok(old); r.craters.update(1);
  const depth = r.craters.depth(0, 0), cols = old.cols, rows = old.rows, seed = old.seed, impacts = old.impacts, mesh = old.mesh, rOld = old.r;
  const res = r.craters.make(3, 0, 2.4); assert.equal(res, null, 'refused without mutating');
  assert.equal(r.craters.list.length, 1); assert.equal(old.impacts, impacts); assert.equal(old.cols, cols); assert.equal(old.rows, rows);
  assert.equal(old.seed, seed); assert.equal(old.r, rOld); assert.equal(old.mesh, mesh); assert.equal(r.craters.depth(0, 0), depth);
  assert.equal(r.craters.forming.length, 0, 'refusal did not enqueue formation');
  return `fused r=${b.r.toFixed(3)}; refusal left old field untouched`;
});

// ---------------- shockwave through layers/fire.js
function stubDom() {
  const ctx2d = () => ({ fillStyle: '', strokeStyle: '', lineWidth: 0, lineCap: '', fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, translate() {}, save() {}, restore() {}, clip() {},
    createRadialGradient() { return { addColorStop() {} }; } });
  const el = () => ({ style: {}, innerHTML: '', hidden: true, addEventListener() {}, append() {}, click() {}, dataset: {} });
  globalThis.document = {
    documentElement: { dataset: { mode: 'prova' } },
    createElement(tag) { if (tag === 'canvas') return { width: 0, height: 0, getContext: () => ctx2d() }; return el(); },
    body: { append() {} },
  };
}

function fakeStore(records, hooks = {}) {
  const commits = [], blockCalls = [];
  const store = {
    commits, blockCalls, blocked: false,
    near(x, z, r = 0) { return records.filter(rec => {
      if (rec.a && rec.b) { const [ax, az] = rec.a, [bx, bz] = rec.b, t = rec.thickness ?? .42; return x >= Math.min(ax, bx) - t - r && x <= Math.max(ax, bx) + t + r && z >= Math.min(az, bz) - t - r && z <= Math.max(az, bz) + t + r; }
      return true;
    }); },
    get(id) { return records.find(r => r.id === id) || null; },
    commit(ev) { commits.push(ev); hooks.onCommit?.(ev); const applied = hooks.apply ? hooks.apply(ev, commits.length - 1) : true; return { applied, id: ev.id }; },
    register() {}, unregister() {}, damage() {}, restore() {}, rebuild() {}, invalidate() {},
  };
  store.spaces = { blocked(...a) { blockCalls.push(a); return hooks.blocked ? hooks.blocked(...a) : store.blocked; } };
  return store;
}

async function fireHarness(store, extra = {}) {
  stubDom();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 2); scene.add(camera);
  const calls = { panic: [], hurt: [], knock: [], wakes: [], breakables: [], propsKnock: [], panes: [], trafficKnock: [], crash: [], derail: [], alarm: [], looseNear: extra.loose || [], explode: 0 };
  const people = extra.people || [{ x: 2, z: 0, fl: 0, hidden: false, name: 'down' }];
  const ctx = {
    scene, camera, mode: 'walk', quality: 2, frozen: false, paused: false,
    player: { x: 0, z: 2, yaw: 0, lift: 0, floor: 0, speed: 0 }, focus: new THREE.Vector3(0, 0, 0),
    uniforms: { uNight: { value: 0 } },
    geo: { height: () => 0, floor: () => 0, roadFloor: () => 0, vfloor: () => 0, below: () => null, inBuilding: () => false, indoors: () => false, wallDistance: () => 10,
      walls: { near: () => [] }, solid: { near: () => [] }, posts: { near: () => [] }, ceiling: () => 0, move: (x, z, dx, dz) => [x + dx, z + dz] },
    audio: { play() {} }, bus: { emit(type, data) { if (type === 'crash') calls.crash.push(data); }, on() {} },
    fx: { p: { m: null, add() {}, update() {} }, s: { m: null }, sd: { m: null }, loose: [{ m: null }], burning: [], wrecks: [], update() {}, quench() {}, ignite() {}, sparks() {}, shards() {}, bail() {}, explode(v) { calls.explode++; v.burnt = 1; } },
    movers: { near: () => [] },
    craters: { at: () => null, make: () => null },
    graffiti: { scrape() {} },
    defer: () => {},
    damageStore: store,
    people: {
      list: people, wake() {}, wakeLight() {},
      hurt(p, amount) { calls.hurt.push([p.name, amount]); },
      knock(p) { calls.knock.push(p.name); },
      panic(x, z, r, t) { calls.panic.push([r, t]); },
    },
    loose: { pools: [], forget() {}, rest() {}, near: () => calls.looseNear, wake(t) { calls.wakes.push(t.name); return { ...t, on: true, rb: { setLinvel() {}, setAngvel() {} } }; } },
    indoorProps: { live: [] },
    ...extra.ctx,
  };
  ctx.props = { near: (x, z, r, out) => { if (extra.props) { out.push(...extra.props); return; } out.length = 0; }, knock: (...a) => { calls.propsKnock.push(a); return true; } };
  if (extra.geo) Object.assign(ctx.geo, extra.geo);
  if (extra.breakables) ctx.breakables = { hit: (...a) => { calls.breakables.push(a); return extra.breakables; } };
  if (extra.posts) ctx.geo.posts = { near: () => extra.posts };
  if (extra.movers) ctx.movers = { near: (x, z, r, out) => { out.length = 0; out.push(...extra.movers); return out; } };
  if (extra.traffic) ctx.traffic = extra.traffic;
  if (extra.panes) ctx.panes = { blast: o => { calls.panes.push(o); return true; } };
  if (extra.transit) ctx.transit = { derail: (...a) => calls.derail.push(a), alarm: (...a) => calls.alarm.push(a), ...extra.transit };
  const update = await addFire(ctx);
  return { ctx, calls, update };
}

const wallRec = (extra = {}) => ({ id: 'w1', owners: ['b1'], kind: 'wall', a: [1, -5], b: [1, 5], nx: -1, nz: 0, thickness: .4, y0: -1.5, y1: 8, faces: [], attachments: [], openings: [], ...extra });

check('W1 material coupling and distance falloff for structural damage', async () => {
  const run = async (rec, bx = 0) => {
    const store = fakeStore([rec]);
    const { ctx, update } = await fireHarness(store);
    ctx.fire.blast(bx, 0, { power: 1.7, height: 0, id: 'blast-m', bang: false });
    update(.5);
    return store.commits;
  };
  const plain = await run(wallRec()); assert.equal(plain.length, 1); assert.ok(near(plain[0].power, 70000, 1e-2), `plain wall ${plain[0].power}`);
  const wood = await run(wallRec({ material: 'wood' })); assert.ok(near(wood[0].power, 126000, 2e-2), `wood ${wood[0].power}`);
  const glass = await run(wallRec({ material: 'glass' })); assert.ok(near(glass[0].power, 210000, 2e-2), `glass ${glass[0].power}`);
  const farRec = wallRec({ id: 'wfar', a: [4, -5], b: [4, 5] });
  const far = await run(farRec, 0);
  const k = 1 - (4 - 1.6) / (9 - 1.6);
  assert.ok(near(far[0].power, 70000 * k * k, 2e-2), `distance falloff ${far[0].power} expected ${70000 * k * k}`);
  assert.equal(far[0].blast, false, 'radial structural damage is not direct-blast boosted');
  assert.ok(far[0].id.startsWith('blast-m:'), 'blast id carried to commit');
  return `wall 70k, wood ${Math.round(wood[0].power)}, glass ${Math.round(glass[0].power)}, far ${Math.round(far[0].power)}`;
});

check('W2 closed door blocks walls and people before mutation; opened door lets them through', async () => {
  // wall delivery through a door surface
  let closed = true;
  const store = fakeStore([wallRec()], { blocked: () => closed });
  const { ctx, update } = await fireHarness(store);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-d1', bang: false });
  assert.equal(store.blockCalls.length > 0, true, 'occlusion queried before delivery');
  assert.equal(store.commits.length, 0, 'no commit synchronously before occlusion');
  update(.5);
  assert.equal(store.commits.length, 0, 'closed door blocked the wall');
  closed = false;
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-d2', bang: false });
  update(.5);
  assert.equal(store.commits.length, 1, 'opened door lets the wave reach the wall');
  // person delivery through the same door blocker, no other wall in the way
  let closedP = true;
  const storeP = fakeStore([], { blocked: () => closedP });
  const p = await fireHarness(storeP);
  p.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-p1', bang: false });
  p.update(.5);
  assert.equal(p.calls.knock.length, 0, 'closed door blocked the person');
  assert.equal(p.calls.hurt.length, 0);
  closedP = false;
  p.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-p2', bang: false });
  p.update(.5);
  assert.equal(p.calls.knock.length, 1, 'opened door lets the wave reach the person');
  assert.equal(p.calls.hurt.length, 1);
  return 'closed blocked; open passed once for wall and person';
});

check('W3 levels: deep blast does not reach street people; street blast respects otherLevel', async () => {
  const store = fakeStore([]);
  const { ctx, calls, update } = await fireHarness(store);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, deep: true, id: 'blast-deep', bang: false });
  update(.5);
  assert.equal(calls.knock.length, 0, 'street person untouched by deep blast');
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-street', bang: false });
  update(.5);
  assert.equal(calls.knock.length, 1, 'street person reached on street blast');
  return 'deep isolated, street reached';
});

check('W4 direct target is not hit again by the radial wave (wall targetId, vehicle, column)', async () => {
  // store surface targetId
  const store = fakeStore([wallRec()]);
  const a = await fireHarness(store);
  a.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-t', targetId: 'w1', bang: false });
  a.update(.5);
  assert.equal(store.commits.length, 0, 'direct wall target skipped radially');
  // direct vehicle
  const v = { x: 1, z: 0, yaw: 0, vx: 0, vz: 0, t: { mass: 1400, h: 1.5, two: false, kind: 'car' }, dmg: 0, flags: 0, driver: false };
  const mover = { kind: 'car', x: 1, z: 0, yaw: 0, hw: 1, hl: 2, ref: v };
  const tknocks = [];
  const b = await fireHarness(fakeStore([]), { movers: [mover], traffic: { driving: { v: null }, wake: o => o, knock: (...x) => tknocks.push(x) } });
  b.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-v', direct: mover, bang: false });
  b.update(.5);
  assert.equal(tknocks.length, 0, 'direct vehicle not knocked again radially');
  assert.equal(v.dmg, 0, 'direct vehicle not damaged again radially');
  // direct column
  const post = { x: 1, z: 0, r: .3, col: true };
  const c = await fireHarness(fakeStore([]), { posts: [post], breakables: true });
  c.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-p', direct: post, bang: false });
  c.update(.5);
  assert.equal(c.calls.breakables.length, 0, 'direct column not hit again radially');
  return 'wall/vehicle/column direct skipped';
});

check('W5 portico column delivered through breakables with material coupling; no generic crater/wall there', async () => {
  const post = { x: 1, z: 0, r: .3, col: true };
  const store = fakeStore([]);
  const { ctx, calls, update } = await fireHarness(store, { posts: [post], breakables: true });
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-col', bang: false });
  update(.5);
  assert.equal(calls.breakables.length, 1, 'column delivered once via breakables/colonne');
  const [p, car, speed, nx, nz, hx, hz, mass] = calls.breakables[0];
  assert.equal(p, post); assert.equal(car, null); assert.ok(speed > 1.6); assert.ok(mass > 0);
  assert.ok(Math.abs(nx + 1) < 1e-6 && Math.abs(nz) < 1e-6, 'direction from post to blast');
  assert.ok(hx < 1 && hz === 0, 'contact on the blast side of the column');
  assert.equal(store.commits.length, 0, 'no generic wall commit for a portico column');
  return `breakables once, speed ${speed.toFixed(2)}, mass ${Math.round(mass)}`;
});

check('W6 props deduped and occluded before scheduling; panes hook notified once', async () => {
  const prop = { x: 1.5, z: 0, type: 'bench', state: 0, hold: 100, M: { mass: 100 } };
  const store = fakeStore([]);
  const { ctx, calls, update } = await fireHarness(store, { props: [prop, prop], panes: true });
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-prop', low: 0, bang: false });
  assert.equal(calls.panes.length, 1, 'panes hook notified once');
  assert.equal(calls.panes[0].id, 'blast-prop'); assert.equal(calls.panes[0].radius, 9); assert.equal(calls.panes[0].power, 1.7);
  update(.5);
  assert.equal(calls.propsKnock.length, 1, 'duplicate prop candidate delivered once');
  // closed door prevents prop delivery before scheduling
  const store2 = fakeStore([]); store2.blocked = true;
  const h2 = await fireHarness(store2, { props: [prop] });
  h2.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-prop2', bang: false });
  h2.update(.5);
  assert.equal(h2.calls.propsKnock.length, 0, 'occluded prop not knocked');
  // deep blast does not call panes
  const h3 = await fireHarness(fakeStore([]), { panes: true });
  h3.ctx.fire.blast(0, 0, { power: 1.7, height: 0, deep: true, id: 'blast-deep', bang: false });
  // underground glass breaks too: the hook is told which level, and keeps to it (lib/panes.js, test/glass-blast.mjs)
  assert.ok(h3.calls.panes.every(e => e.deep === true), 'a deep blast reaches only the glass of its own level');
  return 'prop once; panes once; occlusion before scheduling';
});

check('W7 one commit per surface even if the store returns duplicate candidate records', async () => {
  const rec = wallRec();
  const store = fakeStore([rec, rec]);
  const { ctx, update } = await fireHarness(store);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-dup', bang: false });
  update(.5);
  assert.equal(store.commits.length, 1, 'one commit for the duplicate surface');
  assert.equal(store.commits[0].hit.id, 'w1');
  assert.equal(store.commits[0].blast, false);
  return 'duplicate records -> one commit';
});

check('C4 external ground accepts off-road grass, shoulders, parking, sidewalk and empty grids with local support checks', () => {
  const road = [{ a: [-60, 0], b: [60, 0], s: { k: 'residential' } }];
  const h = craterHarness(null, { roads: road });
  assert.equal(h.craters.canMake(0, 0, 3.4), true, 'roadway centre accepted');
  assert.equal(h.craters.canMake(0, 20, 3.4), true, 'isolated grass far from any road accepted');
  assert.equal(h.craters.canMake(0, 5, 3.4), true, 'grass shoulder outside carriageway accepted');
  for (const [name, roads] of [
    ['empty grid', []],
    ['intersection', [road, { a: [0, -60], b: [0, 60], s: { k: 'residential' } }]],
    ['parking', [{ a: [-30, 10], b: [30, 10], s: { k: 'service', w: 10 } }]],
    ['sidewalk', [{ a: [-30, -10], b: [30, -10], s: { k: 'footway', w: 2 } }]],
    ['grass', [{ a: [-60, 80], b: [60, 80], s: { k: 'residential' } }]],
  ]) {
    const hc = craterHarness(null, { roads });
    hc.geo.roads = { _near: () => roads };
    assert.equal(hc.craters.canMake(0, 0, 3.4), true, `${name}: accepted`);
    const c = hc.craters.make(0, 0, 3.4); assert.ok(c, `${name}: crater created`);
    assert.ok(Math.abs(c.r - 3.4) < 1e-6, `${name}: road index does not size the crater (${c.r})`);
  }
  const grass = craterHarness({ kind: 'own', x0: -50, x1: 50, z0: -50, z1: 50 });
  assert.equal(grass.craters.canMake(0, 0, 3.4), false, 'raised own floor still refused');
  // counts: local obstacle limit once + local support samples, no road/height scan per cell
  const flat = craterHarness(); flat.counts.roadFloor = 0; flat.counts.floor = 0;
  assert.equal(flat.craters.canMake(0, 0, 3.4), true);
  const cFlat = flat.counts.roadFloor, fFlat = flat.counts.floor;
  assert.ok(cFlat < 1200, `flat plan roadFloor calls ${cFlat}`);
  const port = craterHarness({ kind: 'portico', x0: 4 }); port.counts.roadFloor = 0; port.counts.floor = 0;
  assert.equal(port.craters.canMake(0, 0, 3.4), true);
  const cPort = port.counts.roadFloor, fPort = port.counts.floor;
  assert.ok(cPort < 1200 && cPort <= cFlat, `portico plan roadFloor calls ${cPort} (flat ${cFlat})`);
  return `road/off-road ok; roadFloor checks flat ${cFlat}, portico ${cPort}; floor checks flat ${fFlat}, portico ${fPort}`;
});

check('W8 blast power is applied once per category at fixed distance', async () => {
  const wallPower = async power => {
    const store = fakeStore([wallRec({ id: 'wp' })]);
    const h = await fireHarness(store);
    h.ctx.fire.blast(0, 0, { power, height: 0, id: 'bp' + power, bang: false });
    h.update(.5);
    return store.commits[0]?.power;
  };
  const w1 = await wallPower(.85), w2 = await wallPower(3.4);
  assert.ok(near(w1, 35000, 2e-2), `wall power .85 -> ${w1}`);
  assert.ok(near(w2, 140000, 2e-2), `wall power 3.4 -> ${w2}`);
  assert.ok(near(w2 / w1, 4, 1e-2), 'wall power ratio 4 (not squared)');
  const propPush = async power => {
    const prop = { x: 1.5, z: 0, type: 'bench', state: 0, hold: 100, M: { mass: 100 } };
    const h = await fireHarness(fakeStore([]), { props: [prop] });
    h.ctx.fire.blast(0, 0, { power, height: 0, id: 'bpr' + power, bang: false });
    h.update(.5);
    return h.calls.propsKnock[0]?.[3];
  };
  const p1 = await propPush(1), p3 = await propPush(3);
  assert.ok(p1 > 0 && near(p3 / p1, 3, 2e-2), `prop push power ratio 3: ${p1} -> ${p3}`);
  const colMass = async power => {
    const post = { x: 1, z: 0, r: .3, col: true };
    const h = await fireHarness(fakeStore([]), { posts: [post], breakables: true });
    h.ctx.fire.blast(0, 0, { power, height: 0, id: 'bc' + power, bang: false });
    h.update(.6);
    return h.calls.breakables[0]?.[7];
  };
  const c1 = await colMass(1), c3 = await colMass(3);
  assert.ok(c1 > 0 && near(c3 / c1, 3, 2e-2), `column momentum power ratio 3: ${c1} -> ${c3}`);
  const poleMass = async power => {
    const post = { x: 1, z: 0, r: .3, pole: true, need: 100 };
    const h = await fireHarness(fakeStore([]), { posts: [post] });
    h.ctx.fire.blast(0, 0, { power, height: 0, id: 'bpo' + power, bang: false });
    h.update(.6);
    return h.calls.crash[0]?.mass;
  };
  const o1 = await poleMass(1), o3 = await poleMass(3);
  assert.ok(o1 > 0 && near(o3 / o1, 3, 2e-2), `pole momentum power ratio 3: ${o1} -> ${o3}`);
  return `wall 35k/140k, props x3, column x3, pole x3`;
});

check('W9 tram and bus derail/alarm respect occlusion', async () => {
  let closed = true;
  const store = fakeStore([], { blocked: () => closed });
  const busRef = { deep: false };
  const mover = { kind: 'bus', x: 2, z: 0, hl: 3, hw: 1.2, ref: busRef };
  const h = await fireHarness(store, { movers: [mover], transit: true });
  h.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'bb1', bang: false });
  assert.equal(h.calls.derail.length, 0, 'closed path blocks derail');
  assert.equal(h.calls.alarm.length, 0, 'closed path blocks alarm');
  closed = false;
  h.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'bb2', bang: false });
  assert.equal(h.calls.derail.length, 1, 'open path reaches derail once');
  assert.equal(h.calls.alarm.length, 1, 'open path reaches alarm once');
  return 'bus occluded then delivered once';
});

check('W10 deep targets are occluded by the store before mutation and respect levels', async () => {
  let closed = true;
  const store = fakeStore([], { blocked: () => closed });
  const pDeep = { x: 1, z: 0, fl: -4, deep: true, hidden: false, name: 'deep' };
  const lDeep = { name: 'dloose', px: 1, py: -4, pz: 0, mass: 2 };
  const h = await fireHarness(store, { people: [pDeep], loose: [lDeep] });
  h.ctx.fire.blast(0, 0, { power: 1.7, height: -4, deep: true, id: 'bd1', bang: false });
  h.update(.5);
  assert.equal(h.calls.knock.length, 0, 'blocked deep person untouched');
  assert.equal(h.calls.wakes.length, 0, 'blocked deep loose thing untouched');
  closed = false;
  h.ctx.fire.blast(0, 0, { power: 1.7, height: -4, deep: true, id: 'bd2', bang: false });
  h.update(.5);
  assert.equal(h.calls.knock.length, 1, 'open deep person reached');
  assert.equal(h.calls.wakes.length, 1, 'open deep loose thing reached');
  const h2 = await fireHarness(fakeStore([]), { people: [{ x: 1, z: 0, fl: 0, deep: true, hidden: false, name: 'other' }] });
  h2.ctx.fire.blast(0, 0, { power: 1.7, height: -4, deep: true, id: 'bd3', bang: false });
  h2.update(.5);
  assert.equal(h2.calls.knock.length, 0, 'another underground level untouched');
  return 'deep occlusion and otherLevel enforced';
});

check('W11 _burst -> blast -> queue delivers a column, a pole and a person exactly once', async () => {
  const col = { x: 1, z: 0, r: .3, col: true };
  const hc = await fireHarness(fakeStore([]), { posts: [col], breakables: true });
  const wc = createBazooka(hc.ctx);
  wc._burst({ hit: { kind: 'post', post: col, x: 1, y: 1, z: 0, nx: -1, nz: 0 }, p: new THREE.Vector3(1, 1, 0), y: 1 }, { id: 'r-col', dir: new THREE.Vector3(0, 0, -1) });
  hc.update(.6); hc.update(.6);
  assert.equal(hc.calls.breakables.length, 1, 'column delivered once via breakables');
  assert.equal(hc.calls.breakables[0][0], col);
  assert.equal(hc.calls.crash.length, 0, 'column is not delivered as a generic post');
  const pole = { x: 1, z: 0, r: .3, pole: true, need: 100 };
  const hp = await fireHarness(fakeStore([]), { posts: [pole] });
  const wp = createBazooka(hp.ctx);
  wp._burst({ hit: { kind: 'post', post: pole, x: 1, y: 1, z: 0, nx: -1, nz: 0 }, p: new THREE.Vector3(1, 1, 0), y: 1 }, { id: 'r-pole', dir: new THREE.Vector3(0, 0, -1) });
  hp.update(.6); hp.update(.6);
  assert.equal(hp.calls.crash.length, 1, 'pole delivered once via crash');
  assert.equal(hp.calls.crash[0].post, pole);
  assert.equal(hp.calls.breakables.length, 0);
  const ped = { x: 1, z: 0, fl: 0, hidden: false, name: 'ped' };
  const hh = await fireHarness(fakeStore([]), { people: [ped] });
  const wh = createBazooka(hh.ctx);
  wh._burst({ hit: { kind: 'person', m: ped, x: 1, y: 1, z: 0 }, p: new THREE.Vector3(1, 1, 0), y: 1 }, { id: 'r-ped', dir: new THREE.Vector3(0, 0, -1) });
  hh.update(.6); hh.update(.6);
  assert.equal(hh.calls.knock.length, 1, 'person delivered once');
  assert.equal(hh.calls.hurt.length, 1);
  // mover -> person correspondence in dedupe
  const pObj = { x: 1, z: 0, fl: 0, hidden: false, name: 'pobj' };
  const pedMover = { kind: 'ped', x: 1, z: 0, ref: pObj };
  const hb = await fireHarness(fakeStore([]), { people: [pObj] });
  hb.ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'bm', direct: pedMover, bang: false });
  hb.update(.5);
  assert.equal(hb.calls.knock.length, 0, 'direct mover resolves to its person ref');
  return 'column/pole/person once; mover ref matched';
});

check('W12 an intact wall is not ignored after a failed direct hit; an opened wall is deduped', async () => {
  const makeShot = (rid, surface) => {
    const out = { id: surface.id, kind: 'wall', t: .5, x: 1, y: 1.5, z: 0, nx: -1, ny: 0, nz: 0, owner: 'b1' };
    return { hit: { source: 'store', surface, slab: null, hit: out, kind: 'wall', x: 1, y: 1.5, z: 0, nx: -1, nz: 0 }, p: new THREE.Vector3(1, 1.5, 0), y: 1.5, rocket: { id: rid, dir: new THREE.Vector3(0, 0, -1) } };
  };
  // commit refused directly (wall stays intact): radial blast must hit the same surface once
  const surfaceA = wallRec({ id: 'wa' });
  const storeA = fakeStore([surfaceA], { apply: ev => ev.source !== 'bazooka' });
  const ha = await fireHarness(storeA);
  const shotA = makeShot('r-intact', surfaceA);
  createBazooka(ha.ctx)._burst(shotA, shotA.rocket);
  ha.update(.5);
  assert.equal(storeA.commits.length, 2, 'direct refused + radial accepted');
  assert.equal(storeA.commits[0].source, 'bazooka');
  assert.equal(storeA.commits[1].source, 'blast');
  assert.equal(storeA.commits[1].hit.id, 'wa', 'radial blast still targets the intact wall');
  assert.equal(storeA.commits[1].id, 'r-intact:wa');
  assert.equal(storeA.commits[1].blast, false);
  // direct commit applied (wall opened): radial wave skips the same surface
  const surfaceB = wallRec({ id: 'wb' });
  const storeB = fakeStore([surfaceB], { apply: () => true });
  const hb = await fireHarness(storeB);
  const shotB = makeShot('r-open', surfaceB);
  createBazooka(hb.ctx)._burst(shotB, shotB.rocket);
  hb.update(.5);
  assert.equal(storeB.commits.length, 1, 'opened wall committed once');
  assert.equal(storeB.commits[0].source, 'bazooka');
  return 'intact wall -> radial once; opened wall -> one commit';
});

// nodes, mask, soot and expelled pieces of a field must stay outside a forbidden region (inside(x,z) true there)
function noFieldInside(c, inside) {
  if (!c) return;
  for (let j = 0; j < c.rows; j++) for (let i = 0; i < c.cols; i++) {
    const x = c.x0 + i * .125, z = c.z0 + j * .125; if (!inside(x, z)) continue;
    const k = j * c.cols + i;
    assert.equal(c.mask[k], 0, `hole mask inside forbidden region at (${x.toFixed(2)},${z.toFixed(2)})`);
    assert.ok(!(c.rim[k] > 0) && !(c.exc[k] > 0), `deformation inside forbidden region at (${x.toFixed(2)},${z.toFixed(2)})`);
    assert.ok(c.soot[k] <= 8, `soot inside forbidden region at (${x.toFixed(2)},${z.toFixed(2)})`);
  }
  if (c.fp) for (let i = 0; i < 34; i++) if (c.fs[i * 3] > 0) assert.ok(!inside(c.fp[i * 3], c.fp[i * 3 + 2]), `debris inside forbidden region #${i}`);
}

check('C5 4 m road hit at (0,1.9) digs grass at z=3; a real portico floor at z=3 stays untouched', () => {
  const seg = { a: [-50, 0], b: [50, 0], s: { k: 'residential', w: 4 } };
  const h = craterHarness(null, { roads: [seg] });
  h.geo.roads = { _near: () => [seg] };        // only _near, as in the review case
  assert.equal(h.craters.canMake(0, 3, 3.4), true, 'off-road grass centre accepted');
  const c = h.craters.make(0, 1.9, 3.4); assert.ok(c, 'reported hit accepted across road and grass');
  h.craters.update(.3);
  assert.ok(h.craters.depth(0, 3) < -.02, `grass at (0,3) not dug after .3 s: ${h.craters.depth(0, 3)}`);
  assert.ok(h.craters.depth(0, 1.9) < -.2, `road centre (0,1.9) not dug: ${h.craters.depth(0, 1.9)}`);
  // two impacts across different materials (asphalt then grass) fuse into one continuous field
  const hm = craterHarness(null, { roads: [seg] }); hm.geo.roads = { _near: () => [seg] };
  const a = hm.craters.make(0, 1.5, 2.4), b = hm.craters.make(0, 4.2, 2.4);
  assert.equal(b, a, 'road/grass impacts fuse into one field'); hm.craters.update(1);
  assert.ok(hm.craters.depth(0, 1.5) < -.2 && hm.craters.depth(0, 4.2) < -.2, 'both materials dug');
  // real portico floor starting at z=3: refuse (minimum bowl does not fit 1.1 m away) or clip, never dig there
  const hp = craterHarness({ kind: 'portico', x0: -20, x1: 20, z0: 3, z1: 20 });
  hp.geo.roads = { _near: () => [seg] };
  const cp = hp.craters.make(0, 1.9, 3.4);
  if (cp) hp.craters.update(1);
  if (cp) noFieldInside(cp, (x, z) => z >= 3);
  for (let x = -8; x <= 8; x += .5) for (const z of [3, 3.25, 3.5, 4]) assert.ok(hp.craters.depth(x, z) >= -1e-6, `portico depth at (${x},${z})`);
  // farther from the edge the bowl is created shrunk on the open side, still with no field on the portico
  const hs = craterHarness({ kind: 'portico', x0: -20, x1: 20, z0: 4, z1: 20 });
  const cs = hs.craters.make(0, 1.5, 2.4); assert.ok(cs, 'shrunk crater created on the open side');
  assert.ok(cs.r < 2.4 && cs.r >= 1.1, `shrunk radius ${cs.r.toFixed(3)}`);
  hs.craters.update(1); noFieldInside(cs, (x, z) => z >= 4);
  assert.ok(hs.craters.depth(0, 1.5) < -.2, 'open side dug');
  return `(0,3) depth ${h.craters.depth(0, 3).toFixed(3)}; portico hit ${cp ? 'r=' + cp.r.toFixed(2) : 'refused'}; portal-edge r=${cs.r.toFixed(2)}`;
});

check('C6 road network does not control excavation: empty grid, intersection, parking, sidewalk, grass and mixed impacts', () => {
  const segX = { a: [-50, 0], b: [50, 0], s: { k: 'residential', w: 4 } };
  const segZ = { a: [0, -50], b: [0, 50], s: { k: 'residential', w: 4 } };
  const cases = [
    ['empty grid', []],
    ['intersection', [segX, segZ]],
    ['parking', [{ a: [-30, 10], b: [30, 10], s: { k: 'service', w: 10 } }]],
    ['sidewalk', [{ a: [-30, -10], b: [30, -10], s: { k: 'footway', w: 2 } }]],
    ['isolated grass', [{ a: [-50, 80], b: [50, 80], s: { k: 'residential' } }]],
  ];
  for (const [name, roads] of cases) {
    const h = craterHarness(null, { roads }); h.geo.roads = { _near: () => roads };
    assert.equal(h.craters.canMake(0, 0, 3.4), true, `${name}: accepted`);
    const c = h.craters.make(0, 0, 3.4); assert.ok(c, `${name}: crater created`);
    assert.ok(Math.abs(c.r - 3.4) < 1e-6, `${name}: radius independent of road index (${c.r.toFixed(3)})`);
    h.craters.update(1); assert.ok(h.craters.depth(0, 0) < -.2, `${name}: dug`);
  }
  // one hit straddling the 4 m road edge digs both the asphalt and the grass side
  const mixed = craterHarness(null, { roads: [segX] }); mixed.geo.roads = { _near: () => [segX] };
  const cm = mixed.craters.make(0, 3, 3.4); assert.ok(cm, 'mixed road/grass hit accepted');
  mixed.craters.update(1);
  assert.ok(mixed.craters.depth(0, 0) < -.2, 'road side dug');
  assert.ok(mixed.craters.depth(0, 3) < -.2, 'grass side dug');
  return `5 terrain cases r=3.4; straddling hit depth ${mixed.craters.depth(0, 0).toFixed(2)} / ${mixed.craters.depth(0, 3).toFixed(2)}`;
});

check('C7 fusion validates the whole fused footprint against real obstacles; shrinks/refuses without mutating; soot is clipped', () => {
  // free ground: fusion keeps the requested radius and preserves the old bowl (new hit at 4.5 does not cover its centre)
  const h = craterHarness();
  const a = h.craters.make(0, 0, 2.4); assert.ok(a); h.craters.update(1);
  const dOld = h.craters.depth(0, 0);
  const merged = h.craters.make(4.5, 0, 2.4); assert.ok(merged, 'fused impact accepted on free ground');
  assert.equal(merged, a, 'fused into the existing field');
  assert.ok(Math.abs(merged.r - 2.4) < 1e-6, `free fused radius ${merged.r.toFixed(3)}`);
  h.craters.update(1);
  assert.ok(Math.abs(h.craters.depth(0, 0) - dOld) < .03, 'old bowl preserved during fusion');
  assert.ok(h.craters.depth(4.5, 0) < -.2, 'new part dug');
  // portico at x=6: old crater at 0 valid, new impact at 3 shrinks so its footprint stays clear of the portico
  const hp = craterHarness({ kind: 'portico', x0: 6, z0: -20, x1: 20, z1: 20 });
  const ap = hp.craters.make(0, 0, 2.4); assert.ok(ap); hp.craters.update(1);
  const dp = hp.craters.depth(0, 0);
  const mp = hp.craters.make(3, 0, 3.4); assert.ok(mp, 'fused impact accepted with reduced radius');
  assert.equal(mp, ap, 'fused into the existing field');
  assert.ok(mp.r < 3.4 && mp.r >= 1.1, `fused radius reduced to ${mp.r.toFixed(3)}`);
  hp.craters.update(1);
  assert.ok(Math.abs(hp.craters.depth(0, 0) - dp) < .03, 'old bowl preserved during fusion');
  assert.ok(hp.craters.depth(3, 0) < -.2, 'new valid part dug');
  noFieldInside(mp, (x, z) => x >= 6);
  // too close to the portico: no valid minimum radius => refusal leaves the old field untouched
  const hr = craterHarness({ kind: 'portico', x0: 4.2, z0: -20, x1: 20, z1: 20 });
  const old = hr.craters.make(0, 0, 2.4); assert.ok(old); hr.craters.update(1);
  const depth = hr.craters.depth(0, 0), cols = old.cols, rows = old.rows, impacts = old.impacts, mesh = old.mesh, rOld = old.r, seed = old.seed;
  const res = hr.craters.make(3, 0, 3.4); assert.equal(res, null, 'too-close fused impact refused');
  assert.equal(hr.craters.list.length, 1); assert.equal(old.impacts, impacts); assert.equal(old.cols, cols); assert.equal(old.rows, rows);
  assert.equal(old.seed, seed); assert.equal(old.r, rOld); assert.equal(old.mesh, mesh); assert.equal(hr.craters.depth(0, 0), depth);
  assert.equal(hr.craters.forming.length, 0, 'refusal did not enqueue formation');
  // soot halo overlapping the portico is trimmed instead of blocking a valid bowl (edge at 3.92, bowl def radius ~3.88)
  const hc = craterHarness({ kind: 'portico', x0: 3.92, z0: -20, x1: 20, z1: 20 });
  assert.equal(hc.craters.canMake(0, 0, 2.4), true, 'trimmed-soot case accepted');
  const cc = hc.craters.make(0, 0, 2.4); assert.ok(cc, 'full-radius crater near portico created');
  assert.ok(Math.abs(cc.r - 2.4) < 1e-6, `bowl keeps full radius ${cc.r.toFixed(3)}`);
  hc.craters.update(1); noFieldInside(cc, (x, z) => x >= 3.92);
  return `free r=2.4; portico fused r=${mp.r.toFixed(3)}; too-close refused; soot trimmed r=${cc.r.toFixed(2)}`;
});

for (const [name, fn] of checks) {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); }
  catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); }
}
const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
