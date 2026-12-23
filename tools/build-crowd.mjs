// Usage: node --max-old-space-size=4000 tools/build-crowd.mjs <folder with r4.json and r6.json> <data dir>
// Turns OpenStreetMap places into "how busy is this 50 m cell, and with what kind of people", plus crossings and shop fronts.
import fs from 'node:fs';
const [,, raw, out] = process.argv, read = i => JSON.parse(fs.readFileSync(`${raw}/r${i}.json`, 'utf8')).elements;
const LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0 * Math.PI / 180, CELL = 50;
const MLAT = 111132.92 - 559.82 * Math.cos(2*r0) + 1.175 * Math.cos(4*r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3*r0);
const pt = g => [(g.lon - LON0) * MLON, -(g.lat - LAT0) * MLAT];
const at = e => { if (e.lat) return pt(e); const g = (e.geometry || []).filter(Boolean).map(pt); return g.length ? [g.reduce((s, q) => s + q[0], 0) / g.length, g.reduce((s, q) => s + q[1], 0) / g.length] : null; };
// what draws people: 0 shopping, 1 food and going out, 2 students, 3 travellers, 4 tourists, 5 parks
const N = 6, cells = new Map();
function splat(x, z, cat, w, sigma = 30) {           // spread over the streets around the place, not only its own cell
  const R = sigma * 2.2; for (let i = Math.floor((x-R)/CELL); i <= Math.floor((x+R)/CELL); i++) for (let j = Math.floor((z-R)/CELL); j <= Math.floor((z+R)/CELL); j++) {
    const d2 = ((i+.5)*CELL - x)**2 + ((j+.5)*CELL - z)**2, v = w * Math.exp(-d2 / (2*sigma*sigma)); if (v < .02) continue;
    const k = i + ',' + j; (cells.get(k) || cells.set(k, new Float32Array(N)).get(k))[cat] += v; } }
const SHOPPY = { supermarket: 2.5, mall: 6, department_store: 3, bakery: 1.4, clothes: 1.1, books: 1.2, car: .1, car_repair: .1, car_parts: .1, motorcycle: .1, hairdresser: .5 };
const FOOD = { restaurant: 1.1, cafe: 1, bar: 1.3, pub: 1.6, fast_food: 1, ice_cream: 1.4 };
const cross = [], shops = []; const c = {};
for (const e of read(6)) {
  const t = e.tags || {}, p = at(e); if (!p) continue; const [x, z] = p, dm = [Math.round(x*10), Math.round(z*10)];
  if (t.highway === 'crossing' && e.type === 'node') { cross.push(...dm, /signals/.test(t.crossing || '') ? 1 : 0); continue; }
  if (t.shop && t.shop !== 'vacant') { splat(x, z, 0, SHOPPY[t.shop] ?? .8); shops.push(...dm, 0); c.shop = (c.shop||0)+1; }
  const a = t.amenity; if (FOOD[a]) { splat(x, z, 1, FOOD[a]); shops.push(...dm, 1); c.food = (c.food||0)+1; }
  if (a === 'marketplace') splat(x, z, 0, 5, 45);
  if (a === 'university') splat(x, z, 2, 2.5, 45); if (a === 'library') splat(x, z, 2, 1.2, 35); if (a === 'school') splat(x, z, 2, .5, 40);
  if (a === 'cinema' || a === 'theatre') splat(x, z, 1, 1.6, 35);
  if (/^(station|halt)$/.test(t.railway || '')) splat(x, z, 3, 1, 50);
  if (t.highway === 'bus_stop') splat(x, z, 3, .35, 25);
  if (/^(museum|gallery|attraction|viewpoint)$/.test(t.tourism || '')) splat(x, z, 4, .8, 35); if (t.tourism === 'hotel') splat(x, z, 4, .3, 35);
}
const area = p => { let a = 0; for (let i = 0, j = p.length-1; i < p.length; j = i++) a += p[j][0]*p[i][1] - p[i][0]*p[j][1]; return Math.abs(a / 2); };
for (const e of read(4)) { const t = e.tags || {}; if (!/^(park|playground)$/.test(t.leisure || '') || !e.geometry) continue;
  const p = e.geometry.map(pt), A = area(p), q = at(e); if (A < 400) continue; c.park = (c.park||0)+1;
  if (A < 6000) { splat(...q, 5, .7, 30); continue; }
  const xs = p.map(v => v[0]), zs = p.map(v => v[1]), ins = (x, z) => { let r = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) r = !r; return r; };
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 40) for (let z = Math.min(...zs); z < Math.max(...zs); z += 40) if (ins(x, z)) splat(x, z, 5, .45, 28); }
// Places every local knows, which the map alone does not weigh right: x, z, spread, { category: weight }
const HOT = [
  [0, 20, 45, { 4: 9, 1: 4, 0: 3 }], [-27, -52, 28, { 4: 7, 0: 2 }], [262, -52, 30, { 4: 8, 0: 3, 2: 2 }], [130, 40, 50, { 0: 6, 1: 6, 4: 3 }],     // Piazza Maggiore, Neptune, Two Towers, Quadrilatero
  [330, 120, 40, { 4: 5, 1: 4 }], [-5, -1320, 70, { 3: 11 }], [270, -1120, 45, { 3: 5 }], [745, 1265, 170, { 5: 4 }], [275, -920, 90, { 5: 2.5, 0: 1.5 }],     // Santo Stefano, station, coach station, Giardini Margherita, Montagnola
  [-378, -249, 40, { 0: 5, 1: 4 }], [1580, -1700, 90, { 3: 1.5 }], [1490, 120, 90, { 3: 2.5 }], [5281, -2489, 90, { 1: 2.5, 4: 2 }] ];                         // Mercato delle Erbe, fair, Sant'Orsola hospital, food park
for (const [x, z, s, o] of HOT) for (const k in o) splat(x, z, +k, o[k], s);
// Streets with a crowd of their own; people per stretch of road, taken along the mapped line
const STREETS = [[/^Via dell.Indipendenza$/, { 0: 3.2, 4: .8, 1: .8 }], [/^Via Rizzoli$/, { 0: 3.4, 4: 1.6 }], [/^Via Ugo Bassi$/, { 0: 2.4 }], [/^Via Zamboni$/, { 2: 3.4, 1: .8 }], [/^Piazza Verdi$/, { 2: 7, 1: 3 }], [/^Via delle Belle Arti$/, { 2: 1.4 }],
  [/^Via del Pratello$/, { 1: 3.6 }], [/^Via (Pescherie Vecchie|Clavature|Drapperie|degli Orefici|Caprarie)$/, { 0: 2.2, 1: 2, 4: .8 }], [/^Via (Farini|Luigi Carlo Farini|Massimo D.Azeglio)$/, { 0: 1.5 }], [/^Piazza Santo Stefano$/, { 4: 3, 1: 1.5 }], [/^Via San Vitale$/, { 0: .8 }], [/^Via Santo Stefano$/, { 0: .5 }]];
for (const f of fs.readdirSync(`${out}/t`)) for (const v of Object.values(JSON.parse(fs.readFileSync(`${out}/t/${f}`)))) for (const s of v.s) { const h = s.n && STREETS.find(([re]) => re.test(s.n)); if (!h) continue; c[s.n] = (c[s.n]||0)+1;
  for (let i = 1; i < s.p.length; i++) { const [a, b] = [s.p[i-1], s.p[i]], L = Math.hypot(b[0]-a[0], b[1]-a[1]), n = Math.max(1, Math.round(L / 20)); for (let k = 0; k < n; k++) for (const q in h[1]) splat(a[0]+(b[0]-a[0])*(k+.5)/n, a[1]+(b[1]-a[1])*(k+.5)/n, +q, h[1][q] * L / n / 40, 22); } }
const d = []; let kept = 0; for (const [k, v] of cells) { const q = [...v].map(x => Math.min(99, Math.round(x * 5))); if (q.reduce((a, b) => a + b) < 2) continue; kept++; d.push(...k.split(',').map(Number), ...q); }
fs.writeFileSync(`${out}/crowd.json`, JSON.stringify({ cell: CELL, n: N, d, cross, shops }));
console.log(c, { cells: kept, crossings: cross.length / 3, shops: shops.length / 3, KB: fs.statSync(`${out}/crowd.json`).size >> 10 });
for (const [n, x, z] of [['Maggiore', 0, 20], ['Rizzoli', 150, -60], ['Zamboni', 500, -200], ['station', 0, -1310], ['Margherita', 745, 1265], ['Pratello', -700, -50], ['suburb', 3000, 500]]) console.log(n, [...(cells.get(Math.floor(x/CELL) + ',' + Math.floor(z/CELL)) || [])].map(v => +v.toFixed(1)).join(' '));
