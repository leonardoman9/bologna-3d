// Loose furniture and objects inside rooms: everything indoors is as physical as on the street. A prop is a piece of the
// scene that can be moved: a plain Object3D (registerProp), some instances of an InstancedMesh, or the triangles that fall
// inside a box of an already merged room mesh (carveProps: they are rewritten in place, so the room looks the same and costs
// no extra draw calls). Rigid bodies (Rapier, loaded by lib/physics.js) exist only around the walker and sleep until
// touched. This world is separate from the street one because rooms stand on many floors, above and below the ground:
// here y is the absolute height (geometry y + the level the room is drawn at).
import * as THREE from 'three';
import { engine } from './physics.js';
import { materialForHint } from './prop-audio.js';
import { ringOf, inRing, isSlabRecord } from './debris-pieces.js';
import { groundOf } from './treads.js';

const STEP = 1/60, EYE = 1.7, NEAR = 14, DROP = 24, HOME = 70, GC = 16, FC = 3, HEAVY = 80, VMAX = 12, SHRINK = .012;
// the vehicles as solid things among the loose ones: how many at once, and their own bit for the solver, so that one piece
// wedged against something can stop being pushed by them for a moment
const CARS = 6, CAR_SOLVE = (0x0002 << 16) | 0xffff, ALL_SOLVE = 0xffffffff, NO_CARS = 0xfffffffd;
const Y = new THREE.Vector3(0, 1, 0);
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), m3 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v1 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), quat = new THREE.Quaternion();

const levelOf = (ctx, mesh, x, z) => { const a = mesh.geometry.attributes.aGround, g = a ? a.getX(0) : 0; return g > 0 ? g - 4096 : ctx.geo.height?.(x, z) ?? 0; };

// ---- local support graph (lib/indoor.js): wall/slab -> prop/attachment -> objects resting on them.
// Nodes are registered for the objects actually involved (room props, attachments delivered by B, loose objects);
// links live in `supports` and are indexed by support id + an 8 m cell grid, so a commit/restore touches only the
// affected nodes. No global scans, no per-frame allocations. Verification uses the residual geometry (opening polygons
// subtracted from each support interval/polygon) and C's spatial model when present; if nothing is known about a support
// the node stays held (never breaks an unrelated room).
const supportStore = ctx => ctx?.damageStore || ctx?.breach?.store || ctx?.store || ctx?.inject?.store || null;
const supportSpaces = ctx => ctx?.spaces || ctx?.breach?.spaces || null;
// Props live at absolute heights (their mesh level, e.g. the terrain height, plus the room/store flat y); store slabs and
// spaces floors are in flat coordinates. Every support comparison converts once through the prop's own reference level.
const refOf = node => Number.isFinite(node?.meta?.ref) ? node.meta.ref : 0;
const localY = (node, y) => y - refOf(node);
function recOf(ctx, id) {
  if (id == null) return null;
  const store = supportStore(ctx);
  try { return store?.get?.(id) || store?.slabs?.get?.(id) || store?.surfaces?.get?.(id) || null; } catch { return null; }
}
function openingsOfSupport(ctx, id, slab) {
  const out = [], seen = new Set();
  const add = o => {
    if (!o) return;
    const poly = o.polygon ?? o.points ?? o;
    if (!Array.isArray(poly)) return;
    const key = o.id || `${o.surfaceId || ''}|${o.projectedFrom || ''}|${poly.length}|${poly[0]?.[0] ?? poly[0]},${poly[0]?.[1] ?? poly[1]}`;
    if (seen.has(key)) return; seen.add(key);
    if (o.through === false || o.door) return;
    out.push(o.polygon ? o : { polygon: o, through: true });
  };
  const store = supportStore(ctx);
  try { const d = store?.damage?.(id); if (d?.openings) for (const o of d.openings) add(o); } catch {}
  const rec = recOf(ctx, id);
  if (rec) {
    if (Array.isArray(rec.openings)) for (const o of rec.openings) add(o);
    if (Array.isArray(rec.holes)) for (const h of rec.holes) add({ polygon: h, through: true });
  }
  const spaces = supportSpaces(ctx);
  if (spaces?.openingsFor) { try { const ops = spaces.openingsFor(id); if (Array.isArray(ops)) for (const o of ops) add(o); } catch {} }
  return out;
}
function supportKey(s) {
  if (!s) return '';
  if (s.kind === 'ground') return 'ground';
  if (s.kind === 'floor') return 'floor';
  if (s.kind === 'object') return 'object:' + (s.parentId ?? s.id ?? '');
  return (s.kind || 'surface') + ':' + (s.id ?? s.surfaceId ?? s.slabId ?? '');
}
export class SupportGraph {
  constructor(ctx, indoor = null) {
    this.ctx = ctx; this.indoor = indoor;
    this.nodes = new Map(); this.bySupport = new Map(); this.grid = new Map();
    this._seq = 0; this._bound = new Set(); this._off = [];
  }
  cell(x, z) { return Math.floor(x / 8) * 8192 + Math.floor(z / 8); }
  // bind to A's store (onChange if exposed, onRestore) and C's spaces hooks; safe if they do not exist yet
  ensureBound() {
    const ctx = this.ctx, store = supportStore(ctx), spaces = supportSpaces(ctx);
    if (store && !this._bound.has(store)) {
      this._bound.add(store);
      if (typeof store.onChange === 'function') { try { const off = store.onChange(c => this.handleChange(c)); if (typeof off === 'function') this._off.push(off); } catch {} }
      if (typeof store.onRestore === 'function') { try { const off = store.onRestore(ids => this.handleRestore(ids)); if (typeof off === 'function') this._off.push(off); } catch {} }
    }
    if (spaces && !this._bound.has(spaces)) {
      this._bound.add(spaces);
      if (typeof spaces.onSurfaceChange === 'function') { try { const off = spaces.onSurfaceChange(s => this.handleSurface(s)); if (typeof off === 'function') this._off.push(off); } catch {} }
      if (typeof spaces.onSlabChange === 'function') { try { const off = spaces.onSlabChange(ev => this.handleSlab(ev)); if (typeof off === 'function') this._off.push(off); } catch {} }
    }
    // attachments delivered by B: track the ones registered in the geometry (indexed by surface, no scene scan)
    const geometry = this.ctx.breachGeometry || this.ctx.breach?.geometry || store?.geometry || null;
    if (geometry && geometry.attachments && this._attBound !== geometry) {
      this._attBound = geometry;
      for (const att of geometry.attachments.values()) {
        if (!att || this.nodes.has('att:' + att.id)) continue;
        if (geometry.removed?.has(att.id)) continue;      // already fallen: the geometry owns its fragment once
        this.registerAttachment(att);
      }
    }
  }
  // refresh attachment nodes belonging to one damaged surface (uses B's attBySurface index when present)
  syncAttachments(surfaceId) {
    if (surfaceId == null) return;
    const ctx = this.ctx, store = supportStore(ctx);
    const geometry = ctx.breachGeometry || ctx.breach?.geometry || store?.geometry || null;
    if (geometry?.attachments) {
      const ids = geometry.attBySurface?.get(surfaceId);
      if (ids && ids.size) for (const attId of ids) {
        const att = geometry.attachments.get(attId); if (!att) continue;
        const nid = 'att:' + att.id;
        if (!this.nodes.has(nid) && !geometry.removed?.has(att.id)) this.registerAttachment(att);
      }
    }
    // attachments listed on A's record (specs with supports)
    const rec = recOf(ctx, surfaceId);
    if (rec && Array.isArray(rec.attachments)) for (const att of rec.attachments) {
      if (!att || att.id == null) continue;
      const nid = 'att:' + att.id;
      if (!this.nodes.has(nid)) this.registerAttachment({ id: att.id, kind: att.kind || 'attachment', surfaceId, supports: att.supports || [att], owners: rec.owners });
    }
  }
  // when the store/spaces are created after Indoor (layers load in any order), try again lazily
  rebind() {
    const store = supportStore(this.ctx), spaces = supportSpaces(this.ctx);
    if ((store && !this._bound.has(store)) || (spaces && !this._bound.has(spaces))) this.ensureBound();
  }
  dispose() { for (const off of this._off) try { off(); } catch {} this._off.length = 0; this._bound.clear(); }
  index(node, on = true) {
    const keys = new Set(node.supports.map(supportKey));
    for (const k of keys) {
      if (!k) continue;
      let set = this.bySupport.get(k);
      if (on) { if (!set) this.bySupport.set(k, set = new Set()); set.add(node.id); }
      else if (set) { set.delete(node.id); if (!set.size) this.bySupport.delete(k); }
    }
    const c = this.cell(node.x, node.z);
    let g = this.grid.get(c);
    if (on) { if (!g) this.grid.set(c, g = new Set()); g.add(node.id); }
    else if (g) { g.delete(node.id); if (!g.size) this.grid.delete(c); }
  }
  normalizeSupport(s, node) {
    if (!s) return null;
    const o = typeof s === 'string' ? { kind: s } : { ...s };
    if (!o.kind) o.kind = o.slabId != null ? 'slab' : o.surfaceId != null ? 'surface' : o.parentId != null ? 'object' : 'surface';
    if (o.kind === 'slab' && o.id == null) o.id = o.slabId;
    if (o.kind === 'surface' && o.id == null) o.id = o.surfaceId;
    if (o.kind === 'slab' || o.kind === 'floor') { if (!Number.isFinite(o.x)) o.x = node?.x; if (!Number.isFinite(o.z)) o.z = node?.z; }
    return o;
  }
  addNode(id, spec = {}) {
    this.ensureBound();
    let node = this.nodes.get(id);
    const fresh = !node;
    if (fresh) { node = { id, kind: spec.kind || 'object', x: spec.x ?? 0, y: spec.y ?? 0, z: spec.z ?? 0, r: spec.r ?? 1, alive: true, lost: false, supports: [], hooks: {}, meta: null }; node._cell = this.cell(node.x, node.z); }
    const oldCell = node._cell;
    if (spec.kind) node.kind = spec.kind;
    if (Number.isFinite(spec.x)) node.x = spec.x;
    if (Number.isFinite(spec.y)) node.y = spec.y;
    if (Number.isFinite(spec.z)) node.z = spec.z;
    if (Number.isFinite(spec.r)) node.r = spec.r;
    if (spec.meta !== undefined) node.meta = spec.meta;
    if (spec.onLost) node.hooks.onLost = spec.onLost;
    if (spec.onRestored) node.hooks.onRestored = spec.onRestored;
    if (spec.holds) node.hooks.holds = spec.holds;
    const supports = spec.supports ? spec.supports.map(s => this.normalizeSupport(s, node)).filter(Boolean) : (fresh ? [{ kind: 'ground' }] : node.supports);
    const nextCell = this.cell(node.x, node.z);
    if (fresh) {
      node.supports = supports; node._cell = nextCell;
      this.nodes.set(id, node);
      for (const s of node.supports) { const k = supportKey(s); let set = this.bySupport.get(k); if (!set) this.bySupport.set(k, set = new Set()); set.add(id); }
      let g = this.grid.get(nextCell); if (!g) this.grid.set(nextCell, g = new Set()); g.add(id);
    } else {
      const oldKeys = node.supports.map(supportKey).join('|'), newKeys = supports.map(supportKey).join('|');
      if (oldKeys !== newKeys || oldCell !== nextCell) {
        for (const s of node.supports) { const k = supportKey(s), set = this.bySupport.get(k); if (set) { set.delete(id); if (!set.size) this.bySupport.delete(k); } }
        const g = this.grid.get(oldCell); if (g) { g.delete(id); if (!g.size) this.grid.delete(oldCell); }
        node.supports = supports; node._cell = nextCell;
        for (const s of node.supports) { const k = supportKey(s); let set = this.bySupport.get(k); if (!set) this.bySupport.set(k, set = new Set()); set.add(id); }
        let ng = this.grid.get(nextCell); if (!ng) this.grid.set(nextCell, ng = new Set()); ng.add(id);
      }
    }
    this.evaluate(node, fresh ? 'register' : 'update');
    return node;
  }
  removeNode(id) {
    const node = this.nodes.get(id); if (!node) return false;
    node.alive = false;
    for (const s of node.supports) { const k = supportKey(s), set = this.bySupport.get(k); if (set) { set.delete(id); if (!set.size) this.bySupport.delete(k); } }
    const g = this.grid.get(this.cell(node.x, node.z)); if (g) { g.delete(id); if (!g.size) this.grid.delete(this.cell(node.x, node.z)); }
    this.nodes.delete(id);
    // dependents have lost their parent object
    const deps = this.bySupport.get('object:' + id);
    if (deps && deps.size) for (const dep of [...deps]) { const d = this.nodes.get(dep); if (d) this.evaluate(d, 'parent-removed'); }
    return true;
  }
  setSupports(id, supports, opts = {}) {
    const node = this.nodes.get(id); if (!node) return null;
    const next = (supports || []).map(s => this.normalizeSupport(s, node)).filter(Boolean);
    const oldKeys = node.supports.map(supportKey).join('|'), newKeys = next.map(supportKey).join('|');
    if (oldKeys === newKeys) return node;
    for (const s of node.supports) { const k = supportKey(s), set = this.bySupport.get(k); if (set) { set.delete(id); if (!set.size) this.bySupport.delete(k); } }
    node.supports = next;
    for (const s of node.supports) { const k = supportKey(s); let set = this.bySupport.get(k); if (!set) this.bySupport.set(k, set = new Set()); set.add(id); }
    if (!opts.noEval) this.evaluate(node, opts.reason || 'supports');
    return node;
  }
  // residual support verification ---------------------------------------------------------------------------
  holdsSupport(sup, node) {
    if (typeof sup.holds === 'function') { try { return !!sup.holds(node); } catch { return true; } }
    if (node.hooks.holds && sup.kind === 'custom') { try { return !!node.hooks.holds(sup, node); } catch { return true; } }
    const ctx = this.ctx;
    if (sup.kind === 'ground') return true;
    if (sup.kind === 'object') {
      const p = this.nodes.get(sup.parentId ?? sup.id);
      return !!p && p.alive && !p.lost;
    }
    if (sup.kind === 'floor') {
      const x = sup.x ?? node.x, z = sup.z ?? node.z, y = sup.y ?? localY(node, node.y);
      const spaces = supportSpaces(ctx);
      if (spaces?.support) { try { const top = spaces.support(x, z, y + .06); if (top === null || top === undefined) return false; return Math.abs(top - y) <= .45; } catch {} }
      // store slabs covering this point: if there is one at this height, it holds only if not cut
      const store = supportStore(ctx);
      if (store) {
        let rec = recOf(ctx, sup.id); const list = rec ? [rec] : [];
        if (!rec) { try { const near = (store.peek || store.near)?.(x, z, 0); if (near) for (const q of near) if (isSlabRecord(q) && Math.abs((q.y1 ?? q.top ?? 0) - y) <= .45) list.push(q); } catch {} }
        if (list.length) {
          for (const slab of list) {
            const poly = slab.polygon || slab.p; if (poly) { const ring = ringOf(poly); if (ring.length >= 3 && !inRing(x, z, ring)) continue; }
            const ops = openingsOfSupport(ctx, slab.id, true);
            let cut = false; for (const o of ops) { const ring = ringOf(o.polygon ?? o); if (ring.length >= 3 && inRing(x, z, ring)) { cut = true; break; } }
            if (!cut) return true;
          }
          return false;
        }
        if (y > .05) return false;      // an upper-room floor with no slab record left under it (unload/mend) is gone
      }
      return true;
    }
    if (sup.kind === 'slab') {
      const id = sup.id ?? sup.slabId; const rec = recOf(ctx, id);
      if (!rec) return false;           // record removed (stream/mend): the slab is no longer there
      if (rec.invalidated || rec.off || rec.removed) return false;
      const x = sup.x ?? node.x, z = sup.z ?? node.z;
      const top = Number.isFinite(rec.y1) ? rec.y1 : (Number.isFinite(rec.top) ? rec.top : NaN);
      if (Number.isFinite(sup.y) && Number.isFinite(top) && Math.abs(top - sup.y) > .12) return false;
      {
        const poly = rec.polygon || rec.p;
        if (poly && Array.isArray(poly) && poly.length) {
          const rings = typeof poly[0]?.[0] === 'number' ? [poly] : Array.isArray(poly[0]) && Array.isArray(poly[0][0]) ? poly : [];
          if (rings.length) { if (!inRing(x, z, rings[0])) return false; for (let i = 1; i < rings.length; i++) if (inRing(x, z, rings[i])) return false; }
        }
        if (sup.y != null && !Number.isFinite(sup.y)) return true;
      }
      if (typeof sup.inside === 'function') { if (!sup.inside(x, z)) return false; }
      const ops = openingsOfSupport(ctx, id, true);
      for (const o of ops) { const ring = ringOf(o.polygon ?? o); if (ring.length >= 3 && inRing(x, z, ring)) return false; }
      return true;
    }
    // wall/surface support: does any real piece of the support region survive the openings?
    const id = sup.id ?? sup.surfaceId;
    if (id == null) return true;
    const rec = recOf(ctx, id);
    if (rec?.invalidated) return false;
    if (rec && Array.isArray(rec.attachments) && (sup.attachment || sup.attachmentId)) {
      for (const at of rec.attachments) if (at && at.lost && (at === sup.attachment || (sup.attachmentId && (at.id === sup.attachmentId || at.attachmentId === sup.attachmentId)))) return false;
    }
    if (typeof sup.alive === 'function') { try { if (!sup.alive()) return false; } catch {} }
    const ops = openingsOfSupport(ctx, id, false);
    if (!ops.length) return true;
    let ring = sup.polygon ? ringOf(sup.polygon) : null;
    let x0, x1, y0, y1, inside = null;
    if (ring && ring.length >= 3) {
      x0 = Infinity; x1 = -Infinity; y0 = Infinity; y1 = -Infinity;
      for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      inside = (u, y) => inRing(u, y, ring);
    } else if (Number.isFinite(sup.u0) && Number.isFinite(sup.u1) && Number.isFinite(sup.y0) && Number.isFinite(sup.y1)) {
      x0 = Math.min(sup.u0, sup.u1); x1 = Math.max(sup.u0, sup.u1); y0 = Math.min(sup.y0, sup.y1); y1 = Math.max(sup.y0, sup.y1);
    } else if (Number.isFinite(sup.u) && Number.isFinite(sup.y)) {
      x0 = sup.u - .02; x1 = sup.u + .02; y0 = sup.y - .02; y1 = sup.y + .02;
    } else return true;      // no support region known: do not break unrelated objects
    if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) return false;
    const N = 11;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = x0 + (i + .5) / N * (x1 - x0), y = y0 + (j + .5) / N * (y1 - y0);
      if (inside && !inside(u, y)) continue;
      let cut = false;
      for (const o of ops) { const r = ringOf(o.polygon ?? o); if (r.length >= 3 && inRing(u, y, r)) { cut = true; break; } }
      if (!cut) return true;
    }
    return false;
  }
  holds(node) { if (!node.supports.length) return true; for (const s of node.supports) if (this.holdsSupport(s, node)) return true; return false; }
  evaluate(node, reason = 'change') {
    if (!node || !node.alive) return;
    if (node.lost) {
      if (this.holds(node)) {
        node.lost = false; node.lastReason = null;
        this.indoor?.reopenFloors?.();
        try { node.hooks.onRestored?.(node, reason); } catch {}
        const deps = this.bySupport.get('object:' + node.id);
        if (deps && deps.size) for (const id of [...deps]) { const d = this.nodes.get(id); if (d) this.evaluate(d, 'parent-back'); }
      }
      return;
    }
    if (!this.holds(node)) {
      node.lost = true; node.lastReason = reason;
      try { node.hooks.onLost?.(node, reason); } catch {}
      const deps = this.bySupport.get('object:' + node.id);
      if (deps && deps.size) for (const id of [...deps]) { const d = this.nodes.get(id); if (d) this.evaluate(d, 'parent-lost'); }
    }
  }
  refreshArea(x0, z0, x1, z1, reason = 'change') {
    const seen = new Set();
    for (let i = Math.floor(x0 / 8) - 1; i <= Math.floor(x1 / 8) + 1; i++) for (let j = Math.floor(z0 / 8) - 1; j <= Math.floor(z1 / 8) + 1; j++) {
      const g = this.grid.get(i * 8192 + j); if (!g) continue;
      for (const id of g) if (!seen.has(id)) { seen.add(id); const n = this.nodes.get(id); if (n) this.evaluate(n, reason); }
    }
  }
  refreshSupport(key, reason = 'change') {
    const ids = this.bySupport.get(key);
    if (ids && ids.size) for (const id of [...ids]) { const n = this.nodes.get(id); if (n) this.evaluate(n, reason); }
  }
  refreshIds(ids, reason = 'change') {
    if (!ids) return;
    const list = Array.isArray(ids) || ids instanceof Set ? [...ids] : [ids];
    for (const raw of list) {
      const id = typeof raw === 'object' && raw ? raw.id : raw; if (id == null) continue;
      const rec = recOf(this.ctx, id);
      const slab = !!raw?.polygon && !(raw?.a && raw?.b) || isSlabRecord(rec) || (typeof raw === 'string' && /^s:/.test(raw));
      const key = (slab ? 'slab:' : 'surface:') + id;
      this.refreshSupport(key, reason);
      if (rec) {
        const poly = slab ? (rec.polygon || rec.p) : null;
        if (slab && poly && Array.isArray(poly) && poly.length) {
          const ring = ringOf(poly); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
          for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
          if (Number.isFinite(x0)) { this.refreshArea(x0, z0, x1, z1, reason); this.indoor?.recheck?.(x0, z0, x1, z1); }
        } else if (!slab && Array.isArray(rec.a) && Array.isArray(rec.b)) {
          const x0 = Math.min(rec.a[0], rec.b[0]) - rec.thickness - 1, x1 = Math.max(rec.a[0], rec.b[0]) + rec.thickness + 1;
          const z0 = Math.min(rec.a[1], rec.b[1]) - rec.thickness - 1, z1 = Math.max(rec.a[1], rec.b[1]) + rec.thickness + 1;
          this.refreshArea(x0, z0, x1, z1, reason);
        }
      }
    }
  }
  handleChange(change) {
    if (!change) return;
    const ids = change.ids || (change.results || []).map(r => r?.id).filter(Boolean);
    this.refreshIds(ids, change.type === 'restore' ? 'restore' : 'commit');
  }
  handleSurface(surface) {
    const id = surface?.id ?? surface; if (id == null) return;
    this.syncAttachments(id);
    this.refreshSupport('surface:' + id, 'surface');
    const rec = recOf(this.ctx, id);
    if (rec && Array.isArray(rec.a) && Array.isArray(rec.b)) {
      // what hangs where the wall has just opened goes down with it (Indoor.unhang)
      const dx = rec.b[0] - rec.a[0], dz = rec.b[1] - rec.a[1], L = Math.hypot(dx, dz) || 1;
      if (this.indoor?.props.length) for (const o of openingsOfSupport(this.ctx, id, false)) {
        const ring = ringOf(o.polygon ?? o); if (ring.length < 3) continue;
        let u0 = Infinity, u1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const q of ring) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
        const u = (u0 + u1) / 2, x = rec.a[0] + dx / L * u, z = rec.a[1] + dz / L * u;
        this.indoor.unhang(x, (this.ctx.geo.height?.(x, z) ?? 0) + (y0 + y1) / 2, z, Math.max(u1 - u0, y1 - y0) / 2, id);
      }
      const x0 = Math.min(rec.a[0], rec.b[0]) - rec.thickness - 1, x1 = Math.max(rec.a[0], rec.b[0]) + rec.thickness + 1;
      const z0 = Math.min(rec.a[1], rec.b[1]) - rec.thickness - 1, z1 = Math.max(rec.a[1], rec.b[1]) + rec.thickness + 1;
      this.refreshArea(x0, z0, x1, z1, 'surface');
    }
  }
  handleSlab(ev) {
    const slab = ev?.slab || ev; const id = slab?.id; if (id == null) return;
    this.refreshSupport('slab:' + id, ev?.sync ? 'sync' : 'slab');
    const rec = recOf(this.ctx, id) || slab;
    const poly = rec?.polygon || rec?.p;
    if (poly && Array.isArray(poly) && poly.length) {
      const ring = ringOf(poly); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      if (Number.isFinite(x0)) { this.refreshArea(x0, z0, x1, z1, 'slab'); this.indoor?.recheck?.(x0, z0, x1, z1); }
    }
  }
  handleRestore(ids) {
    this.indoor?.onSupportRestore?.(ids);
    if (!ids || !ids.length) { for (const n of this.nodes.values()) this.evaluate(n, 'restore'); return; }
    this.refreshIds(ids, 'restore');
    // restore may remove slab holes: reopen floor colliders that were removed
    this.indoor?.reopenFloors?.(ids);
  }
  // is the floor at (x,z,y) over an opened slab? (used before laying an invisible floor tile)
  isFloorBlocked(x, z, y) {
    const store = supportStore(this.ctx); if (!store) return false;
    const spaces = supportSpaces(this.ctx);
    let cands = null;
    try { cands = spaces?.slabsFor ? null : ((store.peek || store.near)?.(x, z, 0) || null); } catch { cands = null; }
    if (!cands && spaces?.floor) {
      // (no slab there: open air, unless a place has declared a floor at that height)
      try { const top = spaces.floor(x, z, y + .06); if (top === 0 && y > .5 && !(this.ctx.geo?.streetFloor?.(x, z) >= y - .16)) return true; } catch {}
      return false;
    }
    if (!cands) return false;
    for (const rec of cands) {
      const slab = rec && (isSlabRecord(rec) || rec.polygon) ? (rec.id != null && store.get ? (store.get(rec.id) || rec) : rec) : null;
      if (!slab || !isSlabRecord(slab)) continue;
      const topY = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
      if (!Number.isFinite(topY) || Math.abs(topY - y) > .45) continue;
      const poly = slab.polygon || slab.p;
      if (poly && Array.isArray(poly) && poly.length) { const ring = ringOf(poly); if (ring.length >= 3 && !inRing(x, z, ring)) continue; }
      const ops = openingsOfSupport(this.ctx, slab.id, true);
      for (const o of ops) { const ring = ringOf(o.polygon ?? o); if (ring.length >= 3 && inRing(x, z, ring)) return true; }
    }
    return false;
  }
  // props ----------------------------------------------------------------------------------------------
  propSupports(p, opt = {}) {
    if (opt.support) return Array.isArray(opt.support) ? opt.support : [opt.support];
    const ctx = this.ctx, x = p.at.x, z = p.at.z, ref = Number.isFinite(p.ref) ? p.ref : 0;
    const y = p.floor - ref;                 // flat floor height in the store/spaces reference frame
    const store = supportStore(ctx);
    if (store) {
      let cands = null;
      try { cands = (store.peek || store.near)?.(x, z, .25); } catch { cands = null; }
      let best = null, bestY = -Infinity, bestD = Infinity;
      if (cands) for (const raw of cands) {
        if (!raw) continue;
        const slab = raw.id != null && store.get ? (store.get(raw.id) || raw) : raw;
        if (!isSlabRecord(slab)) continue;
        const topY = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
        if (!Number.isFinite(topY)) continue;
        const dy = Math.abs(topY - y);
        if (dy > .55) continue;
        const poly = slab.polygon || slab.p;
        if (poly && Array.isArray(poly) && poly.length) { const ring = ringOf(poly); if (ring.length >= 3 && !inRing(x, z, ring)) continue; }
        if (dy < bestD - 1e-4 || (Math.abs(dy - bestD) <= 1e-4 && topY > bestY)) { best = slab; bestD = dy; bestY = topY; }
      }
      if (best) return [{ kind: 'slab', id: best.id, x, z, y: best.y1 ?? bestY }];
    }
    const spaces = supportSpaces(ctx);
    if (spaces?.support) {
      let top = null; try { top = spaces.support(x, z, y + .06); } catch { top = null; }
      if (Number.isFinite(top)) return [{ kind: 'floor', x, z, y: top }];
    }
    return [{ kind: 'ground', x, z, y }];
  }
  registerProp(p, opt = {}) {
    this.ensureBound();
    const id = p.nodeId ||= 'prop:' + (++this._seq);
    const supports = this.propSupports(p, opt);
    const node = this.addNode(id, { kind: 'prop', x: p.at.x, y: p.at.y, z: p.at.z, r: p.r, supports, meta: p,
      onLost: (n, reason) => this.indoor?.supportLost?.(p, reason, n), onRestored: () => this.indoor?.supportBack?.(p) });
    p.supportNode = node; p.support = supports[0];
    p.homeSupports = supports;      // where it belongs: `landed` rewrites the node's, never these
    return node;
  }
  unregisterProp(p) { if (p?.nodeId) this.removeNode(p.nodeId); p.supportNode = null; }
  propMoved(p) {
    const node = p?.supportNode; if (!node || node.lost || !node.alive) return;
    const c = this.cell(node.x, node.z), nc = this.cell(p.at.x, p.at.z);
    if (c !== nc) { const g = this.grid.get(c); if (g) { g.delete(node.id); if (!g.size) this.grid.delete(c); } let ng = this.grid.get(nc); if (!ng) this.grid.set(nc, ng = new Set()); ng.add(node.id); }
    node.x = p.at.x; node.y = p.at.y; node.z = p.at.z; node._cell = nc;
  }
  // the prop landed somewhere (maybe a lower floor after a hole): update its support to where it is now
  landed(p) {
    const node = p?.supportNode; if (!node || !node.alive) return;
    const oldCell = node._cell ?? this.cell(node.x, node.z), nextCell = this.cell(p.at.x, p.at.z);
    if (oldCell !== nextCell) { const g = this.grid.get(oldCell); if (g) { g.delete(node.id); if (!g.size) this.grid.delete(oldCell); } let ng = this.grid.get(nextCell); if (!ng) this.grid.set(nextCell, ng = new Set()); ng.add(node.id); }
    node.x = p.at.x; node.y = p.at.y; node.z = p.at.z; node._cell = nextCell;
    const supports = this.propSupports(p, p.opt || {});
    for (const s of node.supports) { const k = supportKey(s), set = this.bySupport.get(k); if (set) { set.delete(node.id); if (!set.size) this.bySupport.delete(k); } }
    node.supports = supports;
    for (const s of node.supports) { const k = supportKey(s); let set = this.bySupport.get(k); if (!set) this.bySupport.set(k, set = new Set()); set.add(node.id); }
    node.lost = false; node.lastReason = null;
    p.support = supports[0];
  }
  // highest intact support top at or below y under (x,z): store slabs (openings subtracted), then street/ground
  floorBelow(x, z, y, ref = 0) {
    const ly = y - ref;
    let best = -Infinity, found = false;
    const store = supportStore(this.ctx);
    if (store) {
      let cands = null;
      try { cands = typeof store.near === 'function' ? (store.peek || store.near)(x, z, 0) : (typeof store.all === 'function' ? store.all() : null); } catch { cands = null; }
      if (cands) for (const raw of cands) {
        if (!raw) continue;
        const slab = raw.id != null && store.get ? (store.get(raw.id) || raw) : raw;
        if (!isSlabRecord(slab)) continue;
        const topY = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
        if (!Number.isFinite(topY) || topY > ly + .16 || topY < best) continue;
        const poly = slab.polygon || slab.p;
        if (poly && Array.isArray(poly) && poly.length) { const ring = ringOf(poly); if (ring.length >= 3 && !inRing(x, z, ring)) continue; }
        const ops = openingsOfSupport(this.ctx, slab.id, true);
        let cut = false; for (const o of ops) { const ring = ringOf(o.polygon ?? o); if (ring.length >= 3 && inRing(x, z, ring)) { cut = true; break; } }
        if (cut) continue;
        best = topY; found = true;
      }
    }
    if (found) return best + ref;
    const g = this.ctx.geo?.floor?.(x, z, ly);
    if (Number.isFinite(g)) return g + ref;
    const h = this.ctx.geo?.height?.(x, z); return Number.isFinite(h) ? h : ref;
  }
  // attachment delivered by B (balcony, window frame, shutter, sill): follows its support intervals on the wall
  registerAttachment(att, opts = {}) {
    if (!att) return null;
    this.ensureBound();
    const id = opts.id || ('att:' + (att.id ?? ('a' + (++this._seq))));
    const supports = [];
    const sups = att.supports || att.support || [];
    if (Array.isArray(sups) && sups.length) for (const s of sups) supports.push(this.normalizeSupport({ kind: 'surface', surfaceId: s.surfaceId || att.surfaceId, id: s.surfaceId || att.surfaceId, u0: s.u0 ?? s[0], u1: s.u1 ?? s[1], y0: s.y0 ?? s[2], y1: s.y1 ?? s[3], polygon: s.polygon, attachmentId: att.id, attachment: att }, null));
    else if (att.surfaceId) supports.push({ kind: 'surface', id: att.surfaceId, surfaceId: att.surfaceId, attachmentId: att.id, attachment: att });
    else supports.push({ kind: 'ground' });
    // approximate anchor position from the support rectangles mapped by the surface frame
    const ctx = this.ctx, rec = att.surfaceId != null ? recOf(ctx, att.surfaceId) : null;
    let x = opts.x ?? att.x, y = opts.y ?? att.y, z = opts.z ?? att.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      const s = sups[0] || {};
      const u = (s.u0 ?? s[0] ?? 0), v = (s.y0 ?? s[2] ?? 0);
      if (rec && Array.isArray(rec.a) && Array.isArray(rec.b)) {
        const dx = rec.b[0] - rec.a[0], dz = rec.b[1] - rec.a[1], L = Math.hypot(dx, dz) || 1;
        const uu = Number.isFinite(s.u0) && Number.isFinite(s.u1) ? (s.u0 + s.u1) / 2 : u;
        const vv = Number.isFinite(s.y0) && Number.isFinite(s.y1) ? (s.y0 + s.y1) / 2 : v;
        x = rec.a[0] + dx / L * uu; z = rec.a[1] + dz / L * uu; y = vv;
      } else if (rec && Number.isFinite(rec._ox) && Number.isFinite(rec._tx)) {
        const uu = Number.isFinite(s.u0) && Number.isFinite(s.u1) ? (s.u0 + s.u1) / 2 : u;
        const vv = Number.isFinite(s.y0) && Number.isFinite(s.y1) ? (s.y0 + s.y1) / 2 : v;
        x = rec._ox + rec._tx * uu; z = rec._oz + rec._tz * uu; y = vv;
      } else { x = 0; y = 0; z = 0; }
    }
    // auto-tracked geometry attachments are removed by B itself (it emits the fragment once); the graph only announces
    // the loss so F does not spawn a second copy
    const geom = this.ctx.breachGeometry || this.ctx.breach?.geometry || supportStore(this.ctx)?.geometry || null;
    const byGeometry = !opts.onLost && !opts.spawn && !!geom?.attachments?.has?.(att.id);
    const node = this.addNode(id, { kind: att.kind || 'attachment', x, y, z, r: opts.r ?? 1, meta: att, supports,
      onLost: opts.onLost || (n => byGeometry ? this.ctx.bus?.emit?.('attachmentlost', { attachment: att, supports: att.supports, fragmentExpected: true }) : this.indoor?.attachmentLost?.(att, opts)),
      onRestored: opts.onRestored });
    return node;
  }
  // generic loose object (vase on a balcony, table on a slab, custom physical body)
  addObject(id, spec) { return this.addNode(id, spec); }
}


// How low and how high a thing reaches about its centre as it lies now, into p.lo and p.hi: a chair on its back is not
// half its standing height above the floor. Worked out again only when the turn (q) has changed.
export function extent(p, q = p.q) {
  const { x, y, z, w } = q; if (x === p.ex && y === p.ey && z === p.ez && w === p.ew) return p;
  const a = 2*(x*y + w*z), b = 1 - 2*(x*x + z*z), c = 2*(y*z - w*x); let lo = Infinity, hi = -Infinity;      // (the Y row of the rotation)
  for (let i = 0; i < p.boxes.length; i++) { const B = p.boxes[i], m = a*B[0] + b*B[1] + c*B[2], e = Math.abs(a)*B[3] + Math.abs(b)*B[4] + Math.abs(c)*B[5]; if (m - e < lo) lo = m - e; if (m + e > hi) hi = m + e; }
  p.ex = x; p.ey = y; p.ez = z; p.ew = w; p.lo = lo; p.hi = hi; return p;
}

class Indoor {
  constructor(ctx) {
    this.ctx = ctx; this.props = []; this.grid = new Map(); this.live = new Set(); this.world = null; this.floors = new Set(); this.levels = []; this.zones = []; this.shells = []; this.fixed = []; this.statics = new Map(); this.acc = 0; this.tick = 0; this.slow = 0; this.px = this.py = this.pz = 0; this.fresh = true;
    this.support = new SupportGraph(ctx, this); this.floorCols = new Map(); this.openFloors = new Set();
    this.boxed = new Map(); this.around = []; this.pick = new Array(CARS).fill(null); this.pickD = new Float64Array(CARS); this.clock = 0; this.beat = 0; this.fast = 0; this.to = { x: 0, y: 0, z: 0 }; this.turn = { x: 0, y: 0, z: 0, w: 1 }; this.push = { x: 0, y: 0, z: 0 };
  }
  // parts: { kind, mesh, level, ... }; boxes: [cx, cy, cz, hx, hy, hz] in the frame (x, y, z, yaw) of the prop, absolute heights
  // ref: the mesh's vertical reference level (terrain + building level) already added to absolute x, y, z
  add(x, y, z, yaw, parts, boxes, opt, ref) {
    let rx = 0, rz = 0, lo = Infinity, hi = -Infinity;
    for (const [cx, cy, cz, hx, hy, hz] of boxes) { rx = Math.max(rx, Math.abs(cx) + hx); rz = Math.max(rz, Math.abs(cz) + hz); lo = Math.min(lo, cy - hy); hi = Math.max(hi, cy + hy); }
    const p = { x, y, z, yaw, rx, rz, r: Math.hypot(rx, rz), floor: opt.floor !== undefined ? opt.floor : y + lo, height: hi - lo, parts, boxes, mass: opt.mass ?? 8, opt, mat: materialForHint(opt), rb: null, moved: false, cleared: false, pvx: 0, pvy: 0, pvz: 0, wasCarried: false,
      at: new THREE.Vector3(x, y, z), q: new THREE.Quaternion().setFromAxisAngle(Y, yaw), ok: new THREE.Vector3(x, y, z) };
    p.floorHome = p.floor;
    p.ref = Number.isFinite(ref) ? ref : (this.ctx.geo.height?.(x, z) ?? 0);
    p.inv = new THREE.Matrix4().compose(p.at, p.q, one).invert();
    p.reset = () => this.reset(p);
    this.props.push(p); const k = this.key(x, z); let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(p);
    this.support.registerProp(p, opt);
    return p;
  }
  key(x, z) { return Math.floor(x/8)*8192 + Math.floor(z/8); }
  // the map's own posts and short walls under a prop would stay behind as invisible obstacles
  clear(p) {
    p.cleared = true; const G = this.ctx.geo, c = Math.cos(p.yaw), s = Math.sin(p.yaw), e = .12;
    const inside = (x, z) => { const dx = x - p.x, dz = z - p.z; return Math.abs(dx*c - dz*s) < p.rx + e && Math.abs(dx*s + dz*c) < p.rz + e; };
    if (p.floor > (G.height?.(p.x, p.z) ?? 0) + 2 || p.floor < (G.height?.(p.x, p.z) ?? 0) - 2) return;      // upstairs or below: nothing of the map is there
    for (let i = Math.floor((p.x - p.r - 1)/GC); i <= Math.floor((p.x + p.r + 1)/GC); i++) for (let j = Math.floor((p.z - p.r - 1)/GC); j <= Math.floor((p.z + p.r + 1)/GC); j++) {
      const P = G.posts.m.get(i*4096+j); if (P) for (const q of P) if (q.r <= Math.max(p.rx, p.rz) + .15 && inside(q.x, q.z)) q.off = true;
      const W = G.walls.m.get(i*4096+j); if (W) for (const w of W) if (!w.building && inside(w.a[0], w.a[1]) && inside(w.b[0], w.b[1])) w.off = true;
    }
  }
  start() {
    const R = engine(); if (!R) return false;
    const w = this.world = new R.World({ x: 0, y: -9.81, z: 0 }); w.timestep = STEP;
    this.R = R; this.me = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -500, 0));
    w.createCollider(R.ColliderDesc.capsule(.58, .28).setFriction(.3).setCollisionGroups((1 << 16) | 1), this.me);
    this.ctx.bus?.on('impact', e => this.impact(e));
    for (const b of this.fixed) this.fix(b);
    for (const s of this.shells) this.hull(s);
    return true;
  }
  // A place built of real floors and walls all the way up (the Asinelli tower): { has(x, z), vertices, indices } with
  // absolute heights. Inside it no invisible floor is laid under anything: what is thrown or pushed falls as far as
  // what is drawn lets it, and stays there.
  shell(s) { this.zones.push(s.has); this.shells.push(s); if (this.world) this.hull(s); }
  hull(s) { s.col = this.world.createCollider(this.R.ColliderDesc.trimesh(s.vertices, s.indices).setFriction(.7).setCollisionGroups((1 << 16) | 1)); }
  unshell(s) { this.zones = this.zones.filter(q => q !== s.has); this.shells = this.shells.filter(q => q !== s); if (s.col) this.world.removeCollider(s.col, false); }      // the place has fallen down
  free(p) { return p.free ||= this.zones.some(has => has(p.at.x, p.at.z)); }
  // the real ground under a thing that has left such a place
  ground(x, z) {
    const i = Math.floor(x/FC), j = Math.floor(z/FC), k = 'g' + i + ',' + j; if (this.floors.has(k)) return; this.floors.add(k);
    const X = (i + .5)*FC, Z = (j + .5)*FC;
    this.floorCols.set(k, this.world.createCollider(this.R.ColliderDesc.cuboid(FC/2, .5, FC/2).setTranslation(X, (this.ctx.geo.height?.(X, Z) ?? 0) - .5, Z).setFriction(.8).setCollisionGroups((1 << 16) | 1)));
  }
  under(p) {
    if (this.free(p)) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.ground(p.at.x + a*FC*.6, p.at.z + b*FC*.6);
    else for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.floor(p.at.x + a*FC*.6, p.at.z + b*FC*.6, p.lv, p.ref || 0);
  }
  // outside the walls of such a place a falling thing still meets facades and roofs
  city(p, t, rb) {
    const G = this.ctx.geo, g = G.height?.(t.x, t.z) ?? 0; if (this.zones.some(has => has(t.x, t.z))) return t;
    const v = rb.linvel(), y = t.y - g;
    if (this.ctx.physics?.crossed(p.at.x, p.at.z, t.x, t.z, y)) { const q = { x: p.at.x, y: t.y, z: p.at.z }; rb.setTranslation(q, true); rb.setLinvel({ x: -v.x*.3, y: v.y, z: -v.z*.3 }, true); return q; }
    const b = G.inBuilding?.(t.x, t.z), h = b ? b.h || 8 : 0, was = p.at.y - g;
    extent(p, rb.rotation());
    if (b && v.y < 0 && y + p.lo < h && was + p.lo >= h - .6) { const q = { x: t.x, y: g + h - p.lo, z: t.z }; rb.setTranslation(q, true); rb.setLinvel({ x: v.x*.4, y: 0, z: v.z*.4 }, true); return q; }
    return t;
  }
  // Rooms have floors at any height (steps, balconies, the stalls of a theatre): each level has its own collision group,
  // so a thing only ever rests on the floor it stands on, however close another one is.
  level(y) { let i = this.levels.findIndex(h => Math.abs(h - y) < .03); if (i < 0) i = this.levels.push(y) - 1; return i; }
  // something in a room that never moves but that loose things rest on or stop at (a stage, a counter)
  // optional support [kind, id]: when that support disappears the collider is removed (no invisible shelf)
  solid(x, y, z, hx, hy, hz, yaw, support = null) { const b = [x, y, z, hx, hy, hz, yaw, null, support]; this.fixed.push(b); if (this.world) this.fix(b); }
  fix(b) { const [x, y, z, hx, hy, hz, yaw] = b; b[7] = this.world.createCollider(this.R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(yaw/2), z: 0, w: Math.cos(yaw/2) }).setCollisionGroups((1 << 16) | 1)); }
  floor(x, z, lv, ref = 0) {
    const i = Math.floor(x/FC), j = Math.floor(z/FC), k = i + ',' + j + ',' + lv; if (this.floors.has(k)) return; this.floors.add(k);
    // above the street, a floor tile never reaches into a place that has real floors
    const X = (i + .5)*FC, Z = (j + .5)*FC; if (this.zones.length && this.levels[lv] > (this.ctx.geo.height?.(X, Z) ?? 0) + .5 && this.zones.some(has => has(X, Z, FC))) return;
    // an opened slab has no invisible tile: things fall through the real hole instead of resting mid-air
    if (this.support?.isFloorBlocked?.(X, Z, this.levels[lv] - ref)) { this.floorCols.set(k, null); this.openFloors.add(k); return; }
    this.floorCols.set(k, this.world.createCollider(this.R.ColliderDesc.cuboid(FC/2, .5, FC/2).setTranslation((i + .5)*FC, this.levels[lv] - .5, (j + .5)*FC).setFriction(.8).setCollisionGroups(((2 << (lv % 15)) << 16) | 1)));
  }
  // walls and columns of the map around a moving prop (rooms at street level are walled by ctx.geo)
  solids(p) {
    const G = this.ctx.geo, g = G.height?.(p.at.x, p.at.z) ?? 0; if (p.opt.walls === false || Math.abs(p.floor - g) > 2) return;
    const R = this.R, x = p.at.x, z = p.at.z, r = p.r + 1.5, y = Math.round(p.floor*4)/4;
    for (let i = Math.floor((x - r)/GC); i <= Math.floor((x + r)/GC); i++) for (let j = Math.floor((z - r)/GC); j <= Math.floor((z + r)/GC); j++) {
      const W = G.walls.m.get(i*4096+j); if (W) for (const q of W) {
        if (q.off || q.meshed || this.statics.has(q) || Math.min(q.a[0], q.b[0]) > x+r || Math.max(q.a[0], q.b[0]) < x-r || Math.min(q.a[1], q.b[1]) > z+r || Math.max(q.a[1], q.b[1]) < z-r) continue;
        const dx = q.b[0]-q.a[0], dz = q.b[1]-q.a[1], L = Math.hypot(dx, dz), a = Math.atan2(-dz, dx); if (L < .02) continue;
        this.statics.set(q, this.world.createCollider(R.ColliderDesc.cuboid(L/2, 1.6, .05).setTranslation((q.a[0]+q.b[0])/2, y + 1.5, (q.a[1]+q.b[1])/2).setRotation({ x: 0, y: Math.sin(a/2), z: 0, w: Math.cos(a/2) })));
      }
      const P = G.posts.m.get(i*4096+j); if (P) for (const q of P) if (!q.off && q.r > 0 && !this.statics.has(q) && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r) this.statics.set(q, this.world.createCollider(R.ColliderDesc.cylinder(1.6, q.r).setTranslation(q.x, y + 1.5, q.z)));
    }
  }
  body(p) {
    const R = this.R; if (!p.cleared && p.at.y + extent(p).lo - p.floor < .3) this.clear(p);      // what hangs overhead leaves the posts and walls under it alone
    p.lv = this.level(p.floor);
    // bodies wait as fixed ones and become loose at the first touch, so nothing settles or shuffles by itself
    this.under(p);
    const rb = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(p.at.x, p.at.y, p.at.z).setRotation(p.q).setLinearDamping(.25).setAngularDamping(.6).setCcdEnabled(true));
    // a flat board (a sign, a plane) has no volume of its own: give it the thickness its collider gets, or its mass is NaN
    // and the body never moves
    let V = 0; for (const b of p.boxes) V += Math.max(.012, b[3])*Math.max(.012, b[4])*Math.max(.012, b[5]);
    for (const [cx, cy, cz, hx, hy, hz] of p.boxes) this.world.createCollider(R.ColliderDesc.cuboid(Math.max(.012, hx - SHRINK), Math.max(.012, hy), Math.max(.012, hz - SHRINK)).setTranslation(cx, cy, cz).setMass(p.mass*Math.max(.012, hx)*Math.max(.012, hy)*Math.max(.012, hz)/V).setFriction(.65).setRestitution(.12).setCollisionGroups((1 << 16) | 1 | (2 << (p.lv % 15))), rb);
    p.rb = rb; this.live.add(p); p._needsLayout = true;
    if (p.fell) this.wake(p);
  }
  wake(p) { const rb = p.rb; if (rb.isFixed()) rb.setBodyType(this.R.RigidBodyType.Dynamic, true); else rb.wakeUp(); }
  // change the floor level of a prop's body (falling through a hole to a lower slab): its colliders must collide with
  // the tiles of the new level, not only those of the old one
  setLevel(p, floorY) {
    p.floor = floorY; p.lv = this.level(floorY); p._needsLayout = true;
    const rb = p.rb; if (!rb) return;
    const groups = (1 << 16) | 1 | (2 << (p.lv % 15));
    for (let i = 0; i < rb.numColliders(); i++) { const c = rb.collider(i); c.setCollisionGroups(groups); }
  }
  // walls and floor tiles around a moving prop only when it enters a new local cell, changes level or lost support
  layout(p, force = false) {
    const cx = Math.floor(p.at.x / 1.5), cz = Math.floor(p.at.z / 1.5);
    if (!force && !p._needsLayout && cx === p._ux && cz === p._uz && p._ulv === p.lv) return;
    this.solids(p); this.under(p); p._ux = cx; p._uz = cz; p._ulv = p.lv; p._needsLayout = false;
  }
  // what a flying thing is about to hit becomes loose too
  spread(p) {
    extent(p);
    for (const o of this.live) if (o !== p && o.rb.isFixed() && Math.abs(o.at.x - p.at.x) < p.rx + o.rx + .1 && Math.abs(o.at.z - p.at.z) < p.rz + o.rz + .1 && o.floor < p.at.y + p.hi && o.floor + o.height > p.at.y + p.lo) this.wake(o);
  }
  unbody(p) { if (p.rb) { this.world.removeRigidBody(p.rb); p.rb = null; } this.live.delete(p); }
  // anything resting on top of a removed prop wakes so it can fall to the next valid floor instead of hanging in air
  wakeAbove(p) {
    if (!this.world || !p) return;
    const top = p.moved ? p.at.y + extent(p).hi : p.floor + p.height, c = Math.cos(p.yaw), s = Math.sin(p.yaw), reach = p.r + 1.2;
    for (let i = Math.floor((p.at.x - reach)/8); i <= Math.floor((p.at.x + reach)/8); i++) for (let j = Math.floor((p.at.z - reach)/8); j <= Math.floor((p.at.z + reach)/8); j++) {
      const l = this.grid.get(i*8192+j); if (!l) continue;
      for (const q of l) { if (q === p || !q.rb || q.carried) continue;
        const dx = q.at.x - p.at.x, dz = q.at.z - p.at.z; if (Math.hypot(dx, dz) > reach + q.r) continue;
        const lx = dx * c + dz * s, lz = -dx * s + dz * c; if (Math.abs(lx) > p.rx + q.rx + .15 || Math.abs(lz) > p.rz + q.rz + .15) continue;
        const bottom = q.at.y + extent(q).lo; if (bottom < top - .35 || bottom > top + .6) continue;
        if (q.rb.isFixed()) { q.falling = true; q.fell = true; this.wake(q); q._needsLayout = true; }
        else if (q.rb.isSleeping()) { q.falling = true; q.fell = true; q.rb.wakeUp(); q._needsLayout = true; }
      }
    }
  }
  // a prop that is gone for good (the room it stood in has been walled up again)
  drop(p) { this.wakeAbove(p); this.sitDown(p); this.unbody(p); this.support.unregisterProp(p); const k = this.props.indexOf(p); if (k >= 0) this.props.splice(k, 1); const l = this.grid.get(this.key(p.x, p.z)), j = l?.indexOf(p); if (j >= 0) l.splice(j, 1); }
  // draw the prop where its body is: every part is carried by the same motion from home
  show(p) {
    m1.compose(p.at, p.q, one).multiply(p.inv);      // home -> now, in absolute space
    for (const s of p.parts) {
      // the same motion seen in the space of this mesh: (level * world)^-1 * motion * (level * world)
      m2.copy(s.mesh.matrixWorld); m2.elements[13] += s.level; m3.copy(m2).invert().multiply(m1).multiply(m2);
      if (s.kind === 'object') {
        m2.multiplyMatrices(m1, m2.copy(s.world).setPosition(v1.setFromMatrixPosition(s.world).add(pos.set(0, s.level, 0)))); m2.elements[13] -= s.level;
        const par = s.mesh.parent; s.mesh.matrixAutoUpdate = false; if (par) s.mesh.matrix.copy(m3.copy(par.matrixWorld).invert()).multiply(m2); else s.mesh.matrix.copy(m2);
        s.mesh.matrix.decompose(s.mesh.position, s.mesh.quaternion, s.mesh.scale); s.mesh.updateMatrixWorld(true);
      } else if (s.kind === 'instance') {
        m3.multiply(s.home); s.mesh.setMatrixAt(s.index, m3); s.mesh.instanceMatrix.addUpdateRange(s.index*16, 16); s.mesh.instanceMatrix.needsUpdate = true;
      } else {
        const g = s.mesh.geometry, P = g.attributes.position, N = g.attributes.normal, e = m3.elements, A = s.pos, B = s.nor; n3.setFromMatrix4(m3); const f = n3.elements;
        for (let i = 0; i < s.verts.length; i++) { const k = s.verts[i], x = A[i*3], y = A[i*3+1], z = A[i*3+2];
          P.array[k*3] = e[0]*x + e[4]*y + e[8]*z + e[12]; P.array[k*3+1] = e[1]*x + e[5]*y + e[9]*z + e[13]; P.array[k*3+2] = e[2]*x + e[6]*y + e[10]*z + e[14];
          if (B) { const a = B[i*3], b = B[i*3+1], c = B[i*3+2]; N.array[k*3] = f[0]*a + f[3]*b + f[6]*c; N.array[k*3+1] = f[1]*a + f[4]*b + f[7]*c; N.array[k*3+2] = f[2]*a + f[5]*b + f[8]*c; } }
        for (const [a, n] of s.runs) { P.addUpdateRange(a*3, n*3); if (B) N.addUpdateRange(a*3, n*3); }
        P.needsUpdate = true; if (B) N.needsUpdate = true;
      }
    }
  }
  displaced(p) { if (p.moved) return; p.moved = true; this.standUp(p); p.opt.onMove?.(p); this.ctx.bus?.emit('propmoved', p); }
  // ---- supports (lib/indoor.js SupportGraph hooks): a slab/wall/support went away under this prop
  supportLost(p, reason = 'support', node = p.supportNode) {
    const sups = node?.supports?.length ? node.supports : (p.support ? [p.support] : []);
    if (!this.world) { p.fell = true; p.falling = true; p.fallFrom = p.floor; return; }
    if (!p.rb) this.body(p);      // first: only then is its level known, and the tile under it can be taken away
    for (const sup of sups) this.removeSupportColliders(sup, p);
    if (p.rb) {
      if (p.rb.isFixed()) this.wake(p);      // fixed -> dynamic, awake
      else p.rb.wakeUp();                    // a sleeping dynamic body is woken
    }
    p.fell = true; p.falling = true; p.fallFrom = p.floor; p.landedAt = null; p._needsLayout = true;
    // loose bodies of the street world resting around the lost support wake too
    this.ctx.physics?.wakeAt?.(p.at.x, p.at.z, Math.max(1.5, p.r + 1));
    p.opt.onSupportLost?.(p, reason);
    this.ctx.bus?.emit?.('propsupport', { prop: p, lost: true, reason });
  }
  // the same support is back (restore/mend): put the prop back home with a single body, no duplicates
  supportBack(p) {
    const wasFell = p.fell;
    p.fell = false; p.falling = false; p.fallFrom = undefined;
    if (this.world) {
      if (p.moved) this.reset(p);
      else if (p.rb) { this.unbody(p); p.at.set(p.x, p.y, p.z); p.q.setFromAxisAngle(Y, p.yaw); p.ok.copy(p.at); }
      else { p.at.set(p.x, p.y, p.z); p.q.setFromAxisAngle(Y, p.yaw); p.ok.copy(p.at); }
    }
    if (wasFell) { p.floor = p.floor0 !== undefined ? p.floor0 : (p.floorHome ?? p.floor); p.lv = this.level(p.floor); p._needsLayout = true; }
    this.support.propMoved(p);
    p.opt.onSupportBack?.(p);
    if (wasFell) this.ctx.bus?.emit?.('propsupport', { prop: p, lost: false });
  }
  // colliders that only existed to hold this support: floor tiles over the opening and fixed blocks tied to it
  removeSupportColliders(sup, p = null) {
    if (!sup || !this.world) return;
    const lv = p?.lv ?? this.levels.findIndex(y => p && Math.abs(y - p.floor) <= .05);
    if (lv >= 0) {
      let removedAny = false;
      const dropCell = (i, j) => {
        const k = i + ',' + j + ',' + lv, c = this.floorCols.get(k);
        if (c) { this.world.removeCollider(c, false); this.floorCols.delete(k); this.floors.delete(k); this.openFloors.add(k); removedAny = true; }
        else if (this.floors.has(k) && this.floorCols.get(k) !== null) { this.floorCols.set(k, null); this.openFloors.add(k); removedAny = true; }
      };
      if (sup.id != null) {
        const ops = openingsOfSupport(this.ctx, sup.id, sup.kind === 'slab' || sup.kind === 'floor');
        for (const o of ops) {
          const ring = ringOf(o.polygon ?? o); if (ring.length < 3) continue;
          let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
          for (const q of ring) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
          if (!Number.isFinite(x0)) continue;
          for (let i = Math.floor(x0 / FC); i <= Math.floor(x1 / FC); i++) for (let j = Math.floor(z0 / FC); j <= Math.floor(z1 / FC); j++) {
            // remove a cell if any sample of the opening or its corners lies in it (conservative for 3 m tiles)
            const cx = i * FC + FC / 2, cz = j * FC + FC / 2;
            let touch = inRing(cx, cz, ring);
            if (!touch) for (const q of ring) if (q[0] >= i * FC && q[0] <= (i + 1) * FC && q[1] >= j * FC && q[1] <= (j + 1) * FC) { touch = true; break; }
            if (touch) dropCell(i, j);
          }
        }
      }
      // probe supports (C floor without a store slab id): drop every tile under the prop that is now over an opening
      if (!removedAny && p && (sup.kind === 'floor' || sup.kind === 'slab')) {
        const R = Math.max(0, p.rx ?? 0, p.rz ?? 0);
        for (let i = Math.floor((p.at.x - R) / FC); i <= Math.floor((p.at.x + R) / FC); i++) for (let j = Math.floor((p.at.z - R) / FC); j <= Math.floor((p.at.z + R) / FC); j++) {
          if (this.support.isFloorBlocked(i * FC + FC / 2, j * FC + FC / 2, this.levels[lv] - (p?.ref || 0))) dropCell(i, j);
        }
      }
    }
    // fixed blocks tied to a support that no longer exists
    for (let i = this.fixed.length - 1; i >= 0; i--) {
      const b = this.fixed[i], tag = b[8];
      if (!tag) continue;
      const match = typeof tag === 'string' ? tag === supportKey(sup) || (sup.id != null && (tag === 'slab:' + sup.id || tag === 'surface:' + sup.id)) : tag === sup;
      if (!match) continue;
      if (b[7]) this.world.removeCollider(b[7], false);
      this.fixed.splice(i, 1);
    }
  }
  // restore: reopen floor tiles that were removed/blocked so intact floors are solid again
  reopenFloors() {
    for (const k of [...this.openFloors]) {
      if (this.floorCols.get(k) === null) { this.floors.delete(k); this.floorCols.delete(k); }
    }
    this.openFloors.clear();
  }
  onSupportRestore(ids) { this.reopenFloors(); }
  attachmentLost(att, opts = {}) {
    const spawn = opts.spawn || this.ctx.spawnAttachmentDebris;
    if (typeof spawn === 'function') { try { spawn(att, opts); return; } catch {} }
    if (opts.fragment) { this.ctx.debris?.addFragment?.(opts.fragment, opts); return; }
    this.ctx.bus?.emit?.('attachmentlost', { attachment: att, supports: att?.supports });
  }
  // highest intact floor at or below absolute y (slab top through C/store converted back to absolute, else street/ground)
  floorBelow(x, z, y, ref = 0) {
    const f = this.floorWhole(x, z, y, ref), C = this.ctx.craters;
    return C?.list.length && Number.isFinite(f) ? f + C.dug(x, z, f - ref) : f;      // (a crater in that floor)
  }
  // Steps that loose things can lie across (a tread is narrower than a chair): solid boxes, not a flat floor chosen by the
  // middle of the thing, which changed under it and never let it rest. base: the floor they rise from, local metres (over
  // `ref`, the height of the ground there);
  // has(x, z): on them; boxes: [x, top, z, hx, hz, yaw], each a metre and a half deep.
  addStairs({ base, has, boxes, ref }) {
    (this.stairs ||= []).push({ base, has });
    for (const [x, top, z, hx, hz, yaw] of boxes) this.solid(x, (ref ?? this.ctx.geo.height?.(x, z) ?? 0) + top - .75, z, hx, .75, hz, yaw);
  }
  stairAt(x, z) { const l = this.stairs; if (l) for (let i = 0; i < l.length; i++) if (l[i].has(x, z)) return l[i]; return null; }
  floorWhole(x, z, y, ref = 0) {
    const st = this.stairAt(x, z); if (st && y - ref > st.base - .3) return st.base + ref;
    const ly = y - ref, sp = this.ctx.spaces || this.ctx.breach?.spaces;
    // (the spaces know the slabs; a floor a place declares, a church up its steps, only geo knows: the higher of the two)
    if (sp?.support) { try { const t = sp.support(x, z, ly); if (t !== null && t !== undefined && Number.isFinite(t)) { const s = this.ctx.geo.streetFloor?.(x, z); return (s <= ly + .16 && s > t ? s : t) + ref; } } catch {} }
    return this.support.floorBelow(x, z, y, ref);
  }
  // a blow of the fist or the foot on whatever loose thing was struck (lib/panes.js hands it over)
  punch(hit, power = 1) {
    if (!this.world && !this.start()) return;
    const y = hit.y + (this.ctx.geo.height?.(this.ctx.camera.position.x, this.ctx.camera.position.z) ?? 0);
    let best = null, bd = .7;
    for (const p of this.props) {
      if (p.carried || Math.abs(p.at.x - hit.x) > p.r + .6 || Math.abs(p.at.z - hit.z) > p.r + .6) continue;
      v1.set(hit.x, y, hit.z).sub(p.at).applyQuaternion(quat.copy(p.q).invert());
      for (const [cx, cy, cz, hx, hy, hz] of p.boxes) { const d = Math.hypot(Math.max(0, Math.abs(v1.x - cx) - hx), Math.max(0, Math.abs(v1.y - cy) - hy), Math.max(0, Math.abs(v1.z - cz) - hz)); if (d < bd) { bd = d; best = p; } }
    }
    if (!best) return;
    if (!best.rb) this.body(best);
    this.wake(best);
    const P = this.ctx.player, dx = hit.x - P.x, dz = hit.z - P.z, l = Math.hypot(dx, dz) || 1, k = Math.min(best.mass, 30)*3*power;
    best.rb.applyImpulse({ x: dx/l*k, y: k*.3, z: dz/l*k }, true);
  }
  // whoever sits on a piece that moves gets up where they are, instead of hanging in the air (and sits down again when it is put back)
  standUp(p) {
    const P = this.ctx.people; if (!P?.list) return; const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    for (const q of P.list) {
      const h = q.home; if (!(h ? h.lock : q.lockPose) || (!h && q.state !== 'script')) continue;
      const dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx*c - dz*s) > p.rx + .3 || Math.abs(dx*s + dz*c) > p.rz + .3) continue;
      const y = (this.ctx.geo.height?.(q.x, q.z) ?? 0) + (h ? h.y : q.y); if (y < p.floor - .7 || y > p.floor + p.height + .4) continue;
      if (h) { h.lock = false; h.gest = 0; h.base = q.idle; } else { q.lockPose = false; q.base = q.idle; }
      (p.stood ||= []).push({ q, seed: q.seed });
    }
  }
  sitDown(p) {
    for (const { q, seed } of p.stood || []) { if (!q.on || q.seed !== seed) continue; const sit = this.ctx.people.POSE.sit, h = q.home; if (h) { h.lock = true; h.base = sit; } else if (q.state === 'script') { q.lockPose = true; q.base = sit; } }
    p.stood = null;
  }
  // is there still something where the prop belongs? Never put back over a hole, or on a wall that is gone.
  homeHolds(p) {
    const by = p.unhungBy;
    if (by && (typeof by === 'object' ? this.ctx.curated?.niches.includes(by) : openingsOfSupport(this.ctx, by, false).length)) return false;
    const S = p.homeSupports; if (!S?.length || !p.supportNode) return true;
    for (const s of S) if (this.support.holdsSupport(s, p.supportNode)) return true;
    return false;
  }
  // A wall has opened around (x, y, z), real height, `r` wide; by: the niche or the surface. What hangs there, with air
  // under it (signs, clocks, lamps, mirrors), has lost what held it and falls like anything else.
  unhang(x, y, z, r, by) {
    for (let i = Math.floor((x - r - 4)/8); i <= Math.floor((x + r + 4)/8); i++) for (let j = Math.floor((z - r - 4)/8); j <= Math.floor((z + r + 4)/8); j++) {
      const l = this.grid.get(i*8192+j); if (!l) continue;
      for (const p of l) {
        if (p.moved || p.carried || p.unhungBy === by) continue;
        const low = p.at.y + extent(p).lo, reach = r*.6, dx = x - p.at.x, dz = z - p.at.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
        if (y < low - reach || y > p.at.y + p.hi + reach || Math.abs(dx*c - dz*s) > p.rx + reach || Math.abs(dx*s + dz*c) > p.rz + reach) continue;
        const below = this.floorBelow(p.at.x, p.at.z, low + .05, p.ref || 0);
        if (!Number.isFinite(below) || low - below < .3) continue;      // it stands on something
        if (!this.world && !this.start()) return;
        p.unhungBy = by; this.unbody(p); p.floor = below; this.supportLost(p, 'wall');
      }
    }
  }
  // A floor has changed in this box. What was thrown or pushed about is no longer where its support was recorded, and a
  // body asleep does not notice that what it lies on has gone: ask again where each of those is now.
  recheck(x0, z0, x1, z1) {
    if (!this.world) return;
    for (const p of this.props) {
      if (!p.moved || p.carried || p.falling || p.free || p.at.x < x0 - 1 || p.at.x > x1 + 1 || p.at.z < z0 - 1 || p.at.z > z1 + 1) continue;
      const bottom = p.at.y + extent(p).lo, nf = this.floorBelow(p.at.x, p.at.z, bottom + .08, p.ref || 0);
      if (!Number.isFinite(nf) || bottom - nf < .25) continue;
      if (!p.rb) this.body(p);
      this.wake(p); p.fell = true; p.falling = true; p.restY = undefined;
    }
  }
  // A crater has been dug in this box (lib/craters.js), in the street or indoors: what stood over it goes down with it
  cratered(box) {
    const C = this.ctx.craters; if (!C || !box || !this.props.length || !this.world && !this.start()) return;
    for (const p of this.props) {
      if (p.carried || p.opt.fixed || p.at.x < box.x0 || p.at.x > box.x1 || p.at.z < box.z0 || p.at.z > box.z1) continue;
      this.sink(p);
    }
  }
  sink(p) {
    const ref = p.ref || 0, bottom = p.moved ? p.at.y + extent(p).lo : p.floor, d = this.ctx.craters.dug(p.at.x, p.at.z, bottom - ref);
    if (!(d < -.12)) return;
    if (!p.rb) this.body(p);
    this.setLevel(p, bottom + d); this.wake(p); p.fell = true; p.falling = true; p.restY = undefined;
  }
  // a falling thing has gone to sleep: landed, or caught by a floor tile that is no longer a floor
  settle(p) {
    const rb = p.rb, t = rb.translation(), bottom = t.y + extent(p, rb.rotation()).lo, nf = this.floorBelow(t.x, t.z, bottom + .08, p.ref || 0);
    // Tiles share 15 collision bits, so one of a level that is not this one's can hold it too. Try again without the tiles
    // it sits on; if it still stays where it is, something real is under it.
    if (!p.free && !this.stairAt(t.x, t.z) && Number.isFinite(nf) && bottom - nf > .25 && (!(Math.abs(bottom - p.restY) < .05) ? (p.tries = 0, true) : ++p.tries < 3)) {
      p.restY = bottom;
      const R = Math.max(p.rx, p.rz);
      for (let lv = 0; lv < this.levels.length; lv++) { const top = this.levels[lv]; if (top < nf + .25 || top < bottom - .1 || top > t.y + p.hi + 1) continue;
        for (let i = Math.floor((t.x - R)/FC); i <= Math.floor((t.x + R)/FC); i++) for (let j = Math.floor((t.z - R)/FC); j <= Math.floor((t.z + R)/FC); j++) {
          const k = i + ',' + j + ',' + lv, c = this.floorCols.get(k); if (c) { this.world.removeCollider(c, false); this.floorCols.delete(k); this.floors.delete(k); } } }
      for (const o of this.live) o._needsLayout = true;      // whoever does stand on one of those lays it again
      this.setLevel(p, nf); p.fell = true; rb.wakeUp(); return;
    }
    if (Number.isFinite(nf)) this.setLevel(p, nf);
    p.at.set(t.x, t.y, t.z); this.support.landed(p); p.falling = false; p.fell = false; p.restY = undefined; this.show(p);
  }
  reset(p) {
    this.unbody(p); if (!p.moved || !this.homeHolds(p)) return; this.sitDown(p); p.unhungBy = null; p.floor = p.floor0 !== undefined ? p.floor0 : (p.floorHome ?? p.floor); p.away = p.carried = p.free = false;
    p.at.set(p.x, p.y, p.z); p.q.setFromAxisAngle(Y, p.yaw); p.ok.copy(p.at); p.moved = false; p.fell = false; p.falling = false; this.show(p);
    if (p.homeSupports && p.supportNode) { p.supportNode.lost = false; this.support.setSupports(p.nodeId, p.homeSupports, { noEval: true }); p.support = p.homeSupports[0]; }
    this.support.propMoved(p); p.opt.onReset?.(p); this.ctx.bus?.emit('propback', p);
  }
  // blasts and crashes reach into the rooms too
  // the piece of furniture that fills (x, y, z), real height: what flies (rockets) stops against it
  hitAt(x, y, z) {
    const i0 = Math.floor(x/8), j0 = Math.floor(z/8);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = this.grid.get(i*8192+j); if (!l) continue;
      for (let k = 0; k < l.length; k++) { const p = l[k]; if (p.carried) continue; const low = p.moved ? p.at.y + extent(p).lo : p.floor; if (y < low || y > (p.moved ? p.at.y + p.hi : p.floor + p.height)) continue;
        const dx = x - p.at.x, dz = z - p.at.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw); if (Math.abs(dx*c - dz*s) < p.rx && Math.abs(dx*s + dz*c) < p.rz) return p; } }
    return null;
  }
  impact(e) {
    // a rocket from far off reaches things that have no body yet
    const n = (e.r || 1) + 2;
    for (let i = Math.floor((e.x - n)/8); i <= Math.floor((e.x + n)/8); i++) for (let j = Math.floor((e.z - n)/8); j <= Math.floor((e.z + n)/8); j++) {
      const l = this.grid.get(i*8192+j); if (l) for (const p of l) if (!p.rb && Math.hypot(p.at.x - e.x, p.at.z - e.z) <= (e.r || 1) + p.r && Math.abs(p.floor - (this.py || 0)) <= 3) this.body(p);
    }
    for (const p of this.live) { const dx = p.at.x - e.x, dz = p.at.z - e.z, d = Math.hypot(dx, dz), r = (e.r || 1) + p.r; if (d > r || Math.abs(p.floor - (this.py || 0)) > 3 || !p.rb) continue;
      this.wake(p);
      const s = Math.hypot(e.vx || 0, e.vz || 0), v = Math.min(8, s || 3), k = p.mass*v*Math.min(1, (e.mass || 80)/(p.mass*4));
      // a vehicle ploughing through the furniture tells it so every half metre: each piece is brought to a speed once, not kicked again and again into the air
      if (e.veh && this.boxed.size) continue;      // its box does the pushing (solidCars): here it is only woken
      if (e.veh) { const c = p.rb.linvel(), q = Math.min(p.opt.vmax ?? VMAX, s*.75) * Math.min(1, (e.mass || 900)/(p.mass*4)), fx = s ? e.vx/s : 0, fz = s ? e.vz/s : 0, sx = d > .05 ? dx/d : 0, sz = d > .05 ? dz/d : 0, side = -fz*sx + fx*sz > 0 ? 1 : -1;
        const X = (fx - fz*side*.45)*q, Z = (fz + fx*side*.45)*q, up = Math.min(1.1, q*.18), h = Math.max(0, X*(X - c.x) + Z*(Z - c.z) > 0 ? 1 : 0);
        if (h) p.rb.applyImpulse({ x: (X - c.x)*p.mass, y: Math.max(0, p.at.y + extent(p).lo < p.floor + .15 ? up - c.y : 0)*p.mass, z: (Z - c.z)*p.mass }, true); continue; }
      const [ux, uz] = d > .4 ? [dx/d, dz/d] : s ? [e.vx/s, e.vz/s] : [1, 0];      // what is right under the blow is thrown on the way it was going
      p.rb.applyImpulse({ x: ux*k, y: k*.25, z: uz*k }, true); }
  }
  // The vehicles about are solid to the loose things: up to CARS boxes that follow the nearest ones, push and are never
  // pushed. There are none unless a vehicle is on the move near a thing that has a body, or one is near a thing still moving.
  solidCars(x, z) {
    const ctx = this.ctx, list = ctx.movers?.near(x, z, NEAR + 8, this.around); let n = 0; this.beat++; this.fast = 0;
    if (list) for (let i = 0; i < list.length; i++) {
      const m = list[i]; if (!m.hl || m.kind === 'ped' || m.hidden || m.fade === 0) continue;
      const moving = Math.hypot(m.vx || 0, m.vz || 0) > .5; let near = false;
      for (const p of this.live) if (Math.abs(p.at.x - m.x) < 6 && Math.abs(p.at.z - m.z) < 6 && (moving || !p.rb.isFixed() && !p.rb.isSleeping())) { near = true; break; }
      if (!near) continue;
      const d = Math.hypot(m.x - x, m.z - z); let k = n;
      while (k > 0 && this.pickD[k - 1] > d) { if (k < CARS) { this.pick[k] = this.pick[k - 1]; this.pickD[k] = this.pickD[k - 1]; } k--; }
      if (k < CARS) { this.pick[k] = m; this.pickD[k] = d; if (n < CARS) n++; }
    }
    for (let i = 0; i < n; i++) this.carBox(this.pick[i]);
    for (const [m, e] of this.boxed) if (e.seen !== this.beat) { this.world.removeRigidBody(e.rb); this.boxed.delete(m); }
  }
  carBox(m) {
    const ctx = this.ctx, v = m.ref === 'player' ? ctx.traffic?.driving?.v : m.veh || m.ref; if (v?.deep) return;
    const h = m.kind === 'bus' || m.kind === 'tram' ? 3 : v?.t?.h || (m.kind === 'car' ? 1.45 : 1.1);
    const base = (ctx.geo.height?.(m.x, m.z) ?? 0) + (v?.t ? (ctx.geo.vfloor?.(v, m.x, m.z) || 0) + groundOf(ctx.geo, v) : ctx.geo.roadFloor?.(m.x, m.z) || 0);
    const yaw = m.yaw || 0, y = base + h/2; this.turn.y = Math.sin(yaw/2); this.turn.w = Math.cos(yaw/2);
    let e = this.boxed.get(m);
    if (!e) {
      const R = this.R, rb = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(m.x, y, m.z).setRotation(this.turn));
      // rounded, so that what it meets goes off to the side and is not only shoved ahead
      const r = .12, c = this.world.createCollider(R.ColliderDesc.roundCuboid(Math.max(.05, m.hw - r), Math.max(.05, h/2 - .12 - r), Math.max(.05, m.hl - r), r).setTranslation(0, .06, 0).setFriction(.3).setCollisionGroups((1 << 16) | 1), rb);
      c.setSolverGroups(CAR_SOLVE); this.boxed.set(m, e = { rb, x: m.x, y, z: m.z });
    }
    if (Math.abs(m.x - e.x) + Math.abs(m.z - e.z) > 3) { this.to.x = e.x = m.x; this.to.y = e.y = y; this.to.z = e.z = m.z; e.rb.setTranslation(this.to, false); }
    e.rb.setNextKinematicRotation(this.turn); e.seen = this.beat; e.tx = m.x; e.ty = y; e.tz = m.z;
    const s = Math.hypot(m.vx || 0, m.vz || 0); if (s > this.fast) this.fast = s;
    this.meet(m, base, h, s, yaw);
  }
  // what a vehicle is about to run into goes off ahead and to the side it is on, toppling, never much upwards
  meet(m, base, h, s, yaw) {
    const sn = Math.sin(yaw), cs = Math.cos(yaw), way = (m.vx || 0)*-sn + (m.vz || 0)*-cs >= 0 ? 1 : -1;
    for (const p of this.live) {
      if (p.carried || p.opt.fixed) continue;
      const dx = p.at.x - m.x, dz = p.at.z - m.z; if (Math.abs(dx) > m.hl + 2 || Math.abs(dz) > m.hl + 2) continue;
      extent(p); if (p.at.y + p.hi < base + .12 || p.at.y + p.lo > base + h) continue;
      const f = dx*-sn + dz*-cs, r = dx*cs - dz*sn, wide = (p.rx + p.rz)/2, ahead = f*way;
      // wedged: well inside it and hardly moving for three frames (something holds it): left alone for half a second
      const depth = Math.min(m.hw - Math.abs(r), m.hl - Math.abs(f));
      if (depth > .15 && s > .5 && !p.rb.isFixed()) { const q = p.rb.linvel(); if (Math.hypot(q.x, q.z) < 1) { if ((p.jam = (p.jam || 0) + 1) >= 3 && !(p.jamEnd > this.clock)) { p.jamEnd = this.clock + .5; for (let i = 0; i < p.rb.numColliders(); i++) p.rb.collider(i).setSolverGroups(NO_CARS); } } else p.jam = 0; }
      // (how far it goes before the next look: a slow frame is a long stride)
      const lead = s*Math.max(3*STEP, 2*this.frameTime) + .12;
      if (s >= .5 && Math.abs(r) < m.hw + wide + .8 && ahead > -(m.hl + wide) && ahead < m.hl + wide + lead + 1) this.wake(p);      // and what is around it gives way too: nothing fixed to be squeezed against
      // already inside it (hemmed in by others): out by the nearer flank
      if (depth > .08 - wide && !p.rb.isFixed() && !(p.jamEnd > this.clock)) { const q = p.rb.linvel(), side = r >= 0 ? 1 : -1, out = Math.max((q.x*cs - q.z*sn)*side, 1 + s*.35)*side, along = q.x*-sn + q.z*-cs, on = way*Math.max(along*way, Math.min(s, 12));
        this.push.x = -sn*on + cs*out; this.push.y = Math.min(q.y, 1.2); this.push.z = -cs*on - sn*out; p.rb.setLinvel(this.push, true); p.carEnd = this.clock + .5; p.carTop = Math.min(1.1*s + 2, 12); }
      if (s < .5 || Math.abs(r) > m.hw + wide || ahead < -(m.hl + wide) || ahead > m.hl + wide + lead) continue;
      const fresh = !(p.carEnd > this.clock); p.carEnd = this.clock + .5; p.carTop = Math.min(1.1*s, 12);
      if (!fresh) continue;
      const side = r >= 0 ? 1 : -1, F = Math.min(s*.7, 10)*way, S = Math.min(s*.4 + .5, 7)*side, X = -sn*F + cs*S, Z = -cs*F - sn*S, q = p.rb.linvel(), l = Math.hypot(X, Z) || 1;
      if ((q.x*X + q.z*Z)/l < l) { this.push.x = X; this.push.y = Math.min(Math.max(q.y, .4), 1.2); this.push.z = Z; p.rb.setLinvel(this.push, true);
        const k = Math.min(6, 1.5 + s*.4); this.push.x = Z/l*k; this.push.y = side*way*2; this.push.z = -X/l*k; p.rb.setAngvel(this.push, true); }      // its top goes the way it is pushed
    }
  }
  noCars() { if (!this.boxed.size) return; for (const e of this.boxed.values()) this.world.removeRigidBody(e.rb); this.boxed.clear(); this.fast = 0; }
  update(dt) {
    const ctx = this.ctx, cam = ctx.camera.position; this.clock += dt || 0; this.frameTime = Math.min(dt || 0, .07);
    if (!this.props.length || ctx.mode !== 'walk') { this.fresh = true; return; }
    if (!this.world && !this.start()) return;
    const driven = !!ctx.driver && ctx.driver.kind !== 'walk';
    const P = ctx.player, x = P.x, z = P.z, feet = cam.y + (ctx.geo.height?.(x, z) ?? 0) - EYE, step = Math.hypot(x - this.px, z - this.pz), jump = this.fresh || driven !== this.driven || step > 1.5 || Math.abs(feet - this.py) > 1.5;      // sitting down or getting up is no shove
    this.driven = driven;
    // holes cut in what hand-made places draw (lib/breach-curated.js): the newest ones not yet looked at
    const N = ctx.curated?.niches; if (N) for (let i = N.length - 1; i >= 0 && !N[i].seen; i--) { const n = N[i]; n.seen = true; this.unhang(n.x, n.y, n.z, 1.5, n); }
    const vx = jump || !dt ? 0 : (x - this.px)/dt, vz = jump || !dt ? 0 : (z - this.pz)/dt;
    // which props are worth a body: looked at a few times a second
    if (jump || (this.tick += dt) > .25) {
      this.tick = 0; this.support.rebind();
      for (let i = Math.floor((x - NEAR)/8); i <= Math.floor((x + NEAR)/8); i++) for (let j = Math.floor((z - NEAR)/8); j <= Math.floor((z + NEAR)/8); j++) {
        const l = this.grid.get(i*8192+j); if (l) for (const p of l) if (!p.rb && Math.hypot(p.at.x - x, p.at.z - z) < NEAR && Math.abs(p.floor - feet) < 5) this.body(p);
      }
      for (const p of this.live) if (!p.carried && (Math.hypot(p.at.x - x, p.at.z - z) > DROP || Math.abs(p.floor - feet) > 8) && (p.rb.isFixed() || p.rb.isSleeping())) this.unbody(p);      // nothing stops in mid-air
    }
    if ((this.slow += dt) > 1) { this.slow = 0; for (const p of this.props) if (p.moved && !p.rb && Math.hypot(p.x - x, p.z - z) > HOME && (this.ctx.outOfSight?.(p.x, p.z) ?? true) && (this.ctx.outOfSight?.(p.at.x, p.at.z) ?? true)) this.reset(p);
      for (const [q, c] of this.statics) if (q.off) { this.world.removeCollider(c, false); this.statics.delete(q); } }
    this.px = x; this.py = feet; this.pz = z; this.fresh = false;
    if (!this.live.size) { this.noCars(); return; }
    const at = driven ? { x: 0, y: -500, z: 0 } : { x, y: feet + .92, z };
    if (jump) this.me.setTranslation(at, false); else this.me.setNextKinematicTranslation(at);
    const sp = Math.hypot(vx, vz); let back = false;
    let awake = 0;
    this.solidCars(x, z);
    for (const p of this.live) {
      if (p.jamEnd && p.jamEnd <= this.clock) { p.jamEnd = p.jam = 0; for (let i = 0; i < p.rb.numColliders(); i++) p.rb.collider(i).setSolverGroups(ALL_SOLVE); }
      if (p.carried) continue;      // in the walker's hands (layers/carry.js)
      if (p.falling && p.rb.isSleeping()) this.settle(p);
      const dx = p.at.x - x, dz = p.at.z - z;
      const low = Math.max(p.floor, p.at.y + extent(p).lo);      // a sign that hangs is walked under, not into
      if (!driven && sp > .2 && Math.hypot(dx, dz) < p.r + .5 && feet < low + p.hi - p.lo - .05 && feet + 1.8 > low) {
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw), lx = -dx*c + dz*s, lz = -dx*s - dz*c;
        const m = .32 + Math.min(.3, sp*.04), through = p.opt.arch && Math.abs(p.rx > p.rz ? lx : lz) < Math.max(p.rx, p.rz) - .4;      // between the two posts of an arch one walks
        if (!through && Math.abs(lx) < p.rx + m && Math.abs(lz) < p.rz + m) {
          // what is heavy stops a walker, and gives way only to somebody running
          if (p.mass >= HEAVY && sp < 7 && !ctx.driver) back ||= vx*dx + vz*dz > 0;
          else this.wake(p);
        }
      }
      if (!p.rb.isFixed() && !p.rb.isSleeping()) {
        awake++;
        // falling through an opened slab or pushed off an edge: as soon as it is below its old floor, aim it at the next intact one
        if (p.falling || p.at.y + p.lo < p.floor - .12) {
          const tr = p.rb.translation(), bottom = tr.y + p.lo;
          if (bottom < p.floor - .12) {
            const nf = this.floorBelow(tr.x, tr.z, bottom + .08, p.ref || 0);
            if (Number.isFinite(nf) && nf < p.floor - .04) { this.setLevel(p, nf); p.falling = true; p.fell = true; }
          }
        }
        if (ctx.craters?.list.length && !p.falling) this.sink(p);      // pushed out over a crater
        this.layout(p);
      }
    }
    if (back && ctx.walker) { const w = ctx.walker.get(), bx = x - vx*dt, bz = z - vz*dt; ctx.walker.set(bx, bz, w.yaw, w.pitch); P.x = this.px = bx; P.z = this.pz = bz; this.me.setNextKinematicTranslation({ x: bx, y: feet + .92, z: bz }); }
    this.acc = Math.min(this.acc + dt, STEP*4); if (!awake) { this.acc = 0; return; } if (this.acc < STEP) return;
    // with a fast vehicle about, smaller steps: a box that goes 30 cm at a time would be inside a chair before touching it
    const fine = this.boxed.size ? Math.max(1, Math.min(2, Math.ceil(this.fast*STEP/.06))) : 1, steps = Math.floor(this.acc/STEP)*fine; this.world.timestep = STEP/fine;
    for (let k = 1; k <= steps; k++) {
      for (const e of this.boxed.values()) { const u = k/steps; this.to.x = e.x + (e.tx - e.x)*u; this.to.y = e.y + (e.ty - e.y)*u; this.to.z = e.z + (e.tz - e.z)*u; e.rb.setNextKinematicTranslation(this.to); }
      this.world.step();
    }
    this.acc -= steps/fine*STEP; this.world.timestep = STEP; for (const e of this.boxed.values()) { e.x = e.tx; e.y = e.ty; e.z = e.tz; }
    for (const p of this.live) {
      const rb = p.rb;
      if (p.carried || rb.isFixed()) { p.pvx = p.pvy = p.pvz = 0; p.wasCarried = p.carried; p._paRoll = 0; continue; }
      if (rb.isSleeping()) {
        // landed (possibly on a lower floor after a hole): record the new support and wake the graph link
        if (p.falling) this.settle(p);
        p.pvx = p.pvy = p.pvz = 0; p.wasCarried = false; p._paRoll = 0; continue;
      }
      let t = rb.translation(), v = rb.linvel(); const q = rb.rotation(), a = rb.angvel(), s = Math.hypot(v.x, v.y, v.z); extent(p, q);
      const dvx = v.x - (p.pvx || 0), dvy = v.y - (p.pvy || 0), dvz = v.z - (p.pvz || 0), dv = p.wasCarried ? 0 : Math.hypot(dvx, dvy, dvz);
      p.pvx = v.x; p.pvy = v.y; p.pvz = v.z; p.wasCarried = false;
      if (s > .5) this.spread(p);
      let top = p.opt.vmax ?? VMAX; const hit = p.carEnd > this.clock; if (hit && p.carTop > top) top = p.carTop;      // just run into: it may go faster than on its own
      if (s > top) rb.setLinvel({ x: v.x*top/s, y: v.y*top/s, z: v.z*top/s }, true);
      if (hit && v.y > 1.2) { v = rb.linvel(); rb.setLinvel({ x: v.x, y: 1.2, z: v.z }, true); }
      // a room may say where its things can be (balconies, stair wells); nothing ever leaves the floor it stands on for good
      if (this.free(p)) { t = this.city(p, t, rb); p.floor = t.y + p.lo; if (t.y < (ctx.geo.height?.(t.x, t.z) ?? 0) - 4) { rb.setTranslation(p.ok, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); t = p.ok; } else p.ok.set(t.x, t.y, t.z); }
      else {
        const bottom = t.y + p.lo;
        // first valid floor below (through spaces/store, converted back to absolute): never fall through an intact one
        if (p.falling || bottom < p.floor - .12) {
          const nf = this.floorBelow(t.x, t.z, bottom + .08, p.ref || 0);
          if (Number.isFinite(nf) && Math.abs(nf - p.floor) > .04) { this.setLevel(p, nf); p.falling = true; p.fell = true; p.ok.set(t.x, nf - p.lo, t.z); }
        }
        // a raised floor declared to geo, with its steps (an altar): a thing pushed onto a higher one stands on it, off it goes down
        if (!p.falling && !this.stairAt(t.x, t.z)) {
          const ref = p.ref || 0, up = (ctx.geo.floor?.(t.x, t.z, p.floor - ref) ?? 0) + ref;
          if (up > ref + .3 && p.floor > ref + .3 && Math.abs(up - p.floor) > .04 && Math.abs(up - p.floor) <= .75) {
            if (up > p.floor && bottom < up) { t = { x: t.x, y: up - p.lo + .01, z: t.z }; rb.setTranslation(t, true); }
            this.setLevel(p, up);
          }
        }
        // last safety: nothing sinks under the local ground of the city
        const ground = (p.ref || 0) + (ctx.geo.floor?.(t.x, t.z, 0) ?? 0);
        if (bottom < ground - 1) { const y = ground - p.lo + .02; rb.setTranslation({ x: t.x, y, z: t.z }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); t = { x: t.x, y, z: t.z }; this.setLevel(p, ground); this.support.landed(p); p.falling = false; p.fell = false; }
        else if (t.y < p.floor - 12 || !p.away && (Math.hypot(t.x - p.x, t.z - p.z) > 25 || p.opt.room && !p.opt.room(t.x, t.z, p.floor) && p.opt.room(p.ok.x, p.ok.z, p.floor))) { rb.setTranslation(p.ok, true); rb.setLinvel({ x: -v.x*.3, y: 0, z: -v.z*.3 }, true); t = p.ok; }
        else p.ok.set(t.x, t.y, t.z);
      }
      if (Math.abs(t.x - p.at.x) + Math.abs(t.y - p.at.y) + Math.abs(t.z - p.at.z) < .0008 && Math.abs(q.x*p.q.x + q.y*p.q.y + q.z*p.q.z + q.w*p.q.w) > .99999) continue;
      p.at.set(t.x, t.y, t.z); p.q.set(q.x, q.y, q.z, q.w); this.show(p);
      if (!p.moved && (Math.hypot(t.x - p.x, t.z - p.z) > .08 || Math.abs(t.y - p.y) > .08)) this.displaced(p);
      // settled on whatever is below it now: update supports after landing
      if (p.falling && s < .22 && t.y + p.lo <= p.floor + .4) { const nf = this.floorBelow(t.x, t.z, t.y + p.lo + .08, p.ref || 0); this.setLevel(p, nf); this.support.landed(p); p.falling = false; p.fell = false; }
      if (this.ctx.propAudio) {
        const nearGround = (t.y - p.floor) < Math.max(.45, Math.min(p.rx, p.rz, p.height / 2) + .3);
        this.ctx.propAudio.indoor(p, t.x, t.y, t.z, v.x, v.y, v.z, a.x, a.y, a.z, dv, dvy, nearGround);
      }
    }
  }
}
export const indoorProps = ctx => ctx.indoorProps ||= new Indoor(ctx);
export const supportGraph = ctx => (ctx.indoorProps || indoorProps(ctx)).support;

// the turn about y (within a quarter turn) whose box around the vertices is smallest
function tightYaw(o) {
  const pts = []; o.traverse(m => { const P = m.isMesh && m.geometry.attributes.position; if (P) for (let i = 0, k = Math.max(1, P.count >> 9); i < P.count; i += k) { v1.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pts.push(v1.x, v1.z); } });
  let best = 0, area = Infinity;
  for (let d = 0; d < 90; d += 2) { const a = d*Math.PI/180, c = Math.cos(a), s = Math.sin(a); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < pts.length; i += 2) { const x = pts[i]*c - pts[i+1]*s, z = pts[i]*s + pts[i+1]*c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const A = (x1 - x0)*(z1 - z0); if (A < area - 1e-4) { area = A; best = a; } }
  return best;
}
// ---- a whole Object3D as one prop (it must not be merged into the room afterwards: it is marked so lib/openings.js leaves it).
// opt: { mass, onMove(p), onReset(p), walls: false (not at street level), room(x, z, floorY) -> may it be there }
export function registerProp(ctx, object3d, opt = {}) {
  object3d.userData.own = true; object3d.updateWorldMatrix(true, true);
  let yaw = new THREE.Euler().setFromQuaternion(object3d.getWorldQuaternion(quat), 'YXZ').y; const at = object3d.getWorldPosition(new THREE.Vector3());
  if (Math.abs(yaw) < 1e-3) yaw = opt.yaw ?? tightYaw(object3d);      // geometry already turned (a plan at an angle): find its own axes
  const frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(at).invert(), total = new THREE.Box3(), boxes = [], box = new THREE.Box3();
  let level = null;
  object3d.traverse(m => { if (!m.isMesh) return; m.userData.live = true; level ??= levelOf(ctx, m, at.x, at.z);
    m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox).applyMatrix4(m1.multiplyMatrices(frame, m.matrixWorld)); boxes.push(box.clone()); total.union(box); });
  if (!boxes.length) return null;
  const c = total.getCenter(new THREE.Vector3()), s = Math.sin(yaw), k = Math.cos(yaw), x = at.x + c.x*k + c.z*s, z = at.z - c.x*s + c.z*k, y = at.y + c.y + level;
  const local = boxes.map(b => { const o = b.getCenter(new THREE.Vector3()).sub(c), h = b.getSize(new THREE.Vector3()).multiplyScalar(.5); return [o.x, o.y, o.z, h.x, h.y, h.z]; });
  return indoorProps(ctx).add(x, y, z, yaw, [{ kind: 'object', mesh: object3d, level, world: object3d.matrixWorld.clone() }], local, opt, level);
}

// ---- pieces of what is already built. root: the group the meshes are in; each spec, in the coordinates of root:
// { at: [x, z], y: [y0, y1], half: [hx, hz], yaw (default 0) } takes the triangles wholly inside that box, and/or
// { instances: [[instancedMesh, index], ...] } takes those instances; plus any option of registerProp, core: [half width,
// height] (collide as a plain block) and floor (height in root coordinates it rests on, when not its own underside).
// { at, y, half, solid: true } is not a prop but a fixed block the props rest on.
export function carveProps(ctx, root, specs) {
  root.updateWorldMatrix(true, true);
  const C = 2, grid = new Map(), found = specs.map(() => []), rootInv = root.matrixWorld.clone().invert();
  specs.forEach((s, i) => { if (!s.at) return; if (s.solid) return; const r = Math.hypot(...s.half) + .05; s.c = Math.cos(s.yaw || 0); s.s = Math.sin(s.yaw || 0);
    for (let a = Math.floor((s.at[0] - r)/C); a <= Math.floor((s.at[0] + r)/C); a++) for (let b = Math.floor((s.at[1] - r)/C); b <= Math.floor((s.at[1] + r)/C); b++) { const k = a*8192+b; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); } });
  const meshes = []; root.traverse(m => { if (m.isMesh && !m.isInstancedMesh) meshes.push(m); });
  for (const mesh of meshes) {
    const g = mesh.geometry, P = g.attributes.position; if (!P) continue;
    const M = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld), V = new Float32Array(P.count*3), taken = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) { v1.fromBufferAttribute(P, i).applyMatrix4(M); V[i*3] = v1.x; V[i*3+1] = v1.y; V[i*3+2] = v1.z; }
    const I = g.index?.array, n = I ? I.length : P.count, mine = new Map();
    const fits = (s, k) => { const x = V[k*3] - s.at[0], y = V[k*3+1], z = V[k*3+2] - s.at[1]; return y >= s.y[0] - .004 && y <= s.y[1] + .004 && Math.abs(x*s.c - z*s.s) <= s.half[0] + .004 && Math.abs(x*s.s + z*s.c) <= s.half[1] + .004; };
    for (let t = 0; t < n; t += 3) {
      const a = I ? I[t] : t, b = I ? I[t+1] : t+1, c = I ? I[t+2] : t+2, l = grid.get(Math.floor((V[a*3] + V[b*3] + V[c*3])/3/C)*8192 + Math.floor((V[a*3+2] + V[b*3+2] + V[c*3+2])/3/C)); if (!l) continue;
      for (const i of l) { const s = specs[i]; if (!fits(s, a) || !fits(s, b) || !fits(s, c)) continue;
        for (const k of [a, b, c]) if (!taken[k]) { taken[k] = i + 1; let q = mine.get(i); if (!q) mine.set(i, q = []); q.push(k); }
        break; }
    }
    if (!mine.size) continue;
    g.computeBoundingSphere(); g.boundingSphere.radius += 6;
    for (const [i, verts] of mine) {
      verts.sort((a, b) => a - b);
      const nor = g.attributes.normal, runs = []; for (const k of verts) { const r = runs[runs.length-1]; if (r && k <= r[0] + r[1] + 8) r[1] = k - r[0] + 1; else runs.push([k, 1]); }
      const part = { kind: 'verts', mesh, verts: Uint32Array.from(verts), runs, pos: new Float32Array(verts.length*3), nor: nor ? new Float32Array(verts.length*3) : null };
      verts.forEach((k, j) => { for (let d = 0; d < 3; d++) { part.pos[j*3+d] = P.array[k*3+d]; if (nor) part.nor[j*3+d] = nor.array[k*3+d]; } });
      found[i].push(part);
    }
  }
  // each prop: one collision box per part, in its own frame
  const rootYaw = new THREE.Euler().setFromQuaternion(root.getWorldQuaternion(quat), 'YXZ').y, box = new THREE.Box3(), props = [];
  specs.forEach((s, i) => {
    if (s.solid) { const c = v1.set(s.at[0], (s.y[0] + s.y[1])/2, s.at[1]).applyMatrix4(root.matrixWorld), level = s.level ?? (meshes[0] ? levelOf(ctx, meshes[0], c.x, c.z) : ctx.geo.height?.(c.x, c.z) ?? 0); indoorProps(ctx).solid(c.x, c.y + level, c.z, s.half[0], (s.y[1] - s.y[0])/2, s.half[1], rootYaw + (s.yaw || 0)); return; }
    const parts = found[i], boxes = [], total = new THREE.Box3(), inst = s.instances || [];
    if (!parts.length && !inst.length) return;
    let o; if (s.at) o = v1.set(s.at[0], 0, s.at[1]); else { inst[0][0].getMatrixAt(inst[0][1], m1); o = v1.setFromMatrixPosition(m1.premultiply(inst[0][0].matrixWorld).premultiply(rootInv)); o.y = 0; }
    o.applyMatrix4(root.matrixWorld); const ox = o.x, oy = o.y, oz = o.z, yaw = rootYaw + (s.yaw || 0), frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(ox, oy, oz).invert();
    for (const part of parts) {
      part.level = levelOf(ctx, part.mesh, ox, oz); const F = m2.multiplyMatrices(frame, part.mesh.matrixWorld); box.makeEmpty();
      for (let j = 0; j < part.verts.length; j++) box.expandByPoint(pos.fromArray(part.pos, j*3).applyMatrix4(F));
      boxes.push(box.clone()); total.union(box);
    }
    for (const [mesh, index] of inst) {
      const home = new THREE.Matrix4(); mesh.getMatrixAt(index, home); const level = levelOf(ctx, mesh, ox, oz);
      mesh.geometry.computeBoundingBox(); box.copy(mesh.geometry.boundingBox).applyMatrix4(m2.multiplyMatrices(frame, mesh.matrixWorld).multiply(home));
      if (mesh.boundingSphere && !mesh.userData.roomy) { mesh.boundingSphere.radius += 6; mesh.userData.roomy = true; }
      parts.push({ kind: 'instance', mesh, index, home, level }); boxes.push(box.clone()); total.union(box);
    }
    const level = parts[0].level, c = total.getCenter(new THREE.Vector3()), k = Math.cos(yaw), t = Math.sin(yaw);
    const local = boxes.map(b => { const m = b.getCenter(new THREE.Vector3()).sub(c), h = b.getSize(new THREE.Vector3()).multiplyScalar(.5); return [m.x, m.y, m.z, h.x, h.y, h.z]; });
    // core [half width, height]: collide as a plain block standing where it stands (a plant: its pot, not its leaves)
    if (s.core) { const [h, tall] = s.core; local.length = 0; local.push([0, 0, 0, h, tall/2, h]); c.set(0, total.min.y + tall/2, 0); }
    props.push(indoorProps(ctx).add(ox + c.x*k + c.z*t, oy + c.y + level, oz - c.x*t + c.z*k, yaw, parts, local, s.floor === undefined ? s : { ...s, floor: s.floor + oy + level }, level));
  });
  return props;
}
