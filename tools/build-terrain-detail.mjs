// Usage: node tools/build-terrain-detail.mjs <folder with f1..f4.tif and coarse.tif> <data-dir>
// Recover local ground detail from the same regional 5m DTM already used to build terrain.bin.
// Elevation: Regione Emilia-Romagna, "DTM 5x5" (LiDAR based ground model, buildings and trees removed), CC BY 4.0,
// https://servizigis.regione.emilia-romagna.it/arcgis/rest/services/public/Dtm5x5/ImageServer (exportImage, EPSG:32632, F32 TIFF, noData=-9999).
//   f1..f4.tif: 5 m cells, bbox (E,N) 675500,4929000,685650,4939000 | 685650,4929000,695800,4939000 | 675500,4919000,685650,4929000 | 685650,4919000,695800,4929000, size 2030x2000
//   coarse.tif: 50 m cells, bbox 658000,4901000,715000,4959000, size 1140x1160 (for the horizon)
//   r2.json: the Overpass answer to tools/queries/q2.txt (portico of San Luca)
// Writes terrain-detail.json (5 m ground of the centre) and terrain-montagnola.json (levels of the paved upper side along the walls of the Montagnola).
import { ZONES, SQUARE, inRing, lineDist } from '../lib/montagnola-plan.js';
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


const meta = JSON.parse(fs.readFileSync(`${out}/terrain.json`,'utf8'));
const bytes=zlib.gunzipSync(fs.readFileSync(`${out}/terrain.bin`)); const f=meta.fine, n=f.w*f.h, vals=new Int16Array(n);
for(let i=0;i<n;i++){const z=bytes[i]|bytes[n+i]<<8,d=(z>>1)^-(z&1),l=i%f.w?vals[i-1]:0,u=i>=f.w?vals[i-f.w]:0,c=i%f.w&&i>=f.w?vals[i-f.w-1]:0;vals[i]=l+u-c+d;}
function old(x,z){const u=(x-f.x0)/f.s,v=(z-f.z0)/f.s,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*f.w+i;return f.q*(a+b<=1?vals[k]+(vals[k+1]-vals[k])*a+(vals[k+f.w]-vals[k])*b:vals[k+f.w+1]+(vals[k+f.w]-vals[k+f.w+1])*(1-a)+(vals[k+1]-vals[k+f.w+1])*(1-b));}
function rawGround(x,z){return raw5(...utm(x,z))-meta.zero;}

// 200 metre aligned edges allow the ground/road tessellator to use the 5 m grid inside the patch.
const detail = { x0: -200, z0: -1600, s: 5, w: 201, h: 241, q: .02 };
const h = (i,j) => rawGround(detail.x0+i*detail.s,detail.z0+j*detail.s);
const source = new Float32Array(detail.w*detail.h);
for(let j=0;j<detail.h;j++) for(let i=0;i<detail.w;i++) source[j*detail.w+i]=h(i,j);
const samples = (i,j) => {const a=[]; for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++) if(i+dx>=0&&j+dz>=0&&i+dx<detail.w&&j+dz<detail.h){ const v=source[(j+dz)*detail.w+i+dx]; if(Number.isFinite(v))a.push(v); } return a.sort((a,b)=>a-b);};
// Reject isolated DEM holes and blend the outer 80m to the existing elevation mesh without discontinuities.
const values=[];for(let j=0;j<detail.h;j++)for(let i=0;i<detail.w;i++) {
 const x=detail.x0+i*5,z=detail.z0+j*5,base=old(x,z),a=samples(i,j),v=source[j*detail.w+i],med=a.length?a[a.length>>1]:base;
 // A median suppresses isolated building artefacts; retaining the original value where close preserves terraces.
 const actual=Number.isFinite(v)?Math.abs(v-med)>2.4?med:.75*v+.25*med:med;
 const edge=Math.min(i,j,detail.w-1-i,detail.h-1-j)*5; const t=Math.min(1,edge/80),mix=t*t*(3-2*t);
 values.push(Math.round((base+(actual-base)*mix)/detail.q));
}
// ---- Montagnola and Piazza dell'8 Agosto. A 5 m grid smears every retaining wall over five to ten metres. Here the ground stays at the level of the LOW side
// right up to the wall and under everything built; the high side next to the wall is drawn by layers/montagnola.js as paving at its own level (terrain-montagnola.json).
const G = (i, j) => values[j*detail.w+i]*detail.q, at = (v, x, z) => { const u=(x-detail.x0)/5, w=(z-detail.z0)/5, i=Math.floor(u), j=Math.floor(w), a=u-i, b=w-j, k=j*detail.w+i; return a+b<=1 ? v[k]+(v[k+1]-v[k])*a+(v[k+detail.w]-v[k])*b : v[k+detail.w+1]+(v[k+detail.w]-v[k+detail.w+1])*(1-a)+(v[k+1]-v[k+detail.w+1])*(1-b); };
const base = values.map(v => v*detail.q), top = base.slice(), low = base.slice(), X = i => detail.x0+i*5, Z = j => detail.z0+j*5, box = { i0: 60, i1: 110, j0: 90, j1: 194 };
// Holes that are not there: the scan of the square has pits several metres deep beside the car park
{ const near = [...base]; for (let j = box.j0; j < box.j1; j++) for (let i = box.i0; i < box.i1; i++) if (inRing(X(i), Z(j), SQUARE)) { const l = []; for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) if (inRing(X(i+a), Z(j+b), SQUARE)) l.push(near[(j+b)*detail.w+i+a] + b*5*-.0095); l.sort((a, b) => a-b); const m = l[Math.floor(l.length*.6)], k = j*detail.w+i; if (Math.abs(base[k]-m) > .3) base[k] = top[k] = low[k] = m; } }
const TRI = [[[0,0],[1,0],[0,1]],[[0,0],[-1,0],[0,-1]],[[0,0],[1,0],[1,-1]],[[0,0],[0,-1],[1,-1]],[[0,0],[-1,0],[-1,1]],[[0,0],[0,1],[-1,1]]];
for (const zone of ZONES) {
  const { cliff, low: ring, level, hole } = zone, clean = [], hi = (x, z) => !inRing(x, z, ring);
  for (let j = box.j0; j < box.j1; j++) for (let i = box.i0; i < box.i1; i++) { const x = X(i), z = Z(j); if (hi(x, z) && lineDist(x, z, cliff) > (hole ? 9 : 8) && lineDist(x, z, cliff) < 26 && (hole || inRing(x, z, zone.apron) || lineDist(x, z, zone.apron, true) < 12)) clean.push([x, z, base[j*detail.w+i]]); }
  for (let j = box.j0; j < box.j1; j++) for (let i = box.i0; i < box.i1; i++) {
    const x = X(i), z = Z(j), k = j*detail.w+i, d = lineDist(x, z, cliff); if (d > 60) continue;
    if (hi(x, z) || d < 8) if (d < 8.1) { let s = 0, n = 0; for (const [a, b, h] of clean) { const w = 1/((a-x)**2+(b-z)**2+4)**1.5; s += w*h; n += w; } top[k] = s/n; }      // the high side carried on to the wall
    if (!hi(x, z)) { const l = level(x, z); if (l === l && (hole || low[k] > l+.12 || low[k] < l-.6)) low[k] = l; continue; }
    let touch = false; for (const t of TRI) for (let a = 0; a <= 8 && !touch; a++) for (let b = 0; a+b <= 8 && !touch; b++) { const u = a/8, v = b/8, px = x+5*(t[1][0]*u+t[2][0]*v), pz = z+5*(t[1][1]*u+t[2][1]*v); if (inRing(px, pz, ring) && lineDist(px, pz, cliff) > .05) touch = true; }
    if (touch) { const l = level(x, z); low[k] = l === l ? l : Math.min(base[k], top[k]); } else low[k] = top[k]; }
}
// Check: on the open high side the ground must be the top surface, below the paving it must never come through
{ const bad = { high: 0, low: 0 }, list = []; for (let x = 110; x < 340; x += .5) for (let z = -1140; z < -640; z += .5) for (const q of ZONES) { if (inRing(x, z, q.low)) { if (at(low, x, z) > q.level(x, z)+.35 && !q.hole) { bad.low++; list.push([x, z, at(low, x, z)]); } continue; } if (lineDist(x, z, q.cliff) > 25 || q.name === 'pincio' && x > 232 && z < -1078) continue; const paved = inRing(x, z, q.apron), g = at(low, x, z), t = at(top, x, z); if (paved ? g > t+.01 : Math.abs(g-t) > .12 && (q.hole || inRing(x, z, q.apron) || lineDist(x, z, q.apron, true) < 6)) { bad.high++; if (list.length < 4000) list.push([x, z, g, t]); } }
  console.log('Montagnola: spots where the ground shows wrongly', bad); const seen = new Set(); for (const [x, z, ...h] of list) { const k = Math.round(x/8)+','+Math.round(z/8); if (!seen.has(k)) { seen.add(k); console.log(x, z, h.map(v => v.toFixed(1)).join(' ')); } } }
for (let k = 0; k < values.length; k++) values[k] = Math.round(low[k]/detail.q);
{ const w = box.i1-box.i0, h = box.j1-box.j0, v = []; for (let j = box.j0; j < box.j1; j++) for (let i = box.i0; i < box.i1; i++) v.push(Math.round(top[j*detail.w+i]/detail.q)); fs.writeFileSync(`${out}/terrain-montagnola.json`, JSON.stringify({ x0: X(box.i0), z0: Z(box.j0), s: 5, w, h, q: detail.q, values: v })); }
fs.writeFileSync(`${out}/terrain-detail.json`,JSON.stringify({...detail,values}));
