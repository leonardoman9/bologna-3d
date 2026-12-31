// Driving the trains of Bologna Centrale. At either end of any of them E takes the controls: the timetable lets go
// (lib/train-run.js), the train moves over the real tracks (lib/rail-graph.js), A and D set the next switch, the track's
// end stops it dead and so does another train. Left alone it brakes, waits until nobody can see it and goes back to
// its timetable.
//
// A driven train is a stretch of line (a Route) and the distance `pos` of its western end along it: every car stands on
// two bogies on that line, so it bends through curves and switches. r.v is m/s, positive towards +u, as for the rest.
import { railGraph, Route } from './rail-graph.js';
import { trainCab, endLamps, wayRibbon, CAB_EYE } from './train-cab.js';
import { trainSound, trainShot } from './train-sound.js';
import { toWorld, toLocal } from './train-deck.js';
import { LIVERY } from './trains.js';
import { at, local, PLATFORM } from './station-plan.js';
import { followCam } from './follow-cam.js';
import { PLATFORMS } from './binari-surface.js';
import { edge0, mid } from './binari-plan.js';
import { trainWrecks } from './train-wreck.js';
import { trainMarks } from './train-marks.js';
import { BLAST_OVER, BROKEN_OVER, BUS_MASS, CURVE_OVER, CURVE_WARN, HARD_BRAKE, OFF_THE_END, TRAM_MASS, meet, together } from './train-impact.js';
import { LEVEL, AV as STATION_AV } from './binari-plan.js';

const AVF = LEVEL.av + .05, FAST = 44, BACK = 14, DOORS = 2.2, MARGIN = 1;
const approach = (v, to, up, down) => v < to ? Math.min(to, v + up) : Math.max(to, v - down);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// distance between two segments on the ground
function pointSeg(px, pz, ax, az, bx, bz) { const ex = bx - ax, ez = bz - az, f = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(px - ax - ex * f, pz - az - ez * f); }
function segSeg(ax, az, bx, bz, cx, cz, dx, dz) {
  const side = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  if (side(ax, az, bx, bz, cx, cz) * side(ax, az, bx, bz, dx, dz) < 0 && side(cx, cz, dx, dz, ax, az) * side(cx, cz, dx, dz, bx, bz) < 0) return 0;
  return Math.min(pointSeg(ax, az, cx, cz, dx, dz), pointSeg(bx, bz, cx, cz, dx, dz), pointSeg(cx, cz, ax, az, bx, bz), pointSeg(dx, dz, ax, az, bx, bz));
}
const gapBetween = (a, b) => {
  const ha = a.L / 2 - a.hw, hb = b.L / 2 - b.hw, ax = Math.cos(a.turn) * ha, az = -Math.sin(a.turn) * ha, bx = Math.cos(b.turn) * hb, bz = -Math.sin(b.turn) * hb;
  return segSeg(a.x - ax, a.z - az, a.x + ax, a.z + az, b.x - bx, b.z - bz, b.x + bx, b.z + bz) - a.hw - b.hw + .1;
};

export async function trainDrive(ctx, { trains, cars, bodies, deck, root, deep, base, moved }) {
  const data = await ctx.json('rail').catch(() => null); if (!data) return { update: () => false, blocks: () => false, shove() {}, get run() { return null; } };
  const G = railGraph(data), { geo } = ctx, H = (x, z) => geo.height?.(x, z) ?? 0;
  for (const c of cars) c.hw = LIVERY[c.liv].w / 2;
  const [ox0, oz0] = at(0, 0), [ox1, oz1] = at(1, 0), UX = ox1 - ox0, UZ = oz1 - oz0;      // +u in the world
  const list = [], A = { x: 0, z: 0 }, B = { x: 0, z: 0 }, input = { y: 0, brake: false }, sound = trainSound(ctx);
  let mine = null;
  const shake = { k: 0, t: 0 };

  // ---- where along the line each car stands
  function lay(st, c, a = A, b = B) { const sc = st.pos + c.u0 - st.r.t.u, h = c.L * .35; st.route.point(sc - h, a); st.route.point(sc + h, b); }
  function place(st) {
    const fade = Math.max(0, 1 - st.travel / 40), r = st.r;
    for (let i = 0; i < r.own.length; i++) {
      const c = r.own[i]; lay(st, c);
      const x = (A.x + B.x) / 2 + c.slipX * fade, z = (A.z + B.z) / 2 + c.slipZ * fade;
      trains.carTo(c, x, z, Math.atan2(A.z - B.z, B.x - A.x) + (c.flip ? Math.PI : 0));
      const dx = x - ox0, dz = z - oz0; c.u = dx * UX + dz * UZ; c.d = dx * UZ - dz * UX;
    }
    r.off = st.pos - st.pos0; trains.settle(r);
  }
  // the next node of a way that is not yet decided, seen 40 m on, to follow the course the timetable takes
  function toCourse(r, p, n) {
    const c = G.ahead(p, n); if (c.length < 2) return c[0] ?? -1;
    let best = c[0], bd = 1e9;
    for (const m of c) { let a = n, b = m; for (let i = 0; i < 12 && Math.hypot(G.X[b] - G.X[n], G.Z[b] - G.Z[n]) < 40; i++) { const q = G.next(a, b, 0); if (q < 0) break; a = b; b = q; }
      const [u, d] = local(G.X[b], G.Z[b]), e = Math.abs(d - r.path(u)); if (e < bd) { bd = e; best = m; } }
    return best;
  }
  function prepare(r) {
    const mid = r.own[r.own.length >> 1], q = G.nearest(mid.x, mid.z, !!r.t.av); if (!q) return null;
    let { a, b, f } = q; if ((G.X[b] - G.X[a]) * UX + (G.Z[b] - G.Z[a]) * UZ < 0) { [a, b] = [b, a]; f = 1 - f; }
    const route = new Route(G, a, b), pos = f * route.end - (mid.u0 - r.t.u), len = r.t.len;
    for (const front of [true, false]) {
      const want = () => front ? pos + len + MARGIN + 1 - route.end : route.start - (pos - MARGIN - 1);
      while (want() > 0) { const n = route.id.length, last = route.id[front ? n - 1 : 0], before = route.id[front ? n - 2 : 1], m = toCourse(r, before, last); if (m < 0) break; route.add(m, front); }
      if (want() > 0) route.stretch(front, want());      // the track of the data ends under the standing train
    }
    const st = { r, route, pos, pos0: pos - r.off, travel: 0, end: 1, choice: 0, power: 0, brake: 0, reverse: false, held: 0, doors: r.open > .5 ? 1 : 0, lights: true, first: true, why: '' };
    for (const c of r.own) { lay(st, c); c.slipX = c.x - (A.x + B.x) / 2; c.slipZ = c.z - (A.z + B.z) / 2; }
    return r.drive = st;
  }

  // ---- other trains: how close the nearest car of another one is (negative: into it)
  let met = null;      // (the train clearance() found closest)
  function clearance(r, onlyDriven) {
    let worst = 1e9; met = null;
    for (let i = 0; i < cars.length; i++) {
      const q = cars[i], o = q.run; if (o === r || !q.av !== !r.t.av || o.phase === 'away' || onlyDriven && !o.manual) continue;
      for (let j = 0; j < r.own.length; j++) { const c = r.own[j], far = (c.L + q.L) / 2 + 2; if (c.x - q.x > far || q.x - c.x > far || c.z - q.z > far || q.z - c.z > far) continue; const g = gapBetween(c, q); if (g < worst) { worst = g; met = o; } }
    }
    return worst;
  }

  // ---- what a train meets (lib/train-impact.js)
  const massOf = r => { let m = 0; for (const c of r.own) m += c.mass; return m; };
  // off the rails (lib/train-wreck.js), at its speed or at `speed`; a train of the timetable is taken from it first
  const wrecks = trainWrecks({ ctx, trains, cars, bodies, lay, reach, local, at, gapBetween, moved, onRest: v => escaped(v), occupied: v => jolt.v === v });
  function hold(r) {
    if (r.drive) return r.drive; const st = prepare(r); if (!st) return null;
    const v = r.v; trains.take(r.i); r.v = v; st.doors = r.open > .5 ? 1 : 0; bodies.clear?.(r.t); list.push(st); place(st); return st;
  }
  function wreck(r, why, { speed = r.v, struck = null, push = null, tip = false } = {}) {
    if (r.wreck || r.phase === 'away' && !r.manual) return null;
    const was = r.v, st = hold(r); if (!st) return null;
    const i = list.indexOf(st); if (i >= 0) list.splice(i, 1);
    st.power = st.brake = 0; const v = wrecks.start(st, { why, speed, struck, push, tip }); if (v) jolted(v, was * v.dir);
    if (mine === st) { st.first = false; st.why = why; view.idle = 0; horn(false); }
    shake.k = Math.max(shake.k, .5);
    return v;
  }
  // it runs into something on the road of m kg at `closing` m/s: what that takes off it, and whether it holds the rails
  function hit(r, m, closing, kind) {
    const q = meet(massOf(r), m, closing, kind);
    if (q.derail) { wreck(r, 'Urto'); return true; }
    if (r.drive) r.v *= q.keep;      // (a train of the timetable has all the time in the world to make it up)
    return false;
  }
  // another train on the same track: slow, the two go on together and the brakes of the one struck see to the rest
  function couple(st, other) {
    const r = st.r, closing = Math.abs(r.v - other.v);
    const v = together(massOf(r), r.v, massOf(other), other.v);
    if (meet(massOf(r), massOf(other), closing, 'rail').derail) {      // both leave: the one struck from the car that took the blow
      let car = other.own[0], best = 1e9; for (const q of other.own) for (const c of r.own) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < best) { best = d; car = q; } }
      wreck(r, 'Urto con un altro treno', { speed: v || r.v * .5 }); if (!wreck(other, 'Urto con un altro treno', { speed: v || r.v * .5, struck: car })) other.v = 0;
      return;
    }
    const o = other.phase !== 'away' && hold(other);
    if (!o) return stop(st, 'Urto con un altro treno', closing);
    if (closing > .6) { ctx.audio?.play?.('crash', Math.min(1, closing / 6), { x: other.own[0].x, z: other.own[0].z }); shake.k = Math.max(shake.k, Math.min(.45, closing * .08)); }
    r.v = v; other.v = v;
  }

  // ---- whoever and whatever stands where a moving car now is, is pushed aside
  const nearby = [];
  function shove(r) {
    const P = ctx.player, speed = Math.abs(r.v), aboard = deck.inside?.coach?.run === r || mine?.r === r || ctx.sit?.current?.seat.of?.c.run === r, below = !!ctx.binari?.state.inside;
    for (let i = 0; i < r.own.length; i++) {
      const c = r.own[i], cs = Math.cos(c.turn), sn = Math.sin(c.turn), far = c.L / 2 + 5;
      if (!aboard && ctx.mode === 'walk' && (c.av ? below && Math.abs(ctx.binari.state.y - AVF) < 2.4 : !below && (P.floor || 0) < 3) && Math.abs(P.x - c.x) < far && Math.abs(P.z - c.z) < far) {
        const [x, z] = toLocal(c, P.x, P.z);
        if (Math.abs(x) < c.L / 2 + .25 && Math.abs(z) < c.hw + .3) {
          const side = c.av ? c.side : Math.sign(z) || 1,      // (underground: to the platform)
             [X, Z] = toWorld(c, x, side * (c.hw + .8));
          if (c.av) { const [u, d] = local(X, Z); ctx.binari.jump(u, d, ctx.binari.state.y); }
          else { const [fx, fz] = geo.free(X, Z, .3) ? [X, Z] : geo.nearestFree(X, Z, .3); ctx.placePlayer(fx, fz, P.yaw); }
          if (speed > 1.5) { ctx.audio?.play?.('thud', Math.min(1, speed / 8), { x: X, z: Z }); shake.k = Math.max(shake.k, .15); }
        }
      }
      if (c.av || Math.abs(c.x - P.x) > 400 || Math.abs(c.z - P.z) > 400) continue;
      for (const m of ctx.movers.near(c.x, c.z, c.L / 2 + 5, nearby)) {
        if (m.kind === 'ped' || m.ref?.deep || (geo.roadFloor?.(m.x, m.z) || 0) > 1.7) continue;
        const [x, z] = toLocal(c, m.x, m.z); if (Math.abs(x) > c.L / 2 + m.hl * .5 || Math.abs(z) > c.hw + m.hw + .2) continue;
        const bus = m.kind === 'bus' || m.kind === 'tram';
        let o = m.ref === 'player' ? ctx.traffic?.driving.v : m.ref; if (o?.slot) o = ctx.traffic.wake(o); if (!bus && (!o?.t || o.bus)) continue;
        const side = Math.sign(z) || 1,      // once per blow: the closing speed is its own, or how fast the other comes at the flank
          first = !(performance.now() - m.trainAt < 1000),
          closing = Math.max(speed, -(sn * (m.vx || 0) + cs * (m.vz || 0)) * side);
        m.trainAt = performance.now();
        if (bus) {
          if (first && !hit(r, m.kind === 'tram' ? TRAM_MASS : BUS_MASS, closing, m.kind === 'tram' ? 'rail' : 'heavy') && speed > 1) ctx.audio?.play?.('crash', Math.min(1, speed / 8), { x: m.x, z: m.z });
          if (first && m.kind === 'tram') ctx.transit?.derail?.(m.ref, m.x, m.z, sn * side, cs * side, closing);
          continue;
        }
        if (first) hit(r, o.t.mass, closing);
        const push = side * (c.hw + m.hw + .4) - z, away = side * (2.5 + speed * .35), X = sn * away + cs * r.v * .4, Z = cs * away - sn * r.v * .4;
        o.x += sn * push; o.z += cs * push; o.m.x = o.x; o.m.z = o.z; ctx.movers.update(o.m);
        if (m.ref === 'player') { o.vx = X; o.vz = Z; } else ctx.traffic.knock(o, X, Z, side * .8);
        if (speed > 1) ctx.audio?.play?.('crash', Math.min(1, speed / 10), { x: o.x, z: o.z });
      }
    }
  }
  // people in the way are thrown clear by the game's own blow, a few times a second from the leading end
  let knockT = 0;
  function sweep(st, dt) {
    const r = st.r; if (Math.abs(r.v) < 1.2 || (knockT -= dt) > 0) return; knockT = .15;
    const dir = Math.sign(r.v), nose = dir > 0 ? st.pos + r.t.len : st.pos; st.route.point(nose, A); st.route.point(nose - dir * 2, B);
    const dx = (A.x - B.x) / 2, dz = (A.z - B.z) / 2;
    ctx.bus.emit('impact', { x: A.x + dx * .8, z: A.z + dz * .8, r: 1.6, vx: dx * r.v * dir * .7 - dz * 3, vz: dz * r.v * dir * .7 + dx * 3, mass: 40000, by: 'train', deep: !!r.t.av });
  }

  // ---- the line: grown where the train goes, forgotten where it has left
  // which way to take at a switch, for travel towards dir: left and right are as the driver sees them
  const choiceFor = (st, dir) => dir === st.end ? st.choice : -st.choice;
  // how far the western end may go towards dir before the track ends
  function reach(st, dir, to) {
    const R = st.route, len = st.r.t.len;
    for (;;) {
      if (dir > 0 ? R.end >= to + len + MARGIN : R.start <= to - MARGIN) return to;
      const n = R.id.length, last = R.id[dir > 0 ? n - 1 : 0], before = R.id[dir > 0 ? n - 2 : 1], fork = last >= 0 && before >= 0 && G.ahead(before, last).length > 1;
      if (!R.grow(dir > 0, choiceFor(st, dir))) return dir > 0 ? R.end - len - MARGIN : R.start + MARGIN;
      if (fork) { st.choice = 0; ahead.tick = 0; }      // taken: the next one starts straight
    }
  }

  // ---- one train for one frame; true if it moved
  function step(st, dt) {
    const r = st.r, driving = st === mine; if (r.wreck) return false;
    if (st.doors !== r.open) trains.setDoors(r, st.doors > r.open ? Math.min(1, r.open + dt / DOORS) : Math.max(0, r.open - dt / DOORS));
    let v = r.v * st.end;      // towards where the cab looks
    let power = 0, brake = 0, emergency = false;
    if (!driving) brake = 1;
    else {
      const y = input.y; emergency = input.brake;
      if (Math.abs(v) < .05) { if (!y) st.reverse = true; st.held = y < -.05 ? st.held + dt : 0; if (st.held > .9) st.reverse = true; }
      if (y > .05) { if (v > -.05) power = y; else brake = y; }
      else if (y < -.05) { if (v > .05) brake = -y; else if (st.reverse || v < -.05) power = y; else brake = 1; }
      if (Math.abs(v) > .5) st.reverse = false;
      // leaving with the doors open shuts them first: no traction until they are shut
      if (power) st.doors = 0;
      if (r.open > .01) power = 0;
      if (emergency) power = 0;
    }
    st.power = approach(st.power, Math.abs(power), dt * .6, dt * 1.6); st.brake = approach(st.brake, emergency ? 1.7 : brake * 1.05, dt * (emergency ? 3.5 : .9), dt * 2);
    const top = v > .01 || v > -.01 && power > 0 ? FAST : BACK, sign = power ? Math.sign(power) : Math.sign(v);
    v += sign * st.power * Math.min(.85, 20 / Math.max(1, Math.abs(v))) * Math.max(0, 1 - (Math.abs(v) / top) ** 4) * dt;
    const drag = (st.brake + .02 + .0003 * v * v) * dt; v = Math.abs(v) <= drag && !(power && st.power > .06) ? 0 : v - Math.sign(v) * Math.min(Math.abs(v), drag);
    r.v = v * st.end; if (!r.v) return false;
    if (track(st, dt)) return true; if (!r.v) return false;
    const dir = Math.sign(r.v), was = st.pos, choice = st.choice;
    let to = reach(st, dir, was + r.v * dt), ended = false;
    if (dir > 0 ? to < was + r.v * dt : to > was + r.v * dt) { ended = true; if ((to - was) * dir < 0) to = was; }
    st.pos = to; st.travel += Math.abs(to - was); if (to !== was) place(st);
    const gap = clearance(r, false);
    if (gap < 0) {
      st.pos = was; place(st); const before = clearance(r, false);
      if (gap < before - 1e-5) { const other = met; if (other) couple(st, other); else stop(st, 'Urto con un altro treno', Math.abs(r.v)); st.choice = choice; return false; }
      st.pos = to; place(st);      // already touching, and moving away
    }
    st.route.trim(st.pos - MARGIN - 1, st.pos + r.t.len + MARGIN + 1);
    shove(r); sweep(st, dt);
    if (ended) { if (Math.abs(r.v) > OFF_THE_END) wreck(r, 'Fine del binario'); else stop(st, 'Fine del binario', Math.abs(r.v)); }
    return true;
  }
  function stop(st, why, speed) {
    const r = st.r; r.v = 0; st.power = 0; st.why = why;
    if (speed > .6) { trainShot(ctx, 'bump', ctx.player.x, ctx.player.z, .9); shake.k = Math.max(shake.k, Math.min(.45, speed * .04)); ctx.audio?.play?.('crash', Math.min(1, speed / 12), { x: ctx.player.x, z: ctx.player.z }); }
  }

  // a blast against its flank: on the move it goes off the rails; standing, a second one on the same car tips that car
  ctx.bus.on?.('impact', e => {
    if (e.by !== 'explosion') return; const [u, d] = local(e.x, e.z); marks.blast(e.x, e.z, !!e.deep);
    for (const r of trains.runs) {
      if (r.wreck || r.phase === 'away' && !r.manual || !!r.t.av !== !!e.deep) continue;
      for (const c of r.own) {
        if (Math.abs(u - c.u) > c.L / 2 + .5 || Math.abs(d - c.d) > c.hw + 3) continue;
        const [ax, az] = at(c.u, c.d), [bx, bz] = at(u, d), n = Math.hypot(ax - bx, az - bz) || 1, push = [(ax - bx) / n * 7, (az - bz) / n * 7];
        if (Math.abs(r.v) > BLAST_OVER) wreck(r, 'Scoppio', { struck: c, push });
        else { const now = performance.now(); if (now - c.blasted < 3000 && now - c.blasted > 50) wreck(r, 'Scoppio', { struck: c, push, tip: true, speed: 0 }); else if (!(now - c.blasted <= 50)) c.blasted = now; }
        break;
      }
    }
  });

  // ---- what the track itself does to a train: rails broken ahead, and a bend taken too fast by hand
  const marks = trainMarks({ ctx, G, root, deep, local });
  const Q0 = { x: 0, z: 0 }, Q1 = { x: 0, z: 0 }, Q2 = { x: 0, z: 0 };
  const branches = id => id >= 0 && G.adj[id].length > 2;
  // m/s² sideways at the leading end; 0 across a switch, whose drawing has corners no train would feel
  function swerve(st, s, v) {
    const R = st.route;
    for (let i = 0; i < R.id.length; i++) if (R.s[i] > s - 30 && R.s[i] < s + 30 && (branches(R.id[i]) || R.id[i] < 0)) return 0;
    R.point(s - 25, Q0); R.point(s, Q1); R.point(s + 25, Q2);
    const a = Math.hypot(Q1.x - Q0.x, Q1.z - Q0.z), b = Math.hypot(Q2.x - Q1.x, Q2.z - Q1.z), c = Math.hypot(Q0.x - Q2.x, Q0.z - Q2.z), area = Math.abs((Q1.x - Q0.x) * (Q2.z - Q0.z) - (Q1.z - Q0.z) * (Q2.x - Q0.x));
    return area < 1e-6 ? 0 : v * v * 2 * area / (a * b * c);
  }
  // true: it left the rails on this stretch
  function track(st, dt) {
    const r = st.r, v = Math.abs(r.v), dir = Math.sign(r.v), nose = dir > 0 ? st.pos + r.t.len : st.pos;
    if (st === mine) {
      const a = v > 12 ? swerve(st, nose - dir * 25, v) : 0;
      if (a > CURVE_WARN) {
        st.why = 'Troppo veloce in curva'; if ((st.squeal = (st.squeal || 0) - dt) < 0) { st.squeal = .12; st.route.point(nose - dir * 6, Q1); ctx.fx?.sparks?.(Q1.x, r.own[0].floor - .6, Q1.z, 0, 0, 5, 3); }
      }
      if (a > CURVE_OVER) { if ((st.over = (st.over || 0) + dt) > .5) {      // out of the bend: away from the chord
          const ox = Q1.x - (Q0.x + Q2.x) / 2, oz = Q1.z - (Q0.z + Q2.z) / 2, n = Math.hypot(ox, oz) || 1; st.over = 0;
          return !!wreck(r, 'Curva troppo veloce', { push: [ox / n * 7, oz / n * 7] }); } } else st.over = 0;
    }
    const d = marks.ahead(st, nose, dir, Math.min(600, v * v / (2 * 1.2) + 30));
    if (d === Infinity) { st.broken = false; return false; }
    // seen for the first time: is there room to stop? Out of everybody's sight it always stops
    if (!st.broken) { const c = r.own[0], cam = ctx.camera.position; st.broken = v * v / (2 * HARD_BRAKE) <= d - 2 || Math.hypot(c.x - cam.x, c.z - cam.z) > 600 ? 'stop' : 'over'; }
    if (st.broken === 'over' && d <= 2) { if (v > BROKEN_OVER) return !!wreck(r, 'Binario rotto'); st.broken = 'stop'; }
    if (st.broken === 'stop') {
      const most = Math.sqrt(2 * HARD_BRAKE * Math.max(0, d - 8)); if (v > most) { r.v = dir * most; st.power = 0; st.why = 'Binario interrotto'; }
    }
    return false;
  }

  // ---- the controls
  let cab = null, cabAv = null, lamps = null, ribbon = null, lights = null;
  const hud = makeHud(ctx, key => press(key));
  const view = { yaw: 0, pitch: 0, last: null, lastPitch: 0, idle: 0, eye: { x: 0, z: 0 } };
  const endCar = (r, end) => r.own[end > 0 ? r.own.length - 1 : 0];
  const outward = (c, end) => end * (c.flip ? -1 : 1);      // the local x of the car that looks past the end of the train

  function take(r, end = 1) {
    if (mine || r.wreck || r.phase === 'away' && !r.manual) return false;
    if (endCar(r, end).kind === 'coach') end = -end;      // (no cab at that end: the locomotive is at the other)
    let st = r.drive;
    if (!st) { if (Math.abs(r.v) > .1) return false; st = prepare(r); if (!st) return false; trains.take(r.i); st.doors = r.open > .5 ? 1 : 0; bodies.clear?.(r.t); list.push(st); place(st); }
    st.end = end; st.choice = 0; st.reverse = true; st.first = true; mine = st;
    deck.board(endCar(r, end), 0, 0); ctx.driver = api; view.yaw = view.pitch = 0; view.last = null; input.y = 0; input.brake = false;
    hud.show(true); ctx.audio?.play?.('door', .6, { x: ctx.player.x, z: ctx.player.z }); moved();
    return true;
  }
  function quit() {
    for (const q of [cab, cabAv]) if (q) q.group.visible = false;
    if (mine) for (const c of mine.r.own) c.ghost = false;
    mine = null; ribbon?.hide(); hud.show(false); sound.horn(false); sound.stop(); input.y = 0; input.brake = false;
    const cam = ctx.camera; cam.fov = cam.aspect < .8 ? 75 : 62; cam.updateProjectionMatrix(); if (lamps) show(lamps, false); if (lights) for (const l of lights) l.on = false; moved();
  }
  // E: back into the carriage behind if one can (doors open, or on the move), else down beside the cab
  function exit() {
    const st = mine; if (!st || st.r.wreck) return; const r = st.r, c = endCar(r, st.end), o = outward(c, st.end), moving = Math.abs(r.v) > .3;
    if (moving && !c.walkable) return;      // (this cab only lets one down at a stand)
    const yaw = ctx.player.yaw; quit(); ctx.driver = null;
    if (c.walkable && (moving || r.open > .99)) { deck.board(c, o * ((o > 0 ? c.w.xmax : -c.w.xmin) - .7), 0); return; }
    let [X, Z] = toWorld(c, o * (c.L / 2 - 4), c.side * (c.hw + 1.1));
    if (c.av) { let [u, d] = local(X, Z); u = Math.max(-258, Math.min(90, u)); d = r.t.d + r.t.p * 2.5; ctx.binari?.resume(u, d, LEVEL.av); return; }
    if (!geo.free(X, Z, .35)) { const [x, z] = toWorld(c, o * (c.L / 2 - 4), -c.side * (c.hw + 1.1)); [X, Z] = geo.free(x, z, .35) ? [x, z] : geo.nearestFree(X, Z, .35); }
    ctx.placePlayer(X, Z, yaw); ctx.look?.(yaw, 0);
  }
  const api = {
    kind: 'train', deck: true, seated: true,
    key: code => { if (code === 'KeyE') exit(); },
    // taken away by something else (a jump on the map)
    leave() { const av = mine?.r.t.av; quit(); ctx.driver = null; if (av) ctx.binari?.leave(); },
    update(dt, q) {
      if (!mine) { ctx.driver = null; return; }
      input.y = q.y; input.brake = q.brake; camera(dt, q);
    },
  };

  let hornOn = false, hornNext = 0;
  function horn(on) {
    if (on === hornOn) return; hornOn = on; sound.horn(on); if (on) hornNext = 0;
  }
  function press(k) {
    const st = mine; if (!st) return;
    if (k === 'KeyA' || k === 'ArrowLeft') st.choice = Math.max(-1, st.choice - 1);
    else if (k === 'KeyD' || k === 'ArrowRight') st.choice = Math.min(1, st.choice + 1);
    else if (k === 'KeyV') { st.first = !st.first; view.yaw = view.pitch = 0; moved(); }
    else if (k === 'KeyL') st.lights = !st.lights;
    else if (k === 'KeyH') return horn(true);      // (the button on a phone; the key is below)
    else if (k === 'KeyO') { if (Math.abs(st.r.v) <= .05) { st.doors = st.doors ? 0 : 1; trainShot(ctx, 'doors', ctx.player.x, ctx.player.z, .7); } }
    else return;
    ahead.tick = 0;
  }
  const typing = t => !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || ctx.paused || ctx.frozen || ctx.mode !== 'walk') return;
    if (ctx.driver === api) { if (e.code === 'KeyH') { horn(true); e.preventDefault(); } else if (!e.repeat) press(e.code); return; }
    // E at a cab: ahead of the room one is walking in (the carriage, the underground station), which has E too
    if (e.code !== 'KeyE' || e.repeat || ctx.carry?.holding) return;
    const a = offer(); if (!a) return; e.preventDefault(); e.stopImmediatePropagation(); a.run();
  }, true);
  addEventListener('keyup', e => { if (e.code === 'KeyH') horn(false); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => horn(false));
  addEventListener('blur', () => horn(false));

  // the cab within reach, from the platform or from inside the train
  function offer() {
    if (mine || ctx.mode !== 'walk' || ctx.driver && ctx.driver.kind !== 'walk') return null;
    const P = ctx.player, below = !!ctx.binari?.state.inside; let best = null, bd = 1e9, side = 0;
    for (const r of trains.runs) {
      if (r.wreck || r.phase === 'away' && !r.manual || Math.abs(r.v) > .3 || !!r.t.av !== below || (below ? Math.abs(ctx.binari.state.y - AVF) > 1.4 : (P.floor || 0) > 3)) continue;
      for (let end = -1; end <= 1; end += 2) {
        const c = endCar(r, end); if (c.kind === 'coach' || Math.abs(P.x - c.x) > c.L || Math.abs(P.z - c.z) > c.L) continue;
        const [x, z] = toLocal(c, P.x, P.z), o = outward(c, end), out = x * o, inner = c.walkable ? (o > 0 ? c.w.xmax : -c.w.xmin) - 1.8 : c.L / 2 - 6, d = Math.abs(c.L / 2 - out);
        if (out > inner && out < c.L / 2 + 3 && Math.abs(z) < c.hw + 2.6 && d < bd) { bd = d; best = r; side = end; }
      }
    }
    return best && { label: 'Guida il treno', dist: .6, run: () => take(best, side) };
  }
  ctx.actions.push(offer);

  // ---- what the outside camera may not go into
  const inside = (q, x, z, m) => { const [u, w] = toLocal(q, x, z); return Math.abs(u) < q.L / 2 + m && Math.abs(w) < q.hw + m; };
  const otherTrain = (x, y, z, floor) => { if (y > floor + 4.6) return false; for (const r of trains.runs) if (r !== mine?.r && !!r.t.av === !!mine?.r.t.av) for (const q of r.own) if (Math.abs(q.x - x) < q.L && Math.abs(q.z - z) < q.L && inside(q, x, z, .3)) return true; return false; };
  // the shelters of the platforms have a roof (platform 1 the station's own, the others as lib/binari-surface.js builds
  // them): under it or not at all
  const roofed = (u, d, y) => {
    if (u > PLATFORM.u0 && u < PLATFORM.u1 && d > PLATFORM.d0 && d < PLATFORM.d1) return y > PLATFORM.roof - .35;
    if (y > 3.8 && y < 5.2) for (const p of PLATFORMS) { const c0 = p.u0 + (p.u1 - p.u0) * .04, c1 = p.u1 - (p.u1 - p.u0) * .04; if (u > c0 && u < c1 && Math.abs(d - mid(p, u)) < mid(p, u) - edge0(p, u) - .5) return true; }
    return false;
  };
  const sheltered = (x, y, z) => { const [u, d] = local(x, z); return roofed(u, d, y) || otherTrain(x, y, z, 0); };
  // under the ground: within the walls of the high speed station; in the running tunnels beyond it, along one's own track
  const vault = () => AVF + STATION_AV.h - .5;
  const caged = (x, y, z) => { const [u, d] = local(x, z);
    if (u > STATION_AV.u0 && u < STATION_AV.u1) { if (d < STATION_AV.pits[0][0] + .4 || d > STATION_AV.pits.at(-1)[1] - .4) return true; }
    else if (view.car && Math.abs(d - local(view.car.x, view.car.z)[1]) > 3) return true;
    return otherTrain(x, y, z, AVF); };

  // ---- what the driver sees
  function camera(dt, q) {
    const st = mine, r = st.r, c = endCar(r, st.end), o = outward(c, st.end), cam = ctx.camera, av = c.av;
    if (r.wreck) st.first = false;
    if (view.last === null) { view.last = q.yaw; view.lastPitch = q.pitch; }
    const my = wrap(q.yaw - view.last), mp = q.pitch - view.lastPitch; view.last = q.yaw; view.lastPitch = q.pitch;
    view.idle = Math.abs(my) + Math.abs(mp) > .0008 ? 0 : view.idle + dt;
    view.yaw = wrap(view.yaw + my); view.pitch = Math.max(-.7, Math.min(.8, view.pitch + mp));
    if (!st.first && view.idle > 2.5 && Math.abs(r.v) > 2) { const k = Math.min(1, dt * 1.5); view.yaw -= view.yaw * k; view.pitch -= view.pitch * k; }
    const hx = Math.cos(c.turn) * o, hz = -Math.sin(c.turn) * o, heading = Math.atan2(-hx, -hz);
    shake.k *= Math.exp(-5 * dt); shake.t += dt;
    const jx = Math.sin(shake.t * 67) * shake.k * .25, jy = Math.sin(shake.t * 53 + 1) * shake.k * .25, sway = Math.min(1, Math.abs(r.v) / 20) * (Math.sin(shake.t * 7.3) + Math.sin(shake.t * 11.9)) * .002;
    const back = Math.max(1.9, Math.min(4, c.nose * .5 + 1.8)), [ex, ez] = toWorld(c, o * (c.L / 2 - back), 0);
    // (the eye no lower than a standing driver over the rail of a low double-decker)
    const eye = av ? c.floor + CAB_EYE : Math.max(c.floor + CAB_EYE, 2.75), lift = av ? base - H(ex, ez) : 0;
    const P = ctx.player; P.x = ex; P.z = ez; P.yaw = heading; P.floor = av ? AVF : c.floor; P.lift = 0; P.speed = Math.abs(r.v);
    const mesh = av ? cabAv ||= add(trainCab(base, true), deep) : cab ||= add(trainCab(base, false), root);
    mesh.group.visible = st.first; if (c.ghost !== st.first) { c.ghost = st.first; moved(); }
    if (st.first) {
      mesh.group.position.set(ex, eye - CAB_EYE, ez); mesh.group.rotation.y = heading;
      mesh.lit.color.setScalar(av ? .95 : 1 - .42 * ctx.uniforms.uNight.value);      // at night the ceiling lamp of the cab is on
      mesh.set(st, ahead);
      cam.position.set(ex, lift + eye + jy * .3, ez); cam.rotation.set(view.pitch - .14 + jy * .3, heading + view.yaw + jx * .3, sway, 'YXZ');
      api.near = .08;
    } else {
      // behind the car one sits in, one car away, never inside a wall, a shelter, a vault or another train (lib/follow-cam.js)
      const o2 = view.aim ||= {}, F = view.follow ||= {}, yaw = heading + view.yaw, p = Math.max(-1.2, Math.min(.05, -.25 + view.pitch)), d = c.L / 2 + 6 + Math.abs(r.v) * .1;
      const floor = av ? AVF : 0;
      o2.x = c.x; o2.z = c.z; o2.y0 = floor + 2.4; o2.y1 = floor + Math.max(2.4, 3.5 - Math.sin(p) * d); o2.yaw = yaw; o2.dist = d; o2.dt = Math.min(dt, .1); o2.deep = !!av;
      o2.blocked = av ? caged : sheltered; o2.ceil = av ? vault : null; view.car = c;
      followCam(geo, F, o2);
      // over the roofs of one's own carriages, not through them
      let y = F.y; for (const q of r.own) if (q !== c && inside(q, F.x, F.z, .4)) y = Math.max(y, floor + 4.8);
      if (av) { y = Math.min(y, vault()); cam.position.set(F.x, base - H(F.x, F.z) + y, F.z); }
      else { const roof = geo.ceiling?.(F.x, F.z); if (Number.isFinite(roof)) y = Math.min(y, roof - .35); cam.position.set(F.x, y + (geo.roadFloor?.(F.x, F.z) || 0), F.z); }
      cam.rotation.set(p - Math.atan2(F.lift * .8, Math.max(4, F.d)) + jy, yaw + jx, 0, 'YXZ'); api.near = undefined;
    }
    const fov = (cam.aspect < .8 ? 75 : 62) + (st.first ? 5 : 0); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (cam.near !== (api.near ?? .2)) { cam.near = api.near ?? .2; cam.updateProjectionMatrix(); }
  }
  const add = (q, to) => { to.add(q.group); return q; };

  // ---- lamps at the two ends of the train being driven
  const show = (l, on) => { for (const q of l) q.group.visible = on; };
  function lighting(st) {
    const r = st.r, av = !!r.t.av;
    if (lamps && lamps.av !== av) { for (const q of lamps) q.group.removeFromParent(); lamps = null; }
    if (!lamps) { lamps = [add(endLamps(base, av, true), av ? deep : root), add(endLamps(base, av, false), av ? deep : root)]; lamps.av = av; }
    show(lamps, st.lights);
    lights ||= ctx.lights ? [ctx.lights.add({ x: 0, y: 1.2, z: 0, color: '#fff0c8', intensity: 3, radius: 46, spread: .55, on: false }), ctx.lights.add({ x: 0, y: 1.4, z: 0, color: '#ff3020', intensity: 1.2, radius: 7, on: false })] : null;
    for (let i = 0; i < 2; i++) {
      const end = i ? -st.end : st.end, c = endCar(r, end), o = outward(c, end), [x, z] = toWorld(c, o * (c.L / 2 + .06), 0), y = c.av ? AVF + 1 : 1.05, yaw = Math.atan2(-Math.cos(c.turn) * o, Math.sin(c.turn) * o);
      // from the seat the lamps of the near end are not seen, only their light on the track
      const seen = !(st.first && !i); lamps[i].group.children[0].visible = lamps[i].group.children[1].visible = seen;
      lamps[i].group.position.set(x, y, z); lamps[i].group.rotation.y = yaw; lamps[i].halo.opacity = av ? .9 : .25 + .75 * ctx.uniforms.uNight.value;
      const L = lights?.[i]; if (L) { L.on = st.lights && !av; L.x = x - Math.sin(yaw) * .6; L.y = y + .2; L.z = z - Math.cos(yaw) * .6; L.yaw = yaw; }
    }
  }

  // ---- the next switch and the end of the track, ahead of where the train is going
  const ahead = { tick: 0, fork: -1, ways: 0, taken: 0, end: -1 };
  function look(st) {
    const r = st.r, dir = r.v ? Math.sign(r.v) : st.end, R = st.route, n = R.id.length, nose = dir > 0 ? st.pos + r.t.len : st.pos;
    let a = R.id[dir > 0 ? n - 2 : 1], b = R.id[dir > 0 ? n - 1 : 0], dist = (dir > 0 ? R.end - nose : nose - R.start), past = 0;
    ahead.fork = ahead.end = -1; ahead.ways = 0;
    ribbon ||= (() => { const q = wayRibbon(); root.add(q.mesh); return q; })(); ribbon.begin();
    R.point(nose, A); let px = A.x, pz = A.z, k = dir > 0 ? 0 : n - 1;
    // the line already under the nose
    for (let i = 0; i < n; i++) { k = dir > 0 ? i : n - 1 - i; if ((R.s[k] - nose) * dir <= 0) continue; ribbon.add(px, pz, R.x[k], R.z[k]); px = R.x[k]; pz = R.z[k]; }
    while (b >= 0 && a >= 0 && dist < 600) {
      const c = G.ahead(a, b); if (!c.length) { ahead.end = Math.max(0, dist); break; }
      let m = c[0];
      if (c.length > 1) { const way = choiceFor(st, dir), mineWay = ahead.fork < 0 ? way : 0, i = mineWay < 0 ? 0 : mineWay > 0 ? c.length - 1 : c.straight; m = c[i]; if (ahead.fork < 0) { ahead.fork = Math.max(0, dist); ahead.ways = c.length; ahead.taken = dir === st.end ? i : c.length - 1 - i; } }
      const l = Math.hypot(G.X[m] - G.X[b], G.Z[m] - G.Z[b]);
      if (ahead.fork < 0 || past < 55) { ribbon.add(px, pz, G.X[m], G.Z[m]); px = G.X[m]; pz = G.Z[m]; if (ahead.fork >= 0) past += l; }
      dist += l; a = b; b = m;
    }
    if (ahead.fork >= 0 && ahead.fork < 350 && !r.t.av) ribbon.end(); else ribbon.hide();
  }

  // ---- the player in a train that leaves its rails: hurt by how hard the car one is in changes speed, never killed,
  // and left beside it once it lies still
  const jolt = { v: null, car: null, vx: 0, vz: 0, t: 0, worst: 0, wait: 0 };
  const boarded = () => mine?.r.wreck ? endCar(mine.r, mine.end) : deck.inside?.coach?.run.wreck ? deck.inside.coach : ctx.sit?.current?.seat.of?.c.run.wreck ? ctx.sit.current.seat.of.c : null;
  function shaken(dt) {
    if (!jolt.v) return;
    const o = jolt.v.off[jolt.v.cars.indexOf(jolt.car)];
    if ((jolt.t += dt) >= .25 || jolt.v.rest) { jolt.worst = Math.max(jolt.worst, Math.hypot(o.vx - jolt.vx, o.vz - jolt.vz)); jolt.vx = o.vx; jolt.vz = o.vz; jolt.t = 0; shake.k = Math.max(shake.k, Math.min(.45, Math.hypot(o.vx, o.vz) * .03)); }
    if (jolt.v.rest && (jolt.wait += dt) > 1.2) thrown();
  }
  function jolted(v, speed) {
    const c = boarded(); if (!c || c.wreck !== v) return;
    const o = v.off[v.cars.indexOf(c)], fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw);
    Object.assign(jolt, { v, car: c, vx: fx * speed, vz: fz * speed, t: 0, worst: 0, wait: 0 });
  }
  function thrown() {
    const { v, car: c } = jolt, worst = Math.max(jolt.worst, Math.abs(c.roll) > 1 ? 6 : 0); jolt.v = null;      // (going over on one’s side is a fall too)
    if (boarded() !== c) return;      // (already out by their own door)
    if (ctx.sit?.current?.seat.of?.c === c) ctx.sit.stand();
    if (mine?.r === v.r) { quit(); ctx.driver = null; } else if (deck.inside?.coach === c) ctx.driver?.leave?.();
    // out on the high side
    const side = -(Math.sign(c.roll) || c.side), sx = Math.sin(c.turn) * side, sz = Math.cos(c.turn) * side;
    let X = c.x + sx * (c.hw + 1.3), Z = c.z + sz * (c.hw + 1.3);
    if (c.av) { const [u, d] = local(X, Z); ctx.binari?.resume(Math.max(-258, Math.min(90, u)), c.t.d + c.t.p * 2.5, LEVEL.av); }
    else { if (!geo.free(X, Z, .35)) [X, Z] = geo.nearestFree(X, Z, .35); ctx.placePlayer(X, Z, Math.atan2(sx, sz)); }
    const amount = worst < 3 ? 0 : worst < 10 ? .2 : .45;
    if (amount) ctx.hurt?.hit(Math.max(0, Math.min(amount, (ctx.hurt.health ?? 1) - .2)), sx, sz, worst < 10 ? .55 : .9);
  }
  // once it lies still those aboard get out and hurry away (in the open; underground they are lost to sight)
  function escaped(v) {
    const people = ctx.transit?.people, c0 = v.cars[0]; ctx.people?.panic?.(c0.x, c0.z, 30, 8);
    if (!people || c0.av) return;
    let n = 14;
    for (const c of v.cars) {
      if (c.kind === 'loco' || Math.hypot(c.x - ctx.player.x, c.z - ctx.player.z) > 200) continue;
      const side = -(Math.sign(c.roll) || c.side), sx = Math.sin(c.turn) * side, sz = Math.cos(c.turn) * side;
      for (let i = 0; i < 2 && n > 0; i++, n--) {
        const k = (Math.random() - .5) * c.L * .7, x = c.x + Math.cos(c.turn) * k + sx * (c.hw + .7), z = c.z - Math.sin(c.turn) * k + sz * (c.hw + .7);
        const f = people.add(x, z, Math.atan2(sx, sz)); if (!f) return;
        const far = 12 + Math.random() * 18, along = (Math.random() - .5) * 14;
        f.busy = true; people.go(f, x + sx * far + sz * along, z + sz * far - sx * along, 2.6 + Math.random(), 'out', q => people.drop(q));
      }
    }
  }

  // ---- per frame
  let slow = 0, seen = 0;
  function update(dt) {
    if (ctx.mode !== 'walk') { sound.stop(); horn(false); return false; }
    const h = Math.min(dt, .05); let any = false; sound.around(h);
    for (let i = 0; i < list.length; i++) { const st = list[i]; if (step(st, h)) any = true; }
    if (wrecks.update(dt)) any = true;
    // a train of the timetable running towards broken rails is taken from it, to brake (or not) like any other
    if (marks.list.length) for (let i = 0; i < trains.runs.length; i++) { const r = trains.runs[i]; if (!r.drive && !r.wreck && Math.abs(r.v) > .5 && marks.onCourse(r) < r.v * r.v / 2 + 40) hold(r); }
    marks.update(dt);
    shaken(h);
    if (mine?.r.wreck) { sound.update(h, 0, 0, 0, false); hud.set(mine, ahead); }      // nothing left to drive: one watches
    else if (mine) {
      const st = mine;
      lighting(st); sound.update(h, st.r.v, st.power, st.brake, st.first);
      if (hornOn && (hornNext -= dt) <= 0) { hornNext = 1.2; ctx.bus.emit('horn', { x: ctx.player.x, z: ctx.player.z, by: 'player' }); }
      if ((ahead.tick -= dt) <= 0) { ahead.tick = .2; look(st); }
      hud.set(st, ahead);
    }
    if ((slow += dt) > .3) { slow = 0; underBridge(); }
    if ((seen += dt) > 1) { seen = 0; returning(); }
    return any;
  }
  // a train under one of the road bridges must not stop whoever is up on it: its walls are flat, at any height
  const up = (x, z) => (geo.roadFloor?.(x, z) || 0) > 1.7;
  function underBridge() {
    const on = up(ctx.player.x, ctx.player.z);
    for (let i = 0; i < cars.length; i++) { const c = cars[i]; if (!c.walls?.length) continue; const off = on && Math.hypot(c.x - ctx.player.x, c.z - ctx.player.z) < 60 && up(c.x, c.z); if (off === !!c.lifted) continue; c.lifted = off; for (const w of c.walls) w.off = off; }
  }
  // left behind and out of everybody's sight, a train goes back to its timetable
  function returning() {
    const cam = ctx.camera.position, below = !!ctx.binari?.state.inside, P = ctx.player;
    for (let i = list.length - 1; i >= 0; i--) {
      const st = list[i], r = st.r; if (st === mine || r.v || deck.inside?.coach?.run === r || ctx.sit?.current?.seat.of?.c.run === r) continue;
      if (!(r.t.av && !below) && r.own.some(c => Math.hypot(c.x - cam.x, c.z - cam.z) < 320 || Math.hypot(c.x - P.x, c.z - P.z) < 320)) continue;
      list.splice(i, 1); r.drive = null; for (const c of r.own) c.ghost = false; trains.home(r);
    }
  }

  return {
    update, shove, take, exit, clearance,
    blocks: r => wrecks.near(r) || marks.onCourse(r) < 12 || (list.length || wrecks.list.length ? clearance(r, true) < 0 : false), wreck, wrecks, marks,
    get run() { return mine?.r ?? null; }, get state() { return mine; }, get held() { return list; }, ahead, graph: G, offer,
  };
}

// ---- the speed and what the driver must know, the keys, and buttons on a phone
function makeHud(ctx, press) {
  const style = document.createElement('style'); style.textContent = `
#traindrive { position: fixed; right: calc(18px + env(safe-area-inset-right)); bottom: calc(112px + env(safe-area-inset-bottom)); z-index: 2; text-align: right; color: #fff8ee; text-shadow: 0 1px 6px #000a; pointer-events: none; }
@media (max-width: 640px) { #traindrive { bottom: auto; top: calc(72px + env(safe-area-inset-top)); } }
#traindrive[hidden], #trainkeys[hidden], #trainpad[hidden], .training #keys, .training #hint, .training #act { display: none; }
#traindrive b { display: block; font-size: 58px; line-height: .95; font-weight: 500; font-variant-numeric: tabular-nums; } #traindrive span { font-size: 15px; }
#traindrive p { margin: 6px 0 0; font-size: 14px; } #traindrive p[hidden] { display: none; } #traindrive .warn { color: #ffb08a; }
#traindrive .way i { font-style: normal; display: inline-block; margin-left: 4px; padding: 3px 8px; border-radius: 6px; background: #0007; } #traindrive .way i.on { background: #35e07a; color: #10231a; text-shadow: none; }
#trainkeys { position: fixed; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); margin: 0; padding: 5px 12px; border-radius: 7px; background: #2b1d16b3; color: #fff8ee; font-size: 13px; width: max-content; max-width: calc(94vw / var(--ui, 1)); box-sizing: border-box; text-align: center; pointer-events: none; transition: opacity .6s; } #trainkeys b { margin: 0 4px 0 12px; } #trainkeys b:first-child { margin-left: 0; } #ui:not(.playing) #trainkeys { bottom: calc(78px + env(safe-area-inset-bottom)); }
#trainpad { position: fixed; right: 18px; bottom: max(var(--corner, 0px), calc(190px + env(safe-area-inset-bottom))); z-index: 3; display: flex; flex-wrap: wrap; justify-content: flex-end; max-width: 220px; gap: 8px; }
#trainpad button { background: #f6ecddd9; min-width: 68px; min-height: 44px; box-shadow: 0 2px 12px #2b1d1640; user-select: none; -webkit-user-select: none; }`;
  document.head.append(style);
  // (layers/controls.js fills #ui after this layer: these go in the first time they are wanted)
  let ui = null;
  const box = document.createElement('div'), keys = document.createElement('p'), pad = document.createElement('div');
  box.id = 'traindrive'; box.hidden = true; box.innerHTML = '<b>0</b><span>km/h</span><p></p><p class="way" hidden></p><p class="warn" hidden></p>';
  const [num, , line, way, warn] = box.children;
  keys.id = 'trainkeys'; keys.hidden = true; keys.innerHTML = '<b>W</b>vai <b>S</b>frena, retro <b>Spazio</b>frenata rapida <b>A</b>/<b>D</b>scambio <b>O</b>porte <b>L</b>fari <b>H</b>fischio <b>V</b>visuale <b>E</b>scendi';
  pad.id = 'trainpad'; pad.hidden = true; pad.innerHTML = [['KeyE', 'Scendi'], ['KeyV', 'Visuale'], ['KeyO', 'Porte'], ['KeyL', 'Fari'], ['KeyH', 'Fischio'], ['KeyA', '◀ Scambio'], ['KeyD', 'Scambio ▶']].map(([k, t]) => `<button data-k="${k}">${t}</button>`).join('');
  pad.addEventListener('pointerdown', e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; e.stopPropagation(); if (k === 'KeyE') ctx.driver?.key?.('KeyE'); else press(k); });
  let shown = -1, text = '', forks = '', alarm = '', fade = 0;
  return {
    show(on) { if (!ui) (ui = document.getElementById('ui')).append(box, keys, pad); box.hidden = !on; keys.hidden = !on || ctx.touch && !ctx.padInput?.active; pad.hidden = !on || !ctx.touch; ui.classList.toggle('training', on); document.body.classList.toggle('train-keys', on && !(ctx.touch && !ctx.padInput?.active)); shown = -1; text = forks = alarm = '·'; fade = on ? performance.now() + 16000 : 0; keys.style.opacity = 1; },
    set(st, ahead) {
      const r = st.r, n = Math.round(Math.abs(r.v) * 3.6); if (n !== shown) num.textContent = shown = n;
      if (fade && performance.now() > fade) { fade = 0; keys.style.opacity = 0; document.body.classList.remove('train-keys'); }
      const t = `${r.v * st.end < -.05 ? '▼ Retromarcia · ' : ''}${r.open > .01 ? 'Porte aperte' : 'Porte chiuse'} · fari ${st.lights ? 'accesi' : 'spenti'}`; if (t !== text) line.textContent = text = t;
      const metres = Math.round(ahead.fork / 10) * 10, f = ahead.fork >= 0 && ahead.fork < 350 ? `${metres}:${ahead.ways}:${ahead.taken}` : '';
      if (f !== forks) { forks = f; way.hidden = !f; if (f) way.innerHTML = `Scambio tra ${metres} m ` + Array.from({ length: ahead.ways }, (_, i) => `<i class="${i === ahead.taken ? 'on' : ''}">${i === 0 ? '◀ sinistra' : i === ahead.ways - 1 ? 'destra ▶' : '▲ dritto'}</i>`).join(''); }
      const a = st.why && !r.v ? st.why : ahead.end >= 0 && ahead.end < 250 ? `Fine del binario tra ${Math.round(ahead.end / 5) * 5} m` : '';
      if (a !== alarm) warn.textContent = alarm = a, warn.hidden = !a;
      if (r.v) st.why = '';
    },
  };
}
