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
const TARGET_W = 4.8, TARGET_D = 4.4, MAX_AREA = 19, MIN_AREA = 1.1, MAX_ROOMS = 28;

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
function clipRingsHalf(rings, axis, val, keepLess) {
  const out = [];
  for (let i = 0; i < rings.length; i++) {
    const r = clipRingHalf(rings[i], axis, val, keepLess);
    if (r.length < 3) continue;
    if (i === 0) { if (ringAbsArea(r) < 1e-5) return []; out.push(r); }
    else if (ringAbsArea(r) > 1e-4) out.push(r);
  }
  return out;
}
export function clipRingsRect(rings, u0, u1, v0, v1) {
  let r = clipRingsHalf(rings, 0, u0, false); if (!r.length) return [];
  r = clipRingsHalf(r, 0, u1, true); if (!r.length) return [];
  r = clipRingsHalf(r, 1, v0, false); if (!r.length) return [];
  r = clipRingsHalf(r, 1, v1, true); return r;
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
function frameOf(b) {
  // principal axis: the longest outer edge, canonicalised by the canonical footprint (stable)
  const ring = (b.p && b.p[0]) || []; let best = 0, ang = 0;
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
  // Returns a list of polygons; every polygon is a ring-set [outer, ...holes] in world (x,z).
  if (floorIndex === 0 && b.gf && Array.isArray(b.gf.g) && b.gf.g.length) {
    const polys = b.gf.g.filter(p => Array.isArray(p) && p.length && p[0] && p[0].length >= 3);
    if (polys.length) return polys;
  }
  return [b.p];
}
function footprintHas(b, x, z) {
  if (b.gf && Array.isArray(b.gf.g)) for (const p of b.gf.g) if (pointInRings(x, z, p)) return true;
  if (b.p && inPoly(x, z, b.p)) return true;
  return false;
}

// ---- deterministic guillotine partition ------------------------------------
function subdivide(ringsWorld, frame, rand, counter) {
  const rings = [ringsWorld[0].map(frame.toLocal), ...ringsWorld.slice(1).map(r => r.map(frame.toLocal))];
  const leaves = [];
  const rec = (rs, depth) => {
    if (!rs.length) return;
    const bb = ringsBBox(rs), area = polygonArea(rs);
    if (area < .06) return;
    const small = bb.w <= TARGET_W + 1e-6 && bb.h <= TARGET_D + 1e-6 && area <= MAX_AREA;
    if (small || depth >= 7 || counter.n >= MAX_ROOMS) { leaves.push({ rings: rs, bbox: bb, area }); return; }
    const axis = bb.w >= bb.h ? 0 : 1, span = axis === 0 ? bb.w : bb.h, lo = axis === 0 ? bb.x0 : bb.z0;
    if (span < MIN_SIDE * 2 + .15) { leaves.push({ rings: rs, bbox: bb, area }); return; }
    // candidate cuts in the longer direction (parallel to the building's principal axes), deterministic per region
    const jitter = (rand() - .5) * .22, base = .5 + jitter;
    const cands = [base, .5, .42, .58, .35, .65].map(t => lo + span * clamp(t, .28, .72));
    let best = null;
    for (const val of cands) {
      const a = clipRingsHalf(rs, axis, val, true), b = clipRingsHalf(rs, axis, val, false);
      if (!a.length || !b.length) continue;
      const ba = ringsBBox(a), bb2 = ringsBBox(b), aa = polygonArea(a), ab = polygonArea(b);
      if (aa < MIN_AREA || ab < MIN_AREA) continue;
      // minimum 1 m per room side; a residual sliver stays merged with its neighbour instead of becoming a tiny room
      if (Math.min(ba.w, ba.h) < MIN_SIDE - 1e-6 || Math.min(bb2.w, bb2.h) < MIN_SIDE - 1e-6) continue;
      // reject cuts that only shave a thin strip off a larger room unless the strip itself is a real room
      if (Math.min(aa, ab) / Math.max(aa, ab) < .12) continue;
      best = [a, b]; break;
    }
    if (!best) { leaves.push({ rings: rs, bbox: bb, area }); return; }
    rec(best[0], depth + 1); rec(best[1], depth + 1);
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
      existing = { id, owners: [st.id], building: st.id, buildingRef: b, kind: boundary === 0 ? 'ground' : boundary >= st.levels.floors.length ? 'roof' : 'slab', polygon: b.p, y0, y1, holes: [] };
      publish({ type: 'slab', slab: existing });
      // Against A's store the authoritative slab record is the one it registered (same id, same shared holes list).
      if (store?.slabs instanceof Map && store.slabs.has(id)) existing = store.slabs.get(id);
    } else {
      if (!Array.isArray(existing.holes)) existing.holes = [];
      if (!existing.polygon) existing.polygon = b.p;
      if (!existing.buildingRef) existing.buildingRef = b;
    }
    st.slabs.set(boundary, existing);
    return existing;
  }

  function planFloor(st, floorIndex) {
    if (st.plans.has(floorIndex)) return st.plans.get(floorIndex);
    const b = st.b, bid = st.id, lv = st.levels;
    // All structural slabs of the building exist from the first damage on that floor (one per storey boundary);
    // plans and meshes/furniture are still generated only for the damaged floor.
    for (let i = 0; i <= lv.floors.length; i++) ensureSlab(st, i);
    const floor = lv.floors[clamp(floorIndex, 0, lv.floors.length - 1)];
    // Manual interiors already present on this floor (hand-made places, previous plans in the store) are kept as they are.
    const manual = collect(store, 'spaces').filter(s => s && s.floor === floor.index && (s.building === bid || s.building === b || s.buildingRef === b) && s.polygon);
    if (manual.length) {
      const plan = { building: bid, buildingRef: b, floor: floor.index, y0: floor.y0, y1: floor.y1, spaces: manual, boundaries: [], doors: [], slabs: [st.slabs.get(floor.index), st.slabs.get(floor.index + 1)], manual: true };
      st.plans.set(floor.index, plan); registerStorey(st); return plan;
    }
    const frame = frameOf(b), polys = footprintFor(b, floor.index);
    const leaves = [];
    for (let pi = 0; pi < polys.length; pi++) {
      const rnd = rngFor(hashSeed(`${bid}:${floor.index}:${pi}:plan`));
      const counter = { n: leaves.length };
      const got = subdivide(polys[pi], frame, rnd, counter);
      for (const leaf of got) { leaf.poly = [leaf.rings[0].map(frame.toWorld), ...leaf.rings.slice(1).map(r => r.map(frame.toWorld))]; leaves.push(leaf); }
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
    const plan = { building: bid, buildingRef: b, floor: floor.index, y0: floor.y0, y1: floor.y1, spaces: floorSpaces, boundaries: [], doors: [], slabs: [] };
    // Every boundary between two rooms is one shared surface with coincident doors.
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
            const opening = { id: oid, surfaceId: sid, polygon, through: true, door: true, kind: 'door' };
            const pa = [a[0] + tx * uStart, a[1] + tz * uStart], pb = [a[0] + tx * uEnd, a[1] + tz * uEnd];
            const da = { id: oid, surfaceId: sid, openingId: oid, a: pa, b: pb, u0: uStart, u1: uEnd, y0, y1, to: B.id };
            const db = { ...da, to: A.id };
            A.doors.push(da); B.doors.push(db); plan.doors.push({ opening, surface });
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
  function slabIntactAt(slab, x, z) {
    if (!slab || slab.off || slab.removed) return false;
    const poly = slab.polygon || slab.p;
    if (!poly || !pointInRings(x, z, poly)) return false;
    const hs = slab.holes;
    if (hs) for (let i = 0; i < hs.length; i++) if (hs[i] && pointInRings(x, z, hs[i])) return false;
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
  const openingRings = o => {
    const p = o.polygon; if (!p || !p.length) return [];
    if (typeof p[0][0] === 'number') return [p];
    if (Array.isArray(p[0]) && Array.isArray(p[0][0])) return p;
    return [];
  };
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
  function solidIntervals(surface, openings) {
    const a = surface.a, b = surface.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .02) return [];
    const [y0, y1] = surfaceSpan(surface);
    const polys = []; for (const o of openings) for (const r of openingRings(o)) polys.push(r);
    if (!polys.length) return [{ u0: 0, u1: L, y0, y1 }];
    const ys = [y0, y1];
    for (const r of polys) for (const p of r) if (p[1] > y0 + 1e-5 && p[1] < y1 - 1e-5) ys.push(p[1]);
    ys.sort((a, b) => a - b);
    const bands = [];
    for (let i = 0; i + 1 < ys.length; i++) {
      const ya = ys[i], yb = ys[i + 1]; if (yb - ya < 1e-5) continue;
      const ym = (ya + yb) / 2, holes = [];
      for (const o of openings) { const rgs = openingRings(o); if (rgs.length) holes.push(...intervalsAt(rgs, ym)); }
      const merged = mergeIntervals(holes.map(h => [Math.max(0, h[0]), Math.min(L, h[1])]).filter(h => h[1] > h[0]));
      let at = 0; const solids = [];
      for (const h of merged) { if (h[0] - at > 1e-4) solids.push([at, h[0]]); at = Math.max(at, h[1]); }
      if (L - at > 1e-4) solids.push([at, L]);
      bands.push({ ya, yb, solids });
    }
    // merge identical u-intervals vertically so full jambs/lintels stay single boxes with finite y0/y1
    const out = [];
    for (const band of bands) for (const [u0, u1] of band.solids) {
      let merged = false;
      for (const o of out) if (Math.abs(o.u0 - u0) < 1e-4 && Math.abs(o.u1 - u1) < 1e-4 && Math.abs(o.y1 - band.ya) < 1e-4) { o.y1 = band.yb; merged = true; break; }
      if (!merged) out.push({ u0, u1, y0: band.ya, y1: band.yb });
    }
    return out;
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
  function registerCollision(surface, boxes) {
    if (!ctx?.geo || typeof ctx.geo.replaceSurfaceWalls !== 'function') return;
    if (surface?.legacyBreach) return;      // legacy Wall keeps its own collision splitting (safe fallback)
    const kind = typeof surface.kind === 'number' ? surface.kind : surface.kind === 'shared' || surface.kind === 'party' ? 2 : surface.kind === 'portico' ? 1 : 0;
    const ops = openingsFor(surface);
    if (!ops.length && state.surfaceLegacy.has(surface.id)) {
      // all openings closed/restored: give the original Geo walls back and remove the derived group
      releaseSurfaceLegacy(surface.id);
      ctx.geo.replaceSurfaceWalls(surface.id, []);
      return;
    }
    const matches = ops.length ? matchLegacyWalls(surface) : [];
    if (surface.a && surface.b && matches.length) {
      // Own the real walls: associations are added for surfaces with openings, released otherwise.
      const prev = state.surfaceLegacy.get(surface.id) || new Map();
      const next = new Map();
      for (const m of matches) next.set(m.w, { w: m.w, s: m.s, e: m.e });
      if (!ops.length) {
        releaseSurfaceLegacy(surface.id);
        ctx.geo.replaceSurfaceWalls(surface.id, []);
        return;
      }
      for (const [w, rec] of prev) if (!next.has(w)) { const entry = state.legacyWalls.get(w); if (entry) { entry.surfaces.delete(surface.id); rebuildLegacyEntry(entry); } }
      const items = [];
      for (const [w, rec] of next) {
        let entry = state.legacyWalls.get(w);
        if (!entry) state.legacyWalls.set(w, entry = { w, surfaces: new Map(), residues: [] });
        const prevAssoc = prev.get(w);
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
        for (const bx of boxes || []) {
          let ua = mapU(bx.u0), ub = mapU(bx.u1); if (ua > ub) { const t = ua; ua = ub; ub = t; }
          ua = Math.max(0, ua); ub = Math.min(lenW, ub);
          if (ub - ua < .02) continue;
          let y0 = bx.y0, y1 = bx.y1;
          if (y0 <= sy0 + 1e-4) y0 = Math.min(y0, origY0);
          if (y1 >= sy1 - 1e-4) y1 = Math.max(y1, origY1);
          items.push({ a: [w.a[0] + wtx * ua, w.a[1] + wtz * ua], b: [w.a[0] + wtx * ub, w.a[1] + wtz * ub], kind: w.kind ?? kind, building: w.building || surface.buildingRef || null, y0, y1 });
        }
      }
      state.surfaceLegacy.set(surface.id, next);
      ctx.geo.replaceSurfaceWalls(surface.id, items);
      return;
    }
    // No real legacy wall to take over: derive the group from the surface itself (interior partitions, fixtures).
    releaseSurfaceLegacy(surface.id);
    const items = [];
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
      if (Math.abs(d) > MAX_OFFSET + 1e-6) return false;
    }
    return true;
  }
  function projectOpening(o, source, surfaces) {
    if (o.projectedFrom && state.projected.has(o.id)) return;
    const rgs = openingRings(o); if (!rgs.length) return;
    for (const P of surfaces) {
      if (!isPartner(source, P)) continue;
      const pid = `${o.id}@${P.id}`;
      const existing = openingsFor(P);
      if (existing.some(x => x && (x.id === pid || (x.projectedFrom === o.id && x.surfaceId === P.id)))) continue;
      if (state.projected.has(pid)) state.projected.delete(pid);      // stale projection after restore/mend
      // source local (u,y) -> world -> partner local (u,y)
      const la = Math.hypot(source.b[0] - source.a[0], source.b[1] - source.a[1]) || 1, stx = (source.b[0] - source.a[0]) / la, stz = (source.b[1] - source.a[1]) / la;
      const lb = Math.hypot(P.b[0] - P.a[0], P.b[1] - P.a[1]) || 1, ptx = (P.b[0] - P.a[0]) / lb, ptz = (P.b[1] - P.a[1]) / lb;
      const [py0, py1] = surfaceSpan(P);
      const mapped = rgs.map(ring => ring.map(([u, y]) => {
        const wx = source.a[0] + stx * u, wz = source.a[1] + stz * u;
        return [(wx - P.a[0]) * ptx + (wz - P.a[1]) * ptz, y];
      }));
      // clip to partner extents (u 0..lb, y py0..py1)
      const clipped = [];
      for (const ring of mapped) {
        let r = clipRingHalf(ring, 0, 0, false); if (r.length < 3) continue;
        r = clipRingHalf(r, 0, lb, true); if (r.length < 3) continue;
        r = clipRingHalf(r, 1, py0, false); if (r.length < 3) continue;
        r = clipRingHalf(r, 1, py1, true); if (r.length < 3) continue;
        if (ringAbsArea(r) > 1e-4) clipped.push(r);
      }
      if (!clipped.length) continue;
      const projected = { id: pid, surfaceId: P.id, polygon: clipped.length === 1 ? clipped[0] : clipped, through: o.through !== false, projectedFrom: o.id, kind: o.kind || 'opening' };
      state.projected.add(pid);
      publish({ type: 'opening', opening: projected });
    }
  }
  function notifySurface(surface) {
    for (const fn of state.surfaceListeners) { try { fn(surface); } catch (err) { /* isolate listeners */ } }
  }
  function notifySlab(slab) {
    for (const fn of state.listeners) { try { fn({ slab, polygon: null, building: slab?.building || null, sync: true }); } catch (err) { /* isolate listeners */ } }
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
    const originals = openings.filter(o => !o.projectedFrom);
    for (const P of partners) if (isPartner(surface, P)) for (const o of originals) projectOpening(o, surface, [P]);
    openings = openingsFor(surface);
    const boxes = solidIntervals(surface, openings);
    state.solids.set(surface.id, boxes);
    publish({ type: 'surfaceSolids', id: surface.id, surface, solids: boxes });
    registerCollision(surface, boxes);
    notifySurface(surface);
    // partners share the same hole: their collision intervals reflect the projected opening right now
    for (const P of partners) if (isPartner(surface, P)) {
      const po = openingsFor(P);
      const pb = solidIntervals(P, po);
      state.solids.set(P.id, pb);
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
          const s = collect(store, 'surfaces').find(x => x?.id === id) || collect(store, 'slabs').find(x => x?.id === id);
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
      notifySlab(slab);
    }
    return work.map(s => s.id).concat(slabs.map(s => s.id));
  };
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
      for (const st of state.buildings.values()) for (const s of st.slabs.values()) if (s.id === input) return { st, slab: s };
      const s = findById(store, 'slabs', input); if (s) return { st: s.buildingRef ? ensureBuilding(s.buildingRef) : null, slab: s };
      return null;
    }
    if (input.id && Array.isArray(input.holes) && ('y1' in input)) {
      for (const st of state.buildings.values()) for (const s of st.slabs.values()) if (s.id === input.id) return { st, slab: s };
      return { st: input.buildingRef ? ensureBuilding(input.buildingRef) : null, slab: input };
    }
    const h = hit || input;
    let st = null;
    if (h.building && Array.isArray(h.building.p)) st = ensureBuilding(h.building);
    else if (h.buildingRef && Array.isArray(h.buildingRef.p)) st = ensureBuilding(h.buildingRef);
    else if (h.buildingId && state.buildings.has(h.buildingId)) st = state.buildings.get(h.buildingId);
    else if (ctx?.geo && Number.isFinite(h.x) && Number.isFinite(h.z)) {
      const b = ctx.geo.inBuilding?.(h.x, h.z); if (b) st = ensureBuilding(b);
    }
    if (!st) for (const cand of state.buildings.values()) if (cand.b && footprintHas(cand.b, h.x, h.z)) { st = cand; break; }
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
    const res = resolveSlab(input, hit); if (!res) return null;
    const { st, slab } = res;
    let poly = polygon && polygon.length ? (typeof polygon[0][0] === 'number' ? polygon : polygon[0]) : null;
    let center = null;
    if (!poly) { const h = (input && input.x !== undefined) ? input : (hit || input || {}); if (!Number.isFinite(h.x) || !Number.isFinite(h.z)) return null; poly = holePolygon(h); center = [h.x, h.z]; }
    // same spot from below and from above: one hole, never two
    const c = center || ringCentroid(poly);
    const holes = collect(store, 'slabs').find(s => s && s.id === slab.id)?.holes || slab.holes || [];
    for (const h of holes) if (h && pointInRings(c[0], c[1], h)) return { slab, polygon: h, created: false };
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
    if (!st && building && Array.isArray(building.p)) st = ensureBuilding(building);
    if (!st) return null;
    return st.slabs.get(boundary) || (st.plans.size ? null : null);
  };
  spaces.ensureSlab = (building, boundary) => {
    const st = building && Array.isArray(building.p) ? ensureBuilding(building) : (typeof building === 'string' ? state.buildings.get(building) : null);
    return st ? ensureSlab(st, boundary) : null;
  };
  spaces.slabsFor = building => {
    const st = typeof building === 'string' ? state.buildings.get(building) : building && Array.isArray(building.p) ? ensureBuilding(building) : null;
    if (!st) return [];
    const out = []; for (let i = 0; i <= st.levels.floors.length; i++) out.push(ensureSlab(st, i)); return out;
  };
  spaces.planFor = (building, floor = 0) => {
    const st = building && Array.isArray(building.p) ? ensureBuilding(building) : (typeof building === 'string' ? state.buildings.get(building) : null);
    if (!st) return null;
    return st.plans.get(floor) || planFloor(st, floor);
  };
  function floorIndexForY(st, y) {
    let best = 0, bd = Infinity;
    for (const f of st.levels.floors) { const d = y < f.y1 && y >= f.y0 ? 0 : Math.min(Math.abs(y - f.y0), Math.abs(y - f.y1)); if (d < bd) { bd = d; best = f.index; } }
    return best;
  }
  function floorIndexForSlab(st, slab) {
    let best = 0, bd = Infinity;
    for (let i = 0; i <= st.levels.floors.length; i++) {
      const s = st.slabs.get(i); if (!s) continue;
      const d = Math.abs((slab.y1 ?? s.y1) - s.y1);
      if (d < bd) { bd = d; best = i; }
    }
    return best >= st.levels.floors.length ? st.levels.floors.length - 1 : best;
  }
  spaces.buildingFor = input => {
    if (!input) return null;
    if (Array.isArray(input.p)) return input;
    if (input.buildingRef && Array.isArray(input.buildingRef.p)) return input.buildingRef;
    if (input.building && Array.isArray(input.building.p)) return input.building;
    if (input.b && Array.isArray(input.b.p)) return input.b;
    if (typeof input === 'string') { const st = state.buildings.get(input); if (st) return st.b; }
    if (input.id && state.buildings.has(input.id)) return state.buildings.get(input.id).b;
    return resolveBuilding(input, null);
  };
  spaces.ensureFloor = (building, floor = 0) => {
    const b = spaces.buildingFor(building); if (!b) return null;
    const st = ensureBuilding(b);
    return planFloor(st, clamp(floor, 0, st.levels.floors.length - 1));
  };
  spaces.floorForY = (building, y) => {
    const b = spaces.buildingFor(building); if (!b) return 0;
    const st = ensureBuilding(b);
    return clamp(Math.floor(typeof y === 'number' ? floorIndexForY(st, y) : 0), 0, st.levels.floors.length - 1);
  };
  spaces.levelsOf = building => {
    const b = spaces.buildingFor(building); if (!b) return null;
    const st = ensureBuilding(b);
    return { floors: st.levels.floors, boundaries: st.levels.boundaries, usable: st.levels.usable, h: st.levels.h };
  };
  spaces.slabsOfSpace = space => {
    if (!space) return {};
    const b = spaces.buildingFor(space); if (!b) return {};
    const st = ensureBuilding(b);
    return { floor: st.slabs.get(space.floor) || ensureSlab(st, space.floor), ceiling: st.slabs.get(space.floor + 1) || ensureSlab(st, space.floor + 1) };
  };
  spaces.slabsForBuilding = building => {
    const b = spaces.buildingFor(building); if (!b) return [];
    const st = ensureBuilding(b);
    const out = []; for (let i = 0; i <= st.levels.floors.length; i++) out.push(ensureSlab(st, i)); return out;
  };
  spaces.floorIndexForSlab = (buildingOrSlab, slab) => {
    if (slab) { const b = spaces.buildingFor(buildingOrSlab); if (!b) return -1; return floorIndexForSlab(ensureBuilding(b), slab); }
    const slabRec = buildingOrSlab; if (!slabRec) return -1;
    for (const st of state.buildings.values()) for (const [i, s] of st.slabs) if (s === slabRec || s.id === slabRec.id) return i;
    return -1;
  };
  spaces.spacesOnFloor = (building, floor) => {
    const b = spaces.buildingFor(building); if (!b) return [];
    const st = ensureBuilding(b);
    return planFloor(st, clamp(floor, 0, st.levels.floors.length - 1)).spaces;
  };

  // ---- ensure(surface, hit) ------------------------------------------------
  function resolveBuilding(surface, hit) {
    if (surface?.id && !surface.buildingRef && store?.get) { const rec = store.get(surface.id); if (rec && rec !== surface && rec.buildingRef) surface = rec; }
    const cands = [surface?.buildingRef, surface?.building, surface?.owner, hit?.building, hit?.buildingRef];
    for (const c of cands) {
      if (c && Array.isArray(c.p)) return c;
      if (c && c.b && Array.isArray(c.b.p)) return c.b;
      if (typeof c === 'string') { const st = state.buildings.get(c); if (st) return st.b; }
    }
    if (surface?.owners) for (const o of surface.owners) { if (o && Array.isArray(o.p)) return o; if (typeof o === 'string' && state.buildings.has(o)) return state.buildings.get(o).b; }
    if (hit && Number.isFinite(hit.x) && Number.isFinite(hit.z)) {
      if (ctx?.geo) { const b = ctx.geo.inBuilding?.(hit.x, hit.z); if (b) return b; const list = ctx.geo.solid?._near?.(hit.x, hit.z, 0) || []; for (const b2 of list) if (b2?.p && pointInRings(hit.x, hit.z, b2.p)) return b2; }
      for (const st of state.buildings.values()) if (footprintHas(st.b, hit.x, hit.z)) return st.b;
    }
    if (surface?.id) {
      for (const [bid, set] of state.surfacesByBuilding) if (set.has(surface.id)) { const st = state.buildings.get(bid); if (st) return st.b; }
      for (const st of state.buildings.values()) for (const p of st.plans.values()) if (p.boundaries.some(s => s.id === surface.id)) return st.b;
    }
    return null;
  }
  spaces.ensure = function ensure(surface, hit) {
    // Legacy Wall breaches keep their own room/collision pipeline (safe fallback until fully migrated).
    if (surface?.legacyBreach || (typeof surface?.applyDamage === 'function' && surface?.grid)) return null;
    // A slab hit can arrive with the slab record itself: its floor plan (and the neighbouring floors) exists on demand.
    if (surface && (surface._isSlab || (surface.polygon && !(surface.a && surface.b)) || ((('holes' in surface) || surface.kind === 'slab' || surface.kind === 'ground' || surface.kind === 'roof') && !surface.a && !surface.p))) {
      const r = resolveSlab(surface, hit);
      if (r?.st) {
        const st = r.st, idx = floorIndexForSlab(st, r.slab);
        const plan = planFloor(st, clamp(idx, 0, st.levels.floors.length - 1));
        return plan;
      }
    }
    let b = resolveBuilding(surface, hit);
    if (!b) {
      // a hit or surface with an explicit footprint in metadata
      const fp = surface?.footprint || hit?.building?.p; if (fp) b = { p: fp, h: surface?.building?.h ?? hit?.building?.h ?? 8, k: 'house', st: 0, r: surface?.building?.r ?? 0 };
    }
    if (!b) return null;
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
    // through openings: entry and exit both inside the same opening let the ray pass
    const ops = openingsFor(s);
    if (ops.length) {
      const tExit = Math.max(t, Math.min(1, tmax)), ex = x0 + dx * tExit, ey = y0 + dy * tExit, ez = z0 + dz * tExit;
      const u2 = (ex - s.a[0]) * loc.tx + (ez - s.a[1]) * loc.tz;
      for (const o of ops) for (const r of openingRings(o)) {
        if (pointInRing(u, hy, r) && pointInRing(u2, ey, r)) return null;
      }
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
    const st = typeof building === 'string' ? state.buildings.get(building) : building && Array.isArray(building.p) ? ensureBuilding(building) : null;
    if (!st) return [];
    if (Number.isInteger(floor)) return (st.plans.get(floor) || planFloor(st, floor)).spaces;
    const out = []; for (let f = 0; f < st.levels.floors.length; f++) out.push(...(st.plans.get(f) || planFloor(st, f)).spaces); return out;
  };
  spaces.partners = function partners(surface) {
    const all = collect(store, 'surfaces'); return all.filter(s => isPartner(surface, s));
  };
  spaces.levels = building => ensureBuilding(building).levels;

  // A's store commits damage through store.spaces: bind ourselves when it has no spatial model yet.
  if (store && typeof store === 'object' && store.spaces == null) store.spaces = spaces;
  // Parkour, controls and weapons find the model through ctx.spaces (or ctx.breach.spaces).
  if (ctx && typeof ctx === 'object') { if (!ctx.spaces) ctx.spaces = spaces; if (ctx.breach && !ctx.breach.spaces) ctx.breach.spaces = spaces; }
  return spaces;
}
