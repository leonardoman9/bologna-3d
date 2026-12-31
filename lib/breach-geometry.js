// Geometry side of the unified destruction model (block B).
//
// A (lib/breach-store.js) is the single authority for surface ids, persistent records, openings,
// revisions and transactions. This module registers meshes/faces through store.register, keeps only
// derived data on top of the returned record, and prepares every rebuild as a STAGED result:
//   geometry.rebuild(surface, damage) -> { commit(), apply(), discard(), dispose(), ... }
// Nothing on the public meshes is changed until result.commit(); a throw/discard leaves the
// previous revision intact. Original triangles are kept in a shared per-triangle journal (owners
// set) so two surfaces sharing one mesh never restore each other's cuts, and restore is exact
// byte-for-byte for indexed and non-indexed geometry.
//
// Openings are polygons in surface-local (u, y); every face owner triangle is clipped against their
// union with polygonal clipping, the remaining pieces are triangulated and all attributes are
// interpolated. The original material is reused for outer remnants; the default brick core
// material is created if nobody supplied one.
import * as THREE from 'three';
import { buildingId } from './breach-spaces.js';
import { rimGeometrySteps, rimMaterial, surfaceDamageGeometrySteps } from './breach-rim.js';

export const THICK = .42;
const EPS = 1e-5, PLANE_TOL = .025;
const RIM_TRIS = [8000, 16000, 24000];      // triangles of the broken rim of one wall, by quality (the thickness wins anyway)
const qcm = v => Math.round(v * 100);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const toXZ = p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z];
const IDENT_M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// ---- pure polygon helpers (kept exported for tests) -----------------------------------------
export function canonicalId(spec = {}) {
  if (spec.id) return String(spec.id);
  let a = spec.a || [spec.x ?? 0, spec.z ?? 0], b = spec.b;
  if (!b) { const nx = spec.nx ?? 0, nz = spec.nz ?? 1, L = spec.length ?? spec.len ?? 1; b = [a[0] + (nz || 1) * L, a[1] - (nx || 0) * L]; }
  const k1 = `${qcm(a[0])},${qcm(a[1])}`, k2 = `${qcm(b[0])},${qcm(b[1])}`;
  const [s0, s1] = k1 <= k2 ? [k1, k2] : [k2, k1];
  const floor = spec.floor ?? Math.round((spec.y0 ?? 0) * 100) / 350;
  return `${spec.kind || 'wall'}:${s0}:${s1}:f${floor}:${spec.role || 'facade'}`;
}
export function normPolygon(poly) {
  if (!poly) return [];
  const out = [];
  if (Array.isArray(poly) && poly.length && (Array.isArray(poly[0]) || typeof poly[0] === 'object')) {
    for (const p of poly) {
      const q = Array.isArray(p) ? [Number(p[0]), Number(p[1])] : [Number(p[0] ?? p.u), Number(p[1] ?? p.y)];
      if (Number.isFinite(q[0]) && Number.isFinite(q[1])) out.push(q);
    }
  } else if (poly.length) for (let i = 0; i + 1 < poly.length; i += 2) {
    const x = Number(poly[i]), y = Number(poly[i + 1]); if (Number.isFinite(x) && Number.isFinite(y)) out.push([x, y]);
  }
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7) out.pop(); }
  return out;
}
export function polygonArea(poly) {
  let s = 0; for (let i = 0, n = poly.length; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
  return s * .5;
}
export const polyBBox = poly => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of poly) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return { x0, y0, x1, y1 }; };
const rectPoly = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];
const ccw = poly => polygonArea(poly) < 0 ? poly.slice().reverse() : poly;
const cw = poly => polygonArea(poly) > 0 ? poly.slice().reverse() : poly;
function pointInPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
// Clean a linear ring: finite points, no consecutive/wrap duplicates, no degenerate segments, no
// collinear points. Self-intersections are split into simple loops and the largest surviving loop is
// returned, so every polygon that reaches the clipper is simple and non-degenerate (Clipper-like rules:
// snap away negligible vertices, reject <3 points / zero area).
function dedupeRing(poly, eps = 1e-7) {
  const out = [];
  for (const p of normPolygon(poly)) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const q = out[out.length - 1];
    if (!q || Math.abs(q[0] - p[0]) > eps || Math.abs(q[1] - p[1]) > eps) out.push([p[0], p[1]]);
  }
  if (out.length > 1) { const a = out[0], b = out[out.length - 1]; if (Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps) out.pop(); }
  return out;
}
function dropCollinear(ring, eps = 1e-9) {
  if (ring.length < 3) return ring;
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i - 1 + ring.length) % ring.length], b = ring[i], c = ring[(i + 1) % ring.length];
    const abx = b[0] - a[0], aby = b[1] - a[1], bcx = c[0] - b[0], bcy = c[1] - b[1];
    const cr = abx * bcy - aby * bcx, len = Math.hypot(bcx, bcy) || 1;
    const dist = Math.abs(cr) / len;
    const dot = abx * bcx + aby * bcy;
    if (dist <= eps && dot >= -eps) continue;      // b lies on the straight segment a -> c
    out.push(b);
  }
  return out.length >= 3 ? out : ring.slice(0, 0);
}
function segCross(a, b, c, d) {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1];
  const den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) return null;
  const qx = c[0] - a[0], qy = c[1] - a[1];
  const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return { t, u, p: [a[0] + rx * t, a[1] + ry * t] };
}
function splitSimpleLoops(ring, depth = 0, out = []) {
  ring = dedupeRing(ring);
  if (ring.length < 3) return out;
  const n = ring.length;
  // repeated non-adjacent vertex: split the loop there (figure-eight / spur touching a vertex)
  for (let i = 0; i < n && ring.length >= 3; i++) for (let j = i + 1; j < n; j++) {
    if (Math.abs(ring[i][0] - ring[j][0]) < 1e-7 && Math.abs(ring[i][1] - ring[j][1]) < 1e-7) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (depth < 12) {
        splitSimpleLoops(ring.slice(i, j + 1), depth + 1, out);
        splitSimpleLoops(ring.slice(j).concat(ring.slice(0, i + 1)), depth + 1, out);
      }
      return out;
    }
  }
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = ring[j], d = ring[(j + 1) % n];
      const hit = segCross(a, b, c, d); if (!hit) continue;
      const proper = hit.t > 1e-7 && hit.t < 1 - 1e-7 && hit.u > 1e-7 && hit.u < 1 - 1e-7;
      if (!proper) continue;
      if (depth < 12) {
        const I = [Number(hit.p[0].toFixed(7)), Number(hit.p[1].toFixed(7))];
        const l1 = [I]; for (let k = i + 1; k <= j; k++) l1.push(ring[k]);
        const l2 = [I]; for (let k = j + 1; k <= i + n; k++) l2.push(ring[k % n]);
        splitSimpleLoops(l1, depth + 1, out); splitSimpleLoops(l2, depth + 1, out);
      }
      return out;
    }
  }
  out.push(ring); return out;
}
export function sanitizeRing(poly, eps = 1e-7) {
  let ring = dedupeRing(poly, eps);
  if (ring.length < 3) return [];
  ring = dropCollinear(ring);
  if (ring.length < 3) return [];
  const loops = splitSimpleLoops(ring);
  let best = [], bestArea = 0;
  for (const l of loops) {
    const c = dropCollinear(dedupeRing(l));
    if (c.length < 3) continue;
    const a = Math.abs(polygonArea(c));
    if (a > bestArea + 1e-12) { bestArea = a; best = c; }
  }
  if (best.length < 3 || bestArea < 1e-9) return [];
  // orient rings consistently counter-clockwise (positive signed area)
  return ccw(best);
}
export function cleanPoly(poly) { return sanitizeRing(poly); }
function clipHalf(poly, a, b) {
  const out = [], n = poly.length, ex = b[0] - a[0], ey = b[1] - a[1]; if (!n) return out;
  const side = p => ex * (p[1] - a[1]) - ey * (p[0] - a[0]);
  let prev = poly[n - 1], sp = side(prev);
  for (let i = 0; i < n; i++) {
    const cur = poly[i], sc = side(cur), pin = sp >= -EPS, cin = sc >= -EPS;
    if (cin !== pin) { const d = sp - sc; if (Math.abs(d) > 1e-14) { const t = sp / d; out.push([prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t]); } }
    if (cin) out.push(cur);
    prev = cur; sp = sc;
  }
  return out;
}
export function subtractConvex(subject, clip) {
  const sub = dedupeRing(subject); if (sub.length < 3) return [];
  const c = ccw(dedupeRing(clip)); if (c.length < 3) return [sub];
  let inside = [sub]; const outside = [];
  for (let i = 0; i < c.length && inside.length; i++) {
    const a = c[i], b = c[(i + 1) % c.length], next = [];
    for (const poly of inside) {
      const out = clipHalf(poly, b, a); if (out.length >= 3 && Math.abs(polygonArea(out)) > 1e-8) outside.push(out);
      const inn = clipHalf(poly, a, b); if (inn.length >= 3 && Math.abs(polygonArea(inn)) > 1e-8) next.push(inn);
    }
    inside = next;
  }
  return outside;
}
function earClip(poly) {
  const p = poly.slice(); if (p.length < 3) return [];
  if (polygonArea(p) < 0) p.reverse();
  const idx = p.map((_, i) => i), tris = [];
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTri = (a, b, c, q) => { const d1 = cross(a, b, q), d2 = cross(b, c, q), d3 = cross(c, a, q); return d1 >= -1e-9 && d2 >= -1e-9 && d3 >= -1e-9; };
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const i0 = idx[(i + idx.length - 1) % idx.length], i1 = idx[i], i2 = idx[(i + 1) % idx.length];
      const a = p[i0], b = p[i1], c = p[i2];
      if (cross(a, b, c) <= 1e-10) continue;
      let ear = true; for (const j of idx) { if (j === i0 || j === i1 || j === i2) continue; if (inTri(a, b, c, p[j])) { ear = false; break; } }
      if (!ear) continue; tris.push([a, b, c]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3 && cross(p[idx[0]], p[idx[1]], p[idx[2]]) > 1e-10) tris.push([p[idx[0]], p[idx[1]], p[idx[2]]]);
  return tris;
}
function trisArea(tris) { let s = 0; for (const t of tris) s += Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0])) * .5; return s; }
function shapeTris(outer, holes = []) {
  const ov = outer.map(p => new THREE.Vector2(p[0], p[1]));
  const hv = holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1])));
  let faces;
  try { faces = THREE.ShapeUtils.triangulateShape(ov, hv); } catch { return null; }
  if (!faces || !faces.length) return null;
  const pts = outer.concat(...holes), tris = [];
  for (const f of faces) {
    const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]];
    if (!a || !b || !c) continue;
    const ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * .5;
    if (ar > 1e-12) tris.push([a, b, c]);
  }
  return tris.length ? tris : null;
}
// Triangulate a simple contour with optional holes using THREE.ShapeUtils.triangulateShape (r188).
// The triangulated area is checked against the source region area; strict callers get a thrown error
// (and therefore a rolled back revision) when the triangulation is incomplete or mismatched.
export function triangulateWithHoles(contour, holes = [], opts = {}) {
  const outer = ccw(sanitizeRing(contour)); if (outer.length < 3) return [];
  const hs = [];
  for (const h of holes || []) {
    const r = sanitizeRing(h);
    if (r.length < 3 || Math.abs(polygonArea(r)) < 1e-9) continue;
    if (pointInPoly(r[0], outer) || pointInPoly([(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2], outer)) hs.push(cw(r));
  }
  const target = Math.abs(polygonArea(outer)) - hs.reduce((s, h) => s + Math.abs(polygonArea(h)), 0);
  if (target < 1e-9) return [];
  let tris = shapeTris(outer, hs);
  if (!tris || Math.abs(trisArea(tris) - target) > Math.max(1e-5, target * 2e-4)) {
    // orientation / bridge retry: try holes in the opposite winding and without pre-reversal
    const rawHoles = [];
    for (const h of holes || []) { const r = sanitizeRing(h); if (r.length >= 3 && (pointInPoly(r[0], outer) || pointInPoly([(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2], outer))) rawHoles.push(r); }
    tris = shapeTris(outer, rawHoles) || shapeTris(outer, hs.map(h => h.slice().reverse()));
  }
  // last resort for simple contours with no holes: ear clipping
  if ((!tris || Math.abs(trisArea(tris) - target) > Math.max(1e-5, target * 2e-4)) && !hs.length) tris = earClip(outer);
  if (!tris) { if (opts.strict) throw new Error('breach-geometry: triangulation failed'); return []; }
  const got = trisArea(tris);
  if (Math.abs(got - target) > Math.max(1e-5, target * 2e-4)) {
    if (opts.strict) throw new Error(`breach-geometry: triangulation area ${got.toFixed(6)} != region ${target.toFixed(6)}`);
    return [];
  }
  return tris;
}
export function triangulatePolygon(poly, opts = {}) { return triangulateWithHoles(poly, [], opts); }
// Triangulate a set of nested rings with even-odd fill semantics: outer contours, holes and islands.
export function triangulateRings(rings, opts = {}) {
  const clean = [];
  for (const r of rings || []) {
    const c = sanitizeRing(r);
    if (c.length >= 3 && Math.abs(polygonArea(c)) > 1e-9) clean.push(c);
  }
  if (!clean.length) return [];
  if (clean.length === 1) return triangulateWithHoles(clean[0], [], opts);
  const n = clean.length, areas = clean.map(r => Math.abs(polygonArea(r))), samples = clean.map(interiorPoint);
  const depth = new Array(n).fill(0), parent = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i === j || areas[j] <= areas[i]) continue;
    if (!pointInPoly(samples[i], clean[j])) continue;
    depth[i]++;
    if (parent[i] < 0 || areas[j] < areas[parent[i]]) parent[i] = j;
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    if (depth[i] % 2 !== 0) continue;              // odd depth: hole
    const holes = [];
    for (let j = 0; j < n; j++) if (depth[j] === depth[i] + 1 && parent[j] === i) holes.push(clean[j]);
    out.push(...triangulateWithHoles(clean[i], holes, opts));
  }
  return out;
}
function interiorPoint(ring) {
  let cx = 0, cy = 0; for (const p of ring) { cx += p[0]; cy += p[1]; } cx /= ring.length; cy /= ring.length;
  if (pointInPoly([cx, cy], ring)) return [cx, cy];
  // fallback: step just inside the longest edge on its inner side
  let bi = 0, bl = -1;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; bi = i; } }
  const a = ring[bi], b = ring[(bi + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const s = polygonArea(ring) >= 0 ? 1 : -1, nx = -(b[1] - a[1]) / l * s, ny = (b[0] - a[0]) / l * s;
  const eps = Math.max(1e-4, l * 1e-3);
  return [(a[0] + b[0]) / 2 + nx * eps, (a[1] + b[1]) / 2 + ny * eps];
}
export function subtractOpenings(subject, openingTris, bbox) {
  const sub = dedupeRing(subject); if (sub.length < 3) return [];
  if (bbox) { const sb = polyBBox(sub); if (sb.x1 <= bbox.x0 || sb.x0 >= bbox.x1 || sb.y1 <= bbox.y0 || sb.y0 >= bbox.y1) return [sub]; }
  let pieces = [sub];
  for (const tri of openingTris) {
    if (!tri || tri.length < 3 || Math.abs(polygonArea(tri)) < 1e-10) continue;
    const tb = polyBBox(tri);
    const next = [];
    for (const p of pieces) {
      const pb = polyBBox(p);
      if (pb.x1 <= tb.x0 || pb.x0 >= tb.x1 || pb.y1 <= tb.y0 || pb.y0 >= tb.y1) { next.push(p); continue; }
      for (const q of subtractConvex(p, tri)) {
        if (q.length < 3) continue;
        const c = dropCollinear(dedupeRing(q));
        if (c.length >= 3 && Math.abs(polygonArea(c)) > 1e-7) next.push(c);
      }
    }
    pieces = next; if (!pieces.length) break;
  }
  return pieces.filter(p => p.length >= 3 && Math.abs(polygonArea(p)) > 1e-7);
}

// ---- surface / frame helpers ----------------------------------------------------------------
export function normalizeFace(f, meshDefault) {
  const mesh = f.mesh || meshDefault;
  if (!mesh?.geometry?.attributes?.position) throw new Error('breach-geometry: face needs a mesh with positions');
  const first = Math.max(0, f.first ?? 0);
  const g = mesh.geometry, I = g.index?.array, total = I ? I.length : g.attributes.position.count;
  const count = f.count == null || f.count === 0 ? Math.max(0, Math.floor((total - first) / 3) * 3) : f.count;
  return { ...f, mesh, first, count, offset: f.offset == null ? null : +f.offset, material: f.material ?? mesh.material, role: f.role || 'wall' };
}
export function measureThickness(faces, fallback = THICK) {
  let lo = 1e9, hi = -1e9, n = 0;
  for (const f of faces || []) if (f?.offset != null && Number.isFinite(f.offset)) { lo = Math.min(lo, f.offset); hi = Math.max(hi, f.offset); n++; }
  if (!n) return fallback;
  const d = hi - lo; return d > .025 && d < 2.5 ? d : fallback;
}
export function normalizeSurface(spec, ctx = null) {
  const a = toXZ(spec.a || [spec.x ?? 0, spec.z ?? 0]);
  let b = spec.b ? toXZ(spec.b) : null;
  let nx = spec.nx, nz = spec.nz;
  if (!b) { const L = spec.length ?? spec.len ?? 1, tx = nx != null && nz != null ? nz : 1, tz = nx != null && nz != null ? -nx : 0; b = [a[0] + tx * L, a[1] + tz * L]; }
  if (nx == null || nz == null) { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; nx = dz / L; nz = -dx / L; }
  const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tx = L ? (b[0] - a[0]) / L : nz, tz = L ? (b[1] - a[1]) / L : -nx;
  const faces = (spec.faces || []).map(f => normalizeFace(f, spec.mesh));
  const explicit = faces.map(f => f.offset).filter(v => v != null && Number.isFinite(v));
  const thickness = spec.thickness != null ? +spec.thickness : (explicit.length > 1 ? measureThickness(faces) : THICK);
  const y0 = spec.y0 ?? -1.6, y1 = spec.y1 ?? 12;
  const owners = spec.owners == null ? [] : (Array.isArray(spec.owners) ? spec.owners : [spec.owners]);
  return {
    id: canonicalId({ ...spec, a, b }), owners, kind: spec.kind || 'wall', a, b, nx, nz, tx, tz, L, thickness, y0, y1,
    faces, attachments: spec.attachments ? spec.attachments.map(x => ({ ...x })) : [], floor: spec.floor ?? 0,
    building: spec.building ?? owners[0] ?? null, buildingRef: spec.buildingRef ?? (spec.building && Array.isArray(spec.building.p) ? spec.building : null),
    role: spec.role || 'wall', coreMaterial: spec.coreMaterial ?? null, meta: spec.meta || {},
  };
}
function frameOf(rec) {
  if (rec._tx != null) return { ox: rec._ox, oz: rec._oz, tx: rec._tx, tz: rec._tz, len: rec._len };
  if (rec.tx != null && rec.L != null) return { ox: rec.a[0], oz: rec.a[1], tx: rec.tx, tz: rec.tz, len: rec.L };
  const a = rec.a, b = rec.b, dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
  return { ox: a[0], oz: a[1], tx: dx / len, tz: dz / len, len };
}
export function surfaceFrame(S) { if (S && S.isSlab) return { ox: S.x0, oz: S.z0, tx: 1, tz: 0, len: Math.max(S.x1 - S.x0, S.z1 - S.z0), slab: true }; return frameOf(S); }
const isSlabRecord = rec => !!(rec && (rec._isSlab || (rec.polygon && !(rec.a && rec.b))));
export function slabRingsOf(poly) {
  if (!Array.isArray(poly) || !poly.length) return [];
  if (typeof poly[0] === 'number') { const r = []; for (let i = 0; i + 1 < poly.length; i += 2) r.push([poly[i], poly[i + 1]]); return r.length >= 3 ? [r] : []; }
  if (!Array.isArray(poly[0])) return [];
  if (typeof poly[0][0] === 'number') return [poly];
  if (Array.isArray(poly[0][0])) return poly.filter(r => r && r.length >= 3);
  return [];
}
function pointInRing2(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
function pointInRings2(x, z, rings) {
  if (!rings?.length || !pointInRing2(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing2(x, z, rings[i])) return false;
  return true;
}
function makeInternal(rec, local, ctx) {
  const faces = rec.faces || local?.faces || [];
  if (isSlabRecord(rec) || local?.isSlab) {
    const rings = slabRingsOf(rec.polygon || rec.p || local?.polygon);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const p of rings[0] || []) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    if (!Number.isFinite(x0)) { x0 = z0 = 0; x1 = z1 = 1; }
    const y0 = rec.y0 ?? local?.y0 ?? 0, y1 = rec.y1 ?? local?.y1 ?? y0 + .22;
    return {
      id: rec.id ?? local?.id, rec, local, isSlab: true, polygon: rec.polygon || rec.p || local?.polygon, rings,
      x0, z0, x1, z1, y0, y1, thickness: rec.thickness ?? Math.max(.02, y1 - y0), faces,
      role: rec.role ?? local?.role ?? 'slab', owners: rec.owners ?? local?.owners ?? [],
      coreMaterial: local?.coreMaterial ?? rec.coreMaterial ?? null, meta: local?.meta || rec.meta || {}, _ctx: ctx,
    };
  }
  const fr = frameOf(rec);
  return {
    id: rec.id ?? local?.id, rec, local, a: rec.a ?? local?.a, b: rec.b ?? local?.b, nx: rec.nx ?? local?.nx, nz: rec.nz ?? local?.nz,
    tx: fr.tx, tz: fr.tz, L: fr.len, ox: fr.ox, oz: fr.oz, y0: rec.y0 ?? local?.y0 ?? -1.6, y1: rec.y1 ?? local?.y1 ?? 12,
    thickness: rec.thickness ?? local?.thickness ?? THICK, faces, role: rec.role ?? local?.role ?? 'wall',
    owners: rec.owners ?? local?.owners ?? [], coreMaterial: local?.coreMaterial ?? rec.coreMaterial ?? null, meta: local?.meta || rec.meta || {},
    buildingRef: rec.buildingRef ?? local?.buildingRef ?? null, _ctx: ctx,
  };
}
export function worldPoint(mesh, i, out = new THREE.Vector3()) {
  const P = mesh.geometry.attributes.position;
  return out.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
}

// ---- fallback geometry helpers --------------------------------------------------------------
const V0 = new THREE.Vector3(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
// Material of one source triangle: honours geometry.groups / materialIndex on meshes with a material array.
function triangleMaterialIndex(mesh, t, fallback = 0) {
  const groups = mesh?.geometry?.groups;
  if (Array.isArray(mesh?.material) && groups?.length) {
    for (const g of groups) if (t >= g.start && t < g.start + g.count) return Math.max(0, g.materialIndex | 0);
  }
  return fallback;
}
function materialForTriangle(mesh, face, t) {
  const mats = Array.isArray(mesh?.material) ? mesh.material : (Array.isArray(face?.material) ? face.material : null);
  if (mats) {
    let mi = triangleMaterialIndex(mesh, t, 0);
    if (!Array.isArray(mesh?.material) && mesh?.geometry?.groups?.length) {
      for (const g of mesh.geometry.groups) if (t >= g.start && t < g.start + g.count) { mi = Math.max(0, g.materialIndex | 0); break; }
    }
    return mats[mi] || mats[0] || null;
  }
  return face?.material || mesh?.material || null;
}
function attrNames(g) { return Object.keys(g.attributes).filter(n => n !== 'position'); }
const interpAttr = (attr, i0, i1, i2, w0, w1, w2, k) => attr.getComponent(i0, k) * w0 + attr.getComponent(i1, k) * w1 + attr.getComponent(i2, k) * w2;

export function createGeometry(ctx = {}, storeArg = null) {
  let store = storeArg || ctx?.damageStore || ctx?.breach?.store || ctx?.breachStore || null;
  // A minimal in-memory fallback only when no store is supplied at all (docs/tests); the real game
  // always passes A's damageStore.
  if (!store) {
    const map = new Map(), dm = new Map();
    store = {
      surfaces: map,
      register(s) { const id = s.id ?? canonicalId(s); const rec = { ...s, id }; map.set(id, rec); return rec; },
      unregister() {},
      get(id) { return map.get(id); },
      damage(id) { return dm.get(id) || { openings: [], lost: [], hits: 0, total: 0 }; },
      _setDamage(id, d) { dm.set(id, d); },
    };
  }

  const geometry = {
    ctx, store,
    surfaces: new Map(),               // id -> internal surface wrapper
    meshSurfaces: new Map(),           // mesh -> Set(surfaceId)
    attachments: new Map(),            // id -> normalized attachment
    attBySurface: new Map(),           // surfaceId -> Set(attId) (own + supports)
    attByMesh: new Map(),              // mesh -> Set(attId)
    removed: new Set(),                // attachment ids currently destroyed (published)
    fragments: [],
    derived: new Map(),                // surfaceId -> Set(THREE.Mesh)
    core: new Map(),                   // surfaceId -> THREE.Mesh
    journal: new Map(),                // mesh -> Map(t -> entry)
    gates: new WeakMap(),              // mesh -> [{ first, count, own, on }]: index ranges shown or hidden by LOD
    slabFaceCache: new WeakMap(),
    ownerEntries: new Map(),           // ownerId (surfaceId / att:id) -> Set(entry)
    vjournal: new Map(),               // mesh -> Map(attId -> { range, original })
    published: new Map(),              // surfaceId -> { openings }
    faceOwnerCache: new WeakMap(),     // face -> { mesh, geom, tris, offset }
    coreMaterial: ctx?.breachMaterials?.core || ctx?.breachCoreMaterial || new THREE.MeshLambertMaterial({ color: 0x9c4830 }),
    _key: 0,
  };

  const hook = (name, ...args) => { try { return typeof store?.[name] === 'function' ? store[name](...args) : null; } catch (e) { console.warn('breach-geometry store.' + name + ':', e?.message || e); return null; } };
  const emitFragments = list => {
    if (!list?.length) return;
    for (const f of list) geometry.fragments.push(f);
    hook('onFragments', list);
    if (Array.isArray(store.fragments)) store.fragments.push(...list);
  };

  // ---- openings / damage ----------------------------------------------------------------------
  function publishedOpenings(id) {
    if (typeof store?.damage === 'function') {
      try { const d = store.damage(id); if (d && Array.isArray(d.openings)) return d.openings; } catch {}
    }
    return geometry.published.get(id)?.openings || [];
  }
  // What has to be drawn again on a surface: the whole published record (openings plus damage grid and
  // events) when it has a hole or a visible mark below the opening threshold, otherwise null.
  function visibleDamage(id) {
    let d = null;
    try { d = store?.damage?.(id) || null; } catch {}
    if (d?.openings?.length) return d;
    const dmg = d?.grid?.dmg;
    if (dmg) for (let k = 0; k < dmg.length; k++) if (dmg[k] >= .045) return d;
    const ops = publishedOpenings(id);
    return ops.length ? { openings: ops } : null;
  }
  // Polygon input may be a simple list of points, a flat array or a set of nested rings (outer, holes,
  // islands). Each ring is sanitised; degenerate rings are dropped.
  function inputRings(poly) {
    if (!poly) return [];
    if (Array.isArray(poly) && poly.length && Array.isArray(poly[0]) && Array.isArray(poly[0][0])) {
      return poly.map(r => sanitizeRing(r)).filter(r => r.length >= 3 && Math.abs(polygonArea(r)) > 1e-8);
    }
    const r = sanitizeRing(poly);
    return r.length >= 3 ? [r] : [];
  }
  function normalizeOpenings(damage, surf) {
    const list = Array.isArray(damage) ? damage : damage?.openings || [];
    const out = [];
    for (const o of list) {
      if (!o) continue;
      if (o.surfaceId && surf?.id && o.surfaceId !== surf.id) continue;
      const src = o.polygon || o.points || o;
      const rings = inputRings(src); if (!rings.length) continue;
      const o2 = rings.map(r => r.map(p => [p[0], p[1]]));
      const outer = o2[0].map(p => [p[0], p[1]]);
      const extra = {};
      if (o.frontPolygon) { const f = inputRings(o.frontPolygon); if (f.length) extra.frontPolygon = f[0].map(p => [p[0], p[1]]); }
      if (o.backPolygon) { const b = inputRings(o.backPolygon); if (b.length) extra.backPolygon = b[0].map(p => [p[0], p[1]]); }
      out.push({ id: o.id || ('o' + out.length), polygon: outer, rings: o2, through: o.through !== false, ...extra });
    }
    return out;
  }
  function openingTrisOf(o) {
    const rings = o.rings?.length ? o.rings : [o.polygon];
    if (!rings?.length) return [];
    try { return rings.length > 1 ? triangulateRings(rings, { strict: true }) : triangulateWithHoles(rings[0], [], { strict: true }); }
    catch { return rings.length > 1 ? triangulateRings(rings) : triangulateWithHoles(rings[0], []); }
  }

  // ---- LOD index ranges ------------------------------------------------------------------------
  // A merged far mesh shows one index range per cell. The range belongs to this module, so that the journal, the
  // source triangles and the derived copies all agree with it: a hidden range stays collapsed whatever is rebuilt, and
  // a range shown again keeps its holes. Declare the ranges before registering surfaces on the mesh.
  geometry.gateRange = function gateRange(mesh, first, count) {
    const I = mesh?.geometry?.index?.array; if (!I) return null;
    let list = geometry.gates.get(mesh); if (!list) geometry.gates.set(mesh, list = []);
    const gate = { mesh, first, count, own: I.slice(first, first + count), on: true };
    list.push(gate); return gate;
  };
  function gateOf(mesh, t) {
    const list = geometry.gates.get(mesh);
    if (list) for (let i = 0; i < list.length; i++) { const q = list[i]; if (t >= q.first && t < q.first + q.count) return q; }
    return null;
  }
  geometry.showGate = function showGate(gate, on) {
    if (!gate || gate.on === on) return;
    gate.on = on;
    const { mesh, first, count, own } = gate, index = mesh.geometry.index, I = index.array, map = geometry.journal.get(mesh);
    if (on) {
      I.set(own, first);
      if (map) for (const e of map.values()) if (e.collapsed && e.t >= first && e.t < first + count) I[e.t] = I[e.t + 1] = I[e.t + 2] = e.original[0];
    } else I.fill(0, first, first + count);
    index.addUpdateRange?.(first, count); index.needsUpdate = true;
    for (const set of geometry.derived.values()) for (const m of set) if (m.userData.gate === gate) m.visible = on;
  };

  // ---- shared per-triangle journal -----------------------------------------------------------
  function journalMesh(mesh) {
    let m = geometry.journal.get(mesh); if (!m) geometry.journal.set(mesh, m = new Map());
    return m;
  }
  function captureTri(mesh, t) {
    const g = mesh.geometry, indexed = !!g.index;
    const map = journalMesh(mesh); let e = map.get(t);
    if (e && e.geometry === g) return e;
    const orig = [];
    if (indexed) {
      const gate = gateOf(mesh, t), I = gate ? gate.own : g.index.array, at = gate ? t - gate.first : t;
      orig.push(I[at], I[at + 1], I[at + 2]);
    } else {
      const P = g.attributes.position;
      for (let k = 0; k < 9; k++) orig.push(P.array[t * 3 + k]);
    }
    e = { mesh, t, geometry: g, indexed, original: orig, owners: new Set(), collapsed: false };
    map.set(t, e); return e;
  }
  function writeCollapse(entry) {
    if (entry.collapsed) return;
    const g = entry.mesh.geometry, t = entry.t;
    if (entry.indexed) {
      if (gateOf(entry.mesh, t)?.on === false) { entry.collapsed = true; return; }      // already not drawn
      const I = g.index.array, a = entry.original[0];
      I[t] = I[t + 1] = I[t + 2] = a;
      if (g.index.addUpdateRange) g.index.addUpdateRange(t, 3); g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position, o = entry.original;
      P.setXYZ(t + 1, o[0], o[1], o[2]); P.setXYZ(t + 2, o[0], o[1], o[2]); P.needsUpdate = true;
    }
    entry.collapsed = true;
  }
  function writeRestore(entry) {
    if (!entry.collapsed) return;
    const g = entry.mesh.geometry, t = entry.t;
    if (entry.indexed) {
      if (gateOf(entry.mesh, t)?.on === false) { entry.collapsed = false; return; }     // showGate writes it back
      const I = g.index.array, o = entry.original;
      I[t] = o[0]; I[t + 1] = o[1]; I[t + 2] = o[2];
      if (g.index.addUpdateRange) g.index.addUpdateRange(t, 3); g.index.needsUpdate = true;
    } else {
      const P = g.attributes.position, o = entry.original;
      for (let k = 0; k < 9; k++) P.array[t * 3 + k] = o[k];
      P.needsUpdate = true;
    }
    entry.collapsed = false;
  }
  function attachOwner(mesh, t, owner) {
    const e = captureTri(mesh, t), had = e.owners.has(owner);
    e.owners.add(owner); writeCollapse(e);
    let set = geometry.ownerEntries.get(owner); if (!set) geometry.ownerEntries.set(owner, set = new Set());
    set.add(e);
    return { kind: 'add', mesh, t, owner, had, entry: e };
  }
  function dropEntry(e) {
    writeRestore(e);
    const mesh = e.mesh, map = geometry.journal.get(mesh);
    if (map && map.get(e.t) === e) {
      map.delete(e.t);
      if (!map.size) geometry.journal.delete(mesh);
    }
  }
  function detachOwner(mesh, t, owner) {
    const map = geometry.journal.get(mesh), e = map?.get(t); if (!e || !e.owners.has(owner)) return null;
    e.owners.delete(owner);
    const set = geometry.ownerEntries.get(owner); if (set) { set.delete(e); if (!set.size) geometry.ownerEntries.delete(owner); }
    if (!e.owners.size) dropEntry(e);
    return { kind: 'release', mesh, t, owner, entry: e };
  }
  function releaseOwnerEntries(owner) {
    const set = geometry.ownerEntries.get(owner); if (!set) return;
    for (const e of [...set]) {
      e.owners.delete(owner);
      if (!e.owners.size) dropEntry(e);
    }
    geometry.ownerEntries.delete(owner);
    return true;
  }
  // Original source triangle (survives any other surface having collapsed it).
  function sourceTri(mesh, t) {
    const g = mesh.geometry, indexed = !!g.index, P = g.attributes.position;
    const e = geometry.journal.get(mesh)?.get(t);
    let idx, lp;
    if (indexed) {
      let a, b, c;
      if (e && e.indexed) [a, b, c] = e.original;
      else { const gate = gateOf(mesh, t), I = gate ? gate.own : g.index.array, at = gate ? t - gate.first : t; a = I[at]; b = I[at + 1]; c = I[at + 2]; }
      idx = [a, b, c];
      lp = idx.map(i => [P.getX(i), P.getY(i), P.getZ(i)]);
    } else {
      idx = [t, t + 1, t + 2];
      if (e && !e.indexed) lp = [[e.original[0], e.original[1], e.original[2]], [e.original[3], e.original[4], e.original[5]], [e.original[6], e.original[7], e.original[8]]];
      else lp = idx.map(i => [P.getX(i), P.getY(i), P.getZ(i)]);
    }
    return { idx, lp };
  }
  // Bounds come from the vertices alone, and cutting an indexed mesh only rewrites its index: a merged mesh of 100,000
  // vertices is measured again only when its vertices changed. Trusted only for meshes already in the scene: until then
  // the terrain may still move vertices without telling (lib/terrain.js).
  const measured = new WeakMap();
  function updateBounds(mesh) {
    const g = mesh?.geometry; if (!g) return;
    const P = g.attributes.position, G = g.attributes.aGround, at = measured.get(g);
    if (at && at.P === P && at.v === P.version && at.G === G && at.gv === G?.version && g.boundingBox && g.boundingSphere) return;
    try { g.computeBoundingBox?.(); g.computeBoundingSphere?.(); } catch { /* fixtures without bounds helpers */ }
    let o = mesh; while (o && o !== ctx?.scene) o = o.parent;
    if (o) measured.set(g, { P, v: P.version, G, gv: G?.version });
  }
  function updateBoundsOf(set) {
    if (!set) return;
    for (const m of set) updateBounds(m);
  }
  // vertexRange attachment journal (façade hangings carved as vertex ranges, never index ranges)
  function restoreVertexRange(mesh, attId) {
    const map = geometry.vjournal.get(mesh), e = map?.get(attId); if (!e) return null;
    const P = mesh.geometry.attributes.position, { from, to, data } = e;
    for (let i = from; i < Math.min(to, P.count); i++) { P.setXYZ(i, data[(i - from) * 3], data[(i - from) * 3 + 1], data[(i - from) * 3 + 2]); }
    P.needsUpdate = true; map.delete(attId); if (!map.size) geometry.vjournal.delete(mesh); return e;
  }
  function collapseVertexRange(mesh, attId, from, to) {
    let map = geometry.vjournal.get(mesh); if (!map) geometry.vjournal.set(mesh, map = new Map());
    let e = map.get(attId);
    if (!e) {
      const P = mesh.geometry.attributes.position, data = new Float32Array(Math.max(0, Math.min(to, P.count) - from) * 3);
      for (let i = from; i < Math.min(to, P.count); i++) { data[(i - from) * 3] = P.getX(i); data[(i - from) * 3 + 1] = P.getY(i); data[(i - from) * 3 + 2] = P.getZ(i); }
      e = { mesh, attId, from, to, data }; map.set(attId, e);
    }
    const P = mesh.geometry.attributes.position, x = P.getX(from), y = P.getY(from), z = P.getZ(from);
    for (let i = from + 1; i < Math.min(to, P.count); i++) P.setXYZ(i, x, y, z);
    P.needsUpdate = true;
    return e;
  }

  // ---- face owner triangles (measured; cached per face) --------------------------------------
  function faceOwners(surf, face) {
    const mesh = face.mesh; if (!mesh?.geometry?.attributes?.position) return [];
    if (surf.isSlab) {
      let cache = geometry.slabFaceCache.get(face);
      if (cache && cache.mesh === mesh && cache.geom === mesh.geometry && cache.first === face.first && cache.count === face.count && cache.sid === surf.id) return cache.tris;
      mesh.updateWorldMatrix?.(true, false);
      const mw = mesh.matrixWorld?.elements || [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
      const g = mesh.geometry, I = g.index?.array, P = g.attributes.position;
      const total = I ? I.length : P.count;
      const first = Math.max(0, face.first ?? 0);
      const count = face.count == null || face.count === 0 ? Math.max(0, Math.floor((total - first) / 3) * 3) : face.count;
      const range = Math.min(total, first + count);
      const tris = [];
      const yLo = Math.min(surf.y0, surf.y1) - .25, yHi = Math.max(surf.y0, surf.y1) + .25;
      for (let t = first; t + 2 < range; t += 3) {
        const src = sourceTri(mesh, t), lp = src.lp;
        let yMin = Infinity, yMax = -Infinity, cx = 0, cz = 0, ok = true;
        const pts = [];
        for (let k = 0; k < 3; k++) {
          const p = lp[k];
          const wx = mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], wy = mw[1] * p[0] + mw[5] * p[1] + mw[9] * p[2] + mw[13], wz = mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14];
          if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) { ok = false; break; }
          pts.push([wx, wz]); yMin = Math.min(yMin, wy); yMax = Math.max(yMax, wy); cx += wx / 3; cz += wz / 3;
        }
        if (!ok || yMax < yLo || yMin > yHi) continue;
        if (!pointInRings2(cx, cz, surf.rings)) continue;
        if (Math.abs((pts[1][0] - pts[0][0]) * (pts[2][1] - pts[0][1]) - (pts[1][1] - pts[0][1]) * (pts[2][0] - pts[0][0])) < 1e-9) continue;
        tris.push(t);
      }
      geometry.slabFaceCache.set(face, { mesh, geom: g, first, count, sid: surf.id, tris });
      return tris;
    }
    let cache = geometry.faceOwnerCache.get(face);
    if (cache && cache.mesh === mesh && cache.geom === mesh.geometry && cache.offset === face.offset && cache.first === face.first && cache.count === face.count) return cache.tris;
    mesh.updateWorldMatrix?.(true, false);
    const mw = mesh.matrixWorld?.elements || [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    const g = mesh.geometry, I = g.index?.array, P = g.attributes.position;
    const range = Math.min(I ? I.length : P.count, face.first + (face.count || 0));
    const tris = [], tol = PLANE_TOL;
    const eps = .03;
    const lim = Math.max(1.0, surf.thickness + .55);
    for (let t = face.first; t + 2 < range; t += 3) {
      const src = sourceTri(mesh, t), [ia, ib, ic] = src.idx, lp = src.lp;
      const W = lp.map(p => [mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], mw[1] * p[0] + mw[5] * p[1] + mw[9] * p[2] + mw[13], mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14]]);
      const o = W.map(p => (p[0] - surf.ox) * surf.nx + (p[2] - surf.oz) * surf.nz);
      const u = W.map(p => (p[0] - surf.ox) * surf.tx + (p[2] - surf.oz) * surf.tz), y = W.map(p => p[1]);
      if (face.offset != null) {
        // The face names its own triangles. The surface's line may have moved by a few centimetres since they were
        // measured (walls merged, a footprint drawn with a nearly straight corner left out): a strict test here
        // left those walls whole in their holes.
        const slack = .004 * Math.min(surf.L, 40);
        if (Math.abs(o[0] - o[1]) > tol + slack || Math.abs(o[0] - o[2]) > tol + slack) continue;
        // stored offsets are rounded to the centimetre; a tight tolerance keeps nearby detail planes
        // (window cards, frames) as distinct faces instead of cutting the same triangle twice
        if (Math.abs((o[0] + o[1] + o[2]) / 3 - face.offset) > .015 + slack) continue;
      } else if (Math.abs(o[0]) > lim || Math.abs(o[1]) > lim || Math.abs(o[2]) > lim) continue;
      const minU = Math.min(...u), maxU = Math.max(...u), minY = Math.min(...y), maxY = Math.max(...y);
      if (maxU < -tol - .05 || minU > surf.L + tol + .05) continue;
      if (maxY < surf.y0 - .05 || minY > surf.y1 + .05) continue;
      // A triangle belongs to this surface segment, not to every collinear neighbour sharing the mesh.
      // Centroid ownership keeps split segments disjoint (no double cuts, no sliver left on the other side).
      const cu = (u[0] + u[1] + u[2]) / 3, cy = (y[0] + y[1] + y[2]) / 3;
      if (cu < -1e-4 || cu > surf.L + 1e-4) continue;
      if (cy < surf.y0 - .05 || cy > surf.y1 + .05) continue;
      tris.push(t);
    }
    geometry.faceOwnerCache.set(face, { mesh, geom: g, offset: face.offset, first: face.first, count: face.count, tris });
    return tris;
  }
  // Expose actual owner triangles for diagnostics/tests.
  geometry.ownerTriangles = (surfaceOrId) => {
    const surf = typeof surfaceOrId === 'string' ? geometry.surfaces.get(surfaceOrId) : wrap(surfaceOrId);
    if (!surf) return [];
    const out = [];
    for (const f of surf.faces) for (const t of faceOwners(surf, f)) out.push({ mesh: f.mesh, t, offset: f.offset });
    return out;
  };

  // ---- wrapping A's records ------------------------------------------------------------------
  function wrap(recOrId, local = null) {
    if (!recOrId) return null;
    const rec = typeof recOrId === 'string' ? (store.get?.(recOrId) || geometry.surfaces.get(recOrId)?.rec) : recOrId;
    if (!rec) return null;
    geometry.surfaces.set(rec.id, makeInternal(rec, local, ctx)); // refresh frame/faces/thickness from A record
    return geometry.surfaces.get(rec.id);
  }
  function getSurf(surfaceOrId, local = null) {
    const id = typeof surfaceOrId === 'string' ? surfaceOrId : surfaceOrId?.id;
    if (typeof surfaceOrId === 'object' && surfaceOrId && surfaceOrId.id != null) return wrap(surfaceOrId, geometry.surfaces.get(id)?.local || local);
    return geometry.surfaces.get(id) || wrap(id, local);
  }
  function indexFaceMesh(mesh, id) {
    if (!mesh) return;
    let set = geometry.meshSurfaces.get(mesh); if (!set) geometry.meshSurfaces.set(mesh, set = new Set());
    set.add(id);
  }
  function indexAttachment(att) {
    const ids = new Set([att.surfaceId, ...(att.supports || []).map(s => s.surfaceId)].filter(Boolean));
    att._surfaces = ids;
    for (const sid of ids) { let set = geometry.attBySurface.get(sid); if (!set) geometry.attBySurface.set(sid, set = new Set()); set.add(att.id); }
    const meshes = new Set([att.mesh, ...(att.faces || []).map(f => f.mesh)].filter(Boolean));
    att._meshes = meshes;
    for (const m of meshes) { let set = geometry.attByMesh.get(m); if (!set) geometry.attByMesh.set(m, set = new Set()); set.add(att.id); }
  }
  function unindexAttachment(att) {
    if (att._surfaces) for (const sid of att._surfaces) { const set = geometry.attBySurface.get(sid); if (set) { set.delete(att.id); if (!set.size) geometry.attBySurface.delete(sid); } }
    if (att._meshes) for (const m of att._meshes) { const set = geometry.attByMesh.get(m); if (set) { set.delete(att.id); if (!set.size) geometry.attByMesh.delete(m); } }
  }

  // ---- attachment supports -------------------------------------------------------------------
  function normalizeSupport(s, defaultSurface) {
    if (!s) return null;
    const sup = Array.isArray(s) ? { u0: s[0], u1: s[1], y0: s[2], y1: s[3], surfaceId: defaultSurface } : s;
    let poly = null;
    if (sup.polygon) { const r = sanitizeRing(sup.polygon); if (r.length >= 3) poly = r; }
    let u0 = Number(sup.u0), u1 = Number(sup.u1), y0 = Number(sup.y0), y1 = Number(sup.y1);
    if (!poly && [u0, u1, y0, y1].every(Number.isFinite)) { if (u0 > u1) [u0, u1] = [u1, u0]; if (y0 > y1) [y0, y1] = [y1, y0]; poly = rectPoly(u0, u1, y0, y1); }
    if (poly) { const bb = polyBBox(poly); if (!Number.isFinite(u0)) u0 = bb.x0; if (!Number.isFinite(u1)) u1 = bb.x1; if (!Number.isFinite(y0)) y0 = bb.y0; if (!Number.isFinite(y1)) y1 = bb.y1; }
    return { surfaceId: sup.surfaceId || defaultSurface, u0, u1, y0, y1, polygon: poly };
  }
  const openingTris = new WeakMap();      // by the outline's own array: a revision that changes an opening publishes a new one
  function supportHolds(sup, openingsLookup) {
    const ops = openingsLookup(sup.surfaceId) || [];
    const poly = sup.polygon || rectPoly(sup.u0, sup.u1, sup.y0, sup.y1);
    if (!poly || poly.length < 3 || Math.abs(polygonArea(poly)) < 1e-8) return false;
    const tris = []; let obb = null;
    for (const o of ops) {
      if (!o) continue;
      let rings;
      if (o.rings?.length) rings = o.rings;
      else rings = inputRings(o.polygon || o.points || o);
      if (!rings?.length) continue;
      // the same openings are asked about for every piece hung on the wall: triangulate each outline once
      let ts = o.rings?.length || o.polygon || o.points ? openingTris.get(o.rings?.length ? o.rings : o.polygon || o.points) : null;
      if (!ts) { ts = rings.length > 1 ? triangulateRings(rings) : triangulateWithHoles(rings[0], []); const key = o.rings?.length ? o.rings : o.polygon || o.points; if (key) openingTris.set(key, ts); }
      for (const t of ts) {
        tris.push(t);
        for (const p of t) { if (!obb) obb = { x0: p[0], y0: p[1], x1: p[0], y1: p[1] }; else { obb.x0 = Math.min(obb.x0, p[0]); obb.x1 = Math.max(obb.x1, p[0]); obb.y0 = Math.min(obb.y0, p[1]); obb.y1 = Math.max(obb.y1, p[1]); } }
      }
    }
    if (!tris.length) return true;
    const at0 = Math.abs(polygonArea(poly));
    const pieces = subtractOpenings(poly, tris, obb);
    let area = 0; for (const p of pieces) area += Math.abs(polygonArea(p));
    // a wall opening that eats almost the whole support (leaving only ragged grid slivers) drops
    // the element as well: no sills, shutters or frames hanging by a few centimetres of wall
    return area > Math.max(1e-4, at0 * .12);
  }
  function fragmentOf(att, faces, owners) {
    const list = Array.isArray(faces) ? faces : [faces];
    const firstFace = list.find(f => f?.mesh) || list[0];
    if (!firstFace?.mesh) return null;
    const mesh = firstFace.mesh, g = mesh.geometry, P = g.attributes.position, I = g.index?.array;
    const attrs = attrNames(g).map(n => [n, g.attributes[n], g.attributes[n].itemSize]);
    const pos = [], data = {}; for (const [n, , s] of attrs) data[n] = { d: [], s };
    const vr = att?.vertexRange;
    mesh.updateWorldMatrix?.(true, false);
    const mw = mesh.matrixWorld?.elements || IDENT_M;
    const normalMat = new THREE.Matrix3().getNormalMatrix(new THREE.Matrix4().fromArray(mw));
    const nv = new THREE.Vector3();
    let cx = 0, cy = 0, cz = 0, n = 0, minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    const add = (i) => {
      const sx = P.getX(i), sy = P.getY(i), sz = P.getZ(i);
      const x = mw[0] * sx + mw[4] * sy + mw[8] * sz + mw[12], y = mw[1] * sx + mw[5] * sy + mw[9] * sz + mw[13], z = mw[2] * sx + mw[6] * sy + mw[10] * sz + mw[14];
      pos.push(x, y, z); cx += x; cy += y; cz += z; n++;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      for (const [name, attr, size] of attrs) {
        if (name === 'normal' && size === 3) {
          nv.set(attr.getComponent(i, 0), attr.getComponent(i, 1), attr.getComponent(i, 2)).applyMatrix3(normalMat);
          const l = nv.length() || 1; data[name].d.push(nv.x / l, nv.y / l, nv.z / l);
        } else for (let k = 0; k < size; k++) data[name].d.push(attr.getComponent(i, k));
      }
    };
    const emitTri = (ia, ib, ic) => {
      if (ia === ib || ib === ic || ia === ic) return;
      const pa = [P.getX(ia), P.getY(ia), P.getZ(ia)], pb = [P.getX(ib), P.getY(ib), P.getZ(ib)], pc = [P.getX(ic), P.getY(ic), P.getZ(ic)];
      const ex = pb[0] - pa[0], ey = pb[1] - pa[1], ez = pb[2] - pa[2], fx = pc[0] - pa[0], fy = pc[1] - pa[1], fz = pc[2] - pa[2];
      if (Math.hypot(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) < 1e-10) return;      // collapsed/zero-area
      add(ia); add(ib); add(ic);
    };
    if (vr) {
      const last = I ? I.length : P.count, inR = i => i >= vr.from && i < vr.to;
      for (let t = 0; t + 2 < last; t += 3) {
        const ia = I ? I[t] : t, ib = I ? I[t + 1] : t + 1, ic = I ? I[t + 2] : t + 2;
        if (inR(ia) || inR(ib) || inR(ic)) emitTri(ia, ib, ic);
      }
    } else for (const face of list) {
      const fmesh = face.mesh || mesh; if (fmesh !== mesh) continue;
      const first = Math.max(0, face.first ?? 0), total = I ? I.length : P.count;
      const last = Math.min(total, first + (face.count == null || face.count === 0 ? total - first : face.count));
      for (let t = first; t + 2 < last; t += 3) emitTri(I ? I[t] : t, I ? I[t + 1] : t + 1, I ? I[t + 2] : t + 2);
    }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    for (const [name, , size] of attrs) fg.setAttribute(name, new THREE.Float32BufferAttribute(data[name].d, size));
    fg.computeBoundingBox(); fg.computeBoundingSphere();
    const material = materialForTriangle(mesh, firstFace, firstFace.first ?? 0);
    return { id: att.id, attachmentId: att.id, kind: att.kind || 'attachment', owners: owners || att.owners || [], surfaceId: att.surfaceId || null, mesh, face: { first: firstFace.first ?? 0, count: firstFace.count ?? 0 }, material, geometry: fg, triangles: n / 3, centre: n ? [cx / n, cy / n, cz / n] : null, bounds: { x0: minX, x1: maxX, y0: minY, y1: maxY, z0: minZ, z1: maxZ } };
  }

  // ---- real wall volume (facade / core / inner wall separation) -------------------------------
  // Measures each registered face plane from its actual triangles: area and the sign of the geometric
  // normal against the canonical wall normal. The wall volume is the span between the two opposite
  // principal faces (custom boxes) or, for a single facade plane, the thickness on the side opposite
  // the face normal. The fracture/core is always clamped inside this span: no brick arch or slab may
  // ever be built outside the original wall.
  const faceStatsCache = new WeakMap();
  function faceStats(surf, face) {
    const mesh = face.mesh; if (!mesh?.geometry?.attributes?.position) return null;
    let c = faceStatsCache.get(face);
    if (c && c.mesh === mesh && c.geom === mesh.geometry && c.first === face.first && c.count === face.count && c.offset === face.offset) return c;
    const tris = faceOwners(surf, face);
    mesh.updateWorldMatrix?.(true, false);
    const mw = mesh.matrixWorld?.elements || IDENT_M;
    let area = 0, signSum = 0, offSum = 0;
    for (const t of tris) {
      const src = sourceTri(mesh, t), lp = src.lp;
      const W = lp.map(p => [mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], mw[1] * p[0] + mw[5] * p[1] + mw[9] * p[2] + mw[13], mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14]]);
      const e1 = [W[1][0] - W[0][0], W[1][1] - W[0][1], W[1][2] - W[0][2]], e2 = [W[2][0] - W[0][0], W[2][1] - W[0][1], W[2][2] - W[0][2]];
      const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
      const len = Math.hypot(nx, ny, nz); if (len < 1e-10) continue;
      const a = len * .5; area += a;
      const dot = nx * surf.nx + nz * surf.nz;
      signSum += (dot >= 0 ? 1 : -1) * a;
      const om = (W.reduce((s, p) => s + (p[0] - surf.ox) * surf.nx + (p[2] - surf.oz) * surf.nz, 0)) / 3;
      offSum += om * a;
    }
    const computed = area > 1e-9 ? offSum / area : null;
    const offset = Number.isFinite(face.offset) ? +face.offset : (computed ?? 0);
    c = { mesh, geom: mesh.geometry, first: face.first, count: face.count, offset: face.offset, value: offset, area, normalSign: area > 1e-9 ? Math.sign(signSum) : 0 };
    faceStatsCache.set(face, c);
    return c;
  }
  function wallVolume(surf) {
    const groups = new Map();
    for (const face of surf.faces || []) {
      if (!face?.mesh) continue;
      const st = faceStats(surf, face); if (!st || st.area < 1e-8 || !Number.isFinite(st.value)) continue;
      const key = Math.round(st.value * 100);
      let g = groups.get(key);
      if (!g) groups.set(key, g = { off: 0, area: 0, signSum: 0, wOff: 0 });
      g.area += st.area; g.signSum += st.normalSign * st.area; g.wOff += st.value * st.area;
    }
    const list = [...groups.values()].map(g => ({ off: g.wOff / g.area, area: g.area, sign: Math.sign(g.signSum) })).sort((a, b) => b.area - a.area);
    const fallbackT = Math.max(.05, Number.isFinite(surf.thickness) && surf.thickness > 0 ? surf.thickness : THICK);
    if (!list.length) return { lo: -fallbackT, hi: 0, front: 0, back: -fallbackT, thickness: fallbackT, groups: [] };
    const primary = list[0];
    let secondary = null;
    const maxSpan = Math.max(1.2, fallbackT + .6);
    for (const g of list.slice(1)) {
      const d = Math.abs(g.off - primary.off);
      if (d < .08 || d > maxSpan) continue;
      if (g.area < Math.max(primary.area * .2, .08)) continue;
      if (primary.sign && g.sign && g.sign === primary.sign) continue;      // opposite wall faces point opposite ways
      secondary = g; break;
    }
    let lo, hi, front, back;
    if (secondary && Math.abs(secondary.off - primary.off) >= .04) {
      lo = Math.min(primary.off, secondary.off); hi = Math.max(primary.off, secondary.off);
      front = primary.off; back = secondary.off;
    } else {
      const sign = primary.sign || 1;
      if (sign > 0) { lo = primary.off - fallbackT; hi = primary.off; } else { lo = primary.off; hi = primary.off + fallbackT; }
      front = primary.off; back = sign > 0 ? lo : hi;
    }
    if (!(hi > lo + 1e-4)) { hi = lo + fallbackT; back = hi; }
    return { lo, hi, front, back, thickness: hi - lo, groups: list };
  }
  // Where the element really is, for the broken edges: the floor or ceiling triangles that were built (nothing is drawn
  // over a storey part that has none), and not the open air of porticoes on a wall.
  // the paint of a wall, from the colours the house is drawn with: that of its widest triangle (the trimmings are small)
  function wallColour(surf) {
    let best = 0, colour = null;
    const vol = wallVolume(surf);
    for (const face of surf.faces || []) {
      if (vol && Number.isFinite(face.offset) && Math.abs(face.offset - vol.front) > .025) continue;      // the street face only
      const C = face.mesh?.geometry?.attributes?.color; if (!C) continue;
      let n = 0;
      for (const t of faceOwners(surf, face)) {
        if (++n > 200) break;
        const { idx, lp } = sourceTri(face.mesh, t), [a, b, c] = lp;
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        if (area > best) { best = area; colour = [C.getX(idx[0]), C.getY(idx[0]), C.getZ(idx[0])]; }
      }
    }
    return colour;
  }
  function materialOf(surf, slab) {
    if (!slab) return store.airAt && surf.rec ? (u, y) => !store.airAt(surf.rec, u, y) : null;
    const tris = [];
    for (const face of surf.faces) {
      if (!face.mesh) continue;
      const mw = face.mesh.matrixWorld?.elements || IDENT_M;
      for (const t of faceOwners(surf, face)) {
        const [a, b, c] = sourceTri(face.mesh, t).lp.map(p => [mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14]]);
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (Math.abs(area) > 1e-6) tris.push({ a, b, c, s: Math.sign(area), x0: Math.min(a[0], b[0], c[0]), x1: Math.max(a[0], b[0], c[0]), z0: Math.min(a[1], b[1], c[1]), z1: Math.max(a[1], b[1], c[1]) });
      }
    }
    if (!tris.length) return null;
    const side = (p, q, x, z) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
    return (x, z) => tris.some(t => x >= t.x0 && x <= t.x1 && z >= t.z0 && z <= t.z1
      && side(t.a, t.b, x, z) * t.s >= -1e-6 && side(t.b, t.c, x, z) * t.s >= -1e-6 && side(t.c, t.a, x, z) * t.s >= -1e-6);
  }

  // ---- staged rebuild ------------------------------------------------------------------------
  // Builds the full new state of one surface from the original source triangles against the damage
  // openings. Public meshes and scene are untouched until result.commit().
  geometry.profile = null;
  // One drawn triangle can run past the end of its surface into the next stretch of the same wall (a footprint edge drawn
  // whole, split for damage where the neighbour's wall begins). It is cut by one surface only, so that surface must also
  // cut what the holes of the stretches next door reach, outside its own span: otherwise the wall stays drawn over a
  // hole that is already open to the walker.
  function nextStretches(surf) {
    if (!store?.near || !Number.isFinite(surf.tx) || !(surf.L > 0)) return [];
    const out = [];
    for (const N of (store.peek || store.near)(surf.ox + surf.tx * surf.L / 2, surf.oz + surf.tz * surf.L / 2, surf.L / 2 + 1)) {
      if (!N || N.id === surf.id || N._isSlab || !N.a || !N.b) continue;
      if (Math.max(Math.abs((N.a[0] - surf.ox) * surf.nx + (N.a[1] - surf.oz) * surf.nz), Math.abs((N.b[0] - surf.ox) * surf.nx + (N.b[1] - surf.oz) * surf.nz)) > .05) continue;
      const u0 = (N.a[0] - surf.ox) * surf.tx + (N.a[1] - surf.oz) * surf.tz, u1 = (N.b[0] - surf.ox) * surf.tx + (N.b[1] - surf.oz) * surf.tz;
      if (Math.min(u0, u1) < -.05 || Math.max(u0, u1) > surf.L + .05) out.push({ N, u0, u1 });
    }
    return out;
  }
  // the parts of the neighbours' holes that lie outside this surface's span, in its own (u, y)
  function reachingOpenings(surf, stretches) {
    const out = [];
    for (const { N, u0, u1 } of stretches) {
      const len = Math.hypot(N.b[0] - N.a[0], N.b[1] - N.a[1]) || 1;
      for (const o of publishedOpenings(N.id)) {
        if (!o || o.through === false || o.door) continue;
        for (const ring of inputRings(o.polygon)) {
          const mapped = ring.map(([u, y]) => [u0 + (u1 - u0) * u / len, y]);
          if (mapped.some(q => q[0] < -.001 || q[0] > surf.L + .001)) out.push({ from: N.id + '/' + (o.id || ''), ring: mapped });
        }
      }
    }
    return out;
  }
  const reachSeen = new Map(), overruns = new Map();
  // does this stretch own a triangle that runs past one of its own ends?
  function runsOver(N) {
    const key = N.id + ':' + N.faces.length;
    let yes = overruns.get(key);
    if (yes === undefined) {
      const W = getSurf(N.id);
      yes = !!W && geometry.ownerTriangles(N.id).some(({ mesh, t }) => {
        const m = mesh.matrixWorld?.elements || IDENT_M;
        return sourceTri(mesh, t).lp.some(p => {
          const u = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12] - W.ox) * W.tx + (m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14] - W.oz) * W.tz;
          return u < -.05 || u > W.L + .05;
        });
      });
      overruns.set(key, yes);
    }
    return yes;
  }
  // A change of this surface's holes is drawn again on the stretches next door whose triangles run into them.
  function redrawNextDoor(surf, stretches, openings) {
    // the shape, not only the name: a hole that grows keeps its id
    let sig = '';
    for (const o of openings) if (o.through !== false) for (const r of inputRings(o.polygon)) { let u = 0, y = 0; for (const q of r) u += q[0], y += q[1]; sig += `${o.id || ''}:${r.length}:${u.toFixed(2)}:${y.toFixed(2)};`; }
    for (const { N } of stretches) {
      const key = surf.id + '>' + N.id;
      if (sig === (reachSeen.get(key) || '') || !N.faces?.some(f => f.mesh) || !runsOver(N)) continue;
      reachSeen.set(key, sig);
      store.rebuild?.(N.id);
    }
  }

  geometry.rebuildSteps = function* rebuildSteps(surfaceOrId, damage) {
    const prof = geometry.profile || null;
    let tk = prof ? performance.now() : 0;
    const lap = name => {
      if (!prof) return;
      const now = performance.now(), dt = now - tk;
      prof[name + 'Ms'] = (prof[name + 'Ms'] || 0) + dt;
      if (dt > (prof.maxSliceMs || 0)) prof.maxSliceMs = dt;
      tk = now;
    };
    const pause = () => { if (prof) prof.yields = (prof.yields || 0) + 1; };
    const surf = getSurf(surfaceOrId);
    if (!surf) return null;
    const slab = !!surf.isSlab;
    const openings = normalizeOpenings(damage ?? { openings: publishedOpenings(surf.id) }, surf);
    if (slab) {
      const recHoles = surf.rec?.holes || surf.local?.holes || [];
      for (const h of recHoles) {
        const rings = inputRings(h); if (!rings.length) continue;
        const poly = rings[0];
        if (openings.some(o => o.polygon === h || (o.polygon.length === poly.length && Math.abs(o.polygon[0][0] - poly[0][0]) < 1e-4 && Math.abs(o.polygon[0][1] - poly[0][1]) < 1e-4))) continue;
        openings.push({ id: 'h' + openings.length, polygon: poly, rings, through: true });
      }
    }
    const openingTris = [], obb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    for (const o of openings) {
      o._tris = openingTrisOf(o);
      for (const tri of o._tris) {
        openingTris.push(tri);
        for (const p of tri) { obb.x0 = Math.min(obb.x0, p[0]); obb.x1 = Math.max(obb.x1, p[0]); obb.y0 = Math.min(obb.y0, p[1]); obb.y1 = Math.max(obb.y1, p[1]); }
      }
    }
    const stretches = slab ? [] : nextStretches(surf);
    const reachTris = [], reachObb = { ...obb };
    if (stretches.length) {
      redrawNextDoor(surf, stretches, openings);
      for (const h of reachingOpenings(surf, stretches)) for (const tri of openingTrisOf({ polygon: h.ring })) {
        reachTris.push(tri);
        for (const p of tri) { reachObb.x0 = Math.min(reachObb.x0, p[0]); reachObb.x1 = Math.max(reachObb.x1, p[0]); reachObb.y0 = Math.min(reachObb.y0, p[1]); reachObb.y1 = Math.max(reachObb.y1, p[1]); }
      }
    }
    const withReach = reachTris.length ? openingTris.concat(reachTris) : openingTris;
    lap('prepare');
    pause();
    yield; tk = prof ? performance.now() : 0;
    let clipYield = 0;
    const hiddenByMesh = new Map();  // mesh -> Set(t)
    const markHidden = (mesh, t) => { let s = hiddenByMesh.get(mesh); if (!s) hiddenByMesh.set(mesh, s = new Set()); s.add(t); };
    const groups = new Map();        // derived groups keyed mesh|material|role
    let clipped = 0, wallClipped = 0;
    const meshId = m => { let id = m.userData?.__geomId; if (!id) id = m.userData.__geomId = ++geometry._key; return id; };
    const vol = slab ? null : wallVolume(surf);
    const layerOf = face => {
      if (slab) return 'slab';
      if (!vol || !Number.isFinite(face.offset)) return 'facade';
      if (Math.abs(face.offset - vol.front) <= .025) return 'facade';
      if (Math.abs(face.offset - vol.back) <= .025) return 'inner';
      return 'detail';
    };
    if (geometry._testFailTriangulation) throw new Error('breach-geometry: forced triangulation failure');

    // staged attachments touching this surface (indexed by surface, no full scan)
    const attIds = new Set(geometry.attBySurface.get(surf.id) || []);
    const attPlan = []; // { att, remove, fragment? }
    const publishedOverride = id => id === surf.id ? openings : publishedOpenings(id);
    for (const attId of attIds) {
      const att = geometry.attachments.get(attId); if (!att) continue;
      if (geometry.removed.has(att.id)) { attPlan.push({ att, remove: true, already: true }); continue; }
      let holds = false;
      for (const sup of att.supports || []) if (supportHolds(sup, publishedOverride)) { holds = true; break; }
      if (holds) { attPlan.push({ att, remove: false }); continue; }
      const faces = att.faces?.length ? att.faces : (att.face ? [att.face] : []);
      let frag = null;
      if (att.vertexRange && att.mesh) { const f = normalizeFace({ mesh: att.mesh, first: 0, count: 0 }, att.mesh); frag = fragmentOf(att, [f], att.owners); }
      else if (faces.length) { const fl = faces.map(f => normalizeFace(f, att.mesh)); frag = fragmentOf(att, fl, att.owners); }
      attPlan.push({ att, remove: true, already: false, frag });
      lap('stage'); pause(); yield; tk = prof ? performance.now() : 0;
    }

    // triangles of elements that fall whole (now or in an earlier revision): never redrawn as clipped remnants
    const falling = new Set(attPlan.filter(p => p.remove).map(p => p.att.id));
    const goneOf = mesh => {
      const faces = [], verts = [];
      for (const attId of geometry.attByMesh.get(mesh) || []) {
        const att = geometry.attachments.get(attId); if (!att || !(falling.has(attId) || geometry.removed.has(attId) && !attIds.has(attId))) continue;
        if (att.vertexRange && att.mesh === mesh) verts.push(att.vertexRange);
        for (const f0 of att.faces?.length ? att.faces : att.face ? [att.face] : []) { const f = normalizeFace(f0, att.mesh); if (f.mesh === mesh) faces.push(f); }
      }
      return faces.length || verts.length ? { faces, verts } : null;
    };
    const fallen = (gone, t, idx) => gone.faces.some(f => t >= f.first && t < f.first + f.count) || gone.verts.some(v => idx.some(i => i >= v.from && i < v.to));

    const processedTris = new Set(); let seenTris = 0;
    if (withReach.length) {
      for (const face of surf.faces) {
        if (!face.mesh) continue;
        const mesh = face.mesh, mw = mesh.matrixWorld?.elements || IDENT_M;
        mesh.updateWorldMatrix?.(true, false);
        const layer = slab ? 'slab' : layerOf(face);
        const isShell = slab || (layer !== 'overlay' && layer !== 'detail');
        const g = mesh.geometry;
        const attrs = attrNames(g).map(n => [n, g.attributes[n], g.attributes[n].itemSize]);
        const owners = faceOwners(surf, face), gone = goneOf(mesh);
        for (const t of owners) {
          const triKey = meshId(mesh) + ':' + t;
          if (processedTris.has(triKey)) continue;
          processedTris.add(triKey);
          // a pause by triangles looked at, not only by triangles cut: most are passed over, and a big wall has thousands
          if ((++seenTris & 127) === 0) { lap('clip'); pause(); yield; tk = prof ? performance.now() : 0; }
          const hadJournal = !!geometry.journal.get(mesh)?.get(t);
          const src = sourceTri(mesh, t), ia = src.idx[0], ib = src.idx[1], ic = src.idx[2], lp = src.lp;
          if (gone && fallen(gone, t, src.idx)) continue;
          const W = lp.map(p => [mw[0] * p[0] + mw[4] * p[1] + mw[8] * p[2] + mw[12], mw[1] * p[0] + mw[5] * p[1] + mw[9] * p[2] + mw[13], mw[2] * p[0] + mw[6] * p[1] + mw[10] * p[2] + mw[14]]);
          const c = slab ? W.map(p => [p[0], p[2]]) : W.map(p => [(p[0] - surf.ox) * surf.tx + (p[2] - surf.oz) * surf.tz, p[1]]);
          const minU = Math.min(c[0][0], c[1][0], c[2][0]), maxU = Math.max(c[0][0], c[1][0], c[2][0]);
          const minY = Math.min(c[0][1], c[1][1], c[2][1]), maxY = Math.max(c[0][1], c[1][1], c[2][1]);
          // only a triangle that leaves this surface's span is cut by the holes next door too
          const runsOn = reachTris.length && (minU < -.001 || maxU > surf.L + .001);
          const cut = runsOn ? withReach : openingTris, box = runsOn ? reachObb : obb;
          if (!cut.length || maxU <= box.x0 || minU >= box.x1 || maxY <= box.y0 || minY >= box.y1) continue;
          const tri = [[c[0][0], c[0][1]], [c[1][0], c[1][1]], [c[2][0], c[2][1]]];
          const area0 = Math.abs(polygonArea(tri));
          if (area0 < 1e-9) {
            // A triangle already collapsed by a hidden LOD range has no source geometry left: never journal it.
            if (!hadJournal) continue;
            const mid = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3];
            let inside = false;
            for (const o of openings) if (inputRings(o.polygon).some(r => pointInPoly(mid, r))) { inside = true; break; }
            if (inside) { markHidden(mesh, t); clipped++; if (isShell) wallClipped++; }
            continue;
          }
          const pieces = subtractOpenings(tri, cut, box);
          let remain = 0; for (const p of pieces) remain += Math.abs(polygonArea(p));
          if (remain >= area0 - Math.max(1e-7, area0 * 1e-7)) continue;
          markHidden(mesh, t); clipped++; if (isShell) wallClipped++;
          if (remain < 1e-7) continue;
          const den = (tri[1][1] - tri[2][1]) * (tri[0][0] - tri[2][0]) + (tri[2][0] - tri[1][0]) * (tri[0][1] - tri[2][1]);
          if (Math.abs(den) < 1e-9) continue;
          const triMaterial = materialForTriangle(mesh, face, t);
          const gate = gateOf(mesh, t);
          const key = `${meshId(mesh)}|${gate ? gate.first : ''}|${triMaterial?.uuid || triMaterial?.id || 'm'}|${face.role}`;
          let grp = groups.get(key);
          if (!grp) groups.set(key, grp = { key, mesh, gate, material: triMaterial, role: face.role, layer: layerOf(face), pos: [], attrs: {} });
          for (const [name, , size] of attrs) if (!grp.attrs[name]) grp.attrs[name] = { data: [], itemSize: size };
          const bary = (uu, yy) => {
            let w0 = ((tri[1][1] - tri[2][1]) * (uu - tri[2][0]) + (tri[2][0] - tri[1][0]) * (yy - tri[2][1])) / den;
            let w1 = ((tri[2][1] - tri[0][1]) * (uu - tri[2][0]) + (tri[0][0] - tri[2][0]) * (yy - tri[2][1])) / den;
            let w2 = 1 - w0 - w1;
            if (w0 < 0 && w0 > -1e-5) w0 = 0; if (w1 < 0 && w1 > -1e-5) w1 = 0; if (w2 < 0 && w2 > -1e-5) w2 = 0;
            const s = w0 + w1 + w2 || 1; return [w0 / s, w1 / s, w2 / s];
          };
          const emit = (uu, yy) => {
            const [w0, w1, w2] = bary(uu, yy);
            grp.pos.push(lp[0][0] * w0 + lp[1][0] * w1 + lp[2][0] * w2, lp[0][1] * w0 + lp[1][1] * w1 + lp[2][1] * w2, lp[0][2] * w0 + lp[1][2] * w1 + lp[2][2] * w2);
            for (const [name, attr, size] of attrs) { const dst = grp.attrs[name].data; for (let k = 0; k < size; k++) dst.push(interpAttr(attr, ia, ib, ic, w0, w1, w2, k)); }
          };
          const srcSign = polygonArea(tri) < 0 ? -1 : 1;
          let emittedArea = 0, sloppy = false;
          for (const rawPiece of pieces) {
            const poly = sanitizeRing(rawPiece); if (poly.length < 3) continue;
            let tris;
            try { tris = triangulateWithHoles(poly, [], { strict: true }); }
            catch { sloppy = true; try { tris = triangulateWithHoles(poly, []); } catch { continue; } }      // a sliver: draw what can be drawn, never leave the wall whole in its hole
            for (const tr of tris) {
              let a = tr[0], b = tr[1], d = tr[2];
              let ar = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
              if (Math.abs(ar) < Math.max(1e-10, area0 * 1e-10)) continue;
              if ((ar < 0 ? -1 : 1) !== srcSign) { const tmp = b; b = d; d = tmp; ar = -ar; }
              emittedArea += Math.abs(ar) * .5;
              emit(a[0], a[1]); emit(b[0], b[1]); emit(d[0], d[1]);
            }
          }
          if (!sloppy && Math.abs(emittedArea - remain) > Math.max(.01, remain * 2e-4)) {
            throw new Error(`breach-geometry: triangulated area ${emittedArea.toFixed(6)} != surviving area ${remain.toFixed(6)}`);
          }
          if ((++clipYield & 7) === 0) { lap('clip'); pause(); yield; tk = prof ? performance.now() : 0; }
        }
      }
    }

    lap('clip');
    pause();
    yield; tk = prof ? performance.now() : 0;
    // staged derived meshes (all temporary geometry is released if this generator is aborted or throws)
    let stagedMeshes = [], stagedGeoms = [];
    let stagedCore = null, stagedCoreGeom = null, coreVolume = vol, handedOff = false;
    const cleanupStaged = () => {
      for (const g of stagedGeoms) { try { g.dispose(); } catch {} }
      if (stagedCoreGeom) { try { stagedCoreGeom.dispose(); } catch {} }
      for (const m of stagedMeshes) { try { m.parent?.remove(m); } catch {} }
      if (stagedCore) { try { stagedCore.parent?.remove(stagedCore); } catch {} }
      stagedMeshes = []; stagedGeoms = []; stagedCore = null; stagedCoreGeom = null;
    };
    let result = null, committed = false, discarded = false;
    try {
    for (const grp of groups.values()) {
      if (!grp.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(grp.pos, 3));
      for (const [name, a] of Object.entries(grp.attrs)) g.setAttribute(name, new THREE.Float32BufferAttribute(a.data, a.itemSize));
      if (!g.attributes.normal && g.attributes.aInfo) g.computeVertexNormals();
      g.computeBoundingBox(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, grp.material || grp.mesh.material);
      m.matrixAutoUpdate = false; m.matrix.copy(grp.mesh.matrix); m.matrixWorld.copy(grp.mesh.matrixWorld);
      m.castShadow = grp.mesh.castShadow; m.receiveShadow = grp.mesh.receiveShadow;
      if (grp.mesh.layers) m.layers.mask = grp.mesh.layers.mask;
      m.renderOrder = grp.mesh.renderOrder ?? 0;
      m.name = 'breach-derived'; m.userData.breachDerived = true; m.userData.surfaceId = surf.id;
      m.userData.gate = grp.gate; m.userData.srcMesh = grp.mesh; m.userData.role = grp.role; m.userData.breachLayer = grp.layer;
      m.userData._parent = grp.mesh.parent || null;
      stagedMeshes.push(m); stagedGeoms.push(g);
      lap('stage'); pause(); yield; tk = prof ? performance.now() : 0;
    }
    // staged exposed core: deterministic broken rim (lib/breach-rim.js) with layered masonry,
    // plaster/masonry lips, multiscale cracks, partial bricks and broken slabs.
    const hasThrough = openingTris.length && wallClipped > 0 && openings.some(o => o.through);
    const fieldDmg = damage && damage.grid ? damage : null;
    let rimGeom = null;
    const solid = hasThrough || fieldDmg ? materialOf(surf, slab) : null;
    const paint = slab || !(hasThrough || fieldDmg) ? null : wallColour(surf);
    if (hasThrough) rimGeom = yield* rimGeometrySteps(surf, openings, slab, vol, { solid, damage: fieldDmg, wall: paint, maxTriangles: RIM_TRIS[Math.max(0, Math.min(2, ctx?.quality ?? 2))] });
    else if (fieldDmg && surf.faces?.some(f => f.mesh)) rimGeom = yield* surfaceDamageGeometrySteps(surf, fieldDmg, slab, vol, { solid, wall: paint });
    // no rim means no material next to any outline: nothing is drawn in its place
    if (rimGeom) {
      // explicit core material is preserved (identity); default surfaces use the shared
      // vertex-coloured rim material, legacy fallback keeps the default core material.
      const coreMat = surf.coreMaterial || rimMaterial(ctx);
      geometry.coreMaterial ||= coreMat;
      stagedCoreGeom = rimGeom;
      stagedCore = new THREE.Mesh(stagedCoreGeom, coreMat);
      stagedCore.matrixAutoUpdate = false; stagedCore.name = 'breach-core'; stagedCore.userData.breachCore = true;
      stagedCore.userData.surfaceId = surf.id; stagedCore.userData.breachLayer = 'core'; stagedCore.receiveShadow = true;
      if (coreVolume) stagedCore.userData.volume = { lo: coreVolume.lo, hi: coreVolume.hi, front: coreVolume.front, back: coreVolume.back };
      stagedCore.userData.rim = rimGeom.userData.rim;
    }
    lap('stage'); pause(); yield; tk = prof ? performance.now() : 0;

    result = {
      id: surf.id, surfaceId: surf.id, openings, clipped, meshes: [], core: null, fragments: [], removed: 0,
      commit() {
        if (committed) return result; if (discarded) throw new Error('breach-geometry: commit after discard');
        const cprof = geometry.profile || null, ct0 = cprof ? performance.now() : 0;
        const triOps = [], vOps = [], added = [], touched = new Set(), oldDerived = [...(geometry.derived.get(surf.id) || [])], oldCore = geometry.core.get(surf.id) || null;
        let emitted = [];
        try {
          // 1. journal changes for the surface's actual owner triangles (per triangle, shared owners)
          const desired = new Set();
          for (const [mesh, set] of hiddenByMesh) for (const t of set) desired.add(`${meshId(mesh)}:${t}`);
          for (const [mesh, set] of hiddenByMesh) for (const t of set) {
            touched.add(mesh);
            const op = attachOwner(mesh, t, surf.id); if (!op.had) triOps.push(op);
          }
          // release only triangles actually owned by this surface (indexed by owner, no journal scan)
          const owned = geometry.ownerEntries.get(surf.id);
          if (owned) for (const e of [...owned]) {
            if (desired.has(`${meshId(e.mesh)}:${e.t}`)) continue;
            touched.add(e.mesh);
            const op = detachOwner(e.mesh, e.t, surf.id); if (op) triOps.push(op);
          }
          // 2. attachments
          for (const p of attPlan) {
            const { att } = p;
            if (p.remove && p.already) continue;
            if (p.remove) {
              if (att.vertexRange && att.mesh) { collapseVertexRange(att.mesh, att.id, att.vertexRange.from, att.vertexRange.to); vOps.push({ mesh: att.mesh, attId: att.id }); touched.add(att.mesh); }
              const faces = att.faces?.length ? att.faces : (att.face ? [att.face] : []);
              for (const f0 of faces) {
                const f = normalizeFace(f0, att.mesh), mesh = f.mesh, g = mesh.geometry, I = g.index?.array, end = Math.min(I ? I.length : g.attributes.position.count, f.first + f.count);
                touched.add(mesh);
                for (let t = f.first; t + 2 < end; t += 3) { const op = attachOwner(mesh, t, 'att:' + att.id); if (!op.had) triOps.push(op); }
              }
              geometry.removed.add(att.id);
              if (p.frag) { emitted.push(p.frag); result.fragments.push(p.frag); }
            } else if (geometry.removed.has(att.id)) {
              geometry.removed.delete(att.id);
            }
          }
          updateBoundsOf(touched);
          // 3. swap derived/core meshes without ever showing old and new together: detach the previous
          // replacement first, attach the staged one, dispose old only after success (rollback reattaches it).
          for (const m of oldDerived) m.parent?.remove(m);
          if (oldCore) oldCore.parent?.remove(oldCore);
          for (const m of stagedMeshes) {
            if (m.userData.gate) m.visible = m.userData.gate.on;      // the cell may have changed since staging
            if (m.userData.srcMesh?.userData.held) m.visible = false;      // its mesh is not shown yet (layers/buildings.js)
            const parent = m.userData._parent || ctx?.scene || null;
            if (parent) parent.add(m);
            geometry.derived.has(surf.id) || geometry.derived.set(surf.id, new Set());
            geometry.derived.get(surf.id).add(m); added.push(m);
          }
          if (stagedCore) { if (ctx?.scene) ctx.scene.add(stagedCore); geometry.core.set(surf.id, stagedCore); }
          else geometry.core.delete(surf.id);
          for (const m of oldDerived) { m.geometry?.dispose(); geometry.derived.get(surf.id)?.delete(m); }
          if (oldCore) oldCore.geometry?.dispose();
          // 4. publish openings/fragments
          geometry.published.set(surf.id, { openings });
          committed = true; result.meshes = stagedMeshes; result.core = stagedCore; result.removed = attPlan.filter(p => p.remove && !p.already).length;
          if (cprof) { const dt = performance.now() - ct0; cprof.commitMs = (cprof.commitMs || 0) + dt; if (dt > (cprof.maxCommitMs || 0)) cprof.maxCommitMs = dt; }
          if (emitted.length) emitFragments(emitted);
          return result;
        } catch (err) {
          // full rollback: remove newly attached, restore journal and vertex ranges, reattach old meshes
          for (const m of added) { m.parent?.remove(m); m.geometry?.dispose(); geometry.derived.get(surf.id)?.delete(m); }
          if (stagedCore) { stagedCore.parent?.remove(stagedCore); stagedCoreGeom?.dispose(); if (geometry.core.get(surf.id) === stagedCore) geometry.core.delete(surf.id); }
          for (const op of triOps.reverse()) {
            if (op.kind === 'add' && !op.had) detachOwner(op.mesh, op.t, op.owner);
            else if (op.kind === 'release') attachOwner(op.mesh, op.t, op.owner);
          }
          for (const op of vOps) restoreVertexRange(op.mesh, op.attId);
          updateBoundsOf(touched);
          for (const p of attPlan) if (p.remove && !p.already) geometry.removed.delete(p.att.id);
          for (const m of oldDerived) { const parent = m.userData._parent || ctx?.scene || null; if (parent) parent.add(m); geometry.derived.has(surf.id) || geometry.derived.set(surf.id, new Set()); geometry.derived.get(surf.id).add(m); }
          if (oldCore) { if (ctx?.scene) ctx.scene.add(oldCore); geometry.core.set(surf.id, oldCore); }
          throw err;
        }
      },
      apply() { return this.commit(); },
      discard() {
        if (committed || discarded) return result; discarded = true;
        for (const g of stagedGeoms) g.dispose();
        if (stagedCoreGeom) stagedCoreGeom.dispose();
        for (const m of stagedMeshes) m.parent?.remove(m);
        if (stagedCore) stagedCore.parent?.remove(stagedCore);
        return result;
      },
      dispose() { return this.discard(); },
    };
    handedOff = true;
    return result;
    } finally {
      if (!handedOff) cleanupStaged();
    }
  };
  geometry.rebuild = function rebuild(surfaceOrId, damage) {
    const it = geometry.rebuildSteps(surfaceOrId, damage);
    let step = it.next();
    while (!step.done) step = it.next();
    return step.value;
  };

  // Apply current published store damage immediately to a surface (registration/reload/restore helper).
  function applyNow(surf, damage) {
    const res = geometry.rebuild(surf, damage);
    if (!res) return null;
    res.commit();
    return res;
  }

  // while registering: at the end of the job, once, with the damage as it is then (lib/breach-store.js)
  function applyRegistered(surf, damage) {
    if (!store.later?.(surf.id, () => { const now = visibleDamage(surf.id); if (now) applyNow(surf, now); })) applyNow(surf, damage);
  }

  // ---- registration --------------------------------------------------------------------------
  geometry.registerSurface = function registerSurface(spec) {
    const local = normalizeSurface(spec, ctx);
    let rec = local;
    if (typeof store?.register === 'function') { const r = store.register(local); if (r) rec = r; }
    const surf = makeInternal(rec, geometry.surfaces.get(rec.id)?.local || local, ctx);
    geometry.surfaces.set(surf.id, surf);
    for (const f of surf.faces) indexFaceMesh(f.mesh, surf.id);
    for (const att of local.attachments || []) if (!geometry.attachments.has(att.id)) geometry.registerAttachment({ ...att, surfaceId: att.surfaceId || surf.id, owners: att.owners || surf.owners }, true);
    // a new cell/mesh registered on an already damaged record receives the published revision
    const shown = visibleDamage(surf.id);
    if (shown && surf.faces.some(f => f.mesh)) applyRegistered(surf, shown);
    return rec;
  };
  // Register a horizontal face (floor/ceiling mesh generated from a C space) on an existing slab record.
  // The record is shared by the store and by spaces; new faces receive the already published holes immediately.
  geometry.registerSlabFace = function registerSlabFace(slabOrId, face) {
    if (!face || !face.mesh) return null;
    const base = typeof slabOrId === 'string' ? (store.get?.(slabOrId) || geometry.surfaces.get(slabOrId)?.rec) : slabOrId;
    if (!base) return null;
    const faceNorm = normalizeFace(face, face.mesh);
    const existingFaces = (base.faces || []).filter(f => f && f.mesh !== faceNorm.mesh);
    const spec = { ...base, id: base.id, polygon: base.polygon, y0: base.y0, y1: base.y1, owners: base.owners, holes: base.holes, role: base.role, buildingRef: base.buildingRef,
      faces: [...existingFaces, { mesh: faceNorm.mesh, first: faceNorm.first, count: faceNorm.count, offset: faceNorm.offset ?? 0, material: faceNorm.material, role: faceNorm.role || 'slab' }] };
    let rec = base;
    if (typeof store?.register === 'function') { const r = store.register(spec); if (r) rec = r; }
    const surf = wrap(rec);
    if (!surf) return null;
    indexFaceMesh(faceNorm.mesh, surf.id);
    const shown = visibleDamage(surf.id);
    if (shown) applyRegistered(surf, shown);
    return rec;
  };
  geometry.registerAttachment = function registerAttachment(spec, after) {
    if (!spec) return null;
    const supports = (Array.isArray(spec.supports) ? spec.supports : spec.support ? [spec.support] : []).map(s => normalizeSupport(s, spec.surfaceId)).filter(Boolean);
    const surfaceId = spec.surfaceId || supports[0]?.surfaceId || null;
    const kind = spec.kind || 'attachment';
    let id = spec.id;
    if (!id) {
      const b = supports[0] || {};
      const f = spec.faces?.[0] || spec.face || null;
      const key = spec.vertexRange ? `vr${spec.vertexRange.from}-${spec.vertexRange.to}` : f ? `f${f.first}-${f.count}-${f.mesh?.uuid || ''}` : '';
      id = `${surfaceId || 's'}:${kind}:${qcm(b.u0 ?? 0)},${qcm(b.y0 ?? 0)}-${qcm(b.u1 ?? 0)},${qcm(b.y1 ?? 0)}:${key || (++geometry._key)}`;
    }
    const rec = surfaceId ? (store.get?.(surfaceId) || geometry.surfaces.get(surfaceId)?.rec) : null;
    const att = {
      ...spec, id, kind, surfaceId, supports, owners: spec.owners || rec?.owners || [],
      faces: spec.faces ? spec.faces.map(f => ({ ...f })) : undefined,
      support: undefined,
    };
    // refresh indices if replacing an existing attachment id
    const old = geometry.attachments.get(att.id);
    if (old) unindexAttachment(old);
    geometry.attachments.set(att.id, att); indexAttachment(att);
    if (geometry.removed.has(att.id)) {
      // destroyed in the published revision: the reloaded cell must not bring it back
      const faces = att.faces?.length ? att.faces : [];
      if (att.vertexRange && att.mesh) collapseVertexRange(att.mesh, att.id, att.vertexRange.from, att.vertexRange.to);
      for (const f0 of faces) {
        const f = normalizeFace(f0, att.mesh), mesh = f.mesh, g = mesh.geometry, I = g.index?.array, end = Math.min(I ? I.length : g.attributes.position.count, f.first + (f.count || g.attributes.position.count - f.first));
        for (let t = f.first; t + 2 < end; t += 3) attachOwner(mesh, t, 'att:' + att.id);
      }
      const surf = geometry.surfaces.get(att.surfaceId), meshes = att._meshes;
      if (surf && [...geometry.derived.get(att.surfaceId) || []].some(m => meshes.has(m.userData.srcMesh))) { const shown = visibleDamage(att.surfaceId); if (shown) applyRegistered(surf, shown); }
    } else if (!after) {
      const surf = geometry.surfaces.get(att.surfaceId);
      const shown = surf && visibleDamage(att.surfaceId);
      if (shown) applyRegistered(surf, shown);
    }
    return att;
  };
  geometry.registerAttachments = specs => (specs || []).map(s => geometry.registerAttachment(s));

  // ---- restore (mend / rollback) -------------------------------------------------------------
  function releaseSurfaceOwners(surf) {
    const id = surf.id, touched = new Set();
    releaseOwnerEntries(id);
    for (const f of surf.faces || []) if (f.mesh) touched.add(f.mesh);
    for (const e of geometry.ownerEntries.get(id) || []) touched.add(e.mesh);
    // attachments supported by this surface: restore only those whose supports really hold again
    // (a still-damaged neighbouring support keeps them removed until its own restore)
    const lookup = sid => sid === id ? [] : publishedOpenings(sid);
    const attIds = geometry.attBySurface.get(id);
    if (attIds) for (const attId of attIds) {
      const att = geometry.attachments.get(attId); if (!att) continue;
      if (att.mesh) touched.add(att.mesh);
      for (const f of att.faces || []) if (f.mesh) touched.add(f.mesh);
      if (geometry.removed.has(att.id)) {
        let holds = false;
        for (const sup of att.supports || []) if (supportHolds(sup, lookup)) { holds = true; break; }
        if (!holds) continue;
        if (att.vertexRange && att.mesh) restoreVertexRange(att.mesh, att.id);
        releaseOwnerEntries('att:' + att.id);
        geometry.removed.delete(att.id);
      }
    }
    updateBoundsOf(touched);
  }
  geometry.restore = function restore(surfaceOrId) {
    const rec = typeof surfaceOrId === 'string' ? store.get?.(surfaceOrId) : surfaceOrId;
    const surf = getSurf(rec || geometry.surfaces.get(typeof surfaceOrId === 'string' ? surfaceOrId : surfaceOrId?.id));
    if (!surf) return;
    releaseSurfaceOwners(surf);
    geometry.published.set(surf.id, { openings: [] });
    for (const m of geometry.derived.get(surf.id) || []) { m.parent?.remove(m); m.geometry?.dispose(); }
    geometry.derived.delete(surf.id);
    const core = geometry.core.get(surf.id); if (core) { core.parent?.remove(core); core.geometry?.dispose(); geometry.core.delete(surf.id); }
    // rollback/restore target: current published A damage (empty after store.restore, previous revision on rollback)
    const shown = visibleDamage(surf.id);
    if (shown) applyNow(surf, shown);
  };

  // A store split (overlapping shared/offset walls) replaces logical records: release the old cuts and
  // attachments, remap supports onto the new segments and rebuild each segment from the damage it received.
  geometry.migrateSurfaces = function migrateSurfaces(oldRecords, newRecords) {
    if (!oldRecords?.length || !newRecords?.length) return 0;
    const made = new Map();
    for (const rec of newRecords) {
      const surf = makeInternal(rec, null, ctx);
      geometry.surfaces.set(surf.id, surf);
      for (const f of surf.faces) indexFaceMesh(f.mesh, surf.id);
      made.set(surf.id, surf);
    }
    let moved = 0;
    for (const old of oldRecords) {
      const oldSurf = geometry.surfaces.get(old.id);
      const touched = new Set();
      const restored = releaseOwnerEntries(old.id);
      for (const m of geometry.derived.get(old.id) || []) { m.parent?.remove(m); m.geometry?.dispose(); }
      geometry.derived.delete(old.id);
      const core = geometry.core.get(old.id); if (core) { core.parent?.remove(core); core.geometry?.dispose(); geometry.core.delete(old.id); }
      geometry.published.delete(old.id);
      if (oldSurf) {
        for (const f of oldSurf.faces || []) if (f.mesh) { touched.add(f.mesh); geometry.meshSurfaces.get(f.mesh)?.delete(old.id); }
      }
      // move each supported element to the segment that now contains its support interval
      const attIds = new Set(geometry.attBySurface.get(old.id) || []);
      geometry.attBySurface.delete(old.id);
      for (const attId of attIds) {
        const att = geometry.attachments.get(attId); if (!att) continue;
        unindexAttachment(att);
        if (oldSurf) {
          const ox = oldSurf.ox ?? 0, oz = oldSurf.oz ?? 0, tx = oldSurf.tx ?? 1, tz = oldSurf.tz ?? 0;
          let primary = null, bestLen = -1, bestU0 = 0, bestU1 = 0, bestNew = null;
          for (const sup of att.supports || []) {
            let u0 = sup.u0, u1 = sup.u1;
            // support coordinates are local to the old surface; project its world ends onto each new segment
            const w0 = [ox + tx * u0, oz + tz * u0], w1 = [ox + tx * u1, oz + tz * u1];
            let chosen = null, chosenLen = -1, cu0 = 0, cu1 = 0;
            for (const rec of newRecords) {
              const p0 = (w0[0] - rec._ox) * rec._tx + (w0[1] - rec._oz) * rec._tz;
              const p1 = (w1[0] - rec._ox) * rec._tx + (w1[1] - rec._oz) * rec._tz;
              const lo = Math.min(p0, p1), hi = Math.max(p0, p1);
              const ov = Math.min(hi, rec._len) - Math.max(lo, 0);
              if (ov > chosenLen) { chosenLen = ov; chosen = rec; cu0 = lo; cu1 = hi; }
            }
            if (!chosen) continue;
            const maxU = chosen._len;
            sup.surfaceId = chosen.id; sup.u0 = Math.max(0, Math.min(maxU, cu0)); sup.u1 = Math.max(0, Math.min(maxU, cu1));
            if (sup.u0 > sup.u1) [sup.u0, sup.u1] = [sup.u1, sup.u0];
            if (chosenLen > bestLen) { bestLen = chosenLen; primary = chosen; bestNew = chosen; bestU0 = sup.u0; bestU1 = sup.u1; }
          }
          if (primary) {
            att.surfaceId = primary.id; att.owners = [...(primary.owners || att.owners || [])];
            const targetRec = newRecords.find(r => r.id === primary.id);
            if (targetRec && !(targetRec.attachments || []).includes(att)) (targetRec.attachments ||= []).push(att);
            moved++;
          }
        }
        indexAttachment(att);
      }
      // bounds change only if triangles came back: recomputing them walks the whole merged mesh, once for every wall of a street
      if (restored) updateBoundsOf(touched);
      geometry.surfaces.delete(old.id);
    }
    for (const [id, surf] of made) {
      const rec = newRecords.find(r => r.id === id);
      const shown = rec ? visibleDamage(id) : null;
      if (shown) applyNow(surf, shown);
    }
    // faces on old attachments may have been indexed with the removed surfaces: refresh publication once
    return moved || made.size;
  };

  geometry.applyRevision = function applyRevision(target) {
    if (target?.isObject3D) {
      const ids = new Set();
      target.traverse(o => { if (!o.isMesh) return; const set = geometry.meshSurfaces.get(o); if (set) for (const id of set) ids.add(id); });
      for (const id of ids) {
        const surf = geometry.surfaces.get(id) || wrap(id);
        if (!surf) continue;
        const shown = visibleDamage(id);
        if (shown) applyNow(surf, shown);
      }
      return ids.size;
    }
    const surf = getSurf(typeof target === 'string' ? target : target);
    if (!surf) return null;
    const shown = visibleDamage(surf.id);
    return shown ? applyNow(surf, shown) : null;
  };
  geometry.applyForGroup = geometry.applyRevision;

  geometry.unregisterMesh = function unregisterMesh(mesh, noStore) {
    if (!mesh) return;
    if (!noStore) hook('unregister', mesh);
    const ids = geometry.meshSurfaces.get(mesh);
    if (ids) {
      for (const id of ids) {
        const surf = geometry.surfaces.get(id);
        if (surf) {
          surf.faces = (surf.faces || []).filter(f => f.mesh && f.mesh !== mesh);
          if (surf.local?.faces) surf.local.faces = surf.local.faces.filter(f => f.mesh !== mesh);      // the registration's own list too: it outlives the mesh
          if (!surf.faces.length) geometry.surfaces.delete(id);
          // remove derived/core belonging to this mesh / empty surface
          const set = geometry.derived.get(id);
          if (set) for (const m of [...set]) { if (m.userData.srcMesh === mesh || !geometry.surfaces.has(id)) { m.parent?.remove(m); m.geometry?.dispose(); set.delete(m); } }
          if (set && !set.size) geometry.derived.delete(id);
          if (!geometry.surfaces.has(id)) { const c = geometry.core.get(id); if (c) { c.parent?.remove(c); c.geometry?.dispose(); geometry.core.delete(id); } }
        }
      }
      geometry.meshSurfaces.delete(mesh);
    }
    const atts = geometry.attByMesh.get(mesh);
    if (atts) {
      for (const attId of [...atts]) {
        const att = geometry.attachments.get(attId); if (!att) continue;
        // preserve destroyed state in geometry.removed; drop live attachment referencing a disposed mesh
        unindexAttachment(att);
        geometry.attachments.delete(attId);
        // the wall record keeps the attachment (what was lost stays lost), not the drawing it hung from
        if (att.mesh === mesh) att.mesh = null;
        if (att.faces) att.faces = att.faces.filter(f => f.mesh !== mesh);
        att._meshes = null;
      }
      geometry.attByMesh.delete(mesh);
    }
    const jm = geometry.journal.get(mesh);
    if (jm) { for (const e of jm.values()) for (const owner of e.owners) { const set = geometry.ownerEntries.get(owner); if (set) { set.delete(e); if (!set.size) geometry.ownerEntries.delete(owner); } } geometry.journal.delete(mesh); }
    const vm = geometry.vjournal.get(mesh);
    if (vm) for (const attId of vm.keys()) geometry.removed.delete(attId);
    geometry.vjournal.delete(mesh);
    geometry.gates.delete(mesh);
    geometry.faceOwnerCache = new WeakMap();
  };

  geometry.dispose = function dispose(mesh) {
    if (!mesh) return;
    if (mesh.userData?.breachDerived || mesh.userData?.breachCore) {
      mesh.parent?.remove(mesh); mesh.geometry?.dispose();
      for (const [id, set] of geometry.derived) { if (set.delete(mesh)) { if (!set.size) geometry.derived.delete(id); } }
      for (const [id, m] of geometry.core) if (m === mesh) geometry.core.delete(id);
      return;
    }
    geometry.unregisterMesh(mesh, true);
  };

  geometry.openingAt = function openingAt(mesh, x, y, z) {
    const ids = mesh ? geometry.meshSurfaces.get(mesh) : null;
    const list = ids || [];
    for (const id of list) {
      const surf = geometry.surfaces.get(id) || wrap(id); if (!surf) continue;
      const ops = publishedOpenings(id); if (!ops.length) continue;
      const u = (x - surf.ox) * surf.tx + (z - surf.oz) * surf.tz;
      const off = (x - surf.ox) * surf.nx + (z - surf.oz) * surf.nz;
      const band = Math.max(surf.thickness, .6) + .5;
      if (off < -band || off > band) continue;
      for (const o of ops) if (pointInPoly([u, y], normPolygon(o.polygon || o))) return o;
    }
    return null;
  };
  geometry.openings = function openings(surfaceId) {
    if (surfaceId) return publishedOpenings(surfaceId).map(o => ({ ...o, polygon: normPolygon(o.polygon || o) }));
    const out = []; for (const S of (store.all?.() || store.surfaces?.values() || [])) { const id = typeof S === 'string' ? S : S.id; for (const o of publishedOpenings(id)) out.push(o); }
    return out;
  };
  geometry.takeFragments = () => { const f = geometry.fragments; geometry.fragments = []; return f; };

  if (ctx) {
    ctx.breachGeometry = geometry;
    if (!ctx.breach || !ctx.breach.store) { ctx.breach ||= {}; ctx.breach.store ||= store; }
    ctx.breachGeometry = geometry;
  }
  setActiveGeometry(geometry);
  return geometry;
}

// ---- active geometry discovery (panes/openings) ---------------------------------------------
let activeGeometry = null;
export function setActiveGeometry(g) { activeGeometry = g; return g; }
export function getActiveGeometry(ctx) {
  const s = ctx?.breach?.store;
  return ctx?.breachGeometry || (s && s.geometry) || ctx?.damageStore?.geometry || activeGeometry || null;
}

// ---- helpers for layers registering their meshes --------------------------------------------
export function buildingOwner(rec) {
  if (rec && Array.isArray(rec.p)) return buildingId(rec);
  const ring = rec?.p?.[0] || [];
  let x = 0, z = 0, area = 0;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; x += a[0]; z += a[1]; area += a[0] * b[1] - b[0] * a[1]; }
  const n = ring.length || 1;
  return `b:${qcm(x / n)},${qcm(z / n)},${qcm(Math.abs(area) / 2)}`;
}
// Footprint edge descriptor (ring direction kept; measurement in surfacesFromRecords uses A's
// canonical sorted line orientation to match store offsets).
export function edgeSpec(rec, ri, i, opts = {}) {
  const ring = rec?.p?.[ri]; if (!ring?.length) return null;
  const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  if (L < .05) return null;
  let area = 0; for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; }
  const ccw = area > 0;
  const nx = (ccw ? 1 : -1) * dz / L, nz = (ccw ? -1 : 1) * dx / L;
  return {
    a, b, nx, nz, owners: [opts.ownerOf ? opts.ownerOf(rec) : buildingOwner(rec)], kind: opts.kind || rec.k || 'wall',
    floor: rec.floor ?? opts.floor ?? 0, role: opts.role || 'wall', y0: rec.y0 ?? opts.y0 ?? -1.6, y1: rec.y1 ?? rec.h ?? opts.y1 ?? 12, L,
  };
}
// A's canonical line orientation (sorted endpoints, normal = (tz, -tx)).
function canonicalFrame(a, b) {
  let A = [a[0], a[1]], B = [b[0], b[1]];
  if (A[0] > B[0] || (A[0] === B[0] && A[1] > B[1])) [A, B] = [B, A];
  const dx = B[0] - A[0], dz = B[1] - A[1], len = Math.hypot(dx, dz) || 1;
  const tx = dx / len, tz = dz / len;
  return { a: A, b: B, tx, tz, nx: tz, nz: -tx, len };
}
// Local vertical-triangle index for one mesh/range: built once per registration call and queried by
// wall edge in world space, so every segment no longer rescans whole street meshes.
const FACE_CELL = 8;
function buildLocalFaceIndex(mesh, opts = {}) {
  const g = mesh?.geometry, P = g?.attributes?.position; if (!P) return null;
  mesh.updateWorldMatrix?.(true, false);
  const mw = mesh.matrixWorld?.elements || IDENT_M;
  const I = g.index?.array, total = I ? I.length : P.count;
  const first = Math.max(0, opts.first ?? 0);
  const end = Math.min(total, opts.first != null ? first + (opts.count ?? total - first) : total);
  const tris = [], cells = new Map();
  const wp = i => {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    return [mw[0] * x + mw[4] * y + mw[8] * z + mw[12], mw[1] * x + mw[5] * y + mw[9] * z + mw[13], mw[2] * x + mw[6] * y + mw[10] * z + mw[14]];
  };
  for (let t = first; t + 2 < end; t += 3) {
    const ia = I ? I[t] : t, ib = I ? I[t + 1] : t + 1, ic = I ? I[t + 2] : t + 2;
    const wa = wp(ia), wb = wp(ib), wc = wp(ic);
    if (!Number.isFinite(wa[0]) || !Number.isFinite(wb[0]) || !Number.isFinite(wc[0])) continue;
    const e1x = wb[0] - wa[0], e1y = wb[1] - wa[1], e1z = wb[2] - wa[2], e2x = wc[0] - wa[0], e2y = wc[1] - wa[1], e2z = wc[2] - wa[2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) continue;
    if (Math.abs(ny) > len * .5) continue;             // not a vertical wall face
    const rec = { t, wa, wb, wc, area: len * .5, nx, ny, nz };
    const idx = tris.push(rec) - 1;
    const x0 = Math.min(wa[0], wb[0], wc[0]), x1 = Math.max(wa[0], wb[0], wc[0]);
    const z0 = Math.min(wa[2], wb[2], wc[2]), z1 = Math.max(wa[2], wb[2], wc[2]);
    rec.x0 = x0; rec.x1 = x1; rec.z0 = z0; rec.z1 = z1;
    for (let i = Math.floor(x0 / FACE_CELL); i <= Math.floor(x1 / FACE_CELL); i++)
      for (let j = Math.floor(z0 / FACE_CELL); j <= Math.floor(z1 / FACE_CELL); j++) {
        const key = i * 4096 + j; let set = cells.get(key); if (!set) cells.set(key, set = new Set()); set.add(idx);
      }
  }
  return { mesh, tris, cells };
}
function queryLocalFaceIndex(index, ax, az, bx, bz, margin) {
  if (!index?.tris.length) return [];
  const x0 = Math.min(ax, bx) - margin, x1 = Math.max(ax, bx) + margin;
  const z0 = Math.min(az, bz) - margin, z1 = Math.max(az, bz) + margin;
  const found = new Set();
  for (let i = Math.floor(x0 / FACE_CELL); i <= Math.floor(x1 / FACE_CELL); i++)
    for (let j = Math.floor(z0 / FACE_CELL); j <= Math.floor(z1 / FACE_CELL); j++) {
      const set = index.cells.get(i * 4096 + j); if (set) for (const k of set) {
        const r = index.tris[k];
        if (r.x1 < x0 || r.x0 > x1 || r.z1 < z0 || r.z0 > z1) continue;
        found.add(k);
      }
    }
  return [...found].sort((a, b) => index.tris[a].t - index.tris[b].t).map(k => index.tris[k]);
}
// Measure the real plane offset groups of a mesh for one wall edge, in A's canonical frame.
// Returns [{ mesh, first, count, offset, material, role, tris }].
function measureFaceGroups(mesh, frame, opts, y0, y1, localIndex = null) {
  const g = mesh?.geometry; if (!g?.attributes?.position) return [];
  mesh.updateWorldMatrix?.(true, false);
  const mw = mesh.matrixWorld?.elements || IDENT_M;
  const P = g.attributes.position, I = g.index?.array;
  const total = I ? I.length : P.count;
  const first = Math.max(0, opts.first ?? 0), end = Math.min(total, opts.first != null ? first + (opts.count ?? total - first) : total);
  const groups = new Map();
  const planeTol = .025, lim = Math.max(1.1, opts.maxOffset ?? 1.25);
  const mats = Array.isArray(mesh.material) ? mesh.material : null;
  const v = i => [mw[0] * P.getX(i) + mw[4] * P.getY(i) + mw[8] * P.getZ(i) + mw[12], mw[1] * P.getX(i) + mw[5] * P.getY(i) + mw[9] * P.getZ(i) + mw[13], mw[2] * P.getX(i) + mw[6] * P.getY(i) + mw[10] * P.getZ(i) + mw[14]];
  const taken = opts.claimed?.get(mesh);
  const consider = (t, wa, wb, wc, pre = null) => {
    if (taken?.has(t)) return;
    const oa = (wa[0] - frame.a[0]) * frame.nx + (wa[2] - frame.a[1]) * frame.nz;
    const ob = (wb[0] - frame.a[0]) * frame.nx + (wb[2] - frame.a[1]) * frame.nz;
    const oc = (wc[0] - frame.a[0]) * frame.nx + (wc[2] - frame.a[1]) * frame.nz;
    // vertical planes parallel to the wall
    if (Math.abs(oa - ob) > planeTol || Math.abs(oa - oc) > planeTol) return;
    const off = (oa + ob + oc) / 3; if (Math.abs(off) > lim) return;
    const ua = (wa[0] - frame.a[0]) * frame.tx + (wa[2] - frame.a[1]) * frame.tz;
    const ub = (wb[0] - frame.a[0]) * frame.tx + (wb[2] - frame.a[1]) * frame.tz;
    const uc = (wc[0] - frame.a[0]) * frame.tx + (wc[2] - frame.a[1]) * frame.tz;
    const ya = wa[1], yb = wb[1], yc = wc[1];
    const minU = Math.min(ua, ub, uc), maxU = Math.max(ua, ub, uc), minY = Math.min(ya, yb, yc), maxY = Math.max(ya, yb, yc);
    if (maxU < -planeTol - .05 || minU > frame.len + planeTol + .05) return;
    if (maxY < y0 - .05 || minY > y1 + .05) return;
    let nx, ny, nz, len;
    if (pre) { nx = pre.nx; ny = pre.ny; nz = pre.nz; len = pre.area * 2; }
    else {
      const e1x = wb[0] - wa[0], e1y = wb[1] - wa[1], e1z = wb[2] - wa[2], e2x = wc[0] - wa[0], e2y = wc[1] - wa[1], e2z = wc[2] - wa[2];
      nx = e1y * e2z - e1z * e2y; ny = e1z * e2x - e1x * e2z; nz = e1x * e2y - e1y * e2x; len = Math.hypot(nx, ny, nz);
    }
    if (len < 1e-9) return;
    const area = len * .5, dot = nx * frame.nx + nz * frame.nz;
    const mi = mats ? triangleMaterialIndex(mesh, t, 0) : 0;
    const key = Math.round(off * 100) + (mats ? '|' + mi : '');
    let grp = groups.get(key);
    if (!grp) groups.set(key, grp = { items: [], area: 0, wOff: 0, signSum: 0, mi });
    grp.items.push({ t, area, off, sign: dot >= 0 ? 1 : -1 });
    grp.area += area; grp.wOff += off * area; grp.signSum += (dot >= 0 ? 1 : -1) * area;
  };
  if (localIndex?.tris?.length) {
    for (const tr of queryLocalFaceIndex(localIndex, frame.a[0], frame.a[1], frame.b[0], frame.b[1], lim + planeTol + .2)) consider(tr.t, tr.wa, tr.wb, tr.wc, tr);
  } else {
    for (let t = first; t + 2 < end; t += 3) {
      const ia = I ? I[t] : t, ib = I ? I[t + 1] : t + 1, ic = I ? I[t + 2] : t + 2;
      consider(t, v(ia), v(ib), v(ic));
    }
  }
  const role = opts.faceRole || opts.role || 'wall';
  const out = [];
  for (const g of groups.values()) {
    // Emit only the real contiguous triangle runs of this plane: a min..max range would swallow
    // intervening triangles of other planes (window cards, frames) and let faces overlap each other.
    let run = null;
    const flush = () => {
      if (!run) return;
      const material = mats ? (mats[g.mi] || mats[0]) : mesh.material;
      out.push({
        mesh, first: run.first, count: run.last - run.first, offset: Math.round((run.wOff / (run.area || 1)) * 100) / 100,
        material, materialIndex: g.mi, role, tris: run.tris, area: run.area, normalSign: run.area > 1e-9 ? Math.sign(run.signSum) : 0,
      });
      run = null;
    };
    for (const it of g.items.sort((a, b) => a.t - b.t)) {
      if (run && it.t === run.last) {
        run.last = it.t + 3; run.tris++; run.area += it.area; run.wOff += it.off * it.area; run.signSum += it.sign * it.area;
      } else {
        flush();
        run = { first: it.t, last: it.t + 3, tris: 1, area: it.area, wOff: it.off * it.area, signSum: it.sign * it.area };
      }
    }
    flush();
  }
  return out;
}
// Registers the wall faces of custom meshes/models from their footprint records. Measures the real
// plane offsets in A's canonical frame before store.register, preserves them on the faces and skips
// meshes/edges with no matching wall triangles (per record, never all street meshes blindly).
export function surfacesFromRecords(geometry, records, meshes, opts = {}) {
  const it = surfaceSteps(geometry, records, meshes, opts); let r;
  while (!(r = it.next()).done);
  return r.value;
}
// The same, one wall edge a step (layers/buildings.js): a large house takes several milliseconds.
export function* surfaceSteps(geometry, records, meshes, opts = {}) {
  if (!geometry || !records || !meshes?.length) return [];
  const out = [];
  // Index each mesh/range once for every edge of every record in this call.
  const indexCache = opts.indexCache || new WeakMap();
  const localIndex = m => {
    let idx = indexCache.get(m);
    if (idx === undefined) { idx = m?.geometry?.attributes?.position ? buildLocalFaceIndex(m, opts) : null; indexCache.set(m, idx); }
    return idx;
  };
  // opts.claimed: WeakMap the caller keeps across calls; a triangle owned by a wall (its centre along it) is not offered again
  const claim = (faces, frame) => {
    for (const f of faces) {
      let set = opts.claimed.get(f.mesh); if (!set) opts.claimed.set(f.mesh, set = new Set());
      const P = f.mesh.geometry.attributes.position, I = f.mesh.geometry.index?.array, mw = f.mesh.matrixWorld?.elements || IDENT_M;
      for (let t = f.first; t + 2 < f.first + f.count; t += 3) {
        let u = 0;
        for (let k = 0; k < 3; k++) { const i = I ? I[t + k] : t + k, x = P.getX(i), y = P.getY(i), z = P.getZ(i); u += (mw[0] * x + mw[4] * y + mw[8] * z + mw[12] - frame.a[0]) * frame.tx + (mw[2] * x + mw[6] * y + mw[10] * z + mw[14] - frame.a[1]) * frame.tz; }
        u /= 3; if (u >= -1e-4 && u <= frame.len + 1e-4) set.add(t);
      }
    }
  };
  // Some hand-made fronts have no record height: measure the real top floor from the meshes instead of
  // clipping every face above 12 m (upper-storey windows and frames must be cut too).
  let meshY0 = Infinity, meshY1 = -Infinity;
  const realY = () => {
    if (Number.isFinite(meshY0)) return [meshY0, meshY1];
    meshY0 = Infinity; meshY1 = -Infinity;
    for (const m of meshes) {
      const g = m?.geometry?.attributes?.position; if (!g) continue;
      m.updateWorldMatrix?.(true, false);
      const mw = m.matrixWorld?.elements || IDENT_M;
      const step = Math.max(1, Math.floor(g.count / 4000));
      for (let i = 0; i < g.count; i += step) {
        const wy = mw[1] * g.getX(i) + mw[5] * g.getY(i) + mw[9] * g.getZ(i) + mw[13];
        if (!Number.isFinite(wy)) continue;
        if (wy < meshY0) meshY0 = wy; if (wy > meshY1) meshY1 = wy;
      }
    }
    if (!Number.isFinite(meshY0)) { meshY0 = -1.6; meshY1 = 24; }
    return [meshY0, meshY1];
  };
  const edgeRecords = (rec, bi) => {
    // A record may be a single facade edge { a, b, nx, nz, ... } (hand-made street fronts), not only a closed footprint.
    if (!rec?.p && Array.isArray(rec?.a) && Array.isArray(rec?.b)) {
      const a = [rec.a[0], rec.a[1]], b = [rec.b[0], rec.b[1]], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      if (L < .05) return [];
      let nx = rec.nx, nz = rec.nz;
      if (!Number.isFinite(nx) || !Number.isFinite(nz)) { nx = dz / L; nz = -dx / L; }
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      return [{ ri: 0, i: 0, ed: {
        a, b, nx, nz, owners: [opts.ownerOf ? opts.ownerOf(rec, bi) : buildingOwner(rec)], kind: rec.kind ?? opts.kind ?? 'wall',
        floor: rec.floor ?? opts.floor ?? 0, role: opts.role || rec.role || 'facade',
        y0: rec.y0 ?? opts.y0 ?? -1.6, y1: rec.y1 ?? rec.h ?? opts.y1 ?? null, L,
      } }];
    }
    if (!rec?.p) return [];
    const list = [], rings = rec.p || [];
    for (let ri = 0; ri < rings.length; ri++) {
      const ring = rings[ri]; if (!ring?.length) continue;
      for (let i = 0; i < ring.length; i++) {
        const ed = edgeSpec(rec, ri, i, { ...opts, ownerOf: opts.ownerOf ? (r => opts.ownerOf(r, bi)) : null });
        if (ed && ed.L >= .4) list.push({ ri, i, ed });
      }
    }
    return list;
  };
  for (let bi = 0; bi < records.length; bi++) {
    const rec = records[bi];
    for (const { ri, i, ed } of edgeRecords(rec, bi)) {
        yield;
        const frame = canonicalFrame(ed.a, ed.b);
        const y0 = rec.y0 ?? opts.y0 ?? ed.y0 ?? -1.6, y1 = rec.y1 ?? rec.h ?? opts.y1 ?? ed.y1 ?? Math.max(realY()[1], y0 + 4);      // measured only when no record says it: it walks thousands of vertices
        const all = [];
        for (const m of meshes) {
          if (!m?.geometry?.attributes?.position) continue;
          if (opts.skipMesh?.(m, rec, bi)) continue;
          const groups = measureFaceGroups(m, frame, opts, y0, y1, localIndex(m));
          for (const g of groups) all.push(g);
        }
        if (!all.length) continue;
        // Separate facade, inner wall and near decorations from far protruding pieces (balconies, rails):
        // only the real wall faces and layers within the wall volume (plus a slim plaster/detail skin)
        // belong to the cuttable surface. Supported elements keep their own meshes/attachments.
        // opts.byPlane (dense hand-made stone): weigh a whole plane, not its largest run of triangles, which may be a sliver
        if (opts.byPlane) { const sum = new Map(); for (const g of all) sum.set(g.offset, (sum.get(g.offset) || 0) + g.area); for (const g of all) g.weight = sum.get(g.offset); }
        const weight = g => g.weight ?? g.area;
        all.sort((a, b) => weight(b) - weight(a) || b.area - a.area);
        const primary = all[0], fallbackT = Math.max(.05, opts.thickness ?? THICK);
        let secondary = null;
        for (const g of all.slice(1)) {
          const d = Math.abs(g.offset - primary.offset);
          if (d < .08 || d > Math.max(1.2, fallbackT + .6)) continue;
          if (weight(g) < Math.max(weight(primary) * .2, .05)) continue;
          if (primary.normalSign && g.normalSign && g.normalSign === primary.normalSign) continue;
          secondary = g; break;
        }
        let lo, hi;
        if (secondary && Math.abs(secondary.offset - primary.offset) >= .04) { lo = Math.min(primary.offset, secondary.offset); hi = Math.max(primary.offset, secondary.offset); }
        else if ((primary.normalSign || 1) > 0) { lo = primary.offset - fallbackT; hi = primary.offset; }
        else { lo = primary.offset; hi = primary.offset + fallbackT; }
        // wall faces + thin coplanar skins (paint/window cards) + the slim layer of real storefronts,
        // shutters, signs and glass cards standing just in front of the wall (cuts must not leave
        // a residual shop window floating in the hole); deeper protrusions stay supported elements
        const minArea = Math.max(weight(primary) * .01, .01);
        const skin = opts.overlayOffset ?? .28;
        const sgnOut = (primary.normalSign || 1) > 0 ? 1 : -1;
        const inWall = g => g.offset >= lo - .018 && g.offset <= hi + .018;
        // opts.band: every parallel plane this near the wall's line, whichever way it faces (a hall's own wall behind a front)
        const faces = all.filter(g => g.parallel !== false && weight(g) >= minArea && (opts.band ? Math.abs(g.offset) <= opts.band
          : inWall(g) || (sgnOut * (g.offset - primary.offset) > 0 && Math.abs(g.offset - primary.offset) <= skin)));
        if (!faces.length) continue;
        const surf = geometry.registerSurface({
          a: frame.a, b: frame.b, owners: ed.owners, building: ed.owners?.[0] ?? null, buildingRef: opts.buildingRef || (Array.isArray(rec?.p) ? rec : null),
          kind: ed.kind, floor: ed.floor, role: opts.role || ed.role || 'wall',
          y0, y1, faces: faces.map(f => ({ mesh: f.mesh, first: f.first, count: f.count, offset: f.offset, material: f.material, role: inWall(f) ? f.role : 'overlay' })),
          coreMaterial: opts.coreMaterial,
        });
        if (opts.claimed) claim(faces, frame);
        out.push(surf);
        opts.onSurface?.(rec, ri, i, surf, ed);
    }
  }
  return out;
}
export function surfaceFromFace(spec) { return normalizeSurface(spec); }

// Attach real overlay faces (shop fronts, shutters, signs, glass cards, window frames) of a hand-made
// facade to the already registered host wall surface(s), measured in each host's canonical frame.
// Every overlapping host candidate receives the faces (split segments and offset/shared fronts alike);
// meshes are indexed once per call so a street of many edges never rescans whole meshes per edge.
export function attachFacadeFaces(geometry, edges, meshes, opts = {}) {
  const store = geometry?.store || geometry?.ctx?.breach?.store;
  if (!store?.near || !edges?.length || !meshes?.length) return [];
  const out = [];
  const maxOffset = opts.maxOffset ?? 1.8;
  const indexCache = new WeakMap();
  const localIndex = m => {
    let idx = indexCache.get(m);
    if (idx === undefined) { idx = m?.geometry?.attributes?.position ? buildLocalFaceIndex(m, opts) : null; indexCache.set(m, idx); }
    return idx;
  };
  for (const edge of edges) {
    if (!edge?.a || !edge?.b) continue;
    const a = [edge.a[0], edge.a[1]], b = [edge.b[0], edge.b[1]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .3) continue;
    const edx = (b[0] - a[0]) / L, edz = (b[1] - a[1]) / L;
    let nx = edge.nx ?? edge.n?.[0], nz = edge.nz ?? edge.n?.[1];
    if (!Number.isFinite(nx) || !Number.isFinite(nz)) { nx = edz; nz = -edx; }
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const y0Pref = edge.y0, y1Pref = edge.y1 ?? edge.h;
    const candidates = [];
    for (const S of (store.peek || store.near)(mx, mz, L / 2 + 1.2)) {
      if (!S || S._isSlab || !S.a || !S.b) continue;
      const dx = S.b[0] - S.a[0], dz = S.b[1] - S.a[1], sl = Math.hypot(dx, dz); if (sl < .2) continue;
      const dot = Math.abs((dx / sl) * edx + (dz / sl) * edz); if (dot < .985) continue;
      const offA = Math.abs((a[0] - S.a[0]) * -edz + (a[1] - S.a[1]) * edx);
      const offB = Math.abs((b[0] - S.a[0]) * -edz + (b[1] - S.a[1]) * edx);
      if (Math.max(offA, offB) > .55) continue;
      const tx = dx / sl, tz = dz / sl;
      const ua = (a[0] - S.a[0]) * tx + (a[1] - S.a[1]) * tz, ub = (b[0] - S.a[0]) * tx + (b[1] - S.a[1]) * tz;
      const ov = Math.min(Math.max(ua, ub), sl) - Math.max(Math.min(ua, ub), 0);
      if (ov < Math.min(.35, L * .2)) continue;
      const sy0 = Number.isFinite(S.y0) ? S.y0 : -1.6, sy1 = Number.isFinite(S.y1) ? S.y1 : 12;
      const y1Test = Number.isFinite(y1Pref) ? y1Pref : sy1, y0Test = Number.isFinite(y0Pref) ? y0Pref : sy0;
      if (y1Test < sy0 - .2 || y0Test > sy1 + .2) continue;
      const score = ov / L + (S.faces?.some(f => f.mesh) ? .25 : 0);
      candidates.push({ S, score });
    }
    if (!candidates.length) continue;
    candidates.sort((p, q) => q.score - p.score);
    const seen = new Set();
    for (const { S } of candidates) {
      if (seen.has(S.id)) continue; seen.add(S.id);
      const frame = canonicalFrame(S.a, S.b);
      const y0 = Number.isFinite(S.y0) ? S.y0 : (Number.isFinite(y0Pref) ? y0Pref : -1.6);
      const y1 = Number.isFinite(S.y1) ? S.y1 : (Number.isFinite(y1Pref) ? y1Pref : 12);
      const faces = [];
      for (const m of meshes) {
        if (!m?.geometry?.attributes?.position) continue;
        for (const g of measureFaceGroups(m, frame, opts, y0, y1, localIndex(m))) {
          if (!Number.isFinite(g.offset) || Math.abs(g.offset) > maxOffset) continue;
          faces.push({ mesh: m, first: g.first, count: g.count, offset: g.offset, material: g.material, role: opts.faceRole || 'overlay' });
        }
      }
      if (!faces.length) continue;
      // merge the real faces into the host record (same canonical id, same owners/thickness); the
      // already published damage is rebuilt immediately so a new cell never shows bare overlay again
      geometry.registerSurface({
        a: S.a, b: S.b, nx: S.nx, nz: S.nz, owners: S.owners || [], kind: S.kind, role: S.role,
        floor: S.floor, y0: S.y0, y1: S.y1, building: S.building, buildingRef: S.buildingRef,
        thickness: S.thickness ?? undefined, coreMaterial: S.coreMaterial ?? undefined, faces,
      });
      out.push(S);
    }
  }
  return out;
}
