// Unified spatial model for breached buildings (block C of "unified destructibility"):
// plans/floors/spaces generated deterministically from the real building footprint, shared slabs between
// storeys, shared wall surfaces with coincident doors, and the support / blocking queries used by movement,
// climbing and weapons. The damage store (lib/breach-store.js) owns all mutations: this module only asks
// it to register/update records through commit() and derives its collision groups through Geo.
//
// Public contract (createSpaces(ctx, store)):
//   spaces.ensure(surface, hit)              first damage on a surface: builds the deterministic plan of that floor
//   spaces.sync(ids)                         openings on a surface -> solid intervals/collision walls, projected to A/B copies
//   spaces.floor(x, z, y)                    highest intact support at (x,z) not over y + STEP (street fallback 0)
//   spaces.ledge(x, z, from, reach)          reachable ledge/slab top for parkour, undefined when none (no stale supports)
//   spaces.blocked(x0, y0, z0, x1, y1, z1)   does the segment cross masonry or an intact slab?
// Extra helpers used by the runtime and offline tests: openSlab(hit|slabId, polygon), trace(...), addOpening(op),
// addHole(slabId, polygon), dispose(), plans / slabs / surfaces accessors.

import { inPoly, STEP } from './geo.js';
import { heights } from './portico.js';
import { surfaceId as canonicalSurfaceId } from './breach-store.js';

export const SLAB = .22, ROOF = .35, MIN_SIDE = 1, ROOM_H = 3.15, INTERIOR = .18, MAX_OFFSET = .55;
const TARGET_W = 4.8, TARGET_D = 4.4, MAX_AREA = 19, MIN_AREA = 1.1, MAX_ROOMS = 28, CUT_MIN_SIDE = 1.9;

// ---- deterministic helpers -------------------------------------------------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const q = v => Math.round(v * 100) / 100;
export function hashString(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function rngFor(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const hashSeed = s => hashString(s);

// Canonical footprint id: every ring is quantised to the centimetre and normalised (direction and start point);
// never a Three.js UUID, so the same house gets the same ids in every session and after every reload.
function canonicalRing(ring) {
  const pts = []; for (const p of ring) { if (!p || p.length < 2) continue; const a = [q(p[0]), q(p[1])]; const last = pts[pts.length - 1]; if (!last || last[0] !== a[0] || last[1] !== a[1]) pts.push(a); }
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  if (pts.length < 3) return [];
  const variants = [];
  for (const dir of [1, -1]) {
    const seq = dir > 0 ? pts : pts.slice().reverse();
    let mi = 0; for (let i = 1; i < seq.length; i++) if (seq[i][0] < seq[mi][0] || (seq[i][0] === seq[mi][0] && seq[i][1] < seq[mi][1])) mi = i;
    const out = []; for (let i = 0; i < seq.length; i++) out.push(seq[(mi + i) % seq.length]);
    variants.push(out);
  }
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++) { if (a[i][0] !== b[i][0]) return a[i][0] - b[i][0]; if (a[i][1] !== b[i][1]) return a[i][1] - b[i][1]; } return 0; };
  variants.sort(cmp); return variants[0];
}
const buildingKeyCache = new WeakMap();
export function buildingId(b) {
  if (!b || !Array.isArray(b.p)) return 'bld0';
  if (buildingKeyCache.has(b)) return buildingKeyCache.get(b);
  const rings = b.p.map(canonicalRing).filter(r => r.length >= 3);
  const txt = rings.map(r => r.map(p => p.join(',')).join(';')).sort().join('|') + ':' + q(b.h ?? 8) + ':' + (b.k || '') + ':' + q(b.r ?? 0);
  const id = 'b' + hashString(txt).toString(36);
  buildingKeyCache.set(b, id); return id;
}

// ---- which buildings may own plans, slabs and rooms --------------------------
// Only dwellings are lived in. City gates, city walls, churches, towers and canopies are masonry: they break like anything
// else, with thick dark wall behind the hole (lib/breach-curated.js: sealed), and never get rooms, floors or furniture.
// The rule goes by the kind of building, so it holds for the ones added tomorrow. Synthetic stand-in footprints (orphan collisions) and
// triangle-only records without a building are never materialised as rooms.
export const MASONRY = new Set(['gate', 'wall', 'church', 'tower', 'roof']);
export const isMasonry = b => !!b && MASONRY.has(b.k);
export function isTowerBuilding(b) { return !!(b && b.k === 'tower'); }
export function eligibleBuilding(b) {
  if (!b || typeof b !== 'object') return false;
  if (b.synthetic || b._synthetic || b.tower) return false;
  if (isMasonry(b)) return false;
  if (!Array.isArray(b.p) || !b.p.length) return false;
  let valid = false;
  for (const ring of b.p) {
    if (!Array.isArray(ring) || ring.length < 3) continue;
    let area = 0, good = true;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      if (!Array.isArray(p) || !Array.isArray(q) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(q[0]) || !Number.isFinite(q[1])) { good = false; break; }
      area += p[0] * q[1] - q[0] * p[1];
    }
    if (good && Math.abs(area) > 1e-4) { valid = true; break; }
  }
  return valid;
}
const roleKey = role => ({ space: 's', wall: 'w', slab: 'l', opening: 'o', door: 'd', recess: 'r' }[role] || role || 'x');

// ---- jump and landing rules (pure, shared with lib/parkour.js and layers/controls.js) ----
// Why a jump request is accepted or refused; includes lift, rise, perched, vault, drop, driver, falling, support quota.
export function jumpReason(s) {
  const lift = +s.lift || 0, rise = +s.rise || 0, perched = !!s.perched, vault = !!s.vault, drop = !!s.drop, driver = s.driver || null, falling = +s.falling || 0;
  const support = Number.isFinite(s.support) ? s.support : null;
  const info = { lift, rise, perched, vault, drop, driver: driver ? (driver.kind || true) : null, seated: !!(driver?.seated || s.seated), falling, support, floor: s.floor ?? 0 };
  let reason = null;
  if (s.mode && s.mode !== 'walk') reason = 'mode';
  else if (falling) reason = 'falling';
  else if (driver && driver.kind && driver.kind !== 'walk') reason = 'driver';
  else if (driver?.seated || s.seated) reason = 'seated';
  else if (vault) reason = 'climbing';
  else if (drop) reason = 'dropkick';
  else if (rise > 0) reason = 'airborne';
  else if (!(Math.abs(lift) < .001 || (perched && rise <= 0) || (support !== null && Math.abs(lift - support) <= .06))) reason = 'air';
  return { ok: !reason, reason, ...info };
}
// Single landing rule: a descending walker reaching a valid support stops there, vertical speed zeroed, perched updated.
// A support that vanishes under the feet (hole opened) clears perched so the walker falls to the next support.
export function landOn(state, support, floor = 0) {
  if (!Number.isFinite(support)) return false;
  if (state.vault || state.drop) return false;
  if (state.perched && support < state.lift - .08 && state.rise <= 0) state.perched = false;
  if (state.rise <= 1e-4 && state.lift <= support + .03 && support >= -1e-4) {
    state.lift = Math.max(0, support);
    state.rise = 0;
    state.perched = state.lift > (floor || 0) + .04;
    return true;
  }
  return false;
}

// ---- polygon helpers (rings are lists of [x,z] / [u,y] points) ---------------
export function ringArea(r) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; }
const ringAbsArea = r => Math.abs(ringArea(r));
export function pointInRing(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export function pointInRings(x, y, rings) {
  if (!rings || !rings.length) return false;
  if (typeof rings[0][0] === 'number') return pointInRing(x, y, rings);
  if (!pointInRing(x, y, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(x, y, rings[i])) return false;
  return true;
}
export function polygonsHave(x, y, polys) {
  // polys: list of ring-sets (a building footprint) or a single ring-set
  if (!polys || !polys.length) return false;
  if (typeof polys[0][0][0] === 'number') {
    if (typeof polys[0][0] === 'number') return pointInRings(x, y, polys);
    return pointInRings(x, y, polys);
  }
  for (const p of polys) if (pointInRings(x, y, p)) return true;
  return false;
}
export function polygonArea(rings) {
  if (!rings || !rings.length) return 0;
  if (typeof rings[0][0] === 'number') return ringAbsArea(rings);
  let a = ringAbsArea(rings[0]); for (let i = 1; i < rings.length; i++) a -= ringAbsArea(rings[i]);
  return Math.max(0, a);
}
function clipRingHalf(ring, axis, val, keepLess) {
  const out = []; if (!ring.length) return out;
  const inside = p => keepLess ? p[axis] <= val + 1e-9 : p[axis] >= val - 1e-9;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i], ia = inside(a), ib = inside(b);
    if (ia !== ib) { const d = b[axis] - a[axis], t = d ? (val - a[axis]) / d : 0, k = 1 - t; out.push([a[0] * k + b[0] * t, a[1] * k + b[1] * t]); }
    if (ib) out.push([b[0], b[1]]);
  }
  return out;
}
// The part of a polygon ([outer, ...holes]) on one side of the line axis = val, as a list of polygons: a footprint with
// a courtyard or a notch falls apart into separate pieces. (Clipping ring by ring would join them along the line, across
// the air, and lay a room over the whole courtyard.)
export function clipPolygon(rings, axis, val, keepLess) {
  while (rings.some(r => r.some(p => Math.abs(p[axis] - val) < 1e-7))) val += 3e-7;      // no vertex ever on the line
  const inside = p => keepLess ? p[axis] < val : p[axis] > val, other = 1 - axis, sign = (axis === 0) === keepLess ? 1 : -1;
  const loops = [], whole = [], chains = [];
  for (let i = 0; i < rings.length; i++) {
    let r = rings[i]; if (r.length < 3) continue;
    if ((ringArea(r) > 0) !== (i === 0)) r = r.slice().reverse();      // outer one way, holes the other
    const n = r.length, out = r.findIndex(p => !inside(p));
    if (out < 0) { (i ? whole : loops).push(r.map(p => [p[0], p[1]])); continue; }
    let chain = null;
    for (let k = 1; k <= n; k++) {
      const a = r[(out + k - 1) % n], b = r[(out + k) % n], ia = inside(a), ib = inside(b);
      if (ia !== ib) {
        const t = (val - a[axis]) / (b[axis] - a[axis]), x = [0, 0]; x[axis] = val; x[other] = a[other] + (b[other] - a[other]) * t;
        if (ib) chain = { points: [x], at: x[other] * sign }; else { chain.points.push(x); chain.end = x[other] * sign; chains.push(chain); }
      }
      if (ib) chain.points.push([b[0], b[1]]);
    }
  }
  // along the line, with the inside on the left, every way out leads to the next way in
  const starts = chains.slice().sort((a, b) => a.at - b.at), done = new Set();
  for (const first of chains) {
    const loop = [];
    for (let c = first; c && !done.has(c); c = starts.find(q => q.at > c.end)) { done.add(c); loop.push(...c.points); }
    if (loop.length > 2) loops.push(loop);
  }
  const out = loops.filter(r => ringAbsArea(r) > 1e-4).map(r => [r]);
  for (const h of whole) { if (ringAbsArea(h) <= 1e-4) continue; const p = out.find(q => pointInRing(h[0][0], h[0][1], q[0])); if (p) p.push(h); }
  return out;
}
function ringsBBox(rings) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of rings[0] || []) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  return { x0, z0, x1, z1, w: x1 - x0, h: z1 - z0 };
}
function ringCentroid(ring) { let x = 0, z = 0; for (const p of ring) { x += p[0]; z += p[1]; } return [x / ring.length, z / ring.length]; }
function closeRing(r) { return r.length && (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1]) ? [...r, r[0]] : r; }

// Shared boundary segments between two ring-sets (used for doors and generated partitions).
export function sharedSegments(ringsA, ringsB) {
  const out = [], ea = edges(ringsA), eb = edges(ringsB);
  for (const a of ea) for (const b of eb) {
    const la = Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]); if (la < .05) continue;
    const ux = (a[1][0] - a[0][0]) / la, uz = (a[1][1] - a[0][1]) / la;
    const dx = b[1][0] - b[0][0], dz = b[1][1] - b[0][1], lb = Math.hypot(dx, dz); if (lb < .05) continue;
    const cross = Math.abs(ux * dz - uz * dx) / lb; if (cross > .03) continue;
    const off1 = Math.abs((b[0][0] - a[0][0]) * -uz + (b[0][1] - a[0][1]) * ux), off2 = Math.abs((b[1][0] - a[0][0]) * -uz + (b[1][1] - a[0][1]) * ux);
    if (off1 > .04 || off2 > .04) continue;
    const p0 = (b[0][0] - a[0][0]) * ux + (b[0][1] - a[0][1]) * uz, p1 = (b[1][0] - a[0][0]) * ux + (b[1][1] - a[0][1]) * uz;
    const s = Math.max(0, Math.min(p0, p1)), e = Math.min(la, Math.max(p0, p1)); if (e - s < .08) continue;
    const P = t => [a[0][0] + ux * t, a[0][1] + uz * t];
    out.push([P(s), P(e)]);
  }
  // merge collinear overlapping pieces
  out.sort((a, b) => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) - Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]));
  const merged = [];
  for (const seg of out) {
    let done = false;
    for (const m of merged) if (sameLine(m[0], m[1], seg[0], seg[1])) {
      // extend m if seg touches/overlaps it
      const l = Math.hypot(m[1][0] - m[0][0], m[1][1] - m[0][1]) || 1, ux = (m[1][0] - m[0][0]) / l, uz = (m[1][1] - m[0][1]) / l;
      let lo = 0, hi = l;
      const t = [seg[0], seg[1]].map(p => (p[0] - m[0][0]) * ux + (p[1] - m[0][1]) * uz), sl = Math.min(...t), sh = Math.max(...t);
      if (sh >= lo - .05 && sl <= hi + .05) { lo = Math.min(lo, sl); hi = Math.max(hi, sh); m[0] = [m[0][0] + ux * lo, m[0][1] + uz * lo]; m[1] = [m[0][0] + ux * (hi - lo), m[0][1] + uz * (hi - lo)]; done = true; break; }
    }
    if (!done) merged.push([seg[0].slice(), seg[1].slice()]);
  }
  return merged;
}
function edges(rings) {
  if (!rings || !rings.length) return [];
  const list = typeof rings[0][0] === 'number' ? [rings] : rings, out = [];
  for (const r of list) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (a[0] !== b[0] || a[1] !== b[1]) out.push([a, b]); }
  return out;
}
function sameLine(a, b, c, d) {
  const lab = Math.hypot(b[0] - a[0], b[1] - a[1]); if (lab < .05) return false;
  const ux = (b[0] - a[0]) / lab, uz = (b[1] - a[1]) / lab;
  const lcd = Math.hypot(d[0] - c[0], d[1] - c[1]); if (lcd < .05) return false;
  if (Math.abs(ux * (d[1] - c[1]) - uz * (d[0] - c[0])) / lcd > .03) return false;
  return Math.abs((c[0] - a[0]) * -uz + (c[1] - a[1]) * ux) < .04 && Math.abs((d[0] - a[0]) * -uz + (d[1] - a[1]) * ux) < .04;
}
// Rings in canonical form (centimetre quantised, direction/start normalised) so the plan never depends on the
// order a polygon happens to arrive in (surface copy, tile reload or the first breach that touched it).
function canonPoly(poly) {
  if (!Array.isArray(poly) || !poly.length) return [];
  const rings = typeof poly[0]?.[0] === 'number' ? [poly] : poly;
  const out = [];
  for (const r of rings) { const cr = canonicalRing(r); if (cr.length >= 3) out.push(cr); }
  return out;
}
function frameOf(b) {
  // principal axis: the longest outer edge, canonicalised by the canonical footprint (stable)
  const ring = (canonPoly(b.p)[0]) || []; let best = 0, ang = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l > best + 1e-6 || (Math.abs(l - best) <= 1e-6 && (c[0] - a[0]) < 0)) { best = l; ang = Math.atan2(c[1] - a[1], c[0] - a[0]); }
  }
  const cs = Math.cos(ang), sn = Math.sin(ang), c = ringCentroid(ring.length ? ring : [[0, 0]]);
  return { ox: c[0], oz: c[1], cs, sn, ang, toLocal: p => [(p[0] - c[0]) * cs + (p[1] - c[1]) * sn, -(p[0] - c[0]) * sn + (p[1] - c[1]) * cs], toWorld: p => [c[0] + p[0] * cs - p[1] * sn, c[1] + p[0] * sn + p[1] * cs] };
}

// ---- store adapter ---------------------------------------------------------
// The store may expose collections as arrays, Maps or iterables; mutations go through store.commit(change).
function collect(store, name) {
  if (!store) return [];
  const v = store[name];
  if (Array.isArray(v)) return v;
  if (v instanceof Map) return [...v.values()];
  if (v && typeof v.values === 'function' && !v.ensure) { try { return [...v.values()]; } catch { /* ignore */ } }
  if (v && typeof v === 'object' && typeof v.ensure !== 'function') { if (Array.isArray(v.list)) return v.list; }
  if (name === 'spaces') { for (const k of ['spaceRecords', 'spaceList', 'spaceItems']) if (Array.isArray(store[k])) return store[k]; }
  if (name === 'openings') return store.openingsList || [];
  if (name === 'slabs') return store.slabList || [];
  if (name === 'surfaces') return store.surfaceList || [];
  return [];
}
function commit(store, change) {
  if (!store) return false;
  if (typeof store.commit === 'function') return store.commit(change);
  // Minimal fallback for simple fixtures: still never called for real stores (they own commit).
  const one = c => {
    if (!c) return;
    if (c.type === 'opening') { (store.openings ||= []).push(c.opening); }
    else if (c.type === 'space') { (store.spaceList ||= []).push(c.space); }
    else if (c.type === 'slab') { (store.slabs ||= []).push(c.slab); }
    else if (c.type === 'surface' || c.type === 'surfaceUpdate') { (store.surfaces ||= []).push(c.surface); }
    else if (c.type === 'slabHole') { if (c.slab && Array.isArray(c.slab.holes)) c.slab.holes.push(c.polygon); }
    else if (c.type === 'surfaceSolids') { if (c.surface) c.surface.solids = c.solids; }
  };
  if (Array.isArray(change)) { change.forEach(one); return true; }
  one(change); return true;
}
function findById(store, name, id) {
  for (const x of collect(store, name)) if (x && x.id === id) return x;
  return null;
}

// ---- floor heights ---------------------------------------------------------
// Real slab/window quotes when the store or the building provides them; otherwise split the usable height in
// storeys close to ROOM_H (3.15 m), spreading the remainder so no tiny last storey ever appears.
function levelsFor(b, store, bid) {
  const h = Number.isFinite(b.h) && b.h > 2.2 ? b.h : 8;
  const usable = Math.max(2.2, h - ROOF);
  const explicit = [];
  for (const key of ['floorHeights', 'slabs', 'floors', 'levels', 'storeys']) {
    if (!Array.isArray(b[key])) continue;
    for (const v of b[key]) {
      const y = typeof v === 'number' ? v : v && (v.y1 ?? v.top ?? v.y);
      if (Number.isFinite(y) && y > .5 && y < h) explicit.push(y);
    }
  }
  for (const s of collect(store, 'slabs')) {
    if (!s || !Number.isFinite(s.y1)) continue;
    const owners = s.owners || [];
    const owns = owners.includes(bid) || owners.includes(b) || (s.building === b) || (s.owner === b);
    if (owns && s.y1 > .5 && s.y1 < h - .05) explicit.push(s.y1);
  }
  explicit.sort((a, c) => a - c);
  const bounds = [0];
  if (explicit.length) {
    for (const v of explicit) if (v - bounds[bounds.length - 1] > 1.2) bounds.push(v);
    if (usable - bounds[bounds.length - 1] < 2.1 && bounds.length > 1) bounds.pop();
  } else if (b.gf) {
    const T = heights(b).T;
    if (Number.isFinite(T) && T > 2.2 && usable - T >= 2.1) bounds.push(Math.min(T, usable - 2.1));
  }
  let remaining = usable - bounds[bounds.length - 1];
  if (remaining > .05) {
    let n = Math.max(1, Math.round(remaining / ROOM_H));
    let each = remaining / n;
    while (each < 2.35 && n > 1) { n--; each = remaining / n; }
    while (each > 4.25 && n < 8) { const m = n + 1; if (remaining / m >= 2.35) { n = m; each = remaining / m; } else break; }
    if (bounds.length === 1) {
      // no explicit ground height: all storeys (ground included) share the remainder evenly
      bounds.length = 0; bounds.push(0);
      for (let k = 1; k <= n; k++) bounds.push(usable * k / n);
    } else {
      const start = bounds[bounds.length - 1];
      for (let k = 1; k <= n; k++) bounds.push(start + each * k);
    }
  }
  if (!bounds.length) bounds.push(usable);
  if (bounds[bounds.length - 1] < usable - .05) bounds.push(usable);
  // storey y1 is the ceiling plane (the slab above); the last storey's ceiling is the roof slab bottom
  const out = [];
  for (let i = 0; i < bounds.length - 1; i++) out.push({ index: i, y0: bounds[i], y1: bounds[i + 1], ceiling: bounds[i + 1] });
  if (!out.length) out.push({ index: 0, y0: 0, y1: usable, ceiling: usable });
  return { boundaries: bounds, floors: out, usable, h };
}

// ---- footprint at a floor --------------------------------------------------
function footprintFor(b, floorIndex) {
  // Returns a list of polygons; every polygon is a ring-set [outer, ...holes] in world (x,z), canonical.
  if (floorIndex === 0 && b.gf && Array.isArray(b.gf.g) && b.gf.g.length) {
    const polys = b.gf.g.map(canonPoly).filter(p => p.length);
    if (polys.length) return polys;
  }
  return [canonPoly(b.p)];
}
function footprintHas(b, x, z) {
  if (b.gf && Array.isArray(b.gf.g)) for (const p of b.gf.g) if (pointInRings(x, z, p)) return true;
  if (b.p && inPoly(x, z, b.p)) return true;
  return false;
}

// ---- deterministic guillotine partition ------------------------------------
// True when a clipped piece has a wedge narrower than minW between a vertex and a non-adjacent edge: an oblique
// cut near a footprint corner otherwise makes a room that is a hair-thin sliver along the facade.
function pieceThin(rings, minW) {
  const outer = rings[0]; if (!outer || outer.length < 3) return true;
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const p = outer[i];
    for (let j = 0; j < n; j++) {
      if (j === i || (j + 1) % n === i) continue;
      const a = outer[j], b = outer[(j + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
      let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      if (Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t) < minW) return true;
    }
  }
  return false;
}
function subdivide(ringsWorld, frame, rand, counter) {
  // counter.n counts the leaves already reserved/committed for the whole floor plan: one per footprint component is
  // reserved before subdividing and every accepted split consumes one more unit of the global MAX_ROOMS budget.
  const rings = [ringsWorld[0].map(frame.toLocal), ...ringsWorld.slice(1).map(r => r.map(frame.toLocal))];
  const leaves = [];
  const rec = (rs, depth) => {
    if (!rs.length) return;
    const bb = ringsBBox(rs), area = polygonArea(rs);
    if (!(area > 1e-9)) return;
    const small = bb.w <= TARGET_W + 1e-6 && bb.h <= TARGET_D + 1e-6 && area <= MAX_AREA;
    if (small || depth >= 7 || counter.n >= MAX_ROOMS) { leaves.push({ rings: rs, bbox: bb, area }); return; }
    const axis = bb.w >= bb.h ? 0 : 1, span = axis === 0 ? bb.w : bb.h, lo = axis === 0 ? bb.x0 : bb.z0;
    if (span < MIN_SIDE * 2 + .15) { leaves.push({ rings: rs, bbox: bb, area }); return; }
    // candidate cuts in the longer direction (parallel to the building's principal axes), deterministic per region
    const jitter = (rand() - .5) * .22, base = .5 + jitter;
    const cands = [base, .5, .42, .58, .35, .65].map(t => lo + span * clamp(t, .28, .72));
    let best = null;
    // minimum 1 m per room side (and ~1.9 m when a cut can choose better): a residual sliver stays merged with
    // its neighbour instead of becoming a tiny room beside a wall
    const roomy = piece => { const box = ringsBBox(piece); return polygonArea(piece) >= MIN_AREA && Math.min(box.w, box.h) >= CUT_MIN_SIDE - 1e-6 && !pieceThin(piece, .65); };
    const total = list => list.reduce((s, p) => s + polygonArea(p), 0);
    for (const val of cands) {
      const a = clipPolygon(rs, axis, val, true), b = clipPolygon(rs, axis, val, false);
      if (!a.length || !b.length || !a.every(roomy) || !b.every(roomy)) continue;
      const aa = total(a), ab = total(b);
      // reject cuts that only shave a thin strip off a larger room unless the strip itself is a real room
      if (Math.min(aa, ab) / Math.max(aa, ab) < .12) continue;
      best = [...a, ...b]; break;
    }
    if (!best) { leaves.push({ rings: rs, bbox: bb, area }); return; }
    counter.n += best.length - 1;           // the new leaves of the plan: consume the shared budget now
    for (const piece of best) rec(piece, depth + 1);
  };
  rec(rings, 0);
  return leaves;
}

// ---- createSpaces ----------------------------------------------------------
export function createSpaces(ctx, store) {
  const state = {
    buildings: new Map(),        // bid -> { b, id, levels, plans: Map(floor -> plan), slabs: Map(boundary -> slab), storey }
    released: new Set(),          // buildings whose planned interior collisions were removed after a full restore
    knownSurfaces: new Map(),    // id -> surface record we registered or saw
    surfacesByBuilding: new Map(), // building id -> Set(surface id), index for sync without full scans
    solids: new Map(),           // id -> solid boxes
    openings: new Map(),         // id -> openings created by the spatial model (doors, projections, manual)
    openingsBySurface: new Map(), // surface id -> Set(opening id)
    projected: new Set(),        // opening projection keys
    listeners: new Set(),
    surfaceListeners: new Set(),
    batchListeners: new Set(),
    doors: new Map(),            // door opening id -> { id, opening, surface, surfaceId, rooms:[a,b], u0,u1,y0,y1, state, openT, destroyed }
    doorsBySurface: new Map(),   // surface id -> Set(door id)
    doorListeners: new Set(),
    activeDoors: new Set(),      // doors whose leaf is still swinging (animated by updateDoors)
    lastSynced: new Map(),       // record id -> signature last synced (dedupes optional store.onChange callbacks)
    storeChangeBound: false,
    legacyWalls: new Map(),      // original Geo wall -> { w, surfaces: Map(surfaceId -> { surface, s, e }), residues: [] }
    surfaceLegacy: new Map(),    // surface id -> Map(original Geo wall -> { w, s, e })
    spaceIds: new Map(),         // space id -> space record (rooms bridge)
  };
  const isDamageStore = !!(store && store.surfaces instanceof Map && typeof store.register === 'function' && typeof store.near === 'function');
  const shallowBoxes = (arr, n = 4000) => Array.isArray(arr) && arr.length <= n;
  const indexOpening = o => {
    if (!o?.id) return;
    state.openings.set(o.id, o);
    if (o.surfaceId) {
      let set = state.openingsBySurface.get(o.surfaceId);
      if (!set) state.openingsBySurface.set(o.surfaceId, set = new Set());
      set.add(o.id);
    }
  };
  const indexSurface = s => {
    if (!s?.id) return;
    state.knownSurfaces.set(s.id, s);
    const key = surfaceBuildingKey(s);
    if (key) {
      let set = state.surfacesByBuilding.get(key);
      if (!set) state.surfacesByBuilding.set(key, set = new Set());
      set.add(s.id);
    }
  };
  // All openings visible to the model for fixture stores (list form); real stores use openingsFor(surface) per id.
  function listOpenings() {
    if (isDamageStore) return [...state.openings.values()];
    const out = collect(store, 'openings').slice();
    for (const o of state.openings.values()) if (!out.some(x => x && x.id === o.id)) out.push(o);
    return out;
  }
  const spaces = {
    ctx, store,
    get buildings() { return state.buildings; },
    onSlabChange(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); },
    onSurfaceChange(fn) { state.surfaceListeners.add(fn); return () => state.surfaceListeners.delete(fn); },
    // fn(true) when a sync starts, fn(false) when it ends (nested ones too): listeners put costly redrawing off to the end
    onSyncBatch(fn) { state.batchListeners.add(fn); return () => state.batchListeners.delete(fn); },
  };

  function ensureBuilding(b) {
    const bid = buildingId(b);
    let st = state.buildings.get(bid);
    if (st) { if (!st.b && b) st.b = b; return st; }
    st = { b, id: bid, levels: levelsFor(b, store, bid), plans: new Map(), slabs: new Map(), storey: null };
    state.buildings.set(bid, st); return st;
  }
  function publish(change) {
    const list = Array.isArray(change) ? change : [change];
    for (const c of list) {
      if (c?.type === 'opening' && c.opening?.id) indexOpening(c.opening);
      else if (c?.type === 'surface' && c.surface?.id) indexSurface(c.surface);
      else if (c?.type === 'space' && c.space?.id) state.spaceIds.set(c.space.id, c.space);
    }
    if (!store) return;
    if (isDamageStore) {
      // A's store owns damage events; mirror the structural slabs and planned interior partitions it can hold without
      // treating our plan records as blows. Plan doors stay auxiliary openings so they never count as damage.
      for (const c of list) {
        if (c?.type === 'slab' && c.slab && store.slabs instanceof Map && !store.slabs.has(c.slab.id)) {
          try { store.register(c.slab); } catch { /* keep our own record */ }
        } else if (c?.type === 'surface' && c.surface && (c.surface.kind === 'interior' || c.surface.spaces)) {
          try { const rec = store.register(c.surface); if (rec) indexSurface(c.surface); } catch { /* keep our own record */ }
        } else if (c?.type === 'opening' && c.opening && !c.opening.door && typeof store.addOpening === 'function' && store.get?.(c.opening.surfaceId || c.opening.slabId)) {
          try { store.addOpening(c.opening); } catch { /* keep our own record */ }
        } else if (c?.type === 'slabHole' && c.slab && typeof store.addSlabHole === 'function') {
          try { store.addSlabHole(c.slab.id, c.polygon); } catch { /* keep our own record */ }
        }
      }
      return;
    }
    commit(store, change);
  }

  function ensureSlab(st, boundary) {
    // One slab between two storeys (also floor of the upper and ceiling of the lower: one shared record).
    if (st.slabs.has(boundary)) return st.slabs.get(boundary);
    const id = `${st.id}:${roleKey('slab')}${boundary}`;
    let existing = collect(store, 'slabs').find(s => s && s.id === id) || null;
    const b = st.b;
    const top = boundary >= st.levels.boundaries.length ? (b.h ?? st.levels.usable) : st.levels.boundaries[boundary];
    const base = boundary === 0 ? 0 : top;
    const thick = boundary >= st.levels.floors.length ? ROOF : SLAB;
    const y1 = boundary >= st.levels.floors.length ? (b.h ?? top + thick) : base;
    const y0 = boundary === 0 ? -Math.min(SLAB, Math.max(.05, base)) : y1 - thick;
    if (!existing) {
      existing = { id, owners: [st.id], building: st.id, buildingRef: b, kind: boundary === 0 ? 'ground' : boundary >= st.levels.floors.length ? 'roof' : 'slab', polygon: canonPoly(b.p), y0, y1, holes: [] };
      publish({ type: 'slab', slab: existing });
      // Against A's store the authoritative slab record is the one it registered (same id, same shared holes list).
      if (store?.slabs instanceof Map && store.slabs.has(id)) existing = store.slabs.get(id);
    } else {
      if (!Array.isArray(existing.holes)) existing.holes = [];
      if (!existing.polygon) existing.polygon = canonPoly(b.p);
      if (!existing.buildingRef) existing.buildingRef = b;
    }
    st.slabs.set(boundary, existing);
    return existing;
  }

  function planFloor(st, floorIndex) {
    if (!st || !eligibleBuilding(st.b)) return null;
    if (st.plans.has(floorIndex)) return st.plans.get(floorIndex);
    const b = st.b, bid = st.id, lv = st.levels;
    // All structural slabs of the building exist from the first damage on that floor (one per storey boundary);
    // plans and meshes/furniture are still generated only for the damaged floor.
    for (let i = 0; i <= lv.floors.length; i++) ensureSlab(st, i);
    const floor = lv.floors[clamp(floorIndex, 0, lv.floors.length - 1)];
    // Manual interiors already present on this floor (hand-made places, previous plans in the store) are kept as they are.
    const manual = collect(store, 'spaces').filter(s => s && s.floor === floor.index && (s.building === bid || s.building === b || s.buildingRef === b) && s.polygon);
    if (manual.length) {
      const plan = { building: bid, buildingRef: b, floor: floor.index, y0: floor.y0, y1: floor.y1, spaces: manual, boundaries: [], doors: [], graph: { nodes: manual.map(s => s.id), edges: {}, doors: [] }, slabs: [st.slabs.get(floor.index), st.slabs.get(floor.index + 1)], manual: true };
      st.plans.set(floor.index, plan); registerStorey(st); return plan;
    }
    const frame = frameOf(b), polys = footprintFor(b, floor.index);
    const leaves = [];
    // Reserve one leaf for every footprint component up front, then share the remaining budget across all splits.
    const counter = { n: polys.length };
    for (let pi = 0; pi < polys.length; pi++) {
      const rnd = rngFor(hashSeed(`${bid}:${floor.index}:${pi}:plan`));
      const got = subdivide(polys[pi], frame, rnd, counter);
      for (const leaf of got) {
        // canonical world rings: same plan no matter how the footprint ring was listed
        const world = [leaf.rings[0].map(frame.toWorld), ...leaf.rings.slice(1).map(r => r.map(frame.toWorld))].map(canonicalRing);
        leaf.poly = world.filter(r => r.length >= 3); leaves.push(leaf);
      }
    }
    // what a hand-made place has built (a gallery, a hall) is not to be filled with generated rooms and their walls
    for (let i = leaves.length - 1; i >= 0; i--) {
      const ring = leaves[i].poly[0], c = ringCentroid(ring);
      const probes = [c, ...ring.map(p => [(p[0] + c[0]) / 2, (p[1] + c[1]) / 2])];
      // a large room may reach into the place with none of those inside it: sample all of its floor
      const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
      for (let x = Math.min(...xs) + .5; x < Math.max(...xs); x += 1.5) for (let z = Math.min(...zs) + .5; z < Math.max(...zs); z += 1.5) if (pointInRings(x, z, leaves[i].poly)) probes.push([x, z]);
      if (ctx?.handMade?.some(inside => probes.some(p => inside(p[0], p[1], floor.y0)))) leaves.splice(i, 1);
    }
    // canonical order (centroid) so card indexes and seeds never depend on recursion details
    leaves.sort((a, c) => { const ca = ringCentroid(a.poly[0]), cc = ringCentroid(c.poly[0]); return ca[0] - cc[0] || ca[1] - cc[1]; });
    const floorSpaces = [];
    for (let i = 0; i < leaves.length; i++) {
      const leaf = leaves[i], id = `${bid}:f${floor.index}:s${i}`;
      const thin = Math.min(leaf.bbox.w, leaf.bbox.h) < MIN_SIDE - 1e-6;
      const seed = hashSeed(`${bid}:${floor.index}:${i}:room`) / 4294967296;
      const sp = { id, building: bid, buildingRef: b, floor: floor.index, polygon: leaf.poly, y0: floor.y0, y1: floor.y1,
        doors: [], seed, kind: thin ? 'recess' : 'room', recess: thin, depth: thin ? Math.min(leaf.bbox.w, leaf.bbox.h) : undefined,
        area: leaf.area, index: i };
      floorSpaces.push(sp);
      publish({ type: 'space', space: sp });
    }
    const plan = { building: bid, buildingRef: b, floor: floor.index, y0: floor.y0, y1: floor.y1, spaces: floorSpaces, boundaries: [], doors: [], graph: { nodes: floorSpaces.map(s => s.id), edges: {}, doors: [] }, slabs: [] };
    // Every boundary between two rooms is one shared surface with coincident doors.
    // The room-door graph: every door is an edge of the adjacency graph and belongs to both rooms it joins.
    for (let i = 0; i < floorSpaces.length; i++) for (let j = i + 1; j < floorSpaces.length; j++) {
      const A = floorSpaces[i], B = floorSpaces[j];
      const segs = sharedSegments(A.polygon, B.polygon);
      for (const seg of segs) {
        let a = seg[0], c = seg[1], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (len < .25) continue;
        // Canonical endpoint order (same as the damage store): opening polygons share one local frame everywhere.
        if (a[0] > c[0] || (a[0] === c[0] && a[1] > c[1])) { const t = a; a = c; c = t; }
        const tx = (c[0] - a[0]) / len, tz = (c[1] - a[1]) / len;
        let nx = tz, nz = -tx;
        const ca = ringCentroid(A.polygon[0]), cb = ringCentroid(B.polygon[0]);
        if ((cb[0] - ca[0]) * nx + (cb[1] - ca[1]) * nz < 0) { nx = -nx; nz = -nz; }
        // Same canonical identifier the damage store derives for this line/floor/role, so hit-tests and commits agree.
        const sid = canonicalSurfaceId(a, c, floor.y0, 'interior');
        const surface = { id: sid, owners: [bid], kind: 'interior', role: 'interior', a: [a[0], a[1]], b: [c[0], c[1]], nx, nz, thickness: INTERIOR, y0: floor.y0, y1: floor.y1, faces: [], attachments: [], spaces: [A.id, B.id], building: bid, buildingRef: b, floor: floor.index };
        state.knownSurfaces.set(sid, surface);
        publish({ type: 'surface', surface });
        plan.boundaries.push(surface);
        // door on shared boundary: deterministic position, same opening recorded on both spaces
        if (!A.recess && !B.recess && len >= 1.35) {
          const rnd = rngFor(hashSeed(`${sid}:door`));
          const w = Math.max(.82, Math.min(1.2, len - .38));
          const slack = Math.max(0, len - w - .2), uStart = .1 + slack * rnd(), uEnd = uStart + w;
          const y0 = floor.y0 + .02, y1 = Math.min(floor.y1, floor.y0 + 2.12);
          if (y1 - y0 > 1.7) {
            const oid = `${bid}:f${floor.index}:${roleKey('door')}:${i}_${j}:${q(uStart)};${q(uEnd)}`;
            const polygon = [[uStart, y0], [uEnd, y0], [uEnd, y1], [uStart, y1]];
            const opening = { id: oid, surfaceId: sid, polygon, through: true, door: true, kind: 'door', closed: true, state: 'closed', rooms: [A.id, B.id] };
            const pa = [a[0] + tx * uStart, a[1] + tz * uStart], pb = [a[0] + tx * uEnd, a[1] + tz * uEnd];
            const da = { id: oid, doorId: oid, surfaceId: sid, openingId: oid, a: pa, b: pb, u0: uStart, u1: uEnd, y0, y1, to: B.id };
            const db = { ...da, to: A.id };
            A.doors.push(da); B.doors.push(db);
            const edge = { id: oid, openingId: oid, surfaceId: sid, rooms: [A.id, B.id], u0: uStart, u1: uEnd, y0, y1 };
            plan.doors.push({ id: oid, openingId: oid, opening, surface, rooms: [A.id, B.id], u0: uStart, u1: uEnd, y0, y1 });
            plan.graph.doors.push(edge);
            (plan.graph.edges[A.id] ||= []).push(oid); (plan.graph.edges[B.id] ||= []).push(oid);
            const door = { id: oid, opening, surface, surfaceId: sid, building: bid, floor: floor.index, rooms: [A.id, B.id], a: pa, b: pb, u0: uStart, u1: uEnd, y0, y1, cx: (pa[0] + pb[0]) / 2, cz: (pa[1] + pb[1]) / 2, tx, tz, nx, nz, state: 'closed', open: false, openT: 0, destroyed: false, anim: false };
            state.doors.set(oid, door);
            let dset = state.doorsBySurface.get(sid); if (!dset) state.doorsBySurface.set(sid, dset = new Set()); dset.add(oid);
            publish({ type: 'opening', opening });
          }
        }
        // solid intervals for the new boundary (doors subtracted)
        const boxes = solidIntervals(surface, []);
        state.solids.set(sid, boxes);
        publish({ type: 'surfaceSolids', id: sid, surface, solids: boxes });
      }
    }
    // Two slabs frame every storey: the one under its floor and the one over its ceiling.
    plan.slabs.push(ensureSlab(st, floor.index), ensureSlab(st, floor.index + 1));
    // If the plan already has planned doors, compute the real solids now that openings are stored.
    for (const bnd of plan.boundaries) {
      const ops = openingsFor(bnd, listOpenings());
      const boxes = solidIntervals(bnd, ops);
      state.solids.set(bnd.id, boxes);
      publish({ type: 'surfaceSolids', id: bnd.id, surface: bnd, solids: boxes });
      registerCollision(bnd, boxes);
    }
    st.plans.set(floor.index, plan);
    registerStorey(st);
    return plan;
  }

  function activatePlanCollision(plan) {
    if (!plan) return;
    for (const bnd of plan.boundaries || []) {
      const boxes = solidIntervals(bnd, openingsFor(bnd));
      state.solids.set(bnd.id, boxes);
      publish({ type: 'surfaceSolids', id: bnd.id, surface: bnd, solids: boxes });
      registerCollision(bnd, boxes);
      notifySurface(bnd);
    }
  }
  spaces.releaseBuildingCollision = function releaseBuildingCollision(building) {
    const b = spaces.buildingFor(building); if (!b) return 0;
    const bid = buildingId(b); let n = 0;
    // a house made whole again has its doors back, shut
    for (const d of state.doors.values()) if (d.building === bid && d.destroyed) {
      d.destroyed = false; d.open = false; d.openT = 0; d.anim = false; d.state = 'closed';
      d.opening.state = 'closed'; d.opening.closed = true;
    }
    const ids = state.surfacesByBuilding.get(bid);
    if (ids) for (const id of [...ids]) {
      const s = state.knownSurfaces.get(id);
      if (!s || !(s.spaces || s.kind === 'interior')) continue;
      if (surfaceBuildingKey(s) !== bid) continue;
      releaseSurfaceLegacy(s.id);
      if (ctx?.geo?.replaceSurfaceWalls) ctx.geo.replaceSurfaceWalls(s.id, []);
      state.solids.set(s.id, []); n++;
    }
    const st = state.buildings.get(bid);
    if (st && st.plans.size) state.released.add(bid);
    return n;
  };
  function registerStorey(st) {
    if (!ctx?.geo || typeof ctx.geo.addStorey !== 'function') return;
    if (st.storey) return;
    const bid = st.id, b = st.b;
    const s = {
      id: 'spaces:' + bid, spaces: true, below: false, building: bid,
      has: (x, z) => footprintHas(b, x, z),
      floor: (x, z, y) => supportInBuilding(st, x, z, y),
      cut: () => false,
      fall: () => false,
    };
    st.storey = ctx.geo.addStorey(s);
  }

  // ---- support / floor queries ---------------------------------------------
  function holeContains(h, x, z) {
    if (!h || !h.length) return false;
    if (typeof h[0] === 'number') { const ring = []; for (let i = 0; i + 1 < h.length; i += 2) ring.push([h[i], h[i + 1]]); return ring.length >= 3 && pointInRing(x, z, ring); }
    if (typeof h[0][0] === 'number') return pointInRing(x, z, h);
    return pointInRings(x, z, h);
  }
  function slabIntactAt(slab, x, z) {
    if (!slab || slab.off || slab.removed) return false;
    const poly = slab.polygon || slab.p;
    if (!poly || !pointInRings(x, z, poly)) return false;
    const hs = slab.holes;
    if (hs) for (let i = 0; i < hs.length; i++) if (holeContains(hs[i], x, z)) return false;
    return true;
  }
  // No scratch arrays/closures here: floor/ledge run every frame from controls and parkour.
  function supportInBuilding(st, x, z, y) {
    const lim = (Number.isFinite(y) ? y : 0) + STEP;
    let best = null;
    for (const slab of st.slabs.values()) {
      const top = slab.y1;
      if (!Number.isFinite(top) || top > lim + 1e-6) continue;
      if (top < -.05) continue;
      if (!slabIntactAt(slab, x, z)) continue;
      if (best === null || top > best) best = top;
    }
    return best;
  }

  spaces.floor = function floor(x, z, y) {
    let best = null;
    for (const st of state.buildings.values()) {
      if (!footprintHas(st.b, x, z)) continue;
      const f = supportInBuilding(st, x, z, y);
      if (f !== null && (best === null || f > best)) best = f;
    }
    return best === null ? 0 : best;
  };
  spaces.support = function support(x, z, y) {
    let best = null;
    for (const st of state.buildings.values()) {
      const f = supportInBuilding(st, x, z, y);
      if (f !== null && (best === null || f > best)) best = f;
    }
    return best;
  };
  spaces.ledge = function ledge(x, z, from, reach = 3) {
    const lo = (Number.isFinite(from) ? from : 0) - .62, hi = (Number.isFinite(from) ? from : 0) + (reach ?? 3);
    let best;
    for (const st of state.buildings.values()) {
      if (!footprintHas(st.b, x, z)) continue;
      for (const slab of st.slabs.values()) {
        const top = slab.y1;
        if (!Number.isFinite(top) || top < lo - 1e-6 || top > hi + 1e-6) continue;
        if (!slabIntactAt(slab, x, z)) continue;
        if (best === undefined || top > best) best = top;
      }
    }
    return best;
  };

  // ---- openings, solids and shared copies ----------------------------------
  function surfaceBuildingKey(surface) {
    if (!surface) return null;
    const br = surface.buildingRef;
    if (br && Array.isArray(br.p)) return buildingId(br);
    if (surface.building && typeof surface.building === 'object' && Array.isArray(surface.building.p)) return buildingId(surface.building);
    if (typeof surface.building === 'string') return surface.building;
    if (Array.isArray(surface.owners)) for (const o of surface.owners) { if (typeof o === 'string') return o; if (o && Array.isArray(o.p)) return buildingId(o); }
    return null;
  }
  function sameBuildingKey(a, b) {
    if (a == null || b == null) return false;
    if (a === b) return true;
    if (typeof a === 'object' && typeof b === 'object') return buildingId(a) === buildingId(b);
    if (typeof a === 'object') return buildingId(a) === b;
    if (typeof b === 'object') return a === buildingId(b);
    return false;
  }
  function pruneStateOpenings(surfaceId, liveStoreOps) {
    if (!isDamageStore) return;
    const ids = state.openingsBySurface.get(surfaceId);
    if (!ids) return;
    const live = new Set((liveStoreOps || []).map(o => o && o.id).filter(Boolean));
    for (const id of [...ids]) {
      const o = state.openings.get(id);
      if (!o) { ids.delete(id); continue; }
      if (o.door) continue;          // plan doors live with the plan, not with the damage record
      if (o.projectedFrom && live.has(id)) continue;
      if (live.has(id)) continue;
      ids.delete(id); state.openings.delete(id);
      if (o.projectedFrom) state.projected.delete(id);
    }
    if (!ids.size) state.openingsBySurface.delete(surfaceId);
  }
  function openingsFor(surface) {
    if (!surface) return [];
    const out = [], seen = new Set();
    const add = o => {
      if (!o || o.through === false) return;
      const key = o.id || `${o.surfaceId || surface.id}|${q((o.polygon?.[0]?.[0]) ?? o.polygon?.[0] ?? 0)},${q((o.polygon?.[0]?.[1]) ?? o.polygon?.[1] ?? 0)}|${o.polygon?.length}`;
      if (seen.has(key)) return; seen.add(key);
      out.push(o.surfaceId ? o : { ...o, surfaceId: surface.id });
    };
    if (Array.isArray(surface.openings)) for (const o of surface.openings) add(o);
    const storeOps = [];
    if (store) {
      if (typeof store.openings === 'function') { let ops = null; try { ops = store.openings(surface.id); } catch { /* ignore */ } if (Array.isArray(ops)) { for (const o of ops) { storeOps.push(o); add(o); } } }
      if (!isDamageStore && Array.isArray(store.openings)) for (const o of store.openings) if (o && o.surfaceId === surface.id) { storeOps.push(o); add(o); }
    }
    const ids = state.openingsBySurface.get(surface.id);
    if (ids) for (const id of ids) {
      const o = state.openings.get(id);
      if (!o) continue;
      // The real damage store is authoritative for damage openings; state keeps only plan doors (and fixture stores keep all).
      if (isDamageStore && !o.door && !storeOps.some(x => x && x.id === o.id)) continue;
      add(o);
    } else if (!isDamageStore) for (const o of state.openings.values()) if (o.surfaceId === surface.id) add(o);
    if (isDamageStore) pruneStateOpenings(surface.id, storeOps);
    return out;
  }
  const polyToRings = p => {
    if (!p || !p.length) return [];
    if (typeof p[0]?.[0] === 'number') return [p];
    if (Array.isArray(p[0]) && Array.isArray(p[0][0])) return p.filter(r => r && r.length >= 3);
    if (typeof p[0] === 'number') {
      const ring = []; for (let i = 0; i + 1 < p.length; i += 2) ring.push([p[i], p[i + 1]]);
      return ring.length >= 3 ? [ring] : [];
    }
    return [];
  };
  // polygon is the compatibility contour; frontPolygon/backPolygon (entry/exit of a thick wall) are honoured
  // when polygon is missing or when tracing through the thickness.
  const openingRings = o => {
    if (!o) return [];
    let r = polyToRings(o.polygon);
    if (r.length) return r;
    r = polyToRings(o.backPolygon); if (r.length) return r;
    return polyToRings(o.frontPolygon);
  };
  const ringsHave = (x, y, rings) => { for (let i = 0; i < rings.length; i++) if (pointInRing(x, y, rings[i])) return true; return false; };
  // A plan door is a solid barrier (collision + traces) until opened or destroyed; damage openings are always through.
  function doorPassable(o) {
    if (!o || !o.door) return true;
    const d = state.doors.get(o.id) || state.doors.get(o.doorId);
    if (d) return !!(d.open || d.destroyed);
    return o.closed !== true && o.state !== 'closed';
  }
  function openingPasses(o, u, y, u2, y2) {
    if (!o || o.through === false || !doorPassable(o)) return false;
    const front = polyToRings(o.frontPolygon), back = polyToRings(o.backPolygon);
    if (front.length && back.length) return ringsHave(u, y, front) && ringsHave(u2, y2, back);
    const rings = openingRings(o);
    return ringsHave(u, y, rings) && ringsHave(u2, y2, rings);
  }
  function intervalsAt(polyRings, y) {
    const out = [];
    for (const ring of polyRings) {
      const xs = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j], b = ring[i];
        if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
    }
    return out;
  }
  function mergeIntervals(list) {
    list.sort((a, b) => a[0] - b[0]); const out = [];
    for (const it of list) { if (it[1] - it[0] < 1e-5) continue; const last = out[out.length - 1]; if (last && it[0] <= last[1] + 1e-4) last[1] = Math.max(last[1], it[1]); else out.push([it[0], it[1]]); }
    return out;
  }
  function surfaceSpan(s) { let y0 = Number.isFinite(s.y0) ? s.y0 : 0, y1 = Number.isFinite(s.y1) ? s.y1 : (s.buildingRef?.h ?? 0) + 3.15; if (!(y1 > y0)) y1 = y0 + 3.15; return [y0, y1]; }
  const STRIP = .12, JOIN = .05;
  function solidIntervals(surface, openings) {
    const a = surface.a, b = surface.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .02) return [];
    const [y0, y1] = surfaceSpan(surface);
    const ground = y0 < -.2 ? 0 : y0;
    const list = [];
    for (const o of openings) {
      if (!o || o.through === false || !doorPassable(o)) continue;
      const rgs = openingRings(o); if (!rgs.length) continue;
      let minY = Infinity; for (const r of rgs) for (const p of r) if (p[1] < minY) minY = p[1];
      list.push({ rgs, minY, touches: minY <= ground + .25 });
    }
    if (!list.length) return [{ u0: 0, u1: L, y0, y1 }];
    // What stops is what is drawn: the wall is read in strips of about STRIP and every part of every strip is kept, however
    // thin the outlines make it. (Cutting one strip per outline vertex and dropping the thin ones left ragged holes with
    // hundreds of vertices with no collision at all: a wall that stood there and could be walked through.)
    const ys = [y0, y1];
    for (const o of list) {
      let lo = Infinity, hi = -Infinity; for (const r of o.rgs) for (const p of r) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
      for (const yy of [o.touches && lo < ground + .25 ? y0 : lo, hi]) if (yy > y0 + 1e-5 && yy < y1 - 1e-5) ys.push(yy);
    }
    ys.sort((a, b) => a - b);
    const bands = [];
    for (let i = 0; i + 1 < ys.length; i++) {
      const n = Math.ceil((ys[i + 1] - ys[i]) / STRIP - 1e-6); if (ys[i + 1] - ys[i] < 1e-5) continue;
      for (let k = 0; k < n; k++) {
        const ya = ys[i] + (ys[i + 1] - ys[i]) * k / n, yb = ys[i] + (ys[i + 1] - ys[i]) * (k + 1) / n;
        const ym = (ya + yb) / 2, holes = [];
        for (const o of list) {
          // an opening that reaches the ground is treated as open all the way down to the surface base:
          // no ragged teeth / slivers around y=0 that would block a walker at the threshold.
          const sy = o.touches && ym < o.minY + .002 ? o.minY + .002 : ym;
          holes.push(...intervalsAt(o.rgs, sy));
        }
        const merged = mergeIntervals(holes.map(h => [Math.max(0, h[0]), Math.min(L, h[1])]).filter(h => h[1] > h[0]));
        let at = 0; const solids = [];
        for (const h of merged) { if (h[0] - at > 1e-4) solids.push([at, h[0]]); at = Math.max(at, h[1]); }
        if (L - at > 1e-4) solids.push([at, L]);
        bands.push({ ya, yb, solids });
      }
    }
    // strips that stop at nearly the same places join vertically, so jambs and lintels stay few boxes
    const raw = [];
    for (const band of bands) for (const [u0, u1] of band.solids) {
      let merged = false;
      for (const o of raw) if (Math.abs(o.y1 - band.ya) < 1e-4 && Math.abs(o.u0 - u0) < JOIN && Math.abs(o.u1 - u1) < JOIN) { o.y1 = band.yb; merged = true; break; }
      if (!merged) raw.push({ u0, u1, y0: band.ya, y1: band.yb });
    }
    // only hair-thin upright slivers go: nothing that thin is seen standing
    return raw.filter(o => o.u1 - o.u0 >= .04);
  }
  function surfacePoint(s, u) {
    const a = s.a, b = s.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [a[0] + (b[0] - a[0]) * u / L, a[1] + (b[1] - a[1]) * u / L];
  }
  function surfaceLocal(s, x, z) {
    const a = s.a, b = s.b, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
    return { u: (x - a[0]) * tx + (z - a[1]) * tz, w: (x - a[0]) * -tz + (z - a[1]) * tx, L, tx, tz };
  }
  // Collision groups are derived from the real legacy walls of the building edge (even when not registered in the
  // store yet): the original walls are disabled and split into residues outside the surface span, while the surface
  // owns the solid intervals inside it. When no opening is left the original walls are restored untouched.
  function removeResidues(entry) {
    for (const rw of entry.residues || []) { rw.off = true; ctx.geo.walls.remove(rw); }
    entry.residues = [];
  }
  function rebuildLegacyEntry(entry) {
    const w = entry.w, g = ctx?.geo; if (!g) return;
    removeResidues(entry);
    if (!entry.surfaces || !entry.surfaces.size) { w.off = false; state.legacyWalls.delete(w); return; }
    w.off = true;
    const lenW = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1;
    const tx = (w.b[0] - w.a[0]) / lenW, tz = (w.b[1] - w.a[1]) / lenW;
    const intervals = [];
    for (const a of entry.surfaces.values()) {
      const lo = Math.max(0, Math.min(lenW, a.s)), hi = Math.min(lenW, Math.max(0, a.e));
      if (hi - lo > .01) intervals.push([lo, hi]);
    }
    intervals.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [a, b] of intervals) { const last = merged[merged.length - 1]; if (last && a <= last[1] + .01) last[1] = Math.max(last[1], b); else merged.push([a, b]); }
    let at = 0;
    for (const [a, b] of merged) {
      if (a - at > .02) {
        const p0 = [w.a[0] + tx * at, w.a[1] + tz * at], p1 = [w.a[0] + tx * a, w.a[1] + tz * a];
        const rw = g.addWall(p0, p1, w.kind, w.building, w.y0, w.y1); rw.spacesResidue = true; entry.residues.push(rw);
      }
      at = Math.max(at, b);
    }
    if (lenW - at > .02) {
      const p0 = [w.a[0] + tx * at, w.a[1] + tz * at], p1 = [w.b[0], w.b[1]];
      const rw = g.addWall(p0, p1, w.kind, w.building, w.y0, w.y1); rw.spacesResidue = true; entry.residues.push(rw);
    }
  }
  function releaseSurfaceLegacy(surfaceId) {
    const old = state.surfaceLegacy.get(surfaceId);
    if (old) for (const { w } of old.values()) {
      const entry = state.legacyWalls.get(w);
      if (entry) { entry.surfaces.delete(surfaceId); rebuildLegacyEntry(entry); }
    }
    state.surfaceLegacy.delete(surfaceId);
  }
  function surfaceBuildingKeys(surface) {
    const keys = new Set();
    if (!surface) return keys;
    const add = v => {
      if (v == null) return;
      if (typeof v === 'string') keys.add(v);
      else if (typeof v === 'object' && Array.isArray(v.p)) keys.add(buildingId(v));
    };
    add(surface.buildingRef); add(surface.building);
    if (Array.isArray(surface.owners)) for (const o of surface.owners) add(o);
    else add(surface.owner);
    return keys;
  }
  function matchLegacyWalls(surface) {
    const g = ctx?.geo, out = [];
    if (!g || !surface || !surface.a || !surface.b) return out;
    const sKey = surfaceBuildingKey(surface);
    const keys = surfaceBuildingKeys(surface);
    if (!sKey || !keys.size || surface.kind === 'interior' || surface.spaces) return out;
    const A = surface.a, B = surface.b, dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz);
    if (L < .05) return out;
    const tx = dx / L, tz = dz / L, midX = (A[0] + B[0]) / 2, midZ = (A[1] + B[1]) / 2;
    let cands;
    if (typeof g.walls.near === 'function') { try { cands = g.walls.near(midX, midZ, L / 2 + MAX_OFFSET + 1); } catch { cands = []; } }
    else cands = [];
    for (const w of cands) {
      if (!w || w.mine || w.surfaceId || w.spacesResidue || w === surface || !w.building) continue;
      if (!keys.has(buildingId(w.building)) && !sameBuildingKey(sKey, w.building)) continue;
      const wdx = w.b[0] - w.a[0], wdz = w.b[1] - w.a[1], lenW = Math.hypot(wdx, wdz);
      if (lenW < .05) continue;
      const wtx = wdx / lenW, wtz = wdz / lenW;
      if (Math.abs(tx * wtx + tz * wtz) < .95) continue;
      // overlap along the surface and perpendicular distance on the overlapping stretch
      const p0 = (w.a[0] - A[0]) * tx + (w.a[1] - A[1]) * tz, p1 = (w.b[0] - A[0]) * tx + (w.b[1] - A[1]) * tz;
      const s = Math.max(0, Math.min(p0, p1)), e = Math.min(L, Math.max(p0, p1));
      if (e - s < .05) continue;
      const nx = -tz, nz = tx;
      let maxOff = 0;
      for (const t of [s, (s + e) / 2, e]) maxOff = Math.max(maxOff, Math.abs((A[0] + tx * t - w.a[0]) * nx + (A[1] + tz * t - w.a[1]) * nz));
      if (maxOff > MAX_OFFSET + .08) continue;
      const w0 = (A[0] + tx * s - w.a[0]) * wtx + (A[1] + tz * s - w.a[1]) * wtz;
      const w1 = (A[0] + tx * e - w.a[0]) * wtx + (A[1] + tz * e - w.a[1]) * wtz;
      out.push({ w, s: Math.min(w0, w1), e: Math.max(w0, w1) });
    }
    return out;
  }
  function ofTheMap(surface) {
    const b = surface.buildingRef || spaces.buildingFor(surface), g = ctx.geo, a = surface.a, c = surface.b;
    if (!b?.p || !a || !c) return false;
    return !!b.gf || !!g.solid?.near?.((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 1)?.[Symbol.iterator] && [...g.solid.near((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 1)].includes(b);
  }
  function registerCollision(surface, boxes) {
    if (!ctx?.geo || typeof ctx.geo.replaceSurfaceWalls !== 'function') return;
    if (surface?.legacyBreach) return;      // legacy Wall keeps its own collision splitting (safe fallback)
    const kind = typeof surface.kind === 'number' ? surface.kind : surface.kind === 'shared' || surface.kind === 'party' ? 2 : surface.kind === 'portico' ? 1 : 0;
    const ops = openingsFor(surface);
    const interior = surface.kind === 'interior' || Array.isArray(surface.spaces) || surface.role === 'interior';
    const hadLegacy = state.surfaceLegacy.has(surface.id);
    if (!ops.length) {
      // no opening left: give any original Geo wall back and drop the derived group
      releaseSurfaceLegacy(surface.id);
      ctx.geo.replaceSurfaceWalls(surface.id, []);
      if (!interior && (hadLegacy || matchLegacyWalls(surface).length)) return;
    }
    const matches = interior ? [] : matchLegacyWalls(surface);
    if (surface.a && surface.b && matches.length && ops.length) {
      // Own the real walls: associations are added for surfaces with openings, released otherwise.
      const prev = state.surfaceLegacy.get(surface.id) || new Map();
      const next = new Map();
      for (const m of matches) next.set(m.w, { w: m.w, s: m.s, e: m.e });
      for (const [w, rec] of prev) if (!next.has(w)) { const entry = state.legacyWalls.get(w); if (entry) { entry.surfaces.delete(surface.id); rebuildLegacyEntry(entry); } }
      const items = [];
      for (const [w, rec] of next) {
        let entry = state.legacyWalls.get(w);
        if (!entry) state.legacyWalls.set(w, entry = { w, surfaces: new Map(), residues: [] });
        entry.surfaces.set(surface.id, { surface, s: rec.s, e: rec.e });
        rebuildLegacyEntry(entry);
        const wdx = w.b[0] - w.a[0], wdz = w.b[1] - w.a[1], lenW = Math.hypot(wdx, wdz) || 1;
        const wtx = wdx / lenW, wtz = wdz / lenW;
        const A = surface.a, B = surface.b, dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1;
        const stx = dx / L, stz = dz / L;
        const mapU = u => { const px = A[0] + stx * u, pz = A[1] + stz * u; return (px - w.a[0]) * wtx + (pz - w.a[1]) * wtz; };
        const [sy0, sy1] = surfaceSpan(surface);
        const origY0 = Number.isFinite(w.y0) ? w.y0 : -1.5;
        const origY1 = Number.isFinite(w.y1) ? w.y1 : Math.max(Number.isFinite(w.building?.h) ? w.building.h : 8, sy1);
        // The legacy wall stood for the whole building height. A surface covering only one storey takes over just
        // that band: the storeys above and below stay solid over the whole stretch (no accidental vertical hole).
        const loU = Math.max(0, Math.min(mapU(0), mapU(L))), hiU = Math.min(lenW, Math.max(mapU(0), mapU(L)));
        const addBand = (ya, yb) => {
          if (yb - ya < .02 || hiU - loU < .02) return;
          items.push({ a: [w.a[0] + wtx * loU, w.a[1] + wtz * loU], b: [w.a[0] + wtx * hiU, w.a[1] + wtz * hiU], kind: w.kind ?? kind, building: w.building || surface.buildingRef || null, y0: ya, y1: yb });
        };
        if (sy0 > origY0 + .01) addBand(origY0, Math.min(sy0, origY1));
        if (sy1 < origY1 - .01) addBand(Math.max(sy1, origY0), origY1);
        for (const bx of boxes || []) {
          let ua = mapU(bx.u0), ub = mapU(bx.u1); if (ua > ub) { const t = ua; ua = ub; ub = t; }
          ua = Math.max(0, ua); ub = Math.min(lenW, ub);
          if (ub - ua < .02) continue;
          let y0 = bx.y0, y1 = bx.y1;
          // never outside what the wall stopped before: a raised one (over an arch) does not come down to the street
          y0 = y0 <= sy0 + 1e-4 ? origY0 : Math.max(y0, origY0);
          y1 = y1 >= sy1 - 1e-4 ? origY1 : Math.min(y1, origY1);
          if (y1 - y0 < .02) continue;
          items.push({ a: [w.a[0] + wtx * ua, w.a[1] + wtz * ua], b: [w.a[0] + wtx * ub, w.a[1] + wtz * ub], kind: w.kind ?? kind, building: w.building || surface.buildingRef || null, y0, y1 });
        }
      }
      state.surfaceLegacy.set(surface.id, next);
      ctx.geo.replaceSurfaceWalls(surface.id, items);
      return;
    }
    // No real legacy wall to take over: derive the group from the surface itself (interior partitions, fixtures).
    if (matches.length && !ops.length) return;      // legacy walls restored above
    releaseSurfaceLegacy(surface.id);
    const items = [];
    // Damage only takes collision away. An outside face of a house of the map with no wall of the map on it is open there
    // (an arcade, a passage): giving it a wall of its own would stand one nobody sees across it.
    if (!interior && ofTheMap(surface)) { ctx.geo.replaceSurfaceWalls(surface.id, items); return; }
    for (const bx of boxes || []) {
      const a = surfacePoint(surface, bx.u0), b = surfacePoint(surface, bx.u1);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .02) continue;
      items.push({ a, b, kind, building: surface.buildingRef || null, y0: bx.y0, y1: bx.y1 });
    }
    ctx.geo.replaceSurfaceWalls(surface.id, items);
  }
  function isPartner(A, B) {
    if (!A || !B || A === B || !A.a || !A.b || !B.a || !B.b) return false;
    if (A.off || B.off || A.removed || B.removed) return false;
    const la = Math.hypot(A.b[0] - A.a[0], A.b[1] - A.a[1]), lb = Math.hypot(B.b[0] - B.a[0], B.b[1] - B.a[1]);
    if (la < .1 || lb < .1) return false;
    const ax = (A.b[0] - A.a[0]) / la, az = (A.b[1] - A.a[1]) / la, bx = (B.b[0] - B.a[0]) / lb, bz = (B.b[1] - B.a[1]) / lb;
    if (Math.abs(ax * bx + az * bz) < .95) return false;
    // overlap along A: copies may be partial segments of a longer wall
    const b0 = (B.a[0] - A.a[0]) * ax + (B.a[1] - A.a[1]) * az, b1 = (B.b[0] - A.a[0]) * ax + (B.b[1] - A.a[1]) * az;
    const s = Math.max(0, Math.min(b0, b1)), e = Math.min(la, Math.max(b0, b1));
    if (e - s < .12) return false;
    // perpendicular distance between the two planes over the overlapping stretch only: far ends of a longer
    // wall that do not overlap must not count. Copies are at most MAX_OFFSET (55 cm) apart, real parallel walls further.
    const bn = [-bz, bx];
    for (const t of [s, (s + e) / 2, e]) {
      const px = A.a[0] + ax * t, pz = A.a[1] + az * t;
      const d = (px - B.a[0]) * bn[0] + (pz - B.a[1]) * bn[1];
      if (Math.abs(d) > MAX_OFFSET + .03) return false;   // allow centimetre endpoint quantisation of the store id/frame
    }
    return true;
  }
  // Contour that crosses from the source wall into the partner: the exit contour (backPolygon) when the partner
  // lies behind the blow, the entry contour (frontPolygon) when it lies in front; polygon is the fallback.
  function projectionContour(o, source, P) {
    const front = polyToRings(o.frontPolygon), back = polyToRings(o.backPolygon), poly = polyToRings(o.polygon);
    if (!front.length && !back.length) return poly;
    if (!front.length) return back;
    if (!back.length) return front;
    const la = Math.hypot(source.b[0] - source.a[0], source.b[1] - source.a[1]) || 1, stx = (source.b[0] - source.a[0]) / la, stz = (source.b[1] - source.a[1]) / la;
    const nx = -stz, nz = stx;
    const mxP = (P.a[0] + P.b[0]) / 2 - (source.a[0] + source.b[0]) / 2, mzP = (P.a[1] + P.b[1]) / 2 - (source.a[1] + source.b[1]) / 2;
    const sd = mxP * nx + mzP * nz;
    const dir = o.dir || o.direction;
    let exitSide = sd >= 0 ? 1 : -1;
    if (dir && Number.isFinite(dir.x) && Number.isFinite(dir.z)) { const dot = dir.x * nx + dir.z * nz; if (Math.abs(dot) > 1e-4) exitSide = dot > 0 ? 1 : -1; }
    const partnerSide = Math.abs(sd) < .015 ? exitSide : (sd > 0 ? 1 : -1);
    return partnerSide === exitSide ? back : front;
  }
  function ensurePartnerPlan(P, y) {
    try {
      const b = spaces.buildingFor(P) || resolveBuilding(P, null);
      if (!b) return;
      const st = ensureBuilding(b);
      let f = Number.isFinite(y) ? floorIndexForY(st, y) : 0;
      f = clamp(f, 0, st.levels.floors.length - 1);
      planFloor(st, f);
    } catch { /* keep projection alive even if the neighbour plan fails */ }
  }
  function projectOpening(o, source, surfaces) {
    if (!o || o.door) return;       // plan doors stay on their own shared boundary; never duplicated across buildings
    if (o.projectedFrom && state.projected.has(o.id)) return;
    const rgs = openingRings(o); if (!rgs.length) return;
    for (const P of surfaces) {
      if (!isPartner(source, P)) continue;
      const pid = `${o.id}@${P.id}`;
      const existing = openingsFor(P);
      if (existing.some(x => x && (x.id === pid || (x.projectedFrom === o.id && x.surfaceId === P.id)))) continue;
      if (state.projected.has(pid)) state.projected.delete(pid);      // stale projection after restore/mend
      // source local (u,y) -> world -> partner local (u,y); through thickness and offset the partner gets the
      // contour that crosses into it (backPolygon/frontPolygon when present, polygon as fallback).
      const la = Math.hypot(source.b[0] - source.a[0], source.b[1] - source.a[1]) || 1, stx = (source.b[0] - source.a[0]) / la, stz = (source.b[1] - source.a[1]) / la;
      const lb = Math.hypot(P.b[0] - P.a[0], P.b[1] - P.a[1]) || 1, ptx = (P.b[0] - P.a[0]) / lb, ptz = (P.b[1] - P.a[1]) / lb;
      const [py0, py1] = surfaceSpan(P);
      const srcRings = projectionContour(o, source, P);
      const mapRings = rings => rings.map(ring => ring.map(([u, y]) => {
        const wx = source.a[0] + stx * u, wz = source.a[1] + stz * u;
        return [(wx - P.a[0]) * ptx + (wz - P.a[1]) * ptz, y];
      }));
      const clipToPartner = mapped => {
        const clipped = [];
        for (const ring of mapped) {
          let r = clipRingHalf(ring, 0, 0, false); if (r.length < 3) continue;
          r = clipRingHalf(r, 0, lb, true); if (r.length < 3) continue;
          r = clipRingHalf(r, 1, py0, false); if (r.length < 3) continue;
          r = clipRingHalf(r, 1, py1, true); if (r.length < 3) continue;
          if (ringAbsArea(r) > 1e-4) clipped.push(r);
        }
        return clipped;
      };
      const clipped = clipToPartner(mapRings(srcRings));
      if (!clipped.length) continue;
      const poly = clipped.length === 1 ? clipped[0] : clipped;
      // keep the entry and exit contours on the partner too, so mesh, collision and trace share one pair of outlines
      const frontClipped = clipToPartner(mapRings(polyToRings(o.frontPolygon).length ? polyToRings(o.frontPolygon) : srcRings));
      const backClipped = clipToPartner(mapRings(polyToRings(o.backPolygon).length ? polyToRings(o.backPolygon) : srcRings));
      const fp = frontClipped.length ? (frontClipped.length === 1 ? frontClipped[0] : frontClipped) : poly;
      const bp = backClipped.length ? (backClipped.length === 1 ? backClipped[0] : backClipped) : poly;
      const projected = { id: pid, surfaceId: P.id, polygon: poly, frontPolygon: fp, backPolygon: bp, through: o.through !== false, projectedFrom: o.id, kind: o.kind || 'opening', slabId: o.slabId };
      state.projected.add(pid);
      publish({ type: 'opening', opening: projected });
      // The neighbour's plan/rooms are generated when the projected opening reaches the surface listeners
      // (lib/breach-space-rooms.js) or by ensure() on the building; projection itself stays cheap and never
      // adds hidden rooms behind walls that have not been opened yet.
    }
  }
  function notifySurface(surface) {
    for (const fn of state.surfaceListeners) { try { fn(surface); } catch (err) { /* isolate listeners */ } }
  }
  function notifySlab(slab) {
    for (const fn of state.listeners) { try { fn({ slab, polygon: null, building: slab?.building || null, sync: true }); } catch (err) { /* isolate listeners */ } }
  }
  function notifyDoor(door, kind) {
    for (const fn of state.doorListeners) { try { fn(door, kind); } catch (err) { /* isolate listeners */ } }
  }
  function doorHitByDamage(door, openings) {
    const du0 = Math.min(door.u0, door.u1), du1 = Math.max(door.u0, door.u1), dy0 = door.y0, dy1 = door.y1;
    const inRect = (u, y) => u >= du0 - .02 && u <= du1 + .02 && y >= dy0 - .02 && y <= dy1 + .02;
    for (const o of openings) {
      if (!o || o.door || o.through === false) continue;
      const rgs = openingRings(o); if (!rgs.length) continue;
      for (const r of rgs) {
        if (ringsHave(door.u0, door.y0, [r]) || ringsHave(door.u1, door.y0, [r]) || ringsHave(door.u1, door.y1, [r]) || ringsHave(door.u0, door.y1, [r]) || ringsHave((du0 + du1) / 2, (dy0 + dy1) / 2, [r])) return true;
        for (const p of r) if (inRect(p[0], p[1])) return true;
        if (r.length) { let cu = 0, cy = 0; for (const p of r) { cu += p[0]; cy += p[1]; } if (inRect(cu / r.length, cy / r.length)) return true; }
      }
    }
    return false;
  }
  function destroyDoorRecord(door, opts = {}) {
    if (!door || door.destroyed) return false;
    door.destroyed = true; door.open = true; door.state = 'destroyed'; door.anim = false;
    door.opening.state = 'destroyed'; door.opening.closed = false; door.opening.through = true;
    state.activeDoors.delete(door.id);
    if (!opts.noNotify) notifyDoor(door, 'destroyed');
    return true;
  }
  function updateDoorCollision(surface, door) {
    if (!surface) return;
    const boxes = solidIntervals(surface, openingsFor(surface));
    state.solids.set(surface.id, boxes);
    publish({ type: 'surfaceSolids', id: surface.id, surface, solids: boxes });
    registerCollision(surface, boxes);
  }
  function recordSig(rec) {
    if (!rec) return '';
    if (rec._isSlab || (rec.polygon && !(rec.a && rec.b))) {
      const h = rec.holes || []; let last = '';
      if (h.length) { const p = h[h.length - 1]; const pt = Array.isArray(p?.[0]) ? p[0] : p; last = q(pt?.[0] ?? 0) + ',' + q(pt?.[1] ?? 0); }
      return 'h' + h.length + ':' + last;
    }
    return 'o' + openingsFor(rec).map(o => (o && (o.id || o.polygon?.[0]?.[0])) || '').sort().join(',');
  }
  // Optional hook: when the damage store exposes onChange(fn) we follow commits/restores without a global scan,
  // skipping records whose openings/holes we already synced through the regular calls.
  function bindStoreChange() {
    if (state.storeChangeBound || typeof store?.onChange !== 'function') return;
    state.storeChangeBound = true;
    try {
      store.onChange(ev => {
        if (!ev) return;
        const ids = Array.isArray(ev.ids) ? ev.ids : [];
        if (!ids.length) return;
        const changed = [];
        for (const raw of ids) {
          const id = typeof raw === 'object' && raw ? raw.id : raw;
          if (id == null) continue;
          const rec = store.get?.(id) || state.knownSurfaces.get(id) || null;
          if (!rec) continue;
          if (recordSig(rec) !== state.lastSynced.get(id)) changed.push(id);
        }
        if (changed.length) { try { spaces.sync(changed); } catch { /* listener failures stay isolated */ } }
      });
    } catch { state.storeChangeBound = false; }
  }
  function syncSurface(surface, partners) {
    if (!surface) return;
    if (surface.off || surface.removed) {
      state.solids.set(surface.id, []);
      publish({ type: 'surfaceSolids', id: surface.id, surface, solids: [] });
      registerCollision(surface, []);
      notifySurface(surface);
      return;
    }
    let openings = openingsFor(surface);
    // a blow that overlaps a plan door destroys it for good: the door leaf never comes back
    const dset = state.doorsBySurface.get(surface.id);
    if (dset) for (const did of dset) { const d = state.doors.get(did); if (d && !d.destroyed && doorHitByDamage(d, openings)) destroyDoorRecord(d); }
    const originals = openings.filter(o => !o.projectedFrom).sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
    for (const P of partners) if (isPartner(surface, P)) for (const o of originals) projectOpening(o, surface, [P]);
    openings = openingsFor(surface);
    const boxes = solidIntervals(surface, openings);
    state.solids.set(surface.id, boxes);
    state.lastSynced.set(surface.id, recordSig(surface));
    publish({ type: 'surfaceSolids', id: surface.id, surface, solids: boxes });
    registerCollision(surface, boxes);
    notifySurface(surface);
    // partners share the same hole: their collision intervals reflect the projected opening right now
    for (const P of partners) if (isPartner(surface, P)) {
      const po = openingsFor(P);
      const pb = solidIntervals(P, po);
      state.solids.set(P.id, pb);
      state.lastSynced.set(P.id, recordSig(P));
      publish({ type: 'surfaceSolids', id: P.id, surface: P, solids: pb });
      registerCollision(P, pb);
      notifySurface(P);
    }
  }
  function partnersOf(surface, seenIds) {
    const out = [];
    if (!surface?.id) return out;
    const midX = (surface.a[0] + surface.b[0]) / 2, midZ = (surface.a[1] + surface.b[1]) / 2;
    const L = Math.hypot(surface.b[0] - surface.a[0], surface.b[1] - surface.a[1]);
    let cands = null;
    if (typeof store?.near === 'function') { try { cands = store.near(midX, midZ, L / 2 + MAX_OFFSET + 1); } catch { cands = null; } }
    if (!cands) cands = collect(store, 'surfaces');
    for (const P of cands) {
      if (!P || !P.id || P.id === surface.id || P.off || seenIds?.has(P.id)) continue;
      if (P._isSlab || (P.polygon && !(P.a && P.b))) continue;
      if (isPartner(surface, P)) out.push(P);
    }
    // also look among surfaces the model already knows (projected copies might not be in a fixture store index)
    if (cands === null || !isDamageStore) for (const P of state.knownSurfaces.values()) {
      if (!P || !P.id || P.id === surface.id || seenIds?.has(P.id)) continue;
      if (P._isSlab || (P.polygon && !(P.a && P.b))) continue;
      if (isPartner(surface, P) && !out.includes(P)) out.push(P);
    }
    return out;
  }
  spaces.sync = function sync(ids) {
    for (const fn of state.batchListeners) fn(true);
    try { return syncNow(ids); }
    finally { for (const fn of state.batchListeners) { try { fn(false); } catch (err) { /* isolate listeners */ } } }
  };
  function syncNow(ids) {
    bindStoreChange();
    let want = null;
    if (ids !== undefined && ids !== null) {
      const list = Array.isArray(ids) || ids instanceof Set ? [...ids] : [ids];
      want = new Set();
      for (const id of list) {
        if (typeof id === 'object' && id) { if (id.id !== undefined) want.add(id.id); continue; }
        want.add(id);
        const op = state.openings.get(id);
        if (op?.surfaceId) want.add(op.surfaceId);
        if (!op && !isDamageStore) { const o = findById(store, 'openings', id); if (o?.surfaceId) want.add(o.surfaceId); }
      }
    }
    const all = [];
    if (!want) {
      for (const s of collect(store, 'surfaces')) if (s?.id) all.push(s);
      for (const s of collect(store, 'slabs')) if (s?.id) all.push(s);
      for (const s of state.knownSurfaces.values()) if (s?.id && !all.includes(s)) all.push(s);
    } else {
      for (const id of want) {
        let rec = state.knownSurfaces.get(id) || store?.get?.(id) || null;
        if (!rec) {
          let s = collect(store, 'surfaces').find(x => x?.id === id) || collect(store, 'slabs').find(x => x?.id === id);
          if (!s) for (const st of state.buildings.values()) for (const sl of st.slabs.values()) if (sl?.id === id) { s = sl; break; }
          if (s) rec = s;
        }
        if (rec) all.push(rec);
      }
    }
    const surfaces = [], slabs = [];
    for (const s of all) {
      if (!s?.id) continue;
      indexSurface(s);
      if (s._isSlab || (s.polygon && !(s.a && s.b))) { if (!slabs.includes(s)) slabs.push(s); }
      else if (!surfaces.includes(s)) surfaces.push(s);
    }
    const seen = new Set(), work = [], partnerMap = new Map();
    for (const s of surfaces) {
      if (seen.has(s.id)) continue;
      const partners = partnersOf(s, null).filter(P => P.id !== s.id);
      // include a partner surface only when it is selected/known; partners are synced through syncSurface too
      partnerMap.set(s.id, partners);
      seen.add(s.id); work.push(s);
      for (const P of partners) if (!seen.has(P.id) && want?.has(P.id)) { seen.add(P.id); work.push(P); partnerMap.set(P.id, partnersOf(P, null).filter(Q => Q.id !== P.id)); }
    }
    for (const s of work) syncSurface(s, partnerMap.get(s.id) || []);
    for (const slab of slabs) {
      state.solids.set(slab.id, []);
      // shared slab record: the hole list is the same one read by the floor above and the ceiling below; keep the
      // signature so an optional store.onChange does not re-notify an unchanged hole list.
      state.lastSynced.set(slab.id, recordSig(slab));
      notifySlab(slab);
    }
    return work.map(s => s.id).concat(slabs.map(s => s.id));
  }
  spaces.addOpening = function addOpening(opening) {
    if (!opening) return false;
    const s = opening.surfaceId ? (state.knownSurfaces.get(opening.surfaceId) || store?.get?.(opening.surfaceId)) : null;
    const exists = s ? openingsFor(s).some(o => o && (o.id === opening.id || (o.surfaceId === opening.surfaceId && o.id === opening.id))) : listOpenings().some(o => o && o.id === opening.id);
    if (exists) return false;
    publish({ type: 'opening', opening });
    return true;
  };
  spaces.openingsFor = id => {
    const s = state.knownSurfaces.get(id) || (store?.get ? store.get(id) : null) || findById(store, 'surfaces', id) || { id };
    return openingsFor(s);
  };
  // ---- doors: visible frames/leaves/handles are in lib/breach-space-rooms.js; state and collision live here ----
  spaces.doors = () => [...state.doors.values()];
  spaces.doorState = id => state.doors.get(typeof id === 'object' ? id?.id : id) || null;
  spaces.onDoorChange = fn => { state.doorListeners.add(fn); return () => state.doorListeners.delete(fn); };
  spaces.doorsForSurface = id => [...(state.doorsBySurface.get(id) || [])].map(id => state.doors.get(id)).filter(Boolean);
  spaces.isDoorOpen = id => { const d = state.doors.get(typeof id === 'object' ? id?.id : id); return !!d && !!(d.open || d.destroyed); };
  // Nearest closed door in reach of a walker at (x, z, feet height y); used by the E / touch action.
  spaces.doorAt = function doorAt(x, z, y, reach = 2.4) {
    let best = null, bd = reach;
    for (const d of state.doors.values()) {
      if (!d || d.destroyed || d.open) continue;
      if (Number.isFinite(y) && (y > d.y1 + .05 || y + 2.0 < d.y0)) continue;
      const dx = x - d.cx, dz = z - d.cz, dist = Math.hypot(dx, dz);
      if (dist > bd) continue;
      bd = dist; best = d;
    }
    return best ? { id: best.id, x: best.cx, z: best.cz, y: (best.y0 + best.y1) / 2, label: 'Apri la porta', door: best } : null;
  };
  spaces.openDoor = function openDoor(id) {
    const d = typeof id === 'object' && id ? (id.id ? state.doors.get(id.id) || (id.door || null) : null) : state.doors.get(id);
    if (!d || d.destroyed) return false;
    if (d.open) return true;
    d.open = true; d.state = 'open'; d.anim = true;
    d.opening.closed = false; d.opening.state = 'open';
    state.activeDoors.add(d.id);
    updateDoorCollision(d.surface);
    notifyDoor(d, 'open');
    try { ctx?.audio?.play?.('door', .8, { x: d.cx, z: d.cz }); } catch { /* audio optional */ }
    return true;
  };
  spaces.destroyDoor = function destroyDoor(id, opts = {}) {
    const d = typeof id === 'object' && id ? (id.id ? state.doors.get(id.id) || (id.door || null) : null) : state.doors.get(id);
    if (!d || d.destroyed) return false;
    destroyDoorRecord(d);
    updateDoorCollision(d.surface);
    if (opts.notifySurface !== false) notifySurface(d.surface);
    return true;
  };
  // Advances the swing of opening doors (called once per frame from controls); no work when none is swinging.
  spaces.updateDoors = function updateDoors(dt) {
    if (!state.activeDoors.size) return;
    const step = Math.max(0, Number.isFinite(dt) ? dt : 0) / .32;
    for (const id of state.activeDoors) {
      const d = state.doors.get(id);
      if (!d || d.destroyed) { state.activeDoors.delete(id); continue; }
      d.openT = Math.min(1, d.openT + step);
      notifyDoor(d, 'anim');
      if (d.openT >= 1) { d.openT = 1; d.anim = false; state.activeDoors.delete(id); }
    }
  };
  spaces.solidsFor = id => {
    const cached = state.solids.get(id) || findById(store, 'surfaces', id)?.solids;
    if (cached) return cached;
    const s = state.knownSurfaces.get(id) || (store?.get ? store.get(id) : null) || findById(store, 'surfaces', id) || state.openings.get(id);
    if (s && s.a && s.b) return solidIntervals(s, openingsFor(s));
    return [];
  };

  // ---- slabs and holes -----------------------------------------------------
  function resolveSlab(input, hit) {
    if (!input) return null;
    if (typeof input === 'string' || typeof input === 'number') {
      for (const st of state.buildings.values()) if (eligibleBuilding(st.b)) for (const s of st.slabs.values()) if (s.id === input) return { st, slab: s };
      const s = findById(store, 'slabs', input);
      if (s) { const b = s.buildingRef && eligibleBuilding(s.buildingRef) ? s.buildingRef : null; return { st: b ? ensureBuilding(b) : null, slab: s }; }
      return null;
    }
    if (input.id && Array.isArray(input.holes) && ('y1' in input)) {
      for (const st of state.buildings.values()) if (eligibleBuilding(st.b)) for (const s of st.slabs.values()) if (s.id === input.id) return { st, slab: s };
      const b = input.buildingRef && eligibleBuilding(input.buildingRef) ? input.buildingRef : null;
      return { st: b ? ensureBuilding(b) : null, slab: input };
    }
    const h = hit || input;
    let st = null;
    const explicit = [h.building, h.buildingRef];
    for (const c of explicit) {
      const b = eligibleCandidate(c);
      if (b) { st = ensureBuilding(b); break; }
    }
    if (!st && h.buildingId && state.buildings.has(h.buildingId)) {
      const cand = state.buildings.get(h.buildingId);
      if (cand && eligibleBuilding(cand.b)) st = cand;
    }
    // no proximity inference from the hit point for orphan slabs or triangle-only records
    if (!st) return null;
    if (h.slabId) { const slab = [...st.slabs.values()].find(s => s.id === h.slabId) || findById(store, 'slabs', h.slabId); if (slab) return { st, slab }; }
    const lv = st.levels, y = h.y;
    // nearest storey boundary to the hit height (ceiling/floor plane)
    let best = null, bd = Infinity;
    for (const slab of st.slabs.values()) {
      const d = Math.min(Math.abs(slab.y1 - y), Math.abs(slab.y0 - y), Math.abs((slab.y1 + slab.y0) / 2 - y));
      if (d < bd) { bd = d; best = slab; }
    }
    if (best && bd > 1.2) {
      // find the boundary index closest to y and create it if the plan has not done so yet
      let idx = 0, dd = Infinity;
      const bounds = lv.boundaries;
      for (let i = 0; i < bounds.length; i++) if (Math.abs(bounds[i] - y) < dd) { dd = Math.abs(bounds[i] - y); idx = i; }
      if (dd <= 1.2) best = ensureSlab(st, idx);
    }
    return best ? { st, slab: best } : null;
  }
  function holePolygon(h) {
    if (h && Array.isArray(h.polygon) && h.polygon.length) {
      const p = h.polygon; return typeof p[0][0] === 'number' ? p : p[0];
    }
    const x = h.x, z = h.z, r = Number.isFinite(h.radius) ? h.radius : (Number.isFinite(h.r) ? h.r : 1.05 + (h.blast ? .35 : .2));
    const seed = Number.isFinite(h.seed) ? h.seed : hashString(`${q(x)},${q(z)}`) % 1000 / 1000;
    const n = 14, ring = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, rr = r * (1 + .12 * Math.sin(a * 5 + seed * 6.28) + .08 * Math.sin(a * 9 + seed * 12.56));
      ring.push([x + Math.cos(a) * rr, z + Math.sin(a) * rr]);
    }
    return ring;
  }
  spaces.openSlab = function openSlab(input, polygon, hit) {
    const res = resolveSlab(input, hit); if (!res || !res.st || !eligibleBuilding(res.st.b)) return null;
    const { st, slab } = res;
    let poly = polygon && polygon.length ? (typeof polygon[0][0] === 'number' ? polygon : polygon[0]) : null;
    let center = null;
    if (!poly) { const h = (input && input.x !== undefined) ? input : (hit || input || {}); if (!Number.isFinite(h.x) || !Number.isFinite(h.z)) return null; poly = holePolygon(h); center = [h.x, h.z]; }
    // same spot from below and from above: one hole, never two
    const c = center || ringCentroid(poly);
    const holes = collect(store, 'slabs').find(s => s && s.id === slab.id)?.holes || slab.holes || [];
    // (hit.grow: a wider blast over a small old hole, skipped only when it would open less than about a tenth more)
    for (const h of holes) if (h && (hit?.grow ? poly.every(p => pointInRings(c[0] + (p[0] - c[0]) * .9, c[1] + (p[1] - c[1]) * .9, h)) : pointInRings(c[0], c[1], h))) return { slab, polygon: h, created: false };
    publish({ type: 'slabHole', slabId: slab.id, slab, polygon: poly });
    // make sure our cached record exposes the same shared list (store may replace the record object)
    const cur = findById(store, 'slabs', slab.id);
    if (cur && cur !== slab) { if (!Array.isArray(cur.holes)) cur.holes = []; if (!cur.holes.includes(poly)) cur.holes.push(poly); st.slabs.set([...st.slabs.entries()].find(([, v]) => v === slab)?.[0] ?? 0, cur); }
    else if (Array.isArray(slab.holes) && !slab.holes.includes(poly)) slab.holes.push(poly);
    else if (!Array.isArray(slab.holes)) slab.holes = [poly];
    for (const fn of state.listeners) { try { fn({ slab, polygon: poly, building: st.id }); } catch { /* ignore */ } }
    return { slab, polygon: poly, created: true };
  };
  spaces.addHole = (slabId, polygon) => spaces.openSlab(slabId, polygon);
  spaces.slabFor = (building, boundary) => {
    let st = typeof building === 'string' ? state.buildings.get(building) : null;
    if (!st && building && Array.isArray(building.p) && eligibleBuilding(building)) st = ensureBuilding(building);
    if (!st || !eligibleBuilding(st.b)) return null;
    return st.slabs.get(boundary) || null;
  };
  spaces.ensureSlab = (building, boundary) => {
    let st = building && Array.isArray(building.p) ? (eligibleBuilding(building) ? ensureBuilding(building) : null) : (typeof building === 'string' ? state.buildings.get(building) : null);
    return st && eligibleBuilding(st.b) ? ensureSlab(st, boundary) : null;
  };
  spaces.slabsFor = building => {
    let st = typeof building === 'string' ? state.buildings.get(building) : building && Array.isArray(building.p) ? (eligibleBuilding(building) ? ensureBuilding(building) : null) : null;
    if (!st || !eligibleBuilding(st.b)) return [];
    const out = []; for (let i = 0; i <= st.levels.floors.length; i++) out.push(ensureSlab(st, i)); return out;
  };
  spaces.planFor = (building, floor = 0) => {
    const st = building && Array.isArray(building.p) ? (eligibleBuilding(building) ? ensureBuilding(building) : null) : (typeof building === 'string' ? state.buildings.get(building) : null);
    if (!st || !eligibleBuilding(st.b)) return null;
    return st.plans.get(floor) || planFloor(st, floor);
  };
  function floorIndexForY(st, y) {
    let best = 0, bd = Infinity;
    for (const f of st.levels.floors) { const d = y < f.y1 && y >= f.y0 ? 0 : Math.min(Math.abs(y - f.y0), Math.abs(y - f.y1)); if (d < bd) { bd = d; best = f.index; } }
    return best;
  }
  function floorIndexForSlab(st, slab) {
    // Boundary index (0 ground .. floors.length roof), not a clamped room floor: the roof slab must only build
    // the top storey below it and never a phantom storey in the middle of the building.
    let best = 0, bd = Infinity;
    for (let i = 0; i <= st.levels.floors.length; i++) {
      const s = st.slabs.get(i); if (!s) continue;
      if (s === slab || (slab.id && s.id === slab.id)) return i;
      const d = Math.abs((slab.y1 ?? s.y1) - s.y1);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  spaces.buildingFor = input => {
    if (!input) return null;
    if (Array.isArray(input.p)) return eligibleBuilding(input) ? input : null;
    if (input.buildingRef && Array.isArray(input.buildingRef.p)) return eligibleBuilding(input.buildingRef) ? input.buildingRef : null;
    if (input.building && Array.isArray(input.building.p)) return eligibleBuilding(input.building) ? input.building : null;
    if (input.b && Array.isArray(input.b.p)) return eligibleBuilding(input.b) ? input.b : null;
    if (typeof input === 'string') { const st = state.buildings.get(input); if (st) return eligibleBuilding(st.b) ? st.b : null; }
    if (input.id && state.buildings.has(input.id)) { const st = state.buildings.get(input.id); return eligibleBuilding(st.b) ? st.b : null; }
    return resolveBuilding(input, null);
  };
  spaces.ensureFloor = (building, floor = 0) => {
    const b = spaces.buildingFor(building); if (!b || !eligibleBuilding(b)) return null;
    const st = ensureBuilding(b);
    return planFloor(st, clamp(floor, 0, st.levels.floors.length - 1));
  };
  spaces.floorForY = (building, y) => {
    const b = spaces.buildingFor(building); if (!b || !eligibleBuilding(b)) return 0;
    const st = ensureBuilding(b);
    return clamp(Math.floor(typeof y === 'number' ? floorIndexForY(st, y) : 0), 0, st.levels.floors.length - 1);
  };
  spaces.levelsOf = building => {
    const b = spaces.buildingFor(building); if (!b || !eligibleBuilding(b)) return null;
    const st = ensureBuilding(b);
    return { floors: st.levels.floors, boundaries: st.levels.boundaries, usable: st.levels.usable, h: st.levels.h };
  };
  spaces.slabsOfSpace = space => {
    if (!space) return {};
    const b = spaces.buildingFor(space); if (!b || !eligibleBuilding(b)) return {};
    const st = ensureBuilding(b);
    return { floor: st.slabs.get(space.floor) || ensureSlab(st, space.floor), ceiling: st.slabs.get(space.floor + 1) || ensureSlab(st, space.floor + 1) };
  };
  spaces.slabsForBuilding = building => {
    const b = spaces.buildingFor(building); if (!b || !eligibleBuilding(b)) return [];
    const st = ensureBuilding(b);
    const out = []; for (let i = 0; i <= st.levels.floors.length; i++) out.push(ensureSlab(st, i)); return out;
  };
  spaces.floorIndexForSlab = (buildingOrSlab, slab) => {
    if (slab) { const b = spaces.buildingFor(buildingOrSlab); if (!b || !eligibleBuilding(b)) return -1; return floorIndexForSlab(ensureBuilding(b), slab); }
    const slabRec = buildingOrSlab; if (!slabRec) return -1;
    for (const st of state.buildings.values()) if (eligibleBuilding(st.b)) for (const [i, s] of st.slabs) if (s === slabRec || s.id === slabRec.id) return i;
    return -1;
  };
  spaces.spacesOnFloor = (building, floor) => {
    const b = spaces.buildingFor(building); if (!b || !eligibleBuilding(b)) return [];
    const st = ensureBuilding(b);
    const plan = planFloor(st, clamp(floor, 0, st.levels.floors.length - 1));
    return plan ? plan.spaces : [];
  };

  // ---- ensure(surface, hit) ------------------------------------------------
  function eligibleCandidate(c) {
    if (!c) return null;
    if (typeof c === 'object') {
      const b = Array.isArray(c.p) ? c : (c.b && Array.isArray(c.b.p) ? c.b : null);
      return eligibleBuilding(b) ? b : null;
    }
    if (typeof c === 'string') {
      const st = state.buildings.get(c);
      if (st && eligibleBuilding(st.b)) return st.b;
    }
    return null;
  }
  function resolveBuilding(surface, hit) {
    if (surface?.id && !surface.buildingRef && store?.get) { const rec = store.get(surface.id); if (rec && rec !== surface && rec.buildingRef) surface = rec; }
    const cands = [surface?.buildingRef, surface?.building, surface?.owner, hit?.building, hit?.buildingRef];
    for (const c of cands) { const b = eligibleCandidate(c); if (b) return b; }
    if (surface?.owners) for (const o of surface.owners) { const b = eligibleCandidate(o); if (b) return b; }
    // No proximity inference from the hit point: surfaces/triangles without a valid building (hand-made
    // triangles, orphan collisions, synthetic owners) must not generate rooms on a neighbouring building.
    if (surface?.id) {
      for (const [bid, set] of state.surfacesByBuilding) if (set.has(surface.id)) { const st = state.buildings.get(bid); if (st && eligibleBuilding(st.b)) return st.b; }
      for (const st of state.buildings.values()) if (eligibleBuilding(st.b)) for (const p of st.plans.values()) if (p.boundaries.some(s => s.id === surface.id)) return st.b;
    }
    return null;
  }
  spaces.ensure = function ensure(surface, hit) {
    bindStoreChange();
    // Legacy Wall breaches keep their own room/collision pipeline (safe fallback until fully migrated).
    if (surface?.legacyBreach || (typeof surface?.applyDamage === 'function' && surface?.grid)) return null;
    // A slab hit can arrive with the slab record itself: its floor plan (and the neighbouring floors) exists on demand.
    if (surface && (surface._isSlab || (surface.polygon && !(surface.a && surface.b)) || ((('holes' in surface) || surface.kind === 'slab' || surface.kind === 'ground' || surface.kind === 'roof') && !surface.a && !surface.p))) {
      const r = resolveSlab(surface, hit);
      if (r?.st && eligibleBuilding(r.st.b)) {
        const st = r.st, idx = floorIndexForSlab(st, r.slab);
        const plan = planFloor(st, clamp(idx, 0, st.levels.floors.length - 1));
        if (state.released.has(st.id)) { state.released.delete(st.id); for (const pl of st.plans.values()) activatePlanCollision(pl); }
        return plan;
      }
      return null;
    }
    let b = resolveBuilding(surface, hit);
    if (!b) return null;
    if (!eligibleBuilding(b)) return null;
    const st = ensureBuilding(b);
    if (state.released.has(st.id)) {
      state.released.delete(st.id);
      for (const pl of st.plans.values()) activatePlanCollision(pl);
    }
    let floor = 0;
    if (Number.isInteger(hit?.floor)) floor = hit.floor;
    else if (Number.isFinite(hit?.y)) floor = floorIndexForY(st, hit.y);
    else if (Number.isInteger(surface?.floor)) floor = surface.floor;
    floor = clamp(floor, 0, st.levels.floors.length - 1);
    const plan = planFloor(st, floor);
    // A/B shared perimeter: the neighbour's plan (and so its interior) exists from the first blow too, whichever
    // copy or hit kind opened it.
    try {
      indexSurface(surface);
      for (const P of partnersOf(surface, null)) if (P?.a && P?.b) { indexSurface(P); ensurePartnerPlan(P, hit?.y); }
    } catch { /* partner discovery is best effort */ }
    if (hit && (hit.kind === 'slab' || hit.kind === 'ceiling' || hit.kind === 'floor')) spaces.openSlab(surface, null, hit);
    return plan;
  };

  // ---- blocking / trace ----------------------------------------------------
  // Intersect segment with a surface's solid box (real thickness, openings subtracted).
  function hitSurface(s, x0, y0, z0, x1, y1, z1) {
    if (!s || s.off || s.removed || !s.a || !s.b) return null;
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, loc = surfaceLocal(s, x0, z0);
    const dU = dx * loc.tx + dz * loc.tz, dW = dx * -loc.tz + dz * loc.tx, dY = dy;
    const th = Number.isFinite(s.thickness) && s.thickness > 0 ? s.thickness : .42, half = th / 2;
    const [sy0, sy1] = surfaceSpan(s);
    let tmin = 0, tmax = 1, axis = -1, sign = 0;
    const clip = (p0, d, lo, hi, ax) => {
      if (Math.abs(d) < 1e-12) return p0 >= lo - 1e-7 && p0 <= hi + 1e-7;
      let ta = (lo - p0) / d, tb = (hi - p0) / d; if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
      if (ta > tmin) { tmin = ta; axis = ax; sign = d > 0 ? -1 : 1; }
      if (tb < tmax) tmax = tb;
      return tmin <= tmax + 1e-7;
    };
    if (!clip(loc.u, dU, 0, loc.L, 0)) return null;
    if (!clip(loc.w, dW, -half, half, 1)) return null;
    if (!clip(y0, dY, sy0, sy1, 2)) return null;
    if (tmax < 0 || tmin > 1) return null;
    const t = Math.max(0, Math.min(1, tmin));
    const hx = x0 + dx * t, hy = y0 + dy * t, hz = z0 + dz * t;
    const u = (hx - s.a[0]) * loc.tx + (hz - s.a[1]) * loc.tz;
    if (u < -1e-4 || u > loc.L + 1e-4) return null;
    if (store?.airAt?.(s, (hx - s.a[0]) * loc.tx + (hz - s.a[1]) * loc.tz, hy)) return null;      // an arcade: air
    // through openings: entry and exit inside the opening contour (front/back when a thick wall gives them) let the ray pass
    const ops = openingsFor(s);
    if (ops.length) {
      const tExit = Math.max(t, Math.min(1, tmax)), ex = x0 + dx * tExit, ey = y0 + dy * tExit, ez = z0 + dz * tExit;
      const u2 = (ex - s.a[0]) * loc.tx + (ez - s.a[1]) * loc.tz;
      for (const o of ops) if (openingPasses(o, u, hy, u2, ey)) return null;
    }
    let nx, ny = 0, nz;
    if (axis === 1) { nx = -loc.tz * sign; nz = loc.tx * sign; }
    else if (axis === 0) { nx = loc.tx * sign; nz = loc.tz * sign; }
    else if (axis === 2) { nx = 0; ny = sign; nz = 0; }
    else { nx = -dx || 1; nz = -dz; }
    return { kind: 'surface', t, x: hx, y: hy, z: hz, nx, ny, nz, id: s.id, surface: s, slab: null };
  }
  function hitSlab(s, x0, y0, z0, x1, y1, z1) {
    if (!s || s.off || s.removed) return null;
    const sy0 = Number.isFinite(s.y0) ? s.y0 : -1e9, sy1 = Number.isFinite(s.y1) ? s.y1 : 1e9;
    const dy = y1 - y0; if (Math.abs(dy) < 1e-10) return null;
    const tA = (sy0 - y0) / dy, tB = (sy1 - y0) / dy, tE = Math.min(tA, tB), tX = Math.max(tA, tB);
    if (tX < 0 || tE > 1) return null;
    const t = Math.max(0, tE); if (t > 1) return null;
    const hx = x0 + (x1 - x0) * t, hz = z0 + (z1 - z0) * t;
    if (!slabIntactAt(s, hx, hz)) return null;
    const ny = dy < 0 ? 1 : -1;
    return { kind: 'slab', t, x: hx, y: y0 + dy * t, z: hz, nx: 0, ny, nz: 0, id: s.id, surface: null, slab: s };
  }
  const trace = spaces.trace = function trace(x0, y0, z0, x1, y1, z1) {
    let best = null;
    const minX = Math.min(x0, x1) - .6, maxX = Math.max(x0, x1) + .6, minZ = Math.min(z0, z1) - .6, maxZ = Math.max(z0, z1) + .6;
    let cands = null;
    if (typeof store?.nearBBox === 'function') { try { cands = store.nearBBox(minX, minZ, maxX, maxZ); } catch { cands = null; } }
    if (cands) {
      const seenS = new Set(), seenSlab = new Set();
      for (const s of cands) {
        if (!s || !s.id) continue;
        if (s._isSlab || (s.polygon && !(s.a && s.b))) {
          if (seenSlab.has(s.id)) continue; seenSlab.add(s.id);
          const h = hitSlab(s, x0, y0, z0, x1, y1, z1); if (h && (!best || h.t < best.t - 1e-7)) best = h;
        } else {
          if (seenS.has(s.id)) continue; seenS.add(s.id);
          const h = hitSurface(s, x0, y0, z0, x1, y1, z1); if (h && (!best || h.t < best.t - 1e-7)) best = h;
        }
      }
      // fixture stores only: planned boundaries not in the store index
      if (!isDamageStore) for (const s of state.knownSurfaces.values()) {
        if (!s || seenS.has(s.id) || s._isSlab) continue;
        const h = hitSurface(s, x0, y0, z0, x1, y1, z1); if (h && (!best || h.t < best.t - 1e-7)) best = h;
      }
      return best;
    }
    const allSurfaces = collect(store, 'surfaces').concat([...state.knownSurfaces.values()].filter(s => !collect(store, 'surfaces').includes(s)));
    for (const s of allSurfaces) { const h = hitSurface(s, x0, y0, z0, x1, y1, z1); if (h && (!best || h.t < best.t - 1e-7)) best = h; }
    const allSlabs = [];
    for (const st of state.buildings.values()) for (const s of st.slabs.values()) allSlabs.push(s);
    for (const s of collect(store, 'slabs')) if (!allSlabs.includes(s) && s?.polygon) allSlabs.push(s);
    for (const s of allSlabs) { const h = hitSlab(s, x0, y0, z0, x1, y1, z1); if (h && (!best || h.t < best.t - 1e-7)) best = h; }
    return best;
  };
  spaces.blocked = function blocked(x0, y0, z0, x1, y1, z1) {
    return !!trace(x0, y0, z0, x1, y1, z1);
  };

  // ---- cleanup / rollback --------------------------------------------------
  spaces.removeBuilding = function removeBuilding(bOrId) {
    const bid = typeof bOrId === 'string' ? bOrId : buildingId(bOrId), st = state.buildings.get(bid);
    if (!st) return false;
    if (st.storey && ctx?.geo) ctx.geo.removeStorey(st.storey);
    for (const s of state.knownSurfaces.values()) if (s.building === bid && ctx?.geo?.removeSurfaceWalls) ctx.geo.removeSurfaceWalls(s.id);
    state.buildings.delete(bid); return true;
  };
  spaces.dispose = function dispose() {
    for (const st of state.buildings.values()) if (st.storey && ctx?.geo) ctx.geo.removeStorey(st.storey);
    if (ctx?.geo?.removeSurfaceWalls) for (const id of state.knownSurfaces.keys()) ctx.geo.removeSurfaceWalls(id);
    state.buildings.clear(); state.knownSurfaces.clear(); state.solids.clear(); state.listeners.clear();
  };
  spaces.listSpaces = (building, floor) => {
    const b = typeof building === 'string' ? (state.buildings.get(building)?.b || null) : (building && Array.isArray(building.p) ? building : null);
    if (!b || !eligibleBuilding(b)) return [];
    const st = ensureBuilding(b);
    if (Number.isInteger(floor)) { const pl = st.plans.get(floor) || planFloor(st, floor); return pl ? pl.spaces : []; }
    const out = []; for (let f = 0; f < st.levels.floors.length; f++) { const pl = st.plans.get(f) || planFloor(st, f); if (pl) out.push(...pl.spaces); } return out;
  };
  spaces.partners = function partners(surface) {
    const all = collect(store, 'surfaces'); return all.filter(s => isPartner(surface, s));
  };
  spaces.levels = building => { const b = spaces.buildingFor(building); return b && eligibleBuilding(b) ? ensureBuilding(b).levels : null; };

  // A's store commits damage through store.spaces: bind ourselves when it has no spatial model yet.
  if (store && typeof store === 'object' && store.spaces == null) store.spaces = spaces;
  // Parkour, controls and weapons find the model through ctx.spaces (or ctx.breach.spaces).
  if (ctx && typeof ctx === 'object') { if (!ctx.spaces) ctx.spaces = spaces; if (ctx.breach && !ctx.breach.spaces) ctx.breach.spaces = spaces; }
  return spaces;
}
