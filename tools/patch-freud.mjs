// Bar Freud, Piazza Verdi 4/a: the arcade of Palazzo Bentivoglio goes on west of the Via Petroni passage, and the bar is
// under it. OpenStreetMap does not map it, so carve it into the footprint as tools/patch-scuderia.mjs does for the rest of
// the front, and set out the bar's own black chairs where the generic cafe tables and umbrellas were.
// Run after build-city, patch-scuderia and build-props; running it twice is harmless.
import fs from 'node:fs';
import { plan, borders, inPoly, area2 } from '../lib/portico-plan.js';
const DEPTH = 3.2, W = [582.7, -233.6], M = [604.4, -245.6], E = [641.1, -264.8];
const same = (q, p) => Math.hypot(q[0] - p[0], q[1] - p[1]) < .2;
const frame = (a, c) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], v = [-u[1], u[0]]; return { L, at: (s, d) => [a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d] }; };

const file = 'data/t/0_-1.json', T = JSON.parse(fs.readFileSync(file));
let b;
for (const k in T) for (const q of T[k].b) if (q.p[0].some(p => same(p, M)) && q.p[0].some(p => same(p, E))) b = q;
if (!b || b.gf?.look !== 'scuderia') throw new Error('run tools/patch-scuderia.mjs first');
const i = b.p[0].findIndex(p => same(p, W));
if (i < 0 || !same(b.p[0][i + 1], M)) throw new Error('unexpected ring order');
if (b.w[0][i] !== '1') {
  b.w[0] = b.w[0].slice(0, i) + '1' + b.w[0].slice(i + 1);
  const zones = [[W, M], [M, E]].map(([a, c]) => { const F = frame(a, c); return [F.at(0, -.05), F.at(F.L, -.05), F.at(F.L, DEPTH), F.at(0, DEPTH)]; });
  const res = plan(b, zones, b.gf.q.map(p => p[0]));
  const others = Object.values(T).flatMap(s => s.b).filter(o => o !== b && o.p[0].some(p => Math.hypot(p[0] - 610, p[1] + 250) < 80));
  const around = (x, z) => { let r = 0; for (const o of others) { if (o.h < 2.2 || !inPoly(x, z, o.p)) continue; if (!o.gf || o.gf.g.some(s => inPoly(x, z, s))) return 1; r = 2; } return r; };
  const E2 = r => r.map((p, k) => [p, r[(k + 1) % r.length]]), lines = others.flatMap(o => [...o.p.flatMap(E2), ...(o.gf ? [...o.gf.f, ...o.gf.q].flat().flatMap(E2) : [])]);
  b.gf = borders(b, res, around, lines, DEPTH + .1); b.gf.d = DEPTH; b.gf.look = 'scuderia';
  fs.writeFileSync(file, JSON.stringify(T));
}
// the west end of the arcade is closed: the opening there led into an empty corner behind the neighbouring houses
if (b.gf.o.some(o => o[1] === 25 && o[4] === 2)) { b.gf.o = b.gf.o.filter(o => !(o[1] === 25 && o[4] === 2)); fs.writeFileSync(file, JSON.stringify(T)); }
console.log('floor m2', Math.round(b.gf.f.reduce((s, p) => s + p.reduce((t, r) => t + area2(r), 0), 0)), 'openings', JSON.stringify(b.gf.o), b.w[0]);

// ---- the dehors: under the arches and on the paving in front of them, black plastic chairs round square tables (variant 99)
const pfile = 'data/props/0_-1.json', P = JSON.parse(fs.readFileSync(pfile)), F = frame(W, M);
const local = (x, z) => [(x - W[0]) * (M[0] - W[0]) / F.L + (z - W[1]) * (M[1] - W[1]) / F.L, -(x - W[0]) * (M[1] - W[1]) / F.L + (z - W[1]) * (M[0] - W[0]) / F.L];   // [along, into the building]
const mine = (x, z) => { const [s, d] = local(x, z); return s > -.5 && s < 20.5 && d < DEPTH + .1 && d > -8.6; };
for (const k in P) { const c = P[k]; if (!c?.p) continue; const [ci, cj] = k.split(',').map(Number);
  for (const type of ['table', 'chair', 'parasol', 'planter', 'menu']) { const a = c.p[type]; if (!a) continue; const keep = [];
    for (let n = 0; n < a.length; n += 4) if (!mine(ci * 500 + a[n] / 100, cj * 500 + a[n + 1] / 100)) keep.push(...a.slice(n, n + 4));
    c.p[type] = keep; } }
const cell = P['1,-1'].p, put = (type, s, d, yaw) => { const [x, z] = F.at(s, d); (cell[type] ||= []).push(Math.round((x - 500) * 100), Math.round((z + 500) * 100), Math.round(yaw * 57.2958), 99); };
// [along the front from the west corner, into the building (negative: out on the square), chairs as angles round the table]
const TABLES = [[8.9, 1.25, [1.57, 4.71]], [10.6, -1.5, [0, 1.6, 3.2, 4.7]], [13.3, -2.3, [.5, 2.1, 3.7]], [14.15, 1.2, [1.57, 4.71]], [15.9, -1.3, [.2, 1.8, 3.3, 4.9]], [18.6, -2.2, [.9, 2.4, 4.2]], [19.3, 1.3, [1.57, 4.71]], [9.0, -3.4, [0, 2.2, 4.2]]];
// the square in front fills with tables: rows further and further out, each a bit off the one before
for (let row = 0; row < 4; row++) for (let n = 0; n < 6; n++) TABLES.push([7.2 + n * 2.35 + (row % 2) * 1.1 + ((n * 7 + row * 3) % 5 - 2) * .12, -2.9 - row * 1.55 - ((n * 3 + row) % 4) * .1, [(n + row) % 3 * .5, 2.1 + n % 2 * .4, 4.2 + row % 2 * .5]]);
// no two on top of each other
for (let i = TABLES.length - 1; i >= 0; i--) if (TABLES.slice(0, i).some(([s, d]) => Math.hypot(s - TABLES[i][0], d - TABLES[i][1]) < 1.55)) TABLES.splice(i, 1);
// none out in the roadway at the east end of the dehors
for (let i = TABLES.length - 1; i >= 0; i--) if (TABLES[i][0] > 17.5 && TABLES[i][1] < -3 || TABLES[i][1] < -7.2) TABLES.splice(i, 1);
const yaw0 = Math.atan2(-(M[1] - W[1]), M[0] - W[0]);
for (const [s, d, chairs] of TABLES) { put('table', s, d, yaw0); for (const a of chairs) { const [x, z] = F.at(s, d), A = yaw0 + a, cx = x - Math.sin(A) * .68, cz = z - Math.cos(A) * .68, [cs, cd] = local(cx, cz); put('chair', cs, cd, A + Math.PI); } }
fs.writeFileSync(pfile, JSON.stringify(P));
console.log('dehors tables', TABLES.length);
