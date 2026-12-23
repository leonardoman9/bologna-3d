// Getting up off the ground, one movement through a few supported positions: from the back by way of elbows and sitting,
// from the front by way of a push-up and all fours, then one knee, a crouch and standing. It starts from exactly the
// position the body came to rest in and is a smooth curve through the rest, so nothing jumps.
import { POSE, K } from './people-pose.js';
const key = o => { const f = new Float32Array(30); f.set(POSE.stand); for (const k of ['aLp', 'aRp', 'aLo', 'aRo', 'aLe', 'aRe', 'aLt', 'aRt', 'lLo', 'lRo']) f[K[k]] = 0; for (const k in o) f[K[k]] = o[k]; f[K.swL] = f[K.swR] = 0; return f; };
const KNEEL = key({ drop: .50, pitch: .48, nod: .25, lLp: 1.5, lLk: 1.7, lRp: -.05, lRk: 1.75, lLo: .1, lRo: .1, aLp: .85, aLe: .45, aRp: .15, aRe: .35, aLo: .1, aRo: .25 });
const RISE = key({ drop: .19, pitch: .62, nod: .1, lLp: .85, lLk: 1.3, lRp: .5, lRk: 1.05, lLo: .08, lRo: .1, aLp: .75, aLe: .4, aRp: .5, aRe: .5, aLo: .15, aRo: .2 });
const UP = key({ aLo: .11, aRo: .11, aLe: .22, aRe: .22, aLt: -.12, aRt: .12 }); UP[K.swL] = UP[K.swR] = 1;
// [seconds after the previous one, pose]
const BACK = [
  [.55, key({ tilt: -1.22, drop: .79, pitch: .42, nod: .35, aLp: -.55, aRp: -.6, aLo: .45, aRo: .5, aLe: .45, aRe: .4, lLp: .7, lLk: 1.25, lRp: .25, lRk: .45, lRo: .15 })],
  [.6, key({ tilt: -.42, drop: .72, pitch: .42, nod: .2, aLp: -.75, aRp: -.55, aLo: .35, aRo: .4, aLe: .15, aRe: .5, lLp: 1.75, lLk: 1.95, lRp: 1.45, lRk: 1.25, lRo: .2 })],
  [.65, KNEEL], [.45, KNEEL], [.45, RISE], [.55, UP]];
const FRONT = [
  [.55, key({ tilt: 1.42, drop: .76, pitch: -.42, nod: -.45, aLp: 1.35, aRp: 1.3, aLo: .35, aRo: .4, aLe: .75, aRe: .8, lLk: .2, lRk: .45 })],
  [.6, key({ tilt: 1.3, drop: .55, pitch: .02, nod: -.3, aLp: 1.3, aRp: 1.28, aLo: .12, aRo: .14, aLe: .1, aRe: .12, lLp: 1.3, lLk: 1.55, lRp: 1.2, lRk: 1.5, lLo: .1, lRo: .1 })],
  [.7, KNEEL], [.45, KNEEL], [.45, RISE], [.55, UP]];
// on a flank: prop up on the lower elbow, turn towards the ground and get a knee under
const side = (tilt, roll) => [
  [.6, key({ tilt, side: roll * .8, drop: .72, pitch: .25, nod: .2, aLp: .7, aRp: .9, aLo: .5, aRo: .15, aLe: 1.5, aRe: .7, lLp: .9, lLk: 1.3, lRp: 1.2, lRk: 1.6 })],
  [.6, key({ tilt: tilt * .55, side: roll * .3, drop: .66, pitch: .45, aLp: .6, aRp: 1.0, aLo: .45, aRe: .3, aLe: .5, lLp: 1.55, lLk: 1.9, lRp: .9, lRk: 1.6, lRo: .2 })],
  [.55, KNEEL], [.35, KNEEL], [.45, RISE], [.55, UP]];
// came to rest sitting or half upright: a hand down, a knee under, up
const SIT = [[.55, key({ drop: .62, pitch: .55, nod: .15, lLp: 1.8, lLk: 2.0, lRp: 1.0, lRk: 1.8, aRp: .1, aRo: .5, aRe: .15, aLp: .7, aLe: .9 })], [.55, KNEEL], [.25, KNEEL], [.45, RISE], [.55, UP]];
// barely knocked over: straight up into a squat and stand
const SQUAT = key({ drop: .46, pitch: .7, nod: -.1, lLp: 1.55, lLk: 2.0, lRp: 1.45, lRk: 1.95, aLp: 1.1, aRp: 1.1, aLe: .3, aRe: .3 });
const LIGHT_BACK = [[.45, BACK[1][1]], [.4, SQUAT], [.35, RISE], [.45, UP]];
const LIGHT_FRONT = [[.35, FRONT[0][1]], [.45, SQUAT], [.35, RISE], [.45, UP]];
// badly shaken: a long moment on the knee holding the head, then unsteady on their feet
const HOLD = key({ drop: .50, pitch: .55, nod: .5, tip: .15, lLp: 1.5, lLk: 1.7, lRp: -.05, lRk: 1.75, aRp: 1.7, aRo: .35, aRe: 2.2, aRt: -.4, aLp: .85, aLe: .45 });
const SWAY = (roll, turn) => key({ drop: .07, pitch: .35, roll, turn, nod: .35, lLp: .35, lLk: .5, lRp: .1, lRk: .3, lLo: .14, lRo: .14, aRp: 1.4, aRo: .3, aRe: 2.0, aLo: .45, aLe: .3 });
const DAZED = [[.9, HOLD], [1.1, HOLD], [.8, RISE], [.6, SWAY(.16, .3)], [.65, SWAY(-.14, -.25)], [.8, UP]];
const hurt = seq => [...seq.slice(0, -4), ...DAZED];
const MIRROR = [['aLp', 'aRp'], ['aLo', 'aRo'], ['aLe', 'aRe'], ['lLp', 'lRp'], ['lLo', 'lRo'], ['lLk', 'lRk'], ['lLf', 'lRf']].map(([a, b]) => [K[a], K[b]]);
const flip = f => { const g = f.slice(); for (const [a, b] of MIRROR) { g[a] = f[b]; g[b] = f[a]; } g[K.aLt] = -f[K.aRt]; g[K.aRt] = -f[K.aLt]; return g; };
const flipped = new Map();
const mirrored = s => { let f = flipped.get(s); if (!f) flipped.set(s, f = s.map(([d, p]) => [d, flip(p)])); return f; };
const made = new Map(), once = (k, make) => made.get(k) || made.set(k, make()).get(k);

// which way up: from the position the body is in (tilt: forward or back, side: rolled about its own length),
// how hard it was hit (force, m/s) and the person's own habit (seed)
export function sequence(q, onBack, seed, force) {
  const tilt = q[K.tilt], roll = q[K.side], mirror = seed * 7 % 1 < .5;
  let seq;
  if (Math.abs(tilt) < .75) seq = SIT;
  else if (Math.abs(roll) > .7 && Math.abs(roll) < 2.4) { const t = Math.sign(tilt) * 1.42, r = Math.sign(roll) * 1.3; seq = once('s' + t + r, () => side(t, r)); if (force > 8) seq = once('hs' + t + r, () => hurt(seq)); return seq; }
  else if (force < 3.6 && seed < .7) seq = onBack ? LIGHT_BACK : LIGHT_FRONT;
  else seq = onBack ? BACK : FRONT;
  if (force > 8 && seq !== SIT) seq = once('h' + (onBack ? 'b' : 'f'), () => hurt(seq));
  return mirror ? mirrored(seq) : seq;
}
export const duration = seq => seq.reduce((a, k) => a + k[0], 0);
// pose at time t (Catmull-Rom through `from` and the keys), written into q
export function pose(q, from, seq, t) {
  let i = 0; while (i < seq.length - 1 && t > seq[i][0]) t -= seq[i++][0];
  const u = Math.min(1, t / seq[i][0]), a = i > 1 ? seq[i-2][1] : from, b = i ? seq[i-1][1] : from, c = seq[i][1], d = (seq[i+1] || seq[i])[1], u2 = u*u, u3 = u2*u;
  for (let j = 0; j < 30; j++) {
    const m1 = i ? (c[j] - a[j]) * .3 : 0, m2 = i < seq.length - 1 ? (d[j] - b[j]) * .3 : 0;
    q[j] = (2*u3 - 3*u2 + 1)*b[j] + (u3 - 2*u2 + u)*m1 + (-2*u3 + 3*u2)*c[j] + (u3 - u2)*m2;
  }
}
