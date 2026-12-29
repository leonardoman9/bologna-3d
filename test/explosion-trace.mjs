// Offline trace of one bazooka explosion through the real lib/weapon-bazooka.js burst() (without WebGL / models):
// checks duplicate panics/bangs removed and the damage/event order kept.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const THREE = await import('three');
const { createBazooka } = await import('../lib/weapon-bazooka.js');
const { add: addFire } = await import('../layers/fire.js');

const results = [];
const checks = [];
const check = (name, fn) => { checks.push([name, fn]); };


function harness(extra = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const calls = { fire: [], panic: [], bang: [], impact: [], breach: [], towers: [], explode: 0, order: [], boom: 0 };
  const ctx = {
    scene, camera, mode: 'walk', player: { x: 0, z: 0 },
    geo: { height: () => 0, floor: () => 0, vfloor: () => 0, below: () => null, holes: [], indoors: () => false, solid: { near: () => [] }, walls: { near: () => [] }, posts: { near: () => [] }, inBuilding: () => false, ceiling: () => 0, walkIn: [] },
    audio: { play(kind) { if (kind === 'boom') calls.boom++; } }, craters: { make: () => null }, graffiti: { scrape() {} },
    breach: { covers: () => true, hit: e => { calls.breach.push(e); calls.order.push('breach'); }, deeper: () => false, rubble: null },
    towers: { hit: () => { calls.towers.push(1); calls.order.push('tower'); } },
    traffic: { driving: { v: null }, wake: v => v },
    people: { panic: (x, z, r, t) => { calls.panic.push([r, t]); calls.order.push('panic'); }, wake() {} },
  };
  ctx.bus = { emit(type, data) { calls.order.push(type + ':' + (data.kind || data.by || '')); if (type === 'bang') calls.bang.push(data); if (type === 'impact') calls.impact.push(data); } };
  ctx.fire = { blast(x, z, o = {}) {
    calls.fire.push({ x, z, o }); calls.order.push('blast');
    const pr = o.panicR ?? 16, pt = o.panicT ?? 4;
    ctx.people.panic(x, z, pr, pt);
    if (o.bang !== false) ctx.bus.emit('bang', { x, z, r: 70, kind: 'blast' });
  } };
  ctx.fx = { explode(v) { calls.explode++; calls.order.push('explode'); ctx.bus.emit('impact', { x: v.x, z: v.z, r: 4.2, mass: 900, by: 'explosion' }); ctx.fire.blast(v.x, v.z, { source: v, own: false }); } };
  Object.assign(ctx, extra);
  if (extra.store) ctx.damageStore = extra.store;
  const weapon = createBazooka(ctx);
  const rocket = { dir: new THREE.Vector3(0, 0, -1) };
  return { calls, weapon, rocket, ctx };
}

function fakeStore(records) {
  const commits = [];
  return {
    commits,
    near(x, z, r = 0) { return records.filter(rec => {
      if (rec.a && rec.b) { const [ax, az] = rec.a, [bx, bz] = rec.b, t = rec.thickness ?? .42; return x >= Math.min(ax, bx) - t - r && x <= Math.max(ax, bx) + t + r && z >= Math.min(az, bz) - t - r && z <= Math.max(az, bz) + t + r; }
      return true;
    }); },
    get(id) { return records.find(r => r.id === id) || null; },
    commit(ev) { commits.push(ev); return { applied: true, id: ev.id }; },
    spaces: { blocked: () => false },
    register() {}, unregister() {}, damage() {}, restore() {}, rebuild() {}, invalidate() {},
  };
}

check('E1 ground hit: one blast, one panic(45,7), one bang (shot), one impact', () => {
  const { calls, weapon, rocket } = harness();
  weapon._burst({ hit: { kind: 'ground' }, p: new THREE.Vector3(0, 0, 0), y: 0 }, rocket);
  assert.equal(calls.fire.length, 1, 'fire.blast calls');
  assert.equal(calls.fire[0].o.panicR, 45); assert.equal(calls.fire[0].o.panicT, 7); assert.equal(calls.fire[0].o.bang, false);
  assert.deepEqual(calls.panic, [[45, 7]], 'exactly one panic, radius 45, 7s');
  assert.equal(calls.bang.length, 1, 'exactly one bang'); assert.equal(calls.bang[0].kind, 'shot');
  assert.equal(calls.impact.length, 1);
  return 'blast=1 panic=1 bang=1 impact=1';
});

check('E2 wall hit: breach and towers still called in the same synchronous order', () => {
  const { calls, weapon, rocket } = harness();
  const building = { h: 10, k: 'house', st: 0, p: [[[-1, 0], [1, 0], [1, -1], [-1, -1]]] };
  const wall = { building, a: [0, 0], b: [1, 0], kind: 0 };
  weapon._burst({ hit: { kind: 'wall', wall, x: .5, z: 0, nx: 0, nz: 1 }, p: new THREE.Vector3(.5, 1, 0), y: 1 }, rocket);
  assert.equal(calls.towers.length, 1); assert.equal(calls.breach.length, 1);
  assert.ok(calls.order.indexOf('tower') < calls.order.indexOf('blast'), 'tower before blast');
  assert.equal(calls.panic.length, 1); assert.deepEqual(calls.panic[0], [45, 7]);
  assert.equal(calls.bang.length, 1); assert.equal(calls.bang[0].kind, 'shot');
  return calls.order.join(' > ');
});

check('E3 direct car hit: car explosion + warhead blast, no third panic/bang duplicate', () => {
  const { calls, weapon, rocket, ctx } = harness();
  const v = { x: 1, z: 0, yaw: 0, vx: 0, vz: 0, hw: 1, hl: 2, t: { mass: 1400, h: 1.5, kind: 'car', two: false }, dmg: 0, driver: false };
  const m = { kind: 'car', ref: v, x: 1, z: 0, yaw: 0, hw: 1, hl: 2 };
  weapon._burst({ hit: { kind: 'vehicle', m, x: 1, z: -1, nx: 0, nz: 1 }, p: new THREE.Vector3(1, 1, -1), y: 1 }, rocket);
  assert.equal(calls.explode, 1, 'fx.explode');
  assert.equal(calls.fire.length, 2, 'car explosion blast + warhead blast');
  assert.equal(calls.fire[0].o.source, v, 'first blast from the car');
  assert.equal(calls.fire[1].o.panicR, 45); assert.equal(calls.fire[1].o.bang, false);
  assert.deepEqual(calls.panic, [[16, 4], [45, 7]], 'one panic per blast, no separate duplicate');
  assert.equal(calls.bang.length, 2, 'blast (car) + shot (rocket)');
  assert.equal(calls.impact.length, 2, 'car explosion impact + warhead impact');
  return `fire=${calls.fire.length} panic=${calls.panic.length} bang=${calls.bang.length} impact=${calls.impact.length}`;
});

check('E4 virtual breach-room wall hit does not create a breakthrough brick tunnel', () => {
  const { calls, weapon, rocket, ctx } = harness();
  const facade = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshLambertMaterial()); facade.position.set(.5, 1, -1.5); ctx.scene.add(facade);
  const wall = { building: null, mine: true, a: [0, 0], b: [1, 0], kind: 0, off: false };
  weapon._burst({ hit: { kind: 'wall', wall, x: .5, z: 0, nx: 0, nz: 1 }, p: new THREE.Vector3(.5, 1, 0), y: 1 }, rocket);
  assert.equal(calls.breach.length, 0, 'breach.hit must not be called for a virtual room wall');
  assert.equal(ctx.cavities?.length || 0, 0, 'no brick-lined tunnel (ctx.cavities)');
  assert.equal(ctx.broken?.length || 0, 0, 'no breakthrough registered');
  return 'room wall left alone, no brick tunnel';
});


check('E5 store surface: one boom, one panic, one commit; same id and base power to fire.blast', () => {
  const surface = { id: 's1', owners: ['b1'], kind: 'wall', a: [4, -5], b: [4, 5], nx: 1, nz: 0, thickness: .2, y0: -1, y1: 8, faces: [], attachments: [], openings: [] };
  const store = fakeStore([surface]);
  const { calls, weapon, rocket } = harness({ store });
  const out = { id: 's1', kind: 'wall', t: .5, x: 3.9, y: 1.5, z: 1, nx: -1, ny: 0, nz: 0, owner: 'b1' };
  weapon._burst({ hit: { source: 'store', surface, slab: null, hit: out, kind: 'wall', x: 3.9, y: 1.5, z: 1, nx: -1, nz: 0 }, p: new THREE.Vector3(3.9, 1.5, 1), y: 1.5 }, rocket);
  assert.equal(store.commits.length, 1, 'one commit per target'); assert.equal(calls.fire.length, 1, 'one blast');
  assert.equal(calls.boom, 1, 'one boom'); assert.deepEqual(calls.panic, [[45, 7]], 'one panic');
  assert.equal(calls.bang.length, 1, 'one bang'); assert.equal(calls.impact.length, 1, 'one impact');
  assert.equal(calls.breach.length, 0, 'migrated facade skips legacy breach');
  const ev = store.commits[0];
  assert.equal(ev.id, rocket.id); assert.equal(calls.fire[0].o.id, rocket.id, 'same id to fire.blast');
  assert.equal(calls.fire[0].o.targetId, 's1');
  assert.equal(ev.source, 'bazooka'); assert.equal(ev.power, 156000, 'legacy structural momentum 26 * 6000 (x1.8 is agent A store rule)');
  assert.equal(calls.fire[0].o.power, 1.7, 'explosion/fire power stays separate');
  assert.equal(ev.radius, 2.4); assert.equal(ev.blast, true); assert.equal(ev.hit.id, 's1');
  return 'commit=1 boom=1 panic=1 bang=1, id coherent';
});

check('E6 power x1.8 rule stays in the damage layer: weapon passes speed 26 / mass 6000 unchanged', () => {
  const { calls, weapon, rocket } = harness();
  const building = { h: 10, k: 'house', st: 0, p: [[[-1, 0], [1, 0], [1, -1], [-1, -1]]] };
  const wall = { building, a: [0, 0], b: [1, 0], kind: 0 };
  weapon._burst({ hit: { kind: 'wall', wall, x: .5, z: 0, nx: 0, nz: 1 }, p: new THREE.Vector3(.5, 1, 0), y: 1 }, rocket);
  assert.equal(calls.breach.length, 1);
  assert.equal(calls.breach[0].speed, 26); assert.equal(calls.breach[0].mass, 6000); assert.equal(calls.breach[0].blast, true);
  assert.equal(calls.fire[0].o.power, 1.7);
  return 'legacy breach payload unchanged';
});

// Minimal DOM/canvas stand-ins so layers/fire.js can run its blast logic under Node.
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

async function fireHarness(store) {
  stubDom();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 2); scene.add(camera);
  const calls = { panic: [], hurt: [], knock: [], wake: [], commits: store.commits };
  const people = [
    { x: 2, z: 0, fl: 0, hidden: false, name: 'down' },
    { x: 2, z: 0, fl: 3.3, hidden: false, name: 'up' },
  ];
  const looseDown = { px: 2, py: .5, pz: 0, mass: 2, name: 'down' };
  const looseUp = { px: 2, py: 3.8, pz: 0, mass: 2, name: 'up' };
  const wakes = [];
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
    defer: () => {},          // no prewarm in Node
    damageStore: store,
    people: {
      list: people, wake() {}, wakeLight() {},
      hurt(p, amount) { calls.hurt.push(p.name); },
      knock(p) { calls.knock.push(p.name); },
      panic(x, z, r, t) { calls.panic.push([r, t]); },
    },
    loose: { pools: [], forget() {}, rest() {}, near: () => [looseDown, looseUp], wake(t) { wakes.push(t.name); return { ...t, on: true, rb: { setLinvel() {}, setAngvel() {} } }; } },
    indoorProps: { live: [] },
    player_: null,
  };
  ctx.props = { near: () => [], knock: () => false };
  const update = await addFire(ctx);
  return { ctx, calls, wakes, update };
}

check('E7 people and objects are protected by an intact slab', async () => {
  const slab = { id: 'slabUp', owners: ['b1'], polygon: [[-10, -10], [10, -10], [10, 10], [-10, 10]], y0: 3, y1: 3.3, holes: [], kind: 'floor' };
  const store = fakeStore([slab]);
  const { ctx, calls, wakes, update } = await fireHarness(store);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, panicR: 45, panicT: 7, bang: false });
  update(.1);
  assert.ok(calls.hurt.includes('down'), 'person on the blast level is hurt');
  assert.ok(calls.knock.includes('down'), 'person on the blast level is knocked');
  assert.ok(!calls.hurt.includes('up') && !calls.knock.includes('up'), 'person behind the intact slab is protected');
  assert.deepEqual(wakes, ['down'], 'only the loose thing on the blast level is woken');
  // a through opening in the slab lets the blast reach the upper person
  slab.holes = [[[-10, -10], [10, -10], [10, 10], [-10, 10]]];     // whole slab opened
  calls.hurt.length = 0; calls.knock.length = 0; wakes.length = 0;
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, panicR: 45, panicT: 7, bang: false });
  update(.1);
  assert.ok(calls.hurt.includes('up') && calls.knock.includes('up'), 'through opening lets the radial damage pass');
  assert.ok(wakes.includes('up'), 'loose thing upstairs reached through the opening');
  return 'intact slab blocks people and objects; opening lets them through';
});

check('E8 blast registry: one commit per target with legacy radial power 70000*kk^2, target not duplicated, blocked order', async () => {
  const wall = { id: 'w1', owners: ['b1'], kind: 0, a: [1, -5], b: [1, 5], nx: -1, nz: 0, thickness: .4, y0: -1.5, y1: 8, faces: [], attachments: [], openings: [] };
  const store = fakeStore([wall]);
  const blockedCalls = []; store.spaces.blocked = (...a) => { blockedCalls.push(a); return false; };
  const { ctx, update } = await fireHarness(store);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-x', panicR: 45, panicT: 7, bang: false });
  update(.5);
  assert.equal(store.commits.length, 1, 'one commit for the nearby wall');
  assert.equal(store.commits[0].hit.id, 'w1'); assert.equal(store.commits[0].source, 'blast');
  assert.equal(store.commits[0].power, 70000, 'radial structural power 70000 * kk^2 with kk=1');
  assert.equal(store.commits[0].blast, false, 'radial legacy damage is not doubled by the direct blast boost');
  // the blocking segment stops just before the candidate wall volume so the candidate does not occlude itself
  const L = Math.hypot(1, -.15), k = 1 - .28 / L, ex = k, ey = 1 - .15 * k;
  assert.ok(blockedCalls.some(a => a.length === 6 && a[0] === 0 && a[1] === 1 && a[2] === 0 && Math.abs(a[3] - ex) < 1e-6 && Math.abs(a[4] - ey) < 1e-6 && a[5] === 0), 'spaces.blocked called as (x0,y0,z0,x1,y1,z1) before the candidate: ' + JSON.stringify(blockedCalls.filter(a => a.length === 6)));
  assert.ok(store.commits[0].id.startsWith('blast-x:'), 'blast id carried to the commit: ' + store.commits[0].id);
  // the same projectile that struck the wall directly passes its target id: the radial blast must not commit it again
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-y', targetId: 'w1', panicR: 45, panicT: 7, bang: false });
  update(.5);
  assert.equal(store.commits.length, 1, 'target already hit by the rocket is skipped by the radial blast');
  return 'single commit per target, power 70000, blocked order x,y,z';
});

check('E9 regressione: il solaio bersaglio non viene escluso dall\'occlusione e le coordinate di sightBlocked sono giuste', async () => {
  const slab = { id: 'slabTarget', owners: ['b1'], polygon: [[-5, -5], [5, -5], [5, 5], [-5, 5]], y0: .2, y1: .5, holes: [], kind: 'floor' };
  const store = fakeStore([slab]);
  const { ctx, update } = await fireHarness(store);
  ctx.fire.blast(0, 0, { power: 1.7, height: 0, id: 'blast-slab', panicR: 45, panicT: 7, bang: false });
  update(.5);
  assert.equal(store.commits.length, 1, 'the targeted slab is committed, not treated as its own occluder');
  assert.equal(store.commits[0].hit.id, 'slabTarget');
  assert.equal(store.commits[0].power, 70000, 'radial structural power stays 70000 * kk^2');
  return 'slab target committed once with radial power';
});

for (const [name, fn] of checks) {
  try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); }
  catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0,2).join(' | ')); }
}
const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
