// The floor of Porta Galliera: the passage and the footbridge over the moat. The elevation model has the real moat, which starts
// half way through the passage and is five metres deep, so the way through has a height of its own, level with the piazza.
const SW = [127.3, -1136.7], L = Math.hypot(19.1, 6.1), dx = 19.1 / L, dz = 6.1 / L;
export const Y0 = -15.45;                                                     // the threshold, in elevation-model metres
export const local = (x, z) => [(x - SW[0]) * dx + (z - SW[1]) * dz, -(x - SW[0]) * dz + (z - SW[1]) * dx];      // u along the front, w out to the south
export const at = (u, w) => [SW[0] + dx * u - dz * w, SW[1] + dz * u + dx * w];
export const DECK = { south: 1, door: -17.36, far: -33.6, end: -40, passage: [7.5, 12.5], bridge: [8.3, 11.95] };
const PROFILE = [[1, Y0], [0, Y0], [-17.36, -15.55], [-33.6, -15.85], [-40, -16.02]];
export function deck(w) { for (let i = 1; i < PROFILE.length; i++) { const [a, p] = PROFILE[i-1], [b, q] = PROFILE[i]; if (w >= b) return p + (q - p) * Math.min(1, Math.max(0, (a - w) / (a - b))); } return PROFILE.at(-1)[1]; }
export function span(w) { return w > DECK.south || w < DECK.end ? null : w >= DECK.door ? DECK.passage : DECK.bridge; }
// height of the floor above the ground at (x, z); 0 elsewhere
export function lift(x, z, H) { const [u, w] = local(x, z), s = span(w); return !s || u < s[0] || u > s[1] ? 0 : Math.max(0, deck(w) - H(x, z)); }
