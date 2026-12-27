// Who is in the Modernissimo: the barista of the Caffè Pathé, somebody at the counter and in the stalls, and a few people
// strolling between the bar, the foyer and the hall. The city's crowd lives on the ground, so these are figures of their
// own, drawn with the same bodies, clothes and poses (the city's PeopleView, used read-only).
import { PeopleView, ROW } from './people-view.js';
import { P0, POSE } from './people-pose.js';
import { dress } from './people-look.js';

// stand: still figures { u, y, w, face: [du, dw], pose }; walk: { y, speed, path: [[u, w], ...] } walked there and back
export function cinemaPeople(ctx, H0, world, stand, walk) {
  const list = [...stand, ...walk], view = new PeopleView(ctx, list.length), H = (x, z) => ctx.geo.height?.(x, z) ?? 0;
  let seed = 9137; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const stride = view.stride, data = view.data, yawTo = (du, dw) => { const [x0, z0] = world(0, 0), [x1, z1] = world(du, dw); return Math.atan2(-(x1 - x0), -(z1 - z0)); };
  const all = list.map((f, id) => {
    const p = { id, stride, row: data.subarray(id * stride, id * stride + stride) };
    dress(p, data, R, 3, 12, { plain: 1, age: 1 });
    const idle = POSE[f.pose || 'stand']; data.set(idle, id * stride + P0);
    const r = p.row; r[4] = R(); r[5] = 0; r[6] = 1.1; r[11] = 1;
    return { ...f, id, r, outfit: p.outfit, idle, want: idle, turn: 0, next: R() * 5, fall: 0, hits: 0, panic: 0, leg: 1, step: 1, wait: R() * 4, u: f.path?.[0][0] ?? f.u, w: f.path?.[0][1] ?? f.w, yaw: f.face ? yawTo(...f.face) : 0 };
  });
  const place = f => { const [x, z] = world(f.u, f.w), y = H0 + f.y, r = f.r; r[0] = x; r[1] = y - H(x, z); r[2] = z; if (f.path) r[3] = f.yaw; r[ROW.ground] = y; f.x = x; f.z = z; };
  all.forEach(f => { place(f); f.r[3] = f.yaw; });
  // drawn after the hole in the paving has forgotten the city's depth, like the rooms themselves
  for (const o of view.all) o.renderOrder = o === view.blob ? 813 : 812;
  view.group.visible = false;
  // blasts, rockets and whatever else strikes hard: thrown down like the city's people
  ctx.bus?.on('impact', e => { if (e.deep) return;      // (below the street: not up here)
      if (!view.group.visible || Math.hypot(e.vx || 0, e.vz || 0) < 2) return; const r = (e.r || 1) + .4;
    for (const f of all) { if (!(f.fall <= 0) || Math.hypot(f.x - e.x, f.z - e.z) > r) continue; f.hits++; f.fall = 1e-3; f.back = false; f.was = f.yaw; f.yaw = Math.atan2(-(e.vx || 0), -(e.vz || 0)); } });
  // a fist: the one in front, within reach. Down they go, the others take fright; after a few blows they stay down
  const city = ctx.people?.punch;
  if (city) ctx.people.punch = (yaw, pitch, move) => {
    if (view.group.visible && ctx.driver?.kind !== 'drive') {
      const P = ctx.player, fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best = 1.75, who = null;
      for (const f of all) { if (f.fall > 0 || Math.abs(H0 + f.y - (H0 + P.floor)) > 1.2) continue; const dx = f.x - P.x, dz = f.z - P.z, d = Math.hypot(dx, dz); if (d < best && d > .05 && (dx * fx + dz * fz) / d > .6) { best = d; who = f; } }
      if (who) { who.hits++; who.fall = 1e-3; who.back = Math.cos(Math.atan2(-fx, -fz) - who.yaw) < 0; who.was = who.yaw; who.yaw = who.back ? Math.atan2(-fx, -fz) + Math.PI : Math.atan2(-fx, -fz);
        for (const f of all) if (f !== who && Math.hypot(f.x - who.x, f.z - who.z) < 8) f.panic = 4 + R() * 3;
        ctx.audio?.play?.('hitBody', 1, who); ctx.bus?.emit('pedhit', { x: who.x, z: who.z, vx: fx, vz: fz }); return true; }
    }
    return city(yaw, pitch, move);
  };
  function live(f, dt) {
    if (f.fall > 0) {
      const t = f.fall += dt, dead = f.hits >= 4;
      f.want = t < .2 ? POSE.flail : t < 3 || dead ? (f.back ? POSE.back : POSE.front) : t < 4 ? POSE.ground : t < 4.8 ? POSE.crouch : POSE.stand;
      if (!dead && t > 5.4) { f.fall = 0; f.want = f.idle; f.yaw = f.was; f.panic = 5; }
    } else if (f.panic > 0) { f.panic -= dt; f.want = f.pose === 'sit' ? f.idle : POSE.stand;       // turned to whoever it is, hands off what they were doing
      if (!f.path && f.pose !== 'sit') f.yaw = Math.atan2(-(ctx.player.x - f.x), -(ctx.player.z - f.z));
      if (f.panic <= 0) { f.want = f.idle; if (f.face) f.yaw = yawTo(...f.face); }
    } else if ((f.next -= dt) < 0) {                 // shifting their weight, a look to one side, the phone out and away
      f.next = 2 + R() * 6; f.turn = (R() - .5) * (f.pose === 'sit' ? .25 : .9);
      if (!f.path && f.pose !== 'sit') f.want = [POSE.stand, POSE.hipL, POSE.hipR, POSE.pockets, POSE.crossed, POSE.phone, f.idle][Math.floor(R() * 7)];
    }
    const o = f.id * stride, k = Math.min(1, dt * (f.fall > 0 ? 7 : 2.5)); for (let j = 0; j < 30; j++) data[o + P0 + j] += (f.want[j] - data[o + P0 + j]) * k;
    if (!f.path) f.r[3] += (f.yaw + (f.fall || f.panic ? 0 : f.turn) - f.r[3]) * Math.min(1, dt * 3);
  }
  return {
    all,
    update(dt, on) {
      view.group.visible = on; if (!on) return;
      const P = ctx.player, feet = ctx.camera.position;
      view.begin(0, 0);
      for (const f of all) {
        if (f.path && f.fall <= 0) {
          const [tu, tw] = f.path[f.leg], du = tu - f.u, dw = tw - f.w, d = Math.hypot(du, dw), blocked = Math.abs(f.y - P.floor) < 1.5 && Math.hypot(f.x - P.x, f.z - P.z) < .85;
          let moving = false;
          if (f.wait > 0) f.wait -= dt;
          else if (d < .1) { if (f.leg + f.step < 0 || f.leg + f.step >= f.path.length) { f.step = -f.step; f.wait = 2 + R() * 5; } f.leg += f.step; }
          else if (!blocked) { const k = Math.min(d, f.speed * (f.panic > 0 ? 2.4 : 1) * dt) / d; f.u += du * k; f.w += dw * k; f.yaw = yawTo(du / d, dw / d); moving = true; }
          f.r[5] += ((moving ? 1 : 0) - f.r[5]) * Math.min(1, dt * 7); if (moving) f.r[4] = (f.r[4] + dt * f.speed / 1.15) % 1;
          place(f);
        }
        live(f, dt); if (f.fall > 0) { f.r[5] = 0; const [x, z] = world(f.u, f.w); f.r[0] = x; f.r[2] = z; f.r[3] = f.yaw; }
        const d = Math.hypot(f.x - feet.x, f.z - feet.z); if (d > 70) continue;
        view.draw(f.id, f.outfit, d < 12 ? 0 : d < 30 ? 1 : 2, false);
      }
      view.end(true);
    },
  };
}
