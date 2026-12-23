// Things that independent layers use to work together. See CONTRACT.md.
const C = 12;
export class Movers {                        // every moving thing: { x, z, yaw, hw, hl, vx, vz, kind, ref }
  constructor() { this.m = new Map(); this.all = new Set(); }
  key(x, z) { return Math.floor(x / C) * 8192 + Math.floor(z / C); }
  add(o) { o._k = this.key(o.x, o.z); this.all.add(o); const s = this.m.get(o._k); s ? s.add(o) : this.m.set(o._k, new Set([o])); return o; }
  remove(o) { this.all.delete(o); const s = this.m.get(o._k); if (s) { s.delete(o); if (!s.size) this.m.delete(o._k); } }
  update(o) { const k = this.key(o.x, o.z); if (k !== o._k) { this.remove(o); this.add(o); } }   // call after changing x or z
  near(x, z, r, out = []) { out.length = 0; for (let i = Math.floor((x-r)/C); i <= Math.floor((x+r)/C); i++) for (let j = Math.floor((z-r)/C); j <= Math.floor((z+r)/C); j++) { const s = this.m.get(i*8192+j); if (s) for (const o of s) if ((o.x-x)**2 + (o.z-z)**2 <= r*r) out.push(o); } return out; }
}
export class Bus {                           // tiny event emitter
  constructor() { this.h = new Map(); }
  on(n, f) { (this.h.get(n) || this.h.set(n, []).get(n)).push(f); }
  emit(n, d) { for (const f of this.h.get(n) || []) f(d); }
}
