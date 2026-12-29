// Broken-open rooms must not make geo.inBuilding slower one by one: a long bombardment froze the game.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const THREE = await import('three');
const { damageStore } = await import('../lib/breach-store.js');
const { createSpaces } = await import('../lib/breach-spaces.js');
const { createSpaceRooms } = await import('../lib/breach-space-rooms.js');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');

const geo = new Geo(); floors(geo);
const ctx = { geo, scene: new THREE.Scene() };
const store = damageStore(ctx), spaces = createSpaces(ctx, store); store.spaces = spaces;
const rooms = createSpaceRooms(ctx, store, spaces, null, { inside: new THREE.MeshLambertMaterial() });
const house = x => ({ p: [[[x, 0], [x + 14, 0], [x + 14, 12], [x, 12]]], h: 9, k: 'house', st: 0, r: .5, w: ['0', '0', '0', '0'] });
const built = [];
for (let n = 0; n < 12; n++) {
  const b = house(n * 20);
  for (const s of spaces.ensureFloor(b, 0).spaces) if (rooms.ensureRoom(s)) built.push(s);
}
assert.ok(built.length > 20, `${built.length} rooms built`);
assert.equal(geo.holes.length, 1, `${geo.holes.length} predicates for ${built.length} rooms`);
for (const s of built) {
  const ring = typeof s.polygon[0][0] === 'number' ? s.polygon : s.polygon[0];
  const x = ring.reduce((t, p) => t + p[0], 0) / ring.length, z = ring.reduce((t, p) => t + p[1], 0) / ring.length;
  assert.ok(geo.holes[0](x, z), `room ${s.id} is open`);
}
assert.ok(!geo.holes[0](-30, -30), 'the street is not a room');
rooms.clear();
assert.equal(geo.holes.length, 0, 'gone with the rooms');
console.log('ok', built.length, 'rooms, one predicate');
