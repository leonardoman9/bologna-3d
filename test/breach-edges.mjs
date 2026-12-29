// A broken edge exists only where material remains next to it: nothing outside the element's own outline, nothing
// inside another hole of the same surface (lib/breach-rim.js).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const R = await import(process.env.RIM || '../lib/breach-rim.js');

const results = [];
const check = (name, fn) => {
  try { const r = fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); }
  catch (e) { results.push(false); console.log('NO  ', name, '|', String(e.message).split('\n')[0]); }
};
function inPoly([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function edgeDist([x, y], ring) {
  let best = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / l2));
    best = Math.min(best, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t));
  });
  return best;
}
const circle = (cx, cy, r, n = 20) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * Math.PI * 2) * r, cy + Math.sin(i / n * Math.PI * 2) * r]);
const hole = (id, ring) => ({ id, polygon: ring, through: true });
// triangle centroids in the plane of the element
function centroids(rim, slab) {
  const p = rim.positions, out = [];
  for (let i = 0; i < p.length; i += 9) out.push([(p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + slab] + p[i + 3 + slab] + p[i + 6 + slab]) / 3]);
  return out;
}
// how many pieces are more than `tol` away from any material
function floating(pts, holes, plan, tol = .03) {
  const bad = pts.filter(q => holes.some(h => inPoly(q, h) && edgeDist(q, h) > tol) || plan && !inPoly(q, plan) && edgeDist(q, plan) > tol);
  assert.equal(bad.length, 0, `${bad.length}/${pts.length} pieces float, e.g. ${bad[0]?.map(v => v.toFixed(2))}`);
}

// a building with an oblique side: its bounding box is much larger than the floor
const plan = [[0, 0], [8, 0], [8, 3], [3, 8], [0, 8]];
const slab = { id: 'slab:plan', isSlab: true, x0: 0, x1: 8, z0: 0, z1: 8, y0: 0, y1: .22, polygon: plan, rings: [plan] };
const wall = { id: 'wall:plan', ox: 0, oz: 0, tx: 1, tz: 0, L: 8, nx: 0, nz: 1, y0: 0, y1: 4, thickness: .42 };
const vol = { lo: -.42, hi: 0, front: 0, back: -.42, thickness: .42 };

check('slab hole sticking out of the floor plan', () => {
  const h = circle(5.5, 5.5, 2);
  const rim = R.buildRim(slab, [hole('a', h)], true);
  floating(centroids(rim, 2), [h], plan);
  return rim.triangles + ' tris';
});
check('hole wholly outside the floor plan draws nothing', () => {
  assert.equal(R.buildRim(slab, [hole('a', circle(6.8, 6.8, .8))], true), null);
});
check('two overlapping holes in a slab: only the outline of the union', () => {
  const a = circle(2, 2, 1.1), b = circle(3.2, 2.3, 1.1);
  const rim = R.buildRim(slab, [hole('a', a), hole('b', b)], true);
  floating(centroids(rim, 2), [a, b], plan);
  return rim.triangles + ' tris';
});
check('two overlapping holes in a wall: only the outline of the union', () => {
  const a = circle(3, 2, .9), b = circle(4, 2.2, .9);
  const rim = R.buildRim(wall, [hole('a', a), hole('b', b)], false, vol);
  floating(centroids(rim, 1), [a, b]);
  return rim.triangles + ' tris';
});
check('nothing is drawn round a hole swallowed by a larger one', () => {
  const big = circle(3, 2, 1.4), small = circle(3, 2, .5);
  const alone = R.buildRim(slab, [hole('a', big)], true), both = R.buildRim(slab, [hole('a', big), hole('b', small)], true);
  floating(centroids(both, 2), [big, small], plan);
  assert.ok(Math.abs(both.triangles - alone.triangles) <= alone.triangles * .02, `${alone.triangles} -> ${both.triangles}`);
});
check('no edge along the border where a hole reaches the end of a wall', () => {
  const h = [[2, 2.5], [4, 2.5], [4, 6], [2, 6]];
  const rim = R.buildRim(wall, [hole('a', h)], false, vol);
  const top = centroids(rim, 1).filter(q => q[1] > 3.97 && q[0] > 2.2 && q[0] < 3.8);
  assert.equal(top.length, 0, `${top.length} pieces along the top of the wall`);
});
check('no edge where there is no material (never built, or open air)', () => {
  const h = circle(3, 3, 1);
  const rim = R.buildRim(slab, [hole('a', h)], true, null, { solid: x => x < 3 });
  const bad = centroids(rim, 2).filter(q => q[0] > 3.05);
  assert.equal(bad.length, 0, `${bad.length} pieces over the void`);
});
const failed = results.filter(r => !r).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
