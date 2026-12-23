// Usage: node tools/build-terrain.mjs <folder with f1..f4.tif, coarse.tif and r2.json> <output-dir>
// Elevation: Regione Emilia-Romagna, "DTM 5x5" (LiDAR based ground model, buildings and trees removed), CC BY 4.0,
// https://servizigis.regione.emilia-romagna.it/arcgis/rest/services/public/Dtm5x5/ImageServer (exportImage, EPSG:32632, F32 TIFF, noData=-9999).
//   f1..f4.tif: 5 m cells, bbox (E,N) 675500,4929000,685650,4939000 | 685650,4929000,695800,4939000 | 675500,4919000,685650,4929000 | 685650,4919000,695800,4929000, size 2030x2000
//   coarse.tif: 50 m cells, bbox 658000,4901000,715000,4959000, size 1140x1160 (for the horizon)
//   r2.json: the Overpass answer to tools/queries/q2.txt (portico of San Luca)
// Writes terrain.bin (gzip) and terrain.json (grids, attribution, portico line).
import fs from 'node:fs'; import zlib from 'node:zlib';
const [,, raw, out] = process.argv;
const LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0 * Math.PI / 180;                     // same projection as build-city.mjs
const MLAT = 111132.92 - 559.82 * Math.cos(2*r0) + 1.175 * Math.cos(4*r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3*r0);
const FINE = { x0: -10000, z0: -8000, s: 25, w: 741, h: 701, q: .02 }, FAR = { x0: -26000, z0: -26000, s: 200, w: 261, h: 261, q: .1 };

function tif(file) {                       // uncompressed 32-bit float GeoTIFF, strips or tiles
  const b = fs.readFileSync(file), le = b.toString('latin1', 0, 2) === 'II', u16 = o => le ? b.readUInt16LE(o) : b.readUInt16BE(o), u32 = o => le ? b.readUInt32LE(o) : b.readUInt32BE(o), f32 = o => le ? b.readFloatLE(o) : b.readFloatBE(o), f64 = o => le ? b.readDoubleLE(o) : b.readDoubleBE(o);
  const T = {}, d = u32(4), S = { 2: 1, 3: 2, 4: 4, 12: 8 };
  for (let i = 0; i < u16(d); i++) { const o = d + 2 + i*12, y = u16(o+2), n = u32(o+4), p = S[y]*n > 4 ? u32(o+8) : o+8; T[u16(o)] = Array.from({ length: n }, (_, k) => y === 3 ? u16(p+k*2) : y === 4 ? u32(p+k*4) : y === 12 ? f64(p+k*8) : 0); }
  if (T[259][0] !== 1) throw new Error(file + ': compressed');
  const W = T[256][0], H = T[257][0], v = new Float32Array(W*H), tw = T[322]?.[0] ?? W, th = T[323]?.[0] ?? T[278][0], nx = Math.ceil(W/tw);
  (T[324] || T[273]).forEach((o, k) => { const X = (k % nx)*tw, Y = Math.floor(k/nx)*th; for (let j = 0; j < th && Y+j < H; j++) for (let i = 0; i < tw && X+i < W; i++) v[(Y+j)*W+X+i] = f32(o + (j*tw+i)*4); });
  return { W, H, v, E: T[33922][3], N: T[33922][4], s: T[33550][0] };
}
function utm(x, z) {                       // map metres -> UTM 32N (Krüger series)
  const lat = LAT0 - z / MLAT, lon = LON0 + x / MLON, a = 6378137, f = 1/298.257223563, n = f/(2-f), e = Math.sqrt(f*(2-f)), L = (lon-9)*Math.PI/180, p = lat*Math.PI/180;
  const t = Math.sinh(Math.atanh(Math.sin(p)) - e*Math.atanh(e*Math.sin(p))), xi = Math.atan2(t, Math.cos(L)), et = Math.asinh(Math.sin(L)/Math.hypot(t, Math.cos(L)));
  let E = et, N = xi; [n/2 - 2*n*n/3 + 5*n**3/16, 13*n*n/48 - 3*n**3/5, 61*n**3/240].forEach((c, i) => { const j = 2*(i+1); E += c*Math.cos(j*xi)*Math.sinh(j*et); N += c*Math.sin(j*xi)*Math.cosh(j*et); });
  const A = .9996*a/(1+n)*(1 + n*n/4 + n**4/64); return [500000 + A*E, A*N];
}
const sheets = [1, 2, 3, 4].map(i => tif(`${raw}/f${i}.tif`)), wide = tif(`${raw}/coarse.tif`);
function sample(t, E, N) { const u = (E-t.E)/t.s - .5, v = (t.N-N)/t.s - .5, i = Math.max(0, Math.min(t.W-2, Math.floor(u))), j = Math.max(0, Math.min(t.H-2, Math.floor(v))), a = Math.max(0, Math.min(1, u-i)), b = Math.max(0, Math.min(1, v-j)), k = j*t.W+i, q = [t.v[k], t.v[k+1], t.v[k+t.W], t.v[k+t.W+1]]; if (q.some(h => !(h > -500 && h < 3000))) return NaN; return (q[0]*(1-a)+q[1]*a)*(1-b) + (q[2]*(1-a)+q[3]*a)*b; }
const raw5 = (E, N) => { const t = sheets[(N < 4929000 ? 2 : 0) + (E < 685650 ? 0 : 1)]; const h = sample(t, E, N); return Number.isNaN(h) ? sample(wide, E, N) : h; };

function blur(src, w, h, sig) {            // separable gaussian, borders renormalised
  const r = Math.ceil(sig*3), k = Array.from({ length: r*2+1 }, (_, i) => Math.exp(-((i-r)**2)/(2*sig*sig))), t = new Float32Array(w*h), o = new Float32Array(w*h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, q = 0; for (let d = -r; d <= r; d++) { const p = i+d; if (p < 0 || p >= w) continue; s += src[j*w+p]*k[d+r]; q += k[d+r]; } t[j*w+i] = s/q; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, q = 0; for (let d = -r; d <= r; d++) { const p = j+d; if (p < 0 || p >= h) continue; s += t[p*w+i]*k[d+r]; q += k[d+r]; } o[j*w+i] = s/q; }
  return o;
}
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v-a)/(b-a))); return t*t*(3-2*t); };

// ---- fine grid: work at 12.5 m, then keep every second point
const D = 12.5, M = 16, w = (FINE.w-1)*2+1+2*M, h = (FINE.h-1)*2+1+2*M, g = new Float32Array(w*h); let holes = 0;
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [E, N] = utm(FINE.x0+(i-M)*D, FINE.z0+(j-M)*D); let s = 0; for (const a of [-3, 3]) for (const b of [-3, 3]) s += raw5(E+a, N+b)/4; if (Number.isNaN(s)) { holes++; s = i ? g[j*w+i-1] : 0; } g[j*w+i] = s; }
console.log('grid', w, h, 'holes', holes);
// Hills keep their detail. The plain is smoothed much more: what is left there is railway banks, ditches and house plots, not relief.
const sharp = blur(g, w, h, 1.1), soft = blur(g, w, h, 7), trend = blur(g, w, h, 10), mix = new Float32Array(w*h);
for (let j = 1; j < h-1; j++) for (let i = 1; i < w-1; i++) mix[j*w+i] = Math.hypot(trend[j*w+i+1]-trend[j*w+i-1], trend[(j+1)*w+i]-trend[(j-1)*w+i])/(2*D);
const slope = blur(mix, w, h, 5), F = new Float32Array(FINE.w*FINE.h);
for (let j = 0; j < FINE.h; j++) for (let i = 0; i < FINE.w; i++) { const k = (j*2+M)*w + i*2+M, m = smooth(.028, .07, slope[k]); F[j*FINE.w+i] = soft[k] + (sharp[k]-soft[k])*m; }
const at = (x, z) => { const u = (x-FINE.x0)/FINE.s, v = (z-FINE.z0)/FINE.s, i = Math.floor(u), j = Math.floor(v), a = u-i, b = v-j, k = j*FINE.w+i; return (F[k]*(1-a)+F[k+1]*a)*(1-b) + (F[k+FINE.w]*(1-a)+F[k+FINE.w+1]*a)*b; };
const zero = at(0, 0); console.log('Piazza Maggiore', zero.toFixed(1), 'm above sea level = 0');
for (let i = 0; i < F.length; i++) F[i] -= zero;
// Hillside roads: flatten the ground across the carriageway to the height of the road centre line. Without this,
// a road draped over a steep cross slope twists sideways (very visible on the climb to San Luca).
{ const F0 = F.slice(), fineAt = (x, z) => { const u = (x-FINE.x0)/FINE.s, v = (z-FINE.z0)/FINE.s, i = Math.floor(u), j = Math.floor(v), a = u-i, b = v-j, k = j*FINE.w+i; return (F0[k]*(1-a)+F0[k+1]*a)*(1-b) + (F0[k+FINE.w]*(1-a)+F0[k+FINE.w+1]*a)*b; };
  const RH = { motorway: 7, trunk: 5.5, primary: 5, secondary: 4.7, tertiary: 4.4, unclassified: 3.4, residential: 3.3, living_street: 2.9, service: 2.2, pedestrian: 3.5, busway: 2.8 };
  const CELL = 40, grid = new Map(), segs = [];
  for (const e of JSON.parse(fs.readFileSync(`${raw}/r2.json`, 'utf8')).elements) { const t = e.tags || {}, hw = t.highway; if (!hw || !e.geometry || /footway|path|steps|cycleway|track|platform|proposed|construction|bridleway/.test(hw) || t.area === 'yes' || t.tunnel === 'yes' || t.layer && Number(t.layer) < 0) continue; const half = RH[hw]; if (!half) continue;
    const g = e.geometry.map(p => [(p.lon-LON0)*MLON, -(p.lat-LAT0)*MLAT]);
    for (let i = 1; i < g.length; i++) { const a = g[i-1], b = g[i], dx = b[0]-a[0], dz = b[1]-a[1], L2 = dx*dx+dz*dz; if (L2 < .25 || L2 > 160000) continue; const s = [a[0], a[1], dx, dz, L2, half], reach = half + 24, id0 = segs.length; segs.push(s); for (let cx = Math.floor((Math.min(a[0],b[0])-reach)/CELL); cx <= Math.floor((Math.max(a[0],b[0])+reach)/CELL); cx++) for (let cz = Math.floor((Math.min(a[1],b[1])-reach)/CELL); cz <= Math.floor((Math.max(a[1],b[1])+reach)/CELL); cz++) { const key = cx*100000+cz; let l = grid.get(key); if (!l) grid.set(key, l = []); l.push(id0); } } }
  let changed = 0;
  for (let j = 1; j < FINE.h-1; j++) for (let i = 1; i < FINE.w-1; i++) { const k = j*FINE.w+i, x = FINE.x0+i*FINE.s, z = FINE.z0+j*FINE.s, f0 = F0[k];
    const relief = Math.max(Math.abs(f0-F0[k-1]), Math.abs(f0-F0[k+1]), Math.abs(f0-F0[k-FINE.w]), Math.abs(f0-F0[k+FINE.w])); if (relief < .9) continue;
    let bestD = 1e9, px = 0, pz = 0, bhalf = 0; for (let cx = Math.floor((x-30)/CELL); cx <= Math.floor((x+30)/CELL); cx++) for (let cz = Math.floor((z-30)/CELL); cz <= Math.floor((z+30)/CELL); cz++) { const l = grid.get(cx*100000+cz); if (!l) continue; for (const si of l) { const s = segs[si], ax = s[0], az = s[1], dx = s[2], dz = s[3], L2 = s[4]; let u = ((x-ax)*dx+(z-az)*dz)/L2; if (u < 0) u = 0; else if (u > 1) u = 1; const qx = ax+dx*u, qz = az+dz*u, d = Math.hypot(x-qx, z-qz); if (d < bestD) { bestD = d; px = qx; pz = qz; bhalf = s[5]; } } }
    if (bestD >= bhalf + 24) continue; const wgt = bestD <= bhalf + 3 ? 1 : 1 - smooth(bhalf + 3, bhalf + 24, bestD); if (wgt > 0) { F[k] += (fineAt(px, pz) - f0) * wgt; changed++; } }
  console.log('road corridors levelled at', changed, 'grid points');
}

// Level pads: monuments modelled as one flat-based piece must not be cut by a slope. [x, z, half-length x, half-length z, blend]
const PADS = [[10, 70, 110, 150, 260, 0], [296, -53, 45, 45, 130], [-3578, 1632, 48, 42, 45]];
for (const [x, z, hx, hz, b, lvl] of PADS) { const y = lvl ?? at(x, z); for (let j = 0; j < FINE.h; j++) for (let i = 0; i < FINE.w; i++) { const d = Math.hypot(Math.max(0, Math.abs(FINE.x0+i*FINE.s-x)-hx), Math.max(0, Math.abs(FINE.z0+j*FINE.s-z)-hz)), m = 1 - smooth(0, b, d), k = j*FINE.w+i; if (m > 0) F[k] += (y-F[k])*m; } console.log('pad', x, z, y.toFixed(1)); }
// Parco della Montagnola: the plain was smoothed too much and lost its real hill. Restore an elevated, gently domed park.
for (let j = 0; j < FINE.h; j++) for (let i = 0; i < FINE.w; i++) { const x = FINE.x0+i*FINE.s, z = FINE.z0+j*FINE.s, d = Math.hypot(x-240, z+926); if (d < 138) { const u = d/138; F[j*FINE.w+i] += 6.8 * (1 - smooth(.32, 1, u)); } }

// ---- horizon grid
const C = new Float32Array(FAR.w*FAR.h); let gaps = 0;
for (let j = 0; j < FAR.h; j++) for (let i = 0; i < FAR.w; i++) { let s = 0, n = 0; const [E, N] = utm(FAR.x0+i*FAR.s, FAR.z0+j*FAR.s); for (let a = -50; a <= 50; a += 50) for (let b = -50; b <= 50; b += 50) { const v = sample(wide, E+a, N+b); if (!Number.isNaN(v)) { s += v; n++; } } if (!n) gaps++; C[j*FAR.w+i] = n ? s/n - zero : NaN; }
for (let pass = 0; pass < 300 && C.some(Number.isNaN); pass++) { const p = C.slice(); for (let j = 0; j < FAR.h; j++) for (let i = 0; i < FAR.w; i++) if (Number.isNaN(p[j*FAR.w+i])) { let s = 0, n = 0; for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1]]) { const x = i+a, y = j+b; if (x < 0 || y < 0 || x >= FAR.w || y >= FAR.h || Number.isNaN(p[y*FAR.w+x])) continue; s += p[y*FAR.w+x]; n++; } if (n) C[j*FAR.w+i] = s/n; } }
console.log('horizon gaps filled', gaps);
const q = s => v => Math.max(-32000, Math.min(32000, Math.round(v/s)));
const Ci = Int16Array.from(C, q(FAR.q)), Fi = Int16Array.from(F, q(FINE.q));
// The fine grid fades into the coarse one over its last 500 m, so that both agree along the border
for (let j = 0; j < FINE.h; j++) for (let i = 0; i < FINE.w; i++) { const e = Math.min(i, j, FINE.w-1-i, FINE.h-1-j); if (e > 20) continue;
  const u = (FINE.x0+i*FINE.s-FAR.x0)/FAR.s, v = (FINE.z0+j*FINE.s-FAR.z0)/FAR.s, a = Math.min(FAR.w-2, Math.floor(u)), b = Math.min(FAR.h-2, Math.floor(v)), fx = u-a, fz = v-b, k = b*FAR.w+a, [p, r, s, t] = [Ci[k], Ci[k+1], Ci[k+FAR.w], Ci[k+FAR.w+1]];
  const c = fx+fz <= 1 ? p+(r-p)*fx+(s-p)*fz : t+(s-t)*(1-fx)+(r-t)*(1-fz), n = j*FINE.w+i; const g = c*FAR.q/FINE.q; Fi[n] = Math.round(g + (Fi[n]-g)*smooth(0, 20, e)); }
// Predict each value from its neighbours and store the small differences, low and high bytes apart: gzip then does the rest
const pack = (A, w) => { const n = A.length, o = Buffer.alloc(n*2); for (let i = 0; i < n; i++) { const l = i%w ? A[i-1] : 0, u = i >= w ? A[i-w] : 0, c = i%w && i >= w ? A[i-w-1] : 0, d = (A[i]-(l+u-c)) << 16 >> 16, z = ((d << 1) ^ (d >> 31)) & 0xffff; o[i] = z & 255; o[n+i] = z >> 8; } return o; };
const bin = zlib.gzipSync(Buffer.concat([pack(Fi, FINE.w), pack(Ci, FAR.w)]), { level: 9 }); fs.writeFileSync(`${out}/terrain.bin`, bin);

// ---- the free-standing portico of San Luca, from Porta Saragozza over the Meloncello to the sanctuary
const el = JSON.parse(fs.readFileSync(`${raw}/r2.json`, 'utf8')).elements, line = id => el.find(e => e.id === id).geometry.map(p => [Math.round((p.lon-LON0)*MLON*10)/10, Math.round(-(p.lat-LAT0)*MLAT*10)/10]);
const portico = [[475874629, 1], [1169736239, 1], [1169736238, 0], [1169736240, 1], [262546473, 1], [1169736241, 1], [1169736246, 1], [1169736245, 1], [631503820, 1], [631503821, 1], [304115591, 1], [456639482, 1], [456639483, 1], [969534376, 1], [969534375, 1]].map(([id]) => line(id));
const near = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]), chain = [line(475874629)].map(l => near(l[0], [-1084, 362]) < 5 ? l : l.reverse())[0], left = portico.slice(1);
while (left.length) { const e = chain.at(-1); let best = null; left.forEach((l, i) => { for (const r of [0, 1]) { const d = near(e, r ? l.at(-1) : l[0]); if (!best || d < best.d) best = { d, i, r }; } }); if (best.d > 12) break; const l = left.splice(best.i, 1)[0]; chain.push(...(best.r ? l.reverse() : l).slice(best.d < .3 ? 1 : 0)); }
console.log('portico points', chain.length, 'metres', Math.round(chain.reduce((s, p, i) => i ? s+near(p, chain[i-1]) : 0, 0)), 'unused pieces', left.length, 'end', chain.at(-1));
// The lower half runs inside the houses of Via Saragozza (they have their own porticoes); from the Meloncello up it stands alone.
// Bays of about 4 m: x0, z0, x1, z1, closed side (1 or -1, the one away from the road) or 2 where a street passes through.
const segs = chain.slice(1).map((b, i) => [chain[i], b]), from = segs.findIndex(([, b]) => near(b, [-2543, 413]) < 2) + 1, path = chain.slice(from), pts = [path[0]]; { let left = 4.05; for (let i = 1; i < path.length; i++) { let a = path[i-1]; const b = path[i]; for (let d = near(a, b); d >= left; d = near(a, b)) { a = [a[0]+(b[0]-a[0])*left/d, a[1]+(b[1]-a[1])*left/d]; pts.push(a); left = 4.05; } left -= near(a, b); } }
const roads = []; for (const e of el) { const t = e.tags || {}; if (!e.geometry || !t.highway || /footway|path|steps|track|cycleway|platform/.test(t.highway) || t.area === 'yes') continue; const l = line(e.id); for (let i = 1; i < l.length; i++) if (l[i][0] < -2500 && l[i][0] > -3700 && l[i][1] > 380 && l[i][1] < 1750) roads.push([l[i-1], l[i]]); }
const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
let bays = []; for (let i = 1; i < pts.length; i++) { const a = pts[i-1], b = pts[i], m = [(a[0]+b[0])/2, (a[1]+b[1])/2]; if (m[0] < -3583 && m[1] > 1603) break;       // reached the church
  let best = 30, side = 0, hit = false; for (const [c, d] of roads) { if (cross(a, b, c, d)) hit = true; const dx = d[0]-c[0], dz = d[1]-c[1], u = Math.max(0, Math.min(1, ((m[0]-c[0])*dx+(m[1]-c[1])*dz)/(dx*dx+dz*dz || 1))), p = [c[0]+u*dx, c[1]+u*dz], D = near(m, p); if (D < best) { best = D; side = -Math.sign(-(b[1]-a[1])*(p[0]-m[0]) + (b[0]-a[0])*(p[1]-m[1])); } }
  bays.push([a, b, side, hit]); }
for (let i = 0, last = 1; i < bays.length; i++) { let v = 0; for (let j = Math.max(0, i-6); j <= Math.min(bays.length-1, i+6); j++) v += bays[j][2]; last = v ? Math.sign(v) : last; bays[i][4] = last; }
const flat = []; for (let i = 0; i < bays.length; i++) { const w = bays[i+1]?.[3] && !bays[i][3] ? 1 : 0; if (w || bays[i][3]) { let j = i + w; while (bays[j+1]?.[3]) j++; j = Math.min(j + (w ? 0 : 1), bays.length-1); flat.push([...bays[i][0], ...bays[j][1], 2]); i = j; } else flat.push([...bays[i][0], ...bays[i][1], bays[i][4]]); }
console.log('bays', flat.length, 'street crossings', flat.filter(b => b[4] === 2).map(b => [Math.round(b[0]), Math.round(b[1])].join()).join(' '), 'last', flat.at(-1).map(Math.round).join());
fs.writeFileSync(`${out}/terrain.json`, JSON.stringify({ source: 'Regione Emilia-Romagna, DTM 5x5', licence: 'CC BY 4.0', url: 'https://geoportale.regione.emilia-romagna.it/', zero: Math.round(zero*10)/10, fine: FINE, far: FAR, portico: flat.flatMap(b => b.map(v => Math.round(v*100)/100)) }));
console.log('terrain.bin', (bin.length/1024).toFixed(0), 'KB'); const H = (x, z) => Fi[Math.round((z-FINE.z0)/25)*FINE.w + Math.round((x-FINE.x0)/25)]*FINE.q;
for (const [n, x, z] of [['San Luca', -3576, 1632], ['San Michele in Bosco', 0, 1330], ['Porta Galliera', 140, -1140], ['Porta Saragozza', -1046, 365], ['Meloncello', -2510, 404], ['Paderno', -1400, 5200], ['Monte Donato', 1100, 3300], ['Reno', -4500, -1000]]) console.log(n, H(x, z).toFixed(1));
let hi = 0; Fi.forEach(v => { hi = Math.max(hi, v); }); console.log('highest in fine grid', hi*FINE.q);
