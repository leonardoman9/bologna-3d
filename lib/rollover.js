// Vehicles can go over, but only in a hard crash: a heavy blow in the flank or a violent head-on sets one rolling. It comes to rest on its wheels, a side or the roof, and on a side or the roof it goes nowhere
// until repaired (R). v.tip = { a: angle, w: angular speed, pvx, pvz: velocity last seen }.
const Q = Math.PI / 2, H = 1.45;
export const upright = v => !v.tip || Math.cos(v.tip.a) > .9;
// how far the car must be raised so that, turned by its angle, it rests on the ground instead of sinking into it
export const lift = v => v.tip ? Math.abs(Math.sin(v.tip.a)) * (v.t.two ? .45 : v.hw) + Math.max(0, -Math.cos(v.tip.a)) * (v.t.two ? 1.1 : v.t.h || H) : 0;
export const prime = v => v.tip ||= { a: 0, w: 0, pvx: v.vx || 0, pvz: v.vz || 0 };

export function tumble(v, dt, ctx) {
  if (dt <= 0) return; const two = v.t.two, heavy = v.t.mass > 3500 ? 1.5 : 1;      // two-wheelers cartwheel, the big ones take more
  const t = prime(v), c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = v.vx - t.pvx, dz = v.vz - t.pvz; t.pvx = v.vx; t.pvz = v.vz;
  const side = dx * c - dz * s, ahead = -dx * s - dz * c, blow = Math.hypot(dx, dz);
  // only a real crash does it, never steering: a car needs a very hard blow in the flank (about 40 km/h) or a violent head-on
  if (blow < 40) {                                              // more than that is a jump on the map, not a crash
    if (Math.abs(side) > (two ? 6 : 11 * heavy)) t.w += Math.sign(side) * (Math.abs(side) - (two ? 2 : 7 * heavy)) * .8;
    else if (Math.abs(ahead) > (two ? 9 : 24 * heavy) && (two || Math.random() < .35)) t.w += (Math.random() < .5 ? -1 : 1) * (3.5 + Math.random() * 2);
  }
  t.w = Math.max(-9, Math.min(9, t.w));
  if (!t.a && !t.w) return;
  v.rest = 0;
  const h = Math.min(dt, .05), Q = two ? Math.PI * 2 : Math.PI / 2, rest = Math.round(t.a / Q) * Q, q = t.a - rest;      // a two-wheeler has no faces: it comes round to where it was, and lies as before
  if (Math.abs(q) > 1e-3) t.w -= Math.sign(q) * 7 * h;           // gravity, towards the nearest face
  const face = Math.floor(t.a / Q + .5 - 1e-9); t.a += t.w * h;
  if (Math.floor(t.a / Q + .5 - 1e-9) !== face) t.w *= .93;                    // each corner that strikes the ground takes its share
  if (Math.floor(t.a / Q) !== Math.floor((t.a - t.w * h) / Q)) t.w *= .66;     // and so does each face that lands flat
  const now = t.a - rest;
  if (q && now * q <= 0 && Math.abs(q) < (two ? 2 : .5) && Math.abs(t.w) < 3.2) {      // lands on a face
    const hit = Math.abs(t.w);
    t.a = rest; t.w = hit > .8 ? -t.w * .25 : 0;
    if (hit > 1.2) { ctx.audio?.play?.('crash', Math.min(.8, hit * .2), v); ctx.fx?.sparks?.(v.x, .2, v.z, v.vx || 0, v.vz || 0, 8, 3); if (v.panels) { v.dmg = (v.dmg || 0) + .04; const i = t.w > 0 ? 2 : 3; v.panels[i] = Math.min(1, v.panels[i] + hit * .06); } }
  }
  if (Math.abs(t.a) > Math.PI * 2) t.a %= Math.PI * 2;
  if (!upright(v)) { const k = Math.exp(-1.4 * h); v.vx *= k; v.vz *= k; if (Math.cos(t.a) < -.9) t.roofed = true; }
}
