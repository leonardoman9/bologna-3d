// Punching somebody off a two-wheeler (bicycle, scooter, motorbike, kick scooter), moving or waiting at the lights:
// the rider is handed to the people layer as they sit there, the machine rolls on alone and falls over.
import { ON } from './vehicles.js';

// The rider on foot reach of the punch and nearer than `best`, or null. Hips sit a little behind the middle of the frame.
export function aimRider(ctx, yaw, pitch, best) {
  const P = ctx.player, fx = -Math.sin(yaw), fz = -Math.cos(yaw); let found = null;
  for (const v of ctx.traffic?.cars || []) {
    if (!v.t.two || v.hid || v.driver === false || !(v.flags & ON.DRIVER)) continue;
    const x = v.x + Math.sin(v.yaw) * .15, z = v.z + Math.cos(v.yaw) * .15, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
    if (d >= best || d < .05 || (dx * fx + dz * fz) / d < .65) continue;
    if (Math.abs(1.7 + P.lift + Math.tan(pitch) * d - (v.y || 0) - 1.3) > .85 || ctx.people.nav.blocked(P.x, P.z, x, z)) continue;
    found = v; best = d;
  }
  return found;
}

export function unhorse(ctx, v) {
  const P = ctx.player, G = ctx.geo, T = ctx.traffic, d = Math.hypot(v.x - P.x, v.z - P.z) || 1, dx = (v.x - P.x) / d, dz = (v.z - P.z) / d;
  const vx = v.vx || 0, vz = v.vz || 0, look = ctx.riders?.look(v.dr || v), e = { x: v.x, z: v.z, yaw: v.yaw, vx: vx * .7 + dx * 3.5, vz: vz * .7 + dz * 3.5, up: .3, from: [P.x, P.z], angry: true, struck: true };
  if (look) Object.assign(e, { x: look.x, z: look.z, yaw: look.row[3], look, y: look.row[1] - (G.height?.(v.x, v.z) || 0) - (G.roadFloor?.(v.x, v.z) || 0) });
  v.driver = false; v.flags &= ~ON.DRIVER; v.foot = 0;
  // over it goes, to the side the blow came from pushing (positive roll leans left)
  const right = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
  T.knock(v, vx * .85 + dx * 1.2, vz * .85 + dz * 1.2, (Math.random() - .5) * 1.2);
  v.roll2 = right > 0 ? -1 : 1; v.lay = 0; v.down = false; v.free = true; v.lost = true;
  ctx.bus.emit('eject', e); return e;
}
