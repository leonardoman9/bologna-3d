// Local slab colliders for solid debris (lib/debris-pieces.js). The street physics world has the ground, walls and posts,
// not the store/spaces slabs of the rooms; without them a brick spawned on a floor falls through it even though
// supportTopAt says 3.20 m. Only the 0.5 m cells around live debris are laid, removed as soon as a hole or a restore
// changes the slab, and released when the debris pool is cleared or expires. No allocation per frame: sync is throttled.
import { engine } from './physics.js';

const CELL = .5;

export class SlabSupports {
  constructor(ctx, helpers) {
    this.ctx = ctx; this.helpers = helpers;
    this.world = null; this.cells = new Map(); this.owners = new Map();
  }
  _removeCell(key) {
    const cell = this.cells.get(key); if (!cell) return;
    this.cells.delete(key);
    if (this.world && cell.collider) { try { this.world.removeCollider(cell.collider, false); } catch { /* world replaced */ } }
  }
  _unref(key, owner) {
    const cell = this.cells.get(key); if (!cell) return;
    cell.owners.delete(owner);
    if (!cell.owners.size) this._removeCell(key);
  }
  release(owner) {
    const prev = this.owners.get(owner); if (!prev) return;
    for (const key of prev) this._unref(key, owner);
    this.owners.delete(owner);
  }
  dropAll() {
    if (this.world) for (const cell of this.cells.values()) { if (cell.collider) { try { this.world.removeCollider(cell.collider, false); } catch {} } }
    this.cells.clear();
    for (const prev of this.owners.values()) prev.clear();
    this.owners.clear();
  }
  _cellIntact(slab, ix, iz) {
    const h = this.helpers, cx = (ix + .5) * CELL, cz = (iz + .5) * CELL, d = CELL * .49;
    if (!h.intact(this.ctx, slab, cx, cz)) return false;
    return h.intact(this.ctx, slab, cx - d, cz - d) && h.intact(this.ctx, slab, cx + d, cz - d)
      && h.intact(this.ctx, slab, cx - d, cz + d) && h.intact(this.ctx, slab, cx + d, cz + d);
  }
  _ensureCell(R, slab, ix, iz, key, owner) {
    const h = this.helpers;
    if (!this._cellIntact(slab, ix, iz)) { if (this.cells.has(key)) this._removeCell(key); return; }
    const top = Number.isFinite(slab.y1) ? slab.y1 : (Number.isFinite(slab.top) ? slab.top : NaN);
    if (!Number.isFinite(top)) return;
    const bottom = Number.isFinite(slab.y0) ? slab.y0 : top - .2;
    const halfH = Math.max(.03, Math.abs(top - bottom) * .5), cy = (top + bottom) * .5;
    const cx = (ix + .5) * CELL, cz = (iz + .5) * CELL;
    let cell = this.cells.get(key);
    if (cell && (cell.slabId !== slab.id || Math.abs(cell.top - top) > .002 || Math.abs(cell.bottom - bottom) > .002)) {
      const owners = cell.owners;
      this._removeCell(key);
      cell = null;
      this._pendingOwners = owners;
    } else if (cell) {
      cell.owners.add(owner); return;
    }
    const collider = this.world.createCollider(R.ColliderDesc.cuboid(CELL * .5, halfH, CELL * .5).setTranslation(cx, cy, cz).setFriction(.85).setRestitution(.05));
    cell = { slabId: slab.id, top, bottom, ix, iz, collider, owners: new Set([owner]) };
    if (this._pendingOwners) { for (const o of this._pendingOwners) cell.owners.add(o); this._pendingOwners = null; }
    this.cells.set(key, cell);
  }
  // Lay/refresh the slab cells around this Pieces pool; remove cells that are no longer wanted or no longer intact.
  sync(pieces) {
    const phys = this.ctx.physics, R = engine();
    if (!phys?.world || !R) { this.release(pieces); this.world = null; return; }
    if (this.world !== phys.world) { this.dropAll(); this.world = phys.world; }
    const h = this.helpers, ctx = this.ctx, desired = new Set();
    const store = h.store(ctx);
    for (const s of pieces.slots) {
      if (!s.on) continue;
      let x, y, z, slab = s.supportSlab;
      if (s.body) { const b = s.body; if (!b.on) continue; x = b.px; y = b.py; z = b.pz; slab = null; }
      else { x = s.rx; y = s.ry; z = s.rz; }
      if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(y) || y < .25) continue;
      if (!slab) {
        if (y > 6) { /* still look: falling from a roof needs the floor below within reach */ }
        const sup = h.supportTop(ctx, x, z, y + .35);
        if (sup > .05) slab = h.findSupport(ctx, x, z, sup);
      }
      if (!slab) continue;
      let rec = slab;
      if (store && typeof store.get === 'function') { try { rec = store.get(slab.id); } catch { rec = null; } }
      if (!rec || rec.off || rec.removed || !h.isSlab(rec)) continue;
      const top = Number.isFinite(rec.y1) ? rec.y1 : (Number.isFinite(rec.top) ? rec.top : NaN);
      if (!Number.isFinite(top) || y < top - .3 || y > top + 6) continue;
      const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
      for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const key = rec.id + '|' + ix + '|' + iz;
        desired.add(key);
        this._ensureCell(R, rec, ix, iz, key, pieces);
      }
    }
    const prev = this.owners.get(pieces);
    if (prev) for (const key of prev) if (!desired.has(key)) this._unref(key, pieces);
    this.owners.set(pieces, desired);
  }
}
