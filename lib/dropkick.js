// The dropkick: the right button in the air. Take-off and flight from motion capture (lib/dropkick-data.js), down on one's
// back, then up again with the get-up recordings (lib/getup.js). The state has the shape of a slide (pts, k, yaw), so one's
// own body and, in photo mode, the figure take the points as they are. layers/controls.js moves the player and lands the blow.
import { FPS, CLIP } from './dropkick-data.js';
import * as GetUp from './getup.js';

const N = 39, EYE = 1.7, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
let clip;
function load() {
  if (clip) return clip;
  const bin = atob(CLIP), raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  return clip = Float32Array.from(new Int16Array(raw.buffer), v => v / 1000);
}
export function start(ux, uz, v) {
  const s = { ux, uz, v, t: 0, phase: 'fly', hit: false, probes: 0, stuck: 0, k: 0, duck: 0, yaw: Math.atan2(-ux, -uz), pts: new Float32Array(N), lie: new Float32Array(N), up: null, body: { pose: new Float32Array(30) } };
  s.pts.set(load().subarray(0, N)); return s;
}
const none = () => {};
// Moves the pose on. airborne: still off the ground; done / meant: metres covered / wanted this frame. False once on one's feet.
export function step(s, dt, airborne, done, meant) {
  s.t += dt;
  if (s.phase === 'fly') {
    const c = load(), n = c.length / N - 1, f = clamp(s.t * FPS, 0, n), i = Math.floor(f), j = Math.min(n, i + 1), u = f - i;
    for (let k = 0; k < N; k++) s.pts[k] = c[i * N + k] + (c[j * N + k] - c[i * N + k]) * u;
    s.k = ease(Math.min(1, s.t / .12));
    s.stuck = meant > .001 && done < meant * .35 ? s.stuck + dt : 0;
    if (!airborne && s.t > .12) {
      s.phase = 'down'; s.t = 0; const hip = (s.pts[1] + s.pts[4]) / 2;
      for (let k = 0; k < N; k += 3) { s.lie[k] = s.pts[k]; s.lie[k + 1] = Math.max(.07, s.pts[k + 1] - hip + .13); s.lie[k + 2] = s.pts[k + 2]; }
    }
  } else if (s.phase === 'down') {
    const a = Math.min(1, dt * 16); for (let k = 0; k < N; k++) s.pts[k] += (s.lie[k] - s.pts[k]) * a;
    s.v *= Math.exp(-7 * dt); s.k = 1;
    if (s.t > .45) { s.phase = 'up'; s.t = 0; s.v = 0; s.up = GetUp.start(s.pts.slice(), 1, Math.random(), 4, false); }
  } else {
    const over = GetUp.step(s.body, s.up, dt, none), x = s.up.pts, hx = (x[0] + x[3]) / 2, hz = (x[2] + x[5]) / 2;
    for (let k = 0; k < N; k += 3) { s.pts[k] = x[k] - hx; s.pts[k + 1] = x[k + 1]; s.pts[k + 2] = x[k + 2] - hz; }
    if (over) return false;
  }
  s.duck = Math.max(0, EYE - clamp(s.pts[13] + .1, .35, EYE)) * s.k;      // the eyes go where the head goes
  return true;
}
