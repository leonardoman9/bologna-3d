// Unified structural hit-test for weapons and explosions.
// Coordinates are the game's world flat coordinates (metres above the local ground, y up).
// The damage store (lib/breach-store.js, agent A) is the source of surfaces and slabs; when it is not
// mounted yet the legacy collision world (geo.walls / footprints / breach.verticalHit) is used so that
// the existing game keeps working while the unified pipeline is integrated.
//
// traceDamage(ctx, x0, y0, z0, x1, y1, z1, out) writes one Hit into the caller's reusable object:
//   { id, kind, t, x, y, z, nx, ny, nz, owner, surfaceId, slabId, material, role, thickness, u, v,
//     surface, slab, opening, record, owners, source }
// and returns true when something is hit. t is normalised 0..1 along the segment; when several
// surfaces/slabs are crossed in the same segment the smallest t wins. A through opening lets the
// segment continue to the surface behind it.
import { destructionOn } from './damage-switch.js';
import { handDrawn } from './geo.js';


// ---- building geometry ownership and portico solid bands ---------------------
// Buildings of kind tower are owned by layers/towers.js (probe/hit/cut/collapse); other systems must not
// treat their footprint walls as ordinary masonry or generate rooms inside them.
export function isTowerBuilding(b) { return !!(b && b.k === 'tower'); }
function asBuilding(v) { return v && typeof v === 'object' && Array.isArray(v.p) ? v : null; }
export function recordTowerOwner(ctx, rec) {
  if (!rec) return false;
  if (isTowerBuilding(rec.buildingRef) || isTowerBuilding(asBuilding(rec.building))) return true;
  const owners = Array.isArray(rec.owners) ? rec.owners.slice() : (rec.owner != null ? [rec.owner] : []);
  if (typeof rec.building === 'string' && !owners.includes(rec.building)) owners.push(rec.building);
  if (typeof rec.buildingRef === 'string' && !owners.includes(rec.buildingRef)) owners.push(rec.buildingRef);
  for (const o of owners) if (isTowerBuilding(asBuilding(o))) return true;
  for (const o of owners) {
    if (o == null) continue;
    if (ctx?.towers?.list) for (const tw of ctx.towers.list) if (tw.def && String(tw.def.id) === String(o)) return true;
    if (typeof o === 'string' && ctx?.spaces?.buildingFor) {
      try { const b = ctx.spaces.buildingFor({ owners: [o], building: o }); if (isTowerBuilding(b)) return true; } catch { /* ignore */ }
    }
  }
  return false;
}
export function hitOwnerTower(ctx, hit) {
  if (!hit) return false;
  if (hit.tower === true) return true;
  if (isTowerBuilding(asBuilding(hit.building)) || isTowerBuilding(asBuilding(hit.buildingRef))) return true;
  if (recordTowerOwner(ctx, hit)) return true;
  if (hit.surface && recordTowerOwner(ctx, hit.surface)) return true;
  if (hit.wall && (isTowerBuilding(asBuilding(hit.wall.building)))) return true;
  if (ctx?.towers?.list) {
    for (const tw of ctx.towers.list) {
      if (hit.owner != null && tw.def && String(tw.def.id) === String(hit.owner)) return true;
      if (hit.building && tw.def?.parts?.includes(hit.building)) return true;
    }
  }
  return false;
}

const _noPortico = { T: Infinity, C: Infinity, P: Infinity, crown: Infinity };
const BAY = 3.7, PIER = .36;
function porticoHeights(b) {
  if (!b || !b.gf) return _noPortico;
  const h = Number.isFinite(b.h) && b.h > 2.2 ? b.h : 8;
  const porch = Array.isArray(b.w) && b.w.some(w => String(w).includes('1'));
  const gate = b.k === 'gate' && !b.gf.low;
  const T = gate ? Math.max(4, h - 1.5) : Math.min(porch ? 5 : 3.9, h - .5);
  const C = T - .22, P = gate ? Math.min(6.2, T - .8) : Math.min(3.65, T - .3);
  return { T, C, P, crown: T - .62 };
}
function porticoStyle(b) {
  if (b?.gf?.look === 'scuderia') return { arch: true, rad: .25 };
  if (b?.gf?.style) return b.gf.style === 'arch' ? { arch: true, rad: .27 } : { arch: false, rad: .25 };
  const s = (b?.r * 71) % 1, old = b?.st === 0 || b?.st > 3;
  return { arch: old || s < .25, rad: old && s < .62 ? .23 + s * .08 : .27 };
}
const baysOf = len => Math.max(1, Math.round(len / BAY));
function edgeOpenings(b, ri, i) {
  const list = b?.gf?.o; if (!Array.isArray(list) || !list.length) return null;
  const os = [];
  for (const o of list) if (o && o[0] === ri && o[1] === i) os.push(o);
  if (!os.length) return null;
  os.sort((p, q) => p[2] - q[2]);
  return os;
}
// Is the perimeter wall of this porticoed building open air at (u along ring edge, height y)?
// Openings are the same geometry as lib/portico.js: arcade arches, portico ends and passage mouths;
// masonry above the arch curve (and the side spandrels) stays solid.
function porticoEdgeOpen(b, ri, i, u, y) {
  if (!b?.gf) return false;
  const os = edgeOpenings(b, ri, i); if (!os) return false;
  const top = porticoHeights(b), st = porticoStyle(b);
  for (let j = 0; j < os.length; j++) {
    const o = os[j], u0 = o[2], u1 = o[3], t = o[4];
    if (u < u0 - 1e-4 || u > u1 + 1e-4) continue;
    if (t === 1) {
      const len = u1 - u0, n = baysOf(len), w = len / n;
      const k = Math.min(n - 1, Math.max(0, Math.floor((u - u0) / w)));
      const a = u0 + w * k, c = a + w, h0 = a + (k ? st.rad + .02 : PIER), h1 = c - (k < n - 1 ? st.rad + .02 : PIER);
      if (!st.arch) return y < top.crown - 1e-4;
      const spring0 = Math.max(2.1, top.crown - 1.62), rise = Math.min((h1 - h0) / 2, top.crown - spring0), spring = top.crown - rise;
      if (u < h0 || u > h1) return y < spring - 1e-4;      // support zone: pillar belongs to the breakable columns
      const mid = (h0 + h1) / 2, half = (h1 - h0) / 2, q = Math.max(0, 1 - ((u - mid) / half) ** 2);
      return y < spring + rise * Math.sqrt(q) - 1e-4;
    }
    if (t === 2) {
      const spring0 = Math.max(2.1, top.crown - 1.62), rise = Math.min((u1 - u0) / 2 - PIER, top.crown - spring0);
      if (st.arch && rise > .3) {
        const spring = top.crown - rise, h0 = u0 + PIER, h1 = u1 - PIER;
        if (u < h0 || u > h1) return false;      // jambs and spandrels are solid from the ground up
        const mid = (h0 + h1) / 2, half = (h1 - h0) / 2, q = Math.max(0, 1 - ((u - mid) / half) ** 2);
        return y < spring + rise * Math.sqrt(q) - 1e-4;
      }
      return y < top.crown - 1e-4;
    }
    if (t === 3) {
      const len = u1 - u0, rise = Math.min((len - .3) / 2, top.P > 5 ? 2.4 : 1.25), spring = top.P - rise;
      const h0 = u0 + .1, h1 = u1 - .1;
      if (u < h0 || u > h1) return false;
      const mid = (h0 + h1) / 2, half = (h1 - h0) / 2, q = Math.max(0, 1 - ((u - mid) / half) ** 2);
      return y < spring + rise * Math.sqrt(q) - 1e-4;
    }
  }
  return false;
}
// The same question asked at a world point on or near the perimeter (lib/breach-store.js): an arcade is air, so
// nothing there is ever damaged. Columns are not masonry either: they break on their own (layers/colonne.js).
export function porticoVoid(b, x, z, y) {
  if (!b?.gf?.o || !b.p) return false;
  for (let ri = 0; ri < b.p.length; ri++) {
    const ring = b.p[ri];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length], ex = c[0] - a[0], ez = c[1] - a[1], L = Math.hypot(ex, ez); if (L < .05) continue;
      const u = ((x - a[0]) * ex + (z - a[1]) * ez) / L;
      if (u < -.02 || u > L + .02 || Math.abs((x - a[0]) * -ez + (z - a[1]) * ex) / L > .3) continue;
      if (porticoEdgeOpen(b, ri, i, u, y)) return true;
    }
  }
  return false;
}
function matchSurfaceEdge(b, s, tol = .55) {
  if (!b?.p || !s?.a || !s?.b) return null;
  const A = s.a, B = s.b, dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  let best = null, bd = tol;
  for (let ri = 0; ri < b.p.length; ri++) {
    const ring = b.p[ri]; if (!ring || ring.length < 2) continue;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length]; if (!a || !c) continue;
      const d = Math.min(dist(A, a) + dist(B, c), dist(A, c) + dist(B, a));
      if (d <= bd) {
        const ex = c[0] - a[0], ez = c[1] - a[1], L = Math.hypot(ex, ez); if (L < 1e-6) continue;
        bd = d; best = { ri, i, a, c, tx: ex / L, tz: ez / L, L };
      }
    }
  }
  return best;
}
function gfISegment(b, ax, az, bx, bz, tol = .55) {
  const list = b?.gf?.i; if (!Array.isArray(list)) return null;
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  for (const seg of list) {
    if (!seg || seg.length < 5) continue;
    const p0 = [seg[0], seg[1]], p1 = [seg[2], seg[3]];
    if ((near(p0, [ax, az]) <= tol && near(p1, [bx, bz]) <= tol) || (near(p0, [bx, bz]) <= tol && near(p1, [ax, az]) <= tol)) return seg;
  }
  return null;
}
function gfIBand(b, ax, az, bx, bz) {
  const seg = gfISegment(b, ax, az, bx, bz); if (!seg) return null;
  const top = porticoHeights(b), t = seg[4];
  const y0 = t === 3 ? top.P : 0;
  const y1 = t === 1 || (t === 2 && !(Array.isArray(b.gf.f) && b.gf.f.length)) ? top.P : top.C;
  return { y0, y1 };
}
function surfaceBuilding(s) {
  if (!s) return null;
  if (s.buildingRef && Array.isArray(s.buildingRef.p)) return s.buildingRef;
  if (s.building && typeof s.building === 'object' && Array.isArray(s.building.p)) return s.building;
  return null;
}
export const THICK = .42;      // fallback wall thickness (lib/breach-wall.js THICK), used only when a surface has none

const EPS = 1e-7;
const SPAN_ID = 1e9;

// ---- store / spaces discovery (the store may be on ctx, under ctx.breach, or injected for tests)
export function getDamageStore(ctx) {
  if (!ctx) return null;
  let c = ctx.damageStore || ctx.breachStore || ctx.store || ctx.breach?.store || ctx.breach?.damageStore || ctx.damage?.store || ctx.inject?.store || null;
  if (typeof c === 'function') { try { c = c(ctx); } catch { c = null; } }
  if (c && (typeof c.near === 'function' || c.surfaces || c.slabs)) return c;
  if (typeof ctx.near === 'function' && (typeof ctx.get === 'function' || ctx.surfaces)) return ctx;      // store passed as ctx
  return null;
}
export function getDamageSpaces(ctx, store = getDamageStore(ctx)) {
  const s = ctx?.spaces || ctx?.breachSpaces || ctx?.breach?.spaces || store?.spaces || ctx?.inject?.spaces || null;
  if (typeof s === 'function') { try { return s(ctx); } catch { return null; } }
  return s && typeof s === 'object' ? s : null;
}

// ---- small polygon helpers: flat [a,b,...], list of [a,b], or rings of points
function polyKind(p) {
  if (!Array.isArray(p) || !p.length) return 0;
  const q = p[0];
  if (typeof q === 'number') return 1;             // flat
  if (!Array.isArray(q)) return 0;
  return typeof q[0] === 'number' ? 2 : 3;         // points | rings
}
function insideRing(x, y, p, out) {
  // flat array or array of [x,y]
  const n = Array.isArray(p[0]) ? p.length : p.length >> 1;
  let c = false;
  const gx = i => Array.isArray(p[0]) ? p[i][0] : p[i * 2];
  const gy = i => Array.isArray(p[0]) ? p[i][1] : p[i * 2 + 1];
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = gx(i), yi = gy(i), xj = gx(j), yj = gy(j);
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export function inPolygon(x, y, p) {
  const k = polyKind(p);
  if (!k) return false;
  if (k === 1 || k === 2) return insideRing(x, y, p);
  if (!insideRing(x, y, p[0])) return false;
  for (let i = 1; i < p.length; i++) if (insideRing(x, y, p[i])) return false;
  return true;
}

// ---- surface/slab endpoint helpers
function pointOf(p) {
  if (!p) return null;
  if (Array.isArray(p)) return [p[0], p[1]];
  if (typeof p === 'object') {
    if (p.x !== undefined) return [p.x, p.z ?? 0];
    if (p.u !== undefined) return [p.u, p.v ?? 0];
  }
  return null;
}
function surfaceLine(s) {
  const a = pointOf(s.a), b = pointOf(s.b);
  if (!a || !b) return null;
  let ax = a[0], az = a[1], bx = b[0], bz = b[1];
  let ex = bx - ax, ez = bz - az, L = Math.hypot(ex, ez);
  if (L < 1e-6) return null;
  return { ax, az, tx: ex / L, tz: ez / L, L };
}

function surfaceNormal(s, line) {
  if (Number.isFinite(s.nx) && Number.isFinite(s.nz) && Math.hypot(s.nx, s.nz) > 1e-6) {
    const l = Math.hypot(s.nx, s.nz);
    return [s.nx / l, s.nz / l];
  }
  return [-line.tz, line.tx];
}

// Openings are polygons in the wall's local (u, y) frame; u grows from a towards b.
function openingsOf(store, s) {
  const list = rawOpeningsOf(store, s);
  // A closed planned door is solid: the ray must stop on the wall/door and damage/destroy it.
  if (list && store?.spaces?.isDoorOpen) return list.filter(o => !o || !o.door || store.spaces.isDoorOpen(o.id));
  return list;
}
function rawOpeningsOf(store, s) {
  // Real damage store: its own damage openings plus the spatial model's auxiliary plan doors, deduplicated by id.
  if (store && typeof store.spaces?.openingsFor === 'function') {
    try { const all = store.spaces.openingsFor(s.id); if (Array.isArray(all)) return all; } catch { /* fall through */ }
  }
  if (Array.isArray(s.openings)) return s.openings;
  if (s.openings && typeof s.openings[Symbol.iterator] === 'function' && !Array.isArray(s.openings)) return [...s.openings];
  if (store) {
    if (typeof store.openings === 'function') {
      try { const o = store.openings(s.id); if (Array.isArray(o)) return o; } catch { /* ignore */ }
    }
    const list = store.openings || store.openings?.list;
    if (Array.isArray(list)) {
      // filter lazily only when needed below
      return list.filter(o => o.surfaceId === s.id);
    }
    if (list && typeof list.values === 'function') return [...list.values()].filter(o => o.surfaceId === s.id);
  }
  return null;
}
function openingAllows(openings, u, y) {
  if (!openings) return false;
  for (let i = 0; i < openings.length; i++) {
    const o = openings[i]; if (!o || o.through === false) continue;
    if (o.surfaceId !== undefined && o.surfaceId !== undefined && openings._sid !== undefined && o.surfaceId !== openings._sid) continue;
    if (o.polygon && inPolygon(u, y, o.polygon)) return true;
  }
  return false;
}
function surfaceOpeningAllows(s, store, u, y) {
  const list = openingsOf(store, s);
  if (!list || !list.length) return false;
  for (let i = 0; i < list.length; i++) {
    const o = list[i]; if (!o || o.through === false) continue;
    if (o.surfaceId !== undefined && o.surfaceId !== s.id) continue;
    if (o.polygon && inPolygon(u, y, o.polygon)) return true;
  }
  return false;
}

// ---- residual volume intersection: both walls and slabs are extruded solids; openings/holes are subtracted as
// t-intervals along the segment, so the first remaining solid piece stops the ray (including side faces and pilasters).
const castBreaks = [], castTemp = [], cutBuf = [], solidBuf = [];
const crossN = { x: 0, z: 0 };

function isRings(p) { return Array.isArray(p) && p.length && Array.isArray(p[0]) && Array.isArray(p[0][0]); }
function ringCount(p) { return isRings(p) ? p.length : 1; }
function ringAt(p, i) { return isRings(p) ? p[i] : p; }
function polyRing(p) {
  if (!Array.isArray(p) || !p.length) return null;
  if (typeof p[0] === 'number') return p;
  if (!Array.isArray(p[0])) return null;
  if (typeof p[0][0] === 'number') return p;
  if (Array.isArray(p[0][0])) return p[0];
  return null;
}
function pCount(ring) { return Array.isArray(ring[0]) ? ring.length : ring.length >> 1; }
function pX(ring, i) { return Array.isArray(ring[0]) ? ring[i][0] : ring[i * 2]; }
function pZ(ring, i) { return Array.isArray(ring[0]) ? ring[i][1] : ring[i * 2 + 1]; }

// intervals of t in [0,1] where a 2D segment (a0+da*t, b0+db*t) lies inside a polygon
function castPolygonIntervals(a0, b0, da, db, poly, out) {
  out.length = 0;
  const ring = polyRing(poly); if (!ring) return 0;
  const n = pCount(ring); if (n < 3) return 0;
  if (da * da + db * db < 1e-20) {
    if (inPolygon(a0, b0, ring)) { out.push(0, 1); return 2; }
    return 0;
  }
  castBreaks.length = 0; castBreaks.push(0, 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = pX(ring, i), az = pZ(ring, i), bx = pX(ring, j), bz = pZ(ring, j);
    const ex = bx - ax, ez = bz - az, den = da * ez - db * ex;
    if (Math.abs(den) < 1e-13) continue;
    const qx = ax - a0, qz = az - b0;
    const t = (qx * ez - qz * ex) / den, s = (qx * db - qz * da) / den;
    if (s >= -1e-9 && s <= 1 + 1e-9 && t > 1e-9 && t < 1 - 1e-9) castBreaks.push(t);
  }
  castBreaks.sort((a, b) => a - b);
  let w = 1;
  for (let i = 1; i < castBreaks.length; i++) if (castBreaks[i] - castBreaks[w - 1] > 1e-9) castBreaks[w++] = castBreaks[i];
  castBreaks.length = w;
  for (let i = 0; i + 1 < w; i++) {
    const a = castBreaks[i], b = castBreaks[i + 1]; if (b - a < 1e-9) continue;
    const tm = (a + b) * .5;
    if (!inPolygon(a0 + da * tm, b0 + db * tm, ring)) continue;
    if (out.length && Math.abs(out[out.length - 1] - a) < 1e-9) out[out.length - 1] = b;
    else out.push(a, b);
  }
  return out.length;
}
function addInterval(arr, a, b) { if (b - a > 1e-9) arr.push(a, b); }
function normalizeIntervals(arr) {
  for (let i = 2; i < arr.length; i += 2) {
    const a = arr[i], b = arr[i + 1]; let j = i - 2;
    while (j >= 0 && (arr[j] > a || (arr[j] === a && arr[j + 1] > b))) { arr[j + 2] = arr[j]; arr[j + 3] = arr[j + 1]; j -= 2; }
    arr[j + 2] = a; arr[j + 3] = b;
  }
  let w = 0;
  for (let i = 0; i < arr.length; i += 2) {
    const a = arr[i], b = arr[i + 1];
    if (w && a <= arr[w - 1] + 1e-9) { if (b > arr[w - 1]) arr[w - 1] = b; }
    else { arr[w++] = a; arr[w++] = b; }
  }
  arr.length = w;
}
// earliest t of a sorted residual solid interval list that is not covered by sorted cut intervals (-1 if none)
function firstSolid(solid, cuts) {
  let ci = 0;
  for (let si = 0; si < solid.length; si += 2) {
    let cur = solid[si]; const end = solid[si + 1];
    while (ci < cuts.length && cuts[ci + 1] <= cur + 1e-9) ci += 2;
    let cj = ci;
    while (cur < end - 1e-9) {
      while (cj < cuts.length && cuts[cj + 1] <= cur + 1e-9) cj += 2;
      if (cj >= cuts.length || cuts[cj] >= end - 1e-9) return cur;
      if (cuts[cj] > cur + 1e-9) return cur;
      if (cuts[cj + 1] > cur) cur = cuts[cj + 1];
      cj += 2;
    }
  }
  return -1;
}
// outward side normal of a 2D polygon edge crossed at t, facing the incoming ray
function polygonCrossNormal(poly, x0, z0, dx, dz, t) {
  const ring = polyRing(poly); if (!ring) return false;
  const n = pCount(ring); let found = false, best = 1e-3;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = pX(ring, i), az = pZ(ring, i), bx = pX(ring, j), bz = pZ(ring, j);
    const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-13) continue;
    const qx = ax - x0, qz = az - z0;
    const te = (qx * ez - qz * ex) / den, s = (qx * dz - qz * dx) / den;
    if (s < -1e-6 || s > 1 + 1e-6) continue;
    const dt = Math.abs(te - t); if (dt > best) continue;
    best = dt; found = true;
    const el = Math.hypot(ex, ez) || 1;
    let nx = -ez / el, nz = ex / el;
    if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
    crossN.x = nx; crossN.z = nz;
  }
  return found;
}

// ---- intersection of a segment with the residual volume of a wall surface
function hitSurface(s, store, x0, y0, z0, dx, dy, dz, out) {
  const line = surfaceLine(s);
  if (!line) return false;
  const [snx, snz] = surfaceNormal(s, line);
  const th = Number.isFinite(s.thickness) && s.thickness > 0 ? s.thickness : THICK;
  const half = th * .5;
  // local frame: origin at a, axes T (along wall), N (normal), Y up
  const rx = x0 - line.ax, rz = z0 - line.az;
  const lu0 = rx * line.tx + rz * line.tz, lw0 = rx * snx + rz * snz;
  const dU = dx * line.tx + dz * line.tz, dW = dx * snx + dz * snz, dY = dy;
  let yMin = Number.isFinite(s.y0) ? s.y0 : -SPAN_ID, yMax = Number.isFinite(s.y1) ? s.y1 : SPAN_ID;
  // Porticoed buildings: the perimeter record spans the whole height, but below the portico ceiling the
  // arcade bays are open air between the columns; only the masonry above the arch is solid over the bay.
  // gf.i inner walls only exist at ground level, up to the portico ceiling.
  let porticoEdge = null;
  const surfB = surfaceBuilding(s);
  if (surfB?.gf) {
    if (s.kind === 3 || s.kind === '3') {
      const band = gfIBand(surfB, s.a[0], s.a[1], s.b[0], s.b[1]);
      if (band) { if (band.y0 > yMin) yMin = band.y0; if (band.y1 < yMax) yMax = band.y1; }
    } else {
      const ed = matchSurfaceEdge(surfB, s);
      if (ed && edgeOpenings(surfB, ed.ri, ed.i)) porticoEdge = ed;
    }
  }
  // slab-clip the ray against u in [0,L], w in [-half, half], y in [yMin, yMax]
  let tmin = 0, tmax = 1, axis = -1, sign = 0;
  const clip = (p0, d, lo, hi, ax) => {
    if (Math.abs(d) < 1e-12) return p0 >= lo - EPS && p0 <= hi + EPS;
    let ta = (lo - p0) / d, tb = (hi - p0) / d;
    if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
    if (ta > tmin) { tmin = ta; axis = ax; sign = d > 0 ? -1 : 1; }
    if (tb < tmax) tmax = tb;
    return tmin <= tmax + EPS;
  };
  if (!clip(lu0, dU, 0, line.L, 0)) return false;
  if (!clip(lw0, dW, -half, half, 1)) return false;
  if (!clip(y0, dY, yMin, yMax, 2)) return false;
  if (tmax < 0 || tmin > 1) return false;
  const t0 = Math.max(0, Math.min(1, tmin)), t1 = Math.max(0, Math.min(1, tmax));
  if (t1 < t0 - 1e-9) return false;
  // subtract the union of through-opening intervals (polygons in local u,y extruded through the thickness)
  cutBuf.length = 0;
  const ops = openingsOf(store, s);
  if (ops && ops.length) {
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i]; if (!o || o.through === false || !o.polygon) continue;
      if (o.surfaceId !== undefined && o.surfaceId !== s.id) continue;
      castPolygonIntervals(lu0, y0, dU, dY, o.polygon, castTemp);
      for (let k = 0; k < castTemp.length; k += 2) {
        const a = Math.max(castTemp[k], t0), b = Math.min(castTemp[k + 1], t1);
        if (b > a + 1e-9) addInterval(cutBuf, a, b);
      }
    }
    normalizeIntervals(cutBuf);
  }
  solidBuf.length = 2; solidBuf[0] = t0; solidBuf[1] = t1;
  const t = firstSolid(solidBuf, cutBuf);
  if (t < 0) return null;      // the whole crossed wall volume belongs to through openings
  const hx = x0 + dx * t, hy = y0 + dy * t, hz = z0 + dz * t;
  const u = (hx - line.ax) * line.tx + (hz - line.az) * line.tz, v = hy;
  if (porticoEdge) {
    const ue = (hx - porticoEdge.a[0]) * porticoEdge.tx + (hz - porticoEdge.a[1]) * porticoEdge.tz;
    if (porticoEdgeOpen(surfB, porticoEdge.ri, porticoEdge.i, ue, hy)) return null;
  }
  let nx = 0, ny = 0, nz = 0;
  if (t <= t0 + 1e-5 && axis >= 0) {
    if (axis === 1) { nx = snx * sign; nz = snz * sign; }
    else if (axis === 0) { nx = line.tx * sign; nz = line.tz * sign; }
    else { ny = sign; }
  } else {
    // emerging from an opening into solid masonry (or starting inside): face back along the ray
    const h2 = Math.hypot(dx, dz);
    if (h2 > 1e-9) { nx = -dx / h2; nz = -dz / h2; }
    else if (Math.abs(dy) > 1e-9) ny = dy > 0 ? -1 : 1;
  }
  out.id = s.id; out.kind = typeof s.kind === 'string' ? s.kind : 'wall';
  out.t = t; out.x = hx; out.y = hy; out.z = hz;
  out.nx = nx || 0; out.ny = ny || 0; out.nz = nz || 0;
  out.owner = Array.isArray(s.owners) ? (s.owners[0] ?? null) : (s.owner ?? s.building ?? null);
  out.owners = s.owners || null;
  out.surfaceId = s.id; out.slabId = null;
  out.material = s.material ?? null; out.role = s.role ?? null;
  out.thickness = th; out.u = u; out.v = v;
  out.surface = s; out.slab = null; out.opening = null; out.record = s; out.source = 'store';
  out.wall = null; out.building = s.buildingRef || (s.building && Array.isArray(s.building.p) ? s.building : null);
  out.face = null; out.tower = false; out.roof = false;
  return true;
}

// ---- intersection of a segment with the residual volume of a horizontal slab (polygon extruded y0..y1, holes subtracted)
function hitSlab(s, x0, y0, z0, dx, dy, dz, out) {
  const sy0 = Number.isFinite(s.y0) ? s.y0 : -SPAN_ID, sy1 = Number.isFinite(s.y1) ? s.y1 : SPAN_ID;
  const poly = s.polygon || s.p;
  const nRings = ringCount(poly), outer = ringAt(poly, 0);
  if (!polyRing(outer)) return false;
  // y interval of the segment inside the slab thickness (horizontal rays may stay entirely inside it)
  let yA = 0, yB = 1;
  if (Math.abs(dy) < 1e-10) {
    if (y0 < sy0 - EPS || y0 > sy1 + EPS) return false;
  } else {
    const ta = (sy0 - y0) / dy, tb = (sy1 - y0) / dy;
    yA = Math.min(ta, tb); yB = Math.max(ta, tb);
    if (yB < 0 || yA > 1) return false;
    yA = Math.max(0, yA); yB = Math.min(1, yB);
    if (yB < yA - 1e-9) return false;
  }
  // slab polygon (outer ring) ∩ y interval (may be several intervals for concave outlines, and works with dy = 0)
  castPolygonIntervals(x0, z0, dx, dz, outer, solidBuf);
  let w = 0;
  for (let i = 0; i < solidBuf.length; i += 2) {
    const a = Math.max(solidBuf[i], yA), b = Math.min(solidBuf[i + 1], yB);
    if (b > a + 1e-9) { solidBuf[w++] = a; solidBuf[w++] = b; }
  }
  solidBuf.length = w;
  if (!solidBuf.length) return false;
  // subtract every hole prism (damage holes plus inner rings of the footprint: courtyards and light wells)
  cutBuf.length = 0;
  const subtractPoly = p => {
    castPolygonIntervals(x0, z0, dx, dz, p, castTemp);
    for (let k = 0; k < castTemp.length; k += 2) {
      const a = Math.max(castTemp[k], yA), b = Math.min(castTemp[k + 1], yB);
      if (b > a + 1e-9) addInterval(cutBuf, a, b);
    }
  };
  for (let ri = 1; ri < nRings; ri++) subtractPoly(ringAt(poly, ri));
  if (s.holes && s.holes.length) for (let i = 0; i < s.holes.length; i++) if (s.holes[i]) subtractPoly(s.holes[i]);
  if (cutBuf.length) normalizeIntervals(cutBuf);
  const t = firstSolid(solidBuf, cutBuf);
  if (t < 0) return null;      // entirely through a hole (or holes)
  const hx = x0 + dx * t, hy = y0 + dy * t, hz = z0 + dz * t;
  // normal: top/bottom face if entering through the thickness, otherwise the crossed side of the slab or hole
  let nx = 0, ny = 0, nz = 0, haveN = false;
  if (Math.abs(dy) > 1e-10) {
    const tEntryY = ((dy < 0 ? sy1 : sy0) - y0) / dy;
    if (Math.abs(t - tEntryY) < 1e-4) { ny = dy < 0 ? 1 : -1; haveN = true; }
  }
  if (!haveN && polygonCrossNormal(outer, x0, z0, dx, dz, t)) { nx = crossN.x; nz = crossN.z; haveN = true; }
  if (!haveN) for (let ri = 1; ri < nRings; ri++) {
    if (polygonCrossNormal(ringAt(poly, ri), x0, z0, dx, dz, t)) { nx = crossN.x; nz = crossN.z; haveN = true; break; }
  }
  if (!haveN && s.holes && s.holes.length) {
    for (let i = 0; i < s.holes.length; i++) {
      if (s.holes[i] && polygonCrossNormal(s.holes[i], x0, z0, dx, dz, t)) { nx = crossN.x; nz = crossN.z; haveN = true; break; }
    }
  }
  if (!haveN) {
    const h2 = Math.hypot(dx, dz);
    if (h2 > 1e-9) { nx = -dx / h2; nz = -dz / h2; }
    else if (Math.abs(dy) > 1e-9) ny = dy > 0 ? -1 : 1;
  }
  out.id = s.id; out.kind = typeof s.kind === 'string' ? s.kind : 'slab';
  out.t = t; out.x = hx; out.y = hy; out.z = hz;
  out.nx = nx || 0; out.ny = ny || 0; out.nz = nz || 0;
  out.owner = Array.isArray(s.owners) ? (s.owners[0] ?? null) : (s.owner ?? null);
  out.owners = s.owners || null;
  out.surfaceId = null; out.slabId = s.id;
  out.material = s.material ?? null; out.role = s.role ?? null;
  out.thickness = Math.max(0, sy1 - sy0); out.u = hx; out.v = hz;
  out.surface = null; out.slab = s; out.opening = null; out.record = s; out.source = 'store';
  out.wall = null; out.building = s.buildingRef || (s.building && Array.isArray(s.building.p) ? s.building : null);
  out.face = null; out.tower = false; out.roof = s.kind === 'roof' || !!s.roof;
  return true;
}

// ---- candidate collection from the store (spatial query on the segment bounding box)
const candBuf = [];
let rawBuf = [];
function normalizeList(raw) {
  rawBuf.length = 0;
  if (!raw) return rawBuf;
  if (Array.isArray(raw)) { for (let i = 0; i < raw.length; i++) if (raw[i]) rawBuf.push(raw[i]); return rawBuf; }
  if (typeof raw[Symbol.iterator] === 'function' && typeof raw !== 'string' && !raw.surfaces && !raw.slabs) {
    for (const v of raw) if (v) rawBuf.push(v); return rawBuf;
  }
  if (raw.surfaces) { for (const v of raw.surfaces) if (v) rawBuf.push(v); }
  if (raw.slabs) { for (const v of raw.slabs) if (v) rawBuf.push(v); }
  return rawBuf;
}
function callNear(fn, cx, cz, r, minX, minZ, maxX, maxZ) {
  if (typeof fn !== 'function') return null;
  try {
    if (fn.length >= 4) return fn(minX, minZ, maxX, maxZ);
    return fn(cx, cz, r);
  } catch { return null; }
}
function collectCandidates(store, minX, minZ, maxX, maxZ) {
  candBuf.length = 0;
  if (!store) return candBuf;
  const cx = (minX + maxX) * .5, cz = (minZ + maxZ) * .5;
  const rad = Math.hypot(maxX - minX, maxZ - minZ) * .5 + 4;
  let raw = null, queried = false;
  if (typeof store.nearBBox === 'function') {
    queried = true;
    try { raw = store.nearBBox(minX, minZ, maxX, maxZ); } catch { raw = null; }
  } else if (typeof store.near === 'function') {
    queried = true;
    raw = callNear(store.near, cx, cz, rad, minX, minZ, maxX, maxZ);
  }
  if (queried) {
    if (raw) for (const v of normalizeList(raw)) candBuf.push(v);
    return candBuf;
  }
  // last-resort scan of the public registries (small fixtures / stores without spatial queries)
  const add = list => { if (!list) return; const it = typeof list.values === 'function' ? list.values() : list; if (typeof it[Symbol.iterator] === 'function') for (const v of it) if (v) candBuf.push(v); };
  add(store.surfaces); add(store.slabs);
  return candBuf;
}

function asRecord(store, item) {
  if (!item) return null;
  if (typeof item === 'string' || typeof item === 'number') {
    if (typeof store?.get === 'function') return store.get(item) || null;
    return null;
  }
  if (typeof item === 'object') {
    if (typeof store?.get === 'function' && item.id !== undefined) {
      const fresh = store.get(item.id);
      if (fresh) return fresh;
    }
    return item;
  }
  return null;
}

// Query the store (or legacy world) near a point/radius; returns an array of { record, type }.
// Used by layers/fire.js and weapon modules to pick structural candidates without scene scans.
const targetBuf = [];
export function queryDamage(ctx, x, z, r = 7, opts = null) {
  const includeTowers = !!opts?.includeTowers;
  const store = getDamageStore(ctx);
  targetBuf.length = 0;
  if (store) {
    const items = collectCandidates(store, x - r, z - r, x + r, z + r);
    const seen = new Set();
    for (let i = 0; i < items.length; i++) {
      const rec = asRecord(store, items[i]); if (!rec || rec.invalidated) continue;
      if (rec.id !== undefined && seen.has(rec.id)) continue;
      if (rec.id !== undefined) seen.add(rec.id);
      const type = rec.polygon && !(rec.a && rec.b) ? 'slab' : 'surface';
      const tower = recordTowerOwner(ctx, rec);
      if (tower && !includeTowers) continue;
      const owner = rec.buildingRef && Array.isArray(rec.buildingRef.p) ? rec.buildingRef
        : (rec.building && typeof rec.building === 'object' && Array.isArray(rec.building.p) ? rec.building
          : (rec.owner ?? (Array.isArray(rec.owners) ? rec.owners[0] ?? null : null)));
      targetBuf.push({ record: rec, type, owner, tower });
    }
    return targetBuf;
  }
  // legacy: walls and building footprints
  const geo = ctx?.geo; if (!geo) return targetBuf;
  if (geo.walls?.near) for (const w of geo.walls.near(x, z, r)) {
    if (w.off) continue;
    const tower = isTowerBuilding(asBuilding(w.building));
    if (tower && !includeTowers) continue;
    targetBuf.push({ record: w, type: 'legacy-wall', owner: w.building || null, tower });
  }
  if (geo.solid?.near) for (const b of geo.solid.near(x, z, r)) {
    if (!b?.p) continue;
    const tower = isTowerBuilding(b);
    if (tower && !includeTowers) continue;
    targetBuf.push({ record: b, type: 'legacy-building', owner: b, tower });
  }
  return targetBuf;
}

// Does the damage store already own a through opening at (x, y, z) on a wall parallel to (nx, nz)?
// Used by weapon fallbacks: never fabricate a substitute tunnel over an opening the store already manages.
export function storeOwnsOpening(ctx, x, y, z, nx = 0, nz = 1, radius = 1.6) {
  const store = getDamageStore(ctx); if (!store) return false;
  const nl = Math.hypot(nx, nz) || 1, ux = nx / nl, uz = nz / nl;
  let cands = [];
  if (typeof store.near === 'function') { try { cands = store.near(x, z, radius); } catch { cands = []; } }
  else if (store.surfaces) { const it = typeof store.surfaces.values === 'function' ? store.surfaces.values() : store.surfaces; try { cands = [...it]; } catch { cands = []; } }
  for (let i = 0; i < cands.length; i++) {
    const S = asRecord(store, cands[i]); if (!S || S._isSlab || !S.a || !S.b || S.invalidated) continue;
    const line = surfaceLine(S); if (!line) continue;
    const [snx, snz] = surfaceNormal(S, line);
    if (Math.abs(snx * ux + snz * uz) < .5) continue;
    const th = Number.isFinite(S.thickness) && S.thickness > 0 ? S.thickness : THICK;
    const rx = x - line.ax, rz = z - line.az;
    const su = rx * line.tx + rz * line.tz, sw = rx * snx + rz * snz;
    if (su < -th - 1 || su > line.L + th + 1 || Math.abs(sw) > Math.max(1, th * .5 + .5)) continue;
    const y0 = Number.isFinite(S.y0) ? S.y0 : -SPAN_ID, y1 = Number.isFinite(S.y1) ? S.y1 : SPAN_ID;
    if (y < y0 - .25 || y > y1 + .25) continue;
    let ops = null;
    try { ops = store.damage?.(S.id)?.openings; } catch { ops = null; }
    if (!Array.isArray(ops) || !ops.length) { try { const o = store.openings?.(S.id); if (Array.isArray(o) && o.length) ops = o; } catch { /* ignore */ } }
    if (!Array.isArray(ops) || !ops.length) ops = S.openings || groundOpeningsOf(ctx, S);
    if (!Array.isArray(ops) && ops && typeof ops[Symbol.iterator] === 'function') ops = [...ops];
    for (const o of ops || []) {
      if (!o || o.through === false || !o.polygon) continue;
      if (o.door) { try { if (!(store.spaces?.isDoorOpen?.(o.id) || ctx?.spaces?.isDoorOpen?.(o.id))) continue; } catch { continue; } }
      if (o.surfaceId !== undefined && o.surfaceId !== S.id) continue;
      if (inPolygon(su, y, o.polygon) || (o.frontPolygon && inPolygon(su, y, o.frontPolygon)) || (o.backPolygon && inPolygon(su, y, o.backPolygon))) return true;
    }
  }
  return false;
}
function groundOpeningsOf(ctx, S) {
  const sp = getDamageSpaces(ctx); if (!sp || typeof sp.openingsFor !== 'function') return null;
  try { return sp.openingsFor(S); } catch { return null; }
}

function clearOut(out) {
  out.id = null; out.kind = null; out.t = 1;
  out.x = 0; out.y = 0; out.z = 0;
  out.nx = 0; out.ny = 0; out.nz = 0;
  out.owner = null; out.owners = null;
  out.surfaceId = null; out.slabId = null;
  out.material = null; out.role = null; out.thickness = 0; out.u = 0; out.v = 0;
  out.surface = null; out.slab = null; out.opening = null; out.record = null;
  out.source = null; out.wall = null; out.building = null; out.face = null;
  out.tower = false; out.roof = false; out.legacyVertical = false; out.place = null;
}

// ---- what stops a projectile without being sure masonry ------------------------------------------------------
// Some of the collision world is only there to keep a walker out: a parapet's wall has no top, the footprint of a
// hand-drawn arcade is closed under its arches and as high as the map says, not as the place draws it. There a
// projectile is stopped only by what is drawn (lib/breach-curated.js, drawn). LOW: under this such walls stay as they are.
const LOW = 1.2;
const drawnHere = (ctx, x, y, z, nx, ny, nz) => !ctx.curated?.drawn || ctx.curated.drawn(x, y, z, nx, ny, nz);
// is this point of a ring edge part of an arcade drawn by its place?
function handEdge(b, ri, i, u) {
  const o = b.gf?.o; if (o) for (let k = 0; k < o.length; k++) if (o[k][4] === 5 && o[k][0] === ri && o[k][1] === i && u >= o[k][2] - .02 && u <= o[k][3] + .02) return true;
  return false;
}

// ---- legacy structural intersection (used only while the damage store is not mounted)
const legCand = {};
function legacySegment(ctx, x0, y0, z0, x1, y1, z1, out, skip) {
  const geo = ctx?.geo; if (!geo) return false;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
  const cx = (minX + maxX) * .5, cz = (minZ + maxZ) * .5, rad = Math.hypot(maxX - minX, maxZ - minZ) * .5 + 2.2;
  let bestT = 2, found = false;
  const consider = (t, hx, hy, hz, nx, ny, nz, kind, extra) => {
    if (!(t >= -1e-4 && t <= 1 + 1e-4)) return false;
    if (t >= bestT) return false;
    if (extra?.unsure && !drawnHere(ctx, hx, hy, hz, nx || 0, ny || 0, nz || 0)) return false;
    if (skip) {
      legCand.x = hx; legCand.y = hy; legCand.z = hz; legCand.nx = nx || 0; legCand.ny = ny || 0; legCand.nz = nz || 0;
      legCand.kind = kind; legCand.wall = extra?.wall || null; legCand.building = extra?.building || null;
      legCand.roof = !!extra?.roof; legCand.legacyVertical = !!extra?.vertical; legCand.place = extra?.place || null;
      if (skip(legCand)) return false;
    }
    bestT = t; found = true;
    out.id = extra?.id || `${kind}:${Math.round(hx * 100)}:${Math.round(hz * 100)}`;
    out.kind = kind; out.t = t; out.x = hx; out.y = hy; out.z = hz;
    out.nx = nx || 0; out.ny = ny || 0; out.nz = nz || 0;
    out.owner = extra?.building || null; out.owners = extra?.building ? [extra.building] : null;
    out.surfaceId = null; out.slabId = null;
    out.material = null; out.role = null; out.thickness = 0; out.u = 0; out.v = 0;
    out.surface = null; out.slab = null; out.opening = null; out.record = null;
    out.source = 'legacy'; out.wall = extra?.wall || null; out.building = extra?.building || null;
    out.face = null; out.tower = false; out.roof = !!extra?.roof; out.legacyVertical = !!extra?.vertical;
    out.place = extra?.place || null;
    return true;
  };
  // segments in 2D: ray vs wall line
  const sx = dx, sz = dz;
  const yyAt = t => y0 + dy * t;
  if (geo.walls?.near) {
    for (const w of geo.walls.near(cx, cz, rad)) {
      if (w.off) continue;
      const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], den = sx * ez - sz * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((w.a[0] - x0) * ez - (w.a[1] - z0) * ex) / den;
      const u = ((w.a[0] - x0) * sz - (w.a[1] - z0) * sx) / den;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const hy = yyAt(t);
      const lo = w.y0 ?? -1.5, hi = w.y1 ?? (w.building ? (w.building.h ?? 8) : SPAN_ID);
      if (hy < lo || hy > hi) continue;
      if ((w.kind === 3 || w.kind === '3') && w.building?.gf?.i) {
        const band = gfIBand(w.building, w.a[0], w.a[1], w.b[0], w.b[1]);
        if (band && (hy < band.y0 - .02 || hy > band.y1 + .02)) continue;
      }
      const L = Math.hypot(ex, ez) || 1; let nx = -ez / L, nz = ex / L;
      if (nx * sx + nz * sz > 0) { nx = -nx; nz = -nz; }
      const unsure = !w.building && w.y1 === undefined && hy > Math.max(0, w.y0 ?? 0) + LOW;
      consider(t, x0 + dx * t, hy, z0 + dz * t, nx, 0, nz, 'wall', { wall: w, building: w.building || null, unsure, id: `wall:${w.a[0].toFixed(2)}:${w.a[1].toFixed(2)}:${w.b[0].toFixed(2)}:${w.b[1].toFixed(2)}` });
    }
  }
  // building footprints (above portico arches / upper walls) and roofs
  if (geo.solid?.near) {
    // a shot fired inside a hall (geo.addHall) meets what the hall draws, not the map's blocks running through it
    const hall = geo.hallAt?.(x0, z0, y0);
    for (const b of geo.solid.near(cx, cz, rad)) {
      if (!b?.p || !b.p.length) continue;
      const maxY = b.h ?? 8;
      // walls: every ring edge
      for (let ri = 0; ri < b.p.length; ri++) {
        const ring = b.p[ri];
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], c = ring[(i + 1) % ring.length];
          const ex = c[0] - a[0], ez = c[1] - a[1], den = sx * ez - sz * ex;
          if (Math.abs(den) < 1e-9) continue;
          const t = ((a[0] - x0) * ez - (a[1] - z0) * ex) / den;
          const u = ((a[0] - x0) * sz - (a[1] - z0) * sx) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const hy = yyAt(t), hx = x0 + dx * t, hz = z0 + dz * t;
          if (hy < -1.5 || hy > maxY) continue;
          if (geo.indoors?.(hx, hz) || geo.holes?.some(h => h(hx, hz))) continue;
          if (hall?.has(hx, hz, hy)) continue;
          if (ctx.breach?.ledge?.(hx, hz, hy) !== undefined) continue;
          const L = Math.hypot(ex, ez) || 1;
          if (porticoEdgeOpen(b, ri, i, u * L, hy)) continue;
          const ceil = geo.ceiling?.(hx, hz); if (b.gf && Number.isFinite(ceil) && hy < ceil && !geo.inBuilding?.(hx, hz)) continue;
          let nx = -ez / L, nz = ex / L;
          if (nx * sx + nz * sz > 0) { nx = -nx; nz = -nz; }
          consider(t, hx, hy, hz, nx, 0, nz, 'building', { building: b, unsure: handEdge(b, ri, i, u * L), id: `building:${b.id ?? Math.round(b.p[0][0][0] * 100)}:${Math.round(b.p[0][0][1] * 100)}:${ri}:${i}` });
        }
      }
      // roof: crossing the top height inside the footprint
      if (Math.abs(dy) > 1e-9) {
        const t = (maxY - y0) / dy;
        if (t >= 0 && t <= 1) {
          const hx = x0 + dx * t, hz = z0 + dz * t, hy = yyAt(t);
          if (hy >= -1.5 && !hall?.has(hx, hz, hy) && (!geo.indoors?.(hx, hz) && !geo.holes?.some(h => h(hx, hz)) && ctx.breach?.ledge?.(hx, hz, hy) === undefined) && inPolygon(hx, hz, b.p)) {
            const ceilR = geo.ceiling?.(hx, hz); if (!(b.gf && Number.isFinite(ceilR) && hy < ceilR && !geo.inBuilding?.(hx, hz))) consider(t, hx, hy, hz, 0, dy < 0 ? 1 : -1, 0, 'building', { building: b, roof: true, unsure: handDrawn(b), id: `roof:${b.id ?? Math.round(b.p[0][0][0] * 100)}:${Math.round(b.p[0][0][1] * 100)}` });
          }
        }
      }
    }
  }
  // legacy vertical holes/floors of breach rooms (until slabs are registered)
  if (ctx.breach?.verticalHit) {
    try {
      const vh = ctx.breach.verticalHit(x1, y1, z1, y0);
      if (vh) {
        const hy = vh.y ?? y1, hx = vh.x ?? x1, hz = vh.z ?? z1;
        let t = 1;
        if (Math.abs(dy) > 1e-9) t = (hy - y0) / dy;
        t = Math.max(0, Math.min(1, t));
        if (consider(t, hx, hy, hz, vh.nx ?? 0, dy < 0 ? 1 : -1, vh.nz ?? 0, vh.kind || 'slab', { vertical: true, place: vh.place, building: vh.r?.building || null, id: `vertical:${vh.kind}:${Math.round(hx * 100)}:${Math.round(hz * 100)}` })) {
          // keep the rich legacy object fields for callers (room, r, u, w, upRoom)
          out.room = vh.room; out.r = vh.r; out.upRoom = vh.upRoom; out.u = vh.u; out.w = vh.w;
        }
      }
    } catch { /* ignore malformed legacy context */ }
  }
  return found;
}

// Is this legacy hit at a place the store already knows (registered surface or slab)?
// The store is authoritative for registered obstacles: if it let the ray through an opening, the stale legacy
// collision must not block it; if the store did not cover it (unregistered wall/building), the legacy hit stays.
function registeredAt(store, items, leg) {
  for (let i = 0; i < items.length; i++) {
    let rec = items[i];
    if (rec && typeof rec === 'object' && rec.id !== undefined && typeof store?.get === 'function') {
      const fresh = store.get(rec.id); if (fresh) rec = fresh;
    } else rec = asRecord(store, rec);
    if (!rec || rec.invalidated) continue;
    if (rec.a && rec.b) {
      const line = surfaceLine(rec); if (!line) continue;
      const th = Number.isFinite(rec.thickness) && rec.thickness > 0 ? rec.thickness : THICK;
      const rx = leg.x - line.ax, rz = leg.z - line.az;
      const u = rx * line.tx + rz * line.tz, w = rx * (-line.tz) + rz * line.tx;
      // use the surface's own normal when present, otherwise the line normal
      const [snx, snz] = surfaceNormal(rec, line);
      const ww = rx * snx + rz * snz;
      if (u < -.25 || u > line.L + .25 || Math.abs(ww) > th * .5 + .35) continue;
      const y0 = Number.isFinite(rec.y0) ? rec.y0 : -SPAN_ID, y1 = Number.isFinite(rec.y1) ? rec.y1 : SPAN_ID;
      if (leg.y < y0 - .25 || leg.y > y1 + .25) continue;
      if (Math.abs(leg.ny || 0) > .5 && !rec.roof) continue;
      // horizontal normals must be parallel (shared/offset copies within tolerance)
      if (Math.abs(leg.nx || 0) > .1 || Math.abs(leg.nz || 0) > .1) {
        const nl = Math.hypot(leg.nx || 0, leg.nz || 0) || 1;
        if (Math.abs((leg.nx / nl) * snx + (leg.nz / nl) * snz) < .5) continue;
      }
      return true;
    }
    if (rec.polygon) {
      // Only a geometrically equivalent legacy slab/ceiling/floor/roof hit is owned by this registered slab:
      // an independent wall a few centimetres above the slab must still be hit through the legacy path.
      const vertical = leg.kind === 'ceiling' || leg.kind === 'floor' || leg.kind === 'slab' || Math.abs(leg.ny || 0) > .5;
      const roofLegacy = !!leg.roof && leg.kind === 'building';
      if (!vertical && !roofLegacy) continue;
      const y0 = Number.isFinite(rec.y0) ? rec.y0 : -SPAN_ID, y1 = Number.isFinite(rec.y1) ? rec.y1 : SPAN_ID;
      if (Math.abs(leg.y - y0) > .08 && Math.abs(leg.y - y1) > .08) continue;
      if (!inPolygon(leg.x, leg.z, rec.polygon)) continue;
      return true;
    }
  }
  return false;
}

// ---- the single structural tracer
const resBuf = {}, idBuf = [], legBuf = {};
export function traceDamage(ctx, x0, y0, z0, x1, y1, z1, out, opts = null) {
  if (!out) out = {};
  clearOut(out);
  out.t = 1;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const store = getDamageStore(ctx);
  const spaces = getDamageSpaces(ctx, store);
  const skipTower = !!opts?.skipTower;
  out.spaces = spaces || null;
  let found = false;
  let items = null;
  if (store) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    items = collectCandidates(store, minX, minZ, maxX, maxZ);
    let bestT = 2;
    idBuf.length = 0;
    for (let i = 0; i < items.length; i++) {
      let rec = items[i];
      if (rec && typeof rec === 'object' && rec.id !== undefined) {
        if (idBuf.includes(rec.id)) continue;
        idBuf.push(rec.id);
        if (typeof store.get === 'function') { const fresh = store.get(rec.id); if (fresh) rec = fresh; }
      } else rec = asRecord(store, rec);
      if (!rec || rec.invalidated) continue;
      if (skipTower && recordTowerOwner(ctx, rec)) continue;
      const res = resBuf;
      let h = false;
      if (rec.polygon && !(rec.a && rec.b)) h = hitSlab(rec, x0, y0, z0, dx, dy, dz, res);
      else if (rec.a && rec.b) h = hitSurface(rec, store, x0, y0, z0, dx, dy, dz, res);
      else if (rec.polygon) h = hitSlab(rec, x0, y0, z0, dx, dy, dz, res);
      if (h === null) continue;      // passed through a through opening
      if (!h) continue;
      if (res.t < bestT - 1e-7) {
        bestT = res.t; found = true;
        Object.assign(out, res);
        out.source = 'store'; out.spaces = spaces || null;
        out.tower = recordTowerOwner(ctx, rec);
      }
    }
  }
  // Always consult the legacy collision world too: while B has not registered every surface yet (or the store is
  // empty), registered obstacles stay authoritative and unregistered walls/buildings still stop the ray.
  if (ctx?.geo) {
    clearOut(legBuf); legBuf.t = 1;
    const baseSkip = store && items ? cand => registeredAt(store, items, cand) : null;
    const skip = (skipTower || baseSkip) ? cand => {
      if (skipTower && (cand?.tower || isTowerBuilding(cand?.building) || recordTowerOwner(ctx, cand))) return true;
      return baseSkip ? baseSkip(cand) : false;
    } : null;
    if (legacySegment(ctx, x0, y0, z0, x1, y1, z1, legBuf, skip)) {
      if (!found || legBuf.t < out.t - 1e-4) {
        Object.assign(out, legBuf);
        out.source = 'legacy';
        out.spaces = spaces || null;
        out.tower = isTowerBuilding(out.building) || !!(out.wall?.building && isTowerBuilding(out.wall.building));
        found = true;
      }
    }
  }
  out.spaces = spaces || null;
  return found;
}

// ---- helpers shared with layers/fire.js, towers, colonne, weapons
export function commitDamage(ctx, event) {
  if (!destructionOn()) return null;
  const store = getDamageStore(ctx);
  if (!store || typeof store.commit !== 'function') return null;
  return store.commit(event);
}

// Did store.commit(event) actually apply the damage? A returns { applied, duplicate?, reason? }.
// Boolean/event-echoing test doubles count as applied unless they explicitly say false or carry an error/reason.
export function damageApplied(res) {
  if (res == null || res === false) return false;
  if (res === true) return true;
  if (typeof res === 'object') {
    if (res.applied !== undefined) return !!res.applied;
    if (res.error || res.reason) return false;
    return true;
  }
  return !!res;
}

// Unit incidence direction ({x,y,z}); when absent default to the surface normal of the hit.
function unitDir(d) {
  if (!d) return null;
  let x, y, z;
  if (Array.isArray(d)) { x = +d[0]; y = +(d[1] ?? 0); z = +(d[2] ?? 0); }
  else if (typeof d === 'object') { x = +d.x; y = +d.y; z = +d.z; }
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  const l = Math.hypot(x, y, z); if (l < 1e-8) return null;
  return { x: x / l, y: y / l, z: z / l };
}
export function makeDamageEvent(id, source, hit, power = 1, radius = 1, blast = false, dir = null) {
  const h = hit ? { id: hit.id, kind: hit.kind, t: hit.t, x: hit.x, y: hit.y, z: hit.z, nx: hit.nx ?? 0, ny: hit.ny ?? 0, nz: hit.nz ?? 0, owner: hit.owner ?? null } : null;
  const fallback = h ? { x: h.nx, y: h.ny, z: h.nz } : { x: 0, y: 0, z: 1 };
  const d = unitDir(dir) || unitDir(hit?.dir) || unitDir(fallback) || { x: 0, y: 0, z: 1 };
  return { id, source, hit: h, power, radius, blast, dir: d };
}

// Check a space blocker (C's SpaceIndex.blocked): contract order is (x0, y0, z0, x1, y1, z1).
// On failure it blocks (fail-safe) and reports the error instead of silently letting effects through.
export function spaceBlocked(spaces, x0, y0, z0, x1, y1, z1) {
  if (!spaces || typeof spaces.blocked !== 'function') return false;
  try { return !!spaces.blocked(x0, y0, z0, x1, y1, z1); }
  catch (err) { console.error('spaceBlocked: spaces.blocked failed; treating the path as blocked', err); return true; }
}

// Notify the store that structures in an area changed without a surface opening (tower/column collapse).
// Restore reasons reactivate instead of invalidating again (A's store handles both through invalidate/reactivate).
export function invalidateDamageArea(ctx, x, z, r, reason = 'collapse', extra = null) {
  const store = getDamageStore(ctx);
  if (!store) return false;
  const area = { x, z, r, reason, ...(extra || {}) };
  const restore = /restore|reactiv|revalid|mend/i.test(String(reason));
  if (restore) {
    for (const k of ['reactivate', 'reactivateArea', 'revalidate']) {
      if (typeof store[k] === 'function') {
        try { store[k](area); return true; } catch (err) { console.error('invalidateDamageArea: ' + k + ' failed', err); return true; }
      }
    }
  }
  for (const k of ['invalidate', 'invalidateArea', 'invalidateSurfaces']) {
    if (typeof store[k] === 'function') {
      try { store[k](area); return true; } catch (err) { console.error('invalidateDamageArea: ' + k + ' failed', err); return false; }
    }
  }
  return false;
}
