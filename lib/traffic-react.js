// What a driver does when the street is blocked for good, or when somebody starts shooting. Mixed into Traffic
// (lib/vehicles-ai.js): the normal driving stays there, this is what happens when it is not enough.
import { Path } from './roadgraph.js';

const o = {};

export const react = {
  isShut(e, dir) { return e.shut > this.now && e.shutDir === dir; },
  // Would going on bring this vehicle nearer whoever is shooting? Only then does it turn round or back away: with the
  // shots behind, one just gets going and keeps going.
  toward(v) { const dx = v.sx - v.x, dz = v.sz - v.z; return -dx * Math.sin(v.yaw) - dz * Math.cos(v.yaw) > .25 * Math.hypot(dx, dz); },

  // Is what holds this driver up something that will not move by itself? A queue at a red light or a junction is not.
  root(v) {
    if (v.why === 1 || v.why === 3) return null;
    let r = v.by?.ref, g = 0;
    while (r && r.q && !r.mode && !r.man && g++ < 24) { if (r.why) return null; if (r.by === v.m) return r; if (!r.by) return r.v < .35 ? r : null; r = r.by.ref; }
    return r && !r.man ? r : null;
  },
  blocked(v, dt, idle) {
    if (this.now < v.scared) {      // under fire nobody waits, whatever the queue: round, back, or on foot
      if (!idle) { if (v.v > 2.5) v.blk = 0; return; }
      v.blk += dt; if (v.blk < 1.2 || this.now < v.actT || v.t.kind === 'bus') return;
      if (!this.toward(v)) { if (v.blk > 4 + (v.id % 5)) this.abandon(v, v.sx, v.sz, 4.2); return; }      // shut in front, shots behind: no going back, on foot
      v.actT = this.now + 1 + Math.random(); if (this.turnRound(v)) { this.stats.turned++; return; }
      if (v.blk > 2 + (v.id % 5) * .7 && !this.backOff(v, 6)) this.abandon(v, v.sx, v.sz, 4.2); return;
    }
    const root = idle && v.by ? this.root(v) : null;
    if (!root) { if (v.v > 2.5) v.blk = Math.max(0, v.blk - dt * 3); else if (!idle) v.blk = Math.max(0, v.blk - dt * .3); return; }
    v.blk += dt; const p = v.q[0];
    if (v.blk > 3 && this.now > v.horn) { v.horn = this.now + 4 + Math.random() * 7; this.ctx.bus.emit('horn', { x: v.x, z: v.z, by: v }); }
    const slow = v.by.kind === 'bus' || v.by.kind === 'tram' ? 16 : 0;      // a bus at its stop leaves by itself
    if (!p.node && v.blk > 4 + slow) { p.e.shut = this.now + 15; p.e.shutDir = p.dir; }      // others are told to take another street
    if (v.blk < v.patience + slow || this.now < v.actT) return;
    v.actT = this.now + 1.5 + Math.random() * 2.5;
    if (this.turnRound(v)) { this.stats.turned++; return; }
    // nothing to be done at the wheel: after a long while, each in their own time, they get out and walk off
    if (v.t.kind === 'car' && v.blk > v.patience + 24 + slow + (v.id % 5) * 7) this.abandon(v, v.by.x, v.by.z, 1.5);
  },

  // Streets blocked further on are left out of the route while there is still a junction to turn at.
  reroute(v) {
    const q = v.q;
    for (let i = 1; i + 1 < q.length; i += 2) {
      const c = q[i], e = c.next?.e; if (!e || e === q[0].e || e === v.kept || !this.isShut(e, c.next.dir) || c.node.es.length < 3) continue;
      let busy = false; for (let ci = 0; ci < v.claims.length; ci++) if (v.claims[ci].in) busy = true; if (busy) return;
      v.kept = e; this.release(v); q.length = i; this.extend(v); this.stats.rerouted++; return;
    }
  },

  // ---- leaving the lane: what is decided here is carried out at the wheel by lib/pilot.js
  // the way back: the other side of a two-way street, or the wrong way up a one-way one
  backLane(p) {
    const G = this.graph, e = p.e, n = G.count(e, -p.dir); if (n) return G.lane(e, -p.dir, n - 1);
    const key = 200 + (p.dir > 0 ? 0 : 1); let q = e.lanes.get(key); if (q) return q;
    const pts = []; for (let i = p.n - 1; i >= 0; i--) pts.push(p.x[i], p.z[i]);
    q = new Path(pts, e, -p.dir, 0, 5); q.from = p.to; q.to = p.from; q.bike = false; q.lw = p.lw; q.off = -p.off; q.rank = p.rank; e.lanes.set(key, q); return q;
  },
  // a driver still moving brakes to a standstill first, and decides there
  turnRound(v) {
    const p = v.q[0]; if (p.node || v.deep || v.hl > 3.2) return false;
    const oneWay = !this.graph.count(p.e, -p.dir);
    if (oneWay) for (const w of p.on || []) if (w !== v && w.s < v.s && v.s - w.s < 16) return false;      // only the last of the queue has room to go back
    const lane = this.backLane(p);
    if (v.v > 1) this.manoeuvre(v, 'stop', p, lane, 0, 'turn');
    else if (this.canTurn(v, p, lane)) this.manoeuvre(v, 'turn', p, lane);
    else return false;
    return true;
  },
  backOff(v, len) {
    const p = v.q[0]; if (p.node || v.deep || v.t.two) return false;
    if (v.v > 1) { this.manoeuvre(v, 'stop', p, null, len, 'back'); return true; }
    this.look(v, len + 2); const free = this.freeWay(v, 0, -1, len, p);
    if (free < 2.5) return false;
    this.manoeuvre(v, 'back', p, null, free); return true;
  },

  // ---- the driver gets out and goes off on foot; the car stays where it is, a real one that can be taken
  abandon(v, fromX, fromZ, pace) {
    if (v.driver === false) return;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw); let side = -(v.hw + .7);
    if (!this.ctx.geo.free(v.x + c * side, v.z - s * side, .3)) side = -side;
    this.take(v); v.mode = 3; v.driver = false; v.lost = true; v.left = true; v.man = null; v.v = v.a = v.vx = v.vz = v.w = 0; v.flags = 0; v.hid = false; this.reg(v, true); this.sync(v); this.drop?.(v, true); this.stats.left++;
    this.ctx.bus.emit('eject', { v, x: v.x + c * side, z: v.z - s * side, yaw: v.yaw + Math.PI / 2, vx: 0, vz: 0, flee: [fromX, fromZ], pace });
  },

  // ---- gunfire and explosions: not everybody reacts the same way, nor at the same moment
  scare(x, z, r) {
    for (const v of this.cars) {
      if (v.mode || v.hid || v.deep || v.driver === false || (v.x - x) ** 2 + (v.z - z) ** 2 > r * r) continue;
      if (this.now >= v.scared) v.fright = this.now + .15 + Math.random() * .6;
      const moved = (x - v.sx) ** 2 + (z - v.sz) ** 2 > 25; v.sx = x; v.sz = z; v.scared = this.now + 14 + Math.random() * 8;
      // the shooting has moved: whoever is already at it thinks again
      const M = v.man; if (!M || !moved) continue;
      if (M.phase === 'flee') M.rejudge = true;
      else if ((x - v.x) * -Math.sin(v.yaw) + (z - v.z) * -Math.cos(v.yaw) < -.5 * Math.hypot(x - v.x, z - v.z)) { M.phase = 'stop'; M.next = 'quit'; }      // now it is behind: no more turning round
    }
  },
  startle(v) {
    v.fright = 0; if (v.man) return;
    v.horn = this.now + 2 + Math.random() * 3; this.ctx.bus.emit('horn', { x: v.x, z: v.z, by: v });
    if (v.t.kind === 'bus') return;
    // with the shots behind, nobody stops: they just get going. Standing still close to them, some leave the vehicle and run
    if (v.v < 1.5 && (v.sx - v.x) ** 2 + (v.sz - v.z) ** 2 < 400 && Math.random() < (v.t.two ? .3 : .25)) { v.bail = true; return; }
    if (this.toward(v) && this.turnRound(v)) this.stats.turned++;      // heading for them: round first; then away (lib/flee.js)
  },
};
