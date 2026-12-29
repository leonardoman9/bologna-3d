// Offline checks for the debris system: pieces born at the real damage position (opening contour, event hit point,
// attachment fragment bounds), capped/recycled pools, three tiers (large rigid pieces, medium physics pool, small
// non-colliding specks), no suspended debris, fall through an opened slab and not through an intact one, no duplicates
// after a second delivery/restore.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { Pieces, SmallDebris, Debris, supportTopAt, DEBRIS_GROUPS } = await import('../lib/debris-pieces.js');
const { startPhysics } = await import('../lib/physics.js');
const G = await import('../lib/breach-geometry.js');
const { shatter } = await import('../lib/shatter.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ?? ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e?.stack || e).split('\n').slice(0, 4).join(' | ')); } };

function baseCtx(scene) {
  const camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(100, 1.7, 100);
  const geo = { height: () => 0, inBuilding: () => null, floor: () => 0, walls: { m: new Map(), near: () => [] }, posts: { m: new Map() }, solid: { near: () => [] }, storeys: [] };
  const bus = { on() {}, emit() {} };
  return {
    scene, camera, geo, bus, quality: 2, mode: 'walk', uniforms: { uNight: { value: 0 } },
    player: { x: 100, z: 100, yaw: 0, lift: 0, speed: 0 }, focus: new THREE.Vector3(0, 0, 0),
    movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
    renderer: null,
  };
}
const colors = c => c && c.isColor ? c : new THREE.Color(0x9a8574);

await check('D1 pieces from an opening are born at the real hole (not the wall centre), with capped recycled pool', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  const pieces = new Pieces(ctx, [4, 4, 4]);   // cap 4 for recycling
  const surface = { id: 'wall-test', a: [0, 0], b: [10, 0], nx: 0, nz: -1, thickness: .3, y0: 0, y1: 4, owners: ['house'] };
  // opening local polygon around u = 7.2, y = 2.4 (far from wall centre u=5,y=1.5)
  const opening = { id: 'op-1', surfaceId: 'wall-test', through: true, polygon: [[6.6, 2.0], [7.8, 2.0], [7.8, 2.8], [6.6, 2.8]] };
  const damage = { events: [{ id: 'ev', power: 60000, blast: true, dir: { x: 0, y: 0, z: 1 }, x: 7.2, y: 2.4, z: 0 }] };
  const spawned = pieces.addFromOpening(opening, damage, surface);
  assert.ok(spawned.length > 0 && pieces.live > 0, 'pieces spawned');
  assert.ok(spawned.every(s => s.x >= 6.2 && s.x <= 8.2), 'all pieces start inside the actual opening span, not at wall centre: ' + spawned.map(s => s.x.toFixed(2)).join(','));
  assert.ok(spawned.every(s => s.y >= 1.5 && s.y <= 3.2), 'heights follow the opening band');
  assert.ok(spawned.every(s => s.tag === 'house'), 'pieces carry the surface building tag');
  const meanX = spawned.reduce((a, s) => a + s.x, 0) / spawned.length;
  assert.ok(Math.abs(meanX - 7.2) < .6, 'mean x near hole 7.2 (got ' + meanX.toFixed(2) + ')');
  assert.ok(Math.abs(meanX - 5) > 1.4, 'not generated at the wall midpoint');
  // cap/recycling: never more than 4 live slots, no growth
  const slotsLen = pieces.slots.length;
  for (let k = 0; k < 6; k++) pieces.addFromOpening(opening, damage, surface);
  assert.equal(pieces.live, 4, 'pool capped at quality max');
  assert.equal(pieces.slots.length, slotsLen, 'pool does not grow');
  assert.ok(pieces.slots.every((s, i) => i < 4 && s.age < .001), 'oldest slots reused, ages reset');
  // clear by tag
  const cleared = pieces.clearWhere(t => t === 'house');
  assert.ok(cleared >= 4 && pieces.live === 0, 'clearWhere removes restored building debris');
  return `meanX=${meanX.toFixed(2)} live capped at ${pieces.live + 4}`;
});

await check('D2 event debris uses the event hit point/trajectory (not stale wall coordinates)', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  const pieces = new Pieces(ctx, [24, 30, 40]);
  const surface = { id: 'wall-ev', a: [0, 0], b: [10, 0], nx: 0, nz: -1, thickness: .3, y0: 0, y1: 4, owners: ['house'] };
  const ev = { id: 'hit-1', source: 'bazooka', power: 30000, structural: 30000, blast: true, dir: { x: 0, y: 0, z: 1 }, hit: { id: 'wall-ev', kind: 'wall', t: .23, x: 2.3, y: 1.9, z: 0, nx: 0, ny: 0, nz: 1 } };
  const list = pieces.addFromEvent(ev, surface);
  assert.ok(list.length >= 4, 'event spawned pieces');
  const meanX = list.reduce((a, s) => a + s.x, 0) / list.length, meanZ = list.reduce((a, s) => a + s.z, 0) / list.length;
  assert.ok(list.every(s => Math.abs(s.x - 2.3) < 1.6 && Math.abs(s.y - 1.9) < 1.6), 'pieces around the actual hit point');
  assert.ok(Math.abs(meanX - 2.3) < .5, 'mean x near hit 2.3, got ' + meanX.toFixed(2));
  assert.ok(meanZ < -.1, 'outward normal push (-z) from the hit side, got z=' + meanZ.toFixed(2));
  // slab event: pieces start at slab top, horizontal
  const slab = { id: 'slab-ev', _isSlab: true, polygon: [[0, 0], [6, 0], [6, 6], [0, 6]], y0: 3, y1: 3.2, owners: ['house'] };
  const sev = { id: 'hit-s', source: 'bazooka', power: 30000, blast: true, dir: { x: 0, y: -1, z: 0 }, hit: { id: 'slab-ev', kind: 'slab', x: 4.4, y: 3.2, z: 1.3, nx: 0, ny: 1, nz: 0 } };
  const sl = pieces.addFromEvent(sev, slab);
  assert.ok(sl.length > 0 && sl.every(s => Math.abs(s.x - 4.4) < 1.4 && Math.abs(s.z - 1.3) < .9 && s.y > 2.9 && s.y < 3.8), 'slab pieces around event x,z at slab height');
  return `event meanX=${meanX.toFixed(2)} z=${meanZ.toFixed(2)} slab pieces=${sl.length}`;
});

await check('D3 small decorative debris never collides with each other, rests on intact slabs, falls through an opened slab', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  const upper = { id: 'up', _isSlab: true, polygon: [[2, 2], [5, 2], [5, 5], [2, 5]], y0: 3, y1: 3.2, holes: [], owners: ['h'] };
  const lower = { id: 'low', _isSlab: true, polygon: [[0, 0], [8, 0], [8, 8], [0, 8]], y0: .2, y1: .4, holes: [], owners: ['h'] };
  const slabs = new Map([[upper.id, upper], [lower.id, lower]]), damages = new Map();
  ctx.damageStore = {
    get: id => slabs.get(id) || null, damage: id => damages.get(id) || { openings: [] },
    near: (x, z, r = 0) => [...slabs.values()].filter(s => { const p = s.polygon; return x >= Math.min(...p.map(q => q[0])) - r && x <= Math.max(...p.map(q => q[0])) + r && z >= Math.min(...p.map(q => q[1])) - r && z <= Math.max(...p.map(q => q[1])) + r; }),
  };
  const small = new SmallDebris(ctx, [8, 12, 20]);
  assert.equal(small.phys, undefined, 'small specks have no rigid bodies');
  const col = new THREE.Color(0x9a8574);
  const a = small.add(3.5, 4.2, 3.5, 0, 0, 0, .08, col, 'house', 30);     // over the intact upper slab
  const b = small.add(1.0, 2.0, 1.0, 0, 0, 0, .08, col, 'house', 30);     // outside the upper slab, over the lower one
  for (let i = 0; i < 220; i++) small.update(1 / 60);
  assert.ok(Math.abs(a.y - (3.2 + .08 * .45)) < .06, 'speck rested on the intact upper slab top, y=' + a.y.toFixed(3));
  assert.ok(Math.abs(b.y - (.4 + .08 * .45)) < .06, 'speck rested on the intact lower slab, not through it: y=' + b.y.toFixed(3));
  assert.equal(a.sleep, true); assert.equal(b.sleep, true);
  // open the upper slab under the first speck: it must fall through the hole and land on the lower intact slab
  damages.set('up', { openings: [{ id: 'o1', surfaceId: 'up', slabId: 'up', through: true, polygon: [[3, 3], [4, 3], [4, 4], [3, 4]] }] });
  let minA = Infinity;
  for (let i = 0; i < 260; i++) { small.update(1 / 60); minA = Math.min(minA, a.y); }
  assert.ok(Math.abs(a.y - (.4 + .08 * .45)) < .06, 'speck fell through the opened floor onto the lower intact slab, y=' + a.y.toFixed(3));
  assert.ok(Math.abs(b.y - (.4 + .08 * .45)) < .06, 'the other speck stayed on the same lower floor');
  // no speck suspended in mid-air: everything is at rest on a support top (or still moving under gravity)
  for (const s of small.slots) if (s.on && s.sleep) { const top = supportTopAt(ctx, s.x, s.z, s.y + s.size * .5); assert.ok(Math.abs(s.y - (top + s.size * .45)) < .07, 'resting speck is exactly on its surface'); }
  // recycled ring: never more slots than the cap, no growth
  const len = small.slots.length;
  for (let i = 0; i < 40; i++) small.add(1 + i * .01, 3, 1, 0, 0, 0, .05, col, 'house', 3);
  assert.equal(small.slots.length, len, 'specks pool fixed');
  assert.ok(small.live <= 20, 'specks capped by quality');
  const removed = small.clearWhere(t => t === 'house');
  assert.ok(removed > 0 && small.live === 0 && small.mesh.visible === false, 'clearWhere empties specks and hides the mesh');
  return `upper rest y=${(3.2 + .08 * .45).toFixed(2)}, fell to ${(.4 + .08 * .45).toFixed(2)} (min ${minA.toFixed(2)}), cap=${len}`;
});

await check('D4 three tiers + B attachment fragment spawns once at its real bounds; restore clears and allows a fresh fall', async () => {
  // real breach-geometry with a small fake store, as in test/plan-panels.mjs
  function quad(x0, x1, y0, y1, z = 0) {
    const P = [x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 3, 4, 5]); g.computeBoundingSphere(); return g;
  }
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  const surfaces = new Map(), damages = new Map(), fragments = [];
  let geo = null;
  const store = {
    surfaces, fragments,
    register(s) { surfaces.set(s.id, s); return s; }, get(id) { return surfaces.get(id) || null; },
    damage(id) { return damages.get(id) || { openings: [], lost: [], hits: 0, total: 0, revision: 0 }; },
    commit(ev) {
      const S = surfaces.get(ev.surfaceId); const res = geo.rebuild(S, { openings: ev.openings }); res.commit();
      damages.set(S.id, { openings: ev.openings, lost: [], hits: 1, total: 1, revision: 1 }); return res;
    },
    restore(ids) { for (const raw of [].concat(ids)) { const id = typeof raw === 'string' ? raw : raw.id; damages.set(id, { openings: [], lost: [], hits: 0, total: 0, revision: 2 }); geo.restore(geo.surfaces.get(id)?.rec || id); } },
    near: () => [...surfaces.values()],
    onFragments(list) { fragments.push(...list); },
  };
  geo = G.createGeometry({ scene }, store);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const wall = new THREE.Mesh(quad(0, 8, 0, 4), mat); wall.updateMatrixWorld(true); scene.add(wall);
  const surface = geo.registerSurface({ a: [0, 0], b: [8, 0], nx: 0, nz: 1, owners: ['houseX'], floor: 0, y0: 0, y1: 4, faces: [{ mesh: wall, offset: 0, material: mat, role: 'facade' }] });
  const balc = new THREE.Mesh(quad(3.4, 5.6, 1.8, 2.55, .55), new THREE.MeshLambertMaterial({ vertexColors: true })); balc.updateMatrixWorld(true); scene.add(balc);
  const supL = { surfaceId: surface.id, u0: 3.5, u1: 4.0, y0: .9, y1: 1.25 };
  const supR = { surfaceId: surface.id, u0: 5.0, u1: 5.5, y0: .9, y1: 1.25 };
  geo.registerAttachment({ id: 'balc-1', kind: 'balcony', surfaceId: surface.id, supports: [supL, supR], faces: [{ mesh: balc, first: 0, count: 6 }], owners: ['houseX'] });
  const rect = (id, u0, u1, y0, y1) => ({ id, polygon: [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], through: true });
  // one bracket only: balcony stays, no fragment
  store.commit({ type: 'damage', surfaceId: surface.id, openings: [rect('o1', 3.5, 4.0, .9, 1.25)] });
  assert.equal(fragments.length, 0, 'balcony survived one lost bracket');
  // both brackets: balcony loses every support and B emits its real fragment
  store.commit({ type: 'damage', surfaceId: surface.id, openings: [rect('o1', 3.5, 4.0, .9, 1.25), rect('o2', 5.0, 5.5, .9, 1.25)] });
  const frag = fragments.find(f => f.attachmentId === 'balc-1');
  assert.ok(frag && frag.bounds && frag.centre, 'balcony fragment delivered');
  assert.ok(Math.abs(frag.centre[0] - 4.5) < .05 && Math.abs(frag.centre[1] - 2.175) < .05 && Math.abs(frag.bounds.z0 - .55) < .05, 'fragment carries actual bounds/centre');
  // three-tier debris facade
  const debris = new Debris(ctx, { large: [4, 6, 8], medium: [8, 12, 16], small: [8, 12, 16] });
  const beforeLarge = debris.large.live, beforeMedium = debris.medium.live, beforeSmall = debris.small.live;
  const piece = debris.addFragment(frag, { tag: 'houseX' });
  assert.ok(piece, 'balcony spawned a debris piece');
  assert.equal(debris.large.live, beforeLarge + 1, 'big fragment goes to the rigid large tier');
  assert.equal(debris.medium.live, beforeMedium, 'nothing added to medium tier for a balcony');
  assert.ok(debris.small.live > beforeSmall, 'dust/splinters added to the recycled speck tier');
  const slot = debris.large.slots.find(s => s.on);
  assert.ok(Math.abs(slot.x - 4.5) < .06 && Math.abs(slot.z - .55) < .06, 'piece born at the real fragment centre, not the wall centre');
  assert.ok(Math.abs((slot.y + slot.sy / 2) - 2.175) < .08, 'piece born at the real fragment height');
  // duplicate delivery (same object or same id) does nothing
  assert.equal(debris.addFragment(frag, { tag: 'houseX' }), null, 'duplicate fragment delivery ignored');
  assert.equal(debris.large.live, beforeLarge + 1, 'no duplicated piece');
  // a sill (small fixture) goes to the medium tier; an opening adds medium bricks + small dust
  const sill = { id: 'sill-1', attachmentId: 'sill-1', kind: 'sill', bounds: { x0: 2.0, x1: 2.7, y0: 1.15, y1: 1.3, z0: .1, z1: .2 }, centre: [2.35, 1.225, .15], material: { color: new THREE.Color(0xc4a98a) } };
  const mm = debris.medium.live;
  debris.addFragment(sill, { tag: 'houseX' });
  assert.equal(debris.medium.live, mm + 1, 'small fixture goes to medium pool');
  const op = debris.addOpening({ id: 'o3', polygon: [[6.5, 2.2], [7.3, 2.2], [7.3, 2.8], [6.5, 2.8]], through: true }, { events: [] }, surface, { tag: 'houseX' });
  assert.ok(op.pieces.length > 0 && op.small.length > 0, 'opening adds medium bricks and small dust');
  // restore: clear everything by tag and forget fragment ids; same fragment can fall again once without accumulation
  const slotsLarge = debris.large.slots.length, slotsMed = debris.medium.slots.length, slotsSmall = debris.small.slots.length;
  debris.clearWhere(t => t === 'houseX');
  assert.equal(debris.large.live, 0); assert.equal(debris.medium.live, 0); assert.equal(debris.small.live, 0);
  store.restore([surface.id]);
  const again = debris.addFragment(frag, { tag: 'houseX' });
  assert.ok(again, 'after restore the same fragment can fall again');
  assert.equal(debris.large.live, 1, 'exactly one piece after re-delivery (no accumulation)');
  assert.equal(debris.large.slots.length, slotsLarge, 'large pool size unchanged');
  assert.equal(debris.medium.slots.length, slotsMed); assert.equal(debris.small.slots.length, slotsSmall);
  return `balcony at (${slot.x.toFixed(2)}, ${slot.z.toFixed(2)}) large=${debris.large.live} small=${debris.small.live}`;
});

await check('D5 solid pieces fall and settle on the ground through Rapier (no suspended debris, no debris-debris explosions)', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  await startPhysics(ctx);
  const pieces = new Pieces(ctx, [8, 12, 16]);
  assert.equal(pieces.opt.groups, DEBRIS_GROUPS, 'debris bodies use the debris-only collision group');
  // two pieces side by side, falling from 2 m: they settle on the ground and never leave a floating body
  const c = new THREE.Color(0x8a4a33);
  const s1 = pieces.add(1, 2, 1, 0, .3, .16, .12, 6, c, 0, 0, 0, 'stone', 'houseZ');
  const s2 = pieces.add(1.1, 2.2, 1, 0, .3, .16, .12, 6, c, 0, 0, 0, 'stone', 'houseZ');
  for (let i = 0; i < 300; i++) { ctx.physics.update(1 / 60); pieces.update(1 / 60); }
  for (const s of [s1, s2]) {
    const y = s.body ? s.body.py : s.last[13];
    assert.ok(y > .01 && y < .45, 'piece settled near the ground, not suspended or under it: y=' + y.toFixed(3));
    assert.ok(s.last[13] < .5, 'drawn position matches rest near ground');
  }
  assert.ok(pieces.live <= 16, 'pool within cap');
  const cleared = pieces.clearWhere(t => t === 'houseZ');
  assert.ok(cleared === 2 && pieces.live === 0, 'clearWhere removes settled pieces and their resting colliders');
  return `settled y=${s1.last[13].toFixed(3)}, ${s2.last[13].toFixed(3)}`;
});

await check('D6 shatter() spawns small debris from the actual cut triangles, not from the mesh centre', async () => {
  const scene = new THREE.Scene(), ctx = baseCtx(scene);
  ctx.broken = [];
  const n = 16, size = 8, P = [], N = [], I = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { P.push((i / n - .5) * size, (j / n - .5) * size, 0); N.push(0, 0, 1); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })); mesh.position.set(10, 2, -4); mesh.updateMatrixWorld(true); scene.add(mesh);
  const debris = new Debris(ctx, { large: [2, 2, 2], medium: [8, 12, 16], small: [8, 12, 16] });
  ctx.debris = debris;
  // blast off-centre on the mesh: at local x = +2 (world x = 12), local y = +.5 (world y = 2.5)
  const bites = shatter(ctx, 12, 2.5, -4, 1.2, { meshes: [mesh] });
  assert.ok(bites > 0, 'mesh was cut');
  assert.ok(debris.medium.live > 0 || debris.small.live > 0, 'cut debris spawned');
  const list = debris.medium.slots.filter(s => s.on);
  assert.ok(list.length > 0, 'medium cut pieces present');
  const mx = list.reduce((a, s) => a + s.x, 0) / list.length, my = list.reduce((a, s) => a + (s.y + s.sy / 2), 0) / list.length;
  assert.ok(Math.abs(mx - 12) < 1.2, 'cut pieces around the actual cut at x=12 (got ' + mx.toFixed(2) + '), not mesh centre 10');
  assert.ok(Math.abs(my - 2.5) < 1.2, 'cut pieces around actual cut height 2.5 (got ' + my.toFixed(2) + ')');
  assert.ok(list.every(s => Math.abs(s.z + 4) < .3), 'pieces at the real cut plane z=-4');
  return `bites=${bites} medium=${list.length} small=${debris.small.live} meanX=${mx.toFixed(2)}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
