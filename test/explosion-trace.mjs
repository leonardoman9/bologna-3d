// Offline trace of one bazooka explosion through the real lib/weapon-bazooka.js burst() (without WebGL / models):
// checks duplicate panics/bangs removed and the damage/event order kept.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
console.warn = () => {};
const THREE = await import('three');
const { createBazooka } = await import('../lib/weapon-bazooka.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0,2).join(' | ')); } };

function harness() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const calls = { fire: [], panic: [], bang: [], impact: [], breach: [], towers: [], explode: 0, order: [] };
  const ctx = {
    scene, camera, mode: 'walk', player: { x: 0, z: 0 },
    geo: { height: () => 0, floor: () => 0, vfloor: () => 0, below: () => null, holes: [], indoors: () => false, solid: { near: () => [] }, walls: { near: () => [] }, posts: { near: () => [] }, inBuilding: () => false, walkIn: [] },
    audio: { play() {} }, craters: { make: () => null }, graffiti: { scrape() {} },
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
  const weapon = createBazooka(ctx);
  const rocket = { dir: new THREE.Vector3(0, 0, -1) };
  return { calls, weapon, rocket, ctx };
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

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
