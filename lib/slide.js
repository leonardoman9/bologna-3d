// The slide one breaks into with C while running: how fast it goes and dies away, and the body's pose, from a recorded
// clip (lib/slide-data.js). layers/controls.js moves the player; layers/firstperson.js draws one's own body with these
// points and, in photo mode, the figure takes them too.
import { FPS, CLIPS } from './slide-data.js';

export const RUNNING = 7;          // m/s: below this C only crouches
const END = 2.3, DRAG = 7, MAX = 2.2, OUT = .35, RATE = 2.5;
const N = 39, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => t * t * (3 - 2 * t);
let clips;
function load() {
  return clips ||= Object.fromEntries(Object.entries(CLIPS).map(([k, s]) => {
    const bin = atob(s), raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    return [k, Float32Array.from(new Int16Array(raw.buffer), v => v / 1000)];
  }));
}
function frame(clip, f, out) {
  const n = clip.length / N - 1, i = Math.floor(clamp(f, 0, n)), j = Math.min(n, i + 1), u = clamp(f - i, 0, 1);
  for (let k = 0; k < N; k++) out[k] = clip[i*N + k] + (clip[j*N + k] - clip[i*N + k]) * u;
}

// (ux, uz): the way one is running, v: how fast. pts: thirteen points, hips over the origin, facing -z; k: how much of
// the pose is on the body (it eases in, and out into the crouch); out: seconds since the slide stopped, or null
export function startSlide(ux, uz, v) {
  const s = { ux, uz, v, t: 0, out: null, k: 0, stuck: 0, yaw: Math.atan2(-ux, -uz), pts: new Float32Array(N) };
  frame(load().start, 0, s.pts); return s;
}
export const moving = s => !!s && s.out === null;
// up: metres climbed per metre ahead (negative downhill): the slope brakes or carries
export function slow(s, dt, up = 0) {
  s.v -= clamp(DRAG + 9 * up, 2.5, 16) * dt;
  if (s.v <= END || s.t > MAX) stop(s);
}
// against something: what was really covered, out of what was meant to be
export function blocked(s, done, meant, dt) {
  s.stuck = done < meant * .35 ? s.stuck + dt : 0;
  if (s.stuck > .06) stop(s);
}
export function stop(s) { if (s.out === null) s.out = 0; }
// Moves the pose on; false once one is simply crouching
export function animate(s, dt) {
  const c = load(); s.t += dt;
  if (s.out === null) {
    const f = s.t * FPS * RATE, start = c.start.length / N - 1;
    if (f < start) frame(c.start, f, s.pts); else frame(c.loop, (s.t * FPS - start / RATE) % (c.loop.length / N - 1), s.pts);
    s.k = ease(Math.min(1, s.t / .15));
  } else {
    s.from ??= s.k; s.out += dt; const u = Math.min(1, s.out / OUT);
    if (s.t > .3) frame(c.exit, u * 8, s.pts);
    s.k = s.from * (1 - ease(u));
    if (u >= 1) return false;
  }
  return true;
}
// the points in the world (flat heights), for a figure standing at (x, z)
export function worldPoints(s, x, z, out = new Float32Array(N)) {
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), p = s.pts;
  for (let i = 0; i < N; i += 3) { out[i] = x + p[i] * c + p[i+2] * n; out[i+1] = p[i+1]; out[i+2] = z - p[i] * n + p[i+2] * c; }
  return out;
}
