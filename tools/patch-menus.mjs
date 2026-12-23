// Usage: node tools/patch-menus.mjs <folder with r*.json> <data-dir>. Gives every pavement board the menu of the place it stands in front of,
// without rebuilding the props. build-props.mjs does the same from now on.
import fs from 'node:fs';
import { menuFor } from '../lib/props-menus.js';
const [,, raw, out] = process.argv, LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0*Math.PI/180, MLAT = 111132.92-559.82*Math.cos(2*r0)+1.175*Math.cos(4*r0), MLON = 111412.84*Math.cos(r0)-93.5*Math.cos(3*r0);
const H = (a, b, c) => Math.abs(Math.sin(a*12.9898+b*78.233+c*37.7)*43758.5453) % 1, venues = new Map();
for (const f of fs.readdirSync(raw).filter(f => /^r\d\.json$/.test(f))) for (const e of JSON.parse(fs.readFileSync(`${raw}/${f}`, 'utf8')).elements || []) { const t = e.tags || {}; if (!/^(cafe|bar|pub|restaurant|ice_cream|fast_food)$/.test(t.amenity || '')) continue; const g = e.geometry || [e], n = g.length, lon = g.reduce((s, q) => s+(q.lon ?? 0)/n, 0), lat = g.reduce((s, q) => s+(q.lat ?? 0)/n, 0); venues.set(e.type+e.id, { x: (lon-LON0)*MLON, z: -(lat-LAT0)*MLAT, t }); }
const V = [...venues.values()], count = {}; let n = 0, far = 0;
for (const f of fs.readdirSync(`${out}/props`).filter(f => /^-?\d+_-?\d+\.json$/.test(f))) { const p = `${out}/props/${f}`, d = JSON.parse(fs.readFileSync(p, 'utf8')); let hit = false;
  for (const [k, v] of Object.entries(d)) { const l = v.p?.menu; if (!l) continue; const [i, j] = k.split(',').map(Number); for (let q = 0; q < l.length; q += 4) { const x = i*500+l[q]/100, z = j*500+l[q+1]/100; let b = null, bd = 14; for (const e of V) { const D = Math.hypot(e.x-x, e.z-z); if (D < bd) { bd = D; b = e; } } const m = b ? menuFor(b.t, H(b.x, b.z, 9)) : (far++, Math.floor(H(x, z, 9)*13)); l[q+3] = m; count[m] = (count[m] || 0)+1; n++; hit = true; } }
  if (hit) fs.writeFileSync(p, JSON.stringify(d)); }
console.log(n, 'boards,', far, 'without a known place', count);
