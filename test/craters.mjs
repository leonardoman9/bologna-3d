// Offline checks for animated craters (lib/craters.js): 0.30 s formation, geometry/floor sync, overlap,
// slot reuse, indoor refusal and no leftover per-frame work after formation.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { createCraters } = await import('../lib/craters.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); } };

function harness() {
  const scene = new THREE.Scene();
  const geo = {
    building: false, inside: false, road: 0, floorValue: 0,
    inBuilding() { return this.building; }, indoors() { return this.inside; },
    roadFloor() { return this.road; }, wallDistance() { return 10; },
    floor0: 0,
  };
  geo.floor = function (x, z, y) { return geo.floorValue; };
  geo.vfloor = function (v, x, z) { return 0; };
  let smoke = 0;
  const ctx = {
    scene, geo, groundMaterial: new THREE.MeshBasicMaterial(), paintMaterial: new THREE.MeshBasicMaterial(), terrainDepth: new THREE.MeshBasicMaterial(),
    fx: { smoke() { smoke++; } },
  };
  const craters = createCraters(ctx);
  return { ctx, geo, scene, craters, smoke: () => smoke };
}
const centerY = c => c.mesh.geometry.attributes.position.getY(0);
const near = (a, b, eps = 1e-4) => Math.abs(a - b) <= eps;

check('C1 depth at 0, 150 and 300 ms follows smoothstep', () => {
  const { craters, geo } = harness();
  const c = craters.make(10, 20, 2.4); assert.ok(c);
  assert.equal(craters.depth(10, 20), 0, 'no depth at 0 ms');
  assert.ok(near(centerY(c), 0), 'bowl flat at 0 ms'); assert.ok(near(geo.floor(10, 20), 0));
  assert.equal(c.k, 0); assert.equal(craters.forming.length, 1);
  craters.update(.15);
  const half = -c.D * .5;      // smoothstep(.5) = .5
  assert.ok(near(craters.depth(10, 20), half), `depth at 150 ms ${craters.depth(10, 20)} vs ${half}`);
  assert.ok(near(centerY(c), half), `center vertex at 150 ms ${centerY(c)} vs ${half}`);
  assert.ok(near(geo.floor(10, 20), half), 'geo.floor matches geometry at 150 ms');
  assert.equal(craters.forming.length, 1);
  craters.update(.15);
  const full = -c.D;
  assert.ok(near(craters.depth(10, 20), full), 'depth at 300 ms');
  assert.ok(near(centerY(c), full)); assert.ok(near(geo.floor(10, 20), full));
  assert.equal(craters.forming.length, 0, 'removed from the active list on completion');
  assert.equal(c.k, 1);
  return `D=${c.D.toFixed(3)} -> 0, ${half.toFixed(3)}, ${full.toFixed(3)}`;
});

check('C2 geometry and geo.floor/vfloor agree (center exact, radial within jag amplitude)', () => {
  const { craters, geo } = harness();
  const c = craters.make(-4, 7, 3); assert.ok(c);
  craters.update(1);
  const P = c.mesh.geometry.attributes.position;
  // center vertex exactly matches the physical floor
  assert.ok(near(P.getY(0), -c.D)); assert.ok(near(geo.floor(-4, 7), -c.D));
  // every vertex of the bowl is close to the profile the physics uses (the ragged jag is the only difference)
  let maxDiff = 0;
  for (let i = 1; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), y = P.getY(i);
    const py = geo.floor(x, z);
    maxDiff = Math.max(maxDiff, Math.abs(py - y));
  }
  assert.ok(maxDiff < .20, `max bowl/floor difference ${maxDiff}`);
  const v = { deep: false };
  assert.ok(near(geo.vfloor(v, -4, 7), geo.floor(-4, 7)), 'vfloor matches floor');
  return `max delta ${maxDiff.toFixed(3)} m`;
});

check('C3 overlap keeps one crater; slot reuse caps live craters at MAX=24', () => {
  const { craters, scene } = harness();
  const a = craters.make(0, 0, 2.4); assert.ok(a);
  const b = craters.make(1, 0, 2.4); assert.equal(b, a, 'overlapping crater returns the older one');
  assert.equal(craters.list.length, 1); assert.equal(craters.forming.length, 1);
  craters.update(1); assert.equal(craters.forming.length, 0);
  // fill all 24 slots, far apart so none overlap
  const made = [];
  for (let i = 0; i < 24; i++) {
    const c = craters.make(20 + i * 12, 0, 2.4); assert.ok(c); made.push(c);
    craters.update(1);
  }
  assert.equal(craters.list.length, 24);
  assert.equal(craters.forming.length, 0);
  const oldest = made[0], oldMesh = oldest.mesh;
  const extra = craters.make(20 + 30 * 12, 0, 2.4); assert.ok(extra);
  assert.equal(craters.list.length, 24, 'MAX=24 live slots');
  assert.ok(!craters.list.includes(oldest), 'oldest slot replaced');
  assert.equal(craters.at(20, 0, 0), undefined, 'oldest crater gone from spatial lookup');
  assert.ok(!scene.children.includes(oldMesh), 'old bowl removed from scene');
  craters.update(1); assert.equal(craters.forming.length, 0);
  return `24 live, slot reused at ${extra.r.toFixed(2)} m`;
});

check('C4 formation slots are removed and reused cleanly while still forming', () => {
  const { craters } = harness();
  for (let i = 0; i < 24; i++) craters.make(100 + i * 12, 100, 2.4);
  assert.equal(craters.forming.length, 24);
  craters.update(.1); assert.equal(craters.forming.length, 24);
  // reuse slot 0 while all are still forming
  craters.make(500, 100, 2.4);
  assert.equal(craters.forming.length, 24, 'old forming slot dropped and new one added');
  craters.update(1);
  assert.equal(craters.forming.length, 0, 'all finish in one step');
  return 'forming list bounded by MAX';
});

check('C5 indoor, raised paving and protected ground refuse craters', () => {
  const { craters, geo } = harness();
  geo.building = true; assert.equal(craters.make(0, 0, 2.4), null, 'indoor building'); geo.building = false;
  geo.inside = true; assert.equal(craters.make(0, 0, 2.4), null, 'walk-in interior'); geo.inside = false;
  geo.road = .2; assert.equal(craters.make(0, 0, 2.4), null, 'raised paving'); geo.road = 0;
  geo.floor0 = .3; // wrapper closes over original floor0 at creation; emulate with non-zero floor before creation
  const h2 = harness(); h2.geo.floor = () => .3;
  // createCraters captured floor0 before we could replace it; test through a fresh context
  const c2 = createCraters({ ...h2.ctx, geo: { ...h2.geo, floor: () => .3 } });
  assert.equal(c2.make(0, 0, 2.4), null, 'floor not at street level');
  return 'refusals ok';
});

check('C6 no residual update work after formation', () => {
  const { craters } = harness();
  const c = craters.make(0, 0, 2.4); assert.ok(c);
  craters.update(.3);
  assert.equal(craters.forming.length, 0);
  const vPos = c.pos.version, vLumps = c.mesh.geometry.attributes.position.version;
  // capture matrices buffer version through the scene instanced mesh
  let lumps = null; for (const o of craters.list[0].mesh.parent.children) if (o.isInstancedMesh) lumps = o;
  const vMat = lumps?.instanceMatrix.version ?? 0;
  for (let i = 0; i < 5; i++) assert.equal(craters.update(.016), false);
  assert.equal(c.pos.version, vPos, 'no vertex upload'); assert.equal(c.mesh.geometry.attributes.position.version, vLumps);
  if (lumps) assert.equal(lumps.instanceMatrix.version, vMat, 'no instance upload');
  return 'idle update returns false without touching buffers';
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
