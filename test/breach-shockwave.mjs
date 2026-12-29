// Offline checks for the unified shockwave (lib/shockwave.js + layers/fire.js) and street-only craters
// (lib/craters.js): portico/passage/storey refusal, edge shrink, fusion footprint validation without
// mutations on refusal, closed/open doors, levels, direct/radial dedupe, material force, columns, panes.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const THREE = await import('three');
const { createCraters } = await import('../lib/craters.js');
await import('../lib/weapon-bazooka.js');
const { add: addFire } = await import('../layers/fire.js');

const results = [];
const checks = [];
const check = (name, fn) => checks.push([name, fn]);
const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

// ---------------- craters on real street only
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
function craterHarness(feature = null) {
  const scene = new THREE.Scene(), list = [];
  const geo = {
    roadFloor: () => 0, streetFloor: null, storeys: [],
    inBuilding(x, z) { return list.find(b => b.kind === 'solid' && inRect(b, x, z)) || null; },
    indoors: () => false, wallDistance: () => 10,
  };
  const inRect = (b, x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
  geo.solid = { near(x, z) { return new Set(list.filter(b => inRect(b, x, z))); } };
  geo.floor = (x, z) => geo.streetFloor ? geo.streetFloor(x, z) : 0;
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
  return { geo, craters, scene };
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
    commit(ev) { commits.push(ev); hooks.onCommit?.(ev); return { applied: true, id: ev.id }; },
    register() {}, unregister() {}, damage() {}, restore() {}, rebuild() {}, invalidate() {},
  };
  store.spaces = { blocked(...a) { blockCalls.push(a); return hooks.blocked ? hooks.blocked(...a) : store.blocked; } };
  return store;
}

async function fireHarness(store, extra = {}) {
  stubDom();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 2); scene.add(camera);
  const calls = { panic: [], hurt: [], knock: [], wakes: [], breakables: [], propsKnock: [], panes: [], trafficKnock: [] };
  const people = extra.people || [{ x: 2, z: 0, fl: 0, hidden: false, name: 'down' }];
  const ctx = {
    scene, camera, mode: 'walk', quality: 2, frozen: false, paused: false,
    player: { x: 0, z: 2, yaw: 0, lift: 0, floor: 0, speed: 0 }, focus: new THREE.Vector3(0, 0, 0),
    uniforms: { uNight: { value: 0 } },
    geo: { height: () => 0, floor: () => 0, roadFloor: () => 0, vfloor: () => 0, below: () => null, inBuilding: () => false, indoors: () => false, wallDistance: () => 10,
      walls: { near: () => [] }, solid: { near: () => [] }, posts: { near: () => [] }, ceiling: () => 0, move: (x, z, dx, dz) => [x + dx, z + dz] },
    audio: { play() {} }, bus: { emit() {}, on() {} },
    fx: { p: { m: null, add() {}, update() {} }, s: { m: null }, sd: { m: null }, loose: [{ m: null }], burning: [], wrecks: [], update() {}, quench() {}, ignite() {} },
    movers: { near: () => [] },
    craters: { at: () => null },
    defer: () => {},
    damageStore: store,
    people: {
      list: people, wake() {}, wakeLight() {},
      hurt(p, amount) { calls.hurt.push([p.name, amount]); },
      knock(p) { calls.knock.push(p.name); },
      panic(x, z, r, t) { calls.panic.push([r, t]); },
    },
    loose: { pools: [], forget() {}, rest() {}, near: () => [], wake() {} },
    indoorProps: { live: [] },
    ...extra.ctx,
  };
  ctx.props = { near: (x, z, r, out) => { if (extra.props) { out.push(...extra.props); return; } out.length = 0; }, knock: (...a) => { calls.propsKnock.push(a); return true; } };
  if (extra.geo) Object.assign(ctx.geo, extra.geo);
  if (extra.breakables) ctx.breakables = { hit: (...a) => { calls.breakables.push(a); return extra.breakables; } };
  if (extra.posts) ctx.geo.posts = { near: () => extra.posts };
  if (extra.movers) ctx.movers = { near: (x, z, r, out) => { out.push(...extra.movers); return out; } };
  if (extra.traffic) ctx.traffic = extra.traffic;
  if (extra.panes) ctx.panes = { blast: o => { calls.panes.push(o); return true; } };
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
  assert.equal(h3.calls.panes.length, 0, 'deep blast skips street panes hook');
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

for (const [name, fn] of checks) {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); }
  catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); }
}
const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
