// Usage: node --max-old-space-size=4000 tools/build-lamps.mjs <r6.json from Overpass: nodes highway=street_lamp> <data dir>
// Writes <data dir>/lamps.json. Real lamps are kept where they are mapped; the other streets get plausible ones,
// because most of Bologna's lamps are not in OpenStreetMap and unlit streets look like a power cut.
import fs from 'node:fs';
const [,, raw, data] = process.argv;
const LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0 * Math.PI / 180;   // same projection as build-city.mjs
const MLAT = 111132.92 - 559.82 * Math.cos(2*r0) + 1.175 * Math.cos(4*r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3*r0);
const WIDTH = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, living_street: 5.5, pedestrian: 7, busway: 5, service: 4 };
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) c = !c; return c; };
const near = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1], u = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1))); return [a[0]+u*dx, a[1]+u*dz]; };
class Grid { constructor(c) { this.c = c; this.m = new Map(); }
  add(x0, z0, x1, z1, v) { const c = this.c; for (let i = Math.floor(x0/c); i <= Math.floor(x1/c); i++) for (let j = Math.floor(z0/c); j <= Math.floor(z1/c); j++) { const k = i*100003+j, a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]); } }
  *at(x, z, r = 0) { const c = this.c, seen = new Set(); for (let i = Math.floor((x-r)/c); i <= Math.floor((x+r)/c); i++) for (let j = Math.floor((z-r)/c); j <= Math.floor((z+r)/c); j++) for (const v of this.m.get(i*100003+j) || []) if (!seen.has(v)) { seen.add(v); yield v; } } }

const city = JSON.parse(fs.readFileSync(`${data}/city.json`)), solid = new Grid(20), walls = new Grid(20), roads = new Grid(20), streets = [];
for (const f of fs.readdirSync(`${data}/t`)) for (const t of Object.values(JSON.parse(fs.readFileSync(`${data}/t/${f}`)))) {
  for (const b of t.b) { if (b.k === 'roof') continue; const xs = b.p[0].map(q => q[0]), zs = b.p[0].map(q => q[1]); solid.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), b);
    b.p.forEach((r, ri) => r.forEach((a, i) => { if (b.w[ri][i] === '2') return; const c = r[(i+1)%r.length], L = Math.hypot(c[0]-a[0], c[1]-a[1]); if (L < .3) return;
      walls.add(Math.min(a[0],c[0]), Math.min(a[1],c[1]), Math.max(a[0],c[0]), Math.max(a[1],c[1]), { a, b: c, h: b.h, n: [(c[1]-a[1])/L, -(c[0]-a[0])/L], portico: b.w[ri][i] === '1' }); })); }
  for (const s of t.s) if (!s.cov) { s.hw = Math.min(s.w || (s.link ? 6 : WIDTH[s.k]) || 2.4, 16) / 2; streets.push(s); for (let i = 1; i < s.p.length; i++) { const [a, b] = [s.p[i-1], s.p[i]]; roads.add(Math.min(a[0],b[0]), Math.min(a[1],b[1]), Math.max(a[0],b[0]), Math.max(a[1],b[1]), { a, b, s }); } }
}
const built = (x, z) => { for (const b of solid.at(x, z)) if (inside(x, z, b.p[0]) && !b.p.slice(1).some(h => inside(x, z, h))) return true; return false; };
const wallAt = (x, z, r) => { let best = null; for (const w of walls.at(x, z, r)) { const c = near(x, z, w.a, w.b), d = Math.hypot(x-c[0], z-c[1]); if (d < r && (!best || d < best.d)) best = { d, c, w }; } return best; };
// distance along a ray to the first wall
const hit = (x, z, dx, dz, r) => { let t = r; for (const w of walls.at(x + dx*r/2, z + dz*r/2, r/2 + 1)) { const ex = w.b[0]-w.a[0], ez = w.b[1]-w.a[1], q = dx*ez - dz*ex; if (Math.abs(q) < 1e-6) continue; const ax = w.a[0]-x, az = w.a[1]-z, u = (ax*ez - az*ex)/q, v = (ax*dz - az*dx)/q; if (u > .3 && u < t && v >= 0 && v <= 1 && w.h > 6) t = u; } return t; };
const CAR = s => WIDTH[s.k] && s.k !== 'pedestrian';
const onRoad = (x, z, m = .25) => { for (const { a, b, s } of roads.at(x, z, 9)) if (CAR(s)) { const c = near(x, z, a, b); if (Math.hypot(x-c[0], z-c[1]) < s.hw + m) return true; } return false; };
const street = (x, z, r = 16) => { let best = null; for (const e of roads.at(x, z, r)) { const c = near(x, z, e.a, e.b), d = Math.hypot(x-c[0], z-c[1]) + (WIDTH[e.s.k] ? 0 : 5); if (!best || d < best.d) best = { d, c, e }; } return best; };

// type: 0 tall street pole, 1 wall lantern, 2 hung on a wire across the street, 3 low park or square post, 4 double-headed pole
// yaw: the way the arm points (0 = -z, like the camera), for type 2 the direction of the wire
const lamps = [], taken = new Grid(25);
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
function put(t, x, z, yaw, h, extra = [0, 0], orange = 0, gap = 4) { for (const q of taken.at(x, z, gap)) if (Math.hypot(q.x-x, q.z-z) < gap) return false; const q = { t, x, z, yaw, h, extra, orange }; lamps.push(q); taken.add(x, z, x, z, q); return true; }
function onWall(x, z, reach, o, gap) { const w = wallAt(x, z, reach); if (!w || w.w.h < 4.5) return false; const [nx, nz] = w.w.n, px = w.c[0]+nx*.05, pz = w.c[1]+nz*.05; if (built(px+nx*.7, pz+nz*.7)) return false; return put(1, px, pz, yawOf(nx, nz), w.w.portico ? 5 : Math.min(4.6, w.w.h - .6), [0, 0], o, gap); }
function onWire(x, z, dx, dz, o, gap) { const nx = -dz, nz = dx, a = hit(x, z, nx, nz, 17), b = hit(x, z, -nx, -nz, 17); if (a >= 17 || b >= 17 || a + b < 3.5) return false; const h = 7.2;
  const m = (a - b) / 2; return put(2, x + nx*m*.7, z + nz*m*.7, yawOf(nx, nz), h, [a - m*.7, b + m*.7], o, gap); }

let mapped = 0, moved = 0, lost = 0;
for (const e of JSON.parse(fs.readFileSync(raw)).elements) { const g = e.tags || {}; if (g.highway !== 'street_lamp') continue;
  let x = (e.lon - LON0) * MLON, z = -(e.lat - LAT0) * MLAT; const sup = `${g.support || ''} ${g.lamp_mount || ''}`, o = /orange|yellow/.test(g['light:colour'] || '') ? 1 : 0, s = street(x, z), d = s ? [s.e.b[0]-s.e.a[0], s.e.b[1]-s.e.a[1]] : [1, 0], L = Math.hypot(...d) || 1; d[0] /= L; d[1] /= L;
  let ok = false;
  if (/wire|suspended/.test(sup)) ok = onWire(x, z, d[0], d[1], o, 2);
  else if (/wall|ceiling/.test(sup)) ok = onWall(x, z, 5, o, 2);
  if (!ok) { if (built(x, z)) { const w = wallAt(x, z, 8); if (!w) { lost++; continue; } ok = onWall(x, z, 8, o, 2); if (!ok) { lost++; continue; } moved++; }
    else { const tx = s ? s.c[0]-x : 0, tz = s ? s.c[1]-z : 1, big = s && WIDTH[s.e.s.k] >= 6 && s.e.s.k !== 'pedestrian';
      const dir = parseFloat(g['light:direction'] ?? g.direction), yaw = Number.isFinite(dir) ? -dir*Math.PI/180 : yawOf(tx, tz);
      if (s && CAR(s.e.s) && onRoad(x, z, .1)) { const r = Math.hypot(tx, tz) || 1, u = s.e.s.hw + .5, q = [[-tx/r, -tz/r], [tx/r, tz/r]].map(k => [s.c[0] + k[0]*u, s.c[1] + k[1]*u]).find(q => !built(...q) && !onRoad(...q, .1));   // mapped a little inside the carriageway: step back to the kerb
        if (q) [x, z] = q; else if ((ok = onWall(x, z, 6, o, 2))) { mapped++; continue; } }
      ok = put(g['light:count'] === '2' ? 4 : big || /angled|bent/.test(sup) ? 0 : 3, x, z, yaw, big ? 8.5 : /angled|bent/.test(sup) ? 7 : 4.2, [0, 0], o, 1.5); } }
  ok ? mapped++ : lost++; }

// ---- plausible lamps where none are mapped
const GAP = { trunk: 38, primary: 32, secondary: 32, tertiary: 30, unclassified: 38, residential: 30, living_street: 24, pedestrian: 22, service: 38, footway: 32, cycleway: 34 };
const RANK = Object.keys(GAP), made = [0, 0, 0, 0, 0]; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const covered = (x, z, r) => { for (const q of taken.at(x, z, r)) if (Math.hypot(q.x-x, q.z-z) < r) return true; return false; };
streets.sort((a, b) => RANK.indexOf(a.k) - RANK.indexOf(b.k));
for (const s of streets) { const gap = GAP[s.k]; if (!gap || (s.k === 'trunk' && !s.link)) continue; const foot = s.k === 'footway' || s.k === 'cycleway';
  let side = rnd() < .5 ? 1 : -1, left = gap * (.3 + rnd() * .4);
  for (let i = 1; i < s.p.length; i++) { const a = s.p[i-1], b = s.p[i], L = Math.hypot(b[0]-a[0], b[1]-a[1]); if (!L) continue; const dx = (b[0]-a[0])/L, dz = (b[1]-a[1])/L;
    for (; left < L; left += gap) { const x = a[0]+dx*left, z = a[1]+dz*left; if (covered(x, z, gap * .72)) continue;
      const old = inside(x, z, city.ring), house = wallAt(x, z, foot ? 45 : s.k === 'service' ? 30 : 70);
      if (!house) continue;                                 // country lanes and paths through fields stay dark
      if (foot) { let by = false; for (const e of roads.at(x, z, 14)) if (WIDTH[e.s.k] && e.s.k !== 'service') { const c = near(x, z, e.a, e.b); if (Math.hypot(x-c[0], z-c[1]) < 14) { by = true; break; } } if (by) continue; }
      side = -side; let ok = false;
      if (old && !foot) { const big = /primary|secondary|tertiary/.test(s.k); if (big || rnd() < .3) { ok = onWire(x, z, dx, dz, 0, 8); if (ok) made[2]++; } if (!ok) { ok = onWall(x - dz*side*2, z + dx*side*2, s.hw + 6, 0, 8); if (ok) made[1]++; } }
      for (const q of ok ? [] : [side, -side]) { const off = s.hw + (foot ? .6 : .8), px = x - dz*q*off, pz = z + dx*q*off; if (built(px, pz) || onRoad(px, pz)) continue; const w = wallAt(px, pz, .7); if (w) continue;
        const low = foot || /pedestrian|living|service/.test(s.k), t = low ? 3 : 0; ok = put(t, px, pz, yawOf(dz*q, -dx*q), low ? 4.2 : s.hw > 4 ? 8.5 : 7, [0, 0], 0, 8); if (ok) { made[t]++; break; } }
      if (!ok && onWall(x, z, s.hw + 3, 0, 8)) made[1]++; }
    left -= L; } }

// Flat integers, sorted by 250 m cell so that nearby lamps are also near in the file and in the GPU buffers:
// per lamp: type + 8*orange, x and z in decimetres, yaw in 1/64 turns, height in dm, wire left and right in dm
const cell = q => Math.floor(q.x/250)*1000 + Math.floor(q.z/250); lamps.sort((a, b) => cell(a) - cell(b));
const out = []; for (const q of lamps) out.push(q.t + 8*q.orange, Math.round(q.x*10), Math.round(q.z*10), ((Math.round(q.yaw / (2*Math.PI) * 64) % 64) + 64) % 64, Math.round(q.h*10), Math.round(q.extra[0]*10), Math.round(q.extra[1]*10));
fs.writeFileSync(`${data}/lamps.json`, JSON.stringify({ stride: 7, mapped, lamps: out }));
const c = [0,0,0,0,0]; for (const q of lamps) c[q.t]++; console.log({ total: lamps.length, mapped, moved, lost, byType: c, made, bytes: fs.statSync(`${data}/lamps.json`).size });
