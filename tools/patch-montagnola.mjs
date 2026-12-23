// Usage: node tools/patch-montagnola.mjs <data-dir> [municipal trees geojson]
// Takes out of the generic city what the hand-made Montagnola and Piazza dell'8 Agosto draw better: the houses standing for the portico, the Pincio, the school
// and the ruins, trees, lamps, benches and stalls on the paved terraces. Streets stay untouched: data/props/*.json counts them. Running it twice changes nothing.
// With the second argument it also writes montagnola-trees.json and plants the surveyed trees of the park:
// Comune di Bologna, open data, "Alberi in manutenzione" (CC BY 4.0), https://opendata.comune.bologna.it/explore/dataset/alberi-manutenzioni/
import fs from 'node:fs';
import { ZONES, inRing, lineDist, FLIGHTS, GARDEN, PARK, BUILT, TERRACES, INKERB } from '../lib/montagnola-plan.js';
const [,, dir, treesFile] = process.argv, read = f => JSON.parse(fs.readFileSync(`${dir}/${f}.json`)), write = (f, d) => fs.writeFileSync(`${dir}/${f}.json`, JSON.stringify(d));
const D = Math.hypot, centre = r => { let a = 0, x = 0, z = 0; r.forEach((p, i) => { const q = r[(i+1)%r.length], c = p[0]*q[1]-q[0]*p[1]; a += c; x += (p[0]+q[0])*c; z += (p[1]+q[1])*c; }); return [x/a/3, z/a/3]; };
const paved = (x, z) => ZONES.some(q => q.name !== 'carramp' && (inRing(x, z, q.apron) || inRing(x, z, q.low) && !(q.name === 'popolano'))) || TERRACES.some(r => inRing(x, z, r));
// first corner of every map building that is drawn by lib/places-montagnola.js
const OUT = [[176.7,-1061],[163.1,-1031.7],[157.1,-1002.6],[140.8,-923.2],[218.8,-1019.1],[225.9,-1013.6],[267.5,-1035.7],[202.9,-877.1],[266.3,-920.5],[314.6,-923.4],[288.8,-939.8],[195,-1119.7],[364,-1083.1],[336,-1088.8],[278.8,-1101.4],
  // the city wall, drawn whole with battlements: here only low broken stretches of it are left
  [444.3,-1066.5],[434.2,-1066.9],[270,-1103.8],[252.4,-1108.1],[241.4,-1110.5],[231,-1112.5],[226.8,-1113.9],[223.4,-1115],[219.3,-1116.6],[216.7,-1117.7],[214.7,-1118.5],[207.9,-1120.7],[210.7,-1133.1]];
const FAR = JSON.parse(JSON.stringify(read('far'))), SP = read('props/species'), log = {}, count = (k, n = 1) => log[k] = (log[k] || 0) + n;
let TREES = null; if (treesFile) {
  const LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0*Math.PI/180, MLAT = 111132.92 - 559.82*Math.cos(2*r0) + 1.175*Math.cos(4*r0), MLON = 111412.84*Math.cos(r0) - 93.5*Math.cos(3*r0);
  const kind = s => /Platanus/.test(s) ? 2 : /Tilia/.test(s) ? 1 : /Quercus ilex|Magnolia/.test(s) ? 4 : /Aesculus/.test(s) ? 3 : /Cedrus|nigra/.test(s) ? 8 : /pinea/.test(s) ? 9 : /Ilex|Cercis|Lager|Carpinus/.test(s) ? 5 : 0;
  TREES = []; for (const f of JSON.parse(fs.readFileSync(treesFile)).features) { const [lo, la] = f.geometry.coordinates, x = Math.round((lo-LON0)*MLON*10)/10, z = Math.round(-(la-LAT0)*MLAT*10)/10, p = f.properties, sp = kind(p.classe || ''), h = +(p.cl_h || '')[2] || 3;
    if (!inRing(x, z, PARK) || BUILT.some(r => inRing(x, z, r) || lineDist(x, z, r, true) < 1.2) || TERRACES.some(r => inRing(x, z, r) || lineDist(x, z, r, true) < .8)) continue;
    if (FLIGHTS.some(q => q.a ? inRing(x, z, [...q.a, ...q.b.slice().reverse()]) : inRing(x, z, [...q.path, ...q.other.slice().reverse()]))) continue;
    if (INKERB.some(r => lineDist(x, z, r) < 1.4) || D(x-GARDEN.basin[0], z-GARDEN.basin[1]) < 14) continue; TREES.push([x, z, sp, h]); }
  write('montagnola-trees', { note: 'x, z, species digit, height class (1 up to 6 m, 2 to 12, 3 to 16, 4 to 23, 5 above). Comune di Bologna open data CC BY 4.0', trees: TREES.flat() });
} else { const a = read('montagnola-trees').trees; TREES = []; for (let i = 0; i < a.length; i += 4) TREES.push(a.slice(i, i+4)); }
for (const [file, key, ox, oz] of [['0_-1', '0,-2', 0, -1000], ['0_-2', '0,-3', 0, -1500]]) {
  const T = read('t/' + file), t = T[key], P = read('props/' + file), p = P[key].p, gone = [];
  t.b = t.b.filter(b => { const q = b.p[0][0]; if (!OUT.some(o => D(o[0]-q[0], o[1]-q[1]) < .3)) return true; gone.push(centre(b.p[0])); count('building'); return false; });
  const s = [...(SP[key] || '')], keep = [], ks = []; for (let i = 0; i < t.t.length/2; i++) { const x = t.t[2*i], z = t.t[2*i+1]; if (inRing(x, z, PARK) || paved(x, z)) { count('tree out'); continue; } keep.push(x, z); ks.push(s[i]); }
  for (const [x, z, sp] of TREES) if (x >= ox && x < ox+500 && z >= oz && z < oz+500) { keep.push(x, z); ks.push(String(sp)); count('tree in'); } t.t = keep; SP[key] = ks.join('');
  for (const [k, l] of Object.entries(p)) { const n = []; for (let i = 0; i < l.length; i += 4) { const x = ox+l[i]/100, z = oz+l[i+1]/100, sq = x > 160 && x < 240 && z > -800 && z < -670;
      const out = paved(x, z) && k !== 'bollard' || k === 'pool' && x > 190 && x < 280 && z < -970 && z > -1090 || k === 'statue' && D(x-216.5, z+821) < 5 || k === 'stall' && sq && !(D(x-196, z+722) < 34 && D(x-186.7, z+730.3) > 10 && (Math.round(x*1.7+z) % 2 === 0)) || (k === 'shrub' || k === 'hedge') && D(x-GARDEN.x, z-GARDEN.z) < 34 || k === 'bench' && D(x-271.3, z+980.5) < 33 && D(x-271.3, z+980.5) < 14.5;
      if (out) { count(k); continue; } n.push(l[i], l[i+1], l[i+2], l[i+3]); } p[k] = n; }
  const F = FAR[key]; F.b = F.b.filter(b => { const r = []; for (let i = 3; i < b.length; i += 2) r.push([ox+b[i]/10, oz+b[i+1]/10]); const c = centre(r); if (gone.some(g => D(g[0]-c[0], g[1]-c[1]) < 4)) { count('far building'); return false; } return true; }); F.t = t.t.map((v, i) => Math.round((v - (i % 2 ? oz : ox))*10));
  write('t/' + file, T); write('props/' + file, P); }
write('far', FAR); write('props/species', SP);
{ const L = read('lamps'), a = []; for (let i = 0; i < L.lamps.length; i += 7) { const x = L.lamps[i+1]/10, z = L.lamps[i+2]/10, ty = L.lamps[i] & 7; if (paved(x, z) || ty === 1 && x > 140 && x < 172 && z < -922 && z > -1064 && (x-140)*.98-(z+922)*-.2 > -400 && lineDist(x, z, [[139.5,-918],[142,-929],[157.2,-1002],[169.5,-1062]]) < 2.2 || ty === 3 && lineDist(x, z, [[235,-796],[220,-801]]) < 9 || ty === 3 && lineDist(x, z, [[181,-823],[201,-808]]) < 5 || D(x-231, z+763) < 2 || D(x-168.4, z+784.4) < 2 || D(x-203, z+681) < 2 || D(x-141, z+700.9) < 2) { count('lamp'); continue; } a.push(...L.lamps.slice(i, i+7)); } L.lamps = a; if (L.mapped) L.mapped = Math.min(L.mapped, a.length/7); write('lamps', L); }
console.log(log, 'trees', TREES.length);
