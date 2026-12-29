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
check('a small hole leaves the inside alone', () => {
  const w = world(); blast(w, .3);
  assert.equal(shocked(w).length, 0);
});
check('no generated rooms inside a hand-made place', () => {
  const w = world([() => true]); blast(w, 1.7);
  assert.equal(w.spaces.ensureFloor(building, 0).spaces.length, 0);
});
console.log(`${done}/4`);
