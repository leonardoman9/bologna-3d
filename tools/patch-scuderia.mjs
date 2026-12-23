// The real Scuderie Bentivoglio on Piazza Verdi have a portico along their whole front, which OpenStreetMap does not map as
// an arcade. Carve it into the footprint the way build-city does for the others; lib/portico.js then draws it with its own look.
// Needed after every build-city; running it twice is harmless.
import fs from 'node:fs';
import { plan, borders, inPoly, area2 } from '../lib/portico-plan.js';
const file = 'data/t/0_-1.json', T = JSON.parse(fs.readFileSync(file)), DEPTH = 3.2;
const same = (q, x, z) => Math.hypot(q[0] - x, q[1] - z) < .2;
let cell, b;
for (const k in T) for (const q of T[k].b) if (q.p[0].some(p => same(p, 604.4, -245.6)) && q.p[0].some(p => same(p, 641.1, -264.8))) { cell = T[k]; b = q; }
if (!b) throw new Error('Scuderie footprint not found');
if (b.gf?.look !== 'scuderia') {
  const ri = 0, i = b.p[0].findIndex(p => same(p, 604.4, -245.6)), a = b.p[0][i], c = b.p[0][i + 1];
  if (!same(c, 641.1, -264.8)) throw new Error('unexpected ring order');
  b.w[ri] = b.w[ri].slice(0, i) + '1' + b.w[ri].slice(i + 1);
  const L = Math.hypot(c[0] - a[0], c[1] - a[1]), u = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], v = [-u[1], u[0]];
  const at = (s, d) => [a[0] + u[0] * s + v[0] * d, a[1] + u[1] * s + v[1] * d];
  const zone = [at(0, -.05), at(L, -.05), at(L, DEPTH), at(0, DEPTH)];
  const res = plan(b, [zone], (b.gf?.q || []).map(p => p[0]));
  const others = Object.values(T).flatMap(s => s.b).filter(o => o !== b && o.p[0].some(p => Math.hypot(p[0] - 625, p[1] + 255) < 70));
  const around = (x, z) => { let r = 0; for (const o of others) { if (o.h < 2.2 || !inPoly(x, z, o.p)) continue; if (!o.gf || o.gf.g.some(s => inPoly(x, z, s))) return 1; r = 2; } return r; };
  const E = r => r.map((p, k) => [p, r[(k + 1) % r.length]]), lines = others.flatMap(o => [...o.p.flatMap(E), ...(o.gf ? [...o.gf.f, ...o.gf.q].flat().flatMap(E) : [])]);
  b.gf = borders(b, res, around, lines, DEPTH + .1); b.gf.d = DEPTH; b.gf.look = 'scuderia';
  fs.writeFileSync(file, JSON.stringify(T));
}
console.log('floor m2', Math.round(b.gf.f.reduce((s, p) => s + p.reduce((t, r) => t + area2(r), 0), 0)), 'openings', JSON.stringify(b.gf.o), 'inner', b.gf.i.length, b.w[0]);
