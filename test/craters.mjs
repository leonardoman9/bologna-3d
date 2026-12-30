// Offline checks for cumulative craters (lib/craters.js): 0.30 s formation from the current deformation,
// geometry/floor sync, saturating cumulative depth, lateral extension, fused fields, irregular deterministic noise,
// slot reuse caps live fields at MAX=24, closed-building/upper-level refusal, floors indoors, shared shader mask, no leftover per-frame work.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { createCraters } = await import('../lib/craters.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, e.stack.split('\n').slice(0, 3).join(' | ')); } };

function harness(opts = {}) {
  const scene = new THREE.Scene();
  const geo = {
    building: false, inside: false, road: 0, floorValue: 0,
    inBuilding() { return this.building; }, indoors() { return this.inside; },
    roadFloor() { return this.road; }, wallDistance() { return 10; },
    floor0: 0,
  };
  geo.floor = opts.floor || function (x, z, y) { return geo.floorValue; };
  geo.vfloor = opts.vfloor || function (v, x, z) { return 0; };
  if (opts.floorFor) geo.floorFor = opts.floorFor;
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

check('C3 overlap keeps one field; slot reuse caps live craters at MAX=24', () => {
  const { craters, scene } = harness();
  const a = craters.make(0, 0, 2.4); assert.ok(a);
  const b = craters.make(1, 0, 2.4); assert.equal(b, a, 'overlapping crater returns the same fused field');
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

check('C5 closed building, raised paving refuse; a low deck is refused while a sidewalk on terrain is dug', () => {
  const { craters, geo } = harness();
  geo.building = true; assert.equal(craters.make(0, 0, 2.4), null, 'indoor building'); geo.building = false;
  geo.road = .2; assert.equal(craters.make(0, 0, 2.4), null, 'raised paving'); geo.road = 0;
  geo.floor0 = .3;
  const h2 = harness(); h2.geo.floor = () => .3;
  const c2 = createCraters({ ...h2.ctx, geo: { ...h2.geo, floor: () => .3 } });
  assert.equal(c2.make(0, 0, 2.4), null, 'floor not at street level');
  // true low structural deck (roadFloor .35) refuses, even when it covers only part of the footprint
  const deck = harness(); deck.geo.road = .35;
  assert.equal(deck.craters.canMake(0, 0, 2.4), false, 'low deck refused');
  assert.equal(deck.craters.make(0, 0, 2.4), null);
  const partial = harness(); let checks = 0;
  partial.geo.roadFloor = (x, z) => { checks++; return z >= 1.5 ? .2 : 0; };
  assert.equal(partial.craters.canMake(0, 0, 2.4), false, 'low deck edge blocks the footprint');
  assert.ok(checks > 0, 'support checks sampled');
  // ordinary sidewalk/kerb lies on the external terrain at local 0: accepted even with an empty road grid
  const walk = harness(); walk.geo.road = 0; walk.geo.roads = { _near: () => [] };
  const w = walk.craters.make(0, 0, 2.4); assert.ok(w, 'sidewalk on terrain accepted without road grid');
  walk.craters.update(1); assert.ok(walk.craters.depth(0, 0) < -.2, 'sidewalk crater digs');
  return 'deck .35 refused; sidewalk accepted';
});

check('C6 no residual update work after formation', () => {
  const { craters } = harness();
  const c = craters.make(0, 0, 2.4); assert.ok(c);
  craters.update(.3);
  assert.equal(craters.forming.length, 0);
  const vPos = c.pos.version, vLumps = c.mesh.geometry.attributes.position.version;
  let lumps = null; for (const o of craters.list[0].mesh.parent.children) if (o.isInstancedMesh) lumps = o;
  const vMat = lumps?.instanceMatrix.version ?? 0;
  for (let i = 0; i < 5; i++) assert.equal(craters.update(.016), false);
  assert.equal(c.pos.version, vPos, 'no vertex upload'); assert.equal(c.mesh.geometry.attributes.position.version, vLumps);
  if (lumps) assert.equal(lumps.instanceMatrix.version, vMat, 'no instance upload');
  return 'idle update returns false without touching buffers';
});

check('C7 overlapping impacts deepen cumulatively and saturate (bounded, shrinking steps)', () => {
  const { craters, geo } = harness();
  const a = craters.make(0, 0, 2.4); craters.update(1);
  const d1 = -craters.depth(0, 0);
  assert.ok(near(d1, a.D, 1e-3), `single depth ${d1}`);
  const b = craters.make(.2, .1, 2.4); assert.equal(b, a); assert.equal(craters.list.length, 1);
  craters.update(1);
  const d2 = -craters.depth(0, 0);
  assert.ok(d2 > d1 + 1e-3, `second hit deepens ${d1.toFixed(3)} -> ${d2.toFixed(3)}`);
  let prev = d2, prevStep = d2 - d1, steps = 0;
  for (let i = 0; i < 12; i++) {
    craters.make(0, 0, 2.4); craters.update(1);
    const d = -craters.depth(0, 0);
    assert.ok(d >= prev - 1e-5, 'depth never shrinks');
    const step = d - prev;
    if (step > 1e-5) { assert.ok(step <= prevStep + 1e-5, `steps shrink ${prevStep} -> ${step}`); prevStep = step; steps++; }
    prev = d;
  }
  assert.ok(prev > d2 + 1e-3, 'more hits still deepen before saturation');
  assert.ok(prev <= 1.5 * a.D + 1e-3, `saturated depth ${prev.toFixed(3)} <= cap ${(1.5 * a.D).toFixed(3)}`);
  assert.equal(craters.list.length, 1);
  assert.ok(near(geo.floor(0, 0), -prev, 2e-3), 'geo.floor follows cumulative depth');
  return `${d1.toFixed(2)} -> ${d2.toFixed(2)} -> ${prev.toFixed(2)} (cap ${(1.5 * a.D).toFixed(2)}), ${steps} shrinking steps`;
});

check('C8 lateral impact extends the same field; animation starts from current deformation', () => {
  const { craters, geo } = harness();
  const a = craters.make(0, 0, 2.4); craters.update(1);
  const D = -craters.depth(0, 0), oldMaxX = a.x0 + (a.cols - 1) * .125;
  const overlapBefore = craters.depth(1.5, 0);
  const b = craters.make(3, 0, 2.4); assert.equal(b, a);
  assert.equal(craters.list.length, 1, 'one fused field');
  assert.ok(a.x0 + (a.cols - 1) * .125 > oldMaxX + 1, 'grid extends laterally');
  // at t=0 the old bowl is still there (not reset) and the new area is still flat
  const at0 = craters.depth(0, 0), new0 = craters.depth(3, 0);
  assert.ok(at0 < -D * .80, `old depth preserved at t=0 (${at0.toFixed(3)} vs ${(-D).toFixed(3)})`);
  assert.ok(near(new0, 0, .08), `new area starts from 0 (${new0.toFixed(4)})`);
  assert.equal(a.k, 0); assert.equal(craters.forming.length, 1);
  craters.update(.15);
  const atMid = craters.depth(0, 0), newMid = craters.depth(3, 0);
  assert.ok(atMid <= at0 + 2e-3, 'old bowl does not jump back up while animating');
  assert.ok(newMid < -D * .35 && newMid > -D * .95, `new bowl halfway ${newMid.toFixed(3)}`);
  craters.update(.15);
  const atEnd = craters.depth(0, 0), newEnd = craters.depth(3, 0), overlapAfter = craters.depth(1.5, 0);
  assert.ok(atEnd <= at0 + 2e-3, `old centre does not rise ${at0.toFixed(3)} -> ${atEnd.toFixed(3)}`);
  assert.ok(overlapAfter < overlapBefore - .01, `overlap zone deepens ${overlapBefore.toFixed(3)} -> ${overlapAfter.toFixed(3)}`);
  assert.ok(newEnd < -D * .8, `new centre reaches depth ${newEnd.toFixed(3)}`);
  assert.ok(craters.depth(5, 0) < -.15, 'hole extends to x=5');
  assert.ok(near(geo.floor(3, 0), newEnd, 1e-3), 'floor synced after lateral impact');
  return `old ${(-at0).toFixed(2)} -> ${(-atEnd).toFixed(2)}, new 0 -> ${(-newEnd).toFixed(2)}`;
});

check('C9 two nearby craters fuse into one continuous field and one mesh', () => {
  const { craters, geo, scene } = harness();
  const a = craters.make(0, 0, 2.4); craters.update(1);
  const b = craters.make(4.2, 0, 2.4); assert.equal(b, a);
  assert.equal(craters.list.length, 1, 'merged into one field');
  craters.update(1);
  let prev = null, maxJump = 0, minBetween = 0;
  for (let x = -2.2; x <= 6.5; x += .1) {
    const h = geo.floor(x, 0); assert.ok(Number.isFinite(h), `finite floor at ${x}`);
    if (prev !== null) maxJump = Math.max(maxJump, Math.abs(h - prev));
    prev = h;
  }
  for (let x = .2; x <= 4.0; x += .2) minBetween = Math.min(minBetween, geo.floor(x, 0));
  assert.ok(maxJump < .30, `continuous profile, max step ${maxJump.toFixed(3)} m per 10 cm`);
  assert.ok(minBetween < -.35, `overlap stays dug between centres (${minBetween.toFixed(3)})`);
  assert.ok(craters.depth(0, 0) < -.5 && craters.depth(4.2, 0) < -.5, 'both centres deep');
  assert.ok(craters.at(2.1, 0, 0) === a && geo.floor(2.1, 0) < 0, 'centre of fused field is a hole');
  const meshes = scene.children.filter(o => o.isMesh && Array.isArray(o.material));
  assert.equal(meshes.length, 1, 'one bowl mesh for both craters');
  return `max step ${maxJump.toFixed(3)} m, overlap ${minBetween.toFixed(2)} m`;
});

check('C10 ten explosions make one continuous field; slabs, deep floors and bridges are untouched', () => {
  const baseFloor = (x, z, y) => { if (y !== undefined) { if (y > 1.5) return 3; if (y < -1.5) return -4; } return 0; };
  const baseVfloor = (v, x, z) => (v?.high ? .8 : 0);
  const baseFloorFor = (p, x, z) => (p?.lift > 2 ? 3 : 0);
  const { craters, geo } = harness({ floor: baseFloor, vfloor: baseVfloor, floorFor: baseFloorFor });
  let first = null;
  for (let i = 0; i < 10; i++) {
    const c = craters.make(i * 1.5, 0, 2.4); assert.ok(c, `explosion ${i}`);
    if (!first) first = c; else assert.equal(c, first, `explosion ${i} fuses with the field`);
  }
  assert.equal(craters.list.length, 1, 'ten connected explosions share one field');
  craters.update(1);
  assert.equal(craters.forming.length, 0);
  let prev = null, maxJump = 0;
  for (let x = -2.4; x <= 16.0; x += .1) {
    const h = geo.floor(x, 0); assert.ok(Number.isFinite(h), `finite at ${x}`);
    if (prev !== null) maxJump = Math.max(maxJump, Math.abs(h - prev));
    prev = h;
  }
  assert.ok(maxJump < .30, `continuous field, max step ${maxJump.toFixed(3)}`);
  for (let i = 0; i < 10; i++) assert.ok(geo.floor(i * 1.5, 0) < -.35, `centre ${i} dug`);
  for (let x = 0; x <= 13.5; x += .25) assert.ok(geo.floor(x, 0) < 0, `no hole/ridge along chain at ${x}`);
  // upper slabs and underground levels ignore the crater
  assert.equal(geo.floor(3, 0, 3), 3, 'upper floor untouched');
  assert.equal(geo.floor(3, 0, 8), 3, 'higher floor untouched');
  assert.equal(geo.floor(3, 0, -4), -4, 'underground floor untouched');
  assert.equal(geo.floor(3, 0, -2), -4, 'deep floor untouched');
  // bridges / raised vehicle decks ignore it; deep vehicles too
  assert.equal(geo.vfloor({ high: true }, 3, 0), .8, 'raised deck untouched');
  assert.equal(geo.vfloor({ deep: true }, 3, 0), 0, 'underground vehicle untouched');
  assert.ok(near(geo.vfloor({}, 3, 0), geo.floor(3, 0), 1e-4), 'street wheels follow the crater');
  // floorFor (crowd/people) follows street, not lifted people or deep people
  const walker = { deep: false, lift: 0 };
  assert.ok(near(geo.floorFor(walker, 3, 0), geo.floor(3, 0), 1e-4), 'street walker follows crater');
  assert.equal(geo.floorFor({ lift: 3 }, 3, 0), 3, 'lifted person untouched');
  assert.equal(geo.floorFor({ deep: true }, 3, 0), 0, 'deep person untouched');
  return `max step ${maxJump.toFixed(3)} m along 13.5 m chain`;
});

check('C11 fusing fields frees a slot and the next impact reuses it before evicting', () => {
  const { craters, scene } = harness();
  const made = [];
  for (let i = 0; i < 24; i++) { const c = craters.make(i * 12, 0, 2.4); assert.ok(c); made.push(c); craters.update(1); }
  assert.equal(craters.list.length, 24);
  const freedSlot = made[1].slot, oldMesh = made[1].mesh;
  const bridge = craters.make(6, 0, 3.4);
  assert.equal(bridge, made[0], 'new impact fuses two existing fields keeping the older');
  assert.equal(craters.list.length, 23, 'absorbed field frees its slot');
  assert.ok(!craters.list.includes(made[1]));
  assert.ok(!scene.children.includes(oldMesh), 'absorbed field mesh removed');
  craters.update(1);
  const extra = craters.make(1000, 0, 2.4); assert.ok(extra);
  assert.equal(extra.slot, freedSlot, 'free slot reused before eviction');
  assert.equal(craters.list.length, 24);
  assert.ok(craters.list.includes(made[0]), 'oldest field not evicted while a free slot existed');
  assert.ok(craters.list.includes(made[2]), 'other fields intact');
  return `slot ${freedSlot} reused after fusion`;
});

check('C12 deterministic noise/borders/rims/expelled material are repeatable', () => {
  const snap = () => {
    const h = harness();
    const a = h.craters.make(10, 20, 2.4); h.craters.update(1);
    const b = h.craters.make(11.7, 20, 2.4); h.craters.update(1);
    assert.equal(a, b);
    const samples = [];
    for (let x = 6; x <= 15.7; x += .37) for (let z = 16; z <= 24; z += .41) samples.push(h.craters.depth(x, z));
    let lumps = null; for (const o of h.scene.children) if (o.isInstancedMesh) lumps = o;
    return { mask: Array.from(a.mask.subarray(0, Math.min(a.mask.length, 4000))), rim: Array.from(a.rim.slice(0, 4000)),
      exc: Array.from(a.exc.slice(0, 4000)), verts: Array.from(a.pos.array), samples,
      atlas: Array.from(h.craters.atlas().image.data), mats: lumps ? Array.from(lumps.instanceMatrix.array.slice(0, 120)) : [] };
  };
  const A = snap(), B = snap();
  assert.deepEqual(A.mask, B.mask, 'mask noise deterministic');
  assert.deepEqual(A.rim, B.rim, 'rim noise deterministic');
  assert.deepEqual(A.exc, B.exc, 'floor noise deterministic');
  assert.deepEqual(A.verts, B.verts, 'mesh deterministic');
  assert.deepEqual(A.samples, B.samples, 'depth deterministic');
  assert.deepEqual(A.atlas, B.atlas, 'shared mask texture deterministic');
  assert.deepEqual(A.mats, B.mats, 'expelled debris deterministic');
  assert.ok(A.exc.some(v => v > .2), 'has real excavation');
  return `${A.samples.length} samples, ${A.atlas.length} atlas bytes`;
});

check('C13 shader mask is shared and keeps a single discard point', () => {
  const { ctx, craters } = harness();
  const mats = [ctx.groundMaterial, ctx.paintMaterial, ctx.terrainDepth];
  for (const m of mats) assert.ok(m.userData.holes, 'material hooked');
  const infos = mats.map(m => {
    const s = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
    m.onBeforeCompile(s, {}); return s;
  });
  for (const s of infos) {
    assert.ok(s.fragmentShader.includes('tCrater'), 'uses shared mask texture');
    assert.equal((s.fragmentShader.match(/\bdiscard\b/g) || []).length, 1, 'exactly one discard in the clip block');
    assert.ok(s.fragmentShader.includes('vCr'), 'uses world xz');
  }
  assert.ok(infos[0].uniforms.tCrater === infos[1].uniforms.tCrater && infos[1].uniforms.tCrater === infos[2].uniforms.tCrater, 'same uniform object');
  const c = craters.make(0, 0, 2.4); assert.ok(c);
  const tex = craters.atlas();
  assert.ok(tex.image.width * tex.image.height > 1, 'atlas has active size');
  // R8 normalized on the GPU: bytes must be 0/255 so texelFetch().r > .5 discards (0/1 bytes read 1/255)
  assert.ok([...tex.image.data].every(v => v === 0 || v === 255), 'mask bytes are 0/255');
  assert.ok([...tex.image.data].some(v => v / 255 > .5), 'atlas contains active hole mask readable on GPU');
  for (const s of infos) assert.equal(s.uniforms.tCrater.value, tex, 'materials see the updated shared mask');
  return `atlas ${tex.image.width}x${tex.image.height}`;
});


// ---- indoors: a room broken open or a place one walks into digs like the street, on its own floor
const { Geo } = await import('../lib/geo.js');
function indoor({ floor = 0, walk = false, gf, walls = [] } = {}) {
  const geo = new Geo(), ring = [[-6, -6], [6, -6], [6, 6], [-6, 6]], inRoom = (x, z) => Math.abs(x) < 6 && Math.abs(z) < 6;
  geo.add([{ p: [ring], w: ['0000'], h: 12, k: 'house', ...(gf ? { gf } : {}) }]);
  if (floor) geo.floor = (x, z) => inRoom(x, z) ? floor : 0;
  if (walk) geo.walkIn.push(inRoom); else (geo.holes ||= []).push(inRoom);
  for (const [a, b] of walls) geo.addWall(a, b);
  const scene = new THREE.Scene(), restore = [];
  const ctx = { scene, geo, groundMaterial: new THREE.MeshBasicMaterial(), paintMaterial: new THREE.MeshBasicMaterial(), terrainDepth: new THREE.MeshBasicMaterial(),
    damageStore: { onRestore(fn) { restore.push(fn); } } };
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial());
  floorMesh.position.y = floor + .065; scene.add(floorMesh);
  return { geo, scene, ctx, floorMesh, restore, craters: createCraters(ctx) };
}
const dig = (g, x = 0, z = 0) => { const c = g.craters.make(x, z, 3.4, { y: g.geo.floor(x, z), kind: 'ground' }); assert.ok(c, 'no crater'); g.craters.update(1); return c; };

check('C14 a room broken open and a walk-in place dig, on a flat and on a raised floor', () => {
  for (const o of [{}, { walk: true }, { walk: true, floor: 1.2 }]) {
    const g = indoor(o), base = o.floor || 0, c = dig(g);
    assert.ok(g.geo.floor(0, 0) < base - .2, 'the floor follows the bowl');
    assert.ok(g.geo.floor(0, 0, base) < base - .2 && g.geo.floor(0, 0, 3) >= base - 1e-6, 'storeys above are left alone');
    assert.ok(c.mesh.geometry.attributes.position.getY(0) < base - .2 && c.mesh.geometry.attributes.position.getY(0) > base - 1.2, 'bowl drawn from that floor');
    assert.ok(g.floorMesh.material.userData.holes, 'what draws the floor is cut by the mask');
    assert.ok(g.craters.cut(0, base + .065, 0) && !g.craters.cut(0, base + 2, 0) && !g.craters.cut(5, base, 5), 'only the floor under the bowl is gone');
    assert.ok(g.craters.dug(0, 0, base) < -.2 && g.craters.dug(0, 0, base + 3) === 0, 'loose things fall on that floor only');
  }
});

check('C15 porticoes and closed houses stay whole; no bowl under a wall', () => {
  const g = indoor({ walk: true, gf: { g: [], f: [], q: [[[[-6, -6], [6, -6], [6, 6], [-6, 6]]]], o: [], i: [] } });
  assert.equal(g.craters.make(0, 0, 3.4), null, 'portico');
  const shut = indoor(); shut.geo.holes.length = 0; assert.equal(shut.craters.make(0, 0, 3.4), null, 'closed house');
  const near = indoor({ walls: [[[-6, 1.5], [6, 1.5]]] }), c = dig(near);
  assert.ok(c.r * 1.18 < 1.5, 'the bowl stops short of the wall, r=' + c.r);
  assert.equal(indoor({ walls: [[[-6, .5], [6, .5]]] }).craters.make(0, 0, 3.4), null, 'no room at all');
});

check('C16 floor and hole close together: mending, walling up, the oldest recycled', () => {
  const g = indoor(); dig(g);
  for (const fn of g.ctx.menders) fn(() => false); assert.equal(g.craters.list.length, 1, 'near: stays');
  for (const fn of g.ctx.menders) fn(() => true);
  assert.equal(g.craters.list.length, 0); assert.equal(g.geo.floor(0, 0), 0); assert.ok(!g.craters.cut(0, .012, 0), 'floor drawn again');
  dig(g); g.geo.holes.length = 0; for (const fn of g.restore) fn([]); g.craters.update(.1);
  assert.equal(g.craters.list.length, 0, 'the room is walled up: no hole left in it');
  const h = indoor(); dig(h); for (let i = 1; i <= 24; i++) h.craters.make(40 + i * 12, 40, 2.4);
  assert.equal(h.craters.list.length, 24); assert.equal(h.geo.floor(0, 0), 0, 'recycled: floor solid again'); assert.ok(!h.craters.cut(0, .012, 0), 'and drawn again');
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
