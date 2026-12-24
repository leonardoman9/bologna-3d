// Porticoes that stand in the real street but not in OpenStreetMap's arcade ways: the city's own map of porticoes
// (tools/queries/portici-comune.json, CC BY 4.0) says which fronts have one, and they are carved the way build-city does it.
// Needed after every build-city and before patch-vie; running it twice is harmless.
// Usage: node tools/patch-portici.mjs ["Via San Vitale" ...]     (all four streets without arguments)
import fs from 'node:fs';
import { bands, plan, borders, inPoly, area2 } from '../lib/portico-plan.js';
const STREETS = process.argv.length > 2 ? process.argv.slice(2) : ['Via Zamboni', 'Via del Pratello', 'Via San Vitale', 'Via Giuseppe Petroni'];
const DEPTH = 3, P = JSON.parse(fs.readFileSync('tools/queries/portici-comune.json')).polygons;
const inside = (x, z, p) => inPoly(x, z, [p]);
const files = fs.readdirSync('data/t').map(f => ({ path: 'data/t/' + f, T: JSON.parse(fs.readFileSync('data/t/' + f)), dirty: false }));
const all = [], segs = [];
for (const f of files) for (const cell of Object.values(f.T)) { for (const b of cell.b) all.push({ b, f });
  for (const s of cell.s) if (STREETS.includes(s.n)) for (let i = 1; i < s.p.length; i++) segs.push([s.p[i - 1], s.p[i]]); }
const landmarks = JSON.parse(fs.readFileSync('data/landmarks.json')).flatMap(l => l.p ? [l.p[0]] : []);
const custom = b => b.k === 'gate' || b.gf?.look || landmarks.some(r => r.length === b.p[0].length && Math.hypot(r[0][0] - b.p[0][0][0], r[0][1] - b.p[0][0][1]) < .3);
const near = (x, z) => { let d = 1e9, at = null; for (const [a, c] of segs) { const ex = c[0] - a[0], ez = c[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))), q = [a[0] + ex * t, a[1] + ez * t], e = Math.hypot(x - q[0], z - q[1]); if (e < d) { d = e; at = { q, u: [ex / (Math.hypot(ex, ez) || 1), ez / (Math.hypot(ex, ez) || 1)] }; } } return { d, ...at }; };
const porticoAt = (x, z) => P.some(p => inside(x, z, p));

// ---- which fronts: walls along the street with a portico of the city map behind them
const changed = new Set();
for (const { b } of all) {
  if (!/^(house|plain|church)$/.test(b.k) || custom(b) || Math.abs(area2(b.p[0])) < 50 || !b.p[0].some(p => near(...p).d < 18)) continue;
  b.p.forEach((ring, ri) => {
    const pts = [], codes = []; let touched = false;
    ring.forEach((a, i) => {
      const c = ring[(i + 1) % ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), u = [(c[0] - a[0]) / (L || 1), (c[1] - a[1]) / (L || 1)], v = [-u[1], u[0]], w = b.w[ri][i];
      pts.push(a);
      if (w !== '0' || L < 3.4) { codes.push(w); return; }
      const n = Math.round(L), on = Array.from({ length: n }, (_, k) => { const s = (k + .5) / n * L, x = a[0] + u[0] * s, z = a[1] + u[1] * s, st = near(x, z);
        if (st.d > 13 || st.d < 2.4 || Math.abs(u[0] * st.u[0] + u[1] * st.u[1]) < .85 || v[0] * (st.q[0] - x) + v[1] * (st.q[1] - z) > 0) return false;   // along the street, facing it, clear of the cars
        for (let d = -2.5; d <= 4; d += .5) if (porticoAt(x + v[0] * d, z + v[1] * d)) return true; return false; });
      for (let k = 1; k + 1 < n; k++) if (!on[k] && on[k - 1] && (on[k + 1] || on[k + 2])) on[k] = true;      // small holes in the tracing
      const runs = []; on.forEach(o => runs.length && runs.at(-1).o === o ? runs.at(-1).n++ : runs.push({ o, n: 1 }));
      for (const r of runs) if (r.o && r.n < 4) r.o = false;
      const m = []; for (const r of runs) m.length && m.at(-1).o === r.o ? m.at(-1).n += r.n : m.push({ ...r });
      let s = 0; m.forEach((r, k) => { if (k) pts.push([a[0] + u[0] * s, a[1] + u[1] * s].map(q => Math.round(q * 100) / 100)); s += r.n / n * L; codes.push(r.o ? '1' : '0'); if (r.o) touched = true; });
    });
    if (touched) { b.p[ri] = pts; b.w[ri] = codes.join(''); changed.add(b); }
  });
}

// ---- ground floors again, for the changed buildings and the ones that touch them
const box = r => r.reduce((q, [x, z]) => [Math.min(q[0], x), Math.min(q[1], z), Math.max(q[2], x), Math.max(q[3], z)], [1e9, 1e9, -1e9, -1e9]);
const boxes = new Map(all.map(e => [e.b, box(e.b.p[0])]));
const touching = (p, m = .6) => { const a = boxes.get(p); return all.filter(({ b }) => { const c = boxes.get(b); return b !== p && c[0] < a[2] + m && c[2] > a[0] - m && c[1] < a[3] + m && c[3] > a[1] - m; }); };
const redo = new Set(changed); for (const b of changed) for (const { b: o } of touching(b)) if (o.gf && !custom(o)) redo.add(o);
const plans = new Map();
for (const b of redo) {
  if (b.h < 6) b.h = Math.round((6 + b.r * .6) * 10) / 10;
  const d = b.gf?.d || DEPTH, z = b.w.some(w => w.includes('1')) ? bands(b, () => d) : [];
  const gates = touching(b).map(e => e.b).filter(o => o.k === 'gate' && o.gf).flatMap(o => [...o.gf.f, ...o.gf.q]);     // a gate tower owns the ground under it
  plans.set(b, { d, res: plan(b, z, (b.gf?.q || []).map(p => p[0]), [], gates) });
}
const E = r => r.map((a, i) => [a, r[(i + 1) % r.length]]);
const zones = o => plans.has(o) ? [plans.get(o).res.solid, plans.get(o).res.portico, plans.get(o).res.passage] : [o.gf?.g || [o.p], o.gf?.f || [], o.gf?.q || []];
const out = new Map();
for (const b of redo) {
  const others = touching(b, 1.2).map(e => e.b);
  const around = (x, z) => { let r = 0; for (const o of others) { if (o.h < 2.2 || !inPoly(x, z, o.p)) continue; const [g, f, q] = zones(o); if (g.some(s => inPoly(x, z, s))) return 1; if (f.some(s => inPoly(x, z, s)) || q.some(s => inPoly(x, z, s))) r = 2; } return r; };
  const lines = others.flatMap(o => { const [, f, q] = zones(o); return [...o.p.flatMap(E), ...[...f, ...q].flat().flatMap(E)]; });
  const { d, res } = plans.get(b); out.set(b, borders(b, res, around, lines, Math.max(d, 3)));
}
for (const [b, gf] of out) { gf.d = plans.get(b).d; if (b.gf?.low) gf.low = 1; b.gf = gf; all.find(e => e.b === b).f.dirty = true; }
for (const f of files) if (f.dirty) fs.writeFileSync(f.path, JSON.stringify(f.T));
const arc = [...changed].reduce((s, b) => s + b.gf.o.reduce((t, o) => t + (o[4] === 1 ? o[3] - o[2] : 0), 0), 0);
console.log({ streets: STREETS.join(), buildingsChanged: changed.size, rebuilt: redo.size, arcadeMetresOnChanged: Math.round(arc), files: files.filter(f => f.dirty).length });
