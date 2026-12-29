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

// Slab holes share one polygon list between the two floors (convention). A hole lets the ray through.
function slabHole(slab, x, z) {
  const hs = slab.holes;
  if (!hs || !hs.length) return false;
  for (let i = 0; i < hs.length; i++) if (hs[i] && inPolygon(x, z, hs[i])) return true;
  return false;
}
function slabPolyOk(slab, x, z) {
  if (slab.polygon) return inPolygon(x, z, slab.polygon);
  // fallback: some slabs may carry a flat outline in `p` or `points`
  if (slab.p) return inPolygon(x, z, slab.p);
  return false;
}

// ---- intersection of a segment with the box of a wall surface (real thickness, y0..y1, u 0..L)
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
  const yMin = Number.isFinite(s.y0) ? s.y0 : -SPAN_ID, yMax = Number.isFinite(s.y1) ? s.y1 : SPAN_ID;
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
  const t = Math.max(0, Math.min(1, tmin));
  const hx = x0 + dx * t, hy = y0 + dy * t, hz = z0 + dz * t;
  // local coordinates at the entry point
  const u = (hx - line.ax) * line.tx + (hz - line.az) * line.tz;
  const v = hy;
  if (u < -1e-4 || u > line.L + 1e-4) return false;
  // a through opening lets the ray continue (check entry and exit points of the wall)
  if (surfaceOpeningAllows(s, store, u, v)) {
    const t2 = Math.max(0, Math.min(1, tmax));
    const u2 = (x0 + dx * t2 - line.ax) * line.tx + (z0 + dz * t2 - line.az) * line.tz;
    const v2 = y0 + dy * t2;
    if (t2 > t && surfaceOpeningAllows(s, store, u2, v2)) return null;      // pass through
    // if the far point is outside the opening, the edge clips the ray: keep the hit
  }
  let nx, ny = 0, nz;
  if (axis === 1) { nx = snx * sign; nz = snz * sign; }
  else if (axis === 0) { nx = line.tx * sign; nz = line.tz * sign; }
  else if (axis === 2) { nx = 0; ny = sign; nz = 0; }
  else {
    // started inside the solid: normal against the ray
    const d2 = Math.hypot(dx, dz) || 1; nx = -dx / d2; nz = -dz / d2;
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
  out.wall = null; out.building = null; out.face = null; out.tower = false; out.roof = false;
  return true;
}

function hitSlab(s, x0, y0, z0, dx, dy, dz, out) {
  const sy0 = Number.isFinite(s.y0) ? s.y0 : -SPAN_ID, sy1 = Number.isFinite(s.y1) ? s.y1 : SPAN_ID;
  if (Math.abs(dy) < 1e-10) return false;
  const t1 = (sy1 - y0) / dy, t2 = (sy0 - y0) / dy;
  let tEntry = Math.min(t1, t2), tExit = Math.max(t1, t2);
  if (tExit < 0 || tEntry > 1) return false;
  const t = Math.max(0, tEntry);
  if (t > 1) return false;
  const hx = x0 + dx * t, hy = y0 + dy * t, hz = z0 + dz * t;
  if (!slabPolyOk(s, hx, hz)) return false;
  if (slabHole(s, hx, hz)) return false;
  const ny = dy < 0 ? 1 : -1;      // normal faces the incoming ray
  out.id = s.id; out.kind = typeof s.kind === 'string' ? s.kind : 'slab';
  out.t = t; out.x = hx; out.y = hy; out.z = hz;
  out.nx = 0; out.ny = ny || 0; out.nz = 0;
  out.owner = Array.isArray(s.owners) ? (s.owners[0] ?? null) : (s.owner ?? null);
  out.owners = s.owners || null;
  out.surfaceId = null; out.slabId = s.id;
  out.material = s.material ?? null; out.role = s.role ?? null;
  out.thickness = Math.max(0, sy1 - sy0); out.u = hx; out.v = hz;
  out.surface = null; out.slab = s; out.opening = null; out.record = s; out.source = 'store';
  out.wall = null; out.building = null; out.face = null; out.tower = false; out.roof = s.kind === 'roof' || !!s.roof;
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
  let raw = null;
  if (typeof store.nearBBox === 'function') { try { raw = store.nearBBox(minX, minZ, maxX, maxZ); } catch { /* ignore */ } }
  if (!raw && typeof store.near === 'function') raw = callNear(store.near, cx, cz, rad, minX, minZ, maxX, maxZ);
  if (raw) for (const v of normalizeList(raw)) candBuf.push(v);
  // separate surface/slab queries if the store offers them
  if (typeof store.nearSurfaces === 'function') for (const v of normalizeList(callNear(store.nearSurfaces, cx, cz, rad, minX, minZ, maxX, maxZ))) candBuf.push(v);
  if (typeof store.nearSlabs === 'function') for (const v of normalizeList(callNear(store.nearSlabs, cx, cz, rad, minX, minZ, maxX, maxZ))) candBuf.push(v);
  if (!candBuf.length) {
    // last-resort scan of the public registries (small fixtures / stores without near)
    const add = list => { if (!list) return; const it = typeof list.values === 'function' ? list.values() : list; if (typeof it[Symbol.iterator] === 'function') for (const v of it) if (v) candBuf.push(v); };
    if (!raw && typeof store.near !== 'function') { add(store.surfaces); add(store.slabs); }
    else if (!raw) { /* near returned empty: that is a real empty query */ }
  }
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
export function queryDamage(ctx, x, z, r = 7) {
  const store = getDamageStore(ctx);
  targetBuf.length = 0;
  if (store) {
    const items = collectCandidates(store, x - r, z - r, x + r, z + r);
    const seen = new Set();
    for (let i = 0; i < items.length; i++) {
      const rec = asRecord(store, items[i]); if (!rec) continue;
      if (rec.id !== undefined && seen.has(rec.id)) continue;
      if (rec.id !== undefined) seen.add(rec.id);
      const type = rec.polygon && !(rec.a && rec.b) ? 'slab' : 'surface';
      targetBuf.push({ record: rec, type });
    }
    return targetBuf;
  }
  // legacy: walls and building footprints
  const geo = ctx?.geo; if (!geo) return targetBuf;
  if (geo.walls?.near) for (const w of geo.walls.near(x, z, r)) if (!w.off) targetBuf.push({ record: w, type: 'legacy-wall' });
  if (geo.solid?.near) for (const b of geo.solid.near(x, z, r)) if (b?.p) targetBuf.push({ record: b, type: 'legacy-building' });
  return targetBuf;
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
      const L = Math.hypot(ex, ez) || 1; let nx = -ez / L, nz = ex / L;
      if (nx * sx + nz * sz > 0) { nx = -nx; nz = -nz; }
      consider(t, x0 + dx * t, hy, z0 + dz * t, nx, 0, nz, 'wall', { wall: w, building: w.building || null, id: `wall:${w.a[0].toFixed(2)}:${w.a[1].toFixed(2)}:${w.b[0].toFixed(2)}:${w.b[1].toFixed(2)}` });
    }
  }
  // building footprints (above portico arches / upper walls) and roofs
  if (geo.solid?.near) {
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
          if (ctx.breach?.ledge?.(hx, hz, hy) !== undefined) continue;
          if (b.gf && hy < (geo.ceiling?.(hx, hz) ?? 0) && !geo.inBuilding?.(hx, hz)) continue;
          const L = Math.hypot(ex, ez) || 1; let nx = -ez / L, nz = ex / L;
          if (nx * sx + nz * sz > 0) { nx = -nx; nz = -nz; }
          consider(t, hx, hy, hz, nx, 0, nz, 'building', { building: b, id: `building:${b.id ?? Math.round(b.p[0][0][0] * 100)}:${Math.round(b.p[0][0][1] * 100)}:${ri}:${i}` });
        }
      }
      // roof: crossing the top height inside the footprint
      if (Math.abs(dy) > 1e-9) {
        const t = (maxY - y0) / dy;
        if (t >= 0 && t <= 1) {
          const hx = x0 + dx * t, hz = z0 + dz * t, hy = yyAt(t);
          if (hy >= -1.5 && (!geo.indoors?.(hx, hz) && !geo.holes?.some(h => h(hx, hz)) && ctx.breach?.ledge?.(hx, hz, hy) === undefined) && inPolygon(hx, hz, b.p)) {
            if (!(b.gf && hy < (geo.ceiling?.(hx, hz) ?? 0) && !geo.inBuilding?.(hx, hz))) consider(t, hx, hy, hz, 0, dy < 0 ? 1 : -1, 0, 'building', { building: b, roof: true, id: `roof:${b.id ?? Math.round(b.p[0][0][0] * 100)}:${Math.round(b.p[0][0][1] * 100)}` });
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
    if (!rec) continue;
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
      const y0 = Number.isFinite(rec.y0) ? rec.y0 : -SPAN_ID, y1 = Number.isFinite(rec.y1) ? rec.y1 : SPAN_ID;
      if (leg.y < y0 - .2 || leg.y > y1 + .2) continue;
      if (inPolygon(leg.x, leg.z, rec.polygon)) return true;
    }
  }
  return false;
}

// ---- the single structural tracer
const resBuf = {}, idBuf = [], legBuf = {};
export function traceDamage(ctx, x0, y0, z0, x1, y1, z1, out) {
  if (!out) out = {};
  clearOut(out);
  out.t = 1;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const store = getDamageStore(ctx);
  const spaces = getDamageSpaces(ctx, store);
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
      if (!rec) continue;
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
      }
    }
  }
  // Always consult the legacy collision world too: while B has not registered every surface yet (or the store is
  // empty), registered obstacles stay authoritative and unregistered walls/buildings still stop the ray.
  if (ctx?.geo) {
    clearOut(legBuf); legBuf.t = 1;
    const skip = store && items ? cand => registeredAt(store, items, cand) : null;
    if (legacySegment(ctx, x0, y0, z0, x1, y1, z1, legBuf, skip)) {
      if (!found || legBuf.t < out.t - 1e-4) {
        Object.assign(out, legBuf);
        out.source = 'legacy';
        out.spaces = spaces || null;
        found = true;
      }
    }
  }
  out.spaces = spaces || null;
  return found;
}

// ---- helpers shared with layers/fire.js, towers, colonne, weapons
export function commitDamage(ctx, event) {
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

export function makeDamageEvent(id, source, hit, power = 1, radius = 1, blast = false) {
  const h = hit ? { id: hit.id, kind: hit.kind, t: hit.t, x: hit.x, y: hit.y, z: hit.z, nx: hit.nx ?? 0, ny: hit.ny ?? 0, nz: hit.nz ?? 0, owner: hit.owner ?? null } : null;
  return { id, source, hit: h, power, radius, blast };
}

// Check a space blocker (C's SpaceIndex.blocked): contract order is (x0, y0, z0, x1, y1, z1).
// On failure it blocks (fail-safe) and reports the error instead of silently letting effects through.
export function spaceBlocked(spaces, x0, y0, z0, x1, y1, z1) {
  if (!spaces || typeof spaces.blocked !== 'function') return false;
  try { return !!spaces.blocked(x0, y0, z0, x1, y1, z1); }
  catch (err) { console.error('spaceBlocked: spaces.blocked failed; treating the path as blocked', err); return true; }
}

// Notify the store that structures in an area changed without a surface opening (tower/column collapse).
export function invalidateDamageArea(ctx, x, z, r, reason = 'collapse', extra = null) {
  const store = getDamageStore(ctx);
  if (!store) return false;
  for (const k of ['invalidate', 'invalidateArea', 'invalidateSurfaces']) {
    if (typeof store[k] === 'function') {
      try { store[k]({ x, z, r, reason, ...(extra || {}) }); return true; } catch { /* try next */ }
    }
  }
  return false;
}
