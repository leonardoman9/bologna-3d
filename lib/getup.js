// Getting up off the ground, from motion capture (lib/getup-data.js). The recording whose first position is closest
// to the one the body came to rest in is picked and turned to match, so how somebody fell decides how they get up:
// pushing up from the face, rolling up off a flank, sitting up from the back. The body eases from where it lies into
// the recording, follows it (the hips travel as the real person's did) and ends standing.
import { POSE, K } from './people-pose.js';
import { FPS, CLIPS } from './getup-data.js';
const N = 13, PAIRS = [[0,1], [2,3], [5,6], [7,8], [9,10], [11,12]], BLEND = .5, END = .4;
const ease = f => f * f * (3 - 2 * f);
let clips;
function load() {
  return clips ||= CLIPS.flatMap(c => {
    const bin = atob(c.data), raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    const a = Float32Array.from(new Int16Array(raw.buffer), v => v / 1000), m = a.slice();
    for (let f = 0; f < m.length; f += N*3) { for (let i = 0; i < N; i++) m[f + i*3] *= -1; for (const [l, r] of PAIRS) for (let k = 0; k < 3; k++) { const x = m[f+l*3+k]; m[f+l*3+k] = m[f+r*3+k]; m[f+r*3+k] = x; } }
    return [a, m].map(data => ({ name: c.name, data, n: data.length / (N*3) }));
  });
}

// x: the body as it lies (world points), s: the person's size, force: how hard the blow was
export function start(x, s, seed, force, quick) {
  const hx = (x[0] + x[3]) / 2, hz = (x[2] + x[5]) / 2; let best;
  load().forEach((c, k) => {
    const d = c.data; let dot = 0, cross = 0;
    for (let i = 0; i < N; i++) { const ax = d[i*3], az = d[i*3+2], bx = (x[i*3] - hx) / s, bz = (x[i*3+2] - hz) / s; dot += ax*bx + az*bz; cross += az*bx - ax*bz; }
    const yaw = Math.atan2(cross, dot), cy = Math.cos(yaw), sy = Math.sin(yaw); let cost = 0;
    for (let i = 0; i < N; i++) { const ax = d[i*3], az = d[i*3+2], ex = (x[i*3] - hx) / s - (ax*cy + az*sy), ey = x[i*3+1] / s - d[i*3+1], ez = (x[i*3+2] - hz) / s - (az*cy - ax*sy); cost += (ex*ex + ey*ey + ez*ez) * (i < 5 ? 2 : 1); }   // the trunk matters most
    cost *= 1 + .25 * (((seed * 91 + k * .618) % 1));                           // near equals: not everybody the same way
    if (!best || cost < best.cost) best = { c, cost, cy, sy };
  });
  const c = best.c, rate = quick ? 2.5 : force > 8 ? 1.5 : force < 3.6 ? 2.4 : 1.9 + seed * .3;
  return { t: 0, rate, clip: c, name: c.name, cy: best.cy, sy: best.sy, hx, hz, s, from: x.slice(), pts: new Float32Array(N*3), length: (c.n - 1) / FPS, shift: [0, 0] };
}

// Moves u on by dt and draws the figure; true once standing. write(points) turns points into joint angles.
export function step(p, u, dt, write) {
  u.t += dt * u.rate;
  const c = u.clip, d = c.data, x = u.pts, ft = Math.min(u.t, u.length) * FPS, i0 = Math.floor(ft), i1 = Math.min(c.n - 1, i0 + 1), f = ft - i0, w = ease(Math.min(1, u.t / BLEND));
  for (let i = 0; i < N*3; i += 3) {
    const a = i0*N*3 + i, b = i1*N*3 + i, lx = d[a] + (d[b] - d[a]) * f, ly = d[a+1] + (d[b+1] - d[a+1]) * f, lz = d[a+2] + (d[b+2] - d[a+2]) * f;
    const wx = u.hx + (lx*u.cy + lz*u.sy) * u.s + u.shift[0], wz = u.hz + (lz*u.cy - lx*u.sy) * u.s + u.shift[1];
    x[i] = u.from[i] + (wx - u.from[i]) * w; x[i+1] = u.from[i+1] + (ly * u.s - u.from[i+1]) * w; x[i+2] = u.from[i+2] + (wz - u.from[i+2]) * w;
  }
  write(x);
  const e = (u.t - u.length) / END;
  if (e > 0) { const q = p.pose, k = Math.min(1, e * .5 + .1); for (let j = 0; j < 30; j++) if (j !== K.drop || e < 1) q[j] += (POSE.stand[j] - q[j]) * k; if (p.row) { p.row[56] *= 1 - k; p.row[57] *= 1 - k; } }
  return e >= 1;
}
