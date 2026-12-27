// node tools/patch-parking.mjs — after build-roadgraph, patch-vie and patch-kerbs: no parked car over another one, a wall,
// a lamp, a stop, a pole or a piece of street furniture, nor up on a pavement. A car moves a little along its own length
// where that is enough, otherwise its place stays empty. Running it twice changes nothing. --dry only counts.
import fs from 'node:fs';
const root = new URL('..', import.meta.url), read = f => JSON.parse(fs.readFileSync(new URL(f, root))), dry = process.argv.includes('--dry');
const C = 16, grid = () => { const m = new Map(); return { add(x0, z0, x1, z1, v) { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = i + ',' + j; (m.get(k) || m.set(k, []).get(k)).push(v); } },
  near(x, z, r) { const s = new Set(); for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) for (const v of m.get(i + ',' + j) || []) s.add(v); return s; } }; };
const walls = grid(), things = grid(), streets = grid(), cars = grid();
const seg = (g, a, b, v, pad = 0) => g.add(Math.min(a[0], b[0]) - pad, Math.min(a[1], b[1]) - pad, Math.max(a[0], b[0]) + pad, Math.max(a[1], b[1]) + pad, v);
const thing = (x, z, r, kind) => things.add(x - r, z - r, x + r, z + r, { x, z, r, kind });
// radius of the furniture of data/props (tools/build-props.mjs); what hangs over one's head or lies flat is not listed
const R = { bench: .8, bin: .3, bollard: .1, rack: .4, bike: .45, recycle: .75, post: .3, fountain: .3, planter: .45, table: .4, chair: .25, parasol: .1, kiosk: 1.6, stall: 1.3, sign: .08, poster: .5, fence: .3, statue: 1.1, menu: .2, crate: .35, cone: .2, box: .3, shrub: .4, hedge: .6, barrier: .7, flowers: .4 };
const props = {}; for (const f of fs.readdirSync(new URL('data/props/', root))) if (f !== 'species.json') Object.assign(props, read('data/props/' + f));
for (const [k, v] of Object.entries(props)) { const [i, j] = k.split(',').map(Number); for (const [type, a] of Object.entries(v.p || {})) if (R[type]) for (let n = 0; n < a.length; n += 4) thing(i * 500 + a[n] / 100, j * 500 + a[n+1] / 100, R[type], 'arredo'); }
for (const f of fs.readdirSync(new URL('data/t/', root))) for (const [k, t] of Object.entries(read('data/t/' + f))) {
  for (const b of t.b) { if (b.k === 'roof' || b.gf) continue; for (const r of b.p) r.forEach((a, i) => { const c = r[(i + 1) % r.length]; seg(walls, a, c, [a, c]); }); }
  for (const b of t.b) if (b.gf) for (const r of b.gf.g) for (const ring of r) ring.forEach((a, i) => { const c = ring[(i + 1) % ring.length]; seg(walls, a, c, [a, c]); });
  const w = props[k]?.r; if (w) t.s.forEach((s, n) => { if (!w[n] || s.cov) return; const half = w[n][0] / 20, sw = [w[n][1] / 10, w[n][2] / 10]; for (let i = 1; i < s.p.length; i++) seg(streets, s.p[i-1], s.p[i], { a: s.p[i-1], b: s.p[i], half, sw }, half + 3); });
  for (let i = 0; i < t.t.length; i += 2) thing(t.t[i], t.t[i+1], .22, 'albero');
}
{ const L = read('data/lamps.json').lamps; for (let i = 0; i < L.length; i += 7) { const t = L[i] & 7; if (t === 0 || t > 2) thing(L[i+1] / 10, L[i+2] / 10, .12, 'lampione'); } }
{ const d = read('data/transit.json'), P = d.poles, s = d.stops; for (let i = 0; i < P.length; i += 6) if (!P[i]) thing(P[i+3] / 10, P[i+4] / 10, .16, 'palo');
  for (let i = 0; i < s.length; i += 6) { const f = s[i+4]; if (f & 1) continue; const x = s[i] / 10, z = s[i+1] / 10, c = Math.cos(s[i+2] / 100), n = Math.sin(s[i+2] / 100), at = (lx, lz, r) => thing(x + c * lx + n * lz, z - n * lx + c * lz, r, 'fermata');
    at(.27, -2.9, .15); if (f >> 3 & 1 && f >> 1 & 1) for (let lz = -1.8; lz <= 1.81; lz += .6) { at(.75, lz, .1); at(1.85, lz, .1); } } }
const car = (x, z, yaw, two) => ({ x, z, dx: -Math.sin(yaw), dz: -Math.cos(yaw), hl: two ? .9 : 2.25, hw: two ? .38 : .9, two });
const overlap = (a, b) => { for (const o of [a, b]) for (let k = 0; k < 2; k++) { const ux = k ? -o.dz : o.dx, uz = k ? o.dx : o.dz, ra = Math.abs(a.dx*ux + a.dz*uz) * a.hl + Math.abs(-a.dz*ux + a.dx*uz) * a.hw, rb = Math.abs(b.dx*ux + b.dz*uz) * b.hl + Math.abs(-b.dz*ux + b.dx*uz) * b.hw; if (Math.abs((a.x - b.x)*ux + (a.z - b.z)*uz) >= ra + rb - .03) return false; } return true; };
const local = (o, x, z) => [(x - o.x) * o.dx + (z - o.z) * o.dz, -(x - o.x) * o.dz + (z - o.z) * o.dx];
const crosses = (o, a, b) => { const p = local(o, ...a), q = local(o, ...b); let t0 = 0, t1 = 1; for (let k = 0; k < 2; k++) { const h = k ? o.hw : o.hl, d = q[k] - p[k]; if (Math.abs(d) < 1e-9) { if (Math.abs(p[k]) > h) return false; continue; } const u = (-h - p[k]) / d, w = (h - p[k]) / d; t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); if (t0 > t1) return false; } return true; };
// on a pavement: a point of the car inside the strip beside a street, by more than a hand, and on no carriageway
function pavement(o) {
  let n = 0; for (const [u, v] of [[0, 1], [0, -1], [.7, 1], [.7, -1], [-.7, 1], [-.7, -1]]) { const x = o.x + o.dx * u * o.hl - o.dz * v * (o.hw - .35), z = o.z + o.dz * u * o.hl + o.dx * v * (o.hw - .35); let strip = false, road = false;
    for (const s of streets.near(x, z, 1)) { const ex = s.b[0] - s.a[0], ez = s.b[1] - s.a[1], t = ((x - s.a[0]) * ex + (z - s.a[1]) * ez) / (ex*ex + ez*ez || 1), q = Math.max(0, Math.min(1, t)), d = Math.hypot(x - s.a[0] - ex*q, z - s.a[1] - ez*q);
      if (d <= s.half) { road = true; break; } if (t > 0 && t < 1 && d < s.half + s.sw[((x - s.a[0]) * -ez + (z - s.a[1]) * ex) > 0 ? 1 : 0]) strip = true; }
    if (strip && !road) n++; }
  return n > 1;
}
function fault(o, lot) {
  for (const s of cars.near(o.x, o.z, 6)) if (overlap(o, s)) return 'un\'altra auto';
  for (const [a, b] of walls.near(o.x, o.z, o.hl + .5)) if (crosses(o, a, b)) return 'muro';
  for (const t of things.near(o.x, o.z, o.hl + 2)) { const [u, v] = local(o, t.x, t.z); if (Math.hypot(Math.max(0, Math.abs(u) - o.hl), Math.max(0, Math.abs(v) - o.hw)) < t.r - .03) return t.kind; }
  if (!o.two && !lot && pavement(o)) return 'marciapiede';
  return null;
}
const count = {}; let all = 0, moved = 0, gone = 0;
for (const f of fs.readdirSync(new URL('data/graph/', root)).sort()) { const d = read('data/graph/' + f); if (!d.p) continue; const keep = [];
  for (let i = 0; i < d.p.length; i += 3) { const x = d.p[i] / 10, z = d.p[i+1] / 10, code = d.p[i+2], cat = Math.floor(code / 360), yaw = code % 360 * Math.PI / 180, two = cat === 1; all++;
    let o = car(x, z, yaw, two); const why = fault(o, cat === 2);
    if (why) { count[why] = (count[why] || 0) + 1; o = null; for (const s of two ? [.3, -.3, .6, -.6] : [.4, -.4, .8, -.8, 1.2, -1.2]) { const q = car(Math.round((x - Math.sin(yaw) * s) * 10) / 10, Math.round((z - Math.cos(yaw) * s) * 10) / 10, yaw, two); if (!fault(q, cat === 2)) { o = q; moved++; break; } } if (!o) { gone++; continue; } }
    cars.add(o.x - 3, o.z - 3, o.x + 3, o.z + 3, o); keep.push(Math.round(o.x * 10), Math.round(o.z * 10), code); }
  d.p = keep; if (!dry) fs.writeFileSync(new URL('data/graph/' + f, root), JSON.stringify(d)); }
console.log(`veicoli parcheggiati ${all}: in difetto ${moved + gone} (spostati ${moved}, tolti ${gone})`); console.table(count);
