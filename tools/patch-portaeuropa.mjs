// Usage: node tools/patch-portaeuropa.mjs <data-dir>
// Porta Europa (layers/portaeuropa.js). The city builder drops the two carriageways of via Stalingrado where OpenStreetMap tags
// them as a tunnel, and draws the buildings that bridge the road as solid blocks standing on it. This takes out the blocks the
// layer draws itself, gives the road and its pavements back, and clears from the underpass and the raised square what was
// placed on the ground there (paths of the square, trees, lamps, street furniture). Running it twice changes nothing.
import fs from 'node:fs';
import { local, inside, DECK, STAIRS } from '../lib/portaeuropa-plan.js';
const dir = process.argv[2], read = f => JSON.parse(fs.readFileSync(`${dir}/${f}.json`)), write = (f, d) => fs.writeFileSync(`${dir}/${f}.json`, JSON.stringify(d));
const centre = r => [r.reduce((s, p) => s + p[0], 0)/r.length, r.reduce((s, p) => s + p[1], 0)/r.length];
// centres of the generic blocks that stood for the complex
const OUT = [[1171,-1962], [1120,-1955], [1146,-1948], [1134,-1957], [1093,-1995], [1148,-2036], [1109,-2025], [1160,-2031], [1096,-2006], [1105,-2026], [1172,-2026], [1183,-2002]];
// the footprint of the underpass and of the square above it, and the foot of the stairs
const onSite = (x, z) => { const [u, w] = local(x, z); return u > -5 && u < 98 && w > -45 && w < 27 || STAIRS.some(({ a, b }) => u > Math.min(a[0], b[0]) - 2 && u < Math.max(a[0], b[0]) + 2 && w > Math.min(a[1], b[1]) - 2 && w < Math.max(a[1], b[1]) + 2); };
const gone = [], isGone = (x, z, r) => gone.some(g => Math.hypot(g[0]-x, g[1]-z) < r);
const ROADS = [
  { k: 'primary', n: 'Via Stalingrado', p: [[1138.3,-1947.6], [1169.3,-2035.3]] },
  { k: 'primary', n: 'Via Stalingrado', p: [[1156.7,-2040.4], [1123.7,-1948]] },
  { k: 'footway', n: 'Via Stalingrado', s: 'asphalt', p: [[1116.8,-1950.4], [1149.6,-2043.3]] },
  { k: 'footway', n: 'Via Stalingrado', s: 'asphalt', p: [[1144.6,-1947], [1176.1,-2032.5]] },
];
let streets = 0, props = 0, trees = 0;
for (const [file, tile] of [['1_-2', '2,-4'], ['1_-3', '2,-5']]) {
  const T = read('t/' + file), t = T[tile], P = read('props/' + file), p = P[tile];
  t.b = t.b.filter(b => { const c = centre(b.p[0]); if (!OUT.some(o => Math.hypot(o[0]-c[0], o[1]-c[1]) < 3)) return true; gone.push(c); return false; });
  if (!t.s.some(s => s.gate)) {
    const S = [], Rr = [], aligned = p && p.n === t.s.length;
    t.s.forEach((s, i) => {
      const r = aligned ? p.r[i] : 0, ped = s.k === 'footway' || s.k === 'steps' || s.k === 'path';
      if (!ped || s.n === 'Via Stalingrado') { S.push(s); Rr.push(r); return; }
      // walk the line finely and keep only the stretches outside the site
      let run = [], cut = false; const runs = [];
      for (let j = 1; j < s.p.length; j++) { const [a, b] = [s.p[j-1], s.p[j]], n = Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1])); for (let k = j > 1 ? 1 : 0; k <= n; k++) { const q = [+(a[0] + (b[0]-a[0])*k/n).toFixed(1), +(a[1] + (b[1]-a[1])*k/n).toFixed(1)]; if (onSite(...q)) { cut = true; if (run.length > 1) runs.push(run); run = []; } else run.push(q); } }
      if (run.length > 1) runs.push(run);
      if (!cut) { S.push(s); Rr.push(r); return; }
      streets++; for (const q of runs) { S.push({ ...s, p: q }); Rr.push(r); }
    });
    if (file === '1_-2') { for (const s of ROADS) { S.push({ ...s, gate: 1 }); Rr.push(s.k === 'primary' ? [95, 0, 0] : 0); } } else S.push({ k: 'footway', n: 'Via Stalingrado', s: 'asphalt', gate: 1, p: [[1149.6,-2043.3], [1156.7,-2045]] }), Rr.push(0);
    t.s = S; if (aligned) { p.r = Rr; p.n = S.length; }
  }
  const tr = []; for (let i = 0; i < t.t.length; i += 2) if (!onSite(t.t[i], t.t[i+1])) tr.push(t.t[i], t.t[i+1]); else trees++; t.t = tr;
  if (p) { const [ti, tj] = tile.split(',').map(Number); for (const type in p.p) { const a = p.p[type], keep = []; for (let i = 0; i < a.length; i += 4) if (!onSite(ti*500 + a[i]/100, tj*500 + a[i+1]/100)) keep.push(...a.slice(i, i+4)); else props++; p.p[type] = keep; } }
  write('t/' + file, T); write('props/' + file, P);
}
const far = read('far'); let dropped = 0;
for (const tile of ['2,-4', '2,-5']) { const F = far[tile], [ti, tj] = tile.split(',').map(Number), n = F.b.length;
  F.b = F.b.filter(b => { const r = []; for (let i = 3; i < b.length; i += 2) r.push([ti*500 + b[i]/10, tj*500 + b[i+1]/10]); const c = centre(r); return !OUT.some(o => Math.hypot(o[0]-c[0], o[1]-c[1]) < 4); }); dropped += n - F.b.length; }
write('far', far);
const L = read('lamps'), a = [], S = L.stride; let lamps = 0; for (let i = 0; i < L.lamps.length; i += S) if (!onSite(L.lamps[i+1]/10, L.lamps[i+2]/10)) a.push(...L.lamps.slice(i, i+S)); else lamps++; L.lamps = a; if (lamps && L.mapped > 0) L.mapped = Math.min(L.mapped, a.length/S); write('lamps', L);
console.log('buildings', gone.length, 'far', dropped, 'paths cut', streets, 'trees', trees, 'props', props, 'lamps', lamps);
