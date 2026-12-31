import { offPits } from './pits.js';
// What a person who is not in control of their feet (thrown, falling, sliding, jumping out of the way) runs into: walls,
// posts, vehicles and standing street furniture. People are light and everything here is heavy, so only the person gives.
// Walkers on the network never come here (lib/crowd-nav.js keeps them clear), so the cost is paid by the few in trouble.
import { K } from './people-pose.js';
import { spans } from './geo.js';
const GC = 16, RAD = .28, STEP = .15, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const tall = m => m.kind === 'bus' || m.kind === 'tram' ? 3 : m.kind === 'car' ? 1.45 : 1.1;
export const isVehicle = m => m.kind !== 'ped' && m.hl > 0;
// is the point within r of the vehicle's footprint?
export function onBox(m, x, z, r) { const dx = x - m.x, dz = z - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw); return Math.abs(dx*c - dz*s) < m.hw + r && Math.abs(-dx*s - dz*c) < m.hl + r; }

export class Solids {
  constructor(ctx, vehicles) { this.ctx = ctx; this.veh = vehicles; this.list = []; this.hit = 0; this.car = null; }   // hit: hardest knock from a vehicle in the last move
  // Displace p by (dx, dz) in small steps, so that nothing thin is jumped over, bouncing off whatever is there.
  move(p, dx, dz) {
    const G = this.ctx.geo, n = Math.min(10, Math.max(1, Math.ceil(Math.hypot(dx, dz) / STEP))); this.hit = 0; this.car = null;
    if (p.ghost && !onBox(p.ghost, p.x, p.z, RAD)) p.ghost = null;       // thrown out of a vehicle: solid again once clear of it
    if (p.own?.room) {      // below the station or aboard a train: the street's walls and things are not theirs, their own room is
      for (let i = 0; i < n; i++) { const x = p.x, z = p.z; p.x += dx / n; p.z += dz / n; if (!p.own.room(p.x, p.z, p) && p.own.room(x, z, p)) { p.x = x; p.z = z; p.vx *= -.2; p.vz *= -.2; break; } }
      return;
    }
    for (let i = 0; i < n; i++) {
      const x = p.x, z = p.z; p.x += dx / n; p.z += dz / n;
      this.vehicles(p, 0, 0, RAD); this.furniture(p); this.posts(p, 0, 0, RAD); this.walls(p, RAD);      // walls last: they always win
      if (G.inBuilding(p.x, p.z) && !G.inBuilding(x, z)) { let room = false; for (let k = 0; k < G.walkIn.length; k++) if (G.walkIn[k](p.x, p.z)) { room = true; break; } if (!room) { p.x = x; p.z = z; p.vx *= -.2; p.vz *= -.2; break; } }
    }
    if ((p.y || 0) < 1 && !((p.fl || 0) < -.5)) offPits(G, p);      // (whoever has fallen down an opening stays down there)
    // a body lying down is long: keep head and feet out of walls and cars too
    const L = .68 * Math.abs(Math.sin(p.pose[K.tilt]));
    if (L > .25) for (let s = -1; s <= 1; s += 2) { const ox = -Math.sin(p.yaw) * L * s, oz = -Math.cos(p.yaw) * L * s; this.vehicles(p, ox, oz, .18); this.posts(p, ox, oz, .18); this.probe(p, ox, oz, .18); }
  }
  // Contact with normal (nx, nz) against something moving at (mx, mz): restitution e, friction from the normal impulse.
  bounce(p, nx, nz, e, mx, mz) {
    let rx = p.vx - mx, rz = p.vz - mz; const vn = rx*nx + rz*nz; if (vn >= 0) return 0;
    let tx = rx - vn*nx, tz = rz - vn*nz; const t = Math.hypot(tx, tz), k = t > 1e-6 ? Math.max(0, t + .35 * (1 + e) * vn) / t : 0;
    p.vx = mx + tx*k - e*vn*nx; p.vz = mz + tz*k - e*vn*nz; return -vn;
  }
  walls(p, r) {
    const m = this.ctx.geo.walls.m, y = (p.fl || 0) + .5;      // (the walls of another level are not there for them)
    for (let i = Math.floor((p.x-r)/GC); i <= Math.floor((p.x+r)/GC); i++) for (let j = Math.floor((p.z-r)/GC); j <= Math.floor((p.z+r)/GC); j++) { const l = m.get(i*4096+j); if (!l) continue;
      for (let k = 0; k < l.length; k++) { const w = l[k]; if (w.off || !spans(w, y)) continue; const ax = w.a[0], az = w.a[1], ex = w.b[0]-ax, ez = w.b[1]-az, u = clamp(((p.x-ax)*ex + (p.z-az)*ez) / (ex*ex + ez*ez || 1), 0, 1), dx = p.x-ax-ex*u, dz = p.z-az-ez*u, d = Math.hypot(dx, dz); if (d >= r || d < 1e-6) continue; const nx = dx/d, nz = dz/d; p.x += nx*(r-d); p.z += nz*(r-d); this.bounce(p, nx, nz, .25, 0, 0); } }
  }
  // the end of a lying body, at offset (ox, oz): pushed back to the side of the wall the middle of the body is on
  probe(p, ox, oz, r) {
    const m = this.ctx.geo.walls.m, x = p.x+ox, z = p.z+oz, y = (p.fl || 0) + .5;
    for (let i = Math.floor((Math.min(x, p.x)-r)/GC); i <= Math.floor((Math.max(x, p.x)+r)/GC); i++) for (let j = Math.floor((Math.min(z, p.z)-r)/GC); j <= Math.floor((Math.max(z, p.z)+r)/GC); j++) { const l = m.get(i*4096+j); if (!l) continue;
      for (let k = 0; k < l.length; k++) { const w = l[k]; if (w.off || !spans(w, y)) continue; const ax = w.a[0], az = w.a[1], ex = w.b[0]-ax, ez = w.b[1]-az, L2 = ex*ex + ez*ez; if (L2 < 1e-4) continue; let nx = -ez, nz = ex; const L = Math.sqrt(L2); nx /= L; nz /= L;
        let c = (p.x-ax)*nx + (p.z-az)*nz; if (c < 0) { nx = -nx; nz = -nz; } const d = (p.x+ox-ax)*nx + (p.z+oz-az)*nz; if (d >= r) continue; const u = ((p.x+ox-ax)*ex + (p.z+oz-az)*ez) / L2; if (u < 0 || u > 1 || r - d > 1) continue; p.x += nx*(r-d); p.z += nz*(r-d); this.bounce(p, nx, nz, .15, 0, 0); } }
  }
  posts(p, ox, oz, r) {
    const m = this.ctx.geo.posts.m, x = p.x+ox, z = p.z+oz, y = (p.fl || 0) + .5;
    for (let i = Math.floor((x-r)/GC); i <= Math.floor((x+r)/GC); i++) for (let j = Math.floor((z-r)/GC); j <= Math.floor((z+r)/GC); j++) { const l = m.get(i*4096+j); if (!l) continue;
      for (let k = 0; k < l.length; k++) { const q = l[k]; if (q.off || !(q.r > 0) || !spans(q, y)) continue; const dx = p.x+ox-q.x, dz = p.z+oz-q.z, d = Math.hypot(dx, dz), min = q.r + r; if (d >= min || d < 1e-6) continue; const nx = dx/d, nz = dz/d; p.x += nx*(min-d); p.z += nz*(min-d); this.bounce(p, nx, nz, .25, 0, 0); } }
  }
  furniture(p) {
    const P = this.ctx.props; if (!P?.solidNear || p.y > .9 || Math.abs(p.fl || 0) > 1.2) return;      // street furniture stands in the street
    const l = P.solidNear(p.x, p.z, RAD, this.list);
    for (let k = 0; k < l.length; k++) { const q = l[k]; if (q.posts) continue; const dx = p.x-q.x, dz = p.z-q.z, d = Math.hypot(dx, dz), min = q.r + RAD; if (d >= min || d < 1e-6) continue; const nx = dx/d, nz = dz/d; p.x += nx*(min-d); p.z += nz*(min-d); this.bounce(p, nx, nz, .2, 0, 0); }
  }
  vehicles(p, ox, oz, r) {
    if (p.state === 'fall') return;                      // run over or knocked again (layers/people.js), never dragged
    const V = this.veh;
    for (let i = 0; i < V.length; i++) { const m = V[i], dx = p.x+ox-m.x, dz = p.z+oz-m.z; if (m === p.ghost || dx*dx + dz*dz > 120 || p.y > tall(m) - .15 || this.ctx.geo.apart?.(p, m)) continue;
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw), lx = dx*c - dz*s, lz = -dx*s - dz*c, ex = lx - clamp(lx, -m.hw, m.hw), ez = lz - clamp(lz, -m.hl, m.hl), d = Math.hypot(ex, ez); if (d >= r) continue;
      const mx = m.vx || 0, mz = m.vz || 0; let ux, uz, push;
      if (d > 1e-5) { ux = ex/d; uz = ez/d; push = r - d; }
      else {                                                    // already inside: out by the nearest face, or ahead of a car that ran into them
        const fwd = -mx*s - mz*c, side = m.hw - Math.abs(lx), end = fwd > 2 ? m.hl - lz : fwd < -2 ? m.hl + lz : m.hl - Math.abs(lz), ahead = fwd > 2 ? 1 : fwd < -2 ? -1 : lz > 0 ? 1 : -1;
        if (end < side + (Math.abs(fwd) > 2 ? .6 : 0)) { ux = 0; uz = ahead; push = end + r; } else { ux = lx > 0 ? 1 : -1; uz = 0; push = side + r; }
      }
      const nx = ux*c - uz*s, nz = -ux*s - uz*c; p.x += nx*push; p.z += nz*push;
      const j = this.bounce(p, nx, nz, .3, mx, mz); if (j > this.hit) { this.hit = j; this.car = m; } }
  }
}
