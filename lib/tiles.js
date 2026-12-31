// Loads city data in 1 km files, each holding four 500 m tiles. Collision data stays once loaded.
export const SUB = 500, FILE = 1000;
export class Tiles {
  constructor(ctx) { this.ctx = ctx; this.exists = new Set(ctx.city.files); this.files = new Map(); this.done = new Set(); this.subs = new Map(); }
  key(x, z) { return `${Math.floor(x / FILE)}_${Math.floor(z / FILE)}`; }
  load(k) {
    if (!this.exists.has(k)) return Promise.resolve();
    if (!this.files.has(k)) this.files.set(k, this.ctx.json('t/' + k).then(d => {
      for (const [s, v] of Object.entries(d)) { if (this.subs.has(s)) continue; this.ctx.geo.add(v.b, v.s, v.t); this.subs.set(s, v); }      // a retry after a partial failure must not register the same subtile twice
      this.done.add(k);
    }).catch(e => { console.warn('tile', k, e.message); setTimeout(() => this.files.delete(k), 3000); }));
    return this.files.get(k);
  }
  // Everything within r metres of a point is loaded once this resolves
  ensure(x, z, r = 180) { const a = new Set(); for (const i of [-r, 0, r]) for (const j of [-r, 0, r]) a.add(this.key(x + i, z + j)); return Promise.all([...a].map(k => this.load(k))); }
  ready(x, z) { const k = this.key(x, z); return this.done.has(k) || !this.exists.has(k); }
  // whoever goes fast asks for the road of the next four seconds (load() asks the server only once for each file)
  fetch(x, z, vx, vz) { for (let s = 1; s <= 4; s++) this.load(this.key(x + vx * s, z + vz * s)); }
  // m/s² to give up when that road has not come all the same: a lifted foot when it is 2.5 s ahead, more when 1 s
  lift(x, z, vx, vz) { return !this.ready(x + vx, z + vz) ? 3.5 : !this.ready(x + vx * 2.5, z + vz * 2.5) ? 1.5 : 0; }
}
