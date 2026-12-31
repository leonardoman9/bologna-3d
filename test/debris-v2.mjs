// Offline checks for debris v2: spawns clear of colliders (unilateral wall offset, slab pieces above the slab top),
// no piece frozen in mid-air, support loss on slabs wakes resting pieces (large and tiny crumbs), 100 real impacts
// advance and dispose cleanly with bounded memory/maps/pools and no leaked bodies or Loose entries.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { Pieces, SmallDebris, Debris, supportTopAt } = await import('../lib/debris-pieces.js');
const { startPhysics, engine } = await import('../lib/physics.js');
const { damageStore } = await import('../lib/breach-store.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); } };

function makeStore() {
  const slabs = new Map(), damages = new Map();
  const upper = { id: 'slab-up', _isSlab: true, polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 3.0, y1: 3.2, holes: [], owners: ['house'] };
  const lower = { id: 'slab-low', _isSlab: true, polygon: [[0, 0], [6, 0], [6, 6], [0, 6]], y0: .2, y1: .4, holes: [], owners: ['house'] };
  slabs.set(upper.id, upper); slabs.set(lower.id, lower);
  const inBox = (s, x, z, r = 0) => { const p = s.polygon; let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } return x >= x0 - r && x <= x1 + r && z >= z0 - r && z <= z1 + r; };
  return {
    slabs, damages,
    get(id) { return slabs.get(id) || null; },
    damage(id) { return damages.get(id) || { openings: [], lost: [], events: [], hits: 0, total: 0 }; },
    near(x, z, r = 0) { const out = []; for (const s of slabs.values()) if (inBox(s, x, z, r)) out.push(s); return out; },
    openSlab(id, poly) {
      const s = slabs.get(id); if (!s) return;
      const prev = damages.get(id) || { id, openings: [], lost: [], events: [], hits: 0, total: 0 };
      const d = { ...prev, openings: [{ id: id + ':o' + (prev.openings?.length || 0), surfaceId: id, slabId: id, polygon: poly, through: true }], hits: (prev.hits || 0) + 1 };
      damages.set(id, d); s.holes = [...(s.holes || []), poly];
    },
    closeAll(id) { const s = slabs.get(id); if (s) s.holes = []; if (damages.has(id)) damages.set(id, { ...damages.get(id), openings: [] }); },
  };
}
function baseCtx(scene, store = null) {
  const camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(20, 1.7, 20);
  const geo = { height: () => 0, inBuilding: () => null, floor: () => 0, walls: { m: new Map(), near: () => [] }, posts: { m: new Map() }, solid: { near: () => [] }, storeys: [] };
  return {
    scene, camera, geo, bus: { on() {}, emit() {} }, quality: 2, mode: 'walk', uniforms: { uNight: { value: 0 } },
    player: { x: 20, z: 20, yaw: 0, lift: 0, speed: 0 }, focus: new THREE.Vector3(20, 0, 20),
    movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } }, renderer: null,
    damageStore: store,
  };
}
const slabCollider = (phys, x, y, z, half = 2.5) => phys.world.createCollider(engine().ColliderDesc.cuboid(half, .05, half).setTranslation(x, y, z).setFriction(.9));
const settle = (ctx, pieces, frames = 180) => { for (let i = 0; i < frames; i++) { ctx.physics.update(1 / 60); pieces.update(1 / 60); } };

await check('V1 spawns clear of the wall collider on one side and inside the real opening span', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  const pieces = new Pieces(ctx, [24, 32, 48]);
  const surface = { id: 'wall-v1', a: [0, 0], b: [10, 0], nx: 0, nz: -1, thickness: .42, y0: 0, y1: 4, owners: ['house'] };
  const opening = { id: 'op-v1', surfaceId: 'wall-v1', through: true, polygon: [[6.4, 1.8], [7.9, 1.8], [7.9, 2.9], [6.4, 2.9]] };
  const damage = { events: [{ id: 'ev-v1', power: 60000, blast: true, dir: { x: 0, y: 0, z: 1 }, x: 7.2, y: 2.3, z: 0 }] };
  const list = pieces.addFromOpening(opening, damage, surface);
  assert.ok(list.length >= 8, 'opening debris spawned');
  // every spawned box (worst rotated footprint) lies fully beyond the wall face on the outward (-z) side
  for (const s of list) {
    const half = .5 * Math.hypot(s.sx, s.sz);
    assert.ok(s.z < 0, 'piece on the outward side, z=' + s.z.toFixed(3));
    assert.ok(-s.z - half >= .21 - 1e-6, 'piece clear of the wall thickness: z=' + s.z.toFixed(3) + ' half=' + half.toFixed(3));
    assert.ok(s.x >= 6.3 && s.x <= 8.0, 'piece inside the real hole span x=' + s.x.toFixed(3));
    assert.ok(s.y >= 1.4 && s.y <= 3.1, 'piece within the hole height band y=' + s.y.toFixed(3));
  }
  const ev = { id: 'hit-v1', source: 'rocket', structural: 30000, blast: true, dir: { x: 0, y: 0, z: 1 }, hit: { id: 'wall-v1', kind: 'wall', t: .4, x: 4, y: 2, z: 0, nx: 0, ny: 0, nz: 1 } };
  const evs = pieces.addFromEvent(ev, surface);
  assert.ok(evs.length > 0, 'event debris spawned');
  for (const s of evs) { const half = .5 * Math.hypot(s.sx, s.sz); assert.ok(s.z < 0 && -s.z - half >= .21 - 1e-6, 'event piece clear of wall, z=' + s.z.toFixed(3)); }
  return `opening=${list.length} event=${evs.length}`;
});

await check('V2 slab opening/event pieces start above the slab top (not inside the slab collider)', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  const pieces = new Pieces(ctx, [24, 32, 48]);
  const slab = { id: 'slab-v2', _isSlab: true, polygon: [[0, 0], [6, 0], [6, 6], [0, 6]], y0: 3.0, y1: 3.2, owners: ['house'] };
  const opening = { id: 'op-slab', surfaceId: 'slab-v2', slabId: 'slab-v2', through: true, polygon: [[1.5, 1.5], [4.5, 1.5], [4.5, 4.5], [1.5, 4.5]] };
  const list = pieces.addFromOpening(opening, { events: [] }, slab);
  assert.ok(list.length > 0, 'slab opening pieces');
  for (const s of list) {
    const bottom = s.y;                       // s.y is the box bottom at spawn
    assert.ok(bottom >= slab.y1 + .02, 'opening piece above slab top: bottom=' + bottom.toFixed(3));
    assert.ok(s.x >= 1.4 && s.x <= 4.6 && s.z >= 1.4 && s.z <= 4.6, 'piece placed in 2D inside slab hole');
  }
  const ev = { id: 'hit-slab', structural: 30000, blast: true, dir: { x: 0, y: -1, z: 0 }, hit: { id: 'slab-v2', kind: 'slab', x: 3, y: 3.2, z: 3, nx: 0, ny: 1, nz: 0 } };
  const evs = pieces.addFromEvent(ev, slab);
  assert.ok(evs.length > 0);
  for (const s of evs) assert.ok(s.y >= slab.y1 + .02, 'event piece above slab top: bottom=' + s.y.toFixed(3));
  return `opening=${list.length} event=${evs.length}`;
});

await check('V3 slab loss wakes resting pieces (big and tiny crumbs), they fall and settle on the lower slab; no air sleep', async () => {
  const scene = new THREE.Scene(), store = makeStore(), ctx = baseCtx(scene, store);
  await startPhysics(ctx);
  const phys = ctx.physics;
  const cUp = slabCollider(phys, 2, 3.15, 2, 2.5), cLow = slabCollider(phys, 3, .35, 3, 3);
  const pieces = new Pieces(ctx, [8, 12, 16]);
  const col = new THREE.Color(0x8a4a33);
  const big = pieces.add(2, 3.2 + .16 / 2 + .03, 2, 0, .4, .16, .12, 6, col, 0, 0, 0, 'stone', 'house');
  const tiny = pieces.add(2.4, 3.2 + .06 / 2 + .03, 2.2, 0, .1, .06, .12, .2, col, 0, 0, 0, 'stone', 'house');
  assert.ok(big && tiny, 'pieces spawned');
  settle(ctx, pieces, 220);
  for (const s of [big, tiny]) {
    assert.equal(s.body, null, 'piece settled to rest');
    assert.ok(s.floorRest && s.supportSlab && s.supportSlab.id === 'slab-up', 'resting piece remembered its slab support');
    const y = s.last[13], bottom = y - s.sy / 2;
    assert.ok(Math.abs(bottom - 3.2) < .12, 'rests on the upper slab, bottom=' + bottom.toFixed(3));
  }
  // break the slab under both, remove its collider, and let the self-probe wake them (no hook called)
  store.openSlab('slab-up', [[1.5, 1.5], [2.8, 1.5], [2.8, 2.8], [1.5, 2.8]]);
  phys.world.removeCollider(cUp, false);
  let fell = false;
  for (let i = 0; i < 240; i++) { phys.update(1 / 60); pieces.update(1 / 60); if (big.body || tiny.body) fell = true; }
  assert.ok(fell, 'support loss woke at least the resting pieces');
  // both must now rest on the lower intact slab, never hanging at the old height or sleeping in the air
  for (const s of [big, tiny]) {
    const y = s.last[13], bottom = y - s.sy / 2;
    assert.ok(bottom < 3.2 - .5, 'piece fell below the opened slab, bottom=' + bottom.toFixed(3));
    assert.ok(Math.abs(bottom - .4) < .14, 'piece rests on the lower intact slab (.4), bottom=' + bottom.toFixed(3));
    if (s.body) { const p = s.body.rb.translation(); assert.ok(Math.abs(p.y - .4) < .35, 'awake position near lower slab'); }
  }
  // explicit wakeWhere wakes immediately on another piece
  const third = pieces.add(2, 3.2 + .08, 2, 0, .3, .16, .12, 4, col, 0, 0, 0, 'stone', 'house');
  // put the upper collider back briefly to rest it, then break and call wakeWhere synchronously
  const cUp2 = slabCollider(phys, 2, 3.15, 2, 2.5);
  settle(ctx, pieces, 120);
  store.openSlab('slab-up', [[1.2, 1.2], [2.9, 1.2], [2.9, 2.9], [1.2, 2.9]]);
  phys.world.removeCollider(cUp2, false);
  assert.ok(pieces.wakeWhere(2, 2, 2.5, 3.2) >= 1, 'wakeWhere woke a resting piece immediately');
  assert.ok(third.body, 'piece is dynamic right after wakeWhere');
  settle(ctx, pieces, 240);
  const y3 = third.last[13], b3 = y3 - third.sy / 2;
  assert.ok(Math.abs(b3 - .4) < .14, 'woken piece landed on the lower slab, bottom=' + b3.toFixed(3));
  // no piece is asleep/sleeping suspended above its real support
  for (const s of pieces.slots) if (s.on && s.body === null && s.floorRest) {
    const sup = supportTopAt(ctx, s.rx, s.rz, s.ry + .3);
    assert.ok(Math.abs(sup - s.restSupport) < .12, 'resting support still valid');
  }
  pieces.clearAll?.();
  pieces.clearWhere(() => true);
  assert.equal(pieces.phys.count, 0, 'no awake bodies leak after clear');
  assert.equal(ctx.loose.entries.size, 0, 'no Loose entries leak after clear');
  return `bigBottom=${(big.last[13] - big.sy / 2).toFixed(2)} tinyBottom=${(tiny.last[13] - tiny.sy / 2).toFixed(2)}`;
});

await check('V4 100 real impacts across the debris facade progress, stay capped and dispose without leaks', async () => {
  const scene = new THREE.Scene(), store = makeStore(), ctx = baseCtx(scene, store);
  await startPhysics(ctx);
  const phys = ctx.physics;
  const cLow = slabCollider(phys, 3, .35, 3, 4);
  const debris = new Debris(ctx, { large: [4, 6, 8], medium: [8, 14, 20], small: [8, 14, 24] });
  const slotCounts = [debris.large.slots.length, debris.medium.slots.length, debris.small.slots.length];
  const wall = { id: 'wall-v4', a: [0, 0], b: [20, 0], nx: 0, nz: -1, thickness: .42, y0: 0, y1: 6, owners: ['house'] };
  const slab = store.slabs.get('slab-up');
  let created = 0, impacts = 0, maxLive = 0, minCreated = Infinity;
  for (let i = 0; i < 100; i++) {
    let res;
    if (i % 4 === 0) {
      const u = 2 + (i % 13) * .8, y = 1.4 + (i % 5) * .35;
      const opening = { id: 'op' + i, surfaceId: wall.id, through: true, polygon: [[u, y], [u + 1.2, y], [u + 1.2, y + .9], [u, y + .9]] };
      res = debris.addOpening(opening, { events: [{ id: 'e' + i, blast: i % 8 === 0, dir: { x: 0, y: 0, z: 1 } }] }, wall, { life: 1.4, tag: 'house' });
      for (const s of res.pieces) { const half = .5 * Math.hypot(s.sx, s.sz); assert.ok(s.z < 0 && -s.z - half >= .21 - 1e-6, 'impact spoil clear of wall'); }
      created += res.pieces.length;
    } else if (i % 4 === 1) {
      const ev = { id: 'ev' + i, source: 'rocket', structural: 12000 + (i % 7) * 4000, blast: i % 3 === 0, dir: { x: 0, y: 0, z: 1 }, hit: { id: wall.id, kind: 'wall', t: .3, x: 2 + (i % 11) * 1.1, y: 1.5 + (i % 4) * .5, z: 0, nx: 0, ny: 0, nz: 1 } };
      res = debris.addEvent(ev, wall, { life: 1.4, tag: 'house' });
      for (const s of res.pieces) { const half = .5 * Math.hypot(s.sx, s.sz); assert.ok(s.z < 0 && -s.z - half >= .21 - 1e-6, 'event spoil clear of wall'); }
      created += res.pieces.length;
    } else if (i % 4 === 2) {
      const cx = 1.5 + (i % 7) * .4, cz = 1.5 + (i % 5) * .4;
      const opening = { id: 'slop' + i, surfaceId: slab.id, slabId: slab.id, through: true, polygon: [[cx, cz], [cx + .8, cz], [cx + .8, cz + .8], [cx, cz + .8]] };
      res = debris.addOpening(opening, { events: [] }, slab, { life: 1.4, tag: 'house' });
      for (const s of res.pieces) assert.ok(s.y >= slab.y1 + .02, 'slab impact spoil above slab');
      created += res.pieces.length;
    } else {
      const f = { id: 'frag' + i, attachmentId: 'frag' + i, kind: i % 8 === 3 ? 'balcony' : 'sill', bounds: { x0: 2, x1: 2.6, y0: 1.2, y1: 1.4, z0: .35, z1: .45 }, centre: [2.3, 1.3, .4], material: { color: new THREE.Color(0xb3a58e) } };
      const s = debris.addFragment(f, { tag: 'house', life: 1.4 });
      if (s) created++;
      res = { pieces: s ? [s] : [] };
    }
    const got = res.pieces ? res.pieces.length : 0;
    if (i % 4 !== 3) { assert.ok(got > 0, 'impact #' + i + ' produced debris'); }
    else { assert.ok(got > 0, 'fragment impact #' + i + ' produced a piece'); }
    minCreated = Math.min(minCreated, got);
    impacts++;
    // advance the model a few frames so bodies move/settle and pools recycle during the run
    for (let k = 0; k < 3; k++) { phys.update(1 / 60); debris.update(1 / 60); }
    maxLive = Math.max(maxLive, debris.large.live, debris.medium.live, debris.small.live);
    assert.ok(debris.large.live <= 8 && debris.medium.live <= 20 && debris.small.live <= 24, 'pools stay within quality cap');
    assert.ok(ctx.loose.entries.size <= slotCounts[0] + slotCounts[1], 'Loose entries bounded by piece slots');
  }
  assert.equal(impacts, 100, 'all 100 impacts processed');
  assert.ok(created > 100, 'every impact created pieces: total=' + created);
  assert.deepEqual([debris.large.slots.length, debris.medium.slots.length, debris.small.slots.length], slotCounts, 'pool arrays never grow');
  // let every piece expire and fade, stepping physics so nothing stays asleep in the air
  for (let i = 0; i < 180; i++) { phys.update(1 / 60); debris.update(1 / 60); }
  assert.equal(debris.large.live, 0, 'large pieces disposed');
  assert.equal(debris.medium.live, 0, 'medium pieces disposed');
  assert.equal(debris.small.live, 0, 'small pieces disposed');
  assert.equal(debris.large.slots.filter(s => s.on).length, 0, 'no large slot left on');
  assert.equal(debris.medium.slots.filter(s => s.on).length, 0, 'no medium slot left on');
  assert.equal(debris.small.slots.filter(s => s.on).length, 0, 'no small slot left on');
  assert.equal(debris.large.phys.count, 0, 'no awake large bodies left');
  assert.equal(debris.medium.phys.count, 0, 'no awake medium bodies left');
  assert.equal(ctx.loose.entries.size, 0, 'no resting Loose entries leaked');
  assert.equal(phys.resting.size, 0, 'no resting fixed colliders leaked');
  assert.equal(phys.awake.size, 0, 'no physics bodies left in the world');
  assert.equal(debris.large.parts.every(p => !p.visible), true, 'instanced meshes hidden when empty');
  assert.ok(debris.fragIds.size <= 512 && debris.fragTags.size <= 512, 'fragment id maps bounded');
  return `impacts=${impacts} created=${created} minPerImpact=${minCreated} maxLive=${maxLive} slots=${slotCounts.join('/')}`;
});

await check('V5 fragment id maps and seen ids stay bounded under many unique fragments/restores', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  const debris = new Debris(ctx, { large: [2, 3, 4], medium: [4, 6, 8], small: [4, 6, 8] });
  for (let i = 0; i < 700; i++) {
    const f = { id: 'f' + i, attachmentId: 'f' + i, kind: 'sill', bounds: { x0: 1, x1: 1.5, y0: 1, y1: 1.1, z0: .3, z1: .35 }, centre: [1.25, 1.05, .325] };
    debris.addFragment(f, { tag: 'house' });
    if (i % 50 === 49) debris.update(.05);
  }
  assert.ok(debris.fragIds.size <= 512, 'fragIds bounded: ' + debris.fragIds.size);
  assert.ok(debris.fragTags.size <= 512, 'fragTags bounded: ' + debris.fragTags.size);
  assert.ok(debris.medium.seenIds.size <= 512 && debris.large.seenIds.size <= 512, 'Pieces seenIds bounded');
  assert.equal(debris.large.slots.length, 4); assert.equal(debris.medium.slots.length, 8); assert.equal(debris.small.slots.length, 8);
  const cleared = debris.clearAll();
  assert.ok(cleared > 0, 'clearAll removed pieces');
  assert.equal(debris.large.live + debris.medium.live + debris.small.live, 0);
  return `fragIds=${debris.fragIds.size} cleared=${cleared}`;
});


await check('V6 real store slabs + real perforation + restore: no test-created colliders, brick rests ~3.28 then ~0.48 on the lower slab', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  await startPhysics(ctx);
  const store = damageStore(ctx); ctx.damageStore = store;
  const owner = { id: 'v6', x: 2, z: -3 };
  const low = store.register({ owners: [owner], polygon: [[0, 0], [6, 0], [6, 6], [0, 6]], y0: .2, y1: .4, holes: [] });
  const up = store.register({ owners: [owner], polygon: [[0, 0], [4, 0], [4, 4], [0, 4]], y0: 3.0, y1: 3.2, holes: [] });
  assert.ok(low?.id && up?.id, 'real slabs registered');
  const pieces = new Pieces(ctx, [8, 12, 16]);
  const col = new THREE.Color(0x8a4a33);
  const brick = pieces.add(2, 3.31, 2, 0, .4, .16, .12, 6, col, 0, 0, 0, 'stone', 'house');
  settle(ctx, pieces, 240);
  const onUpper = brick.last[13];
  assert.ok(Math.abs(onUpper - 3.28) < .06, 'brick centre ~3.28 on registered upper slab, got ' + onUpper.toFixed(3));
  assert.equal(pieces.phys.count, 0, 'brick at rest on the slab, not falling to the street');
  // real perforation through store.commit on the slab (no collider created by the test)
  const r = store.commit({ id: 'v6-slab-hit', source: 'bazooka', power: 156000, radius: 1.5, blast: false, time: 1, hit: { id: up.id, kind: 'slab', x: 2, y: 3.2, z: 2, nx: 0, ny: 1, nz: 0, owner: up.id } });
  assert.equal(r.applied, true, 'real slab commit applied');
  assert.ok((store.damage(up.id).openings || []).length > 0 || (store.get(up.id).holes || []).length > 0, 'real hole generated');
  assert.ok(supportTopAt(ctx, 2, 2, 3.5) < 1, 'model support under the hole dropped to the lower slab');
  settle(ctx, pieces, 150);
  const onLower = brick.last[13];
  assert.ok(Math.abs(onLower - .48) < .07, 'brick fell through the real hole and rests ~0.48 on the lower slab, got ' + onLower.toFixed(3));
  // mend/restore: the upper slab is whole again and its local colliders come back for a new brick
  store.restore([up.id]);
  assert.equal((store.get(up.id).holes || []).length, 0, 'mend cleared slab holes');
  const brick2 = pieces.add(2, 3.31, 2, 0, .4, .16, .12, 6, col, 0, 0, 0, 'stone', 'house');
  settle(ctx, pieces, 240);
  assert.ok(Math.abs(brick2.last[13] - 3.28) < .07, 'after restore a new brick rests on the upper slab again, got ' + brick2.last[13].toFixed(3));
  pieces.clearWhere(() => true);
  return `upper=${onUpper.toFixed(2)} lower=${onLower.toFixed(2)} restored=${brick2.last[13].toFixed(2)}`;
});

await check('V7 direct polygon arrays and vanished store records wake with and without a change listener; support is re-found', async () => {
  for (const withListener of [false, true]) {
    const scene = new THREE.Scene(), store = makeStore(), ctx = baseCtx(scene, store);
    await startPhysics(ctx);
    const pieces = new Pieces(ctx, [4, 6, 8]);
    // listener variant: simulate the layer onChange/onSlabChange hook waking nearby debris immediately
    const origOpen = store.openSlab;
    if (withListener) store.openSlab = (id, poly) => { origOpen(id, poly); pieces.wakeWhere(2, 2, 2.5, 3.2); };
    const col = new THREE.Color(0x8a4a33);
    // direct array hole in slab.holes (as breach-store publishSlabHoles does)
    const a = pieces.add(2, 3.31, 2, 0, .4, .16, .12, 6, col, 0, 0, 0, 'stone', 'house');
    settle(ctx, pieces, 220);
    assert.ok(Math.abs(a.last[13] - 3.28) < .06, 'rested on upper slab before raw hole');
    store.openSlab('slab-up', [[0, 0], [4, 0], [4, 4], [0, 4]]);   // pushes a direct polygon array
    settle(ctx, pieces, 90);
    assert.ok(Math.abs(a.last[13] - .48) < .07, 'raw direct polygon hole wakes and falls to the lower slab (' + withListener + '), got ' + a.last[13].toFixed(3));
    // vanished record (stream/zone unload): delete the slab record; piece must wake and fall
    pieces.clearWhere(() => true);
    store.closeAll('slab-up'); // clear holes so it can rest again
    const b = pieces.add(2, 3.31, 2, 0, .4, .16, .12, 6, col, 0, 0, 0, 'stone', 'house');
    settle(ctx, pieces, 220);
    assert.ok(Math.abs(b.last[13] - 3.28) < .06, 'rested again before record removal');
    store.slabs.delete('slab-up');
    settle(ctx, pieces, 90);
    assert.ok(Math.abs(b.last[13] - .48) < .07, 'vanished store record wakes and falls to the lower slab (' + withListener + '), got ' + b.last[13].toFixed(3));
    pieces.clearWhere(() => true);
  }
  return 'raw+removed x listener/no-listener: both fall to lower slab';
});

await check('V8 fade shrinks around the local support point, never pulling the piece down to world y=0', async () => {
  const scene = new THREE.Scene(), store = makeStore(), ctx = baseCtx(scene, store);
  await startPhysics(ctx);
  const pieces = new Pieces(ctx, [4, 6, 8]);
  const col = new THREE.Color(0x8a4a33);
  const s = pieces.add(2, 3.31, 2, 0, .4, .16, .12, 6, col, 0, 0, 0, 'stone', 'house');
  settle(ctx, pieces, 220);
  const rest = s.last[13], bottom0 = rest - s.sy / 2;
  assert.ok(Math.abs(rest - 3.28) < .06 && Math.abs(bottom0 - 3.2) < .06, 'rests on slab top');
  s.life = s.age + 1;      // starts fading next update, halfway through FADE=1.2 after ~0.5 s
  for (let i = 0; i < 30; i++) pieces.update(1 / 60);
  const y = pieces.parts[s.i % 4].instanceMatrix.array[(s.i / 4 | 0) * 16 + 13];
  assert.ok(y > 3.05 && y < 3.35, 'fade stays around the support height (got ' + y.toFixed(3) + '), not 1.94');
  // bottom stays on the support while the columns shrink
  const part = pieces.parts[s.i % 4], base = (s.i / 4 | 0) * 16, arr = part.instanceMatrix.array;
  const ext = .5 * (Math.abs(arr[base + 1]) + Math.abs(arr[base + 5]) + Math.abs(arr[base + 9]));
  assert.ok(Math.abs((y - ext) - bottom0) < .08, 'bottom kept near support during fade: ' + (y - ext).toFixed(3));
  return `rest=${rest.toFixed(2)} midFadeY=${y.toFixed(2)}`;
});

await check('V9 chips lying on a slab that opens fall to the floor below; the pool never passes its cap; only one house is cleared', async () => {
  const { heapAt, chipPile } = await import('../lib/debris-pieces.js');
  const scene = new THREE.Scene(), store = makeStore(), ctx = baseCtx(scene, store);
  const c = chipPile(ctx), col = new THREE.Color(1, 1, 1);
  const a = c.rest(2, 3.21, 2, .5, col, 'house'), b = c.rest(5, .41, 5, .5, col, 'other');
  assert.equal(c.awake, 0, 'lying: nothing to tick');
  store.openSlab('slab-up', [[1, 1], [3, 1], [3, 3], [1, 3]]);
  c.wakeWhere(2, 2, 2.5, 3.2); assert.ok(c.awake > 0 && !a.still && b.still, 'the one up there wakes, the one far below does not');
  for (let i = 0; i < 180; i++) c.update(1 / 60);
  assert.ok(Math.abs(a.y - .415) < .02, 'on the floor below: ' + a.y); assert.ok(a.still && c.awake === 0, 'lying again');
  for (let i = 0; i < 3000; i++) c.rest(1 + (i % 7) * .1, .41, 1, .4, col, 'house');
  assert.equal(c.live, c.max[2]); assert.ok(c.mesh.count <= c.max[2]);
  c.clearWhere(tag => tag === 'house'); assert.ok(c.slots.every(q => !q.on || q.tag === 'other'));
  // a full pool gives up what is behind the eyes first
  c.clearWhere(() => true);
  const cam = ctx.camera; cam.position.set(0, 1.7, 0); cam.lookAt(0, 1.7, -10); cam.updateMatrixWorld(true);
  let back = null;
  for (let i = 0; i < c.max[2]; i++) { const q = c.rest(0, 0, i === 500 ? 30 : -10, .4, col, i); if (i === 500) back = q; }
  assert.equal(c.rest(0, 0, -5, .4, col, 'new'), back, 'the one behind is taken');
  ctx.geo.floor = () => 0; c.clearWhere(() => true);
  const laid = heapAt(ctx, 0, 0, 1, 0, 0, 1, 1.2, .1, 'h', false, 1);
  const tall = c.slots.filter(q => q.on).map(q => q.y + .045 * q.size);
  assert.ok(laid >= 40 && laid <= 55 && Math.max(...tall) < .14, `heap of ${laid}, top ${Math.max(...tall).toFixed(3)}`);
  return `laid=${laid}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
