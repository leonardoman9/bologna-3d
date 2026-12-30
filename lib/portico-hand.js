// The arcades and columns of the hand-made places (lib/places-*.js), found from what was drawn (arcade() and Kit.column
// note it) and from what stops one there (the collision posts): every support one can walk into is one that breaks
// (layers/colonne.js). Nothing is listed by hand, so a new place is covered by drawing it with the common pieces.
const free = s => !s.col && !s.off && !s.tree && s.lamp === undefined && !s.pole && !s.stopHit && !s.wireHit && !s.signHit && !s.snap && !s.canopy && !s.owner && !s.M && s.r >= .1 && s.r <= 1.5;

// items: [{ name, abs (built at real heights), x, z, rec }]
// -> [{ item, l, r, L, n, us?, base, spring, rise, top, thick, rad, hw, square, colour, stone, single, at: [[post, i]] }]
export function handArcades(items, geo, height) {
  const out = [], taken = new Set();
  const claim = (item, base, x, z, reach) => {
    const found = [];
    for (const s of geo.posts.near(x, z, reach)) if (!taken.has(s) && free(s) && Math.hypot(s.x - x, s.z - z) < reach && base - (item.abs ? height(s.x, s.z) : 0) < 1.6) found.push(s);      // (not a loggia upstairs)
    return found;
  };
  // arcades first: their columns are drawn with Kit.column too, and carry the arch that comes down with them
  for (const pass of [false, true]) for (const item of items) for (const q of item.rec || []) {
    if (!!q.single !== pass) continue;
    let A;
    if (q.single) A = { ...q, l: [q.x - q.u[0] * .6, q.z - q.u[1] * .6], r: [q.x + q.u[0] * .6, q.z + q.u[1] * .6], L: 1.2, n: 1, us: [.6], thick: 0, top: q.spring, rise: 0, hw: q.rad, stone: true };
    else A = { ...q, L: Math.hypot(q.r[0] - q.l[0], q.r[1] - q.l[1]) };
    if (A.L < .8 || A.spring < 1.2) continue;
    A.base += A.wy?.((A.l[0] + A.r[0]) / 2, (A.l[1] + A.r[1]) / 2) || 0; delete A.wy;
    A.top = Math.min(A.top, A.spring + A.rise + .8);      // only the arch over the bay comes down, never the floors above
    const du = [(A.r[0] - A.l[0]) / A.L, (A.r[1] - A.l[1]) / A.L], W = A.L / A.n, at = [], v = A.thick / 2;
    for (let i = 0; i <= (A.single ? 0 : A.n); i++) {
      const u = A.single ? .6 : Math.min(A.L - A.rad * 1.2, Math.max(A.rad * 1.2, A.us?.[i] ?? i * W));
      for (const s of claim(item, A.base, A.l[0] + du[0] * u + du[1] * v, A.l[1] + du[1] * u - du[0] * v, Math.max(A.rad, .27) + .6)) at.push([s, i]);
    }
    if (!at.length) continue;
    // a post is claimed by the first arcade that draws a support there; its neighbour drawing the same support shares it
    for (const [s] of at) taken.add(s);
    out.push({ ...A, item, at });
  }
  return out;
}

// Takes out of an indexed mesh what is inside any of the boxes { u0, u1, v0, v1, y0, y1 } of the frame at l (u along du,
// v along dv; y as built). Only triangles that cross the edge of a box are split (to FINE metres): a pier that is part of
// a long wall goes without the whole wall being cut up. Returns the new geometry, or null if nothing was in them.
const FINE = .35;
export function carveBoxes(g, l, du, dv, boxes) {
  if (!g.index || !g.attributes.position) return null;
  const names = Object.keys(g.attributes), attrs = names.map(n => g.attributes[n]), pos = g.attributes.position, base = pos.count, added = names.map(() => []);
  const j0 = names.indexOf('position'), value = (j, i, c) => i < base ? attrs[j].array[i * attrs[j].itemSize + c] : added[j][(i - base) * attrs[j].itemSize + c];
  let n = base, gone = 0; const out = [], I = g.index, loc = new Float64Array(9);
  const mid = (a, b) => { for (let j = 0; j < attrs.length; j++) for (let c = 0; c < attrs[j].itemSize; c++) added[j].push((value(j, a, c) + value(j, b, c)) / 2); return n++; };
  const put = (k, i) => { const x = value(j0, i, 0) - l[0], z = value(j0, i, 2) - l[1]; loc[k] = x * du[0] + z * du[1]; loc[k + 1] = value(j0, i, 1); loc[k + 2] = x * dv[0] + z * dv[1]; };
  const inside = (u, y, v) => boxes.some(r => u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1 && y >= r.y0 && y <= r.y1);
  const tri = (a, b, c, depth) => {
    put(0, a); put(3, b); put(6, c);
    const u0 = Math.min(loc[0], loc[3], loc[6]), u1 = Math.max(loc[0], loc[3], loc[6]), y0 = Math.min(loc[1], loc[4], loc[7]), y1 = Math.max(loc[1], loc[4], loc[7]), v0 = Math.min(loc[2], loc[5], loc[8]), v1 = Math.max(loc[2], loc[5], loc[8]);
    let crosses = false;
    for (const r of boxes) {
      if (u1 < r.u0 || u0 > r.u1 || v1 < r.v0 || v0 > r.v1 || y1 < r.y0 || y0 > r.y1) continue;
      if (u0 >= r.u0 && u1 <= r.u1 && v0 >= r.v0 && v1 <= r.v1 && y0 >= r.y0 && y1 <= r.y1) { gone++; return; }
      crosses = true;
    }
    if (!crosses) { out.push(a, b, c); return; }
    const d = (p, q) => Math.hypot(loc[p] - loc[q], loc[p + 1] - loc[q + 1], loc[p + 2] - loc[q + 2]), ab = d(0, 3), bc = d(3, 6), ca = d(6, 0), long = Math.max(ab, bc, ca);
    if (long > FINE && depth < 14) {
      if (long === ab) { const m = mid(a, b); tri(a, m, c, depth + 1); tri(m, b, c, depth + 1); } else if (long === bc) { const m = mid(b, c); tri(a, b, m, depth + 1); tri(a, m, c, depth + 1); } else { const m = mid(c, a); tri(a, b, m, depth + 1); tri(m, b, c, depth + 1); }
      return;
    }
    if (inside((loc[0] + loc[3] + loc[6]) / 3, (loc[1] + loc[4] + loc[7]) / 3, (loc[2] + loc[5] + loc[8]) / 3)) gone++; else out.push(a, b, c);
  };
  for (let t = 0; t + 2 < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (a === b || b === c) continue; tri(a, b, c, 0); }
  if (!gone) return null;
  const next = new g.constructor();
  names.forEach((name, j) => { const a = attrs[j], array = new a.array.constructor(n * a.itemSize); array.set(a.array.subarray(0, base * a.itemSize)); array.set(added[j], base * a.itemSize); next.setAttribute(name, new a.constructor(array, a.itemSize, a.normalized)); });
  next.setIndex(out); next.computeBoundingSphere();
  return next;
}
