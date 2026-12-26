// Who is on the trains: passengers in their seats (they ride), and at each stop some who get off and walk to the stairs
// and some who come up and get on. A fixed number of bodies per level, given to the cars near the camera; a passenger
// keeps the same face for as long as their car is near. They are hit and fall like anybody.
import { PeopleView, ROW } from './people-view.js';
import { P0, POSE } from './people-pose.js';
import { dress } from './people-look.js';
import { toWorld } from './train-deck.js';
import { at, local as station } from './station-plan.js';
import * as P from './binari-plan.js';
import { PLATFORMS, platformY } from './binari-surface.js';

const SEATED = [110, 50], WALKERS = 22, REACH = 55;

// ---- where one walks: from a door to the stairs and down, or along the platform. Points [u, d, height]
function platformOf(t) {
  if (t.av) { const [d0, d1] = P.AV.platforms.find(([a, b]) => t.d < a ? t.p > 0 && a - t.d < 3 : t.p < 0 && t.d - b < 3) || P.AV.platforms[0]; return { c: (d0 + d1) / 2, w: d1 - d0, u0: P.AV.u0, u1: P.AV.u1 }; }
  return [P.FIRST, ...PLATFORMS].find(p => (p.c - t.d) * t.p > 0 && Math.abs(p.c - t.d) < p.w / 2 + 2.8);
}
function route(car, lx, base) {
  const t = car.t, p = platformOf(t); if (!p) return null;
  const local = (x, z) => { const [X, Z] = toWorld(car, x, z); return station(X, Z); };
  const high = (u, d) => t.av ? base + P.LEVEL.av : platformY(u, d), floor = t.av ? base + P.LEVEL.av + .05 : car.floor;
  const [ui, di] = local(lx, car.side * (car.w.iw - .35)), [uo, dout] = local(lx, car.side * (car.w.hw + .9));
  const lane = p.c - t.p * Math.max(0, p.w / 2 - 1.2), pts = [[ui, di, floor], [uo, dout, high(uo, dout)], [uo, lane, high(uo, lane)]];
  let S = null, far = 75; for (const q of P.STAIRS) if (t.av ? q.lower === 'av' && Math.abs((q.b0 + q.b1) / 2 - p.c) < 1 : q.platform && !q.indoor && Math.abs((q.b0 + q.b1) / 2 - p.c) < .5) { const l = Math.abs((t.av ? q.a0 : q.a1) - uo); if (l < far) { far = l; S = q; } }
  if (S) {
    const dir = Math.sign(S.a1 - S.a0), mid = (S.b0 + S.b1) / 2, mouth = t.av ? S.a0 - dir * 1.4 : S.a1 + dir * 1.6, step = t.av ? S.a0 : S.a1, end = step + (t.av ? dir : -dir) * Math.abs(S.a1 - S.a0) * .6;
    const y = t.av ? base + P.LEVEL.av : high(mouth, mid), y1 = base * (t.av ? 1 : 0) + P.stairY(S, end);
    pts.push([mouth, lane, y], [mouth, mid, y], [step, mid, y], [end, mid, y1]);
  } else { const u = Math.max(p.u0 + 3, Math.min(p.u1 - 3, uo + (uo > (p.u0 + p.u1) / 2 ? -28 : 28))); pts.push([u, lane, high(u, lane)]); }
  return pts;
}

export function trainPeople(ctx, { runs, cars, base }) {
  const H = (x, z) => ctx.geo.height?.(x, z) ?? 0, night = () => ctx.uniforms.uNight.value > .6;
  let seed = 6203; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const casts = [false, true].map(av => {
    const n = SEATED[+av] + WALKERS, view = new PeopleView(ctx, n), data = view.data, stride = view.stride, layer = av ? 2 : 0;
    view.group.traverse(o => { o.layers.set(layer); if (av && o.isMesh) o.renderOrder = 815; }); view.group.visible = false;
    const actors = Array.from({ length: n }, (_, id) => {
      const q = { id, stride, row: data.subarray(id * stride, id * stride + stride) };
      dress(q, data, R, 3, 12, { plain: 1, age: 1 });
      data.set(POSE.stand, id * stride + P0); q.row[6] = .6; q.row[11] = 0;
      return { id, outfit: q.outfit, walker: id >= SEATED[+av], car: null, seat: -1, path: null, x: 0, z: 0, y: 0, yaw: 0, fade: 0, fall: 0, back: false, v: 1.35, phase: R(), wait: 0, u: 0, d: 0, board: null, shown: false };
    });
    return { av, view, actors };
  });
  const absY = (c, x, z) => c.av ? base + P.LEVEL.av + .05 : H(x, z) + c.floor;
  // the seats somebody is in
  function fill(c) { c.taken = new Set(); const share = night() ? .05 : .14; c.w.seats.forEach((s, i) => { if (R() < share && ctx.sit?.current?.seat.of?.c !== c) c.taken.add(i); }); }
  for (const c of cars) { fill(c); c.drawn = new Set(); }
  const drop = a => { if (a.car) a.car.drawn.delete(a.seat); if (a.board) { a.board.busy--; a.board = null; } a.car = null; a.seat = -1; a.path = null; a.fade = 0; a.fall = 0; };

  function seatOut(cast, cam) {
    const near = cars.filter(c => !!c.av === cast.av && !c.hidden).map(c => [c, Math.hypot(c.x - cam.x, c.z - cam.z)]).filter(q => q[1] < REACH + 15).sort((a, b) => a[1] - b[1]);
    const keep = new Set(near.filter(q => q[1] < REACH + 15).map(q => q[0]));
    for (const a of cast.actors) if (!a.walker && a.car && (!keep.has(a.car) || !a.car.taken.has(a.seat))) drop(a);
    let free = 0; const list = cast.actors;
    for (const [c, d] of near) { if (d > REACH) break; for (const i of c.taken) { if (c.drawn.has(i)) continue; while (free < list.length && (list[free].walker || list[free].car)) free++; const a = list[free]; if (!a) return; a.car = c; a.seat = i; a.fade = 1; c.drawn.add(i);
      cast.view.data.set(POSE.sit, a.id * cast.view.stride + P0); } }
  }
  // somebody to walk a route; boarding ones hold their train for a moment
  function walk(cast, car, pts, run, boarding, delay) {
    const a = cast.actors.find(q => q.walker && !q.path); if (!a) return;
    const path = boarding ? pts.slice().reverse() : pts.slice();
    a.path = path; a.done = false; a.i = 1; a.u = path[0][0]; a.d = path[0][1]; a.y = path[0][2]; a.wait = delay; a.fade = 0; a.fall = 0; a.car = car; a.seat = -1; a.v = 1.2 + R() * .5; a.of = run;
    { const [u, d] = path[1], [x, z] = at(a.u, a.d), [x1, z1] = at(u, d); a.yaw = Math.atan2(x - x1, z - z1); }
    if (boarding) { a.board = run; run.busy = (run.busy || 0) + 1; }
  }
  function exchange(cast, run, cam) {
    const mine = run.own.filter(c => c.w && Math.hypot(c.x - cam.x, c.z - cam.z) < 75); if (!mine.length) return false;
    let left = night() ? 6 : WALKERS;
    for (const c of mine) for (let k = 0; k < 2 && left > 0; k++) {
      const boarding = k === 1; if (R() < (night() ? .7 : .3)) continue;
      const door = c.w.doors[Math.floor(R() * c.w.doors.length)], pts = route(c, door, base); if (!pts) continue;
      if (!boarding) { const i = c.taken.values().next().value; if (i !== undefined) { c.taken.delete(i); c.drawn.delete(i); for (const a of cast.actors) if (!a.walker && a.car === c && a.seat === i) drop(a); } }
      walk(cast, c, pts, run, boarding, boarding ? 6 + R() * 16 : 1 + R() * 9); left--;
    }
    return true;
  }
  function knock(cast, a, dx, dz) { if (a.fall > 0) return; a.fall = 1e-3; const yaw = Math.atan2(-dx, -dz); a.back = Math.cos(yaw - a.yaw) < 0; if (a.walker) a.yaw = a.back ? yaw + Math.PI : yaw; ctx.bus?.emit('pedhit', { x: a.x, z: a.z, vx: dx, vz: dz }); }
  ctx.bus?.on('impact', e => { const speed = Math.hypot(e.vx || 0, e.vz || 0); if (speed < 2) return; const r = (e.r || 1) + .4;
    for (const cast of casts) { if (!cast.view.group.visible || !!e.deep !== cast.av) continue; for (const a of cast.actors) if (a.shown && Math.hypot(a.x - e.x, a.z - e.z) < r) knock(cast, a, e.vx, e.vz); } });
  const city = ctx.people?.punch;
  if (city) ctx.people.punch = (yaw, pitch, move) => {
    if (ctx.driver?.kind === 'walk') {
      const pl = ctx.player, fx = -Math.sin(yaw), fz = -Math.cos(yaw), feet = ctx.camera.position.y - 1.7 + H(pl.x, pl.z); let best = 1.75, who = null, where = null;
      for (const cast of casts) if (cast.view.group.visible) for (const a of cast.actors) { if (!a.shown || a.fall > 0 || Math.abs(a.y_ - feet) > 1.3) continue; const dx = a.x - pl.x, dz = a.z - pl.z, d = Math.hypot(dx, dz); if (d < best && d > .05 && (dx * fx + dz * fz) / d > .6) { best = d; who = a; where = cast; } }
      if (who) { knock(where, who, fx * 3, fz * 3); ctx.audio?.play?.('hitBody', 1, who); return true; }
    }
    return city(yaw, pitch, move);
  };

  function live(cast, a, dt) {
    const data = cast.view.data, o = a.id * cast.view.stride, pl = ctx.player;
    let want = a.path ? POSE.stand : POSE.sit, moving = 0;
    if (a.fall > 0) {
      const t = a.fall += dt; want = t < .2 ? POSE.flail : t < 3 ? (a.back ? POSE.back : POSE.front) : t < 4 ? POSE.ground : t < 4.8 ? POSE.crouch : a.path ? POSE.stand : POSE.sit;
      if (t > 5.4) a.fall = 0;
    } else if (a.path) {
      if (a.wait > 0) a.wait -= dt; else if (!a.done) {
        const [u, d, y] = a.path[a.i], du = u - a.u, dd = d - a.d, l = Math.hypot(du, dd), run = a.board && a.of.phase === 'stop' && a.of.timer < 12, speed = run ? 2.6 : a.v, m = Math.min(l, speed * dt);
        const [x, z] = at(a.u, a.d), [x1, z1] = at(u, d), inWay = pl.floor !== undefined && Math.hypot(pl.x - a.x, pl.z - a.z) < .7 && (pl.x - a.x) * (x1 - x) + (pl.z - a.z) * (z1 - z) > 0;
        if (!inWay) { if (l > 1e-3) { a.u += du / l * m; a.d += dd / l * m; a.y += (y - a.y) * (m / l); moving = speed; const want = Math.atan2(x - x1, z - z1); a.yaw += Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw)) * Math.min(1, dt * 7); }
          if (l - m < .1 && ++a.i >= a.path.length) { if (a.board) { const mine = ctx.sit?.current?.seat.of, free = a.car.w.seats.findIndex((s, i) => !a.car.taken.has(i) && !(mine?.c === a.car && mine.i === i)); if (free >= 0) a.car.taken.add(free); } a.done = true; } }
      }
      // the train they were for has gone without them
      if (a.board && a.of.phase !== 'stop' && a.of.phase !== 'open') a.done = true;
      a.fade = Math.max(0, Math.min(1, a.fade + (a.wait > 0 || a.done ? -dt * 3 : dt * 2)));
      if (a.done && a.fade <= 0) { a.done = false; drop(a); return false; }
    }
    if (a.path) { const [x, z] = at(a.u, a.d); a.x = x; a.z = z; }
    else {
      const c = a.car, s = c.w.seats[a.seat], [x, z] = toWorld(c, s.x, s.z); a.x = x; a.z = z; a.yaw = Math.atan2(-s.f * Math.cos(c.turn), s.f * Math.sin(c.turn));
    }
    const y = a.path ? (a.car.av ? a.y : H(a.x, a.z) + a.y) : absY(a.car, a.x, a.z) + a.car.w.seats[a.seat].y + .02;
    a.y_ = y;
    const C = .52 + .55 * Math.min(moving, 2.2); if (moving) a.phase = (a.phase + dt * moving / C) % 1;
    data[o] = a.x; data[o + 1] = y - H(a.x, a.z); data[o + 2] = a.z; data[o + 3] = a.yaw; data[o + 4] = a.phase; data[o + 5] = moving ? 1 : 0; data[o + 6] = C; data[o + 10] = moving > 2 ? 1 : 0; data[o + 11] = a.path ? a.fade : 1; data[o + ROW.ground] = y;
    const k = Math.min(1, dt * (a.fall > 0 ? 7 : 4)); for (let j = 0; j < 30; j++) data[o + P0 + j] += (want[j] - data[o + P0 + j]) * k;
    return true;
  }
  let tick = 0, last = 0;
  return {
    casts,
    update(dt, below) {
      const cam = ctx.camera.position; last += dt;
      for (const cast of casts) cast.view.group.visible = cast.av === below;
      const cast = casts[+below];
      if ((tick += dt) > .4) {
        tick = 0; seatOut(cast, cam);
        for (const run of runs) { if (!!run.t.av !== below) continue; if (run.phase === 'stop') { if (!run.exchanged && run.timer > 25) run.exchanged = exchange(cast, run, cam); } else run.exchanged = false;
          if (run.phase === 'away' && !run.refilled) { run.refilled = true; for (const c of run.own) if (c.w) { for (const a of cast.actors) if (a.car === c) drop(a); fill(c); c.drawn.clear(); } } else if (run.phase !== 'away') run.refilled = false; }
      }
      cast.view.begin(0, 0); let close = 0, mid = 0;
      for (const a of cast.actors) {
        a.shown = false; if (!a.car || !a.path && a.car.hidden) continue;
        const d = Math.hypot(a.x - cam.x, a.z - cam.z);
        if (!live(cast, a, Math.min(dt, .05)) || d > 75) continue;
        a.shown = true; cast.view.draw(a.id, a.outfit, d < 8 && close < 10 ? (close++, 0) : d < 26 && mid < 30 ? (mid++, 1) : 2, false);
      }
      cast.view.end(true);
    },
  };
}
