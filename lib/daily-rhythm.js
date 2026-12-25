// A shared, extensible index of places that shape the city's daily rhythms.
const CELL = 50, REACH = 180;
export const schoolHours = h => h >= 9 && h < 14;
export const nightlifeHours = h => h >= 20 || h < 4;
const HOURS = [[0, .16], [3, .06], [5, .14], [6.2, .5], [7.5, .8], [8, 1.3], [9.5, 1.3], [10, 1.05], [11, .8], [14.5, .78], [16, 1.3], [17.5, 1.3], [18, 1.05], [19.5, .78], [21.5, .45], [24, .16]];
export const hourLevel = h => { for (let i = 1; i < HOURS.length; i++) if (h <= HOURS[i][0]) { const a = HOURS[i-1], b = HOURS[i]; return a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); } return .16; };
export class DailyRhythm {
  constructor(places = []) { this.places = []; this.grid = new Map(); this.cache = new Map(); for (const p of places) this.add(p); }
  add(p) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z) || !['school', 'nightlife'].includes(p.type)) return false;
    if (this.places.some(q => q.type === p.type && (q.x-p.x)**2 + (q.z-p.z)**2 < 25**2)) return false;
    const q = { x: p.x, z: p.z, type: p.type }; this.places.push(q);
    for (let i = Math.floor((q.x-REACH)/CELL); i <= Math.floor((q.x+REACH)/CELL); i++) for (let j = Math.floor((q.z-REACH)/CELL); j <= Math.floor((q.z+REACH)/CELL); j++) {
      const k = `${i},${j}`, list = this.grid.get(k); if (list) list.push(q); else this.grid.set(k, [q]); this.cache.delete(k);
    }
    return true;
  }
  // Called on demand by the crowd system; future mapped places use the same category, not a bespoke script.
  sync(ctx) {
    let changed = false;
    for (const cat of ctx.poi?.cats || []) {
      const type = cat.id === 'locali' ? 'nightlife' : cat.id === 'scuole' ? 'school' : null;
      if (type) for (const p of cat.list() || []) changed = this.add({ ...p, type }) || changed;
    }
    return changed;
  }
  sample(x, z) {
    const i = Math.floor(x/CELL), j = Math.floor(z/CELL), key = `${i},${j}`;
    let v = this.cache.get(key); if (v) return v;
    const px = (i+.5)*CELL, pz = (j+.5)*CELL; v = { school: 0, nightlife: 0, nearest: null };
    let near = Infinity;
    for (const p of this.grid.get(key) || []) {
      const d = Math.hypot(p.x-px, p.z-pz); if (d >= REACH) continue;
      const weight = (1-d/REACH)**2; v[p.type] += weight;
      if (p.type === 'school' && d < near) { near = d; v.nearest = p; }
    }
    v.school = Math.min(2, v.school); v.nightlife = Math.min(3, v.nightlife); this.cache.set(key, v); return v;
  }
}
