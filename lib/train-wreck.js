// A train that leaves its rails. The wagon that is struck (or the one in front) goes first; those behind stay on the
// track until their own front bogie reaches the place, and leave there one after another, bending at the couplings,
// sliding on their flanks and ending upright-crooked or on one side (lib/derail.js moves them, the same physics as a
// tram). Platforms, other trains, house walls and the walls under the ground do not give way. The wreck stays until the
// player is far away, then the train is back in its timetable.
import { derailer } from './derail.js';
import { PLATFORMS, FIRST_EDGE } from './binari-surface.js';
import { edge0, edge1, mid as midOf, AV } from './binari-plan.js';

const ON_SIDE = 1.45, TIP_TIME = .8, TALL = 3.8;      // rad of a wagon on its flank, seconds to get there, m from rail to roof
const BRAKE = 1.2, DRAG = .4;                       // m/s² of the wagons still on the track: the broken brake pipe, plus those dragging off it
const GONE = 300;                                   // m the player must be away for the line to be cleared

export function trainWrecks({ ctx, trains, cars, bodies, lay, reach, local, at, gapBetween, moved, onRest, occupied }) {
  const geo = ctx.geo, list = [], A = {}, B = {};
  let clock = 0, look = 0;

  // where a car still on the track stands: its middle, and the way the track runs under it (towards +u)
  function railed(st, c, out) {
    lay(st, c, A, B); const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) || 1;
    out.x = (A.x + B.x) / 2; out.z = (A.z + B.z) / 2; out.tx = dx / l; out.tz = dz / l; return out;
  }
  const P = {};

  // ---- what does not give way
  const probe = { x: 0, z: 0, turn: 0, L: 0, hw: 0 };
  function solid(v, i, o) {
    const c = v.cars[i], h = c.L / 2 - .2, fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), wide = c.hw;
    // platforms and the walls of the station underground: pushed back out of them, sliding along
    for (let k = -1; k <= 1; k++) for (const side of [-1, 1]) {
      const x = o.x + fx * h * k - fz * wide * side, z = o.z + fz * h * k + fx * wide * side, [u, d] = local(x, z);
      let out = 0;
      if (c.av) {
        if (u > AV.u0 && u < AV.u1) { for (const [a, b] of AV.platforms) if (d > a && d < b) out = d - a < b - d ? a - d : b - d;
          const lo = AV.pits[0][0], hi = AV.pits.at(-1)[1]; if (d < lo) out = lo - d; else if (d > hi) out = hi - d; }
        else if (Math.abs(d - c.t.d) > 3) out = c.t.d + Math.sign(d - c.t.d) * 3 - d;
      } else {
        for (const p of PLATFORMS) if (u > p.u0 && u < p.u1) { const a = edge0(p, u), b = edge1(p, u); if (d > a && d < b) out = d < midOf(p, u) ? a - d : b - d; }
        const E = FIRST_EDGE; if (u > E.u0 && u < E.u1 && d > E.d0 && d < E.d1) out = E.d1 - d;
      }
      if (!out) continue;
      const [nx, nz] = at(u, d + out), mx = nx - x, mz = nz - z; o.x += mx; o.z += mz;
      const m = Math.hypot(mx, mz), into = m > 1e-6 ? (o.vx * mx + o.vz * mz) / m : 0; if (into < 0) { o.vx -= mx / m * into; o.vz -= mz / m * into; o.vx *= .97; o.vz *= .97; o.w *= .9; }
    }
    // other trains: pushed back, and half the way gone
    for (let k = 0; k < cars.length; k++) {
      const q = cars[k]; if (q.run === c.run || !q.av !== !c.av || q.run.phase === 'away') continue;
      if (Math.abs(q.x - o.x) > c.L || Math.abs(q.z - o.z) > c.L) continue;
      probe.x = o.x; probe.z = o.z; probe.turn = o.yaw + c.yawOff; probe.L = c.L; probe.hw = c.hw;
      const g = gapBetween(probe, q); if (g >= 0) continue;
      const ax = Math.cos(q.turn), az = -Math.sin(q.turn), along = Math.max(-q.L / 2, Math.min(q.L / 2, (o.x - q.x) * ax + (o.z - q.z) * az));
      let nx = o.x - q.x - ax * along, nz = o.z - q.z - az * along; const n = Math.hypot(nx, nz) || 1; nx /= n; nz /= n;
      o.x += nx * -g; o.z += nz * -g; o.vx *= .5; o.vz *= .5; o.w *= .5; v.struck?.add(q.run);
    }
    if (c.av) return false;
    for (let k = -1; k <= 1; k += 2) for (const side of [-1, 1]) if (geo.inBuilding(o.x + fx * h * k - fz * wide * side, o.z + fz * h * k + fx * wide * side)) return true;
    return false;
  }
  const derail = derailer({ ctx, geo, now: () => clock, solid,
    lengthOf: (v, i) => v.cars[i].L, widthOf: v => v.cars[0].hw * 2, gapOf: () => 0, massOf: (v, i) => v.cars[i].mass,
    friction: (v, i) => Math.abs(v.cars[i].roll) > .9 ? 6 : 3.5, deep: v => v.cars[0].av,
    dent: (v, x, z, speed) => v.body?.hit(x, z, speed, 2e5) });

  // the run leaves its rails. st: where it is on its route; struck: the car it starts from (none: the leading one);
  // speed: signed along +u; push: [x, z] m/s sideways on the struck car; tip: only that car goes over, the train stands
  function start(st, { struck = null, speed = 0, push = null, tip = false, why = '' } = {}) {
    const r = st.r; if (r.wreck) return null;
    const dir = Math.sign(speed) || 1, order = dir > 0 ? [...r.own].reverse() : [...r.own], V = tip ? 0 : Math.abs(speed);
    const K = struck ? order.indexOf(struck) : 0;
    const v = { r, st, why, dir, V, ahead: V, cars: order, off: [], struck: new Set(), still: 0, rest: false, t: 0, s0: 0, body: bodies.vehicles.find(q => q.cars[0] === r.own[0]) };
    for (let i = 0; i < order.length; i++) {
      const c = order[i]; railed(st, c, P); const fx = P.tx * dir, fz = P.tz * dir, yaw = Math.atan2(-fx, -fz);
      c.yawOff = c.turn - yaw; c.wreck = v; c.roll = 0; c.rollTo = 0; c.hw0 = c.hw;
      v.off.push({ x: c.x, z: c.z, yaw, vx: fx * V, vz: fz * V, w: 0, held: tip ? i !== K : i > K });
    }
    const c = order[K]; v.s0 = st.pos + c.u0 - r.t.u + dir * c.L * .35;
    // sideways: as struck, else to the side it happens to lean
    const o = v.off[K], rx = Math.cos(o.yaw), rz = -Math.sin(o.yaw);
    let lat = push ? push[0] * rx + push[1] * rz : (Math.random() < .5 ? -1 : 1) * (1.2 + V * .25);
    lat = Math.max(-9, Math.min(9, lat));
    o.vx += rx * lat; o.vz += rz * lat; o.w -= lat / (c.L / 2);      // (about its back coupling)
    v.side = Math.sign(lat) || 1;
    lean(v, K, tip || Math.abs(lat) > 6 || V > 18);
    for (let i = 0; i < K; i++) lean(v, i, V > 18);
    list.push(v); r.wreck = v; r.manual = true; r.v = 0; r.phase = 'manual'; bodies.clear?.(r.t);
    ctx.audio?.play?.('rubble', 1, { x: c.x, z: c.z }); ctx.audio?.play?.('crash', 1, { x: c.x, z: c.z });
    ctx.bus.emit('train-wreck', { x: c.x, z: c.z, speed: V, run: r, why });
    return v;
  }
  // which way the roof goes over: with the push
  function lean(v, i, over) {
    const c = v.cars[i], o = v.off[i], rx = Math.cos(o.yaw), rz = -Math.sin(o.yaw);
    const to = v.side * ((rx * Math.sin(c.turn) + rz * Math.cos(c.turn)) || 1);      // the push seen from the car's own +z
    c.rollTo = Math.sign(to) * (over ? ON_SIDE : .1 + Math.random() * .2);
  }

  function step(v, h) {
    const st = v.st, S = v.off; v.t += h;
    let j = 0; while (j < S.length && !S[j].held) j++;
    if (j < S.length && v.V > 0) {
      const o = S[j - 1];
      if (o) { const c = v.cars[j]; railed(st, c, P);      // (the speed of the one ahead smoothed: the couplings jerk it, a wall stops it)
        v.ahead += ((o.vx * P.tx + o.vz * P.tz) * v.dir - v.ahead) * Math.min(1, h * 6);
        v.V = Math.max(0, Math.min(v.V - Math.min(3.5, BRAKE + DRAG * j) * h, v.ahead + 1.5)); }
      st.pos = reach(st, v.dir, st.pos + v.dir * v.V * h);
    }
    for (let i = j; i < S.length; i++) {
      const o = S[i], c = v.cars[i]; if (!o.held) continue;
      railed(st, c, P); o.x = P.x; o.z = P.z; o.yaw = Math.atan2(-P.tx * v.dir, -P.tz * v.dir); o.vx = P.tx * v.dir * v.V; o.vz = P.tz * v.dir * v.V;
      const front = st.pos + c.u0 - st.r.t.u + v.dir * c.L * .35;
      if (v.V > 0 && v.dir * (front - v.s0) >= 0) {      // its turn: off the same side as the one ahead
        o.held = false; const lat = v.side * v.V * .12; o.vx += Math.cos(o.yaw) * lat; o.vz -= Math.sin(o.yaw) * lat; o.w -= lat / (c.L / 2);
        lean(v, i, v.V > 14); ctx.audio?.play?.('crash', Math.min(1, v.V / 14), { x: o.x, z: o.z });
      }
    }
    derail.simulate(v, h);
    let fastest = j < S.length ? v.V : 0;
    for (let i = 0; i < S.length; i++) {
      const o = S[i], c = v.cars[i];
      if (!o.held) {
        const s = Math.hypot(o.vx, o.vz); if (s > fastest) fastest = s;
        c.roll += Math.max(-h * ON_SIDE / TIP_TIME, Math.min(h * ON_SIDE / TIP_TIME, c.rollTo - c.roll));
        if (s > 3 && (c.spark = (c.spark || 0) - h) < 0) { c.spark = .07 + Math.random() * .1; const k = (Math.random() - .5) * c.L * .8, x = o.x - Math.sin(o.yaw) * k, z = o.z - Math.cos(o.yaw) * k;
          ctx.fx?.sparks?.(x, c.floor - .5, z, -o.vx / s, -o.vz / s, 6, 4); ctx.fx?.smoke?.(x, c.floor - .6, z, 0, .5, 0, .6, 1.6, 0x9a8f80, .3, 2.2); }
      }
      trains.carTo(c, o.x, o.z, o.yaw + c.yawOff); const [u, d] = local(o.x, o.z); c.u = u; c.d = d;
    }
    // another train that was run into stops where it is
    for (const q of v.struck) if (!q.wreck) q.v = 0;
    v.still = fastest < .15 && v.cars.every((c, i) => S[i].held || Math.abs(c.roll - c.rollTo) < .02) ? v.still + h : 0;
    if (v.still > .5) rest(v);
  }
  // at rest: a car on its flank takes the ground beside the track, as wide as the car was tall
  function rest(v) {
    v.rest = true; v.V = 0;
    for (let i = 0; i < v.cars.length; i++) {
      const c = v.cars[i], o = v.off[i]; o.vx = o.vz = o.w = 0;
      if (Math.abs(c.roll) < .9) continue;
      const s = Math.sign(c.roll) * (c.hw0 + TALL / 2), x = c.x, z = c.z; c.hw = TALL / 2;
      // (the walls only: the car is drawn from where it stands, lib and layer tip it about its edge)
      trains.carTo(c, x + Math.sin(c.turn) * s, z + Math.cos(c.turn) * s, c.turn); c.x = x; c.z = z; c.hw = c.hw0;
    }
    moved(); onRest?.(v);
  }

  function clearLine(v) {
    const r = v.r; list.splice(list.indexOf(v), 1); r.wreck = null; r.drive = null;
    for (const c of r.own) { c.wreck = null; c.roll = 0; c.hw = c.hw0; c.ghost = false; c.damage = 0; }
    bodies.clear?.(r.t); trains.home(r); moved();
  }
  function update(dt) {
    if (!list.length) return false;
    let any = false; const h = Math.min(dt, .05); clock += h;
    for (let i = 0; i < list.length; i++) { const v = list[i]; if (v.rest) continue; step(v, h / 2); if (!v.rest) step(v, h / 2); any = true; }
    if ((look += dt) > 1) { look = 0; const p = ctx.player;
      for (let i = list.length - 1; i >= 0; i--) { const v = list[i]; if (v.rest && !occupied?.(v) && !v.r.own.some(c => Math.hypot(c.x - p.x, c.z - p.z) < GONE)) { clearLine(v); any = true; } } }
    return any;
  }
  // a train of the timetable 60 m or less from a wreck on its track goes no nearer
  function near(r) {
    for (let i = 0; i < list.length; i++) for (const q of list[i].r.own) {
      if (list[i].r === r || !q.av !== !r.t.av) continue;
      for (const c of r.own) if (Math.abs(q.d - c.d) < 3 && Math.abs(q.u - c.u) < (q.L + c.L) / 2 + 60) return true;
    }
    return false;
  }
  return { list, start, update, near, clearLine };
}
