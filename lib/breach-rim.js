// Deterministic broken-rim geometry for breached walls and slabs (visual side of the unified
// destruction model). It replaces the old single flat fracture strip with:
//   - a layered wall reveal (plaster, outer wythe, mortar bed, inner wythe, back plaster) with
//     brick-course joints, chipped cells and cracks cut into the thickness;
//   - a ragged plaster / exposed-masonry lip resting on the real face round each contour, with
//     separate entry (facade) and exit (room) looks;
//   - multiscale face cracks that radiate outwards from the true contours;
//   - attached partial bricks / snapped brick stubs on the wall faces;
//   - broken slab edges with finish, concrete body, aggregate, rebar and cracked top finish.
//
// Everything is generated once at rebuild time from the surface record and the current opening
// contours. Nothing allocates per frame. All pieces are merged into one BufferGeometry per surface
// using one shared vertex-coloured MeshLambertMaterial (no new lights, no discard, no shaders).
// Pieces stay outside the opening (on the material side of the contour) and inside the wall/slab
// volume (only thin plaster lips/cracks are a few millimetres proud of the face plane), so the hole
// is never occluded and nothing floats.
import * as THREE from 'three';

export const RIM_VERSION = 2;
const EPS = 1e-6;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---- deterministic hashing / colours ---------------------------------------------------------
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const h2 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const n1 = (x, s) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h2(i, s) * (1 - u) + h2(i + 1, s) * u; };
function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rgb = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const shade = (c, f) => [clamp(c[0] * f, 0, 1), clamp(c[1] * f, 0, 1), clamp(c[2] * f, 0, 1)];
const pick = (arr, h) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(h * arr.length)))];

const BRICK = [0x9c4830, 0x87392a, 0xa85a38, 0x8f5238, 0x7e432e, 0xab6c4c, 0x754334, 0xb06a4a].map(rgb);
const MORTAR = [0x9b8b72, 0x8a7c66, 0xa2937a, 0x7d7260].map(rgb);
const PLASTER = [0xc4b096, 0xd0bea2, 0xb49c80, 0xbfa88e].map(rgb);
const INNER = [0xc9bda6, 0xbcae96, 0xd0c4ae, 0xb3a48e].map(rgb);
const CONCRETE = [0x8d8a82, 0x7b7972, 0xa09b90, 0x6f6c66, 0x989282].map(rgb);
const STONE = [0x8a857a, 0x9c9484, 0x777268].map(rgb);
const TILE = [0xa45a3c, 0x8e4e35, 0xb06848, 0x99543c].map(rgb);
const WOOD = [0x6b4a2e, 0x7d5938];
const REBAR = [0x4a3f38, 0x5c4435, 0x3e3631].map(rgb);
const CRACK = rgb(0x1a1410);
const DARK = rgb(0x241c16);
const SCORCH = [rgb(0x1e1814), rgb(0x281f19), rgb(0x34281f), rgb(0x423326), rgb(0x514033)];
const SCRAPE = [rgb(0xd9ccb6), rgb(0xcdbfa8), rgb(0xbfae94), rgb(0xa08872), rgb(0x96654e), rgb(0x6d5c4e)];

// ---- 2D ring helpers -------------------------------------------------------------------------
function polyArea(r) { let s = 0; for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s * .5; }
function cleanRing(poly) {
  const out = [];
  if (!Array.isArray(poly)) return out;
  for (const p of poly) {
    const x = Number(Array.isArray(p) ? p[0] : p && (p.u ?? p.x)), y = Number(Array.isArray(p) ? p[1] : p && (p.y ?? p.v));
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const q = out[out.length - 1];
    if (!q || Math.abs(q[0] - x) > 1e-6 || Math.abs(q[1] - y) > 1e-6) out.push([x, y]);
  }
  if (out.length > 1 && Math.abs(out[0][0] - out[out.length - 1][0]) < 1e-6 && Math.abs(out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
  if (out.length < 3) return [];
  const clean = [];
  for (let i = 0; i < out.length; i++) {
    const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
    if (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-9) continue;
    clean.push(b);
  }
  const ring = clean.length >= 3 ? clean : out;
  const area = polyArea(ring);
  if (Math.abs(area) < 1e-8) return [];
  return area < 0 ? ring.slice().reverse() : ring;
}
function alignContour(candidate, ref) {
  const n = candidate.length; if (ref.length !== n) return candidate;
  let best = 0, bestD = Infinity;
  for (let s = 0; s < n; s++) {
    let d = 0;
    for (let i = 0; i < n; i++) { const a = ref[i], b = candidate[(i + s) % n]; d += (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; if (d >= bestD) break; }
    if (d < bestD) { bestD = d; best = s; }
  }
  return best ? candidate.slice(best).concat(candidate.slice(0, best)) : candidate;
}
// The box of an outline: a point outside it is neither inside nor near, without walking its sides. Outlines are not
// changed once made; hit walls carry hundreds of them, tried against thousands of points.
const boxes = new WeakMap();
function boxOf(ring) {
  let b = boxes.get(ring);
  if (b === undefined) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    boxes.set(ring, b = [x0, y0, x1, y1]);
  }
  return b;
}
const outside = (p, ring, m) => { const b = boxOf(ring); return p[0] < b[0] - m || p[0] > b[2] + m || p[1] < b[1] - m || p[1] > b[3] + m; };
function pointInPoly(p, poly) {
  if (outside(p, poly, 0)) return false;
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
const inAny = (p, rings) => { for (const r of rings) if (r && r.length >= 3 && pointInPoly(p, r)) return true; return false; };
function ringPerim(r) { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; }
function ringEdges(r) {
  const edges = []; let acc = 0;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-7) { edges.push(null); continue; }
    edges.push({ a, b, dx, dy, len, ux: dx / len, uy: dy / len, ox: dy / len, oy: -dx / len, acc });
    acc += len;
  }
  return { edges: edges.filter(Boolean), perim: acc };
}

// ---- what is left of the element -------------------------------------------------------------
// A broken edge exists only where material remains next to it. All the holes of a surface count as one union, and the
// element ends where it really ends: its own outline (slab footprint, courtyards), what was never built or is open air
// (opts.solid). Without this an outline that sticks out of the building, or runs across another hole, hangs in the air.
const PROBE = .005;                   // metres from an outline to the material it claims to break
const HAIR = .03;                     // material thinner than this between two holes is not edged: it reads as a line in the air
// Parts [s0, s1] of a segment (s in 0..1, len metres) where visible(s) holds; the ends are bisected.
export function visibleSpans(len, visible) {
  const n = Math.max(2, Math.ceil(len / .06)), out = [];
  let from = 0, prev = 0, was = false;
  for (let k = 0; k < n; k++) {
    const s = (k + .5) / n, is = !!visible(s);
    if (k && is !== was) {
      let a = prev, b = s;
      for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (!!visible(m) === was) a = m; else b = m; }
      if (is) from = (a + b) / 2; else out.push([from, (a + b) / 2]);
    }
    prev = s; was = is;
  }
  if (was) out.push([from, 1]);
  return out;
}
const inSpans = (s, spans) => spans.some(q => s > q[0] && s < q[1]);
function evenOdd(p, rings) { let c = false; for (const r of rings) if (pointInPoly(p, r)) c = !c; return c; }
function domainOf(surf, fr, slab, solid) {
  const dom = slab ? { a0: fr.x0, a1: fr.x1, b0: fr.z0, b1: fr.z1 } : { a0: 0, a1: fr.L, b0: fr.ylo, b1: fr.yhi };
  const outline = slab && surf.rings?.length ? surf.rings.map(cleanRing).filter(r => r.length) : [];
  dom.solid = outline.length || solid ? p => (!outline.length || evenOdd(p, outline)) && (!solid || !!solid(p[0], p[1])) : null;
  return dom;
}
// voids: every cut of the surface as { front, back, mid } ring lists. face: 0 entry, 1 exit, 2 half way through.
const FACES = ['front', 'back', 'mid'];
function voidsOf(list, slab) {
  return list.map(o => {
    const contours = o ? contoursFor(o, slab) : [];
    return { opening: o, contours, front: contours.map(c => c.front), back: contours.map(c => c.back),
      mid: contours.map(c => c.front.map((p, i) => [(p[0] + c.back[i][0]) / 2, (p[1] + c.back[i][1]) / 2])) };
  }).filter(v => v.contours.length);
}
// Is the point (x, y) of the outline of void `own`, with (ox, oy) pointing away from the hole, a real broken edge?
function edgeSeen(dom, voids, own, x, y, ox, oy, face) {
  const q = [x + ox * PROBE, y + oy * PROBE], key = FACES[face];
  if (q[0] < dom.a0 || q[0] > dom.a1 || q[1] < dom.b0 || q[1] > dom.b1 || dom.solid && !dom.solid(q)) return false;
  for (let k = 0; k < voids.length; k++) {
    if (k === own) continue;
    if (evenOdd(q, voids[k][key]) || evenOdd([x + ox * HAIR, y + oy * HAIR], voids[k][key])) return false;
    // two identical outlines: only the first one draws the edge
    if (k < own && voids[k][key].some(r => !outside([x, y], r, 1e-3) && ringDistance([x, y], r) < 1e-3)) return false;
  }
  return true;
}

// ---- surface frame / volume ------------------------------------------------------------------
function surfaceSeed(surf) {
  const id = String(surf?.id ?? '');
  const coord = surf?.isSlab
    ? `${(surf.x0 ?? 0).toFixed(2)},${(surf.z0 ?? 0).toFixed(2)},${(surf.x1 ?? 0).toFixed(2)},${(surf.z1 ?? 0).toFixed(2)},${(surf.y0 ?? 0).toFixed(2)}`
    : `${(surf?.ox ?? surf?.a?.[0] ?? 0).toFixed(2)},${(surf?.oz ?? surf?.a?.[1] ?? 0).toFixed(2)},${(surf?.tx ?? 0).toFixed(3)},${(surf?.tz ?? 0).toFixed(3)},${(surf?.L ?? 0).toFixed(2)}`;
  return hashString(`${id}|${coord}`);
}
export function rimSeed(surf) { return surfaceSeed(surf); }

function frameOf(surf, slab) {
  if (slab) {
    const x0 = Math.min(surf.x0 ?? 0, surf.x1 ?? 0), x1 = Math.max(surf.x0 ?? 0, surf.x1 ?? 0);
    const z0 = Math.min(surf.z0 ?? 0, surf.z1 ?? 0), z1 = Math.max(surf.z0 ?? 0, surf.z1 ?? 0);
    const ylo = Math.min(surf.y0 ?? 0, surf.y1 ?? .2), yhi = Math.max(surf.y0 ?? 0, surf.y1 ?? .2);
    return { slab: true, x0, x1, z0, z1, ylo, yhi };
  }
  let ox = surf.ox, oz = surf.oz, tx = surf.tx, tz = surf.tz, L = surf.L, nx = surf.nx, nz = surf.nz;
  if (surf.a && surf.b) {
    const dx = surf.b[0] - surf.a[0], dz = surf.b[1] - surf.a[1], len = Math.hypot(dx, dz) || 1;
    if (tx == null || tz == null) { tx = dx / len; tz = dz / len; }
    if (L == null) L = len;
    if (ox == null) { ox = surf.a[0]; oz = surf.a[1]; }
  }
  const nl = Math.hypot(nx ?? 0, nz ?? 0) || 1;
  nx = (nx ?? 0) / nl; nz = (nz ?? 0) / nl;
  const y0 = surf.y0 ?? -1.6, y1 = surf.y1 ?? 12;
  return { slab: false, ox: ox ?? 0, oz: oz ?? 0, tx: tx ?? 1, tz: tz ?? 0, L: L ?? 1, nx, nz, ylo: Math.min(y0, y1), yhi: Math.max(y0, y1) };
}
function wallVolume(surf, vol) {
  const fallbackT = Math.max(.08, Number.isFinite(surf?.thickness) && surf.thickness > 0 ? surf.thickness : .42);
  if (!vol) return { lo: -fallbackT, hi: 0, front: 0, back: -fallbackT, thickness: fallbackT };
  const lo = Number.isFinite(vol.lo) ? vol.lo : -fallbackT, hi = Number.isFinite(vol.hi) ? vol.hi : 0;
  const front = Number.isFinite(vol.front) ? vol.front : hi, back = Number.isFinite(vol.back) ? vol.back : lo;
  const thickness = Math.abs(front - back) > 1e-3 ? Math.abs(front - back) : Math.max(.08, Math.abs(hi - lo) || fallbackT);
  return { lo: Math.min(lo, hi), hi: Math.max(lo, hi), front, back, thickness };
}

// wall local (u, y, offset) -> world
const wallWorld = (fr, u, y, off) => [fr.ox + fr.tx * u + fr.nx * off, y, fr.oz + fr.tz * u + fr.nz * off];
// maps a 2D point of a face at a lift (metres proud of the face plane; negative = inside wall) to world
function faceMap(fr, vol, slab, side) {
  if (slab) {
    return side === 0
      ? (p, lift) => [p[0], fr.yhi + lift, p[1]]
      : (p, lift) => [p[0], fr.ylo - lift, p[1]];
  }
  const fd = Math.sign(vol.front - vol.back) || 1;
  return side === 0
    ? (p, lift) => wallWorld(fr, p[0], p[1], vol.front + fd * lift)
    : (p, lift) => wallWorld(fr, p[0], p[1], vol.back - fd * lift);
}
function faceNormalAndDir(fr, vol, slab, side) {
  if (slab) return side === 0 ? { n: [0, 1, 0], axis: 'h' } : { n: [0, -1, 0], axis: 'h' };
  const fd = Math.sign(vol.front - vol.back) || 1, s = side === 0 ? fd : -fd;
  return { n: [fr.nx * s, 0, fr.nz * s], axis: 'w' };
}
// 2D direction on a face (du, dv) -> world direction
function faceDirWorld(fr, slab, du, dv) {
  if (slab) return [du, 0, dv];
  return [fr.tx * du, dv, fr.tz * du];
}

// ---- geometry accumulator (flat normals, per-corner vertex colours) --------------------------
function createBuilder(maxTriangles) {
  const pos = [], nor = [], col = [];
  const limit = Math.max(0, maxTriangles);
  let triangles = 0;
  const tri3 = (a, b, c, ca, cb, cc, desired) => {
    if (triangles + 1 > limit) return false;
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    let vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let len = Math.hypot(nx, ny, nz);
    if (len < 1e-10) return false;
    if (desired && nx * desired[0] + ny * desired[1] + nz * desired[2] < 0) {
      const tb = b, tcb = cb; b = c; c = tb; cb = cc; cc = tcb;
      nx = -nx; ny = -ny; nz = -nz;
    }
    nx /= len; ny /= len; nz /= len;
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    nor.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
    triangles++;
    return true;
  };
  const rollback = (t0, p0) => { pos.length = p0; nor.length = p0; col.length = p0; triangles = t0; };
  const quad = (a, b, c, d, color, desired) => {
    if (triangles + 2 > limit) return false;
    const t0 = triangles, p0 = pos.length;
    const a1 = tri3(a, b, c, color, color, color, desired);
    const a2 = tri3(a, c, d, color, color, color, desired);
    if (!(a1 && a2)) { rollback(t0, p0); return false; }
    return true;
  };
  const quad4 = (a, b, c, d, ca, cb, cc, cd, desired) => {
    if (triangles + 2 > limit) return false;
    const t0 = triangles, p0 = pos.length;
    const a1 = tri3(a, b, c, ca, cb, cc, desired);
    const a2 = tri3(a, c, d, ca, cc, cd, desired);
    if (!(a1 && a2)) { rollback(t0, p0); return false; }
    return true;
  };
  const append = other => {
    if (!other || !other.triangles) return;
    for (let i = 0; i < other.pos.length; i++) pos.push(other.pos[i]);
    for (let i = 0; i < other.nor.length; i++) nor.push(other.nor[i]);
    for (let i = 0; i < other.col.length; i++) col.push(other.col[i]);
    triangles += other.triangles;
  };
  return {
    pos, nor, col,
    get triangles() { return triangles; },
    get limit() { return limit; },
    remaining: () => Math.max(0, limit - triangles),
    append, tri3, quad, quad4,
  };
}

// ---- opening contours ------------------------------------------------------------------------
function openingRings(opening) {
  if (opening?.rings?.length) return opening.rings;
  return opening?.polygon ? [opening.polygon] : [];
}
function contoursFor(opening, slab) {
  const raw = openingRings(opening), out = [];
  for (let ri = 0; ri < raw.length; ri++) {
    let src = cleanRing(raw[ri]); if (!src.length) continue;
    if (ri > 0) src = src.slice().reverse();          // holes run clockwise
    let front = src, back = src;
    if (!slab && ri === 0 && opening.frontPolygon && opening.backPolygon) {
      const f = cleanRing(opening.frontPolygon), b = cleanRing(opening.backPolygon);
      if (f.length === src.length && b.length === src.length) {
        front = alignContour(f, src);
        back = alignContour(b, front);
      }
    }
    out.push({ front, back, hole: ri > 0 });
  }
  return out;
}

// ---- layers ----------------------------------------------------------------------------------
// Height of each family of marks above the wall plane, metres. With near .2 and no logarithmic depth, two layers need at
// least half a millimetre to keep apart at some tens of metres; items of one family that may overlap take turns STEP apart.
export const STEP = .0005;
export const LIFT = Object.freeze({
  soot: .0015,          // blast spots (+ 0..2 STEP)
  ribbon: .003,         // soot band round the hole
  scrape: .0035,        // scratches (+ 0..2 STEP)
  patch: .005,          // fallen plaster, and the back of the bricks it uncovers (+ 0..2 STEP)
  crack: .0065,         // cracks starting at the hole
  fieldCrack: .007,     // cracks of the damage field
});

// ---- shared material -------------------------------------------------------------------------
const MATERIALS = new WeakMap();
let fallbackMaterial = null;
function createRimMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.name = 'breach-rim';
  return m;
}
export function rimMaterial(ctx) {
  if (ctx && (typeof ctx === 'object' || typeof ctx === 'function')) {
    let m = MATERIALS.get(ctx);
    if (!m) {
      m = ctx.breachMaterials?.rim || createRimMaterial();
      MATERIALS.set(ctx, m);
      if (ctx.breachMaterials && !ctx.breachMaterials.rim) ctx.breachMaterials.rim = m;
    }
    return m;
  }
  return fallbackMaterial ||= createRimMaterial();
}

// ---- wall reveal -----------------------------------------------------------------------------
const WALL_LAMS = [0, .055, .43, .47, .50, .53, .57, .945, 1];
const WALL_REC = [0, 0, 0, .008, .013, .013, .008, 0, 0];
const WALL_FAC = [0, .8, 1, 1, .3, .3, 1, .8, 0];

function wallBandColor(k, s, seed, edgeSeed, concrete, nearJoint, nearSlit) {
  const hv = h2(s * 91.7 + edgeSeed, seed * 11 + k * 2.3);
  const hv2 = h2(s * 37.1 + k * 5.1, seed * 29 + edgeSeed);
  if (nearSlit) return shade(CRACK, .82 + .3 * hv);
  switch (k) {
    case 0: // facade plaster skin
      if (hv < .13) return shade(pick(BRICK, hv2), .85 + .2 * hv);
      return shade(pick(PLASTER, hv2), .86 + .2 * hv);
    case 1: case 2: // outer brick wythe (2 = bevel towards the mortar bed)
      if (nearJoint) return shade(pick(MORTAR, hv2), .8 + .2 * hv);
      if (concrete && hv < .22) return shade(pick(CONCRETE, hv2), .8 + .24 * hv);
      if (hv < .075) return shade(pick(MORTAR, hv2), .75 + .2 * hv);
      return shade(pick(BRICK, hv2), (k === 2 ? .78 : 1) * (.84 + .24 * hv));
    case 3: case 4: // mortar bed + bevels; some cement patches
      if (nearJoint) return shade(pick(MORTAR, hv2), .72 + .2 * hv);
      if (hv < .18) return shade(pick(CONCRETE, hv2), .78 + .2 * hv);
      if (hv < .26) return shade(DARK, .8 + .3 * hv2);
      return shade(pick(MORTAR, hv2), .74 + .22 * hv);
    case 5: case 6: // inner wythe (5 = bevel, 6 = body)
      if (nearJoint) return shade(pick(MORTAR, hv2), .76 + .2 * hv);
      if (concrete && hv < .42) return shade(pick(CONCRETE, hv2), .8 + .24 * hv);
      if (hv < .12) return shade(pick(MORTAR, hv2), .7 + .2 * hv);
      return shade(pick(BRICK, hv2), (k === 5 ? .76 : .85) * (.8 + .22 * hv));
    default: // room-side plaster, largely knocked off near the break
      if (hv < .36) return shade(pick(CONCRETE, hv2), .74 + .2 * hv);
      if (hv < .48) return shade(pick(MORTAR, hv2), .72 + .2 * hv);
      return shade(pick(INNER, hv2), .84 + .18 * hv);
  }
}

function buildWallReveal(B, fr, vol, ct, seed, oi, edgeOffset, opts, level = 2) {
  const front = ct.front, back = ct.back;
  const T = Math.max(.08, vol.thickness || Math.abs(vol.front - vol.back) || .42);
  const rScale = clamp(T / .42, .5, 1.3);
  const concrete = surfConcrete(opts);
  const minimal = level <= 0;
  const lams = minimal ? [0, 1] : WALL_LAMS;
  const recc = minimal ? [0, 0] : WALL_REC;
  const fac = minimal ? [0, 0] : WALL_FAC;
  for (let i = 0; i < front.length; i++) {
    const j = (i + 1) % front.length;
    const A = front[i], Bp = front[j], A2 = back[i], B2 = back[j];
    const len = Math.hypot(Bp[0] - A[0], Bp[1] - A[1]) || Math.hypot(B2[0] - A2[0], B2[1] - A2[1]);
    if (len < 1e-4) continue;
    const dx = Bp[0] - A[0], dy = Bp[1] - A[1], elen = Math.hypot(dx, dy) || 1;
    const ux = dx / elen, uy = dy / elen;
    const ix = -uy, iy = ux;          // into the opening
    const mx = uy, my = -ux;          // into the wall material (recess side)
    const spans = ct.spans[i];
    if (!spans.length) continue;
    const edgeSeed = seed * 31 + oi * 7.13 + i * 3.71 + edgeOffset;
    const rng = rngOf(Math.floor(edgeSeed * 100003) >>> 0);
    let sList = [0, 1];
    let joints = [], slits = [];
    if (level >= 2) {
      const samples = [0, 1];
      const addS = s => { if (s > 2e-4 && s < 1 - 2e-4) samples.push(s); };
      const nbase = clamp(Math.ceil(len / .14), 1, 5);
      for (let k = 1; k < nbase; k++) addS(k / nbase);
      const maxJ = clamp(Math.floor(len / .11), 1, 5);
      if (Math.abs(dy) >= Math.abs(dx)) {
        const h = Math.max(.072, len / Math.max(1, maxJ));
        const ya = Math.min(A[1], Bp[1]), yb = Math.max(A[1], Bp[1]);
        const k0 = Math.floor(ya / h), k1 = Math.ceil(yb / h);
        for (let k = k0; k <= k1 && joints.length < maxJ; k++) {
          const yy = k * h, s = (yy - A[1]) / (Bp[1] - A[1]);
          if (s < .05 || s > .95 || yy < ya + h * .2 || yy > yb - h * .2) continue;
          const hw = Math.min(.022, .0065 / len); joints.push({ s, hw });
        }
      } else {
        const bl = Math.max(.24, len / Math.max(1, maxJ));
        const ua = Math.min(A[0], Bp[0]), ub = Math.max(A[0], Bp[0]);
        const row = Math.floor(((A[1] + Bp[1]) * .5) / .072), rowOff = (row & 1) ? bl * .5 : 0;
        const k0 = Math.floor((ua - rowOff) / bl), k1 = Math.ceil((ub - rowOff) / bl);
        for (let k = k0; k <= k1 && joints.length < maxJ; k++) {
          const uu = k * bl + rowOff, s = (uu - A[0]) / (Bp[0] - A[0]);
          if (s < .05 || s > .95 || uu < ua + bl * .18 || uu > ub - bl * .18) continue;
          const hw = Math.min(.022, .0065 / len); joints.push({ s, hw });
        }
      }
      for (const q of joints) { addS(q.s - q.hw); addS(q.s); addS(q.s + q.hw); }
      if (rng() < .5 && len > .12) {
        const sc = .18 + .64 * rng(), hw = clamp(.006 / len, .0025, .02);
        slits.push({ s: sc, hw }); addS(sc - hw); addS(sc); addS(sc + hw);
      }
      let raw = [...new Set(samples)].sort((a, b) => a - b);
      const uniq = []; for (const v of raw) if (!uniq.length || v - uniq[uniq.length - 1] > 2.5e-4) uniq.push(v);
      sList = uniq;
      if (sList.length > 30) { sList = []; for (let k = 0; k <= 26; k++) sList.push(k / 26); }
    }
    sList = withSpanEnds(sList, spans);
    const grooveAt = s => {
      let g = 0;
      for (const q of joints) { const d = Math.abs(s - q.s); if (d < q.hw) g = Math.max(g, .009 * (1 - d / q.hw)); }
      for (const q of slits) { const d = Math.abs(s - q.s); if (d < q.hw) g = Math.max(g, .015 * (1 - d / q.hw)); }
      return g;
    };
    const roughAt = s => (n1(s * len * 13 + edgeSeed * 2.1, seed * 41 + i) - .5) * .0045;
    const ns = sList.length, nl = lams.length;
    const grid = new Array(ns * nl);
    for (let js = 0; js < ns; js++) {
      const s = sList[js];
      const fu = A[0] + (Bp[0] - A[0]) * s, fy = A[1] + (Bp[1] - A[1]) * s;
      const bu = A2[0] + (B2[0] - A2[0]) * s, by = A2[1] + (B2[1] - A2[1]) * s;
      const gr = grooveAt(s), ro = roughAt(s);
      for (let kl = 0; kl < nl; kl++) {
        const lam = lams[kl];
        const rec = Math.max(0, (recc[kl] + fac[kl] * (gr + Math.max(0, ro * .8)))) * rScale;
        const uu = clamp(fu + (bu - fu) * lam + mx * rec, 0, fr.L);
        const yy = clamp(fy + (by - fy) * lam + my * rec, fr.ylo, fr.yhi);
        const off = vol.front + (vol.back - vol.front) * lam;
        grid[js * nl + kl] = wallWorld(fr, uu, yy, off);
      }
    }
    const desired = [fr.tx * ix, iy, fr.tz * ix];
    for (let js = 0; js < ns - 1; js++) {
      const sMid = (sList[js] + sList[js + 1]) * .5;
      if (!inSpans(sMid, spans)) continue;
      const nearJoint = joints.some(q => Math.abs(sMid - q.s) < q.hw * 1.08);
      const nearSlit = slits.some(q => Math.abs(sMid - q.s) < q.hw * 1.08);
      for (let k = 0; k < nl - 1; k++) {
        let c;
        if (minimal) {
          c = shade(pick(h2(seed * 53 + edgeSeed, 7.1) < .24 ? CONCRETE : BRICK, h2(edgeSeed, seed * 31)), .82 + .2 * h2(edgeSeed * 1.7, 3.3));
        } else c = wallBandColor(k, sMid, seed, edgeSeed, concrete, nearJoint, nearSlit);
        const a = grid[js * nl + k], b = grid[(js + 1) * nl + k], d = grid[(js + 1) * nl + k + 1], e = grid[js * nl + k + 1];
        B.quad(a, b, d, e, c, desired);
      }
    }
  }
}

const withSpanEnds = (sList, spans) => [...sList, ...spans.flat().filter(s => sList.every(v => Math.abs(v - s) > 2.5e-4))].sort((a, b) => a - b);

// ---- slab reveal -----------------------------------------------------------------------------
const SLAB_LAMS = [0, .10, .16, .82, .88, 1];
const SLAB_REC = [0, 0, .004, .004, 0, 0];
const SLAB_FAC = [.2, .6, 1, 1, .5, .2];

function slabFinishPalette(seed) {
  const k = Math.floor(h2(seed * 7.1, 3.7) * 4);
  if (k === 0) return TILE;
  if (k === 1) return STONE;
  if (k === 2) return WOOD.map(rgb);
  return CONCRETE;
}
function slabBandColor(k, s, seed, edgeSeed, finish, nearRebar, nearSlit) {
  const hv = h2(s * 83.1 + edgeSeed, seed * 13 + k * 3.1);
  const hv2 = h2(s * 29.7 + k * 4.7, seed * 23 + edgeSeed);
  if (nearRebar) return shade(pick(REBAR, hv2), .82 + .3 * hv);
  if (nearSlit) return shade(hv < .35 ? CRACK : DARK, .8 + .3 * hv);
  switch (k) {
    case 0: // top finish
      if (hv < .18) return shade(pick(CONCRETE, hv2), .84 + .2 * hv);
      return shade(pick(finish, hv2), .86 + .2 * hv);
    case 1:
      return shade(pick(hv < .3 ? finish : CONCRETE, hv2), .76 + .2 * hv);
    case 2: // concrete body with aggregate
      if (hv < .08) return shade(DARK, .78 + .35 * hv2);
      if (hv < .19) return shade(pick(hv2 < .5 ? STONE : REBAR, hv), .9 + .2 * hv2);
      return shade(pick(CONCRETE, hv2), .8 + .24 * hv);
    case 3:
      return shade(pick(CONCRETE, hv2), .7 + .2 * hv);
    default: // ceiling plaster
      if (hv < .34) return shade(pick(CONCRETE, hv2), .76 + .2 * hv);
      if (hv < .42) return shade(pick(MORTAR, hv2), .74 + .2 * hv);
      return shade(pick(INNER, hv2), .82 + .2 * hv);
  }
}

function buildSlabReveal(B, fr, ct, seed, oi, edgeOffset, opts, level = 2) {
  const ring = ct.front, finish = slabFinishPalette(seed);
  const minimal = level <= 0;
  const lams = minimal ? [0, 1] : SLAB_LAMS;
  const recc = minimal ? [0, 0] : SLAB_REC;
  const fac = minimal ? [0, 0] : SLAB_FAC;
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    const A = ring[i], Bp = ring[j];
    const dx = Bp[0] - A[0], dz = Bp[1] - A[1], len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    const ux = dx / len, uz = dz / len;
    const ix = -uz, iz = ux;          // into the slab hole
    const mx = uz, mz = -ux;          // into the slab material
    const spans = ct.spans[i];
    if (!spans.length) continue;
    const edgeSeed = seed * 41 + oi * 5.37 + i * 2.11 + edgeOffset;
    const rng = rngOf(Math.floor(edgeSeed * 100019) >>> 0);
    let sList = [0, 1];
    let rebars = [], slits = [];
    if (level >= 2) {
      const samples = [0, 1];
      const addS = s => { if (s > 2e-4 && s < 1 - 2e-4) samples.push(s); };
      const nbase = clamp(Math.ceil(len / .12), 1, 5);
      for (let k = 1; k < nbase; k++) addS(k / nbase);
      const maxR = clamp(Math.floor(len / .13), 0, 5);
      if (maxR > 0) {
        const step = Math.max(.14, len / Math.max(1, maxR));
        const start = rng() * step * .5 + .04;
        for (let k = 0; k < maxR; k++) {
          const dist = start + k * step; if (dist > len - .04) break;
          const s = dist / len, hw = Math.min(.02, .0055 / len);
          rebars.push({ s, hw }); addS(s - hw); addS(s); addS(s + hw);
        }
      }
      if (rng() < .7 && len > .12) {
        const sc = .16 + .68 * rng(), hw = clamp(.007 / len, .0025, .02);
        slits.push({ s: sc, hw }); addS(sc - hw); addS(sc); addS(sc + hw);
      }
      let raw = [...new Set(samples)].sort((a, b) => a - b);
      const uniq = []; for (const v of raw) if (!uniq.length || v - uniq[uniq.length - 1] > 2.5e-4) uniq.push(v);
      sList = uniq;
      if (sList.length > 28) { sList = []; for (let k = 0; k <= 24; k++) sList.push(k / 24); }
    }
    sList = withSpanEnds(sList, spans);
    const grooveAt = s => {
      let g = 0;
      for (const q of rebars) { const d = Math.abs(s - q.s); if (d < q.hw) g = Math.max(g, .006 * (1 - d / q.hw)); }
      for (const q of slits) { const d = Math.abs(s - q.s); if (d < q.hw) g = Math.max(g, .016 * (1 - d / q.hw)); }
      return g;
    };
    const roughAt = s => (n1(s * len * 11 + edgeSeed * 1.7, seed * 43 + i) - .5) * .007;
    const ns = sList.length, nl = lams.length;
    const grid = new Array(ns * nl);
    for (let js = 0; js < ns; js++) {
      const s = sList[js];
      const px = A[0] + dx * s, pz = A[1] + dz * s;
      const gr = grooveAt(s), ro = roughAt(s);
      for (let kl = 0; kl < nl; kl++) {
        const lam = lams[kl];
        const rec = Math.max(0, recc[kl] + fac[kl] * (gr + Math.max(0, ro * .8)));
        const xx = clamp(px + mx * rec, fr.x0, fr.x1);
        const zz = clamp(pz + mz * rec, fr.z0, fr.z1);
        const yy = fr.yhi + (fr.ylo - fr.yhi) * lam;
        grid[js * nl + kl] = [xx, yy, zz];
      }
    }
    const desired = [ix, 0, iz];
    for (let js = 0; js < ns - 1; js++) {
      const sMid = (sList[js] + sList[js + 1]) * .5;
      if (!inSpans(sMid, spans)) continue;
      const nearRebar = rebars.some(q => Math.abs(sMid - q.s) < q.hw * 1.08);
      const nearSlit = slits.some(q => Math.abs(sMid - q.s) < q.hw * 1.08);
      for (let k = 0; k < nl - 1; k++) {
        let c;
        if (minimal) c = shade(pick(CONCRETE, h2(edgeSeed, seed * 43)), .8 + .22 * h2(seed * 17, edgeSeed));
        else c = slabBandColor(k, sMid, seed, edgeSeed, finish, nearRebar, nearSlit);
        const a = grid[js * nl + k], b = grid[(js + 1) * nl + k], d = grid[(js + 1) * nl + k + 1], e = grid[js * nl + k + 1];
        B.quad(a, b, d, e, c, desired);
      }
    }
  }
}

// ---- face lip (ragged plaster / exposed masonry / slab finish edge) ----------------------------
function sampleRingWithOutward(ring) {
  const n = ring.length, edgeOut = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    edgeOut[i] = len > 1e-7 ? [dy / len, -dx / len] : null;
  }
  const miter = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = edgeOut[(i - 1 + n) % n], cur = edgeOut[i];
    if (!prev || !cur) { miter[i] = cur || prev || [0, -1]; continue; }
    const mx = prev[0] + cur[0], my = prev[1] + cur[1], l = Math.hypot(mx, my);
    miter[i] = l > 1e-4 ? [mx / l, my / l] : cur;
  }
  const samples = [];
  let arc = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const ox = dy / len, oy = -dx / len;
    const m = clamp(Math.ceil(len / .095), 1, 5);
    for (let k = 0; k < m; k++) {
      const t = k / m, p = [a[0] + dx * t, a[1] + dy * t];
      const out = k === 0 ? miter[i] : [ox, oy];
      samples.push({ p, out, arc: arc + len * t, len });
    }
    arc += len;
  }
  return { samples, perim: arc };
}

function inDomain(p, dom, m = 0) {
  return p[0] >= dom.a0 + m && p[0] <= dom.a1 - m && p[1] >= dom.b0 + m && p[1] <= dom.b1 - m && (!dom.solid || dom.solid(p));
}
function maxOutWidth(p, out, dom) {
  let t = Infinity;
  if (out[0] > 1e-6) t = Math.min(t, (dom.a1 - p[0]) / out[0]);
  if (out[0] < -1e-6) t = Math.min(t, (dom.a0 - p[0]) / out[0]);
  if (out[1] > 1e-6) t = Math.min(t, (dom.b1 - p[1]) / out[1]);
  if (out[1] < -1e-6) t = Math.min(t, (dom.b0 - p[1]) / out[1]);
  return Math.max(0, Number.isFinite(t) ? t : 0);
}

const LIP_CFG = {
  wallFront: {
    pal: PLASTER, exposedPal: [...BRICK, ...MORTAR, ...CONCRETE], exposed: .30, minW: .009, wRange: .072, minH: .010, hRange: .017,
    innerCol: rgb(0xb09a80), outerCol: rgb(0x7e6f5c), cracks: 7, crackLen: 1, bricks: 1,
  },
  wallBack: {
    pal: INNER, exposedPal: [...BRICK, ...CONCRETE, ...MORTAR], exposed: .42, minW: .007, wRange: .052, minH: .006, hRange: .012,
    innerCol: rgb(0xa89b86), outerCol: rgb(0x766c5e), cracks: 4, crackLen: .8, bricks: 1,
  },
  slabTop: {
    pal: TILE, exposedPal: [...CONCRETE, ...STONE, ...MORTAR], exposed: .28, minW: .008, wRange: .05, minH: .006, hRange: .013,
    innerCol: rgb(0x877566), outerCol: rgb(0x6a6056), cracks: 6, crackLen: 1, bricks: 0,
  },
  slabBottom: {
    pal: INNER, exposedPal: [...CONCRETE, ...MORTAR], exposed: .38, minW: .006, wRange: .036, minH: .004, hRange: .010,
    innerCol: rgb(0xa29581), outerCol: rgb(0x756d60), cracks: 4, crackLen: .75, bricks: 0,
  },
};

function buildFaceLip(B, fr, vol, slab, side, ring, dom, blockers, seed, oi, cfg, opts) {
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const { samples, perim } = sampleRingWithOutward(ring);
  if (samples.length < 3 || perim < 1e-4) return 0;
  const salt = oi * 13.7 + side * 3.1 + (slab ? 7.9 : 0) + 1.3;
  const palette = cfg.pal === TILE ? slabFinishPalette(seed) : cfg.pal;
  const pre = [];
  let tris0 = B.triangles;
  const field = opts?._field || null;
  for (const sm of samples) {
    const p = sm.p, out = sm.out, arc = sm.arc;
    let w = cfg.minW + cfg.wRange * Math.pow(n1(arc * .82 + salt * 11.3 + seed * 5, seed * 7 + salt), 1.35);
    let fieldS = 0;
    if (field) {
      const probe = [p[0] + out[0] * (w * .55 + .03), p[1] + out[1] * (w * .55 + .03)];
      fieldS = clamp(fieldSample(field, probe, opts?._slab).dmg / .55, 0, 1.35);
      w *= .70 + .60 * fieldS;
    }
    w = Math.min(w, maxOutWidth(p, out, dom) * .92);
    if (w < .004) w = Math.max(0, Math.min(.004, maxOutWidth(p, out, dom) * .92));
    // concave corners can aim into the hole: halve until outside every opening
    for (let tries = 0; tries < 4 && w > .004; tries++) {
      const q = [p[0] + out[0] * w, p[1] + out[1] * w];
      const mid = [p[0] + out[0] * w * .5, p[1] + out[1] * w * .5];
      if (inDomain(q, dom) && !inAny(q, blockers) && !inAny(mid, blockers)) break;
      w *= .5;
    }
    let h = cfg.minH + cfg.hRange * (.22 + .78 * n1(arc * 1.45 + salt * 3.1 + seed * 9, seed * 13 + salt));
    if (field) h *= .86 + .30 * Math.min(1, fieldS);
    // material of the cell starting here
    const selH = h2(Math.floor(arc / .135) + salt * 7.3, seed * 31 + salt);
    const fine = h2(arc * 17.1 + salt, seed * 19 + salt);
    const exposedP = cfg.exposed + (field ? .26 * Math.min(1, fieldS) : 0);
    const base = selH < exposedP ? pick(cfg.exposedPal, fine) : pick(palette, fine);
    const top = shade(base, .86 + .22 * fine);
    pre.push({ p, out, arc, w, h, top, outer: [p[0] + out[0] * w, p[1] + out[1] * w] });
  }
  // close the ribbon round the ring
  const count = pre.length;
  for (let i = 0; i < count; i++) {
    const a = pre[i], b = pre[(i + 1) % count];
    if (a.w < .001 || b.w < .001 || !chordSeen(a.p, b.p, opts, oi, side)) continue;
    const hiA = mapFace(a.p, a.h), hiB = mapFace(b.p, b.h);
    const hoA = mapFace(a.outer, a.h), hoB = mapFace(b.outer, b.h);
    const fiA = mapFace(a.p, 0), fiB = mapFace(b.p, 0);
    const foA = mapFace(a.outer, 0), foB = mapFace(b.outer, 0);
    const cA = a.top, cB = b.top, cOA = shade(a.top, 1.08), cOB = shade(b.top, 1.08);
    // top face
    B.quad4(hiA, hiB, hoB, hoA, cA, cB, cOB, cOA, faceN);
    // inner edge (thickness of the layer: visible next to the hole)
    const out2 = [a.out[0] + b.out[0], a.out[1] + b.out[1]];
    const inDir = faceDirWorld(fr, slab, -out2[0], -out2[1]);
    B.quad(hiA, fiA, fiB, hiB, shade(cfg.innerCol, .86 + .16 * a.h / .03), inDir);
    // outer ragged edge
    const outDir = faceDirWorld(fr, slab, out2[0], out2[1]);
    B.quad(hoA, foA, foB, hoB, shade(cfg.outerCol, .86 + .18 * a.h / .03), outDir);
  }
  return B.triangles - tris0;
}

// a piece laid along the outline from a to b
function chordSeen(a, b, opts, oi, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, ox = dy / len, oy = -dx / len;
  return [.1, .5, .9].every(t => opts._seen(oi, a[0] + dx * t, a[1] + dy * t, ox, oy, side));
}

// ---- multiscale face cracks ------------------------------------------------------------------
function buildFaceCracks(B, fr, vol, slab, side, ring, dom, blockers, seed, oi, cfg, opts) {
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const { edges, perim } = ringEdges(ring);
  if (!edges.length || perim < 1e-3) return 0;
  const rng = rngOf(Math.floor((seed * 99991 + oi * 101 + side * 17 + (slab ? 53 : 0)) * 1e6) >>> 0);
  const lift = LIFT.crack;
  const tris0 = B.triangles;
  const classes = [[.16, .045, .004], [.34, .07, .007], [.72, .11, .011]];
  const count = Math.max(2, Math.round(cfg.cracks * cfg.crackLen * clamp(perim / 5.5, .65, 1.4)));
  const pickEdge = () => edges[Math.min(edges.length - 1, Math.floor(rng() * edges.length))];
  let placed = 0, attempts = 0;
  while (placed < count && attempts < count * 5) {
    attempts++;
    const e = pickEdge();
    const t = .12 + .76 * rng();
    const p0 = [e.a[0] + e.dx * t, e.a[1] + e.dy * t];
    const cls = classes[placed % classes.length];
    const baseAngle = Math.atan2(e.oy, e.ox);
    const ang = baseAngle + (rng() - .5) * 1.15;
    const start = [p0[0] + Math.cos(ang) * .004, p0[1] + Math.sin(ang) * .004];
    if (!inDomain(start, dom) || inAny(start, blockers)) continue;
    const totalLen = cls[0] * clamp(perim / 5.5, .7, 1.5);
    const ok = walkCrack(B, start, ang, totalLen, cls[2], 0, mapFace, faceN, dom, blockers, rng, lift, cls[1]);
    if (ok) placed++;
  }
  return B.triangles - tris0;
}
function walkCrack(B, p, ang, len, width, depth, mapFace, faceN, dom, blockers, rng, lift, stepMax, limit = null) {
  let cur = p.slice(), a = ang, traveled = 0, segs = 0, drew = false;
  if (limit && !limit(cur)) return false;
  while (traveled < len && segs < 9) {
    const step = Math.min(len - traveled, stepMax * (.55 + rng() * .75));
    a += (rng() - .5) * .85;
    const nx = cur[0] + Math.cos(a) * step, ny = cur[1] + Math.sin(a) * step;
    if (!inDomain([nx, ny], dom) || inAny([nx, ny], blockers)) break;
    if (limit && !limit([nx, ny])) break;
    const w = Math.max(.0016, width * (1 - .62 * traveled / Math.max(len, 1e-3)));
    const px = -Math.sin(a), py = Math.cos(a);
    const q = [
      [cur[0] + px * w * .5, cur[1] + py * w * .5],
      [cur[0] - px * w * .5, cur[1] - py * w * .5],
      [nx - px * w * .38, ny - py * w * .38],
      [nx + px * w * .38, ny + py * w * .38],
    ];
    if (!q.every(pt => inDomain(pt, dom) && !inAny(pt, blockers))) break;
    const col = shade(CRACK, .82 + .35 * rng());
    if (!B.quad(mapFace(q[0], lift), mapFace(q[1], lift), mapFace(q[2], lift), mapFace(q[3], lift), col, faceN)) break;
    drew = true; cur = [nx, ny]; traveled += step; segs++;
    if (depth < 1 && traveled > len * .3 && rng() < .42) {
      walkCrack(B, cur, a + (rng() < .5 ? -1 : 1) * (.55 + rng() * .55), len * (.3 + rng() * .3), width * .62, depth + 1, mapFace, faceN, dom, blockers, rng, lift, stepMax * .8, limit);
    }
  }
  return drew;
}

// ---- attached partial bricks on wall faces ---------------------------------------------------
function buildFaceBricks(B, fr, vol, slab, side, ring, dom, blockers, seed, oi, opts) {
  if (slab) return 0;
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const { edges, perim } = ringEdges(ring);
  if (!edges.length || perim < 1e-3) return 0;
  const triCap = Math.floor(clamp(perim / 1.4, 2, 8));
  if (!triCap) return 0;
  const rng = rngOf(Math.floor((seed * 88867 + oi * 73 + side * 31 + 19) * 1e6) >>> 0);
  const tris0 = B.triangles;
  const concrete = surfConcrete(opts);
  let placed = 0;
  for (let attempts = 0; attempts < triCap * 12 && placed < triCap; attempts++) {
    if (B.remaining() < 10) break;          // one snapped brick = 2 front + 8 side triangles
    const e = edges[Math.floor(rng() * edges.length)];
    const t = .12 + .76 * rng();
    const p = [e.a[0] + e.dx * t, e.a[1] + e.dy * t];
    const dist = .035 + rng() * .085;
    const c = [p[0] + e.ox * dist, p[1] + e.oy * dist];
    const bw = .11 + rng() * .095, bh = .058 + rng() * .017;
    const depth = .016 + rng() * .014;
    const cut = bh * (.12 + .5 * rng());
    const hw = bw * .5, hh = bh * .5;
    const shape = [[-hw, -hh], [hw, -hh], [hw, hh - cut], [-hw, hh]];
    const corners = shape.map(([du, dv]) => [c[0] + du, c[1] + dv]);
    if (!corners.every(q => inDomain(q, dom, .006) && !inAny(q, blockers))) continue;
    const base = concrete && rng() < .35 ? pick(CONCRETE, rng()) : pick(BRICK, rng());
    const frontCol = shade(base, .86 + .22 * rng());
    const sideCol = shade(base, .68 + .16 * rng());
    const backLift = -.008, frontLift = depth;
    const frontPts = shape.map(([du, dv]) => mapFace([c[0] + du, c[1] + dv], frontLift));
    const backPts = shape.map(([du, dv]) => mapFace([c[0] + du, c[1] + dv], backLift));
    // front fan (convex trapezoid) facing out of the wall
    B.tri3(frontPts[0], frontPts[1], frontPts[2], frontCol, frontCol, frontCol, faceN);
    B.tri3(frontPts[0], frontPts[2], frontPts[3], shade(frontCol, .94), shade(frontCol, .94), shade(frontCol, .94), faceN);
    // sides join the proud face to the embedded back
    for (let k = 0; k < shape.length; k++) {
      const j = (k + 1) % shape.length;
      const ex = shape[j][0] - shape[k][0], ey = shape[j][1] - shape[k][1];
      const l = Math.hypot(ex, ey) || 1;
      const sideDesired = faceDirWorld(fr, false, ey / l, -ex / l);
      B.quad(frontPts[k], frontPts[j], backPts[j], backPts[k], sideCol, sideDesired);
    }
    placed++;
  }
  return B.triangles - tris0;
}

// ---- local damage field around holes (store grid + events) -----------------------------------
// Deterministic, wall-local surface damage: torn plaster/mortar patches, partially exposed bricks,
// tapered branching cracks, car abrasion streaks and localized explosion soot. Everything is read from
// the store's damage grid and event list at rebuild time; nothing is sampled per frame.
function ringDistance(p, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
    const t = clamp(((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / l2, 0, 1);
    const d = Math.hypot(p[0] - (a[0] + ex * t), p[1] - (a[1] + ey * t));
    if (d < best) best = d;
  }
  return best;
}
function farFromBlockers(p, blockers, margin) {
  if (!blockers || !blockers.length) return true;
  for (const r of blockers) {
    if (!r || r.length < 3 || outside(p, r, Math.max(0, margin))) continue;
    if (margin <= 0) { if (pointInPoly(p, r)) return false; continue; }
    if (pointInPoly(p, r) || ringDistance(p, r) < margin) return false;
  }
  return true;
}
function normalizeField(damage, slab) {
  if (!damage) return null;
  const src = damage.grid || damage.damage?.grid ? (damage.grid ? damage : damage.damage) : null;
  const g = src?.grid || (damage.dmg ? damage : null);
  if (!g || !g.dmg || !(g.nc > 0) || !(g.nr > 0) || !(g.du > 0) || !(g.dy > 0)) return null;
  let maxDmg = 0, cells = 0;
  for (let k = 0; k < g.dmg.length; k++) { const v = g.dmg[k]; if (v > maxDmg) maxDmg = v; if (v > .04) cells++; }
  const events = Array.isArray(src?.events) ? src.events : Array.isArray(damage.events) ? damage.events : [];
  let hasBlast = false, hasCrash = false;
  for (const ev of events) { if (!ev) continue; if (ev.blast) hasBlast = true; else hasCrash = true; }
  return {
    g, events, maxDmg, cells, hasBlast, hasCrash, slab: !!slab,
    u0: slab ? (Number.isFinite(g.ox) ? g.ox : 0) : (Number.isFinite(g.lo) ? g.lo : 0),
    v0: slab ? (Number.isFinite(g.oz) ? g.oz : 0) : (Number.isFinite(g.Y0) ? g.Y0 : -1.52),
  };
}
function fieldSample(field, p, slab = field?.slab) {
  if (!field) return { dmg: 0, gone: 0 };
  const g = field.g, gx = (p[0] - field.u0) / g.du - .5, gy = (p[1] - field.v0) / g.dy - .5;
  const i0 = Math.floor(gx), j0 = Math.floor(gy);
  if (i0 < -1 || j0 < -1 || i0 >= g.nc || j0 >= g.nr) return { dmg: 0, gone: 0 };
  const fx = clamp(gx - i0, 0, 1), fy = clamp(gy - j0, 0, 1);
  const row = j => j * g.nc;
  const val = (i, j) => (i < 0 || j < 0 || i >= g.nc || j >= g.nr) ? 0 : (g.dmg[row(j) + i] || 0);
  const dmg = (val(i0, j0) * (1 - fx) + val(i0 + 1, j0) * fx) * (1 - fy)
    + (val(i0, j0 + 1) * (1 - fx) + val(i0 + 1, j0 + 1) * fx) * fy;
  const ni = Math.max(0, Math.min(g.nc - 1, Math.floor((p[0] - field.u0) / g.du)));
  const nj = Math.max(0, Math.min(g.nr - 1, Math.floor((p[1] - field.v0) / g.dy)));
  const gone = g.gone ? (g.gone[row(nj) + ni] || 0) : 0;
  return { dmg, gone };
}
function eventSides(field, fr, slab) {
  const out = { crash0: false, crash1: false, blast0: false, blast1: false };
  let any = false;
  for (const ev of field?.events || []) {
    if (!ev) continue;
    const d = ev.dir;
    const dot = !d ? 0 : slab ? (d.y || 0) : ((d.x || 0) * fr.nx + (d.z || 0) * fr.nz);
    const side = dot > .05 ? 1 : 0;
    any = true;
    if (ev.blast) { if (side === 0) out.blast0 = true; else out.blast1 = true; }
    else { if (side === 0) out.crash0 = true; else out.crash1 = true; }
  }
  if (!any) out.crash0 = true;
  return out;
}
function fieldHotCells(field, minDmg, dom, blockers, margin, seed, salt, slab) {
  const g = field.g, out = [];
  for (let j = 0; j < g.nr; j++) for (let i = 0; i < g.nc; i++) {
    const k = j * g.nc + i, dmg = g.dmg[k];
    if (!(dmg >= minDmg)) continue;
    if (g.gone && g.gone[k] === 2) continue;                    // inside a real opening
    const p = [field.u0 + (i + .5) * g.du, field.v0 + (j + .5) * g.dy];
    if (!inDomain(p, dom, .008)) continue;
    if (margin > 0 && !farFromBlockers(p, blockers, margin)) continue;
    if (fieldSample(field, p, slab).dmg < minDmg * .55) continue;
    const key = dmg * (.72 + .56 * h2(i * 1.73 + salt * 11.1 + seed * 7.3, j * 2.17 + salt * 3.7 + seed * 5.9));
    out.push({ p, dmg, key, i, j });
  }
  out.sort((a, b) => b.key - a.key || b.dmg - a.dmg || a.j - b.j || a.i - b.i);
  return out;
}
function pickSpaced(cands, maxN, spacing) {
  const out = [], s2 = spacing * spacing;
  for (const c of cands) {
    let ok = true;
    for (const o of out) { const dx = c.p[0] - o.p[0], dy = c.p[1] - o.p[1]; if (dx * dx + dy * dy < s2) { ok = false; break; } }
    if (ok) { out.push(c); if (out.length >= maxN) break; }
  }
  return out;
}

// Torn plaster / mortar / exposed masonry patches following the cumulative damage field.
function buildFieldPatches(B, fr, vol, slab, side, field, dom, blockers, seed, salt, opts, margin, stats, maxPatches = 7) {
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const tris0 = B.triangles;
  const thresh = Math.max(.055, Math.min(.15, field.maxDmg * .10));
  const maxN = clamp(1 + Math.round(field.maxDmg * 5), 1, maxPatches);
  const anchors = pickSpaced(fieldHotCells(field, thresh, dom, blockers, margin, seed, salt, slab), maxN, .13);
  if (!anchors.length) return 0;
  const exposedPal = slab ? [...CONCRETE, ...STONE, ...MORTAR] : [...MORTAR, ...BRICK, ...CONCRETE];
  const basePal = slab ? [...CONCRETE, ...STONE] : [...PLASTER, ...MORTAR];
  let patchIndex = 0;
  for (const a of anchors) {
    if (B.remaining() < 6) break;
    const h0 = h2(a.i * 3.1 + salt, a.j * 4.7 + seed * 13);
    const sev = clamp((a.dmg - .05) / 1.0, 0, 1);
    const rBase = (.034 + .105 * Math.sqrt(sev)) * (.72 + .56 * h0);
    const nV = 7 + Math.floor(h2(a.i * 1.9 + salt, a.j * 1.7 + seed * 3) * 4);
    const phase = h2(a.i * 2.3 + salt, a.j * 1.1 + seed * 5) * 6.283185;
    let ring = null;
    for (let attempt = 0; attempt < 3 && !ring; attempt++) {
      const rr = rBase * (1 - attempt * .24);
      const pts = [];
      let ok = true;
      for (let k = 0; k < nV; k++) {
        const ang = phase + k / nV * 6.283185 + (h2(a.i * 2.3 + k * 1.7 + salt, a.j * 1.9 + seed * 7) - .5) * (6.283185 / nV) * .85;
        const rad = rr * (.70 + .52 * h2(a.i * 5.1 + k * 2.3 + salt, a.j * 3.3 + seed * 11));
        const q = [a.p[0] + Math.cos(ang) * rad, a.p[1] + Math.sin(ang) * rad];
        if (!inDomain(q, dom, .012) || !farFromBlockers(q, blockers, margin) || fieldSample(field, q, slab).dmg < thresh * .35) { ok = false; break; }
        pts.push(q);
      }
      if (ok) ring = pts;
    }
    if (!ring) continue;
    const exposed = a.dmg > .26 || fieldSample(field, a.p, slab).gone === 1;
    const hcol = h2(a.i * 7.1 + salt + patchIndex * 1.9, a.j * 5.3 + seed * 17);
    const base = exposed && hcol < .64 ? pick(exposedPal, hcol * 1.53) : pick(basePal, hcol);
    const lift = LIFT.patch + (patchIndex % 3) * STEP;
    const cp = mapFace(a.p, lift);
    const cCenter = shade(base, .90 + .16 * h2(a.i + 4.1, a.j + 8.3 + seed * 2));
    for (let k = 0; k < ring.length; k++) {
      if (B.remaining() < 1) break;
      const pA = ring[k], pB = ring[(k + 1) % ring.length];
      const cA = shade(base, .76 + .22 * h2(k * 1.3 + a.i, side * 7 + patchIndex * 3 + seed * 5));
      const cB = shade(base, .76 + .22 * h2((k + 1) * 1.3 + a.i, side * 7 + patchIndex * 3 + seed * 5));
      B.tri3(cp, mapFace(pA, lift), mapFace(pB, lift), cCenter, cA, cB, faceN);
    }
    // partially exposed bricks inside stronger spalls, aligned with the wall courses
    if (!slab && a.dmg >= .24 && stats) {
      const count = clamp(Math.round((a.dmg - .14) * 1.4), 1, 2);
      for (let bi = 0; bi < count; bi++) {
        if (B.remaining() < 10) break;
        const ang = h2(a.i * 4.1 + bi * 2.7 + salt, a.j * 3.3 + seed * 9) * 6.283185;
        const rad = rBase * (.15 + .45 * h2(a.i + bi * 1.1, a.j + seed * 3));
        const c = [a.p[0] + Math.cos(ang) * rad, a.p[1] + Math.sin(ang) * rad];
        const bw = .115 + .10 * h2(a.i * 1.7 + bi + salt, a.j * 2.9 + seed * 13);
        const bh = .052 + .020 * h2(a.i * 2.3 + bi * 3 + salt, a.j * 1.7 + seed * 7);
        const depth = .014 + .014 * h2(a.i + bi * 5 + salt, a.j + seed * 11);
        const cut = bh * (.10 + .52 * h2(a.i * 3.1 + bi, a.j * 4.1 + salt));
        const hw = bw * .5, hh = bh * .5;
        const shape = [[-hw, -hh], [hw, -hh], [hw, hh - cut], [-hw, hh]];
        const corners = shape.map(([du, dv]) => [c[0] + du, c[1] + dv]);
        if (!corners.every(q => inDomain(q, dom, .008) && farFromBlockers(q, blockers, margin) && fieldSample(field, q, slab).dmg >= .16)) continue;
        if (fieldSample(field, c, slab).dmg < .20) continue;
        const brickCol = opts?.concrete && h2(a.i + bi * 2.1, seed * 3 + salt) < .28 ? pick(CONCRETE, h2(a.i * 5 + bi, a.j + seed)) : pick(BRICK, h2(a.i * 5 + bi, a.j + seed));
        const frontCol = shade(brickCol, .84 + .22 * h2(a.i * 2 + bi, a.j * 3 + seed * 7));
        const sideCol = shade(brickCol, .68 + .16 * h2(a.i * 3 + bi, a.j * 5 + seed * 3));
        const backLift = lift, frontLift = depth;
        const frontPts = shape.map(([du, dv]) => mapFace([c[0] + du, c[1] + dv], frontLift));
        const backPts = shape.map(([du, dv]) => mapFace([c[0] + du, c[1] + dv], backLift));
        const tb = B.triangles;
        B.tri3(frontPts[0], frontPts[1], frontPts[2], frontCol, frontCol, frontCol, faceN);
        B.tri3(frontPts[0], frontPts[2], frontPts[3], shade(frontCol, .94), shade(frontCol, .94), shade(frontCol, .94), faceN);
        for (let k = 0; k < shape.length; k++) {
          const j = (k + 1) % shape.length;
          const ex = shape[j][0] - shape[k][0], ey = shape[j][1] - shape[k][1], l = Math.hypot(ex, ey) || 1;
          const sideDesired = faceDirWorld(fr, slab, ey / l, -ex / l);
          B.quad(frontPts[k], frontPts[j], backPts[j], backPts[k], sideCol, sideDesired);
        }
        stats.brickTris += B.triangles - tb;
      }
    }
    patchIndex++;
  }
  const added = B.triangles - tris0;
  if (stats) stats.patchTris = (stats.patchTris || 0) + added;
  return added;
}

// Tapered, branching cracks spawned inside the damaged field (never outside it or over openings).
function buildFieldCracks(B, fr, vol, slab, side, field, dom, blockers, seed, salt, opts, margin, maxCracks = 7) {
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const tris0 = B.triangles;
  const cMin = Math.max(.03, Math.min(.16, field.maxDmg * .22));
  const maxN = clamp(1 + Math.round(field.maxDmg * 5), 1, maxCracks);
  const anchors = pickSpaced(fieldHotCells(field, cMin * 1.1, dom, blockers, margin, seed, salt, slab), maxN, .105);
  if (!anchors.length) return 0;
  const lift = LIFT.fieldCrack;
  const baseW = clamp(.0022 + .0042 * Math.min(1.3, field.maxDmg), .0022, .0084);
  let idx = 0;
  for (const a of anchors) {
    if (B.remaining() < 4) break;
    const h = k => h2(a.i * 3.7 + idx * 2.3 + k * 1.9 + salt, a.j * 4.1 + seed * 11 + k);
    const len = (.10 + .22 * clamp(field.maxDmg, 0, 1.3)) * (.72 + .55 * h(1));
    const ang = h(2) * 6.283185;
    const width = baseW * (.72 + .5 * h(3));
    const rng = rngOf(Math.floor((seed * 77773 + a.i * 131 + a.j * 977 + salt * 59 + side * 17) * 1000) >>> 0);
    const limit = p => inDomain(p, dom, .006) && farFromBlockers(p, blockers, margin) && fieldSample(field, p, slab).dmg >= cMin * .82;
    walkCrack(B, a.p, ang, len, width, 0, mapFace, faceN, dom, blockers, rng, lift, .045, limit);
    idx++;
  }
  return B.triangles - tris0;
}

// Rubbed plaster / brick-dust abrasion streaks left by a vehicle contact.
function buildAbrasion(B, fr, vol, slab, side, field, dom, blockers, seed, salt, opts, margin) {
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const tris0 = B.triangles;
  const aMin = Math.max(.028, Math.min(.09, field.maxDmg * .12));
  const maxN = clamp(2 + Math.round(field.maxDmg * 3), 2, 6);
  const anchors = pickSpaced(fieldHotCells(field, aMin, dom, blockers, margin, seed, salt, slab), maxN, .12);
  if (!anchors.length) return 0;
  // direction of the scrape on the face: tangential part of the incoming car velocity, horizontal when nearly normal
  let du = 0, dv = 0, n = 0;
  for (const ev of field.events || []) {
    if (!ev || ev.blast || !ev.dir) continue;
    if (slab) { du += ev.dir.x || 0; dv += ev.dir.z || 0; } else { du += (ev.dir.x || 0) * fr.tx + (ev.dir.z || 0) * fr.tz; dv += ev.dir.y || 0; }
    n++;
  }
  let alen = Math.hypot(du, dv);
  if (n && alen > .16) { du /= alen; dv /= alen; } else { du = 1; dv = 0; }
  let idx = 0;
  for (const a of anchors) {
    if (B.remaining() < 4) break;
    const h = k => h2(a.i * 4.3 + idx * 1.7 + k * 2.3 + salt, a.j * 3.7 + seed * 13 + k);
    const streaks = 1 + Math.floor(h(1) * 3);
    for (let s = 0; s < streaks; s++) {
      if (B.remaining() < 2) break;
      const ang = Math.atan2(dv, du) + (h(2 + s) - .5) * .42;
      const ux = Math.cos(ang), uy = Math.sin(ang), vx = -uy, vy = ux;
      const off = (h(5 + s) - .5) * .14;
      const baseL = (.11 + .17 * clamp(field.maxDmg, 0, 1.3)) * (.65 + .55 * h(8 + s));
      const w = (.014 + .026 * h(11 + s)) * (1 - .22 * s / Math.max(1, streaks));
      const edgeMargin = margin * .62;
      const lift = LIFT.scrape + ((idx + s) % 3) * STEP;
      const tone = h(16 + s), col = pick(SCRAPE, tone);
      const colA = shade(col, .86 + .20 * h(20 + s)), colB = shade(col, .94 + .16 * h(23 + s));
      let drawn = false;
      for (let attempt = 0; attempt < 9 && !drawn; attempt++) {
        const shrink = [1, .64, .40][attempt % 3];
        const shiftK = [0, .5, -.5][Math.floor(attempt / 3)];
        const L = baseL * shrink;
        // keep the streak on free damaged wall: centered, then starting at the anchor in either direction
        const startU = shiftK === 0 ? -L * .5 : shiftK > 0 ? 0 : -L;
        const scx = a.p[0] + vx * off * shrink + ux * (startU + L * .5), scy = a.p[1] + vy * off * shrink + uy * (startU + L * .5);
        const p0 = [scx - ux * L * .5, scy - uy * L * .5], p1 = [scx + ux * L * .5, scy + uy * L * .5];
        const c00 = [p0[0] - vx * w * shrink * .5, p0[1] - vy * w * shrink * .5], c01 = [p0[0] + vx * w * shrink * .5, p0[1] + vy * w * shrink * .5];
        const c10 = [p1[0] - vx * w * shrink * .5, p1[1] - vy * w * shrink * .5], c11 = [p1[0] + vx * w * shrink * .5, p1[1] + vy * w * shrink * .5];
        const corners = [c00, c01, c11, c10];
        if (!corners.every(q => inDomain(q, dom, .006) && farFromBlockers(q, blockers, edgeMargin) && fieldSample(field, q, slab).dmg >= aMin * .15)) continue;
        if (fieldSample(field, [scx, scy], slab).dmg < aMin * .25) continue;
        B.quad4(mapFace(c00, lift), mapFace(c01, lift), mapFace(c11, lift), mapFace(c10, lift), colA, colB, colB, colA, faceN);
        drawn = true;
      }
    }
    idx++;
  }
  return B.triangles - tris0;
}

// Localized explosion soot ribbon just outside the torn lip (irregular width, bounded to the wall face).
function buildScorchRibbon(B, fr, vol, slab, side, ring, dom, blockers, seed, salt, oi, opts, margin) {
  if (!ring || ring.length < 3) return 0;
  const { samples } = sampleRingWithOutward(ring);
  if (samples.length < 3) return 0;
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const tris0 = B.triangles;
  const lift = LIFT.ribbon;
  const baseW = (slab ? .15 : side === 0 ? .20 : .13) * (1 + .25 * Math.min(1.2, Math.max(0, fieldMaxHint(opts))));
  const pre = [];
  for (const sm of samples) {
    const p = sm.p, out = sm.out, arc = sm.arc;
    const innerOff = margin * (.86 + .38 * n1(arc * .63 + salt * 2.3 + seed * 5, seed * 17 + oi));
    const pI = [p[0] + out[0] * innerOff, p[1] + out[1] * innerOff];
    if (!inDomain(pI, dom, .008) || !farFromBlockers(pI, blockers, .012)) { pre.push(null); continue; }
    let w = baseW * (.40 + .95 * n1(arc * 1.17 + salt * 3.1 + seed * 9, seed * 7 + oi * 3.3 + salt));
    const room = maxOutWidth(pI, out, dom) * .86;
    w = Math.min(w, room);
    let pO = null;
    for (let tries = 0; tries < 4 && w > .015; tries++) {
      const q = [pI[0] + out[0] * w, pI[1] + out[1] * w];
      if (inDomain(q, dom, .008) && farFromBlockers(q, blockers, .012)) { pO = q; break; }
      w *= .55;
    }
    if (!pO) { pre.push(null); continue; }
    pre.push({ pI, pO, arc, w });
  }
  for (let i = 0; i < pre.length; i++) {
    if (B.remaining() < 2) break;
    const a = pre[i], b = pre[(i + 1) % pre.length];
    if (!a || !b || !inDomain([(a.pI[0] + b.pI[0]) / 2, (a.pI[1] + b.pI[1]) / 2], dom)
      || !inDomain([(a.pO[0] + b.pO[0]) / 2, (a.pO[1] + b.pO[1]) / 2], dom)) continue;
    const hi = .42 * n1(a.arc * 2.3 + seed * 7 + salt, seed * 13 + oi);
    const ho = .62 * n1(b.arc * 2.1 + seed * 11 + salt * 2, seed * 17 + oi);
    const cInnerA = shade(pick(SCORCH, hi), .86 + .22 * n1(a.arc * 5.1 + salt, seed * 3));
    const cInnerB = shade(pick(SCORCH, ho), .86 + .22 * n1(b.arc * 5.1 + salt, seed * 3));
    const cOuterA = shade(pick(SCORCH, .58 + .34 * ho), .92 + .16 * n1(a.arc * 3.7 + seed, salt * 5));
    const cOuterB = shade(pick(SCORCH, .58 + .34 * hi), .92 + .16 * n1(b.arc * 3.7 + seed, salt * 5));
    B.quad4(mapFace(a.pI, lift), mapFace(b.pI, lift), mapFace(b.pO, lift), mapFace(a.pO, lift),
      cInnerA, cInnerB, cOuterB, cOuterA, faceN);
  }
  return B.triangles - tris0;
}
function fieldMaxHint(opts) {
  const f = opts?._field; return f ? Math.min(1.2, f.maxDmg * .55) : 0;
}
// Soot patches on damaged cells (partial blast marks and extra spots around a blast opening).
function buildScorchPatches(B, fr, vol, slab, side, field, dom, blockers, seed, salt, opts, margin, maxPatches = 5) {
  const mapFace = faceMap(fr, vol, slab, side);
  const { n: faceN } = faceNormalAndDir(fr, vol, slab, side);
  const tris0 = B.triangles;
  const thresh = Math.max(.06, Math.min(.18, field.maxDmg * .12));
  const maxN = clamp(1 + Math.round(field.maxDmg * 4), 1, maxPatches);
  const anchors = pickSpaced(fieldHotCells(field, thresh, dom, blockers, margin, seed, salt, slab), maxN, .14);
  if (!anchors.length) return 0;
  let idx = 0;
  for (const a of anchors) {
    if (B.remaining() < 6) break;
    const h0 = h2(a.i * 2.9 + salt + idx * 1.3, a.j * 4.3 + seed * 7);
    const sev = clamp((a.dmg - .06) / 1.1, 0, 1);
    const rBase = (.07 + .18 * Math.sqrt(sev)) * (.70 + .6 * h0);
    const nV = 7 + Math.floor(h2(a.i * 2.1 + salt, a.j * 1.3 + seed * 3) * 4);
    const phase = h2(a.i * 1.7 + salt, a.j * 1.9 + seed * 5) * 6.283185;
    let ring = null;
    for (let attempt = 0; attempt < 3 && !ring; attempt++) {
      const rr = rBase * (1 - attempt * .25), pts = [];
      let ok = true;
      for (let k = 0; k < nV; k++) {
        const ang = phase + k / nV * 6.283185 + (h2(a.i * 2.9 + k * 1.3 + salt, a.j * 1.7 + seed * 9) - .5) * (6.283185 / nV) * .9;
        const rad = rr * (.68 + .55 * h2(a.i * 4.7 + k * 2.1 + salt, a.j * 3.1 + seed * 13));
        const q = [a.p[0] + Math.cos(ang) * rad, a.p[1] + Math.sin(ang) * rad];
        if (!inDomain(q, dom, .01) || !farFromBlockers(q, blockers, margin) || fieldSample(field, q, slab).dmg < thresh * .45) { ok = false; break; }
        pts.push(q);
      }
      if (ok) ring = pts;
    }
    if (!ring) continue;
    const lift = LIFT.soot + (idx % 3) * STEP;
    const cp = mapFace(a.p, lift);
    const hcol = h2(a.i * 5.3 + salt, a.j * 3.9 + seed * 11);
    const cCenter = shade(pick(SCORCH, hcol * .45), .92 + .14 * hcol);
    for (let k = 0; k < ring.length; k++) {
      if (B.remaining() < 1) break;
      const cA = shade(pick(SCORCH, .25 + .68 * h2(k * 1.7 + a.i + salt, a.j + seed * 5)), .92 + .18 * h2(k + a.i, seed * 3 + salt));
      const cB = shade(pick(SCORCH, .25 + .68 * h2((k + 1) * 1.7 + a.i + salt, a.j + seed * 5)), .92 + .18 * h2(k + 1 + a.i, seed * 3 + salt));
      B.tri3(cp, mapFace(ring[k], lift), mapFace(ring[(k + 1) % ring.length], lift), cCenter, cA, cB, faceN);
    }
    idx++;
  }
  return B.triangles - tris0;
}

// ---- options / orchestration -----------------------------------------------------------------
function surfConcrete(opts) {
  if (opts && opts.concrete != null) return !!opts.concrete;
  return false;
}

function wallIsConcrete(surf, seed) {
  const m = surf?.meta?.rimMaterial || surf?.meta?.material;
  if (m === 'concrete' || m === 'cemento') return true;
  if (m === 'brick' || m === 'mattoni') return false;
  return h2(seed * .0171, 5.3) > .68;
}

// The builds come as generators too (the ...Steps): a pause after each opening and each kind of detail, so that a wall
// hit many times is not reshaped in one frame. The plain forms make the same thing in one go.
const drain = steps => { let step; do step = steps.next(); while (!step.done); return step.value; };
export const buildRim = (...a) => drain(buildRimSteps(...a));
export function* buildRimSteps(surf, openings, slabIn = false, volIn = null, opts = {}) {
  if (!surf) return null;
  const slab = !!(slabIn || surf.isSlab);
  const list = Array.isArray(openings) ? openings : (openings?.openings || []);
  const through = list.filter(o => o && (slab || o.through !== false));
  if (!through.length) return null;
  const seedInt = surfaceSeed(surf);
  const seed = (seedInt % 1000000) / 1000000;
  const fr = frameOf(surf, slab);
  const vol = slab ? null : wallVolume(surf, volIn);
  const concrete = !slab && wallIsConcrete(surf, seed);
  const field = normalizeField(opts?.damage, slab);
  const fieldSides = field ? eventSides(field, fr, slab) : null;
  const maxTriangles = Math.max(32, opts.maxTriangles != null ? Math.floor(+opts.maxTriangles) : 32000);
  // sanitise every opening once; blockers are kept per face so shifted exits do not reject work
  const prepared = [], frontBlockers = [], backBlockers = [];
  const dom = domainOf(surf, fr, slab, opts.solid);
  const voids = voidsOf(list, slab);
  const seen = (own, x, y, ox, oy, face) => edgeSeen(dom, voids, own, x, y, ox, oy, face);
  // the visible parts of every side of every outline, seen half way through the thickness
  const countEdges = (contours, own, mids) => {
    let n = 0;
    contours.forEach((ct, c) => {
      const mid = mids[c];
      ct.spans = mid.map((a, i) => {
        const b = mid[(i + 1) % mid.length], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
        if (len < 1e-4) return [];
        const spans = visibleSpans(len, s => seen(own, a[0] + dx * s, a[1] + dy * s, dy / len, -dx / len, 2));
        if (spans.length) n++;
        return spans;
      });
    });
    return n;
  };
  for (let own = 0; own < voids.length; own++) {
    const { opening: o, contours, mid } = voids[own];
    if (!through.includes(o)) continue;
    const outer = contours.find(c => !c.hole) || contours[0];
    const frontB = outer.front, backB = outer.back;
    frontBlockers.push(frontB); backBlockers.push(backB);
    prepared.push({ own, contours, frontB, backB, edges: countEdges(contours, own, mid) });
    yield;
  }
  if (!prepared.length) return null;
  const callOpts = { concrete, _field: field, _slab: slab, _seen: (oi, x, y, ox, oy, face) => seen(prepared[oi].own, x, y, ox, oy, face) };

  // Phase 1: structural coverage of every contour of every opening, before any decorative detail.
  // Full layered reveal when it fits; otherwise a medium (layered cross-section, no joints) or a
  // minimal coloured side wall (2 triangles per contour edge, equivalent to legacy buildCore).
  // Coverage always wins over the detail budget: no opening is ever left uncovered or truncated.
  const buildReveals = function* (level, abortAt) {
    const pieces = []; let total = 0;
    for (let oi = 0; oi < prepared.length; oi++) {
      const b = createBuilder(1e9);
      const item = prepared[oi];
      for (let ci = 0; ci < item.contours.length; ci++) {
        const ct = item.contours[ci];
        if (slab) buildSlabReveal(b, fr, ct, seed, oi, ci * 1.37, callOpts, level);
        else buildWallReveal(b, fr, vol, ct, seed, oi, ci * 1.37, callOpts, level);
      }
      total += b.triangles;
      pieces.push(b);
      yield;
      if (abortAt != null && total > abortAt) return null;
    }
    return { pieces, total };
  };
  let chosen = null;
  for (const level of [2, 1, 0]) {
    const res = yield* buildReveals(level, level === 0 ? null : maxTriangles);
    if (!res) continue;
    if (level === 0 || res.total <= maxTriangles) { chosen = { level, pieces: res.pieces, total: res.total }; break; }
  }
  if (!chosen || !chosen.total) return null;
  const structuralTotal = chosen.total;
  const detailBudget = Math.max(0, maxTriangles - structuralTotal);
  const B = createBuilder(structuralTotal + detailBudget);
  for (const piece of chosen.pieces) B.append(piece);
  const stats = {
    openings: prepared.length, revealTris: structuralTotal, detailTris: 0, lipTris: 0, crackTris: 0, brickTris: 0,
    patchTris: 0, abrasionTris: 0, scorchTris: 0, damageTris: 0,
    revealLevel: chosen.level, budget: maxTriangles, structuralTris: structuralTotal, detailBudget, perOpening: [],
  };

  // Phase 2: decorative details (face lips, cracks, partial bricks) shared fairly between openings.
  const addLip = (det, side, ring, cfg, blockers) => {
    if (det.remaining() < 18) return 0;
    const lb = createBuilder(1e9);
    if (slab) buildFaceLip(lb, fr, vol, true, side, ring, dom, blockers, seed, oiCur, cfg, callOpts);
    else buildFaceLip(lb, fr, vol, false, side, ring, dom, blockers, seed, oiCur, cfg, callOpts);
    if (!lb.triangles || lb.triangles > det.remaining()) return 0;
    det.append(lb);
    return lb.triangles;
  };
  let oiCur = 0;
  let remainingDetail = detailBudget;
  for (let oi = 0; oi < prepared.length; oi++) {
    oiCur = oi;
    const item = prepared[oi];
    const share = Math.floor(remainingDetail / (prepared.length - oi));
    const det = createBuilder(Math.max(0, share));
    const outer = item.contours.find(c => !c.hole) || item.contours[0];
    if (share > 0) {
      if (slab) {
        stats.lipTris += addLip(det, 0, outer.front, LIP_CFG.slabTop, frontBlockers);
        let t0 = det.triangles;
        buildFaceCracks(det, fr, vol, true, 0, outer.front, dom, frontBlockers, seed, oi, LIP_CFG.slabTop, callOpts);
        stats.crackTris += det.triangles - t0;
        stats.lipTris += addLip(det, 1, outer.back, LIP_CFG.slabBottom, backBlockers);
        t0 = det.triangles;
        buildFaceCracks(det, fr, vol, true, 1, outer.back, dom, backBlockers, seed, oi, LIP_CFG.slabBottom, callOpts);
        stats.crackTris += det.triangles - t0;
      } else {
        // entry side (existing facade)
        stats.lipTris += addLip(det, 0, outer.front, LIP_CFG.wallFront, frontBlockers);
        let t0 = det.triangles;
        buildFaceCracks(det, fr, vol, false, 0, outer.front, dom, frontBlockers, seed, oi, LIP_CFG.wallFront, callOpts);
        stats.crackTris += det.triangles - t0; t0 = det.triangles;
        buildFaceBricks(det, fr, vol, false, 0, outer.front, dom, frontBlockers, seed, oi, callOpts);
        stats.brickTris += det.triangles - t0;
        // exit side (room): different widths, palette, cracks and bricks
        stats.lipTris += addLip(det, 1, outer.back, LIP_CFG.wallBack, backBlockers);
        t0 = det.triangles;
        buildFaceCracks(det, fr, vol, false, 1, outer.back, dom, backBlockers, seed, oi, LIP_CFG.wallBack, callOpts);
        stats.crackTris += det.triangles - t0; t0 = det.triangles;
        buildFaceBricks(det, fr, vol, false, 1, outer.back, dom, backBlockers, seed, oi, callOpts);
        stats.brickTris += det.triangles - t0;
      }
      yield;
      // damage-field surface details (after structural coverage and base lips/cracks/bricks, inside the share)
      if (field) {
        const before = det.triangles;
        const m0 = slab ? .046 : .072, m1 = slab ? .042 : .050;
        for (const sd of [0, 1]) {
          if (det.remaining() < 3) break;
          const ring = sd === 0 ? outer.front : outer.back, blockers = sd === 0 ? frontBlockers : backBlockers;
          const margin = sd === 0 ? m0 : m1;
          let t1 = det.triangles;
          buildFieldPatches(det, fr, vol, slab, sd, field, dom, blockers, seed, oi * 3.1 + sd * 4.7 + 1.2, callOpts, margin, stats, 6);
          t1 = det.triangles;
          buildFieldCracks(det, fr, vol, slab, sd, field, dom, blockers, seed, oi * 5.3 + sd * 3.9 + 2.1, callOpts, margin, 5);
          stats.crackTris += det.triangles - t1; t1 = det.triangles;
          if (sd === 0 ? fieldSides.crash0 : fieldSides.crash1) {
            buildAbrasion(det, fr, vol, slab, sd, field, dom, blockers, seed, oi * 7.7 + sd * 5.1 + 3.3, callOpts, margin);
          }
          stats.abrasionTris += det.triangles - t1; t1 = det.triangles;
          if (sd === 0 ? fieldSides.blast0 : fieldSides.blast1) {
            buildScorchRibbon(det, fr, vol, slab, sd, ring, dom, blockers, seed, oi * 9.1 + sd * 3.7 + 4.4, oi, callOpts, margin);
            buildScorchPatches(det, fr, vol, slab, sd, field, dom, blockers, seed, oi * 2.9 + sd * 6.3 + 5.2, callOpts, margin, 4);
          }
          stats.scorchTris += det.triangles - t1;
          yield;
        }
        stats.damageTris += det.triangles - before;
      }
    }
    B.append(det);
    remainingDetail -= det.triangles;
    const revealTris = chosen.pieces[oi].triangles;
    stats.perOpening.push({ index: oi, edges: item.edges, revealTris, detailTris: det.triangles, triangles: revealTris + det.triangles });
  }
  stats.detailTris = B.triangles - structuralTotal;
  stats.triangles = B.triangles;
  if (!B.triangles) return null;
  return {
    positions: B.pos, normals: B.nor, colors: B.col,
    triangles: B.triangles, vertices: B.triangles * 3, openings: prepared.length,
    slab, concrete, seed: seedInt, stats,
  };
}

// Partial surface damage without a through hole (light marks, cracks, torn plaster, abrasion, soot):
// used by geometry rebuilds when the store grid has damage below GONE, so low/medium crashes are visible
// while the original mesh and collision stay untouched.
export const buildSurfaceDamage = (...a) => drain(buildSurfaceDamageSteps(...a));
export function* buildSurfaceDamageSteps(surf, damage, slabIn = false, volIn = null, opts = {}) {
  if (!surf) return null;
  const slab = !!(slabIn || surf.isSlab);
  const field = normalizeField(damage ?? opts.damage, slab);
  if (!field || field.maxDmg < .045) return null;
  const seedInt = surfaceSeed(surf), seed = (seedInt % 1000000) / 1000000;
  const fr = frameOf(surf, slab);
  const vol = slab ? null : wallVolume(surf, volIn);
  const concrete = !slab && wallIsConcrete(surf, seed);
  const dom = domainOf(surf, fr, slab, opts.solid);
  const maxTriangles = Math.max(32, opts.maxTriangles != null ? Math.floor(+opts.maxTriangles) : 6000);
  const B = createBuilder(maxTriangles);
  const sides = eventSides(field, fr, slab);
  const callOpts = { concrete, _field: field, _slab: slab };
  const stats = {
    partial: true, surfaceDamage: true, openings: 0, revealTris: 0, detailTris: 0, lipTris: 0, crackTris: 0, brickTris: 0,
    patchTris: 0, abrasionTris: 0, scorchTris: 0, damageTris: 0, triangles: 0, budget: maxTriangles,
  };
  const blockers = voidsOf(Array.isArray(damage?.openings) ? damage.openings : [], slab).flatMap(v => v.front.slice(0, 1));
  const sidesToBuild = [];
  if (sides.crash0 || sides.blast0) sidesToBuild.push(0);
  if (sides.crash1 || sides.blast1) sidesToBuild.push(1);
  if (!sidesToBuild.length) sidesToBuild.push(0);
  for (const sd of sidesToBuild) {
    if (B.remaining() < 3) break;
    const hasCrash = sd === 0 ? sides.crash0 : sides.crash1;
    const hasBlast = sd === 0 ? sides.blast0 : sides.blast1;
    const margin = .012;
    const before = B.triangles;
    buildFieldPatches(B, fr, vol, slab, sd, field, dom, blockers, seed, sd * 4.3 + 1.7, callOpts, margin, stats, 8);
    yield;
    let t1 = B.triangles;
    buildFieldCracks(B, fr, vol, slab, sd, field, dom, blockers, seed, sd * 7.1 + 2.9, callOpts, margin, 9);
    stats.crackTris += B.triangles - t1; t1 = B.triangles;
    if (hasCrash) buildAbrasion(B, fr, vol, slab, sd, field, dom, blockers, seed, sd * 5.7 + 3.1, callOpts, margin);
    stats.abrasionTris += B.triangles - t1; t1 = B.triangles;
    if (hasBlast) buildScorchPatches(B, fr, vol, slab, sd, field, dom, blockers, seed, sd * 6.3 + 5.5, callOpts, margin, 6);
    stats.scorchTris += B.triangles - t1;
    stats.damageTris += B.triangles - before;
    yield;
  }
  if (!B.triangles) return null;
  stats.detailTris = B.triangles;
  stats.triangles = B.triangles;
  return {
    positions: B.pos, normals: B.nor, colors: B.col,
    triangles: B.triangles, vertices: B.triangles * 3, openings: 0,
    slab, concrete, seed: seedInt, stats,
  };
}

export const surfaceDamageGeometry = (...a) => drain(surfaceDamageGeometrySteps(...a));
export function* surfaceDamageGeometrySteps(surf, damage, slabIn = false, volIn = null, opts = {}) {
  const dmg = yield* buildSurfaceDamageSteps(surf, damage, slabIn, volIn, opts);
  if (!dmg || !dmg.triangles) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(dmg.positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(dmg.normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(dmg.colors, 3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.surfaceDamage = { version: RIM_VERSION, partial: true, triangles: dmg.triangles, vertices: dmg.vertices, stats: dmg.stats };
  g.userData.rim = { ...g.userData.surfaceDamage, version: RIM_VERSION };
  return g;
}

export const rimGeometry = (...a) => drain(rimGeometrySteps(...a));
export function* rimGeometrySteps(surf, openings, slabIn = false, volIn = null, opts = {}) {
  const rim = yield* buildRimSteps(surf, openings, slabIn, volIn, opts);
  if (!rim || !rim.triangles) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rim.positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(rim.normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(rim.colors, 3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.rim = { version: RIM_VERSION, triangles: rim.triangles, vertices: rim.vertices, openings: rim.openings, slab: rim.slab, concrete: rim.concrete, stats: rim.stats };
  return g;
}
