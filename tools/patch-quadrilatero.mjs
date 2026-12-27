// The Quadrilatero as it stands (piani/via-pescherie-vecchie.md): plaster colours of the fronts from Street View, and no generic
// café terraces, crates or flower boxes in the lanes (layers/quadrilatero.js draws the real stalls and tables).
// Run after build-quadrilatero.mjs, after patch-portici.mjs and after every build-city / build-props; running it twice is harmless.
import fs from 'node:fs';
import { FACES } from '../lib/quadrilatero-faces.js';
import { PALETTE } from '../lib/quadrilatero-palette.js';
const dir = process.argv[2] || 'data';
const LINES = { pescherie: [[56.7, 5.9], [64.5, 7.2], [82.7, 11.4], [107.2, 16.7], [135.4, 24.2], [147.5, 28.4], [170.8, 35.1]], drapperie: [[165.8, 71.6], [165.9, 68.6], [170.8, 35.1], [178.5, 0], [180.5, -8.6]],
  clavature: [[58.3, 44.1], [68.3, 46.1], [95.3, 53], [124.8, 62.1], [165.8, 71.6], [197.9, 80], [234.2, 89.5]], orefici: [[62.6, -36.2], [76.7, -32.9], [112.6, -25.1], [122.2, -23], [172.9, -11.9], [177.5, -10.9]], ranocchi: [[107.2, 16.7], [110.8, 0], [116, -24.4]] };
const dist = (x, z) => Math.min(...Object.values(LINES).map(P => P.slice(1).reduce((d, b, i) => { const a = P[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez))); return Math.min(d, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)); }, 1e9)));
const hash = (x, z) => Math.abs(Math.floor(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453)) ;
let painted = 0, removed = 0; const done = new Set();
for (const f of fs.readdirSync(dir + '/t')) { const path = `${dir}/t/${f}`, T = JSON.parse(fs.readFileSync(path)); let changed = false;
  for (const cell of Object.values(T)) for (const b of cell.b) { const r = b.p[0];
    for (const [id, street, ax, az, bx, bz] of FACES) { const has = (x, z) => r.some(q => Math.hypot(q[0] - x, q[1] - z) < .03); if (!has(ax, az) || !has(bx, bz)) continue;
      const key = r[0].join(); if (done.has(key)) break; done.add(key); const pal = PALETTE[street], col = pal[hash(r[0][0], r[0][1]) % pal.length]; if (b.col !== col) { b.col = col; changed = true; } painted++; break; } }
  if (changed) fs.writeFileSync(path, JSON.stringify(T)); }
for (const f of fs.readdirSync(dir + '/props')) { if (f === 'species.json') continue; const path = `${dir}/props/${f}`, d = JSON.parse(fs.readFileSync(path)); let changed = false;
  for (const [k, P] of Object.entries(d)) { const [ti, tj] = k.split(',').map(Number);
    for (const type of ['table', 'chair', 'parasol', 'menu', 'flowers', 'crate', 'box', 'planter']) { const a = P.p?.[type]; if (!a) continue; const keep = [];
      for (let i = 0; i < a.length; i += 4) if (dist(ti * 500 + a[i] / 100, tj * 500 + a[i + 1] / 100) < 8.5) removed++; else keep.push(a[i], a[i + 1], a[i + 2], a[i + 3]);
      if (keep.length !== a.length) { P.p[type] = keep; changed = true; } } }
  if (changed) fs.writeFileSync(path, JSON.stringify(d)); }
console.log({ buildingsPainted: painted, propsRemoved: removed });
