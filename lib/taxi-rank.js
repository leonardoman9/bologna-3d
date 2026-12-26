// The taxi ranks of Bologna Centrale, alive: one on the Kiss&Ride lane under the tracks, one on the west side of piazza
// delle Medaglie d'Oro. A driver sits in every car; the first of the queue takes a passer-by aboard and leaves, the
// others move up, a new one comes in from where nobody is looking. They are the game's own vehicles: they can be hit,
// burnt and taken (then the driver is put out).
import { TAXI_WHITE } from './vehicles.js';
import { T, ON } from './vehicles.js';
import * as P from './binari-plan.js';

const STEP = 7.4, yawTo = (dx, dz) => Math.atan2(-dx, -dz);
// pts: the way through, [u, d]; `head`: where the first of the queue waits (metres along the way)
const RANKS = [
  { id: 'sotto', deep: true, n: 10, head: [22, 126.4], speed: 3.5,
    pts: [[-330, 132], [-215, 132], [-180, 126.4], [22, 126.4], [34, 128.5], [44, 132], [68, 141], [94, 145.5], [110, 147.5], [124, 149], [137, 153.5]] },
  { id: 'piazzale', deep: false, n: 4, head: [-23, -52], speed: 4,      // OpenStreetMap 149899452 and 447736853
    pts: [[55, -68], [61, -19], [53, -11], [-7, -10], [-19, -15], [-23, -24], [-23, -76]] },
];

function way(pts) {
  const q = pts.map(p => P.at(p[0], p[1])), S = [0]; for (let i = 1; i < q.length; i++) S.push(S[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const len = S[S.length - 1];
  return { len, at(s, o) { let i = 1; while (i < q.length - 1 && s > S[i]) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1), a = q[i - 1], b = q[i]; o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; return o; },
    near([u, d]) { const [x, z] = P.at(u, d), o = [0, 0]; let best = 0, bd = 1e9; for (let s = 0; s <= len; s += .5) { this.at(s, o); const e = (o[0] - x) ** 2 + (o[1] - z) ** 2; if (e < bd) { bd = e; best = s; } } return best; } };
}

export function taxiRank(ctx, crowd) {
  const A = [0, 0], B = [0, 0], near = [];
  const ranks = RANKS.map((r, i) => { const w = way(r.pts); return { ...r, w, head: w.near(r.head), mid: P.at(r.head[0] - (r.deep ? 30 : 0), r.head[1] + (r.deep ? 0 : 12)), queue: [], gone: [], filled: false, t: 6 + i * 5, arrive: 0, fare: null }; });
  let serial = 0;
  const driven = v => ctx.traffic.driving?.v === v;
  // still the car we put there, doing what we left it doing
  const held = v => v.mode === 0 && !v.burnt && !v.dead && ctx.traffic.dropped.includes(v);
  const place = (k, dt) => {
    const v = k.v, w = k.w; w.at(k.s, A); const x = A[0], z = A[1];
    w.at(Math.max(0, k.s - 2.5), A); w.at(Math.min(w.len, k.s + 2.5), B); const yaw = yawTo(B[0] - A[0], B[1] - A[1]), turn = Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw)), moved = Math.hypot(x - v.x, z - v.z);
    v.vx = dt ? (x - v.x) / dt : 0; v.vz = dt ? (z - v.z) / dt : 0; v.v = Math.hypot(v.vx, v.vz); v.spin = ((v.spin || 0) + moved / v.t.wr) % 6283.185;
    if (moved > .02) v.steer = Math.max(-.55, Math.min(.55, Math.atan(turn / moved * v.t.wb)));
    v.x = x; v.z = z; v.yaw = yaw; ctx.traffic.sync(v);
  };
  const spawn = (r, s) => {
    const t = ctx.traffic, i = serial++; r.w.at(s, A); r.w.at(Math.min(r.w.len, s + 2), B);
    const v = t.make(i % 3 ? T.saloon : T.estate, A[0], A[1], yawTo(B[0] - A[0], B[1] - A[1]), (i * .137) % 1);
    v.taxi = true; v.col = TAXI_WHITE; t.dress(v); v.deep = r.deep || undefined; v.mode = 0; v.keepParkedBike = true; v.look = i * 4 + 2; v.flags = ON.DRIVER | ON.TAXI;
    t.reg(v, true); t.drop(v, true); t.sync(v);
    return { v, w: r.w, s };
  };
  const remove = v => { ctx.traffic.reg(v, false); ctx.traffic.drop(v, false); };
  // metres of clear road ahead of the nose, up to 8: the queue, the player and whoever is crossing
  const clear = k => {
    const v = k.v, w = k.w, walker = ctx.mode === 'walk' && !ctx.driver;
    ctx.movers.near(v.x, v.z, v.hl + 16, near);
    for (let gap = 0; gap < 8; gap += .7) {
      w.at(Math.min(w.len, k.s + v.hl + gap), A); const x = A[0], z = A[1];
      if (walker && (ctx.player.x - x) ** 2 + (ctx.player.z - z) ** 2 < (v.hw + .6) ** 2) return gap;
      for (const m of near) if (m !== v.m) {
        if (m.kind === 'ped') { if (!v.deep && (m.x - x) ** 2 + (m.z - z) ** 2 < (v.hw + .5) ** 2) return gap; continue; }
        if (!!m.veh?.deep !== !!v.deep) continue;
        const dx = x - m.x, dz = z - m.z, along = dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw), side = dx * Math.cos(m.yaw) - dz * Math.sin(m.yaw);
        if (Math.abs(along) < m.hl + .3 && Math.abs(side) < m.hw + .5) return gap;
      }
    }
    return 8;
  };
  const advance = (k, to, speed, dt) => {
    if (k.s >= to - .02) { if (k.v.v) { k.v.v = k.v.vx = k.v.vz = 0; ctx.traffic.sync(k.v); } return true; }
    const step = Math.min(to - k.s, speed * Math.max(0, Math.min(1, (clear(k) - .7) / 4)) * Math.min(1, .25 + (to - k.s) / 5) * dt);
    if (step > 1e-4) { k.s += step; place(k, dt); } else if (k.v.v) { k.v.v = k.v.vx = k.v.vz = 0; ctx.traffic.sync(k.v); }
    return false;
  };
  // the passenger's side, rear door
  const door = v => [v.x + Math.cos(v.yaw) * (v.hw + .55) + Math.sin(v.yaw) * .5, v.z - Math.sin(v.yaw) * (v.hw + .55) + Math.cos(v.yaw) * .5];
  const call = (r, v) => {
    const [x, z] = door(v);
    if (r.deep) { const [u, d] = P.local(x, z); return crowd.fare(u, d); }
    const h = crowd.borrow(x, z); if (!h) return null;
    const f = { done: false, gone: false, h, drop() { if (h.alive) h.release(); } };
    h.walkTo(x, z).then(() => { if (h.alive && Math.hypot(h.x - x, h.z - z) < 1.6) { f.done = true; h.show(false); h.remove(); } else f.gone = true; });
    return f;
  };
  // the driver is put out when the player takes the car below (in the street lib/driving.js does it)
  const taken = k => { if (k.v.deep && driven(k.v)) { const [u, d] = P.local(k.v.x - Math.cos(k.v.yaw) * (k.v.hw + .8), k.v.z + Math.sin(k.v.yaw) * (k.v.hw + .8)); crowd.throwOut(u, d); } };
  const dropFare = r => { r.fare?.drop(); r.fare = null; };

  function step(r, dt) {
    const f = ctx.focus, dist = Math.hypot(r.mid[0] - f.x, r.mid[1] - f.z);
    if (!r.filled) { if (dist > 420 || !ctx.tiles.ready(r.mid[0], r.mid[1])) return; r.filled = true; for (let i = 0; i < r.n; i++) r.queue.push(spawn(r, r.head - i * STEP)); return; }
    if (dist > 600) { for (const k of [...r.queue, ...r.gone]) if (held(k.v)) remove(k.v); r.queue.length = r.gone.length = 0; dropFare(r); r.filled = false; return; }
    for (let i = r.queue.length - 1; i >= 0; i--) if (!held(r.queue[i].v)) { if (!i) dropFare(r); taken(r.queue[i]); r.queue.splice(i, 1); }
    for (let i = 0; i < r.queue.length; i++) advance(r.queue[i], r.head - i * STEP, r.speed, dt);
    const first = r.queue[0];
    if (first && first.s >= r.head - .1) {
      if (first.boarding !== undefined) { if ((first.boarding -= dt) <= 0) { r.gone.push(r.queue.shift()); r.t = 9 + Math.random() * 18; } }
      else if (r.fare) {
        if (r.fare.done) { r.fare = null; first.v.look = first.v.look - first.v.look % 4 + 1; first.boarding = 1.6; }      // somebody is in the back now
        else if (r.fare.gone || (r.late += dt) > 30) { dropFare(r); r.t = 4; }
      } else if (dist < 150 && (r.t -= dt) <= 0) { r.fare = call(r, first.v); r.late = 0; if (!r.fare) r.t = 3; }
    }
    // those leaving drive to the end of the rank's way and join the traffic there
    for (let i = r.gone.length - 1; i >= 0; i--) {
      const k = r.gone[i], v = k.v;
      if (!held(v)) { taken(k); r.gone.splice(i, 1); continue; }
      if (!advance(k, r.w.len, r.speed + 2, dt)) continue;
      const t = ctx.traffic;
      if (!k.stay) { const deep = v.deep; t.drop(v, false); v.deep = undefined; v.v = 3; t.cars.push(v); v.lost = false; t.rejoin(v);
        if (!v.lost) { v.keepParkedBike = false; r.gone.splice(i, 1); continue; }
        t.cars.splice(t.cars.indexOf(v), 1); t.drop(v, true); v.deep = deep; v.driver = undefined; v.lost = false; k.stay = true; }
      if (!t.seen(v.x, v.z)) { remove(v); r.gone.splice(i, 1); }
    }
    // a new one comes in where nobody can see it appear
    if (r.queue.length < r.n && (r.arrive -= dt) <= 0) {
      r.arrive = 2; r.w.at(0, A); ctx.movers.near(A[0], A[1], 7, near);
      if (!near.some(m => m.kind !== 'ped') && (Math.hypot(A[0] - f.x, A[1] - f.z) > 160 || !ctx.traffic.seen(A[0], A[1]))) r.queue.push(spawn(r, 0));
    }
  }
  return {
    ranks,
    update(dt) { if (!ctx.traffic) return; const h = Math.min(dt, .05); for (const r of ranks) step(r, h); },
  };
}
