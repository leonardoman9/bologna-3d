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
    data.set(POSE[f.pose || 'stand'], id * stride + P0);
    const r = p.row; r[4] = R(); r[5] = 0; r[6] = 1.1; r[11] = 1;
    return { ...f, id, r, outfit: p.outfit, leg: 1, step: 1, wait: R() * 4, u: f.path?.[0][0] ?? f.u, w: f.path?.[0][1] ?? f.w, yaw: f.face ? yawTo(...f.face) : 0 };
  });
  const place = f => { const [x, z] = world(f.u, f.w), y = H0 + f.y, r = f.r; r[0] = x; r[1] = y - H(x, z); r[2] = z; r[3] = f.yaw; r[ROW.ground] = y; f.x = x; f.z = z; };
  all.forEach(place);
  // drawn after the hole in the paving has forgotten the city's depth, like the rooms themselves
  for (const o of view.all) o.renderOrder = o === view.blob ? 813 : 812;
  view.group.visible = false;
  return {
    all,
    update(dt, on) {
      view.group.visible = on; if (!on) return;
      const P = ctx.player, feet = ctx.camera.position;
      view.begin(0, 0);
      for (const f of all) {
        if (f.path) {
          const [tu, tw] = f.path[f.leg], du = tu - f.u, dw = tw - f.w, d = Math.hypot(du, dw), blocked = Math.abs(f.y - P.floor) < 1.5 && Math.hypot(f.x - P.x, f.z - P.z) < .85;
          let moving = false;
          if (f.wait > 0) f.wait -= dt;
          else if (d < .1) { if (f.leg + f.step < 0 || f.leg + f.step >= f.path.length) { f.step = -f.step; f.wait = 2 + R() * 5; } f.leg += f.step; }
          else if (!blocked) { const k = Math.min(d, f.speed * dt) / d; f.u += du * k; f.w += dw * k; f.yaw = yawTo(du / d, dw / d); moving = true; }
          f.r[5] += ((moving ? 1 : 0) - f.r[5]) * Math.min(1, dt * 7); if (moving) f.r[4] = (f.r[4] + dt * f.speed / 1.15) % 1;
          place(f);
        }
        const d = Math.hypot(f.x - feet.x, f.z - feet.z); if (d > 70) continue;
        view.draw(f.id, f.outfit, d < 12 ? 0 : d < 30 ? 1 : 2, false);
      }
      view.end(true);
    },
  };
}
