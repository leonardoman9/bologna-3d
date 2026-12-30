// Offline checks for block A: deterministic multiscale contour shapes, direction (0/30/60 deg),
// front/back contours through thickness, cumulative damage and bounded grazing stretch.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const { damageStore } = await import('../lib/breach-store.js');
const { makeDamageEvent } = await import('../lib/breach-hit.js');

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } };

function wallWorld() {
  const ctx = {};
  const store = damageStore(ctx);
  const S = store.register({ a: [0, 0], b: [6, 0], y0: 0, y1: 4, thickness: .42, owners: ['shapeB'], kind: 0, faces: [] });
  return { ctx, store, S };
}
function hitEvent(S, id, dir, { x = 3, y = 2, power = 60000, radius = 1.1, blast = false } = {}) {
  return makeDamageEvent(id, blast ? 'bazooka' : 'test', {
    id: S.id, kind: 'wall', t: x / 6, x, y, z: 0, nx: S.nx, ny: 0, nz: S.nz, owner: S.id,
  }, power, radius, blast, dir);
}
function openingOf(store, S) {
  const d = store.damage(S.id);
  return (d.openings || []).find(o => o.through !== false && !o.door) || (d.openings || [])[0];
}
function polyStats(poly) {
  let cx = 0, cy = 0; for (const p of poly) { cx += p[0]; cy += p[1]; } cx /= poly.length; cy /= poly.length;
  let minU = Infinity, maxU = -Infinity, minY = Infinity, maxY = -Infinity, rs = [];
  for (const p of poly) { minU = Math.min(minU, p[0]); maxU = Math.max(maxU, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); rs.push(Math.hypot(p[0] - cx, p[1] - cy)); }
  let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  const mean = rs.reduce((s, v) => s + v, 0) / rs.length, sd = Math.sqrt(rs.reduce((s, v) => s + (v - mean) ** 2, 0) / rs.length);
  return { cx, cy, w: maxU - minU, h: maxY - minY, area: Math.abs(a) / 2, n: poly.length, radial: mean > 0 ? sd / mean : 0, minU, maxU, minY, maxY };
}
const dirAt = deg => { const a = deg * Math.PI / 180; return { x: Math.sin(a), y: 0, z: -Math.cos(a) }; };

await check('S1 makeDamageEvent normalises and propagates dir; default is the surface normal', () => {
  const { store, S } = wallWorld();
  const ev = hitEvent(S, 's1', { x: 3, y: 4, z: 0 });
  assert.ok(Math.abs(Math.hypot(ev.dir.x, ev.dir.y, ev.dir.z) - 1) < 1e-9, 'dir normalised');
  const res = store.commit(ev);
  assert.equal(res.applied, true, 'commit applied');
  assert.ok(store.damage(S.id).events[0].dir, 'dir stored in damage events');
  const noDir = makeDamageEvent('x', 'test', { id: S.id, kind: 'wall', t: .5, x: 3, y: 2, z: 0, nx: S.nx, ny: 0, nz: S.nz });
  assert.ok(Math.abs(Math.hypot(noDir.dir.x, noDir.dir.y, noDir.dir.z) - 1) < 1e-9, 'default dir normalised');
  return 'dir=' + JSON.stringify(ev.dir);
});

await check('S2 impacts at 0 / 30 / 60 deg produce distinct, oriented, non-circular contours', () => {
  const stats = {};
  for (const deg of [0, 30, 60]) {
    const { store, S } = wallWorld();
    const res = store.commit(hitEvent(S, 's2-' + deg, dirAt(deg)));
    assert.equal(res.applied, true);
    const op = openingOf(store, S);
    assert.ok(op && op.polygon.length >= 8, `deg ${deg}: organic contour with enough vertices`);
    const st = polyStats(op.polygon);
    stats[deg] = st;
    assert.ok(st.area > .2, `deg ${deg}: opening has finite area`);
    assert.ok(st.radial > .04, `deg ${deg}: not a perfect circle (radial variation ${st.radial.toFixed(3)})`);
  }
  // projected incidence on the wall tangent (x) stretches the opening along x as the angle grows
  assert.ok(stats[30].w > stats[0].w * 1.08, `30 deg wider along tangent than 0 deg (${stats[0].w.toFixed(2)} -> ${stats[30].w.toFixed(2)})`);
  assert.ok(stats[60].w > stats[30].w * 1.05, `60 deg wider than 30 deg (${stats[30].w.toFixed(2)} -> ${stats[60].w.toFixed(2)})`);
  // 0 deg stays roughly as tall as wide; 60 deg is clearly elongated along the wall
  assert.ok(stats[0].w / stats[0].h < 1.7, 'normal impact not overly stretched: ' + (stats[0].w / stats[0].h).toFixed(2));
  assert.ok(stats[60].w / stats[60].h > 1.25, 'oblique impact stretched: ' + (stats[60].w / stats[60].h).toFixed(2));
  return `w/h ${[0, 30, 60].map(d => (stats[d].w / stats[d].h).toFixed(2)).join(' / ')}`;
});

await check('S3 frontPolygon/backPolygon: equal for normal, displaced through thickness for oblique, capped for grazing', () => {
  for (const deg of [0, 30, 60]) {
    const { store, S } = wallWorld();
    store.commit(hitEvent(S, 's3-' + deg, dirAt(deg)));
    const op = openingOf(store, S);
    assert.ok(op.frontPolygon && op.backPolygon, `deg ${deg}: front/back present`);
    assert.equal(op.frontPolygon.length, op.polygon.length);
    assert.equal(op.backPolygon.length, op.polygon.length);
    const f = polyStats(op.frontPolygon), b = polyStats(op.backPolygon);
    const shift = Math.hypot(b.cx - f.cx, b.cy - f.cy);
    assert.ok(shift <= 2.5 * .42 + .02, `deg ${deg}: shift ${shift.toFixed(3)} within 2.5 thicknesses`);
    if (deg === 0) assert.ok(shift < .02, 'normal impact: entry and exit aligned');
    if (deg > 0) assert.ok(shift > .05, `deg ${deg}: oblique impact shifts exit contour (${shift.toFixed(3)} m)`);
  }
  // grazing: almost tangent incidence must remain bounded
  const { store, S } = wallWorld();
  store.commit(hitEvent(S, 's3-grazing', { x: .9999, y: 0, z: -.014 }));
  const op = openingOf(store, S);
  const st = polyStats(op.polygon);
  assert.ok(st.w < 6.2 && st.h < 5.0, 'grazing opening stays inside the wall bounds');
  const asp = st.w / Math.max(.01, st.h);
  assert.ok(asp < 4.2, 'grazing elongation bounded: ' + asp.toFixed(2));
  return 'grazing bbox ' + st.w.toFixed(2) + 'x' + st.h.toFixed(2) + ' ratio ' + asp.toFixed(2);
});

await check('S4 deterministic contours and cumulative persistent jagged edges', () => {
  const a = wallWorld(), b = wallWorld();
  a.store.commit(hitEvent(a.S, 's4', dirAt(30))); b.store.commit(hitEvent(b.S, 's4', dirAt(30)));
  const pa = openingOf(a.store, a.S).polygon, pb = openingOf(b.store, b.S).polygon;
  assert.deepEqual(pa, pb, 'same input gives identical contour');
  const s1 = polyStats(pa);
  // second overlapping blow widens the hole; borders remain organic and accumulated
  a.store.commit(hitEvent(a.S, 's4-2', dirAt(30), { x: 3.55, y: 2.2, power: 45000 }));
  const op2 = openingOf(a.store, a.S), s2 = polyStats(op2.polygon);
  assert.ok(s2.area > s1.area * 1.15, `cumulative area grows (${s1.area.toFixed(2)} -> ${s2.area.toFixed(2)})`);
  assert.ok(s2.n >= 10, 'cumulative contour stays organic');
  assert.ok(s2.w >= s1.w - .05 && s2.h >= s1.h - .05, 'first opening stays covered');
  assert.equal(a.store.damage(a.S.id).hits, 2, 'two hits accumulated on the same surface');
  assert.ok(a.store.damage(a.S.id).total > 0);
  return `area ${s1.area.toFixed(2)} -> ${s2.area.toFixed(2)} m²`;
});

const failed = results.filter(r => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
