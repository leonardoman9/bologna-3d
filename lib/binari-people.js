// Travellers waiting underground. The city's crowd lives on the ground, so the levels below have their own still figures,
// drawn with the same bodies, clothes and poses (the city's PeopleView, used read-only).
import { PeopleView, ROW } from './people-view.js';
import { P0, POSE } from './people-pose.js';
import { dress } from './people-look.js';

export function figures(ctx, list, base, at, layer) {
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
    return { id, outfit: p.outfit, x, z, y: f.y };
  });
  const meshes = () => { view.group.layers.set(layer); view.group.traverse(o => o.layers.set(layer)); };
  meshes(); view.group.visible = false; let sent = false;
  return {
    // draw those within reach on the level of the walker
    update(cx, cz, y, on) {
      view.group.visible = on; if (!on) return;
      view.begin(0, 0); let near = 0;
      for (const f of all) { if (Math.abs(f.y - y) > 4) continue; const d = Math.hypot(f.x - cx, f.z - cz); if (d > 80) continue; view.draw(f.id, f.outfit, d < 9 && near++ < 10 ? 0 : d < 30 ? 1 : 2, false); }
      view.end(!sent); sent = true;
    },
  };
}
