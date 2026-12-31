import { frontLights, rearLights } from './vehicle-damage.js';
import { ON } from './vehicles.js';
import { above } from './far-data.js';
// The lamps of a real car seen from outside, at any distance: the small halo on the lens up to NEAR metres, then it hands
// over by degrees to a point of light (the same kind as the street lamps far off, layers/effects.js), which alone reaches as
// far as the traffic lives. It works for the light shapes of lib/vehicles.js and for the downloaded models alike.
export const NEAR = 220, FAR = 300;
const at = [0, 0, 0];

// 0 = all halo, 1 = all point
export const handOver = d => { const k = d <= NEAR ? 0 : d >= FAR ? 1 : (d - NEAR) / (FAR - NEAR); return k * k * (3 - 2 * k); };

function place(v, fleet, q, rear, side, x, y, z, yaw) {
  if (fleet.last) return fleet.lamp(q, rear ? .03 : -.03, at);      // moved with the bodywork, as the shader moves it
  // a downloaded model: its own lamps (lampSpots), or else at the ends of its box, as its real light (layers/traffic.js, shine)
  const t = v.t, s = Math.sin(yaw), c = Math.cos(yaw), along = q ? -q[2] + (rear ? -.03 : .03) : (rear ? -1 : 1) * (v.hl + .03), off = q ? q[0] : side * v.hw * .72;
  at[0] = x - s * along + c * off; at[2] = z - c * along - s * off;
  at[1] = y + (q ? q[1] : t.two ? (rear ? t.tail : t.head)[0][1] : Math.min(.95, (rear ? .45 : .42) * (t.h || 1.5))) + (v.pitch || 0) * along;
  return at;
}

// In thick fog the lights nearest by have the wide glow of lib/mist-halos.js: the same light does not get a halo of its own
// too. Read from what that mesh draws, at the place of the car's real light (lib/near-lights.js)
function glows(wide, h) {
  if (!h || !(h.k > 0) || !wide?.count) return false;
  const a = wide.mesh.geometry.getAttribute('at').array;
  for (let i = 0, o = 0; i < wide.count; i++, o += 3) if (Math.abs(a[o] - h.x) < 1.5 && Math.abs(a[o + 1] - h.y) < .5 && Math.abs(a[o + 2] - h.z) < 1.5) return true;
  return false;
}
const ease = (from, to, step) => from + Math.max(-step, Math.min(step, to - from));

// `fleet`: lib/vehicles.js, with `v` the last one put. `points`: glowPoints for the cars (or none). y is over the local ground,
// d the distance from the camera at (cx, cz), mist 0..1 how thick the air is, wide: the fog glows (ctx.halos), dt: the frame
export function carLamps(fleet, points, v, x, y, z, yaw, d, cx, cz, night, mist = 0, wide = null, dt = .016) {
  if (!fleet.last && Math.abs(v.tip?.a || 0) > .6) return;      // a model over on its side: its box says nothing about where the lamps are
  const t = v.t, f = v.flags, s = Math.sin(yaw), c = Math.cos(yaw), toward = ((cx - x) * -s + (cz - z) * -c) / (d || 1);
  const own = fleet.last ? null : fleet.models?.data?.[v.model]?.lamps;
  const k = points ? handOver(d) : 0, halo = d > FAR ? 0 : night * (1 - k) * (mist ? Math.exp(-d / (7000 - 6925 * mist)) : 1), size = Math.min(1, .3 + d * .008);      // (the points thin out in mist by themselves)
  const fog = Math.max(0, Math.min(1, (mist - .35) / .25));      // rain stays under this (layers/effects.js: at most .35)
  if (fog > 0 || v.wideHead || v.wideTail) { const step = dt / .4; v.wideHead = ease(v.wideHead || 0, glows(wide, v.near?.[0]) ? 1 : 0, step); v.wideTail = ease(v.wideTail || 0, glows(wide, v.nearBrake) ? 1 : 0, step); }
  const front = halo * (1 - fog * (v.wideHead || 0)), back = halo * (1 - fog * (v.wideTail || 0));
  if (f & ON.LIGHTS && toward > -.1) {
    const lit = Math.min(1, toward * 1.4 + .15), list = fleet.last ? t.head : own?.head, n = list ? list.length : t.two ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const q = list ? list[i] : null, side = t.two ? 0 : q ? Math.sign(q[0]) : i ? 1 : -1; if (!frontLights(v, side)) continue;
      place(v, fleet, q, false, side, x, y, z, yaw);
      if (front > 0) fleet.halo(at[0], at[1], at[2], size * (t.two ? .5 : .85), 1, .9, .7, front * lit * .8);
      if (k > 0) { const a = night * k * lit; points.push(at[0], at[1] + above(d), at[2], t.two ? .34 : .45, a, .9 * a, .7 * a, 2); }
    }
  }
  if (toward < .1) {
    const list = fleet.last ? t.tail : own?.tail, n = list ? list.length : t.two ? 1 : 2, braking = f & ON.BRAKE;
    for (let i = 0; i < n; i++) {
      const q = list ? list[i] : null, side = t.two ? 0 : q ? Math.sign(q[0]) : i ? 1 : -1; if (!rearLights(v, side)) continue;
      place(v, fleet, q, true, side, x, y, z, yaw);
      if (back > 0) fleet.halo(at[0], at[1], at[2], size * (t.two ? .4 : .6), 1, .07, .04, back * (braking ? .95 : .4));
      if (k > 0) { const a = night * k * (braking ? 1 : .6) * Math.min(1, (.1 - toward) * 5); points.push(at[0], at[1] + above(d), at[2], t.two ? .28 : .36, a, .07 * a, .04 * a, 2); }
    }
  }
}
