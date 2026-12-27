// Map objects (OpenStreetMap ids) drawn by the hand-made places instead of the generic city. tools/build-city.mjs moves them to landmarks.json.
export const OWN = {
  maggiore: [149040794, 149040903, 149041187, 1173957347, 149041036, 149041256, 149034701, 149040859, 149040845, 149041070, 149041465, 149041270, 1378352710, 149040751],
  ravegnana: [148889161, 148889872, 148889711, 148889976, 148889977, 148889944, 148889541, 148845016, 148845103, 149034542],
  domenico: [328022875, 149478699],
  francesco: [148875188, 148875205, 148875271, 148875243, 148875306, 148875235, 148875489, 1195601851, 1195601852, 1195601853],
  servi: [2017337, 149647422, 149647393, 149647561],
  giacomo: [554723324, 554723325, 148889985],
  chiese: [325434925, 149211227, 325434924, 149034749, 1232930924, 149482610, 149482218, 149482574, 1234586618, 149026744],
  torri: [149211251, 149211257, 149211222, 149041210],
  stefano: [148846373, 148846499, 148846496, 148845077, 148845102, 148845013, 148845001, 148845012, 148845003, 148845129, 148846390, 2007004,      // palaces round the square
    1192911978, 148848170, 1192619248, 148848010, 148847983, 148848184, 148848120, 148848183, 2007050, 148847959, 148848161, 148848157],           // the Seven Churches
  teatro: [148753535],
  donato: [148881608],
  conservatorio: [148889211, 148889610, 148889429, 148889392, 2007796],
  stadio: [1694317],
  autostazione: [19201185],
  scaravilli: [2005836],
};
// Second copies of the same buildings in the map, not wanted at all
export const SKIP = [2015044, 149041496, 149041503, 149041507, 148753067, 16130430, 16130431, 148848000, 148848036, 148848040, 148848068, 148848075, 148848099, 148848165, 148848175, 2007049, 148845133];
// Circles where the places plant their own trees: x, z, radius
export const NO_TREES = [[446, 200, 34], [446, 178, 14]];
// Buildings that are nothing but a portico, open from side to side: [ring, edge, kind] of the open edges, 5 arcade, 2 open end
export const OPEN = { 2017337: [[0, 0, 2], [0, 1, 5], [0, 13, 5], [0, 14, 5], [0, 15, 5], [1, 0, 5], [1, 1, 5], [1, 2, 5], [1, 3, 5]], 148889711: [[0, 0, 5], [0, 5, 2], [0, 6, 5]] };

// Porticoes missing from the source footway tags: preserve the open arcade floor and its real inner wall.
const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const towards = (a, b, d) => { const t = d / length(a, b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
export function monumentGroundFloor(b) {
  const p = b.p[0];
  if (b.id === 148753535) {
    const i = p.findIndex((a, k) => length(a, p[(k + 1) % p.length]) > 40), j = (i + 1) % p.length, a = p[i], q = p[j], before = (i + p.length - 1) % p.length, after = (j + 1) % p.length, depth = 4.4;
    const A = towards(a, p[before], depth), Q = towards(q, p[after], depth), L = length(a, q), last = length(p[before], a);
    const shell = p.map((v, k) => k === i ? A : k === j ? Q : v);
    b.gf = { g: [[shell]], f: [[[a, q, Q, A]]], q: [], o: [[0, before, last - depth, last, 2], [0, i, 0, L, 5], [0, j, 0, depth, 2]], i: [[A[0], A[1], Q[0], Q[1], 0]], d: depth };
  }
  if (b.id === 2005836) {      // Piazza Scaravilli: porticoes on all four sides, rooms only along the outer half of the north wing, with a passage through them
    const [a, q] = [p[6], p[0]], L = length(a, q), c = (q[0]-a[0])/L, s = (q[1]-a[1])/L, N = (u, w) => [a[0]+c*u-s*w, a[1]+s*u+c*w], D = 3.5, u0 = 23.7, u1 = 28.7;
    const W = towards(p[6], p[5], D / (((p[5][0]-a[0])*-s + (p[5][1]-a[1])*c) / length(a, p[5])));      // where the rooms meet the west wall
    const rooms = [[N(0, 0), N(u0, 0), N(u0, D), W], [N(u1, 0), N(L, 0), N(L, D), N(u1, D)]];
    // edges 5 (west), 2 and 3 (east): the porticoes next door run on into this one
    b.gf = { d: 5, g: rooms.map(r => [r]), q: [], f: [[[p[1], p[2], p[3], p[4], p[5], W, N(u0, D), N(u0, 0), N(u1, 0), N(u1, D), N(L, D)], b.p[1]]], o: [[0, 4, 0, length(p[4], p[5]), 5], [0, 5, .36, 2.64, 2], [0, 2, 3.82, length(p[2], p[3]), 2], [0, 3, 0, length(p[3], p[4]), 2], [0, 6, u0, u1, 2], ...b.p[1].map((v, i) => [1, i, 0, length(v, b.p[1][(i+1)%4]), 5])],
      i: [[W, N(u0, D)], [N(u0, D), N(u0, 0)], [N(u1, 0), N(u1, D)], [N(u1, D), N(L, D)]].map(([v, w]) => [...v, ...w, 0]) };
  }
  if (b.id === 2007796) {
    const h = b.p[1];
    const expanded = h.map((q, i) => { const a = h[(i + h.length - 1) % h.length], c = h[(i + 1) % h.length], d = 2.7 / length(a, q), e = 2.7 / length(q, c); return [q[0] + (q[0] - a[0]) * d - (c[0] - q[0]) * e, q[1] + (q[1] - a[1]) * d - (c[1] - q[1]) * e]; });
    b.gf = { g: [[p, expanded]], f: [[expanded.slice().reverse(), h]], q: [], o: h.map((a, i) => [1, i, 0, length(a, h[(i + 1) % h.length]), 5]), i: expanded.map((a, i) => [...a, ...expanded[(i + 1) % expanded.length], 0]), d: 2.7 };
  }
}
