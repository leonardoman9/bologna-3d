// The blast that opens a facade goes on into the house: partitions in reach are holed, hand-made places get no rooms.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const THREE = await import('three');
const { damageStore } = await import('../lib/breach-store.js');
const { createSpaces } = await import('../lib/breach-spaces.js');
const { createSpaceRooms, blastRing } = await import('../lib/breach-space-rooms.js');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');

let done = 0;
const check = (name, fn) => { fn(); done++; console.log('ok  ', name); };
const building = { p: [[[0, 0], [14, 0], [14, 12], [0, 12]]], h: 9, k: 'house', st: 0, r: .5, w: ['0', '0', '0', '0'] };

function world(handMade) {
  const geo = new Geo(); floors(geo);
  const ctx = { geo, scene: new THREE.Scene(), handMade };
  const store = damageStore(ctx), spaces = createSpaces(ctx, store); store.spaces = spaces;
  const wrecked = [];
  const rooms = createSpaceRooms(ctx, store, spaces, null, { inside: new THREE.MeshLambertMaterial() }, { onWreck: () => wrecked.push(1) });
  spaces.onSurfaceChange(s => rooms.syncSurface(s));
  return { ctx, store, spaces, rooms, wrecked };
}
const hole = (u, y, r) => Array.from({ length: 12 }, (_, i) => [u + Math.cos(i / 12 * 6.2832) * r, y + Math.sin(i / 12 * 6.2832) * r]);
function blast(w, r) {
  const rec = w.store.register({ a: [0, 0], b: [14, 0], y0: 0, y1: 9, thickness: .42, kind: 0, owners: [building], building, buildingRef: building, faces: [] });
  w.spaces.addOpening({ id: 'o1', surfaceId: rec.id, polygon: hole(7, 1.6, r), through: true });
  w.spaces.sync([rec.id]);
  return rec;
}
const partitions = w => w.spaces.ensureFloor(building, 0).boundaries.filter(s => s.kind === 'interior');
const shocked = w => partitions(w).filter(s => w.spaces.openingsFor(s.id).some(o => String(o.id).startsWith('shock:')));

check('the ring stays on its partition and leaves no slivers', () => {
  const ring = blastRing(.4, 1.5, 1.4, 3, 0, 3, 1);
  assert.ok(ring.every(([u, y]) => u >= 0 && u <= 3 && y >= 0 && y <= 3));
  assert.ok(ring.some(p => p[0] === 0) && ring.some(p => p[1] === 0));
  assert.equal(blastRing(5, 1.5, 1, 3, 0, 3, 1), null);
});
check('a blast on the facade holes the partitions within its reach', () => {
  const w = world(); blast(w, 1.7);
  assert.ok(partitions(w).length > 0, 'the plan has partitions');
  assert.ok(shocked(w).length > 0, 'at least one partition is holed');
});
check('one sync draws the walls of each room once', () => {
  const w = world(); blast(w, 1.7);
  assert.ok(w.rooms.stats.rooms > 1);
  assert.equal(w.rooms.stats.rebuilt, w.rooms.stats.rooms);
  for (const r of w.rooms.rooms.values()) assert.equal(r.wallsMesh?.parent, r.group, 'walls drawn');
});
check('a small hole leaves the inside alone', () => {
  const w = world(); blast(w, .3);
  assert.equal(shocked(w).length, 0);
});
check('no generated rooms inside a hand-made place', () => {
  const w = world([() => true]); blast(w, 1.7);
  assert.equal(w.spaces.ensureFloor(building, 0).spaces.length, 0);
});
const slabs = w => w.spaces.slabsFor(building);
const holed = w => slabs(w).filter(s => s.holes.length);
check('the blast also holes the floor above, not the ground nor the roof', () => {
  const w = world(); blast(w, 1.7);
  assert.ok(holed(w).length > 0, 'a slab is holed');
  assert.ok(holed(w).every(s => s.kind === 'slab'), 'only floors between storeys');
  const s = holed(w)[0];
  assert.ok(w.spaces.floor(7, 1, s.y1) < s.y1 - .5, 'one falls through');
  assert.equal(w.spaces.floor(7, 11, s.y1), s.y1, 'far from the blast the floor holds');
});
check('a small hole leaves floors alone', () => {
  const w = world(); blast(w, .3);
  assert.equal(holed(w).length, 0);
});
check('floors of a hand-made place stay', () => {
  const w = world([() => true]); blast(w, 1.7);
  assert.equal(holed(w).length, 0);
});
check('a later hit on the same slab keeps the hole, a restore mends it', () => {
  const w = world(); blast(w, 1.7);
  const s = holed(w)[0], ring = s.holes[0];
  const res = w.store.commit({ id: 'again', source: 'test', power: 156000, radius: .8, blast: false, time: 1, hit: { id: s.id, kind: 'slab', x: 12, y: s.y1, z: 10, nx: 0, ny: 1, nz: 0, owner: s.id } });
  assert.ok(w.store.damage(s.id).hits > 0, 'the direct hit landed');
  assert.ok(s.holes.includes(ring), 'the blast hole is still there');
  w.store.restore([s.id]);
  assert.equal(s.holes.length, 0);
});
check('the same blast seen again opens nothing new', () => {
  const w = world(), rec = blast(w, 1.7), n = holed(w).map(s => s.holes.length);
  w.spaces.addOpening({ id: 'o2', surfaceId: rec.id, polygon: hole(7, 1.6, 1.7), through: true });
  w.spaces.sync([rec.id]);
  assert.deepEqual(holed(w).map(s => s.holes.length), n);
});
check('furniture in three bands: in pieces, scorched, dusty; none lost or doubled, colours shared', () => {
  const w = world(); blast(w, 2.6);
  const R = 4.6, x = 7, z = 1.2, cy = 1.6, off = p => Math.hypot(p.x - x, p.z - z, (p.y + .6 - cy) * 1.3);      // as in shock()
  const kept = [...w.rooms.rooms.values()].flatMap(r => r.things);
  assert.equal(new Set(kept.map(t => t.mesh)).size, kept.length, 'none twice');
  assert.equal(kept.length + w.wrecked.length, w.rooms.stats.props, 'none lost: ' + kept.length + ' + ' + w.wrecked.length + ' of ' + w.rooms.stats.props);
  assert.ok(kept.every(t => off(t.mesh.position) > R * .7), 'the close ones gone');
  let burnt = 0, dusty = 0, whole = 0; const colours = new Set();
  for (const t of kept) {
    const d = off(t.mesh.position), g = t.mesh.geometry;
    if (d <= R * 1.2) { assert.equal(g.userData.burnt, true); burnt++; }
    else if (d <= R * 1.8) { assert.equal(g.userData.burnt, false); dusty++; }
    else { assert.equal(g.userData.burnt, undefined); whole++; }
    colours.add(g.attributes.color);
    if (g.userData.burnt !== undefined) assert.notEqual(g.attributes.color, g.userData.clean);
  }
  assert.ok(burnt > 0, 'some scorched');
  const kinds = new Set(kept.map(t => t.mesh.geometry.attributes.position));
  assert.ok(colours.size <= kinds.size * 3, 'at most clean, burnt and dusty for each kind');
  console.log('     ', w.rooms.stats.props, 'pieces:', w.wrecked.length, 'wrecked,', burnt, 'scorched,', dusty, 'dusty,', whole, 'whole');
});
console.log(`${done}/11`);
