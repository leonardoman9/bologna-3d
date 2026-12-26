import { GAIT } from './gait-data.js';
// Distance-driven gait, shared by the first-person body and the GPU crowd.
// A planted foot travels backwards exactly one metre for each metre of root travel.
const mix = (a, b, t) => a + (b - a) * t;
const safeAcos = v => Math.acos(Math.max(-1, Math.min(1, v)));
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function gaitStride(speed, variation = 1) {
  const run = smooth(1.9, 2.6, speed);
  return mix(.52 + .55 * Math.min(speed, 2.2), 1.15 + .38 * speed, run) * variation;
}
// Heel/toe pivot and a C1-continuous swing trajectory: the sole stays on the ground through stance.
// Output is forward ankle position, ankle height and shoe pitch (positive = toe up).
export function gaitFoot(phase, cycle, run, out) {
  const u = phase - Math.floor(phase), st = mix(.61, .36, run) * mix(1, .60, smooth(2.5, 4.8, cycle)), A = cycle * st * .5;
  const k = Math.min(1.3, cycle / 1.2), toe = mix(.95, 1, run) * k, strike = mix(.32, .05, run) * k;
  let f, lift = 0, th;
  if (u < st) {
    const t = u / st;
    f = A - cycle * u;
    th = strike * (1 - smooth(0, .17, t)) - toe * smooth(.55, 1, t) * (.35 + .65 * smooth(.7, 1, t));
  } else {
    const t = (u - st) / (1 - st), t2 = t * t, t3 = t2 * t, m = -cycle * (1 - st);
    f = A * (-4 * t3 + 6 * t2 - 1) + m * (2 * t3 - 3 * t2 + t);
    lift = (mix(.035, .15, run) * k + .012) * Math.sin(Math.PI * smooth(0, 1, t));
    th = mix(-toe, strike, smooth(0, .8, t));
  }
  f -= (.075 + .03 * run) * k;
  const c = Math.cos(th), s = Math.sin(th);
  out[0] = f + (th < 0 ? .11 - .11 * c : -.05 + .05 * c) - .085 * s;
  out[1] = lift + .085 * c + (th < 0 ? -.11 : .05) * s;
  out[2] = th;
  return out;
}
export function gaitBob(phase, stride, run, amp) {
  const w = 2 * Math.PI * phase, k = Math.min(stride / 1.2, 1.3) * amp;
  return mix(-.034 * (.5 + .5 * Math.cos(2 * w - .35)), -.045 - .035 * Math.cos(2 * w - 2.4), run) * k;
}
// Resolve the same ankle target as the crowd shader, for collision and hit-reaction handoffs.
export function gaitAngles(phase, cycle, run, hipY, out, floorY = 0) {
  gaitFoot(phase, cycle, run, out);
  const x = out[0], y = hipY - out[1] - floorY, pitch = out[2], d2 = Math.min(x * x + y * y, .6638), d = Math.max(.001, Math.sqrt(d2));
  const l1 = .41, l2 = .405;
  const thigh = Math.atan2(x, y) + safeAcos((l1*l1 + d2 - l2*l2) / (2*l1*d));
  const knee = Math.PI - safeAcos((l1*l1 + l2*l2 - d2) / (2*l1*l2));
  out[0] = thigh; out[1] = knee; out[2] = pitch - (thigh - knee);
  return out;
}

// Symmetric cycles, sampled from CMU, evaluated continuously at the distance-driven phase.
function harmonic(a, c, s, c2, s2) { return a[0] + a[1]*c + a[2]*s + a[3]*c2 + a[4]*s2; }
export function gaitUpper(phase, cycle, run, out) {
  const w = phase * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(2*w), s2 = Math.sin(2*w);
  const t = smooth(.8, 1.3, cycle);
  for (let i = 0; i < 2; i++) {
    out[i] = mix(mix(harmonic(GAIT.slow[i],c,s,c2,s2), harmonic(GAIT.walk[i],c,s,c2,s2), t), harmonic(GAIT.run[i],c,s,c2,s2), run);
  }
  return out;
}

// Resolve both IK legs and both mocap arms once per visible instance. Three
// texels carry the result, avoiding trigonometry and IK per mesh vertex.
export function writeGait(data, offset, ankle, upper) {
  const amp = data[offset+5]; if (amp <= .001) return;
  const phase = data[offset+4], cycle = data[offset+6], run = data[offset+10], packed = data[offset+59];
  const left = packed ? (Math.floor(packed/256)-128)*.004 : 0, right = packed ? (packed%256-128)*.004 : 0;
  const hip = .90 + gaitBob(phase,cycle,run,amp) + Math.min(0,left,right)*.45*amp;
  for (let side=0; side<2; side++) {
    const u = phase + side*.5, i = offset + 60 + side*4;
    gaitAngles(u,cycle,run,hip,ankle,side ? right : left);
    data[i] = ankle[0]; data[i+1] = 0; data[i+2] = ankle[1]; data[i+3] = ankle[2];
    gaitUpper(u,cycle,run,upper);
    data[offset+68+side*2] = upper[0]; data[offset+69+side*2] = upper[1];
  }
}
