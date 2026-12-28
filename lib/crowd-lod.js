// Fixed-capacity spatial index for lightweight pedestrian collision queries.
// Each actor occupies one cell; queries expand by the actor's collision radius.
export class CrowdLOD {
  constructor(capacity = 400) {
    this.capacity = capacity;
    this.actors = Array.from({ length: capacity }, (_, id) => ({
      id, active: false, x: 0, y: 0, z: 0, yaw: 0, speed: 0,
      radius: .32, height: 1.8, generation: 0, next: -1, prev: -1, cell: -1,
    }));
    this.head = new Int32Array(4096).fill(-1);
    this.result = { actor: null, distance: Infinity };
    this.count = 0;
  }
  acquire() {
    for (const actor of this.actors) {
      if (actor.active) continue;
      actor.active = true;
      actor.generation++;
      this.count++;
      return actor;
    }
    return null;
  }
  release(actor) {
    if (!actor.active) return false;
    this.unlink(actor);
    actor.active = false;
    this.count--;
    return true;
  }
  hash(x, z) {
    return ((x * 73856093) ^ (z * 19349663)) & 4095;
  }
  unlink(actor) {
    if (actor.cell < 0) return;
    if (actor.prev < 0) this.head[actor.cell] = actor.next;
    else this.actors[actor.prev].next = actor.next;
    if (actor.next >= 0) this.actors[actor.next].prev = actor.prev;
    actor.cell = actor.prev = actor.next = -1;
  }
  update(actor) {
    const key = this.hash(Math.floor(actor.x / 8), Math.floor(actor.z / 8));
    if (key === actor.cell) return;
    this.unlink(actor);
    actor.cell = key;
    actor.next = this.head[key];
    if (actor.next >= 0) this.actors[actor.next].prev = actor.id;
    this.head[key] = actor.id;
  }
  rebuild() {
    this.head.fill(-1);
    for (const actor of this.actors) {
      actor.cell = actor.prev = actor.next = -1;
      if (actor.active) this.update(actor);
    }
  }
  // Iterate only occupied cells intersecting the query circle. The caller may release actors.
  nearby(x, z, radius, out) {
    out.length = 0;
    for (let i = Math.floor((x-radius)/8); i <= Math.floor((x+radius)/8); i++) {
      for (let j = Math.floor((z-radius)/8); j <= Math.floor((z+radius)/8); j++) {
        for (let k = this.head[this.hash(i,j)]; k !== -1; k = this.actors[k].next) {
          const a = this.actors[k];
          if (a.active && Math.floor(a.x/8) === i && Math.floor(a.z/8) === j && (a.x-x)**2+(a.z-z)**2 <= radius**2) out.push(a);
        }
      }
    }
    return out;
  }
  // Returns an ephemeral result. Callers must consume it before another query.
  raycast(x, y, z, dx, dy, dz, range) {
    const out = this.result;
    out.actor = null;
    out.distance = range;
    let i = Math.floor(x / 8), j = Math.floor(z / 8);
    const sx = Math.sign(dx), sz = Math.sign(dz);
    const tx = sx ? 8 / Math.abs(dx) : Infinity;
    const tz = sz ? 8 / Math.abs(dz) : Infinity;
    let nx = sx ? ((i + (sx > 0 ? 1 : 0)) * 8 - x) / dx : Infinity;
    let nz = sz ? ((j + (sz > 0 ? 1 : 0)) * 8 - z) / dz : Infinity;
    for (;;) {
      for (let a = i - 1; a <= i + 1; a++) {
        for (let b = j - 1; b <= j + 1; b++) {
          for (let k = this.head[this.hash(a, b)]; k !== -1; k = this.actors[k].next) {
            const p = this.actors[k];
            if (!p.active || Math.floor(p.x / 8) !== a || Math.floor(p.z / 8) !== b) continue;
            const t = intersect(p, x, y, z, dx, dy, dz, out.distance);
            if (t < out.distance) {
              out.actor = p;
              out.distance = t;
            }
          }
        }
      }
      if (Math.min(nx, nz) >= out.distance) break;
      if (nx < nz) { i += sx; nx += tx; }
      else { j += sz; nz += tz; }
    }
    return out;
  }
}

function intersect(p, x, y, z, dx, dy, dz, limit) {
  let lo = 0, hi = limit;
  for (let axis = 0; axis < 3; axis++) {
    const origin = axis === 0 ? x : axis === 1 ? y : z;
    const dir = axis === 0 ? dx : axis === 1 ? dy : dz;
    const min = axis === 0 ? p.x - p.radius : axis === 1 ? p.y : p.z - p.radius;
    const max = axis === 0 ? p.x + p.radius : axis === 1 ? p.y + p.height : p.z + p.radius;
    if (!dir) {
      if (origin < min || origin > max) return Infinity;
      continue;
    }
    const a = (min - origin) / dir, b = (max - origin) / dir;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
    if (lo > hi) return Infinity;
  }
  return lo;
}
