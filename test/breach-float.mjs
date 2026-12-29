// Offline checks for the local support graph (lib/indoor.js) and its physics:
// wall/slab -> prop/attachment -> objects resting on them; residual support geometry; dead colliders removed;
// fixed bodies turned dynamic and sleeping bodies woken; restore puts things back without duplicates;
// a prop falls through an opened slab and rests on the next intact one.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { startPhysics } = await import('../lib/physics.js');
const { indoorProps, registerProp, SupportGraph } = await import('../lib/indoor.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); } };

// Minimal store matching A's public API (records in maps, damage openings, onChange/onRestore); one wall and two slabs.
function makeStore() {
  const surfaces = new Map(), slabs = new Map(), damages = new Map(), changeL = [], restoreL = [];
  const wall = { id: 'wall-s', owners: ['house'], kind: 0, a: [0, 0], b: [6, 0], nx: 0, nz: -1, thickness: .3, y0: 0, y1: 4, faces: [], attachments: [] };
  surfaces.set(wall.id, wall);
  const upper = { id: 'slab-up', _isSlab: true, polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 3.0, y1: 3.2, holes: [], owners: ['house'], attachments: [], faces: [] };
  const lower = { id: 'slab-low', _isSlab: true, polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: .2, y1: .4, holes: [], owners: ['house'], attachments: [], faces: [] };
  slabs.set(upper.id, upper); slabs.set(lower.id, lower);
  const get = id => surfaces.get(id) || slabs.get(id) || null;
  const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if (((a[1] > z) !== (b[1] > z)) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const store = {
    surfaces, slabs, damages,
    get, damage(id) { return damages.get(id) || { id, openings: [], lost: [], events: [], hits: 0, total: 0 }; },
    near(x, z, r = 0) {
      const out = [];
      for (const s of slabs.values()) { const p = s.polygon; if (x >= Math.min(...p.map(q => q[0])) - r && x <= Math.max(...p.map(q => q[0])) + r && z >= Math.min(...p.map(q => q[1])) - r && z <= Math.max(...p.map(q => q[1])) + r) out.push(s); }
      for (const s of surfaces.values()) { const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (L * L))); if (Math.hypot(x - s.a[0] - dx * t, z - s.a[1] - dz * t) <= r + s.thickness) out.push(s); }
      return out;
    },
    setOpenings(id, polygons) {
      const prev = damages.get(id) || { id, openings: [], lost: [], events: [], hits: 0, total: 0 };
      const d = { ...prev, openings: polygons.map((poly, i) => ({ id: id + ':o' + i, surfaceId: id, slabId: id, polygon: poly, through: true })), hits: (prev.hits || 0) + 1 };
      damages.set(id, d);
      if (id === 'slab-up') upper.holes = polygons.slice();
      for (const fn of changeL) fn({ type: 'commit', ids: [id], results: [{ applied: true, id }] });
    },
    restore(id) {
      const prev = damages.get(id) || { id };
      damages.set(id, { ...prev, openings: [], lost: [], hits: 0, total: 0 });
      if (id === 'slab-up') upper.holes = [];
      for (const fn of restoreL) fn([id]);
      for (const fn of changeL) fn({ type: 'restore', ids: [id], results: [] });
      return [id];
    },
    onChange(fn) { changeL.push(fn); return () => { const i = changeL.indexOf(fn); if (i >= 0) changeL.splice(i, 1); }; },
    onRestore(fn) { restoreL.push(fn); return () => { const i = restoreL.indexOf(fn); if (i >= 0) restoreL.splice(i, 1); }; },
  };
  return { store, wall, upper, lower };
}
function makeCtx(store) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  camera.position.set(11, 1.7, 11);
  const geo = {
    height: () => 0, inBuilding: () => null,
    walls: { m: new Map(), near: () => [] }, posts: { m: new Map() }, solid: { near: () => [] },
    floor: () => 0,
  };
  const bus = { on() {}, emit() {} };
  const ctx = {
    scene, camera, geo, quality: 2, mode: 'walk', bus,
    player: { x: 11, z: 11, yaw: 0, lift: 0, speed: 0 },
    focus: new THREE.Vector3(11, 0, 11),
    movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    damageStore: store,
  };
  return ctx;
}
function furniture(ctx, x, y, z, w = .6, h = .75, d = .5) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial());
  m.position.set(x, y, z); ctx.scene.add(m); m.updateMatrixWorld(true);
  return registerProp(ctx, m, { mass: 8 });
}

// What has lost its floor never stays in the air (the appliance left hanging in Via Guerrazzi).
const run = (indoor, n = 260) => { for (let i = 0; i < n; i++) indoor.update(1 / 60); };
const bottom = p => p.at.y - p.height / 2;
async function world() {
  const { store } = makeStore(), ctx = makeCtx(store); await startPhysics(ctx);
  const indoor = indoorProps(ctx); assert.ok(indoor.start());
  return { store, ctx, indoor };
}
// a hole under the washer that does not reach the centre of the 3 m floor tile it stands on
const HOLE = [[2.2, 2.2], [3.4, 2.2], [3.4, 3.4], [2.2, 3.4]];
const walkTo = (ctx, indoor, x) => { ctx.player.x = x; ctx.camera.position.x = x; for (let i = 0; i < 4; i++) indoor.update(1.1); };

await check('F1 a hole smaller than a floor tile: nothing rests on the invisible tile', async () => {
  const { store, ctx, indoor } = await world();
  const washer = furniture(ctx, 2.8, 3.212 + .425, 2.8, .6, .85, .6);
  store.setOpenings('slab-up', [HOLE]); run(indoor);
  assert.ok(bottom(washer) < 1, 'washer still in the air at ' + bottom(washer).toFixed(2));
});
await check('F2 walking away does not put a fallen thing back over the hole', async () => {
  const { store, ctx, indoor } = await world();
  const washer = furniture(ctx, 1, 3.212 + .425, 1, .6, .85, .6);
  indoor.body(washer); run(indoor, 1);
  store.setOpenings('slab-up', [[[.2, .2], [2.2, .2], [2.2, 2.2], [.2, 2.2]]]); run(indoor);
  assert.ok(bottom(washer) < 1, 'did not fall in the first place: ' + bottom(washer).toFixed(2));
  walkTo(ctx, indoor, 120); walkTo(ctx, indoor, 11); run(indoor, 120);
  assert.ok(bottom(washer) < 1, 'back in the air at ' + bottom(washer).toFixed(2) + ' with the hole still open');
});
await check('F3 put back home after a repair, it falls again when the floor opens again', async () => {
  const { store, ctx, indoor } = await world();
  const washer = furniture(ctx, 1, 3.212 + .425, 1, .6, .85, .6), hole = [[[.2, .2], [2.2, .2], [2.2, 2.2], [.2, 2.2]]];
  indoor.body(washer); run(indoor, 1);
  store.setOpenings('slab-up', hole); run(indoor);
  indoor.reset(washer); store.restore('slab-up'); run(indoor, 5); indoor.reset(washer);
  assert.ok(Math.abs(bottom(washer) - 3.212) < .05, 'not home: ' + bottom(washer).toFixed(2));
  store.setOpenings('slab-up', hole); run(indoor);
  assert.ok(bottom(washer) < 1, 'hangs at ' + bottom(washer).toFixed(2) + ', support ' + JSON.stringify(washer.support));
});
await check('F4 pushed somewhere else, then the floor opens there: it falls', async () => {
  const { store, ctx, indoor } = await world();
  const washer = furniture(ctx, 1, 3.212 + .425, 1, .6, .85, .6);
  indoor.body(washer); indoor.wake(washer); washer.rb.setTranslation({ x: 3, y: washer.at.y, z: 1 }, true); run(indoor, 200);
  assert.ok(washer.moved && washer.rb.isSleeping() && Math.abs(bottom(washer) - 3.212) < .08, 'not at rest: ' + bottom(washer).toFixed(2));
  store.setOpenings('slab-up', [[[2.2, .2], [3.8, .2], [3.8, 1.8], [2.2, 1.8]]]); run(indoor);
  assert.ok(bottom(washer) < 1, 'still in the air at ' + bottom(washer).toFixed(2));
});
await check('F5 dozed off while falling: it does not stay in the air', async () => {
  const { store, ctx, indoor } = await world();
  const washer = furniture(ctx, 1, 3.212 + .425, 1, .6, .85, .6), other = furniture(ctx, 9, .425, 9, .6, .85, .6);
  indoor.body(washer); indoor.body(other); run(indoor, 1);
  store.setOpenings('slab-up', [[[.2, .2], [2.2, .2], [2.2, 2.2], [.2, 2.2]]]);
  washer.rb.sleep(); indoor.wake(other); run(indoor);
  assert.ok(bottom(washer) < 1, 'still in the air at ' + bottom(washer).toFixed(2));
});
await check('F6 a hole in a hand-made wall brings down what hangs there, and only that; it is not hung back over the hole', async () => {
  const { ctx, indoor } = await world();
  ctx.curated = { niches: [] };
  const sign = furniture(ctx, 8, 2.5, 8, 1.2, .4, 0), far = furniture(ctx, 8, 2.5, 3, 1.2, .4, .1), table = furniture(ctx, 8.4, .375, 8);
  run(indoor, 3);
  ctx.curated.niches.push({ x: 8, y: 2.5, z: 7.9 }); run(indoor);
  assert.ok(bottom(sign) < .2, 'sign still up at ' + bottom(sign).toFixed(2));
  assert.ok(!far.moved && Math.abs(far.at.y - 2.5) < .01, 'a sign away from the hole moved');
  walkTo(ctx, indoor, 120); walkTo(ctx, indoor, 11); run(indoor, 60);
  assert.ok(bottom(sign) < .2, 'hung back on the broken wall');
  ctx.curated.niches.length = 0; walkTo(ctx, indoor, 120); walkTo(ctx, indoor, 11);
  assert.ok(Math.abs(sign.at.y - 2.5) < .01, 'not back once the wall is whole: ' + sign.at.y.toFixed(2));
});
console.log(results.filter(Boolean).length + '/' + results.length);
process.exit(results.every(Boolean) ? 0 : 1);
