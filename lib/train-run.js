// The trains move: each stands at its platform with the doors open, shuts them, pulls out, goes round far away and
// comes back, brakes and opens up again. A through train comes in from the other end, one on a stub track from where it
// left. Whoever is aboard rides (lib/train-deck.js keeps them in the coach's own frame) out of the station and back.
// The ones under ground stand still.
import { at, local, ROT } from './station-plan.js';

const FAR = 650, ACCEL = .6, VMAX = 20, DOORS = 2.2;

// how far across the tracks a train is, all along its way: it follows the rail nearest to where it was
function course(ways, d0, u0) {
  const step = 10, n = 181, table = new Float32Array(n), ix = u => Math.max(0, Math.min(n - 1, Math.round((u + 900) / step)));
  const across = u => { const out = []; for (const w of ways) for (let i = 1; i < w.length; i++) { const a = w[i - 1], b = w[i]; if ((a[0] - u) * (b[0] - u) <= 0 && a[0] !== b[0]) out.push(a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])); } return out; };
  const k0 = ix(u0); table[k0] = d0;
  for (const dir of [1, -1]) { let d = d0; for (let k = k0 + dir; k >= 0 && k < n; k += dir) { let best = d, bd = 2.6; for (const e of across(k * step - 900)) if (Math.abs(e - d) < bd) { bd = Math.abs(e - d); best = e; } table[k] = d = best; } }
  return u => { const t = Math.max(0, Math.min(n - 1.001, (u + 900) / step)), i = Math.floor(t); return table[i] + (table[i + 1] - table[i]) * (t - i); };
}

export async function trainRun(ctx, { TRAINS, cars, seats, people, bodies }) {
  const data = await ctx.json('rail').catch(() => null);
  const ways = (data?.ways || []).map(w => w.map(p => local(p[0], p[1])));
  const runs = TRAINS.filter(t => !t.av).map((t, i) => {
    const own = cars.filter(c => c.t === t), mid = t.u + t.len / 2, path = course(ways, t.d, mid), stub = t.d < 20 || mid > 250;
    for (const c of own) { c.u0 = c.u; c.d0 = c.d; }
    const dir = stub ? (mid > 0 ? 1 : -1) : i % 2 ? 1 : -1;
    return { t, own, path, stub, dir, mid, off: 0, v: 0, phase: 'stop', timer: 30 + i * 23, open: 1, horn: 0 };
  });
  const aboard = () => ctx.decks?.inside?.coach.c.t ?? ctx.sit?.current?.seat.of?.c.t;
  const setOpen = (r, k) => {
    r.open = k; const shut = k < .99;
    for (const c of r.own) { for (const w of c.gates || []) w.off = !shut || r.off !== 0; for (const w of c.walls || []) w.off = r.off !== 0; c.open1 = k;
      if (c.deck) c.deck.shut = shut; for (const q of c.sliding || []) { q.mesh.position.x = q.dx * k; q.mesh.position.z = q.dz * k; } }
  };
  // every car, seat and passenger to where the train now is
  function place(r) {
    for (const c of r.own) {
      c.u = c.u0 + r.off; c.d = c.d0 + r.path(c.u) - r.path(c.u0);
      const h = c.L * .35, lean = Math.atan((r.path(c.u + h) - r.path(c.u - h)) / (2 * h)); c.turn = ROT + (c.flip ? Math.PI : 0) + lean;
      const [x, z] = at(c.u, c.d); c.x = x; c.z = z; const y = c.m.elements[13]; c.m.makeRotationY(c.turn).setPosition(x, y, z);
      if (c.group) { c.group.position.x = x; c.group.position.z = z; c.group.rotation.y = c.turn; }
      for (const p of c.plates || []) { const [a, b] = at(c.u + p.du, c.d + p.dd); p.mesh.position.x = a; p.mesh.position.z = b; }
    }
    for (const q of seats) if (q.of?.c.t === r.t) { const [x, z] = at(q.of.c.u + q.of.du, q.of.c.d + q.of.dd), dx = x - q.x, dz = z - q.z; q.x = x; q.z = z;
      const cur = ctx.sit?.current; if (cur?.seat === q) { cur.to[0] += dx; cur.to[2] += dz; cur.back[0] += dx; cur.back[1] += dz; } }
    for (const q of people) if (q.of?.c.t === r.t) { const [x, z] = at(q.of.c.u + q.of.du, q.of.c.d + q.of.dd); q.x = x; q.z = z; if (q.h?.alive) q.h.set(x, z, q.yaw, q.lift); }
  }
  // on the track in front of a moving train: thrown clear, never killed
  function danger(r, dt) {
    const P = ctx.player, [u, d] = local(P.x, P.z);
    r.horn -= dt;
    const ahead = r.dir * (r.phase === 'arrive' && r.stub ? -1 : 1), nose = ahead > 0 ? r.t.u + r.off + r.t.len : r.t.u + r.off, gap = (u - nose) * ahead;
    if (aboard() === r.t || ctx.mode !== 'walk' || (P.floor || 0) > 1.2 || ctx.binari?.state.inside) return;
    if (gap > -r.t.len && gap < 60 && Math.abs(d - (r.t.d + r.path(u) - r.path(r.mid))) < 1.75) {
      if (r.horn <= 0) { r.horn = 3; ctx.bus.emit('horn', { x: at(nose, r.t.d)[0], z: at(nose, r.t.d)[1], by: { t: { kind: 'bus' } } }); }
      if (gap < 1.5 && r.v > .8) { const side = d > r.t.d ? 1 : -1, [x, z] = at(u + ahead * 2, r.t.d + r.path(u) - r.path(r.mid) + side * 2.6), [a, b] = at(u + ahead * 3, r.t.d + side * 5);
        ctx.placePlayer(x, z, P.yaw); ctx.bus.emit('impact', { x, z, r: 1, vx: (a - x) * 3, vz: (b - z) * 3, mass: 40000 }); ctx.audio?.play?.('crash', .5, { x, z }); }
    }
  }
  function step(r, dt) {
    if (r.phase === 'stop') { if (aboard() === r.t) r.timer = Math.min(r.timer, 20); if ((r.timer -= dt) <= 0) r.phase = 'shut'; return false; }
    if (r.phase === 'shut') { setOpen(r, Math.max(0, r.open - dt / DOORS)); if (r.open <= 0) { r.phase = 'leave'; bodies.clear?.(r.t); } return false; }
    if (r.phase === 'open') { setOpen(r, Math.min(1, r.open + dt / DOORS)); if (r.open >= 1) { r.phase = 'stop'; r.timer = 60 + Math.random() * 70; } return false; }
    if (r.phase === 'away') { if ((r.timer -= dt) > 0) return false; r.phase = 'arrive'; return false; }
    if (r.phase === 'leave') {
      r.v = Math.min(VMAX, r.v + ACCEL * dt); r.off += r.dir * r.v * dt;
      if (Math.abs(r.off) >= FAR) {
        // far enough: round it comes. With somebody aboard it simply turns back, so that nothing jumps
        r.v = 0; r.off = r.dir * FAR; r.phase = 'away'; const riding = aboard() === r.t; r.timer = riding ? 6 : 25 + Math.random() * 40;
        if (!r.stub && !riding) { r.off = -r.dir * FAR; }
      }
    } else {
      const left = Math.abs(r.off); r.v = Math.min(VMAX, Math.sqrt(2 * ACCEL * left) + .25);
      r.off -= Math.sign(r.off) * Math.min(left, r.v * dt);
      if (r.off === 0) { r.v = 0; r.phase = 'open'; }
    }
    if (r.off === 0) for (const c of r.own) for (const w of c.walls || []) w.off = false;
    else if (Math.abs(r.off) < 40) setOpen(r, 0);
    danger(r, dt);
    return true;
  }
  return {
    runs,
    // true while any train is on the move
    update(dt) { const h = Math.min(dt, .05); let any = false; for (const r of runs) if (step(r, h)) { place(r); any = true; } return any; },
    // for tests: send one off now
    go(i) { const r = runs[i]; if (r.phase === 'stop') r.timer = 0; },
  };
}
