// Travellers waiting. At ground level they are the city's own people (ctx.people script handles: they dodge, are hit, fall,
// bleed and get up like anybody in the street). The city's crowd cannot go below the street, so under it this file has its
// own, with the same bodies and clothes: they shift and look about, and a blow puts them on the floor.
import { PeopleView, ROW } from './people-view.js';
import { P0, POSE } from './people-pose.js';
import { dress } from './people-look.js';

// `ride`: they sit in something that moves, so they are drawn from here even above ground, and move(i) takes them along
export function figures(ctx, list, base, at, layer, ride = false) {
  if (layer === 0 && !ride && ctx.people?.spawn) return townsfolk(ctx, list, base, at);
  const view = new PeopleView(ctx, list.length), H = ctx.geo.height ? (x, z) => ctx.geo.height(x, z) : () => 0;
  let seed = 4721; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stride = view.stride, data = view.data;
  const all = list.map((f, id) => {
    const p = { id, stride, row: data.subarray(id * stride, id * stride + stride) };
    dress(p, data, R, 3, 12, { plain: 1, age: f.sit ? 1 : undefined });
    const [x, z] = at(f.u, f.d), r = p.row, idle = [POSE.stand, POSE.hipL, POSE.hipR, POSE.pockets, POSE.crossed, POSE.phone, POSE.phone][Math.floor(R() * 7)];
    data.set(f.sit ? POSE.sit : idle, id * stride + P0);
    if (!f.sit && idle === POSE.phone) { p.flags |= 1; r[ROW.flags] = p.flags; }
    r[0] = x; r[1] = base + f.y - H(x, z); r[2] = z; r[3] = f.yaw; r[4] = R(); r[6] = .6; r[11] = 1; r[ROW.ground] = base + f.y;
    return { id, outfit: p.outfit, x, z, y: f.y, sit: f.sit, yaw: f.yaw, idle: f.sit ? POSE.sit : idle, want: f.sit ? POSE.sit : idle, turn: 0, next: R() * 6, fall: 0, hits: 0, shown: false };
  });
  const meshes = () => { view.group.layers.set(layer); view.group.traverse(o => o.layers.set(layer)); };
  meshes(); view.group.visible = false; let sent = false;
  // blasts, rockets and whatever else strikes hard: thrown down like the city's people
  ctx.bus?.on('impact', e => { if (!view.group.visible || Math.hypot(e.vx || 0, e.vz || 0) < 2) return; const r = (e.r || 1) + .4;
    for (const f of all) { if (!(f.fall <= 0) || Math.hypot(f.x - e.x, f.z - e.z) > r) continue; if (!f.shown) continue; f.hits++; f.fall = 1e-3; f.back = false; view.data[f.id * stride + 3] = Math.atan2(-(e.vx || 0), -(e.vz || 0)); } });
  // the bench they sat on has been knocked away: they stand, until it is back
  const under = (f, p) => { const dx = f.x - p.x, dz = f.z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw); return Math.abs(dx * c - dz * s) < p.rx + .2 && Math.abs(dx * s + dz * c) < p.rz + .2 && Math.abs(base + f.y - p.floor) < .7; };
  ctx.bus?.on('propmoved', p => { for (const f of all) if (f.sit && under(f, p)) { f.sit = false; f.sat = p; f.idle = f.want = POSE.stand; } });
  ctx.bus?.on('propback', p => { for (const f of all) if (f.sat === p) { f.sit = true; f.sat = null; f.idle = f.want = POSE.sit; } });
  // a fist: the one in front, within reach; after a few blows they stay down
  const city = ctx.people?.punch; let at_ = 0;
  if (city) ctx.people.punch = (yaw, pitch, move) => {
    if (view.group.visible && ctx.driver?.kind === 'walk') {
      const P = ctx.player, fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best = 1.75, who = null;
      for (const f of all) { if (!f.shown || f.fall > 0) continue; const dx = f.x - P.x, dz = f.z - P.z, d = Math.hypot(dx, dz); if (d < best && d > .05 && (dx * fx + dz * fz) / d > .6) { best = d; who = f; } }
      if (who) { who.hits++; who.fall = 1e-3; const r = view.data, o = who.id * stride; who.back = Math.cos(Math.atan2(-fx, -fz) - r[o + 3]) < 0; r[o + 3] = who.back ? Math.atan2(-fx, -fz) + Math.PI : Math.atan2(-fx, -fz); ctx.audio?.play?.('hitBody', 1, who); ctx.bus?.emit('pedhit', { x: who.x, z: who.z, vx: fx, vz: fz }); return true; }
    }
    return city(yaw, pitch, move);
  };
  function live(f, dt) {
    const o = f.id * stride, d = view.data;
    if (f.fall > 0) {
      const t = f.fall += dt, dead = f.hits >= 4;
      f.want = t < .2 ? POSE.flail : t < 3 || dead ? (f.back ? POSE.back : POSE.front) : t < 4 ? POSE.ground : t < 4.8 ? POSE.crouch : POSE.stand;
      if (!dead && t > 5.4) { f.fall = 0; f.want = f.idle; d[o + 3] = f.yaw; }
    } else if ((f.next -= dt) < 0) {                 // shifting their weight, the phone out and away, a look to one side
      f.next = 3 + Math.random() * 7; f.turn = (Math.random() - .5) * (f.sit ? .25 : .9);
      if (!f.sit) f.want = f.idle = [POSE.stand, POSE.hipL, POSE.hipR, POSE.pockets, POSE.crossed, POSE.phone][Math.floor(Math.random() * 6)];
    }
    if (f.fall <= 0) d[o + 3] += (f.yaw + f.turn - d[o + 3]) * Math.min(1, dt * 1.5);
    const k = Math.min(1, dt * (f.fall > 0 ? 7 : 2.5)); for (let j = 0; j < 30; j++) d[o + P0 + j] += (f.want[j] - d[o + P0 + j]) * k;
  }
  return {
    move(i, x, z, lift) {
      const f = all[i], o = f.id * stride; f.x = x; f.z = z; f.y = H(x, z) + lift - base; view.data[o] = x; view.data[o + 1] = base + f.y - H(x, z); view.data[o + 2] = z; view.data[o + ROW.ground] = base + f.y;
    },
    // draw those within reach on the level of the walker
    update(cx, cz, y, on) {
      view.group.visible = on; if (!on) return;
      const now = performance.now() / 1000, dt = Math.min(.05, now - at_); at_ = now;
      view.begin(0, 0); let near = 0;
      for (const f of all) { f.shown = false; if (Math.abs(f.y - y) > 4) continue; const d = Math.hypot(f.x - cx, f.z - cz); if (d > 80) continue; f.shown = true; live(f, dt); view.draw(f.id, f.outfit, d < 9 && near++ < 10 ? 0 : d < 30 ? 1 : 2, false); }
      view.end(true);
    },
  };
}

// Ground level: real people, made when one comes near and let go far away
function townsfolk(ctx, list, base, at) {
  const H = (x, z) => ctx.geo.height?.(x, z) ?? 0, all = list.map((f, i) => { const [x, z] = at(f.u, f.d); return { x, z, y: base + f.y, yaw: f.yaw, sit: f.sit, seed: (i * .6180339) % 1, h: null }; });
  let tick = 0;
  return {
    list: all,
    update(cx, cz, level, on) {
      if (tick++ % 8) return;
      let made = 0;
      for (const f of all) {
        const d = on ? Math.hypot(f.x - cx, f.z - cz) : 1e9;
        if (f.h && !f.h.alive) f.h = null;
        if (f.h) { if (d > 100) { f.h.remove(); f.h = null; } continue; }
        if (d > 80 || made > 3) continue;
        const h = ctx.people.spawn({ x: f.x, z: f.z, yaw: f.yaw, seed: f.seed, age: 1 }); if (!h) break;
        made++; f.h = h; h.setPose(f.sit ? 'sit' : 'stand'); h.set(f.x, f.z, f.yaw, Math.max(0, f.y - H(f.x, f.z) - (ctx.geo.floor?.(f.x, f.z) || 0)));
      }
    },
  };
}
