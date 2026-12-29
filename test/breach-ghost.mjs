// What one sees and what stops one must be the same: after any hits, every generated partition is drawn exactly where
// it is solid. Many building shapes and random blows; samples every partition of every built room.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const THREE = await import('three');
const { damageStore } = await import('../lib/breach-store.js');
const { createSpaces } = await import('../lib/breach-spaces.js');
const { createSpaceRooms } = await import('../lib/breach-space-rooms.js');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const house = (p, h) => ({ p: [p], h, k: 'house', st: 0, r: .5, w: p.map(() => '0') });
function shape(i) {
  const w = 9 + rnd() * 14, d = 8 + rnd() * 12, a = i % 3 === 0 ? 0 : rnd() * 1.5, x = i * 60, c = Math.cos(a), s = Math.sin(a);
  const local = i % 4 === 3 ? [[0, 0], [w, 0], [w, d * .5], [w * .55, d * .5], [w * .55, d], [0, d]]
    : i % 4 === 2 ? [[0, 0], [w, 0], [w * .9, d], [w * .1, d * .85]] : [[0, 0], [w, 0], [w, d], [0, d]];
  return house(local.map(([u, v]) => [x + u * c - v * s, u * s + v * c]), 7 + rnd() * 5);
}
// ragged outlines with many vertices, like the ones the damage store traces
const ring = (u, y, r) => Array.from({ length: 56 }, (_, i) => { const t = i / 56 * 6.2832, k = r * (1 + .14 * Math.sin(t * 7 + u) + .09 * Math.sin(t * 13 + y)); return [u + Math.cos(t) * k, y + Math.sin(t) * k]; });

function world(b) {
  const geo = new Geo(); floors(geo);
  const p = b.p[0]; for (let i = 0; i < p.length; i++) geo.addWall(p[i], p[(i + 1) % p.length], 0, b, -1.5, b.h);
  geo.solid.addPoly?.(b);
  const ctx = { geo, scene: new THREE.Scene() };
  const store = damageStore(ctx), spaces = createSpaces(ctx, store); store.spaces = spaces;
  const rooms = createSpaceRooms(ctx, store, spaces, null, { inside: new THREE.MeshLambertMaterial() }, {});
  spaces.onSurfaceChange(s => rooms.syncSurface(s));
  return { ctx, geo, store, spaces, rooms, b };
}
function facadeHit(w, k) {
  const p = w.b.p[0], a = p[k % p.length], c = p[(k + 1) % p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const rec = w.store.register({ a, b: c, y0: 0, y1: w.b.h, thickness: .42, kind: 0, owners: [w.b], building: w.b, buildingRef: w.b, faces: [] });
  w.spaces.addOpening({ id: `f${k}:${rnd()}`, surfaceId: rec.id, polygon: ring(1 + rnd() * Math.max(.1, L - 2), .8 + rnd() * (w.b.h - 2), .8 + rnd() * 1.6), through: true });
  w.spaces.sync([rec.id]);
}
const boundaries = w => (w.spaces.levelsOf(w.b)?.floors || []).flatMap(f => w.spaces.ensureFloor(w.b, f.index)?.boundaries || []);
function partitionHit(w) {
  const list = boundaries(w); if (!list.length) return;
  const S = list[Math.floor(rnd() * list.length)], L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]);
  w.spaces.addOpening({ id: `p:${rnd()}`, surfaceId: S.id, polygon: ring(rnd() * L, S.y0 + rnd() * (S.y1 - S.y0), .4 + rnd() * 1.2), through: true });
  w.spaces.sync([S.id]);
}
function buildRooms(w, share) {
  for (const f of w.spaces.levelsOf(w.b)?.floors || []) for (const s of w.spaces.ensureFloor(w.b, f.index)?.spaces || []) if (rnd() < share) w.rooms.ensureRoom(s);
}

// drawn wall faces that lie along the line a-b (within half a wall), as triangles in (u, y)
function drawnAlong(w, a, tx, tz) {
  const out = [];
  for (const room of w.rooms.rooms.values()) {
    const P = room.wallsMesh?.geometry.attributes.position.array; if (!P) continue;
    for (let i = 0; i < P.length; i += 9) {
      const t = []; let near = true;
      for (let k = 0; k < 9; k += 3) { const dx = P[i + k] - a[0], dz = P[i + k + 2] - a[1]; if (Math.abs(dx * -tz + dz * tx) > .082) near = false; t.push([dx * tx + dz * tz, P[i + k + 1]]); }
      if (near) out.push(t);
    }
  }
  return out;
}
function inTri(u, y, [a, b, c]) {
  const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (u - p[0]), x = s(a, b), z = s(b, c), v = s(c, a);
  return (x >= -1e-7 && z >= -1e-7 && v >= -1e-7) || (x <= 1e-7 && z <= 1e-7 && v <= 1e-7);
}
function solidAt(w, x, y, z, tx, tz) {
  for (const q of w.geo.walls.near(x, z, .3)) {
    if (q.off || y < q.y0 - .01 || y > q.y1 + .01) continue;
    const dx = q.b[0] - q.a[0], dz = q.b[1] - q.a[1], l = Math.hypot(dx, dz); if (l < .01 || Math.abs((dx * tx + dz * tz) / l) < .98) continue;
    const u = ((x - q.a[0]) * dx + (z - q.a[1]) * dz) / l;
    if (u >= -.01 && u <= l + .01 && Math.abs((x - q.a[0]) * -dz + (z - q.a[1]) * dx) / l < .1) return true;
  }
  return false;
}
// Counts samples well inside a region where drawing and collision disagree.
function mismatches(w) {
  const out = { ghost: 0, unseen: 0, total: 0, at: process.env.AT ? [] : null };
  const built = new Set([...w.rooms.rooms.values()].map(r => r.space.id));
  for (const S of boundaries(w)) {
    if (!S.spaces?.some(id => built.has(id))) continue;
    const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
    const tris = drawnAlong(w, S.a, tx, tz);
    // a closed plan door is drawn by its own leaf, not by the wall
    const doors = w.spaces.doorsForSurface(S.id).filter(d => !d.destroyed && !d.open);
    const inDoor = (u, y) => doors.some(d => u > d.u0 - .15 && u < d.u1 + .15 && y < d.y1 + .15);
    const drawn = (u, y) => tris.some(t => inTri(u, y, t));
    const solid = (u, y) => solidAt(w, S.a[0] + tx * u, y, S.a[1] + tz * u, tx, tz);
    for (let u = .4; u < L - .4; u += .25) for (let y = S.y0 + .3; y < S.y1 - .25; y += .25) {
      if (inDoor(u, y)) continue;
      const s = solid(u, y), d = drawn(u, y); out.total++;
      if (s === d) continue;
      if ([[-.12, 0], [.12, 0], [0, -.12], [0, .12]].some(([du, dy]) => solid(u + du, y + dy) !== s || drawn(u + du, y + dy) !== d)) continue;
      if (d) out.ghost++; else out.unseen++;
      out.at?.push({ S: S.id.slice(-30), L: +L.toFixed(2), u: +u.toFixed(2), y: +y.toFixed(2), y0: S.y0, y1: +S.y1.toFixed(2), d, built: S.spaces.map(id => built.has(id)), ops: w.spaces.openingsFor(S.id).map(o => o.kind + (o.projectedFrom ? '*' : '')), solids: w.spaces.solidsFor(S.id).map(b => [b.u0, b.u1, b.y0, b.y1].map(v => +v.toFixed(2))) });
    }
  }
  return out;
}

// Brick sections (aQ.z 1) stand only against drawn wall: somewhere within a few centimetres of each there is a face.
function hanging(w) {
  let bad = 0, total = 0;
  for (const S of boundaries(w)) {
    const L = Math.hypot(S.b[0] - S.a[0], S.b[1] - S.a[1]), tx = (S.b[0] - S.a[0]) / L, tz = (S.b[1] - S.a[1]) / L;
    const tris = drawnAlong(w, S.a, tx, tz).filter(t => Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) > 1e-6);
    for (const room of w.rooms.rooms.values()) {
      if (!S.spaces?.includes(room.space.id)) continue;
      const g = room.wallsMesh?.geometry; if (!g) continue;
      const P = g.attributes.position.array, Q = g.attributes.aQ.array;
      for (let i = 0, step = 9; i < P.length; i += step) {      // one section is a quad (two triangles) with aQ.z 1
        if (Q[i + 2] !== 1) { step = 9; continue; }
        step = 18;
        const at = k => { const dx = P[i + k] - S.a[0], dz = P[i + k + 2] - S.a[1]; return [dx * tx + dz * tz, P[i + k + 1], Math.abs(dx * -tz + dz * tx)]; };
        const p = at(0), q = at(3);
        if (p[2] > .082 || q[2] > .082 || Math.hypot(q[0] - p[0], q[1] - p[1]) < .02) continue;
        const u = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; total++;
        let held = false;
        for (const r of [.01, .02, .03, .04, .07]) for (let a = 0; a < 64 && !held; a++) held = tris.some(t => inTri(u + Math.cos(a / 64 * 6.2832) * r, y + Math.sin(a / 64 * 6.2832) * r, t));
        if (!held) bad++;
      }
    }
  }
  return { bad, total };
}

export function run(n = 40, log = false) {
  const sum = { ghost: 0, unseen: 0, total: 0, bad: [], hanging: 0, sections: 0 };
  for (let i = 0; i < n; i++) {
    seed = 1000 + i * 7919;
    const w = world(shape(i));
    facadeHit(w, i);                              // a first blow, rooms appear
    buildRooms(w, .5);                            // only some of them are built
    for (let k = 0; k < 4; k++) rnd() < .4 ? facadeHit(w, Math.floor(rnd() * 6)) : partitionHit(w);
    if (i % 2) buildRooms(w, .6);                 // more rooms built after the damage
    const m = mismatches(w), h = hanging(w);
    sum.hanging += h.bad; sum.sections += h.total;
    if (process.env.AT === String(i)) console.log(JSON.stringify(m.at.filter((_, k) => k % Math.ceil(m.at.length / 4) === 0)));
    sum.ghost += m.ghost; sum.unseen += m.unseen; sum.total += m.total;
    if (m.ghost || m.unseen) sum.bad.push([i, m.ghost, m.unseen, m.total]);
  }
  if (log) console.log(JSON.stringify(sum));
  return sum;
}
const sum = run(40, !!process.env.LOG);
assert.ok(sum.total > 3000, 'enough wall was sampled: ' + sum.total);
assert.equal(sum.ghost, 0, `walls drawn but passable: ${sum.ghost} of ${sum.total} samples`);
assert.equal(sum.unseen, 0, `walls solid but not drawn: ${sum.unseen} of ${sum.total} samples`);
console.log('ok   every partition is drawn exactly where it is solid,', sum.total, 'samples');
assert.ok(sum.sections > 500, 'sections were looked at: ' + sum.sections);
assert.equal(sum.hanging, 0, `brick sections hanging with no wall by them: ${sum.hanging} of ${sum.sections}`);
console.log('ok   no brick section hangs in the air,', sum.sections, 'sections');

// ---- under a portico: damage only takes collision away, so wherever one could walk before one still can
for (const o of [[[0, 0, 0, 16, 1]], [[0, 0, 2, 7, 1], [0, 0, 9, 14, 1]]]) for (let k = 0; k < 6; k++) {
  seed = 99 + k * 31;
  const b = { p: [[[0, 0], [16, 0], [16, 10], [0, 10]]], w: [['1', '0', '0', '0']], h: 12, st: 0, r: .3, k: 'house', gf: { g: [[[[0, 3], [16, 3], [16, 10], [0, 10]]]], o, i: [] } };
  const geo = new Geo(); floors(geo); geo.add([b]);
  const ctx = { geo, scene: new THREE.Scene() }, store = damageStore(ctx), spaces = createSpaces(ctx, store); store.spaces = spaces;
  const pts = []; for (let x = .5; x < 16; x += .25) for (let z = -1; z < 2.8; z += .2) pts.push([x, z]);
  const before = pts.filter(([x, z]) => geo.free(x, z, .3, true, .1));
  const S = store.register({ a: [0, 0], b: [16, 0], y0: -1.6, y1: 12, role: 'facade', owners: ['h'], buildingRef: b, building: b, nx: 0, nz: -1, faces: [] });
  for (let n = 0; n < 3; n++) {
    const t = .05 + rnd() * .9, y = .8 + rnd() * 7;
    store.commit({ id: `e${k}:${n}`, surfaceId: S.id, source: 'bazooka', power: 156000, radius: 2, blast: true, time: 1, dir: { x: 0, y: 0, z: 1 }, hit: { id: S.id, t, x: 16 * t, y, z: 0, nx: 0, ny: 0, nz: -1 } });
    spaces.sync([S.id]);
    const lost = before.filter(([x, z]) => !geo.free(x, z, .3, true, .1));
    assert.equal(lost.length, 0, `an unseen wall across the portico at ${lost[0]}`);
  }
}
console.log('ok   a damaged portico stays walkable');
