// Local slab colliders for solid debris (lib/debris-pieces.js). The street physics world has the ground, walls and posts,
// not the store/spaces slabs of the rooms; without them a brick spawned on a floor falls through it even though
// supportTopAt says 3.20 m. Only the cells covered by the real rotated footprint (and its predicted path until the next
// sync) of live debris are laid, clipped against the slab outline and its holes/opened polygons, and removed as soon as
// a hole or a restore changes the slab, or when the debris pool is cleared or expires. One grid of 0.5 m cells shared
// by every piece in the pool: no collider per debris, no city rebuild. Updates that follow damage changes run before
// the physics step (World.preStep); moving pieces refresh on a throttled timer with prediction.
import { engine } from './physics.js';

const CELL = .5, MAX_DEPTH = 5, MAX_RECTS = 96, HORIZON = .15, EPS = 5e-4;

// extract polygon rings from the many accepted forms: flat numbers, [x,z] list, rings of [x,z], or {polygon}
function ringsOf(poly, out) {
  if (!Array.isArray(poly) || !poly.length) return out;
  const a = poly[0];
  if (typeof a === 'number') {
    const r = []; for (let i = 0; i + 1 < poly.length; i += 2) r.push([poly[i], poly[i + 1]]);
    if (r.length >= 3) out.push(r);
    return out;
  }
  if (typeof a[0] === 'number' && typeof a[1] === 'number') {
    if (poly.length >= 3) out.push(poly);
    return out;
  }
  for (const q of poly) { if (q && q.length) ringsOf(q, out); }
  return out;
}
function segHitsRect(ax, az, bx, bz, x0, z0, x1, z1) {
  const dx = bx - ax, dz = bz - az; let t0 = 0, t1 = 1;
  if (dx === 0) { if (ax < x0 || ax > x1) return false; }
  else { let a = (x0 - ax) / dx, b = (x1 - ax) / dx; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
  if (dz === 0) { if (az < z0 || az > z1) return false; }
  else { let a = (z0 - az) / dz, b = (z1 - az) / dz; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
  return true;
}
function polyCode(p) {
  const r = ringsOf(p, []);
  let n = 0, s = 0; for (const q of r) { n += q.length; for (let i = 0; i < q.length; i += 3) s += Math.abs(q[i][0]) + Math.abs(q[i][1]); }
  return r.length + ':' + n + ':' + Math.round(s * 100);
}
const hullIdx = [], hullStack = [];      // scratch: a sync asks for thousands of hulls
function pushHull(pts, out) {      // convex hull of up to 8 projected corners (monotone chain), into out
  out.length = 0;
  let n = pts.length / 2;
  const idx = hullIdx; idx.length = 0;
  for (let i = 0; i < n; i++) {      // insertion sort by x then z, ties in corner order
    let j = idx.length; while (j > 0 && (pts[idx[j - 1] * 2] - pts[i * 2] || pts[idx[j - 1] * 2 + 1] - pts[i * 2 + 1]) > 0) { idx[j] = idx[j - 1]; j--; }
    idx[j] = i;
  }
  const cross = (o, a, b) => (pts[a * 2] - pts[o * 2]) * (pts[b * 2 + 1] - pts[o * 2 + 1]) - (pts[a * 2 + 1] - pts[o * 2 + 1]) * (pts[b * 2] - pts[o * 2]);
  const h = hullStack; h.length = 0;
  for (const i of idx) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], i) <= 1e-10) h.pop(); h.push(i); }
  const lower = h.length;
  for (let k = idx.length - 2; k >= 0; k--) { const i = idx[k]; while (h.length > lower && cross(h[h.length - 2], h[h.length - 1], i) <= 1e-10) h.pop(); h.push(i); }
  h.pop();
  for (const i of h) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out;
}
function hullHitsRect(poly, x0, z0, x1, z1) {      // SAT: convex polygon (flat x,z) against an axis-aligned cell
  const n = poly.length / 2; if (!n) return false;
  let px0 = Infinity, pz0 = Infinity, px1 = -Infinity, pz1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = poly[i * 2], z = poly[i * 2 + 1]; if (x < px0) px0 = x; if (x > px1) px1 = x; if (z < pz0) pz0 = z; if (z > pz1) pz1 = z; }
  if (px1 <= x0 || px0 >= x1 || pz1 <= z0 || pz0 >= z1) return false;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = poly[i * 2], az = poly[i * 2 + 1], bx = poly[j * 2], bz = poly[j * 2 + 1];
    const nx = -(bz - az), nz = bx - ax;       // edge normal
    let p0 = Infinity, p1 = -Infinity;
    for (let k = 0; k < n; k++) { const d = poly[k * 2] * nx + poly[k * 2 + 1] * nz; if (d < p0) p0 = d; if (d > p1) p1 = d; }
    let r0 = Infinity, r1 = -Infinity;
    for (let c = 0; c < 4; c++) { const cx = c & 1 ? x1 : x0, cz = c & 2 ? z1 : z0, d = cx * nx + cz * nz; if (d < r0) r0 = d; if (d > r1) r1 = d; }
    if (p1 <= r0 || r1 <= p0) return false;
  }
  return true;
}

const byTop = (a, b) => (Number.isFinite(b.y1) ? b.y1 : b.top) - (Number.isFinite(a.y1) ? a.y1 : a.top);      // highest first

export class SlabSupports {
  constructor(ctx, helpers) {
    this.ctx = ctx; this.helpers = helpers;
    this.world = null; this.cells = new Map(); this.owners = new Map(); this.bySlab = new Map();
    this.tracked = new Set(); this.geom = new Map(); this._boundWorld = null; this._boundStore = null; this._boundSpaces = null; this._off = [];
    this._hull = []; this._pts = new Float64Array(16); this._seen = new Map(); this._within = []; this._infos = [];
  }
  track(owner) {
    this.tracked.add(owner); this._bindListeners();
    const phys = this.ctx.physics; if (phys?.world) this.bind(phys.world);
  }
  bind(world) {
    if (!world || this._boundWorld === world) return;
    this._boundWorld = world; this._bindListeners();
    const fn = () => {
      if (this.world && this.world !== world && this.ctx.physics?.world !== world) return;
      for (let pass = 0; pass < 2; pass++) {
        let any = false;
        for (const owner of this.tracked) {
          if (!owner.slabDirty) continue;
          owner.slabDirty = false; owner.slabTimer = 0; any = true;
          this.sync(owner, true);
        }
        if (!any) break;
      }
    };
    this._preStepFn = fn;
    (world.preStep ||= []).push(fn);
  }
  _bindListeners() {
    const h = this.helpers, ctx = this.ctx, store = h.store(ctx), spaces = ctx.spaces || ctx.breach?.spaces || null;
    if (store && this._boundStore !== store) {
      this._boundStore = store;
      try { if (typeof store.onChange === 'function') { const off = store.onChange(c => this._storeChange(c)); if (typeof off === 'function') this._off.push(off); } } catch { /* optional hook */ }
      try { if (typeof store.onRestore === 'function') { const off = store.onRestore(ids => this._storeRestore(ids)); if (typeof off === 'function') this._off.push(off); } } catch { /* optional hook */ }
    }
    if (spaces && this._boundSpaces !== spaces) {
      this._boundSpaces = spaces;
      try { if (typeof spaces.onSlabChange === 'function') { const off = spaces.onSlabChange(ev => this._slabEvent(ev)); if (typeof off === 'function') this._off.push(off); } } catch { /* optional hook */ }
    }
  }
  // every owner, or (with the record of a slab that changed) only those with a piece near its outline: the cells of the
  // others come from other slabs. The margin is more than a piece travels in one HORIZON at the capped 25 m/s.
  _markDirty(rec = null) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    if (rec) for (const r of ringsOf(rec.polygon || rec.p, [])) for (const q of r) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
    const local = Number.isFinite(x0) && Number.isFinite(z0);
    for (const owner of this.tracked) {
      if (local && owner.slots && !owner.slots.some(s => {
        if (!s.on) return false;
        const x = s.body ? s.body.px : s.rx, z = s.body ? s.body.pz : s.rz, m = 6 + Math.max(s.sx, s.sy, s.sz);
        return !(x < x0 - m || x > x1 + m || z < z0 - m || z > z1 + m);
      })) continue;
      owner.slabDirty = true; owner.slabActive = true;
    }
  }
  _invalidateSlab(id, wake = false) {
    if (id == null) return;
    const keys = this.bySlab.get(id), has = this.geom.has(id);
    let rec = null; try { rec = this.helpers.store(this.ctx)?.get?.(id) || null; } catch { rec = null; }
    if (rec && !this.helpers.isSlab(rec)) return;          // wall/surface damage: debris slab cells stay as they are
    if (!rec && !keys && !has) return;
    if (keys) for (const key of [...keys]) this._removeCell(key, null);
    this.geom.delete(id);
    this._markDirty(rec);
    if (!wake) return;
    if (!rec) return;
    const top = Number.isFinite(rec.y1) ? rec.y1 : (Number.isFinite(rec.top) ? rec.top : NaN);
    if (!Number.isFinite(top)) return;
    const polys = []; let d = null; try { d = store?.damage?.(id) || null; } catch { d = null; }
    if (d?.openings) for (const o of d.openings) { const p = o?.polygon ?? o?.frontPolygon ?? o?.p ?? o; if (p) polys.push(p); }
    if (Array.isArray(rec.holes)) for (const h of rec.holes) if (h) polys.push(h.polygon ?? h.p ?? h);
    for (const p of polys) {
      const rings = ringsOf(p, []); if (!rings.length) continue;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const r of rings) for (const q of r) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
      if (!Number.isFinite(x0)) continue;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rad = Math.hypot(x1 - x0, z1 - z0) / 2 + 1.2;
      for (const owner of this.tracked) if (typeof owner.wakeWhere === 'function') { try { owner.wakeWhere(cx, cz, rad, top); } catch { /* optional */ } }
    }
  }
  _storeChange(change) {
    if (!change) { this._markDirty(); return; }
    const ids = change.ids || (change.results || []).map(r => r?.id).filter(Boolean);
    const restore = change.type === 'restore';
    if (!ids || !ids.length) { this._markDirty(); return; }
    for (const id of ids) this._invalidateSlab(id, !restore);
  }
  _storeRestore(ids) {
    if (!ids || !ids.length) { this._markDirty(); return; }
    for (const raw of ids) this._invalidateSlab(typeof raw === 'object' ? raw?.id : raw, false);
  }
  _slabEvent(ev) {
    if (!ev) return;
    const slab = ev.slab || ev; const id = slab?.id; if (id == null) return;
    this._invalidateSlab(id, false);
    if (ev.polygon) {
      const rings = ringsOf(ev.polygon, []); if (!rings.length) return;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const r of rings) for (const q of r) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < z0) z0 = q[1]; if (q[1] > z1) z1 = q[1]; }
      if (!Number.isFinite(x0)) return;
      const top = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rad = Math.hypot(x1 - x0, z1 - z0) / 2 + 1.2;
      if (!Number.isFinite(top)) return;
      for (const owner of this.tracked) if (typeof owner.wakeWhere === 'function') { try { owner.wakeWhere(cx, cz, rad, top); } catch { /* optional */ } }
    }
  }
  _removeCell(key, exceptOwner) {
    const cell = this.cells.get(key); if (!cell) return;
    this.cells.delete(key);
    if (this.world && cell.cols) for (const c of cell.cols) { try { this.world.removeCollider(c, false); } catch { /* world replaced */ } }
    const set = this.bySlab.get(cell.slabId); if (set) { set.delete(key); if (!set.size) this.bySlab.delete(cell.slabId); }
    for (const o of this.tracked) { if (o === exceptOwner) continue; const prev = this.owners.get(o); if (prev && prev.has(key)) { o.slabDirty = true; o.slabActive = true; } }
  }
  _unref(key, owner) {
    const cell = this.cells.get(key); if (!cell) return;
    cell.owners.delete(owner);
    if (!cell.owners.size) this._removeCell(key, owner);
  }
  release(owner) {
    const prev = this.owners.get(owner); if (prev) { for (const key of [...prev]) this._unref(key, owner); }
    this.owners.delete(owner);
  }
  dropAll() {
    const world = this.world;
    if (world) for (const cell of this.cells.values()) { if (cell.cols) for (const c of cell.cols) { try { world.removeCollider(c, false); } catch { /* world replaced */ } } }
    if (this._boundWorld?.preStep && this._preStepFn) { const a = this._boundWorld.preStep, i = a.indexOf(this._preStepFn); if (i >= 0) a.splice(i, 1); }
    this.cells.clear(); this.bySlab.clear(); this.owners.clear(); this.geom.clear();
    this.world = null; this._boundWorld = null; this._preStepFn = null;
  }
  _slabSig(slab) {
    const h = this.helpers, ctx = this.ctx, store = h.store(ctx);
    const poly = slab.polygon || slab.p; let d = null; try { d = store?.damage?.(slab.id) || null; } catch { d = null; }
    let sig = slab.id + '|' + (Number.isFinite(slab.y0) ? slab.y0 : '') + '|' + (Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : '')) + '|' + polyCode(poly);
    const hs = slab.holes; if (Array.isArray(hs)) { sig += '|H' + hs.length; for (const q of hs) sig += ',' + polyCode(q?.polygon ?? q?.p ?? q); }
    const ops = d?.openings; if (Array.isArray(ops)) { sig += '|O' + ops.length + ':' + (Number.isFinite(d.revision) ? d.revision : ''); for (const o of ops) sig += ',' + polyCode(o?.polygon ?? o?.frontPolygon ?? o?.p ?? o); }
    for (const o of slab.openings || []) sig += '|S' + polyCode(o?.polygon ?? o?.p ?? o);
    return sig;
  }
  _slabInfo(slab) {
    let info = this.geom.get(slab.id);
    if (info && this._seen.get(slab.id) === info) return info;      // signature already checked in this sync: nothing changes during one
    const sig = this._slabSig(slab);
    if (info && info.sig === sig) { this._seen.set(slab.id, info); return info; }
    const rings = [];
    ringsOf(slab.polygon || slab.p, rings);
    const hs = slab.holes; if (Array.isArray(hs)) for (const q of hs) ringsOf(q?.polygon ?? q?.p ?? q, rings);
    const ctx = this.ctx, h = this.helpers, store = h.store(ctx);
    let d = null; try { d = store?.damage?.(slab.id) || null; } catch { d = null; }
    if (d?.openings) for (const o of d.openings) ringsOf(o?.polygon ?? o?.frontPolygon ?? o?.p ?? o, rings);
    if (Array.isArray(slab.openings)) for (const o of slab.openings) ringsOf(o?.polygon ?? o?.p ?? o, rings);
    const top = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
    const bottom = Number.isFinite(slab.y0) ? slab.y0 : top - .2;
    this.geom.set(slab.id, info = { sig, rings, top, bottom, cells: new Map() });
    this._seen.set(slab.id, info);
    return info;
  }
  _cellRects(slab, info, ix, iz) {
    const ck = ix * 65536 + iz;
    if (info.cells.has(ck)) return info.cells.get(ck);
    const h = this.helpers, ctx = this.ctx, rings = info.rings;
    const sx0 = ix * CELL, sz0 = iz * CELL, sx1 = sx0 + CELL, sz1 = sz0 + CELL;
    const rects = [];
    let count = 0;
    const boundary = (x0, z0, x1, z1) => {
      for (let r = 0; r < rings.length; r++) { const ring = rings[r]; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (segHitsRect(ring[j][0], ring[j][1], ring[i][0], ring[i][1], x0, z0, x1, z1)) return true; }
      return false;
    };
    const emit = (x0, z0, x1, z1) => {
      if (count >= MAX_RECTS) return;
      const last = rects[rects.length - 1];
      if (last && Math.abs(last.z0 - z0) < 1e-9 && Math.abs(last.z1 - z1) < 1e-9 && Math.abs(last.x1 - x0) < 1e-9) last.x1 = x1;
      else rects.push({ x0, x1, z0, z1 });
      count++;
    };
    const walk = (x0, z0, x1, z1, depth) => {
      if (count >= MAX_RECTS) return;
      const ix0 = x0 + EPS, ix1 = x1 - EPS, iz0 = z0 + EPS, iz1 = z1 - EPS;
      if (!boundary(ix0, iz0, ix1, iz1)) {
        if (h.intact(ctx, slab, (x0 + x1) * .5, (z0 + z1) * .5)) emit(x0, z0, x1, z1);
        return;
      }
      if (depth >= MAX_DEPTH) {
        if (h.intact(ctx, slab, (x0 + x1) * .5, (z0 + z1) * .5)) emit(x0, z0, x1, z1);
        return;
      }
      const xm = (x0 + x1) * .5, zm = (z0 + z1) * .5;
      walk(x0, z0, xm, zm, depth + 1); walk(xm, z0, x1, zm, depth + 1); walk(x0, zm, xm, z1, depth + 1); walk(xm, zm, x1, z1, depth + 1);
    };
    walk(sx0, sz0, sx1, sz1, 0);
    // merge equal-width runs along z where possible (fewer colliders for a cell cut by a thin hole)
    if (rects.length > 1) {
      const merged = [];
      for (const a of rects) {
        let done = false;
        for (const b of merged) if (Math.abs(a.x0 - b.x0) < 1e-9 && Math.abs(a.x1 - b.x1) < 1e-9 && Math.abs(a.z0 - b.z1) < 1e-9) { b.z1 = a.z1; done = true; break; }
        if (!done) merged.push({ x0: a.x0, x1: a.x1, z0: a.z0, z1: a.z1 });
      }
      rects.length = 0; for (const a of merged) rects.push(a);
    }
    info.cells.set(ck, rects);
    return rects;
  }
  _ensureCell(R, slab, info, ix, iz, key, owner) {
    const rects = this._cellRects(slab, info, ix, iz);
    if (!rects.length) return false;
    const top = info.top, bottom = info.bottom;
    let cell = this.cells.get(key);
    if (cell && (cell.slabId !== slab.id || cell.rects !== rects || Math.abs(cell.top - top) > .002 || Math.abs(cell.bottom - bottom) > .002 || !cell.cols?.length)) {
      this._removeCell(key, owner);
      cell = null;
    }
    if (cell) { cell.owners.add(owner); return true; }
    const halfH = Math.max(.03, Math.abs(top - bottom) * .5), cy = (top + bottom) * .5;
    const cols = [];
    for (const q of rects) {
      const wx = q.x1 - q.x0, wz = q.z1 - q.z0;
      if (wx <= 1e-5 || wz <= 1e-5) continue;
      try { cols.push(this.world.createCollider(R.ColliderDesc.cuboid(wx * .5, halfH, wz * .5).setTranslation((q.x0 + q.x1) * .5, cy, (q.z0 + q.z1) * .5).setFriction(.85).setRestitution(.05))); } catch { /* world replaced */ }
    }
    if (!cols.length) return false;
    cell = { slabId: slab.id, top, bottom, ix, iz, cols, rects, owners: new Set([owner]) };
    this.cells.set(key, cell);
    let set = this.bySlab.get(slab.id); if (!set) this.bySlab.set(slab.id, set = new Set()); set.add(key);
    return true;
  }
  // Lay/refresh the slab cells under this Pieces pool's live debris (rotated footprint + predicted path) and remove
  // cells that are no longer wanted or no longer intact.
  sync(pieces, force = false) {
    const phys = this.ctx.physics, R = engine();
    this.tracked.add(pieces);
    this._bindListeners();
    if (!phys?.world || !R) { this.release(pieces); this.world = null; return; }
    if (this.world !== phys.world) { this.dropAll(); this.world = phys.world; }
    this.bind(phys.world);
    const h = this.helpers, ctx = this.ctx, store = h.store(ctx), desired = new Set();
    this._seen.clear();
    const candidateList = (cx, cz, rad) => {
      const out = []; if (!store || typeof store.near !== 'function') return out;
      let near = null; try { near = (store.peek || store.near)(cx, cz, rad); } catch { near = null; }      // peek: only reading
      if (!near) return out;
      for (const raw of near) {
        if (!raw) continue;
        let rec = raw; if (raw.id != null && typeof store.get === 'function') { try { rec = store.get(raw.id) || raw; } catch { rec = raw; } }
        if (!rec || rec.off || rec.removed || !h.isSlab(rec)) continue;
        const top = Number.isFinite(rec.y1) ? rec.y1 : (Number.isFinite(rec.top) ? rec.top : NaN);
        if (!Number.isFinite(top)) continue;
        if (!out.some(q => q.id === rec.id)) out.push(rec);
      }
      return out;
    };
    for (const s of pieces.slots) {
      if (!s.on || s.fade !== 1) continue;
      let x, y, z, hx, hy, hz, ax, ay, az, vx = 0, vy = 0, vz = 0, hasVel = false;
      if (s.body) {
        const b = s.body; if (!b.on) continue;
        x = b.px; y = b.py; z = b.pz; hx = Math.max(.01, b.hx); hy = Math.max(.01, b.hy); hz = Math.max(.01, b.hz);
        const r = b.r; ax = [r[0], r[3], r[6]]; ay = [r[1], r[4], r[7]]; az = [r[2], r[5], r[8]];
        vx = b.vx || 0; vy = b.vy || 0; vz = b.vz || 0; hasVel = vx * vx + vy * vy + vz * vz > 1e-4;
        if (hasVel && Math.hypot(vx, vy, vz) > 25) { const k = 25 / Math.hypot(vx, vy, vz); vx *= k; vy *= k; vz *= k; }
      } else {
        x = s.rx; y = s.ry; z = s.rz; if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
        hx = Math.max(.01, s.sx * .5); hy = Math.max(.01, s.sy * .5); hz = Math.max(.01, s.sz * .5);
        const m = s.pose; ax = [m[0], m[1], m[2]]; ay = [m[4], m[5], m[6]]; az = [m[8], m[9], m[10]];
      }
      if (y < .02) continue;
      // sample the predicted path densely enough that consecutive footprints touch (no gap before the next sync)
      let nS = 1;
      if (hasVel) { const travel = (Math.hypot(vx, vz) + Math.abs(vy)) * HORIZON; nS = Math.max(2, Math.min(32, Math.ceil(travel / (CELL * .5)) + 1)); }
      // One store query round the whole predicted path instead of one per sample (up to 32): each sample then takes from
      // it the slabs within its own radius (for a slab the store measures the distance to its bounding box). Most of the
      // city has no slab at all, and the piece is done at once.
      let path = null;
      if (nS > 1) {
        const ex = Math.abs(ax[0]) * hx + Math.abs(ay[0]) * hy + Math.abs(az[0]) * hz, ez = Math.abs(ax[2]) * hx + Math.abs(ay[2]) * hy + Math.abs(az[2]) * hz;
        const found = candidateList(x + vx * HORIZON * .5, z + vz * HORIZON * .5, Math.hypot(ex, ez) + .36 + Math.hypot(vx, vz) * HORIZON * .5);
        if (!found.length) continue;
        if (found.every(sl => sl._bbox)) { path = found; path.sort(byTop); }      // without a box (another kind of store) ask per sample
      }
      for (let si = 0; si < nS; si++) {
        const t = hasVel ? (si / (nS - 1)) * HORIZON : 0;
        const cx = x + (hasVel ? vx * t : 0), cz = z + (hasVel ? vz * t : 0), cy = y + (hasVel ? vy * t - 4.905 * t * t : 0);
        let k = 0;
        for (let sx = -1; sx <= 1; sx += 2) for (let sy = -1; sy <= 1; sy += 2) for (let sz = -1; sz <= 1; sz += 2) {
          const lx = sx * hx, ly = sy * hy, lz = sz * hz;
          this._pts[k++] = cx + ax[0] * lx + ay[0] * ly + az[0] * lz;
          this._pts[k++] = cz + ax[2] * lx + ay[2] * ly + az[2] * lz;
        }
        const hull = pushHull(this._pts, this._hull);
        if (!hull.length) continue;
        let hx0 = Infinity, hz0 = Infinity, hx1 = -Infinity, hz1 = -Infinity;
        for (let i = 0; i < hull.length; i += 2) { const px = hull[i], pz = hull[i + 1]; if (px < hx0) hx0 = px; if (px > hx1) hx1 = px; if (pz < hz0) hz0 = pz; if (pz > hz1) hz1 = pz; }
        if (!Number.isFinite(hx0)) continue;
        const bottom = cy - (Math.abs(ax[1]) * hx + Math.abs(ay[1]) * hy + Math.abs(az[1]) * hz);
        const ccx = (hx0 + hx1) * .5, ccz = (hz0 + hz1) * .5, rad = Math.hypot(hx1 - hx0, hz1 - hz0) * .5 + .35;
        let slabs;
        if (path) {
          slabs = this._within; slabs.length = 0;
          for (let q = 0; q < path.length; q++) {
            const bb = path[q]._bbox, dx = ccx < bb[0] ? bb[0] - ccx : ccx > bb[2] ? ccx - bb[2] : 0, dz = ccz < bb[1] ? bb[1] - ccz : ccz > bb[3] ? ccz - bb[3] : 0;
            if (Math.hypot(dx, dz) <= rad + .001) slabs.push(path[q]);
          }
        } else { slabs = candidateList(ccx, ccz, rad); slabs.sort(byTop); }
        if (!slabs.length) continue;
        const infos = this._infos; infos.length = 0; for (let q = 0; q < slabs.length; q++) infos.push(this._slabInfo(slabs[q]));
        const i0 = Math.floor(hx0 / CELL), i1 = Math.floor(hx1 / CELL), j0 = Math.floor(hz0 / CELL), j1 = Math.floor(hz1 / CELL);
        for (let ix = i0; ix <= i1; ix++) for (let iz = j0; iz <= j1; iz++) {
          const x0 = ix * CELL, z0 = iz * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
          if (!hullHitsRect(hull, x0, z0, x1, z1)) continue;
          // highest intact slab below (or flush with) the piece at this sample; a cell cut by a hole falls through to the next slab
          for (let q = 0; q < slabs.length; q++) {
            const info = infos[q];
            if (info.top > bottom + .08) continue;
            const key = slabs[q].id + '|' + ix + '|' + iz;
            if (desired.has(key)) break;
            if (this._ensureCell(R, slabs[q], info, ix, iz, key, pieces)) { desired.add(key); break; }
            else if (this.cells.has(key)) this._removeCell(key, pieces);
          }
        }
      }
    }
    const prev = this.owners.get(pieces);
    if (prev) for (const key of [...prev]) if (!desired.has(key)) this._unref(key, pieces);
    this.owners.set(pieces, desired);
    // keep the geometry cache bounded: drop slab entries that no cell uses and are not near this pool
    if (this.geom.size > 64) for (const id of [...this.geom.keys()]) if (!this.bySlab.has(id) && this.geom.size > 64) this.geom.delete(id);
  }
}
