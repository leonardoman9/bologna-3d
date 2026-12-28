// Getting out of a vehicle where everybody can see it, for whoever becomes a pedestrian on the spot (layers/people.js).
// Out of a car or off a saddle: the recorded stand-up to one side (lib/alight-data.js), started on the very seat where
// lib/riders.js drew them and carried to the ground beside the vehicle, the car door opening first. Off a two-wheeler
// the far leg also swings over the saddle (no free recording of that was found: it is drawn here). Off a bus or a tram:
// a few steps from inside the doorway, down to the street.
import { riding, figure, F } from './riders.js';
import { FPS, CLIPS } from './alight-data.js';
const W = 40, DOOR = .28;                 // numbers per frame; seconds for the door to swing open
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = f => f * f * (3 - 2 * f), seat = figure();

// side: -1 out to the left, 1 to the right. quick: in a fright
export function start(v, p, side, quick) {
  riding(v, seat, p.scale);
  const two = !!v.t.two, data = CLIPS[`${p.woman ? 'f' : 'm'}_${side < 0 ? 'left' : 'right'}`];
  return { t: 0, v, two, side, data, n: data.length / W, rate: quick ? 1.7 : 1.15, wait: two ? 0 : DOOR, s: p.scale, pts: new Float32Array(39),
    x: seat[F.x], y: seat[F.y], z: seat[F.z], ex: side * (v.hw + .55), hands: [...seat.slice(F.hL, F.hL + 6)], feet: [...seat.slice(F.fL, F.fL + 6)] };
}

const val = (d, i0, i1, f, j) => d[i0 * W + j] + (d[i1 * W + j] - d[i0 * W + j]) * f;
// The thirteen points (x, z in the world, y above the ground) at this instant, into u.pts; true when they are out
export function step(u, dt) {
  const { v, data: d, s, pts: o, two } = u; u.t += dt;
  if (!two) v.door = -u.side * 1.05 * clamp(u.t / DOOR, 0, 1);
  const at = clamp((u.t - u.wait) * u.rate * FPS, 0, u.n - 1), i0 = Math.floor(at), i1 = Math.min(u.n - 1, i0 + 1), f = at - i0, k = at / (u.n - 1);
  const m = ease(val(d, i0, i1, f, 39) / 1000);
  const hipNow = (val(d, i0, i1, f, 1) + val(d, i0, i1, f, 4)) / 2000, hip0 = (d[1] + d[4]) / 2000, hip1 = (d[(u.n - 1) * W + 1] + d[(u.n - 1) * W + 4]) / 2000;
  const rise = clamp((hipNow - hip0) / (hip1 - hip0 || 1), 0, 1), lift = (u.y - .05 * s - hip0 * s) * (1 - rise);
  const rx = u.x + (u.ex - u.x) * m, rz = u.z;
  for (let i = 0; i < 13; i++) { o[i*3] = rx + val(d, i0, i1, f, i*3) / 1000 * s; o[i*3+1] = val(d, i0, i1, f, i*3+1) / 1000 * s + lift; o[i*3+2] = rz + val(d, i0, i1, f, i*3+2) / 1000 * s; }
  // hands leave the wheel or the bars as they go
  const hold = 1 - ease(clamp(k * 2.5, 0, 1));
  for (let h = 0; h < 2; h++) for (let c = 0; c < 3; c++) { const j = (7 + h) * 3 + c; o[j] += (u.hands[h*3+c] - o[j]) * hold; }
  if (two) {
    const far = u.side < 0 ? 1 : 0, q = ease(clamp(k * 1.5, 0, 1));
    for (let h = 0; h < 2; h++) { const a = (11 + h) * 3; for (let c = 0; c < 3; c++) o[a+c] = u.feet[h*3+c] + (o[a+c] - u.feet[h*3+c]) * q; }
    // the far leg over the saddle: up and back, knee leading
    const a = (11 + far) * 3, n = (9 + far) * 3, over = Math.sin(Math.PI * q);
    o[a+1] += over * (u.y - .15); o[a+2] += over * .45;
    o[n] = (o[far*3] + o[a]) / 2; o[n+1] = (o[far*3+1] + o[a+1]) / 2 + .08 * over; o[n+2] = (o[far*3+2] + o[a+2]) / 2 - .22;
  }
  const c = Math.cos(v.yaw), sn = Math.sin(v.yaw), up = v.y || 0;
  for (let i = 0; i < 39; i += 3) { const x = o[i], z = o[i+2]; o[i] = v.x + c*x + sn*z; o[i+1] = Math.max(.05, o[i+1] + up); o[i+2] = v.z - sn*x + c*z; }
  return at >= u.n - 1;
}

// from: just inside the door, h: the floor's height above the street; they walk to where they have been placed
export const stepDown = (p, fx, fz, h) => ({ down: true, t: 0, fx, fz, h, x: p.x, z: p.z, T: .65 + .2 * p.seed });
export function walkDown(p, u, dt) {
  u.t += dt; const k = clamp(u.t / u.T, 0, 1);
  p.x = u.fx + (u.x - u.fx) * k; p.z = u.fz + (u.z - u.fz) * k; p.y = u.h * (1 - ease(clamp((k - .45) / .4, 0, 1)));
  p.sp = Math.hypot(u.x - u.fx, u.z - u.fz) / u.T; p.walkA = Math.min(1, p.walkA + dt * 9); p.phase = (p.phase + dt * p.sp / (p.scale * 1.1)) % 1; p.yaw = Math.atan2(u.fx - u.x, u.fz - u.z);
  return k >= 1;
}
