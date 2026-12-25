// Facades of Via delle Moline as the map has them (data/t), and the places on them. Each face is [a, b] with a the end
// nearer to Via Oberdan; `side` says on which hand of the street it is. Shared by layers/moline.js (the fronts),
// layers/moline-locali.js (the walk-in places) and lib/luoghi-fronts.js (no generic awnings or boards on these walls).
import { frameAt } from './verdi-kit.js';

export const FACES = {
  sw1: [[270.6, -518.8], [283.1, -517.1], 'sw'], sw2: [[283.1, -517.1], [299.1, -512.4], 'sw'], sw3: [[300.4, -511.6], [314.6, -502.7], 'sw'],
  sw4: [[314.6, -502.7], [331.8, -491.1], 'sw'], sw5: [[331.8, -491.1], [351.7, -477.9], 'sw'], sw6: [[351.7, -477.9], [367.8, -467.6], 'sw'],
  sw7: [[372.4, -464.3], [391, -451.1], 'sw'], sw8: [[391, -451.1], [421.7, -427.4], 'sw'], sw9: [[421.7, -427.4], [426.7, -420.4], 'sw'],
  ne1: [[276.7, -536.2], [290.2, -529.7], 'ne'], ne2: [[290.2, -529.7], [297.1, -526.6], 'ne'], ne3: [[297.5, -527.6], [312.3, -519.1], 'ne'],
  ne4: [[321.9, -506.5], [330.9, -499.3], 'ne'], ne5: [[330.9, -499.3], [335.12, -496.58], 'ne'],
  portico: [[336.74, -499.1], [371.82, -476.7], 'ne'],
  stanze: [[389.1, -493.2], [377.4, -469.3], 'borgo'],
  fl1: [[377.4, -469.3], [389.6, -460.6], 'ne'], fl2: [[389.6, -460.6], [403.7, -450.6], 'ne'], fl3: [[403.7, -450.6], [415.4, -441.9], 'ne'],
  fl4: [[415.4, -441.9], [423.2, -433.9], 'ne'], fl5: [[423.2, -433.9], [431.4, -424.8], 'ne'],
  oberdan: [[268.7, -503.2], [270.6, -518.8], 'ob'],
};

// Local frame of a face, origin at its middle: +x to the right seen from the street, +z out of the wall. at(m) gives the
// local x of a spot m metres from end a, whichever way round that is.
const CENTRE = { sw: [1, -1], ne: [-1, 1], borgo: [-1, -.5], ob: [-1, 0] };      // which way the street lies from each side
export function face(name) {
  const [a, b, side] = FACES[name], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  let n = [-u[1], u[0]]; if (n[0] * CENTRE[side][0] + n[1] * CENTRE[side][1] < 0) n = [-n[0], -n[1]];
  const F = frameAt([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n[0], n[1]), s = F.to(...b)[0] > 0 ? 1 : -1;
  return { a, b, L, n, F, at: m => s * (m - L / 2), s };
}

// Walk-in places: face, metres along it from end a to the middle of the front, half width, depth, storey height
export const PLACES = {
  gelateria: { face: 'ne3', m: 11, half: 2.3, depth: 4.6, H: 3.3 },
  bottega: { face: 'sw3', m: 8, half: 2.6, depth: 6.2, H: 3.3 },
  orsa: { face: 'sw6', m: 14.6, half: 3.4, depth: 7.5, H: 3.4 },
  bounty: { face: 'sw7', m: 9, half: 3.8, depth: 8, H: 3.4 },
  lemoline: { face: 'sw8', m: 19.5, half: 4, depth: 5.8, H: 4.2 },
  stanze: { face: 'stanze', m: 18.5, half: 4.6, depth: 7.8, H: 7.6 },
  lebanon: { face: 'sw5', m: 19.4, half: 1.6, depth: 4.8, H: 3.2 },
  bombo: { face: 'sw8', m: 8.6, half: 1.7, depth: 4.6, H: 3.2 },
  teatro: { face: 'fl4', m: 4.2, half: 3.8, depth: 9, H: 4.6 },
};
// stretches of a face taken by a place, in metres from end a
export const taken = name => Object.values(PLACES).filter(p => p.face === name).map(p => [p.m - p.half - .1, p.m + p.half + .1]);
