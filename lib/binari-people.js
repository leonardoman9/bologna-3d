// Travellers waiting. At ground level they are the city's own people (ctx.people script handles: they dodge, are hit, fall,
// bleed and get up like anybody in the street). The city's crowd cannot go below the street, so under it this file has its
// own, with the same bodies and clothes: they shift and look about, and whatever reaches them turns them into the city's people.
import { PeopleView, ROW } from './people-view.js';
import { P0, POSE } from './people-pose.js';
import { dress } from './people-look.js';
import { stationBelow } from './station-below.js';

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
    return { id, outfit: p.outfit, x, z, y: f.y, sit: f.sit, yaw: f.yaw, idle: f.sit ? POSE.sit : idle, want: f.sit ? POSE.sit : idle, turn: 0, next: R() * 6, look: p, out: false, shown: false };
  });
  const meshes = () => { view.group.layers.set(layer); view.group.traverse(o => o.layers.set(layer)); };
  meshes(); view.group.visible = false; let sent = false, at_ = 0;
  // the bench they sat on has been knocked away: they stand, until it is back
  const under = (f, p) => { const dx = f.x - p.x, dz = f.z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw); return Math.abs(dx * c - dz * s) < p.rx + .2 && Math.abs(dx * s + dz * c) < p.rz + .2 && Math.abs(base + f.y - p.floor) < .7; };
  ctx.bus?.on('propmoved', p => { for (const f of all) if (f.sit && under(f, p)) { f.sit = false; f.sat = p; f.idle = f.want = POSE.stand; } });
  ctx.bus?.on('propback', p => { for (const f of all) if (f.sat === p) { f.sit = true; f.sat = null; f.idle = f.want = POSE.sit; } });
  // hit, shot, burnt: they become people of the city (layers/people.js)
  const floors = stationBelow(ctx, base);
  (ctx.figures ||= []).push((x, z, r, y, take) => {
    if (!view.group.visible) return;
    for (const f of all) { if (!f.shown || f.out || Math.abs(f.x - x) > r || Math.abs(f.z - z) > r) continue; const fl = base + f.y - H(f.x, f.z); if (y !== undefined && (y < fl - .6 || y > fl + 2.4)) continue;
      take({ x: f.x, z: f.z, fl, yaw: view.data[f.id * stride + 3], pose: view.data.subarray(f.id * stride + P0, f.id * stride + P0 + 30), look: f.look, deep: layer !== 0, ...(layer ? floors : Math.abs(fl - (ctx.geo.floor?.(f.x, f.z) || 0)) > .4 ? { floor: () => fl } : null), out: v => { f.out = v; } }); }
  });
  function live(f, dt) {
    const o = f.id * stride, d = view.data;
    if ((f.next -= dt) < 0) {                 // shifting their weight, the phone out and away, a look to one side
      f.next = 3 + Math.random() * 7; f.turn = (Math.random() - .5) * (f.sit ? .25 : .9);
      if (!f.sit) f.want = f.idle = [POSE.stand, POSE.hipL, POSE.hipR, POSE.pockets, POSE.crossed, POSE.phone][Math.floor(Math.random() * 6)];
    }
    d[o + 3] += (f.yaw + f.turn - d[o + 3]) * Math.min(1, dt * 1.5);
    const k = Math.min(1, dt * 2.5); for (let j = 0; j < 30; j++) d[o + P0 + j] += (f.want[j] - d[o + P0 + j]) * k;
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
      for (const f of all) { f.shown = false; if (f.out || Math.abs(f.y - y) > 4) continue; const d = Math.hypot(f.x - cx, f.z - cz); if (d > 80) continue; f.shown = true; live(f, dt); view.draw(f.id, f.outfit, d < 9 && near++ < 10 ? 0 : d < 30 ? 1 : 2, false); }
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
