// Getting out of a wreck, as a film of poses: from under a car on its roof (on the belly, elbow after elbow, then a knee, then
// up) and over the flank of one on its side (arms first, a knee on the metal, legs over the edge, the drop, the crouch).
// The poses are far apart in time; in between everything runs on without stopping at each one, but what stands still from
// one pose to the next (a hand on the ground, a foot) does not move at all, and a hand or foot that travels is lifted.
import { F, figure, standing } from './riders.js';
const NF = 26, LIMBS = [F.hL, F.hR, F.fL, F.fR];

// one pose. u: metres outwards from the wreck's middle; side: metres to the person's right
function poser(ox, z, dir, s) {
  const face = -dir * Math.PI / 2, film = [];
  const limb = (f, i, [u, y, side]) => { f[i] = ox + dir * u; f[i+1] = y; f[i+2] = z + dir * side; };
  const add = (t, o) => { const f = figure(); standing(f, ox + dir * o.u, z, face + (o.yaw || 0), s); f[F.y] = o.y; f[F.pitch] = o.pitch || 0; f[F.roll] = o.roll || 0; f[F.twist] = o.twist || 0; f[F.nod] = o.nod || 0; f[F.turn] = o.turn || 0; f[F.grip] = o.grip || 0; f[F.aL] = o.aL || 0; f[F.aR] = o.aR || 0;
    limb(f, F.hL, o.hL); limb(f, F.hR, o.hR); limb(f, F.fL, o.fL); limb(f, F.fR, o.fR); film.push({ t, f, sound: o.sound, drop: o.drop }); };
  const stand = (t, u, o = {}) => { const f = figure(); standing(f, ox + dir * u, z, face, s); f[F.turn] = o.turn || 0; f[F.nod] = o.nod || 0; f[F.pitch] = o.pitch || 0; film.push({ t, f }); };
  return { film, add, stand };
}

// On its roof. hw: half the width of the car; land: where one ends up standing
export function underRoof(ox, hw, z, dir, s, land) {
  const { film, add, stand } = poser(ox, z, dir, s), low = .24 * s, g = .05, toe = -1.25, u0 = hw - .95;
  // on the ceiling, shoulder down, the hands find the frame of the window
  add(0, { u: u0, y: low + .06, pitch: 1.05, roll: .25, nod: -.1, hL: [u0 + .42, .16, -.24], hR: [u0 + .38, .12, .26], fL: [u0 - .42, .14, -.14], fR: [u0 - .3, .22, .16], aL: toe, aR: toe, sound: 'thud' });
  add(.45, { u: u0 + .06, y: low + .02, pitch: 1.42, twist: .12, nod: .05, hL: [u0 + .8, g, -.22], hR: [u0 + .5, g, .26], fL: [u0 - .62, .08, -.15], fR: [u0 - .4, .1, .22], aL: toe, aR: toe });
  // three pulls, head down until it is out from under the door, one elbow after the other; the knee of the other side comes up with it
  let hl = u0 + .8, hr = u0 + .5, fl = u0 - .62, fr = u0 - .4;
  for (let i = 0; i < 3; i++) { const right = i % 2 === 0, u = u0 + .06 + (i + 1) * .42, k = right ? 1 : -1;
    if (right) { hr = u + .58; fl = u - .36; } else { hl = u + .58; fr = u - .36; }
    add(.45 + (i + 1) * .42, { u, y: low + (i > 1 ? .08 : .01), pitch: i > 1 ? 1.24 : i ? 1.38 : 1.46, twist: -k * .24, roll: k * .1, nod: i ? -.55 : -.05, turn: k * .12, hL: [hl, g, -.25], hR: [hr, g, .25], fL: [fl, .08, right ? -.27 : -.14], fR: [fr, .08, right ? .14 : .27], aL: toe, aR: toe }); }
  // clear of the car: up on hands and knees, a foot under the body, a hand on that knee, and up
  const u = u0 + 1.42, out = Math.max(land, u + .12);
  add(2.12, { u: u + .02, y: .5 * s, pitch: 1.18, nod: -.45, twist: .08, hL: [u + .5, g, -.22], hR: [u + .46, g, .22], fL: [u - .42, .08, -.13], fR: [u - .4, .08, .13], aL: toe, aR: toe });
  add(2.5, { u: u + .04, y: .52 * s, pitch: .82, nod: -.2, roll: -.06, hL: [u + .5, g + .02, -.24], hR: [u + .33, .5 * s, .15], fL: [u - .42, .08, -.13], fR: [u + .22, .085 * s, .15], aL: toe });
  add(2.88, { u: u + .1, y: .7 * s, pitch: .58, nod: -.1, hL: [u + .32, .62 * s, -.27], hR: [u + .3, .56 * s, .16], fL: [u - .34, .1, -.12], fR: [u + .22, .085 * s, .14], aL: -.7 });
  add(3.2, { u: out - .03, y: .9 * s, pitch: .2, nod: .1, roll: .05, hL: [out + .12, .82 * s, -.3], hR: [out + .1, .8 * s, .29], fL: [out - .1, .085 * s, -.11], fR: [out + .06, .085 * s, .12] });
  stand(3.5, land, { turn: .5, nod: .12 }); return film;
}

// On its side. top: height of the flank that faces the sky; H: height of the car; seatY: how high the middle of the door is; belly: down on the side of the wheels
export function overFlank(ox, top, H, seatY, z, dir, belly, s, land) {
  const { film, add, stand } = poser(ox, z, dir, s), m = belly ? -seatY : seatY, rim = belly ? -Math.min(.5, seatY - .58) : H - .22, on = top + .03, out = land;
  const lip = rim + .24, low = belly ? top : top - .16;       // the edge the legs go over; the roof is narrower than the doors
  add(0, { u: m - .06, y: top - 1.0 * s, pitch: .05, nod: -.5, hL: [m + .12, on - .12, -.28], hR: [m + .12, on - .12, .28], fL: [m - .1, top - 1.75, -.1], fR: [m, top - 1.75, .1], grip: .6 });
  add(.42, { u: m - .04, y: top - .72 * s, pitch: .12, nod: -.45, hL: [m + .2, on, -.32], hR: [m + .2, on, .32], fL: [m - .12, top - 1.42, -.1], fR: [m + .04, top - 1.28, .1], grip: .8 });
  add(.95, { u: m, y: top - .1 * s, pitch: .42, nod: -.3, hL: [m + .2, on, -.32], hR: [m + .2, on, .32], fL: [m - .22, top - .86, -.12], fR: [m - .05, top - .72, .12], grip: 1 });
  // a knee on the metal
  add(1.35, { u: m + .04, y: top + .26 * s, pitch: .85, nod: -.4, twist: -.12, roll: -.08, hL: [m + .42, on, -.27], hR: [m + .42, on, .25], fL: [m - .25, top - .42, -.12], fR: [m - .02, top + .08, .2], aL: -.6, aR: -.5, grip: .8 });
  const seat = rim - .12, mid = (m + seat) / 2;
  add(1.72, { u: mid + .02, y: top + .27 * s, pitch: .6, nod: -.25, twist: .1, hL: [seat - .02, on, -.33], hR: [seat + .02, on, .28], fL: [mid - .3, top + .08, -.12], fR: [mid + .36, top + .1, .14], aL: -.8, grip: .6 });
  // sitting on the edge, legs over it, a look down
  add(2.12, { u: seat, y: top + .11, pitch: .12, nod: .35, hL: [seat - .06, on, -.33], hR: [seat - .06, on, .33], fL: [lip + .17, low - .38, -.12], fR: [lip + .2, low - .34, .12], aL: -.25, aR: -.2, grip: .3 });
  add(2.4, { u: seat + .1, y: top + .08, pitch: .5, nod: .2, hL: [seat - .06, on, -.33], hR: [seat - .06, on, .33], fL: [lip + .17, low - .46, -.12], fR: [lip + .2, low - .44, .12], aL: -.3, aR: -.3, grip: .3 });
  // the drop: it falls as things fall, so its length follows from the height
  const from = { u: lip + .22, y: top + .02 }, down = .6 * s, fall = Math.sqrt(2 * Math.max(.2, from.y - down) / 9.8), t0 = 2.58, t1 = t0 + fall;
  add(t0, { u: from.u, y: from.y, pitch: .3, nod: .25, hL: [seat + .16, on + .1, -.42], hR: [seat + .16, on + .12, .42], fL: [lip + .28, top - .78, -.13], fR: [lip + .3, top - .74, .13], aL: -.4, aR: -.4, drop: true });
  add(t1, { u: out - .04, y: down + .1, pitch: .5, nod: .05, hL: [out + .1, down + .5, -.5], hR: [out + .1, down + .44, .5], fL: [out - .02, .085 * s, -.15], fR: [out + .04, .085 * s, .15], sound: 'thud' });
  add(t1 + .16, { u: out - .14, y: .4 * s, pitch: .98, nod: -.25, hL: [out + .34, .06, -.2], hR: [out + .16, .52 * s, .3], fL: [out - .02, .085 * s, -.15], fR: [out + .04, .085 * s, .15] });
  add(t1 + .52, { u: out - .07, y: .7 * s, pitch: .6, nod: -.15, hL: [out + .22, .5 * s, -.2], hR: [out + .2, .56 * s, .22], fL: [out - .02, .085 * s, -.15], fR: [out + .04, .085 * s, .15] });
  stand(t1 + .95, out, { turn: -.35, nod: .1 }); return film;
}

// The pose at time t, into o
export function play(film, t, o) {
  let i = 0; while (i < film.length - 2 && t > film[i+1].t) i++;
  const A = film[i], B = film[i+1], P = film[i-1], N = film[i+2], h = B.t - A.t, k = Math.max(0, Math.min(1, (t - A.t) / h)), k2 = k * k, k3 = k2 * k;
  for (let j = 0; j < NF; j++) {
    const a = A.f[j], b = B.f[j], m = (b - a) / h, m0 = P ? bend((a - P.f[j]) / (A.t - P.t), m) : 0, m1 = N ? bend(m, (N.f[j] - b) / (N.t - B.t)) : 0;
    o[j] = a * (2 * k3 - 3 * k2 + 1) + m0 * h * (k3 - 2 * k2 + k) + b * (3 * k2 - 2 * k3) + m1 * h * (k3 - k2);
  }
  if (A.drop) { const y = k2; o[F.y] = A.f[F.y] + (B.f[F.y] - A.f[F.y]) * y; o[F.x] = A.f[F.x] + (B.f[F.x] - A.f[F.x]) * k; for (const l of LIMBS) o[l+1] = A.f[l+1] + (B.f[l+1] - A.f[l+1]) * y; return o; }
  for (const l of LIMBS) { const d = Math.hypot(B.f[l] - A.f[l], B.f[l+2] - A.f[l+2]); if (d > .12 && Math.abs(B.f[l+1] - A.f[l+1]) < .1) o[l+1] += Math.min(.11, d * .22) * Math.sin(k * Math.PI); }
  return o;
}
// the slope at a pose: none if the movement stops or turns there, otherwise between the two sides, never overshooting
const bend = (a, b) => a * b <= 0 ? 0 : 2 * a * b / (a + b);
