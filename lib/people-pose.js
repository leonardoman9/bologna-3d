// Poses as lists of joint angles (radians). Whatever a person does next, the angles glide from the old pose to the new one.
import { ROW } from './people-shader.js';
import { WALL_STEP } from './wall-step-data.js';
export const P0 = ROW.pitch, NP = 32;                // pose values start here in a person's row
const K = {}; for (const k in ROW) if (ROW[k] >= P0) K[k] = ROW[k] - P0; export { K };
const REST = { aLp: .02, aRp: .02, aLo: .11, aRo: .11, aLe: .22, aRe: .22, aLt: -.12, aRt: .12, swL: 1, swR: 1, lLo: .015, lRo: .015 };
const make = o => { const f = new Float32Array(NP), q = { ...REST, ...o }; for (const k in q) f[K[k]] = q[k]; return f.subarray(0, 30); };           // belly and style (the last two) belong to the person, not to the pose
export const POSE = {
  stand: make({}),
  pray: make({ aLp: .50, aRp: .50, aLo: .02, aRo: .02, aLe: 1.75, aRe: 1.75, aLt: -.95, aRt: .95, nod: .30, pitch: .05, swL: 0, swR: 0 }),                      // hands joined
  kneel: make({ drop: .40, lLp: .06, lRp: .06, lLk: 1.62, lRk: 1.62, lLf: 0, lRf: 0, aLp: .62, aRp: .62, aLo: .02, aRo: .02, aLe: 1.65, aRe: 1.65, aLt: -.95, aRt: .95, nod: .28, pitch: .08, swL: 0, swR: 0 }),
  hipL: make({ shift: -.035, roll: -.03, lRk: .22, lRp: .16, lRf: .05, lRo: .06, aRe: .35, aLp: -.02 }),
  hipR: make({ shift: .035, roll: .03, lLk: .22, lLp: .16, lLf: .05, lLo: .06, aLe: .35, aRp: -.02 }),
  pockets: make({ shift: .02, aLp: -.10, aRp: -.10, aLo: .24, aRo: .24, aLe: .62, aRe: .62, aLt: -.75, aRt: .75, swL: .15, swR: .15 }),
  crossed: make({ aLp: .42, aRp: .36, aLo: .05, aRo: .05, aLe: 1.72, aRe: 1.62, aLt: -1.12, aRt: 1.10, swL: 0, swR: 0, shift: -.02 }),
  behind: make({ pitch: .10, aLp: -.52, aRp: -.52, aLo: .12, aRo: .12, aLe: .72, aRe: .72, aLt: -1.65, aRt: 1.65, swL: .05, swR: .05, nod: .05 }),      // hands behind the back: every Bolognese pensioner at a building site
  phone: make({ aRp: .56, aRo: .04, aRt: .38, aRe: 1.95, hRt: 1.25, nod: .48, pitch: .05, swR: .08 }),
  call: make({ aRp: .62, aRo: .30, aRt: -.12, aRe: 2.30, swR: 0, tip: .08 }),
  photo: make({ aRp: 1.16, aRo: .02, aRt: .42, aRe: 1.42, aLp: 1.14, aLo: .02, aLt: -.46, aLe: 1.44, hRt: 1.45, hLt: -1.2, nod: -.12, swL: 0, swR: 0 }),
  shoot: make({ aRp: 1.48, aRo: .06, aRt: .30, aRe: .24, hRt: 1.45, nod: -.04, swR: 0 }),                          // the player, taking a picture with the phone at arm's length
  drink: make({ aRp: .30, aRo: .10, aRt: .30, aRe: 1.45, swR: .1, shift: .03, lLk: .16, lLp: .10 }),
  sip: make({ aRp: .86, aRo: .22, aRt: .42, aRe: 2.05, nod: -.14, swR: 0 }),
  carry: make({ aLp: .06, aRp: .06, aLo: .07, aRo: .07, aLe: 1.5, aRe: 1.5, aLt: -.12, aRt: .12, swL: 0, swR: 0 }),      // both forearms forward, under a load
  cane: make({ aRp: .20, aRo: .10, aRe: .16, swR: .35, pitch: .17, nod: .10 }),
  push: make({ aLp: .50, aRp: .50, aLo: .08, aRo: .08, aLe: .72, aRe: .72, aLt: -.10, aRt: .10, swL: 0, swR: 0, pitch: .06 }),
  bike: make({ aLp: .62, aLo: .42, aLe: .62, aLt: .15, aRp: .80, aRo: -.05, aRt: .95, aRe: .62, swL: 0, swR: 0, pitch: .05 }),        // one hand on each end of the handlebar, bike on the left
  pull: make({ aRp: -.42, aRo: .12, aRe: .10, swR: .08 }),
  lead: make({ aRp: .30, aRo: .12, aRe: .55, swR: .15 }),
  sit: make({ drop: .46, lLp: 1.48, lRp: 1.48, lLk: 1.46, lRk: 1.46, lLo: .07, lRo: .07, aLp: .42, aRp: .42, aLe: .78, aRe: .78, aLt: -.15, aRt: .15, pitch: .04, swL: 0, swR: 0 }),
  ground: make({ drop: .80, lLp: 2.22, lRp: 2.05, lLk: 1.95, lRk: 1.60, lLf: -.27, lRf: -.45, lLo: .14, lRo: .16, pitch: .20, aLp: 1.02, aRp: 1.0, aLe: .62, aRe: .75, aLt: -.35, aRt: .35, swL: 0, swR: 0 }),
  groundBack: make({ drop: .80, lLp: 1.62, lRp: 2.05, lLk: .16, lRk: 1.60, lLf: .1, lRf: -.45, lLo: .08, lRo: .12, pitch: -.30, aLp: -.62, aRp: -.62, aLo: .28, aRo: .28, aLe: .06, aRe: .06, nod: .22, swL: 0, swR: 0 }),
  tumble: make({ drop: .60, pitch: .7, lLp: 1.3, lRp: .9, lLk: 1.5, lRk: 1.2, aLp: 1.1, aRp: 1.2, aLe: 1.3, aRe: 1.2, aLo: .5, aRo: .5, nod: .5, swL: 0, swR: 0 }),
  rolling: make({ tilt: 1.46, drop: .80, pitch: .35, nod: .5, lLp: .75, lRp: .55, lLk: 1.15, lRk: .95, aLp: 1.0, aRp: 1.1, aLo: .15, aRo: .15, aLe: 1.85, aRe: 1.8, aLt: -.6, aRt: .6, swL: 0, swR: 0 }),
  crouch: make({ drop: .42, pitch: .75, lLp: 1.62, lLk: 1.85, lRp: .95, lRk: 1.75, lLf: .2, lRf: .75, aLp: .95, aRp: 1.1, aLe: .25, aRe: .35, nod: -.35, swL: 0, swR: 0 }),
  leap: make({ aLp: .9, aRp: .6, aLo: 1.0, aRo: 1.1, aLe: .9, aRe: .9, lLp: .8, lLk: 1.1, lRp: -.2, lRk: .5, pitch: .2, swL: 0, swR: 0 }),
  wall: make({ aLp: -.14, aRp: -.14, aLo: 1.42, aRo: 1.42, aLe: .10, aRe: .10, lLo: .15, lRo: .15, pitch: -.10, nod: -.06, swL: 0, swR: 0 }),      // flat against a wall, arms spread, as something drives past
  startle: make({ aLp: .55, aRp: .55, aLo: .35, aRo: .35, aLe: 1.5, aRe: 1.5, pitch: -.08, drop: .02, swL: .3, swR: .3 }),
  guard: make({ aLp: .75, aRp: .8, aLo: .06, aRo: .06, aLe: 2.0, aRe: 2.0, aLt: -.22, aRt: .22, pitch: -.07, nod: .12, drop: .03, swL: 0, swR: 0, shift: .02 }),      // somebody being hit covers up with both arms
  fist: make({ aRp: 1.95, aRo: .25, aRe: 1.25, aRt: -.1, aLp: .1, aLo: .35, aLe: .5, pitch: .12, nod: -.08, swR: 0, shift: .02 }),
};
// Knocked down with no ragdoll to spare (or too far off to tell): four ways each of being in the air and of lying, by the
// person's seed, with the arms kept in — never all the same, never spread like a shop dummy.
const lie = list => list.map(make), down = { swL: 0, swR: 0 };
POSE.flails = lie([
  { aLp: 1.0, aRp: .5, aLo: .45, aRo: .35, aLe: 1.2, aRe: .9, lLp: .5, lLk: .7, lRk: .3, pitch: -.15 }, { aLp: .4, aRp: 1.1, aLo: .3, aRo: .5, aLe: 1.6, aRe: .8, lRp: .4, lRk: .8, lLk: .3, pitch: .1 },
  { aLp: 1.2, aRp: 1.05, aLo: .2, aRo: .25, aLe: 1.5, aRe: 1.7, lLp: .8, lLk: 1.1, lRp: .3, lRk: .6, pitch: .25 }, { aLp: -.4, aRp: .9, aLo: .5, aRo: .3, aLe: .6, aRe: 1.3, lLp: -.2, lLk: .5, lRp: .6, lRk: .9, pitch: -.2 },
].map(o => ({ ...o, ...down })));
POSE.backs = lie([
  { lLp: .25, lLk: .45, lRo: .16, aLo: .35, aRo: .5, aLe: .5, aRe: .4 }, { lRp: .5, lRk: .9, aLo: .2, aRo: .3, aLe: 1.5, aRe: .2, aLp: .25 },
  { lLp: .15, lLk: .2, aLo: .5, aRo: .18, aLe: .2, aRe: 1.2, aRp: .2 }, { lLp: .45, lRp: .35, lLk: .8, lRk: .7, aLo: .25, aRo: .25, aLe: 1.1, aRe: 1.0, aLp: .2, aRp: .2 },
].map(o => ({ tilt: -1.50, drop: .82, ...o, ...down })));
POSE.fronts = lie([
  { lLk: .35, lRo: .14, aLo: .4, aRo: .35, aLp: .9, aRp: .7, aLe: 1.6, aRe: 1.7, nod: -.3 }, { lRk: .8, aLo: .25, aRo: .45, aLp: .2, aRp: 1.0, aLe: .4, aRe: 1.5, nod: -.2 },
  { lLk: .2, lRk: .2, aLo: .16, aRo: .14, aLp: .1, aRp: .15, aLe: .25, aRe: .3, nod: -.15 }, { lLp: .35, lLk: .9, aLo: .5, aRo: .3, aLp: 1.1, aRp: .4, aLe: 1.5, aRe: .8, nod: -.25 },
].map(o => ({ tilt: 1.50, drop: .81, ...o, ...down })));
POSE.flail = POSE.flails[0]; POSE.back = POSE.backs[0]; POSE.front = POSE.fronts[0];
// Backward mocap step, synchronized with the retreat along the street. Blend the
// legs in and out of the selected standing pose, keeping the arms available to brace.
export function wallStep(progress, pose, distance) {
  const frame = Math.min(24, Math.max(0, progress * 24));
  const i = Math.floor(frame) * 10, j = Math.min(i + 10, 240), mix = frame % 1;
  if (pose) {
    const weight = Math.min(1, progress * 6, (1-progress) * 6, distance / .9);
    pose[K.drop] += (WALL_STEP[i+1] + (WALL_STEP[j+1]-WALL_STEP[i+1])*mix - pose[K.drop])*weight;
    for (let k = 0; k < 8; k++) {
      const angle = WALL_STEP[i+2+k] + (WALL_STEP[j+2+k]-WALL_STEP[i+2+k])*mix;
      pose[K.lLp+k] += (angle - pose[K.lLp+k])*weight;
    }
  }
  return WALL_STEP[i] + (WALL_STEP[j]-WALL_STEP[i])*mix;
}

// Movements added on top while a pose is held. o = output angles (targets), t = time, r = the person's own 0..1
export function gesture(o, kind, t, r, on) {
  const s = Math.sin, a = t * (2.1 + r) + r * 40;
  if (kind === 1) { const k = on; o[K.aRp] += k * (.42 + .22 * s(a)); o[K.aRe] += k * (.95 + .45 * s(a * 1.31 + 1)); o[K.aRo] += k * (.16 + .16 * s(a * .7)); o[K.hRt] += k * .8; if (r > .4) { o[K.aLp] += k * (.36 + .2 * s(a * 1.13 + 2)); o[K.aLe] += k * (.9 + .4 * s(a * .93)); o[K.aLo] += k * .14; o[K.hLt] -= k * .7; } o[K.nod] += k * .06 * s(a * 1.7); o[K.turn] += k * .12 * s(a * .43); }   // talking with the hands
  else if (kind === 2) { o[K.nod] += .05 + .07 * Math.max(0, s(a * 1.2)) * (s(a * .21) > 0 ? 1 : 0); o[K.turn] += .10 * s(a * .27); }           // listening, nodding
  else if (kind === 3) { o[K.aRe] += .28 * s(t * 11 + r * 9); o[K.aRp] += .12 * s(t * 11 + r * 9); }                                          // shaking a fist
  else if (kind === 4) { o[K.turn] += .55 * s(a * .19) * (s(a * .07) > -.2 ? 1 : .2); o[K.nod] += .06 * s(a * .31); }                          // looking around
  o[K.pitch] += .012 * s(t * 1.5 + r * 30); o[K.shift] += .010 * s(t * .45 + r * 50);                                                          // breathing, shifting weight
}
