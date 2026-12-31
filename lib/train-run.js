// The trains in service: each stands at its platform with the doors open, shuts them, pulls out, goes round far away and
// comes back, brakes and opens up again. A through train comes in from the other end, one on a stub track from where it
// left. Whoever is aboard rides (lib/train-deck.js keeps them in the car's own frame) out of the station and back. At
// night part of them stay away. Each knows when it will leave and come in, for the boards (lib/train-board.js).
//
// The motion of a train is two numbers: `off` (metres along u from where it stops) and `v` (speed, signed like u). The
// timetable changes them in step(); a player would take() a train, set v and call setDoors(), and release() it.
import { at, local, ROT } from './station-plan.js';
import { LEVEL, floorAt } from './binari-plan.js';
import { trainShot } from './train-sound.js';

const FAR = 650, ACCEL = .6, VMAX = 20, DOORS = 2.2;
const RUNUP = VMAX / ACCEL + (FAR - VMAX * VMAX / (2 * ACCEL)) / VMAX;      // seconds between the platform and FAR
// where each kind goes
const TO = [
  ['Intercittà', ['Ancona', 'Lecce', 'Milano Centrale']], ['Frecciarosa 1000', ['Milano Centrale', 'Roma Termini', 'Napoli Centrale', 'Torino P. Nuova']],
  ['Frecciarosa 500', ['Roma Termini', 'Salerno', 'Milano Centrale']], ['Rokk', ['Rimini', 'Piacenza', 'Ancona', 'Modena']], ['Vivalta', ['Poggio Rusco', 'Porretta Terme', 'Ferrara']],
  ['Frecciabanca', ['Ravenna', 'Roma Termini', 'Bari Centrale']], ['Reiljet', ['München Hbf', 'Verona P. Nuova']], ['nightget', ['Wien Hbf', 'Roma Termini']],
  ['Popp', ['Ferrara', 'Prato', 'Imola', 'Parma']], ['ALn', ['Vignola', 'Portomaggiore']],
];
// which of them do not run at night
const DAY_ONLY = /1000|Vivalta|Frecciabanca|Reiljet|ALn|500/;

// how far across the tracks a train is, all along its way: it follows the rail nearest to where it was
function course(ways, d0, u0) {
  const step = 10, n = 181, table = new Float32Array(n), ix = u => Math.max(0, Math.min(n - 1, Math.round((u + 900) / step)));
  const across = u => { const out = []; for (const w of ways) for (let i = 1; i < w.length; i++) { const a = w[i - 1], b = w[i]; if ((a[0] - u) * (b[0] - u) <= 0 && a[0] !== b[0]) out.push(a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])); } return out; };
  const k0 = ix(u0); table[k0] = d0;
  for (const dir of [1, -1]) { let d = d0; for (let k = k0 + dir; k >= 0 && k < n; k += dir) { let best = d, bd = 2.6; for (const e of across(k * step - 900)) if (Math.abs(e - d) < bd) { bd = Math.abs(e - d); best = e; } table[k] = d = best; } }
  return u => { const t = Math.max(0, Math.min(n - 1.001, (u + 900) / step)), i = Math.floor(t); return table[i] + (table[i + 1] - table[i]) * (t - i); };
}

export async function trainRun(ctx, { TRAINS, cars, bodies, moved }) {
  const data = await ctx.json('rail').catch(() => null);
  const ways = (data?.ways || []).map(w => w.map(p => local(p[0], p[1])));
  const night = () => ctx.uniforms.uNight.value > .6;
  // hours of the game's clock per real second
  const rate = () => (ctx.clock?.minutesPerSecond ?? 1) / 60;
  // (ctx.clock.after knows that the clock is slower at dawn and dusk)
  const later = s => ctx.clock?.after ? ctx.clock.after(s) : (ctx.time + s * rate()) % 24;
  let seed = 977; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const runs = TRAINS.map((t, i) => {
    const own = cars.filter(c => c.t === t).sort((a, b) => a.u - b.u), mid = t.u + t.len / 2, path = t.av ? () => t.d : course(ways, t.d, mid), stub = !t.av && (t.d < 20 || mid > 250);
    for (const c of own) { c.u0 = c.u; c.d0 = t.snap ? path(c.u) : c.d; }
    const dir = stub ? (mid > 0 ? 1 : -1) : i % 2 ? 1 : -1, to = TO.find(q => t.name.includes(q[0]))?.[1] || ['Modena'];
    const r = { t, i, own, path, stub, dir, mid, off: 0, v: 0, phase: 'stop', timer: 30 + i * 23, open: 1, horn: 0, tick: 0, dwell: 90, dep: 0, arr: 0,
      rests: DAY_ONLY.test(t.name), to, n: i, dest: to[i % to.length], manual: false, said: '', holes: t.holes || null, min: -880 - t.u, max: 880 - t.u - t.len };
    for (const c of own) c.run = r;
    return r;
  });
  queueMicrotask(() => { for (const r of runs) if (r.t.snap) place(r); });
  const aboard = () => ctx.decks?.inside?.coach?.run ?? ctx.sit?.current?.seat.of?.c.run;
  function setOpen(r, k) {
    r.open = k; const shut = k < .99;
    // (a train moved by the timetable keeps its doors shut; one at the player's hands opens them wherever it stands)
    for (const c of r.own) { for (const w of c.gates || []) w.off = !shut; c.open1 = k;
      for (const a of c.sills || []) { const on = !shut && (r.off === 0 || r.manual); a.u0 = on ? a.on0 + r.off : 1e9; a.u1 = on ? a.on1 + r.off : -1e9; } }
    moved();
  }
  // one car to where it now is: its walls and whoever sits in it go with it. Far from the station (out of sight) the
  // walls are put away, or they would stand across streets that pass under the line
  function carTo(c, x, z, turn) {
    const dx = x - c.x, dz = z - c.z; c.x = x; c.z = z; c.turn = turn; const cs = Math.cos(turn), sn = Math.sin(turn), gone = !c.run.manual && Math.abs(c.run.off) > 250;
    for (let k = 0; k < 2; k++) { const list = k ? c.gates : c.walls; if (!list) continue; for (let i = 0; i < list.length; i++) { const w = list[i], l = w.local;
      ctx.geo.moveWall(w, x + l[0] * cs + l[1] * sn, z - l[0] * sn + l[1] * cs, x + l[2] * cs + l[3] * sn, z - l[2] * sn + l[3] * cs); if (!k) w.off = gone; } }
    if (c.chairs) for (const q of c.chairs) { const ox = q.x, oz = q.z; q.follow(); const cur = ctx.sit?.current; if (cur?.seat === q) { cur.to[0] += q.x - ox; cur.to[2] += q.z - oz; cur.back[0] += dx; cur.back[1] += dz; } }
  }
  // what a train takes from the ground under it (the underground trench), and the sills of its doors, go along it
  function settle(r) {
    for (const q of r.holes || []) { q.h[0] = q.a + r.off; q.h[1] = q.b + r.off; }
    if (r.manual) for (const c of r.own) for (const a of c.sills || []) if (a.u0 < 1e8) { a.u0 = a.on0 + r.off; a.u1 = a.on1 + r.off; }
    moved();
  }
  // every car, seat and hole in the ground to where the train now is, by the timetable
  function place(r) {
    for (const c of r.own) {
      c.u = c.u0 + r.off; c.d = c.d0 + r.path(c.u) - r.path(c.u0);
      const h = c.L * .35, lean = Math.atan((r.path(c.u + h) - r.path(c.u - h)) / (2 * h));
      const [x, z] = at(c.u, c.d); carTo(c, x, z, ROT + (c.flip ? Math.PI : 0) + lean);
    }
    settle(r);
  }
  // on the track in front of a moving train: thrown clear, never killed; whoever else stands there is knocked aside
  function danger(r, dt) {
    const P = ctx.player, [u, d] = local(P.x, P.z), way = Math.sign(r.v) || r.dir, nose = way > 0 ? r.t.u + r.off + r.t.len : r.t.u + r.off;
    const across = r.t.d + r.path(nose) - r.path(r.mid);
    if ((r.tick -= dt) <= 0 && Math.abs(r.v) > 2 && !r.t.av && Math.hypot(ctx.camera.position.x - at(nose, across)[0], ctx.camera.position.z - at(nose, across)[1]) < 70) {
      r.tick = .2; const [x, z] = at(nose + way * .8, across), [a, b] = at(nose + way * 2, across + 1); ctx.bus.emit('impact', { x, z, r: 1.1, vx: (a - x) * 4, vz: (b - z) * 4, mass: 40000, by: 'train' });
    }
    r.horn -= dt;
    const gap = (u - nose) * way, below = !!ctx.binari?.state.inside;
    if (aboard() === r || ctx.mode !== 'walk' || ctx.driver?.kind === 'train' || (r.t.av ? !below || ctx.binari.state.y > LEVEL.av - .5 : below || (P.floor || 0) > 1.2)) return;
    if (gap > -r.t.len && gap < 60 && Math.abs(d - (r.t.d + r.path(u) - r.path(r.mid))) < 1.75) {
      if (r.horn <= 0) { r.horn = 3; const [x, z] = at(nose, across); ctx.bus.emit('horn', { x, z, by: { t: { kind: 'bus' } } }); }
      if (gap < 1.5 && Math.abs(r.v) > .8) {
        // aside: in a pit away from the platform, in the open to the side one is already on
        const side = r.t.av ? -r.t.p : d > r.t.d ? 1 : -1, [x, z] = at(u + way * 2, r.t.d + r.path(u) - r.path(r.mid) + side * 2.6), [a, b] = at(u + way * 3, r.t.d + side * 5);
        if (r.t.av) ctx.binari.jump(u + way * 2, r.t.d + side * 2.6, ctx.binari.state.y); else ctx.placePlayer(x, z, P.yaw);
        ctx.bus.emit('impact', { x, z, r: 1, vx: (a - x) * 3, vz: (b - z) * 3, mass: 40000, by: 'train', deep: r.t.av }); ctx.audio?.play?.('crash', .5, { x, z }); }
    }
  }
  const say = (r, what) => { if (r.said !== what) { r.said = what; ctx.bus.emit('treno', { run: r, what }); } };
  const door = r => { const c = r.own[r.own.length >> 1]; if (!!c.av === !!ctx.binari?.state.inside) trainShot(ctx, 'doors', c.x, c.z, .7); };
  function leaveNow(r) {
    r.phase = 'leave'; r.wait = 25 + R() * 40; r.dwell = 60 + R() * 70; r.arr = later(2 * RUNUP + r.wait + DOORS); r.dep = later(2 * RUNUP + r.wait + 2 * DOORS + r.dwell);
    r.dest = r.to[++r.n % r.to.length]; bodies.clear?.(r.t); say(r, 'leaving');
    const c = r.own[r.own.length >> 1]; if (!!c.av === !!ctx.binari?.state.inside) trainShot(ctx, 'horn', c.x, c.z, .7, 40, 1.8);
  }
  function step(r, dt) {
    if (r.manual) return false;      // lib/train-drive.js moves it
    if (r.phase === 'stop') {
      if (aboard() === r && r.timer > 20) { r.timer = 20; r.dep = later(20 + DOORS); }
      if (r.timer < 14) say(r, 'ready');
      if ((r.timer -= dt) <= 0 && !(r.busy > 0 && r.timer > -12)) { r.phase = 'shut'; door(r); }
      return false;
    }
    if (r.phase === 'shut') { setOpen(r, Math.max(0, r.open - dt / DOORS)); if (r.open <= 0) leaveNow(r); return false; }
    if (r.phase === 'open') { setOpen(r, Math.min(1, r.open + dt / DOORS)); if (r.open >= 1) { r.phase = 'stop'; r.timer = r.dwell; r.dep = later(r.timer + DOORS); ctx.bus.emit('treno', { run: r, what: 'stopped' }); } return false; }
    if (r.phase === 'away') {
      if (r.rests && night()) { r.timer = Math.max(r.timer, 8); r.resting = true; return false; }
      if (r.resting) { r.resting = false; r.arr = later(r.timer + RUNUP); r.dep = later(r.timer + RUNUP + DOORS * 2 + r.dwell); }
      if ((r.timer -= dt) <= 0) { r.phase = 'arrive'; moved(); }
      return false;
    }
    if (r.phase === 'leave') {
      r.v = r.dir * Math.min(VMAX, Math.abs(r.v) + ACCEL * dt); r.off += r.v * dt;
      if (Math.abs(r.off) >= FAR) {
        // far enough: round it comes. With somebody aboard it simply turns back, so that nothing jumps
        const riding = aboard() === r; r.v = 0; r.off = r.dir * FAR; r.phase = 'away'; r.timer = riding ? 6 : r.wait;
        if (riding) { r.arr = later(6 + RUNUP); r.dep = later(6 + RUNUP + 2 * DOORS + r.dwell); } else if (!r.stub) r.off = -r.dir * FAR;
      }
    } else {
      const left = Math.abs(r.off), v = Math.min(VMAX, Math.sqrt(2 * ACCEL * left) + .25);
      r.v = -Math.sign(r.off) * v; r.off -= Math.sign(r.off) * Math.min(left, v * dt);
      if (left < 40 && left + Math.abs(r.v) * dt >= 40) { const c = r.own[r.own.length >> 1]; if (!!c.av === !!ctx.binari?.state.inside) trainShot(ctx, 'brake', c.x, c.z, .5); }
      if (left < 260) say(r, 'coming');
      if (r.off === 0) { r.v = 0; r.phase = 'open'; door(r); }
    }
    if (r.off !== 0 && Math.abs(r.off) < 40 && r.open) setOpen(r, 0);
    danger(r, dt);
    return true;
  }
  let last = null;
  const trains = {
    runs, carTo, settle,
    // true while any train is on the move
    update(dt) {
      // the clock set by hand: the timetable moves with it
      const jump = last === null ? 0 : ((ctx.time - last + 36) % 24) - 12; last = ctx.time;
      if (Math.abs(jump) > .15) for (const r of runs) { r.dep = (r.dep + jump + 24) % 24; r.arr = (r.arr + jump + 24) % 24; }
      const h = Math.min(dt, .05); let any = false;
      for (let i = 0; i < runs.length; i++) { const r = runs[i], off = r.off, phase = r.phase; if (!step(r, h)) continue; place(r); any = true;
        // a train of the timetable stops short of one the player has left in its way, and waits
        if (ctx.trainDrive?.blocks(r)) { r.off = off; r.phase = phase; r.v = 0; place(r); } else if (Math.abs(r.v) > .1) ctx.trainDrive?.shove(r); }
      return any; },
    // for tests: send one off now
    go(i) { const r = runs[i]; if (r.phase === 'stop') r.timer = 0; },
    // the wheel to the player: the timetable lets go of the train; set run.v (m/s, + towards +u) and use setDoors
    take(i) { const r = runs[i]; r.manual = true; r.v = 0; r.phase = 'manual'; return r; },
    setDoors(r, k) { setOpen(r, Math.max(0, Math.min(1, k))); },
    // out of everybody's sight: away to the far end of its line, to come back as the timetable has it
    home(r) { r.manual = false; r.v = 0; r.off = r.dir * FAR; r.phase = 'away'; r.timer = 4; r.resting = false; r.said = ''; r.arr = later(4 + RUNUP); r.dep = later(4 + RUNUP + 2 * DOORS + r.dwell); setOpen(r, 0); place(r); },
    // back to the timetable, from wherever it is
    release(r) { r.manual = false; r.v = 0; if (Math.abs(r.off) < .5) { r.off = 0; place(r); r.phase = 'open'; } else { r.phase = 'arrive'; if (r.open) setOpen(r, 0); } },
  };
  // the first departures; at night the ones that rest are not there to begin with
  for (const r of runs) {
    r.dep = later(r.timer + DOORS); r.arr = later(-60); r.dwell = 60 + R() * 70;
    if (r.rests && night()) { r.phase = 'away'; r.resting = true; r.timer = 8; r.open = 0; r.off = r.dir * FAR; place(r); setOpen(r, 0); }
  }
  return trains;
}
