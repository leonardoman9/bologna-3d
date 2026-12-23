// Usage: node --max-old-space-size=6000 tools/build-props.mjs <folder with r2,r3,r4,r6.json> <data-dir>
// Run after build-city.mjs: it reads the finished tiles (data/t) and writes data/props/{i}_{j}.json next to them:
//   { "i,j": { n, r, g, m, k, p } } per 500 m tile, everything relative to the tile corner
//   n number of streets in the tile (a check that both builds match), r per street [width, left pavement, right pavement] in dm,
//   g extra ground [kind, x,z,x,z...] dm, m road paint [type, extra, x0,z0,x1,z1] cm, k parking bays [x,z,yaw,length] dm and degrees,
//   p props { type: [x,z,yaw degrees,variant,...] } cm
// and data/props/species.json: one letter per tree, in the same order as the trees of each tile.
import fs from 'node:fs';
import { menuFor } from '../lib/props-menus.js';
const [,, raw, out] = process.argv;
const read = i => JSON.parse(fs.readFileSync(`${raw}/r${i}.json`, 'utf8')).elements;
const LAT0 = 44.4938, LON0 = 11.3430, SUB = 500, r0 = LAT0 * Math.PI / 180;
const MLAT = 111132.92 - 559.82 * Math.cos(2*r0) + 1.175 * Math.cos(4*r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3*r0);
const r1 = v => Math.round(v * 10) / 10, pt = g => [r1((g.lon - LON0) * MLON), r1(-(g.lat - LAT0) * MLAT)], fine = g => [(g.lon - LON0) * MLON, -(g.lat - LAT0) * MLAT];
const same = (a, b) => Math.abs(a[0]-b[0]) < .05 && Math.abs(a[1]-b[1]) < .05;
const num = s => { const v = parseFloat(String(s ?? '').replace(',', '.')); return v > 0 ? v : 0; };
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) c = !c; return c; };
const area2 = p => { let a = 0; for (let i = 0, j = p.length-1; i < p.length; j = i++) a += p[j][0]*p[i][1] - p[i][0]*p[j][1]; return a / 2; };
const cen = p => p.reduce((s, q) => [s[0]+q[0]/p.length, s[1]+q[1]/p.length], [0, 0]);
const box = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const near2 = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1], u = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1))); return [a[0]+u*dx, a[1]+u*dz]; };
const segD = (x, z, a, b) => { const c = near2(x, z, a, b); return Math.hypot(x-c[0], z-c[1]); };
const H = (a, b = 0, c = 0) => Math.abs(Math.sin(a * 12.9898 + b * 78.233 + c * 37.7) * 43758.5453) % 1;
class Grid { constructor(c) { this.c = c; this.m = new Map(); } add(x0, z0, x1, z1, v) { const c = this.c; for (let i = Math.floor(x0/c); i <= Math.floor(x1/c); i++) for (let j = Math.floor(z0/c); j <= Math.floor(z1/c); j++) { const k = i*8192+j, a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]); } }
  near(x, z, r) { const c = this.c, s = new Set(); for (let i = Math.floor((x-r)/c); i <= Math.floor((x+r)/c); i++) for (let j = Math.floor((z-r)/c); j <= Math.floor((z+r)/c); j++) for (const v of this.m.get(i*8192+j) || []) s.add(v); return s; } }
const cell = (x, z) => [Math.floor(x/SUB), Math.floor(z/SUB)].join();

// ---- the finished city: tiles, buildings, street centre lines
const tiles = new Map(), solid = new Grid(24), walls = new Grid(12), lines = new Grid(20);
for (const f of fs.readdirSync(`${out}/t`)) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(`${out}/t/${f}`, 'utf8')))) tiles.set(k, v);
const addB = b => { if (b.k === 'roof') return; solid.add(...box(b.p[0]), b); b.p.forEach((ring, ri) => ring.forEach((a, i) => { const c = ring[(i+1)%ring.length], q = box([a, c]); walls.add(...q, { a, b: c, w: +b.w[ri][i], o: b, hole: ri }); })); };
for (const b of JSON.parse(fs.readFileSync(`${out}/landmarks.json`, 'utf8'))) addB(b);
for (const t of tiles.values()) { t.b.forEach(addB); for (const s of t.s) for (let i = 1; i < s.p.length; i++) lines.add(...box([s.p[i-1], s.p[i]]), { a: s.p[i-1], b: s.p[i], s }); }
const city = JSON.parse(fs.readFileSync(`${out}/city.json`, 'utf8')), old = (x, z) => inside(x, z, city.ring);
const inB = (x, z) => { for (const b of solid.near(x, z, 0)) if (inside(x, z, b.p[0]) && !b.p.slice(1).some(h => inside(x, z, h))) return b; return null; };
const wallD = (x, z, r = 6) => { let d = r; for (const w of walls.near(x, z, r)) d = Math.min(d, segD(x, z, w.a, w.b)); return d; };
const WIDTH = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, living_street: 5.5, pedestrian: 7, busway: 5, service: 4, track: 2.6, footway: 2.2, steps: 2.4, cycleway: 2, path: 1.5 };
const FOOT = new Set(['footway', 'path', 'steps', 'cycleway', 'track', 'bridleway']);
const STONE = /sett|paving|cobble|stone/;

const T = new Map(), tile = (x, z) => { const k = cell(x, z); return tiles.has(k) ? T.get(k) || T.set(k, { n: tiles.get(k).s.length, r: [], g: [], m: [], k: [], p: {} }).get(k) : null; };
const org = (x, z) => [Math.floor(x/SUB)*SUB, Math.floor(z/SUB)*SUB], cm = v => Math.round(v*100), count = {};
// road paint types; shared with layers/streets.js
const P = { line: 0, dash: 1, double: 2, zebra: 3, stop: 4, give: 5, yellow: 6, arrow: 7, bike: 8, blue: 9, dots: 10, lane: 11, thirty: 12, pit: 13, yellowDash: 14, thin: 15, stopWord: 16, bikeCross: 17 };
function mark(t, e, a, b) { const x = (a[0]+b[0])/2, z = (a[1]+b[1])/2, q = tile(x, z); if (!q) return; const [ox, oz] = org(x, z); q.m.push(t, Math.round(e), cm(a[0]-ox), cm(a[1]-oz), cm(b[0]-ox), cm(b[1]-oz)); count['m'+t] = (count['m'+t] || 0) + 1; }

// ---- roads: how lanes, pavements, bays and lines are laid out
const ways = read(2), CLASS = { motorway: 8, trunk: 7, primary: 6, secondary: 5, tertiary: 4, busway: 3.5, unclassified: 3, residential: 2, living_street: 1 }, roads = [], byNode = new Map(), wayOf = new Map();
const cross = new Map(), ctl = new Map(), pts = read(6), tag = e => e.tags || {};
for (const e of pts) if (e.type === 'node') { const t = tag(e); if (t.highway === 'crossing') cross.set(e.id, e); else if (/^(stop|give_way|traffic_signals)$/.test(t.highway || '')) ctl.set(e.id, e); }
const cw = new Map();                      // crossing ways carry marking tags too
for (const e of ways) { const t = tag(e); if (e.type === 'way' && (t.footway === 'crossing' || t.cycleway === 'crossing' || t.path === 'crossing')) for (const n of e.nodes) (cw.get(n) || cw.set(n, []).get(n)).push(e); }
for (const e of ways) {
  const t = tag(e), k = (t.highway || '').replace(/_link$/, ''); if (e.type !== 'way' || !e.geometry || t.area === 'yes' || t.place || num(-(t.layer || 0)) > 0 || t.tunnel === 'yes' || t.indoor === 'yes') continue;
  const p = e.geometry.map(fine), c = cen(p), one = t.oneway === 'yes' || t.junction === 'roundabout' || k === 'motorway', link = /_link$/.test(t.highway || '');
  const lanes = Math.min(6, num(t.lanes) || (one ? (CLASS[k] >= 5 && !link ? 2 : 1) : 2)), own = num(t.width) && num(t.width) < 20 ? num(t.width) : 0;
  let w = Math.min(own || (link ? 6 : WIDTH[k]) || 4, 16); if (!own && CLASS[k] && !link) w = Math.min(16, Math.max(w, lanes * 2.9 + .6));
  const o = { e, t, k, p, one, link, lanes, w, cls: CLASS[k] || 0, stone: k === 'pedestrian' || STONE.test(t.surface || ''), old: old(...c), bridge: !!t.bridge };
  wayOf.set(e.id, o); if (!o.cls) continue; roads.push(o); const seq = p.map((q, i) => [q[0], q[1]]);
  e.nodes.forEach((n, i) => { for (const j of [i-1, i+1]) if (seq[j]) (byNode.get(n) || byNode.set(n, []).get(n)).push({ o, i, to: seq[j] }); });
}
const dirOf = (a, b) => { const L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1; return [(b[0]-a[0])/L, (b[1]-a[1])/L]; };
const urban = o => { let n = 0, m = 0; for (let i = 1; i < o.p.length; i++) { const [a, b] = [o.p[i-1], o.p[i]], L = Math.hypot(b[0]-a[0], b[1]-a[1]); for (let d = 5; d < L || d === 5; d += 25) { m++; const u = Math.min(d/L, 1); if (wallD(a[0]+(b[0]-a[0])*u, a[1]+(b[1]-a[1])*u, 26) < 25.9) n++; } } return n >= m * .4; };
for (const o of roads) {
  const t = o.t, both = v => t[`sidewalk:${v}`] ?? (t['sidewalk:both'] ?? t.sidewalk), has = v => { const s = both(v); if (s === undefined) return null; return s === 'both' || s === 'yes' || s === 'separate' || s === v ? 1 : 0; };
  const can = o.cls <= 6 && o.cls > 1 && !o.link && o.k !== 'busway'; o.urban = o.cls <= 6 && urban(o); const base = o.cls >= 4 ? 2.6 : 1.9;
  o.sw = ['left', 'right'].map(v => !can ? 0 : (has(v) ?? (o.urban ? 1 : 0)) * base);
  // cycle lanes and kerb-side parking take space from the outer edges of the carriageway
  const cyc = v => { const s = t[`cycleway:${v}`] ?? t['cycleway:both'] ?? (o.one && v === 'left' ? null : t.cycleway); return s === 'lane' ? 1.4 : 0; };
  o.cyc = [cyc('left'), cyc('right')]; const par = v => { const s = t[`parking:${v}`] ?? t['parking:both'] ?? t[`parking:lane:${v}`] ?? t['parking:lane:both']; return s === undefined ? null : /lane|yes|parallel/.test(s) ? 2 : 0; }; o.par = [par('left') ?? 0, par('right') ?? 0];
  const spare = o.w - o.lanes * 2.9 - o.cyc[0] - o.cyc[1]; if (spare < o.par[0] + o.par[1]) o.par = [0, 0];
  if (par('right') === null && par('left') === null && spare > 1.95 && o.urban && !o.stone && !o.link && o.cls <= 4 && t.junction !== 'roundabout') o.par[H(o.e.id) < .7 ? 1 : 0] = 2;
}
function sub(p, a, b) {                      // part of a polyline between two distances along it
  const q = []; let d = 0; for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]), at = s => [p[i-1][0]+(p[i][0]-p[i-1][0])*(s-d)/L, p[i-1][1]+(p[i][1]-p[i-1][1])*(s-d)/L];
    if (L > 1e-6 && d + L > a && d < b) { if (!q.length) q.push(at(Math.max(a, d))); q.push(at(Math.min(b, d+L))); } d += L; } return q; }
const len = p => { let d = 0; for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); return d; };
const shift = (p, o) => p.map((q, i) => { const a = i ? dirOf(p[i-1], q) : dirOf(q, p[1]), b = i < p.length-1 ? dirOf(q, p[i+1]) : a; let n = [-(a[1]+b[1]), a[0]+b[0]]; const L = Math.hypot(...n) || 1; n = [n[0]/L, n[1]/L]; const c = Math.max(.6, -a[1]*n[0]+a[0]*n[1]); return [q[0]+n[0]*o/c, q[1]+n[1]*o/c]; });
const poly = (t, p, o, phase = 0) => { if (p.length < 2) return; const q = shift(p, o); let d = phase; for (let i = 1; i < q.length; i++) { mark(t, Math.round(d*10) % 7500, q[i-1], q[i]); d += Math.hypot(q[i][0]-q[i-1][0], q[i][1]-q[i-1][1]); } };
const at = (p, s) => { const q = sub(p, Math.max(0, s-.5), s+.5); const u = q.length > 1 ? dirOf(q[0], q.at(-1)) : [1, 0]; let d = 0; for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); if (s <= d+L || i === p.length-1) { const f = L ? Math.min(1, Math.max(0, (s-d)/L)) : 0; return { c: [p[i-1][0]+(p[i][0]-p[i-1][0])*f, p[i-1][1]+(p[i][1]-p[i-1][1])*f], u }; } d += L; } };
const signs = [];                             // [x, z, yaw it faces, face]
const SIGN = { cross: 0, noentry: 1, stop: 2, give: 3, thirty: 4, park: 5, oneway: 6, bike: 7 };
const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
const marked = id => { const t = tag(cross.get(id)), v = [t['crossing:markings'], ...(cw.get(id) || []).map(e => tag(e)['crossing:markings'])].filter(Boolean).join(' '); if (/zebra|ladder|yes|lines|surface/.test(v)) return 1; if (/^(no|no no)$/.test(v) || t.crossing === 'unmarked') return 0; if (/dots/.test(v)) return 2; return /zebra|marked|uncontrolled|traffic_signals/.test(t.crossing || '') ? 1 : 0; };
let zebras = 0;
for (const o of roads) {
  const ids = o.e.nodes, cum = [0]; for (let i = 1; i < o.p.length; i++) cum.push(cum[i-1] + Math.hypot(o.p[i][0]-o.p[i-1][0], o.p[i][1]-o.p[i-1][1]));
  const junction = i => { const a = byNode.get(ids[i]) || []; return a.length > 2; };
  const trim = (i, d) => { let m = 0; for (const a of byNode.get(ids[i])) { if (a.o === o) continue; const u = dirOf(o.p[i], a.to), s = Math.abs(u[0]*d[1]-u[1]*d[0]); if (s < .3) continue; m = Math.max(m, a.o.w/2/Math.max(s, .55) + .9); } return m; };
  const ends = [0]; for (let i = 1; i < ids.length-1; i++) if (junction(i)) ends.push(i); ends.push(ids.length-1);
  for (let e = 1; e < ends.length; e++) {
    const i0 = ends[e-1], i1 = ends[e], J0 = junction(i0), J1 = junction(i1); let s0 = cum[i0] + (J0 ? trim(i0, dirOf(o.p[i0], o.p[i0+1])) : 0), s1 = cum[i1] - (J1 ? trim(i1, dirOf(o.p[i1], o.p[i1-1])) : 0);
    const gaps = [], stops = [];
    for (let i = i0; i <= i1; i++) {
      const id = ids[i], c = cross.get(id), s = cum[i], k = c && (i > i0 || e === 1) ? marked(id) : 0, first = byNode.get(id)?.[0]?.o === o;
      if (c && marked(id)) { const D = o.cls >= 4 ? 3 : 2.5; gaps.push([s - D/2 - .35, s + D/2 + .35]);
        if (k && first) { const u = dirOf(o.p[Math.max(0, i-1)], o.p[Math.min(o.p.length-1, i+1)]), n = [-u[1], u[0]], h = o.w/2 - .25, q = o.p[i]; zebras++;
          const isBike = (cw.get(id) || []).some(e => tag(e).highway === 'cycleway'), isFoot = !isBike || (cw.get(id) || []).some(e => tag(e).footway === 'crossing') || k === 1 && !(cw.get(id) || []).length;
          const A = m => [q[0]-n[0]*h+u[0]*m, q[1]-n[1]*h+u[1]*m], B = m => [q[0]+n[0]*h+u[0]*m, q[1]+n[1]*h+u[1]*m];
          if (isFoot && k === 1) mark(P.zebra, D*10, A(isBike ? -.9 : 0), B(isBike ? -.9 : 0)); if (isBike) { const m = isFoot && k === 1 ? D/2 + .2 : 0; mark(P.bikeCross, 0, A(m), B(m)); mark(P.dots, 5, A(m-1.15), B(m-1.15)); mark(P.dots, 5, A(m+1.15), B(m+1.15)); gaps.push([s-1.8, s+D/2+1.8]); }
          if (o.cls >= 4 && tag(c).crossing !== 'traffic_signals') for (const f of o.one ? [1] : [1, -1]) signs.push([q[0]+f*n[0]*(o.w/2+.5)-f*u[0]*(D/2+.4), q[1]+f*n[1]*(o.w/2+.5)-f*u[1]*(D/2+.4), yawOf(-f*u[0], -f*u[1]), SIGN.cross]);
        } }
      const x = ctl.get(id); if (x) { const t = tag(x), d = t.direction || t['traffic_signals:direction']; for (const f of [1, -1]) if ((f === 1 || !o.one) && !(d === 'forward' && f < 0) && !(d === 'backward' && f > 0)) {
        if (!d && !o.one && (f > 0 ? cum[i1]-s > s-cum[i0] : cum[i1]-s < s-cum[i0])) continue; stops.push({ s, f, k: t.highway }); } }
    }
    if (s1 - s0 < 3) continue;
    // controls at the junction end: mapped signs, or a give-way line where a small street meets a larger one
    for (const f of o.one ? [1] : [1, -1]) { const J = f > 0 ? J1 : J0, end = f > 0 ? s1 : s0; if (!J) continue; const S = stops.filter(q => q.f === f && Math.abs(q.s - end) < 30);
      const arms = byNode.get(ids[f > 0 ? i1 : i0]), top = Math.max(...arms.map(a => a.o.cls)), sig = arms.some(a => a.o !== o && ctl.has(ids[f > 0 ? i1 : i0]) && tag(ctl.get(ids[f > 0 ? i1 : i0])).highway === 'traffic_signals');
      let kind = S.length ? S.sort((a, b) => Math.abs(a.s-end) - Math.abs(b.s-end))[0].k : sig ? 'traffic_signals' : o.cls < top && o.t.junction !== 'roundabout' && !o.stone && H(o.e.id, e) < .75 ? 'give_way' : null; if (!kind) continue;
      let s = end; for (const g of [...gaps].sort((a, b) => f > 0 ? b[0]-a[0] : a[0]-b[0])) if (Math.abs((g[0]+g[1])/2 - end) < 14) s = f > 0 ? Math.min(s, g[0] - .7) : Math.max(s, g[1] + .7);
      if (s < s0 - 1 || s > s1 + 1 || s1 - s0 < 5) continue; const { c, u } = at(o.p, s), n = [-u[1]*f, u[0]*f], R = o.w/2 - .2, L = o.one ? -R : .15, A = [c[0]+n[0]*L, c[1]+n[1]*L], B = [c[0]+n[0]*R, c[1]+n[1]*R];
      if (kind === 'give_way') mark(P.give, 0, B, A); else { mark(P.stop, 0, A, B); }   // the point of the triangles looks at the driver: that is the left side of the B to A line
      const mid = (L+R)/2, up = d => [c[0]-u[0]*f*d+n[0]*mid, c[1]-u[1]*f*d+n[1]*mid]; if (kind === 'stop') mark(P.stopWord, 0, up(4.2), up(1.6));
      if (kind !== 'traffic_signals') signs.push([c[0]+n[0]*(o.w/2+.5), c[1]+n[1]*(o.w/2+.5), yawOf(-u[0]*f, -u[1]*f), kind === 'stop' ? SIGN.stop : SIGN.give]);
      gaps.push(f > 0 ? [s - .3, s1 + 9] : [s0 - 9, s + .3]);
      // arrows ahead of busy junctions
      const TL = (o.t['turn:lanes'] || (f > 0 ? o.t['turn:lanes:forward'] : o.t['turn:lanes:backward']) || '').split('|'), nl = o.one ? o.lanes : Math.max(1, Math.round(o.lanes/2)); if (s1 - s0 > 26 && (TL[0] || nl > 1) && kind === 'traffic_signals') {
        const x0 = o.one ? -o.w/2 + o.par[0] + o.cyc[0] : 0, x1 = o.w/2 - o.par[1] - o.cyc[1], lw = (x1-x0)/nl; for (let l = 0; l < nl; l++) { const v = TL[l] ?? '', m = (/left/.test(v) ? 1 : 0) | (/through/.test(v) || !v ? 2 : 0) | (/right/.test(v) ? 4 : 0);
          for (const d of [9, 24]) { if (d > s1 - s0 - 8) continue; const q = at(o.p, s - f*d), g = [-q.u[1]*f, q.u[0]*f], y = x0 + lw*(l+.5); mark(P.arrow, m, [q.c[0]+g[0]*y-q.u[0]*f*2, q.c[1]+g[1]*y-q.u[1]*f*2], [q.c[0]+g[0]*y+q.u[0]*f*2, q.c[1]+g[1]*y+q.u[1]*f*2]); } } }
    }
    // no-entry signs where a one-way street comes out
    if (o.one && J1 && o.cls <= 4 && o.t.junction !== 'roundabout' && s1 - s0 > 15) { const { c, u } = at(o.p, s1), n = [-u[1], u[0]]; signs.push([c[0]-n[0]*(o.w/2+.5), c[1]-n[1]*(o.w/2+.5), yawOf(u[0], u[1]), SIGN.noentry]); }
    if (o.k === 'residential' && J0 && s1 - s0 > 40 && !o.stone) { const { c, u } = at(o.p, s0 + 11), n = [-u[1], u[0]], y = o.one ? (o.par[0]-o.par[1])/2 : o.w/4; if (H(o.e.id, e, 3) < .4) mark(P.thirty, 0, [c[0]+n[0]*y-u[0]*1.3, c[1]+n[1]*y-u[1]*1.3], [c[0]+n[0]*y+u[0]*1.3, c[1]+n[1]*y+u[1]*1.3]); if (H(o.e.id, e, 4) < .3) signs.push([c[0]+n[0]*(o.w/2+.5), c[1]+n[1]*(o.w/2+.5), yawOf(-u[0], -u[1]), SIGN.thirty]); }
    // lines run between the gaps
    gaps.sort((a, b) => a[0]-b[0]); const runs = []; let s = s0; for (const g of gaps) { if (g[0] > s + 1) runs.push([s, Math.min(g[0], s1)]); s = Math.max(s, g[1]); } if (s1 > s + 1) runs.push([s, s1]);
    const plain = o.cls <= 2 || o.stone, L0 = -o.w/2, x0 = L0 + o.par[0] + o.cyc[0], x1 = o.w/2 - o.par[1] - o.cyc[1];
    for (const [a, b] of runs) { if (b - a < 1.2) continue; const q = sub(o.p, a, b); if (q.length < 2) continue;
      if (!o.stone) for (const f of [0, 1]) { const g = f ? 1 : -1, edge = g*o.w/2;
        if (o.cyc[f]) { const y = edge - g*(o.par[f] + o.cyc[f]/2); poly(P.lane, q, y, 0); poly(P.yellow, q, edge - g*(o.par[f] + o.cyc[f] + .04)); for (let d = 6; d < b-a-4; d += 45) { const v = at(q, d), n = [-v.u[1], v.u[0]], h = o.one || g > 0 ? 1 : -1; mark(P.bike, 0, [v.c[0]+n[0]*y-v.u[0]*.9*h, v.c[1]+n[1]*y-v.u[1]*.9*h], [v.c[0]+n[0]*y+v.u[0]*.9*h, v.c[1]+n[1]*y+v.u[1]*.9*h]); } }
        if (o.par[f] && b - a > 9) { const y = edge - g*o.par[f], c = o.old ? P.blue : P.thin; poly(c, sub(q, 1.5, b-a-1.5), y); for (let d = 1.5; d <= b-a-1.4; d += 5.2) { const v = at(q, d), n = [-v.u[1], v.u[0]]; mark(c, 0, [v.c[0]+n[0]*(edge-g*.1), v.c[1]+n[1]*(edge-g*.1)], [v.c[0]+n[0]*y, v.c[1]+n[1]*y]); if (d + 5.2 <= b-a-1.4) { const m = at(q, d+2.6); bay(m.c[0]-m.u[1]*(edge-g), m.c[1]+m.u[0]*(edge-g), yawOf(...m.u), 5.2); } } }
        if (o.cls >= 4 && !o.cyc[f]) poly(P.line, q, edge - g*(o.par[f] + .25)); }
      if (plain && !(o.t.lanes && !o.one && o.w >= 5.8 && !o.stone && !o.old)) continue; if (o.stone) continue;
      const nl = o.lanes, lw = (x1-x0)/nl; const phase = a - s0;
      for (let l = 1; l < nl; l++) { const y = x0 + lw*l, mid = !o.one && l === Math.round(nl/2); if (mid && nl > 3) { poly(P.double, q, y); continue; }
        // the last metres before a junction are a solid line
        const so = Math.min(18, (b-a)*.35), z0 = J0 && a - s0 < 1.5 ? so : 0, z1 = J1 && s1 - b < 12 ? so : 0; if (z0) poly(P.line, sub(q, 0, z0), y); if (z1) poly(P.line, sub(q, b-a-z1, b-a), y); poly(P.dash, sub(q, z0, b-a-z1), y, phase); }
    }
  }
}
function bay(x, z, yaw, L) { const q = tile(x, z); if (!q || inB(x, z)) return; const [ox, oz] = org(x, z); q.k.push(Math.round((x-ox)*10), Math.round((z-oz)*10), Math.round(yaw*57.2958), Math.round(L*10)); count.bays = (count.bays || 0) + 1; }

// cycle paths: a bike on the ground now and then
for (const e of ways) { const t = tag(e); if (t.highway !== 'cycleway' || !e.geometry || t.cycleway === 'crossing') continue; const p = e.geometry.map(fine), L = len(p); if (L < 25) continue; for (let d = 8; d < L-6; d += 60) { const v = at(p, d); mark(P.bike, 0, [v.c[0]-v.u[0]*.9, v.c[1]-v.u[1]*.9], [v.c[0]+v.u[0]*.9, v.c[1]+v.u[1]*.9]); } }

// ---- street widths and pavements, in the order build-city.mjs wrote them: matched by geometry, so the two builds need not share code
const roadG = new Grid(20); for (const o of roads) for (let i = 1; i < o.p.length; i++) roadG.add(...box([o.p[i-1], o.p[i]]), { a: o.p[i-1], b: o.p[i], o });
let matched = 0, unmatched = 0;
for (const [k, t] of tiles) { const [i, j] = k.split(',').map(Number), q = tile(i*SUB+1, j*SUB+1); q.r = t.s.map(s => { if (!CLASS[s.k] || s.cov) return 0; let bi = 0, bl = -1; for (let n = 1; n < s.p.length; n++) { const l = Math.hypot(s.p[n][0]-s.p[n-1][0], s.p[n][1]-s.p[n-1][1]); if (l > bl) { bl = l; bi = n; } }
  const a = s.p[bi-1], b = s.p[bi], mx = (a[0]+b[0])/2, mz = (a[1]+b[1])/2; let best = null, bd = .3; for (const g of roadG.near(mx, mz, 1)) { if (g.o.k !== s.k) continue; const d = segD(mx, mz, g.a, g.b) + segD(...a, g.a, g.b)*.1; if (d < bd) { bd = d; best = g.o; } }
  if (!best) { unmatched++; return 0; } matched++; s._ = best; return [Math.round(best.w*10), Math.round(best.sw[0]*10), Math.round(best.sw[1]*10)]; }); }
// distance from the edge of the nearest carriageway (negative: on it), and from the nearest centre line
const width = s => s._ ? s._.w : Math.min(s.w || (s.link ? 6 : WIDTH[s.k]) || 4, 16);
const kerbD = (x, z, r = 12) => { let d = r, o = null; for (const l of lines.near(x, z, r)) { if (FOOT.has(l.s.k) || l.s.cov) continue; const v = segD(x, z, l.a, l.b) - width(l.s)/2; if (v < d) { d = v; o = l; } } return [d, o]; };
const axisD = (x, z, r = 4) => { let d = r; for (const l of lines.near(x, z, r)) d = Math.min(d, segD(x, z, l.a, l.b)); return d; };
const nearestRoad = (x, z, r = 25) => { let d = r, o = null; for (const l of lines.near(x, z, r)) { if (FOOT.has(l.s.k) || l.s.cov) continue; const v = segD(x, z, l.a, l.b); if (v < d) { d = v; o = l; } } return o; };

// ---- props. avoid = things other layers build here (lamps, stops, signals); taken = what is already placed
const avoid = new Grid(8), taken = new Grid(4), treeG = new Grid(8), LIGHT = new Set(['chair', 'table', 'bike', 'parasol', 'menu', 'crate', 'cone', 'box', 'shrub', 'hedge', 'barrier', 'fence', 'flowers']);
for (const e of pts) if (e.type === 'node' && /^(street_lamp|bus_stop|traffic_signals)$/.test(tag(e).highway || '')) { const p = fine(e); avoid.add(...p, ...p, [...p, tag(e).highway === 'bus_stop' ? 2.5 : .7]); }
for (const t of tiles.values()) for (let i = 0; i < t.t.length; i += 2) treeG.add(t.t[i], t.t[i+1], t.t[i], t.t[i+1], [t.t[i], t.t[i+1]]);
const R = { bench: .95, bin: .3, bollard: .1, rack: .4, bike: .55, recycle: .75, post: .35, fountain: .3, planter: .45, table: .4, chair: .3, parasol: .3, kiosk: 1.7, stall: 1.5, sign: .1, poster: 1.1, fence: .3, slide: 1.4, swing: 1.6, spring: .4, carousel: 1.1, statue: 1.3, pool: 5, menu: .3, crate: .4, cone: .2, box: .3, shrub: .5, hedge: .6, barrier: .8, flowers: .5, arch: 1 };
const clear = (x, z, r, self = 0) => { for (const [a, b, q] of avoid.near(x, z, 3)) if (Math.hypot(a-x, b-z) < q + r) return false; for (const [a, b] of treeG.near(x, z, r+.4)) if (Math.hypot(a-x, b-z) < r + .3) return false; for (const [a, b, q] of taken.near(x, z, r+2)) if (Math.hypot(a-x, b-z) < q + r - self) return false; return true; };
// Solid things must never close a passage: they stay off every centre line and either touch a wall or leave room to pass
function put(type, x, z, yaw = 0, v = 0, opt = {}) {
  const r = opt.r ?? R[type], light = LIGHT.has(type), q = tile(x, z); if (!q || inB(x, z)) return false;
  if (!opt.force) { const w = wallD(x, z, 3); if (w < Math.min(r, .3) || !light && w < r + .95 && w > r*.7 + .15 && type !== 'bollard' && type !== 'sign') return false; if (axisD(x, z, Math.max(r+1.2, (opt.axis ?? 0)+.2)) < (light ? opt.axis ?? .5 : r + .75)) return false; if (!clear(x, z, opt.gap ?? r, opt.self)) return false; if (opt.kerb !== undefined && kerbD(x, z)[0] < opt.kerb) return false; }
  const [ox, oz] = org(x, z); (q.p[type] ||= []).push(cm(x-ox), cm(z-oz), Math.round(((yaw % 6.28319) + 6.28319) % 6.28319 * 57.2958), v); taken.add(x, z, x, z, [x, z, opt.gap ?? r]); count[type] = (count[type] || 0) + 1; return true;
}
const push = (x, z, m) => { const [d, l] = kerbD(x, z); if (d >= m || !l) return [x, z]; const c = near2(x, z, l.a, l.b); let u = [x-c[0], z-c[1]], L = Math.hypot(...u); if (L < .05) { const e = dirOf(l.a, l.b); u = [-e[1], e[0]]; L = 1; } const w = width(l.s)/2 + m; return [c[0]+u[0]/L*w, c[1]+u[1]/L*w]; };
const faceRoad = (x, z) => { const l = nearestRoad(x, z); if (!l) return [H(x, z)*6.28, null]; const c = near2(x, z, l.a, l.b); return [yawOf(c[0]-x, c[1]-z), l]; };

// statues first: they are few and must win their place
const STATUE = [[/A Garibaldi/, 1, 0], [/VIII Agosto/, 2, 0], [/^San Petronio/, 3, 0], [/Ugo Bassi/, 4, 0], [/Minghetti/, 5, 0], [/San Domenico/, 6, 0], [/Panzacchi/, 7, 0], [/Carducci$|Carducci"?$/i, 7, 0], [/Cavour/, 7, 0], [/Padre Pio/, 8, 0]];
for (const e of pts) { const t = tag(e), n = t.name || ''; if (e.type !== 'node' || !(t.historic || t.tourism === 'artwork') || /plaque|stolperstein|stone/.test(t.memorial || '') || /targa|Nettuno/i.test(n)) continue; let [x, z] = fine(e); const s = STATUE.find(s => s[0].test(n)); if (!s && !/statue/.test((t.artwork_type || '') + (t.memorial || ''))) continue; if (inB(x, z) || wallD(x, z, 3) < 1.5) continue; [x, z] = push(x, z, 1.5); if (Math.abs(axisD(x, z, 4)) < 2.1) { const c = [...lines.near(x, z, 4)].map(l => near2(x, z, l.a, l.b)).sort((a, b) => Math.hypot(a[0]-x, a[1]-z) - Math.hypot(b[0]-x, b[1]-z))[0]; const L = Math.hypot(x-c[0], z-c[1]) || 1; x = c[0] + (x-c[0])/L*2.2; z = c[1] + (z-c[1])/L*2.2; } put('statue', x, z, faceRoad(x, z)[0], s ? s[1] : 7, { force: 1 }); }
{ const e = ways.find(e => e.id === 4277755), g = e.members.filter(m => m.role !== 'inner' && m.geometry).flatMap(m => m.geometry.map(fine)), b = box(g), c = [(b[0]+b[2])/2, (b[1]+b[3])/2]; let x = c[0], z = c[1]; for (let d = 0; d < 14 && (inB(x, z) || wallD(x, z, 6) < 5.9 || axisD(x, z, 3) < 2.2); d += .5) { x = c[0]+Math.cos(d*4)*d; z = c[1]+Math.sin(d*4)*d; } console.log('Galvani', x.toFixed(1), z.toFixed(1), b.map(Math.round)); put('statue', x, z, 0, 9, { force: 1 }); }    // Luigi Galvani, in the middle of his square
for (const e of [...pts, ...read(4)]) if (tag(e).amenity === 'fountain' && !/Nettuno/i.test(tag(e).name || '')) { const p = e.geometry ? e.geometry.map(fine) : [fine(e)], c = cen(p), r = e.geometry ? Math.sqrt(Math.abs(area2(p))/Math.PI) : 1.6; if (Math.hypot(c[0]+27, c[1]+52) < 18 || inB(...c) || r > 14) continue; put('pool', ...c, 0, Math.round(r*10), { r: r+.2, force: axisD(...c, r+1.2) > r+.7 && wallD(...c, 8) > r+.8 }); }

// simple mapped furniture
const el = f => pts.filter(e => e.type === 'node' && f(tag(e), e));
for (const e of el(t => t.amenity === 'bench')) { const [x0, z0] = fine(e), t = tag(e); let [x, z] = push(x0, z0, .7), yaw; const d = num(t.direction); if (d || t.direction === '0') yaw = -d/57.2958; else { let b = 7, c = null; for (const l of lines.near(x, z, 7)) { const v = segD(x, z, l.a, l.b); if (v < b && v > .3) { b = v; c = near2(x, z, l.a, l.b); } } yaw = c ? yawOf(c[0]-x, c[1]-z) : H(x, z)*6.28; if (c && b < 1.75) { const k = 1.75/b; x = c[0]+(x-c[0])*k; z = c[1]+(z-c[1])*k; } } put('bench', x, z, yaw, /stone|concrete|brick/.test(t.material || '') ? 1 : t.backrest === 'no' ? 2 : 0); }
for (const e of el(t => t.amenity === 'waste_basket')) { const [x, z] = push(...fine(e), .4); put('bin', x, z, faceRoad(x, z)[0], old(x, z) ? 0 : 1); }
for (const e of el(t => t.barrier === 'bollard')) { const [x, z] = fine(e), l = nearestRoad(x, z, 6); if (l) { const u = dirOf(l.a, l.b), n = [-u[1], u[0]], c = near2(x, z, l.a, l.b), w = Math.min(width(l.s)/2, 4); if (segD(x, z, l.a, l.b) < .6) { for (const f of [-1, 1]) for (let y = 1.1; y < w; y += 1.5) put('bollard', c[0]+n[0]*y*f, c[1]+n[1]*y*f, 0, 0, { r: .1 }); continue; } } put('bollard', x, z); }
for (const e of el(t => t.amenity === 'post_box')) { const [x, z] = push(...fine(e), .4); let w = null, d = 4; for (const q of walls.near(x, z, 4)) { const v = segD(x, z, q.a, q.b); if (v < d) { d = v; w = q; } } if (w) { const c = near2(x, z, w.a, w.b), u = dirOf(w.a, w.b), n = [u[1], -u[0]]; let g = inB(c[0]+n[0]*.4, c[1]+n[1]*.4) ? -1 : 1; put('post', c[0]+n[0]*g*.22, c[1]+n[1]*g*.22, yawOf(n[0]*g, n[1]*g), 0, { force: !w.w && axisD(c[0], c[1], 2) > 1.2 }); } else put('post', x, z, faceRoad(x, z)[0]); }
for (const e of el(t => t.amenity === 'drinking_water' || t.man_made === 'water_tap')) { const [x, z] = push(...fine(e), .5); put('fountain', x, z, faceRoad(x, z)[0]); }
for (const e of el(t => t.amenity === 'recycling' && t.recycling_type !== 'centre' && t.location !== 'underground')) { const t = tag(e), [x, z] = push(...fine(e), 1), [yaw, l] = faceRoad(x, z), u = l ? dirOf(l.a, l.b) : [1, 0]; const kinds = [[/paper|cardboard/, 0], [/plastic|cans/, 1], [/glass/, 2], [/organic|green_waste/, 3], [/waste/, 4]].filter(([r]) => Object.keys(t).some(k => k.startsWith('recycling:') && t[k] === 'yes' && r.test(k))).map(q => q[1]); const list = kinds.length ? kinds.slice(0, 5) : [0, 1, 4].slice(0, 1 + Math.floor(H(x, z)*3)); list.forEach((v, i) => { const o = (i - (list.length-1)/2) * 1.7; put('recycle', x+u[0]*o, z+u[1]*o, yaw, v, { gap: .8, kerb: .2 }); }); }
const rackAt = (x, z, u, n) => { for (let i = 0; i < n; i++) { const o = (i - (n-1)/2) * .95, a = x+u[0]*o, b = z+u[1]*o; if (kerbD(a, b)[0] < .5) continue; const y = yawOf(-u[1], u[0]); if (put('rack', a, b, y, 0, { gap: .3, r: .35 })) for (const f of [-1, 1]) if (H(a, b, f) < .62) put('bike', a+u[0]*.24*f, b+u[1]*.24*f, y + (H(a, b, f+5) < .5 ? Math.PI : 0), Math.floor(H(a, b, f+9)*8), { gap: .1, self: .6, axis: .8 }); } };
for (const e of pts) { const t = tag(e); if (t.amenity !== 'bicycle_parking' || /shed|lockers|building/.test(t.bicycle_parking || '')) continue; const g = e.geometry && e.geometry.map(fine), n = Math.max(2, Math.min(9, Math.round((num(t.capacity) || 8) / 2))); if (g) { const c = cen(g.length > 2 && same(g[0], g.at(-1)) ? g.slice(0, -1) : g); let L = 0, u = [1, 0]; for (let i = 1; i < g.length; i++) { const l = Math.hypot(g[i][0]-g[i-1][0], g[i][1]-g[i-1][1]); if (l > L) { L = l; u = dirOf(g[i-1], g[i]); } } rackAt(...c, u, Math.min(12, Math.max(2, Math.floor(L/.95)))); } else { const [x, z] = push(...fine(e), 1), l = nearestRoad(x, z); rackAt(x, z, l ? dirOf(l.a, l.b) : [1, 0], n); } }
for (const e of el(t => t.advertising)) { const [x, z] = push(...fine(e), .8); put('poster', x, z, faceRoad(x, z)[0], Math.floor(H(x, z)*6)); }
for (const e of el(t => /^(newsagent|kiosk)$/.test(t.shop || ''))) { let [x, z] = fine(e); if (inB(x, z)) continue; [x, z] = push(x, z, 1.9); put('kiosk', x, z, faceRoad(x, z)[0], tag(e).shop === 'kiosk' ? 1 : 0); }
let nSign = 0; for (const [x, z, yaw, f] of signs) { if (kerbD(x, z)[0] < .15) continue; nSign += put('sign', x, z, yaw, f, { gap: .5, axis: .7 }); }

// ---- outside cafes and restaurants: rows of tables along the front of the building
const venues = [];
const front = (x, z, R = 9) => { let best = null; for (const w of walls.near(x, z, R)) { const L = Math.hypot(w.b[0]-w.a[0], w.b[1]-w.a[1]); if (L < 2.5 || w.w === 2) continue; const c = near2(x, z, w.a, w.b), u = dirOf(w.a, w.b), n = [u[1], -u[0]], p = [c[0]+n[0]*1.5, c[1]+n[1]*1.5], g = inB(...p) ? -1 : 1; if (g < 0 && inB(c[0]-n[0]*1.5, c[1]-n[1]*1.5)) continue; let rd = 20; for (const l of lines.near(p[0], p[1], 12)) if (!l.s.cov) rd = Math.min(rd, segD(...p, l.a, l.b)); const d = Math.hypot(x-c[0], z-c[1]) + rd*.4; if (rd < 14 && (!best || d < best.d)) best = { d, c, u, n: [n[0]*g, n[1]*g], w, L }; } return best; };
for (const e of pts) { const t = tag(e); if (!/^(cafe|bar|pub|restaurant|ice_cream|fast_food)$/.test(t.amenity || '') || t.outdoor_seating === 'no') continue; const g = e.geometry?.map(fine), c = g ? cen(g) : fine(e), h = H(...c); const f = front(...c); if (!f) continue; venues.push({ c, f, t, h }); }
for (const { c, f, t, h } of venues) {
  const yes = t.outdoor_seating && t.outdoor_seating !== 'no', want = yes ? 6 : t.amenity === 'fast_food' ? (h < .3 ? 2 : 0) : h < (old(...c) ? .7 : .45) ? 4 : 0; const { u, n } = f, tint = Math.floor(H(...c, 3)*6);
  if (H(...c, 7) < .6 && !f.w.w) put('menu', f.c[0]+n[0]*.75+u[0]*1.4, f.c[1]+n[1]*.75+u[1]*1.4, yawOf(...n)+1.2, menuFor(t, H(...c, 9)), { gap: .3, axis: .9 });
  let made = 0; const depths = f.w.w ? [1.1] : [1.1, 3.1]; if (want) for (const d of depths) for (let i = 0; i < 5 && made < want; i++) { const o = (i % 2 ? 1 : -1) * Math.ceil(i/2) * 2.1, x = f.c[0]+n[0]*d+u[0]*o, z = f.c[1]+n[1]*d+u[1]*o; if (wallD(x, z, 2) < .9) continue; const [kd, l] = kerbD(x, z); if (l && l.s.k !== 'pedestrian' && !(l.s.k === 'living_street') && kd < .7) continue; if (axisD(x, z, 3) < 1.75) continue;
    if (!put('table', x, z, H(x, z)*.5, tint, { gap: 1 })) continue; made++; const a0 = yawOf(...u) + (H(x, z, 2)-.5)*.5, nc = 2 + Math.floor(H(x, z, 4)*2.6); for (let k = 0; k < nc; k++) { const a = a0 + k*Math.PI*2/nc + (H(x, z, k)-.5)*.3; put('chair', x-Math.sin(a)*.68, z-Math.cos(a)*.68, a + Math.PI, tint, { gap: .2, self: 1.2, axis: .9 }); }
    if (!f.w.w && wallD(x, z, 2) > 1 && H(x, z, 6) < .62) put('parasol', x+u[0]*.05, z+u[1]*.95, 0, tint, { gap: .2, self: 1.2, axis: 1 }); }
  if (made > 1) for (const s of [-1, 1]) put('planter', f.c[0]+n[0]*1.5+u[0]*s*6.1, f.c[1]+n[1]*1.5+u[1]*s*6.1, yawOf(...n), Math.floor(H(...c, s)*3), { axis: 1.2, gap: .5, kerb: -9 });
}
// shops: greengrocers put crates out, florists flowers, others leave boxes for the collection
for (const e of el(t => t.shop)) { const t = tag(e), c = fine(e), h = H(...c); const kind = t.shop === 'greengrocer' || t.shop === 'farm' ? 'crate' : t.shop === 'florist' ? 'flowers' : h < .12 ? 'box' : null; if (!kind) continue; const f = front(...c); if (!f) continue; const n = kind === 'box' ? 1 + Math.floor(h*30) : 5; for (let i = 0; i < n; i++) { const o = (i - (n-1)/2) * (kind === 'box' ? .55 : .85) + (kind === 'box' ? 1.5 : 0); put(kind, f.c[0]+f.n[0]*.6+f.u[0]*o, f.c[1]+f.n[1]*.6+f.u[1]*o, yawOf(...f.n), Math.floor(H(...c, i)*6), { gap: .2, axis: .9 }); } }

// ---- markets and dressed streets
const stallRows = (g, n = 99, skip = .12) => { let L = 0, u = [1, 0]; for (let i = 1; i < g.length; i++) { const l = Math.hypot(g[i][0]-g[i-1][0], g[i][1]-g[i-1][1]); if (l > L) { L = l; u = dirOf(g[i-1], g[i]); } } const v = [-u[1], u[0]], a = g.map(q => q[0]*u[0]+q[1]*u[1]), b = g.map(q => q[0]*v[0]+q[1]*v[1]), a0 = Math.min(...a), a1 = Math.max(...a), b0 = Math.min(...b), b1 = Math.max(...b); let m = 0, row = 0;
  for (let y = b0+2; y < b1-1 && m < n; y += row++ % 2 ? 3.4 : 5.6) for (let x = a0+2.2; x < a1-1.6 && m < n; x += 4.1) { const p = [x*u[0]+y*v[0], x*u[1]+y*v[1]]; if (!inside(...p, g) || H(...p) < skip) continue; const s = row % 2 ? 1 : -1; if (put('stall', ...p, yawOf(v[0]*s, v[1]*s), Math.floor(H(...p, 2)*6), { kerb: -9, gap: 1.7 })) { m++; if (H(...p, 5) < .5) put('crate', p[0]+v[0]*s*1.5+u[0]*.6, p[1]+v[1]*s*1.5+u[1]*.6, yawOf(v[0]*s, v[1]*s), Math.floor(H(...p, 6)*6), { gap: .3 }); if (H(...p, 8) < .35) put('box', p[0]-v[0]*s*1.4, p[1]-v[1]*s*1.4, H(...p)*6, 0, { gap: .2 }); } } return m; };
for (const e of pts) if (e.geometry && tag(e).amenity === 'marketplace') { const g = e.geometry.map(fine); console.log('market', tag(e).name, stallRows(g)); }
const rect = (cx, cz, a, hu, hv) => { const c = Math.cos(a), s = Math.sin(a); return [[-hu,-hv],[hu,-hv],[hu,hv],[-hu,hv],[-hu,-hv]].map(([x, z]) => [cx+x*c-z*s, cz+x*s+z*c]); };
{ const g = pts.find(e => e.id === 1134004657).geometry.map(fine); console.log('VIII Agosto', stallRows(g, 108, .36)); }
// a terrace of cafe tables in an open square: centre, direction of the rows, tables per row, rows
const terrace = (cx, cz, ux, uz, nx, nz, tint) => { const L = Math.hypot(ux, uz), u = [ux/L, uz/L], v = [-u[1], u[0]]; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = (i-(nx-1)/2)*2.7, b = (j-(nz-1)/2)*2.7, x = cx+u[0]*a+v[0]*b, z = cz+u[1]*a+v[1]*b; if (!put('table', x, z, H(x, z), tint, { gap: 1, axis: 1.7, kerb: -9 })) continue; for (let k = 0; k < 4; k++) { const A = k*1.571+H(x, z, k)*.35; if (H(x, z, k+9) < .85) put('chair', x-Math.sin(A)*.68, z-Math.cos(A)*.68, A+Math.PI, tint, { gap: .2, self: 1.2 }); } if ((i+j) % 2 === 0) put('parasol', x+v[0]*.95, z+v[1]*.95, 0, tint, { gap: .2, self: 1.2 }); }
  for (const s of [-1, 1]) for (let j = 0; j < nz; j++) put('planter', cx+u[0]*s*(nx*1.35+.5)+v[0]*(j-(nz-1)/2)*2.4, cz+u[1]*s*(nx*1.35+.5)+v[1]*(j-(nz-1)/2)*2.4, yawOf(...u), j % 6, { kerb: -9, gap: .5 }); };
terrace(46, 6, .138, -.99, 7, 2, 1); terrace(12, -29.5, .976, .218, 7, 1, 4); terrace(424, 192, .8, .6, 5, 2, 5); terrace(604, -232, .6, .8, 4, 2, 0); terrace(185, 197, 1, 0, 6, 2, 2);
const named = re => { const l = []; for (const t of tiles.values()) for (const s of t.s) if (!s.cov && re.test(s.n || '') && old(...s.p[0])) l.push(s.p); return l; };
const along = (re, step, f) => { for (const p of named(re)) { const L = len(p); for (let d = step*.5; d < L; d += step) { const v = at(p, d); f(v.c, v.u, [-v.u[1], v.u[0]], d); } } };
const toWall = (c, n, max = 7) => { for (let d = .8; d < max; d += .1) if (inB(c[0]+n[0]*d, c[1]+n[1]*d)) return d; return 0; };
// Quadrilatero: counters of fruit, flowers and boxes pressed against the shop fronts
along(/^Via (Pescherie Vecchie|Drapperie|degli Orefici|Caprarie|Clavature|delle Drapperie|de' Drapperie)|Vicolo Ranocchi|Via Marchesana/, 2.6, (c, u, n, d) => { for (const s of [-1, 1]) { const m = [n[0]*s, n[1]*s], w = toWall(c, m, 6), h = H(...c, s); if (w < 2 || h > .72) continue; const o = w - .5; if (h < .34) for (const q of [-.45, .45]) put('crate', c[0]+m[0]*o+u[0]*q, c[1]+m[1]*o+u[1]*q, yawOf(-m[0], -m[1]), Math.floor(H(...c, s+q)*6), { gap: .25, axis: 1.2 }); else if (h < .44) put('flowers', c[0]+m[0]*o, c[1]+m[1]*o, yawOf(-m[0], -m[1]), Math.floor(h*60) % 6, { gap: .3, axis: 1.2 }); else if (h < .58) { const x = c[0]+m[0]*(w-.75), z = c[1]+m[1]*(w-.75); if (put('table', x, z, 0, Math.floor(d/9) % 6, { gap: .6, axis: 1.4 })) for (const q of [-1, 1]) put('chair', x+u[0]*.68*q, z+u[1]*.68*q, yawOf(-u[0]*q, -u[1]*q), Math.floor(d/9) % 6, { gap: .2, self: 1, axis: 1.1 }); } else if (h < .64) put('box', c[0]+m[0]*o, c[1]+m[1]*o, h*50, 0, { gap: .25, axis: 1.2 }); } });
// main shopping streets: planters, benches and bins between the arches and the road
along(/^Via (Rizzoli|Ugo Bassi|dell'Indipendenza|Farini|Luigi Carlo Farini|San Felice|Zamboni|Santo Stefano)$/, 17, (c, u, n, d) => { for (const s of [-1, 1]) { const l = nearestRoad(...c, 5), y = (l ? width(l.s)/2 : 4) + .75, x = c[0]+n[0]*s*y, z = c[1]+n[1]*s*y, h = H(x, z); const f = yawOf(-n[0]*s, -n[1]*s); if (h < .4) { put('planter', x, z, f, Math.floor(h*7), { kerb: .25 }); put('planter', x+u[0]*1.6, z+u[1]*1.6, f, Math.floor(h*7), { kerb: .25 }); } else if (h < .55) put('bin', x, z, f, 0, { kerb: .3 }); else if (h < .68) rackAt(x, z, u, 3); } });
along(/^Via (Zamboni|Petroni|Giuseppe Petroni|Belle Arti|Mascarella)$|^Piazza (Giuseppe )?Verdi$/, 21, (c, u, n) => { for (const s of [-1, 1]) if (H(...c, s) < .5) { const w = toWall(c, [n[0]*s, n[1]*s], 9); if (w > 3) for (let i = 0; i < 4; i++) put('bike', c[0]+n[0]*s*(w-.55)+u[0]*i*.6, c[1]+n[1]*s*(w-.55)+u[1]*i*.6, yawOf(...n) + (H(...c, i) - .5)*.4, Math.floor(H(...c, i+3)*8), { gap: .25, axis: 1.3 }); } });
// a few road works: cones and barriers, good to run into
for (const o of roads) { if (o.cls < 2 || o.cls > 4 || !o.urban || o.old || H(o.e.id, 5) > .035) continue; const L = len(o.p); if (L < 40) continue; const v = at(o.p, L*.5), n = [-v.u[1], v.u[0]], y = o.w/2 + .9; for (let i = 0; i < 5; i++) put('cone', v.c[0]+n[0]*(o.w/2-.3)+v.u[0]*(i-2)*1.7, v.c[1]+n[1]*(o.w/2-.3)+v.u[1]*(i-2)*1.7, 0, 0, { gap: .2 }); for (const q of [-3.4, 3.4]) put('barrier', v.c[0]+n[0]*y+v.u[0]*q, v.c[1]+n[1]*y+v.u[1]*q, yawOf(...v.u), 0); }
// poster boards of the city council, along the larger roads
for (const o of roads) { if (o.cls < 3 || o.cls > 6 || !o.urban || H(o.e.id, 6) > .10) continue; const L = len(o.p); if (L < 60) continue; const v = at(o.p, L*.4), n = [-v.u[1], v.u[0]], y = o.w/2 + 2.1, x = v.c[0]+n[0]*y, z = v.c[1]+n[1]*y; put('poster', x, z, yawOf(-n[0], -n[1]), Math.floor(H(x, z)*6), { kerb: .6 }); }

// ---- parks: playgrounds, shrubs, hedges
let green = read(4); const ringOf = e => e.geometry?.length > 3 && same(pt(e.geometry[0]), pt(e.geometry.at(-1))) ? [e.geometry.map(fine)] : (e.members || []).filter(m => m.role !== 'inner' && m.geometry && same(pt(m.geometry[0]), pt(m.geometry.at(-1)))).map(m => m.geometry.filter(Boolean).map(fine));
const waters = []; for (const e of green) if (/^(water|basin)$/.test(tag(e).natural || tag(e).landuse || '')) waters.push(...ringOf(e)); const wet = (x, z) => waters.some(w => inside(x, z, w));
const pitches = []; for (const e of green) if (/^(pitch|track)$/.test(tag(e).leisure || '')) pitches.push(...ringOf(e)); const pg = new Grid(40); pitches.forEach(p => pg.add(...box(p), p)); const onPitch = (x, z) => [...pg.near(x, z, 0)].some(p => inside(x, z, p));
for (const e of green) if (tag(e).leisure === 'playground') for (const g of ringOf(e)) {
  const a = Math.abs(area2(g)), c = cen(g.slice(0, -1)); if (a < 25) continue; const kinds = ['slide', 'swing', 'spring', 'carousel', 'spring', 'slide', 'spring', 'swing'], [x0, z0, x1, z1] = box(g); let i = 0;
  for (let t = 0; t < 60 && i < Math.min(8, 2 + a/55); t++) { const x = x0+H(...c, t)*(x1-x0), z = z0+H(...c, t+99)*(z1-z0); if (inside(x, z, g) && put(kinds[i], x, z, H(x, z)*6.28, Math.floor(H(x, z, 2)*5), { gap: R[kinds[i]]+.9 })) i++; }
  let gate = null, gl = 0; for (let q = 1; q < g.length; q++) { const L = Math.hypot(g[q][0]-g[q-1][0], g[q][1]-g[q-1][1]); if (L > gl) { gl = L; gate = [(g[q][0]+g[q-1][0])/2, (g[q][1]+g[q-1][1])/2]; } }   // the way in: the middle of the longest side
  for (let q = 1; q < g.length; q++) { const u = dirOf(g[q-1], g[q]), L = Math.hypot(g[q][0]-g[q-1][0], g[q][1]-g[q-1][1]); for (let d = .95; d < L-.4; d += 1.9) { const x = g[q-1][0]+u[0]*d, z = g[q-1][1]+u[1]*d; if (Math.hypot(x-gate[0], z-gate[1]) < 2.6) continue; put('fence', x, z, yawOf(-u[1], u[0]), H(...c) < .5 ? 1 : 0, { gap: .5, axis: 1.6 }); } }
  if (a > 60) { const [ox, oz] = org(...c), q = tile(...c); q?.g.push([17, ...g.slice(0, -1).flatMap(v => [Math.round((v[0]-ox)*10), Math.round((v[1]-oz)*10)])]); } }
for (const e of green) { const t = tag(e); if (!/^(park|garden)$/.test(t.leisure || '') || t['garden:type'] === 'residential') continue; for (const g of ringOf(e)) { const a = Math.abs(area2(g)); if (a < 200) continue; const id = e.id;
  // runs of shrubs just inside the edge
  let d0 = 0; for (let q = 1; q < g.length; q++) { const u = dirOf(g[q-1], g[q]), L = Math.hypot(g[q][0]-g[q-1][0], g[q][1]-g[q-1][1]); const s = inside((g[q-1][0]+g[q][0])/2 - u[1]*1.2, (g[q-1][1]+g[q][1])/2 + u[0]*1.2, g) ? 1 : -1;
    for (let d = 1; d < L; d += 1.5) { const run = H(id, Math.floor((d0+d)/14)); if (run > .42) continue; const x = g[q-1][0]+u[0]*d-u[1]*s*1.2, z = g[q-1][1]+u[1]*d+u[0]*s*1.2; if (wet(x, z) || onPitch(x, z)) continue; if (run < .2) put('hedge', x, z, yawOf(-u[1], u[0]), 0, { gap: .6, kerb: .5, axis: 1.7 }); else put('shrub', x+(H(x, z)-.5)*.6, z+(H(z, x)-.5)*.6, H(x, z)*6.28, Math.floor(H(x, z, 1)*6), { gap: .6, kerb: .6, axis: 1.6 }); } d0 += L; }
  const [x0, z0, x1, z1] = box(g), n = Math.min(500, a/170); for (let i = 0; i < n; i++) { const x = x0+H(id, i)*(x1-x0), z = z0+H(id, i, 5)*(z1-z0); if (inside(x, z, g) && !wet(x, z) && !onPitch(x, z)) put(H(x, z) < .18 ? 'flowers' : 'shrub', x, z, H(x, z)*6.28, Math.floor(H(x, z, 1)*6), { gap: 1, kerb: 1, axis: 1.7 }); }
  // benches along the paths of parks where none are mapped
  } }
for (const e of green) { const t = tag(e); if (t.leisure !== 'park') continue; for (const g of ringOf(e)) { const [x0, z0, x1, z1] = box(g); if (el(q => q.amenity === 'bench').filter(q => inside(...fine(q), g)).length > 4) continue; const done = new Set(); for (let x = x0; x < x1; x += 20) for (let z = z0; z < z1; z += 20) for (const l of lines.near(x, z, 10)) { if (done.has(l) || !/footway|path/.test(l.s.k)) continue; done.add(l); const L = Math.hypot(l.b[0]-l.a[0], l.b[1]-l.a[1]); if (H(...l.a) > .3 || L < 5) continue; const u = dirOf(l.a, l.b), s = H(...l.b) < .5 ? 1 : -1, px = (l.a[0]+l.b[0])/2 - u[1]*s*1.9, pz = (l.a[1]+l.b[1])/2 + u[0]*s*1.9; if (inside(px, pz, g) && !wet(px, pz)) { put('bench', px, pz, yawOf(u[1]*s, -u[0]*s), 0); put('bin', px+u[0]*1.7, pz+u[1]*1.7, yawOf(u[1]*s, -u[0]*s), 1, { gap: .3 }); } } } }

// ---- car parks: surface and bay lines
const PK = /^(surface|street_side|lane)$/;
for (const e of pts) { const t = tag(e); if (t.amenity !== 'parking' || !e.geometry || !PK.test(t.parking || 'surface') || num(-(t.layer || 0)) > 0) continue; const g = e.geometry.map(fine); if (g.length < 4 || !same(g[0], g.at(-1))) continue; const c = cen(g.slice(0, -1)), q0 = tile(...c); if (!q0) continue; const [ox, oz] = org(...c);
  const kind = /unpaved|gravel|ground|dirt|compacted/.test(t.surface || '') ? 11 : /grass/.test(t.surface || '') ? 3 : /sett|paving|cobble/.test(t.surface || '') ? 2 : 1; q0.g.push([kind, ...g.slice(0, -1).flatMap(v => [Math.round((v[0]-ox)*10), Math.round((v[1]-oz)*10)])]); if (kind === 11 || kind === 3) continue;
  let L = 0, u = [1, 0]; for (let i = 1; i < g.length; i++) { const l = Math.hypot(g[i][0]-g[i-1][0], g[i][1]-g[i-1][1]); if (l > L) { L = l; u = dirOf(g[i-1], g[i]); } } const v = [-u[1], u[0]], A = g.map(q => q[0]*u[0]+q[1]*u[1]), B = g.map(q => q[0]*v[0]+q[1]*v[1]), a0 = Math.min(...A), a1 = Math.max(...A), b0 = Math.min(...B), b1 = Math.max(...B), V = b1-b0;
  const col = t.fee === 'yes' && old(...c) ? P.blue : P.thin, w = (a, b) => [a*u[0]+b*v[0], a*u[1]+b*v[1]], ok = p => inside(p[0], p[1], g) && !inB(...p), line = (a, y0, y1) => { const p = w(a, y0+.15), q = w(a, y1-.15), m = w(a, (y0+y1)/2); if (ok(p) && ok(q) && ok(m) && lineFree(m)) { mark(col, 0, p, q); return 1; } return 0; }, lineFree = m => (t.parking === 'street_side' || t.parking === 'lane') || kerbD(...m)[0] > .5;
  const row = (y0, y1, step) => { let last = 0; for (let a = a0+.1; a <= a1; a += step) { const ok1 = line(a, y0, y1); if (ok1 && last) { const m = w(a - step/2, (y0+y1)/2), along = step > 4; bay(...m, along ? yawOf(...u) : yawOf(...v), along ? step : y1-y0); } last = ok1; } };
  if (V < 3.6) row(b0, b1, 5.2); else if (V < 8) row(b0, Math.min(b1, b0+5.2), 2.5); else { let y = b0; while (y + 4.6 < b1) { row(y, Math.min(b1, y+5), 2.5); y += 5; if (y + 6 + 4.6 > b1 && b1 - y < 9) break; y += 6; if (y + 10 < b1) { row(y, y+5, 2.5); for (let a = a0; a < a1; a += 5) { const p = w(a, y+5), q = w(a+5, y+5); if (ok(p) && ok(q) && lineFree(p) && lineFree(q)) mark(col, 0, p, q); } y += 5; } } }
}
// signs that announce the car parks
for (const e of pts) { const t = tag(e); if (t.amenity !== 'parking' || !e.geometry || t.access === 'private' || t.parking !== 'surface') continue; const c = cen(e.geometry.map(fine)), l = nearestRoad(...c, 40); if (!l) continue; const p = near2(...c, l.a, l.b), u = dirOf(l.a, l.b); let n = [-u[1], u[0]]; if ((c[0]-p[0])*n[0]+(c[1]-p[1])*n[1] < 0) n = [-n[0], -n[1]]; const y = width(l.s)/2+.5; put('sign', p[0]+n[0]*y, p[1]+n[1]*y, yawOf(u[0], u[1]), SIGN.park, { gap: .5, kerb: .2 }); }

// ---- special paving: [kind, polygon]
const G = (kind, ring) => { const c = cen(ring), q = tile(...c), [ox, oz] = org(...c); q.g.push([kind, ...ring.flatMap(v => [Math.round((v[0]-ox)*10), Math.round((v[1]-oz)*10)])]); };
G(20, rect(1.5, -2.5, 12.6/57.2958, 30, 21).slice(0, 4));       // the raised platform of Piazza Maggiore
{ const e = ways.find(e => e.id === 23296399), g = e.geometry.map(fine); if (same(g[0], g.at(-1))) { const c = cen(g.slice(0, -1)); let o = g.slice(0, -1); G(15, o); for (const [a, b] of [[[419, 178], [449, 202]], [[411, 184], [452, 178]], [[430, 171], [441, 195]]]) { const u = dirOf(a, b), L = Math.hypot(b[0]-a[0], b[1]-a[1]), n = [-u[1]*.75, u[0]*.75]; let from = null; for (let d = 0; d <= L+1; d += 1) { const p = [a[0]+u[0]*d, a[1]+u[1]*d], ok = d <= L && inside(...p, o) && !inB(...p); if (ok && !from) from = p; if (!ok && from) { const e = [p[0]-u[0], p[1]-u[1]]; if (Math.hypot(e[0]-from[0], e[1]-from[1]) > 3) G(18, [[from[0]+n[0], from[1]+n[1]], [from[0]-n[0], from[1]-n[1]], [e[0]-n[0], e[1]-n[1]], [e[0]+n[0], e[1]+n[1]]]); from = null; } } } /* granite walks across the pebbles */ } }

// ---- trees: species from the map, and earth pits where a tree stands in a pavement
const CODE = { Tilia: 1, Platanus: 2, Acer: 3, Ulmus: 3, Quercus: 3, Carpinus: 3, Ostrya: 3, Fagus: 3, Aesculus: 4, Prunus: 5, Cercis: 5, Malus: 5, Pyrus: 5, Crataegus: 5, Lagerstroemia: 5, Ligustrum: 5, Laurus: 5, Punica: 5, Cotinus: 5, Olea: 5, Magnolia: 5, Sorbus: 5, Ficus: 5, Mespilus: 5, Eriobotrya: 5, Diospyros: 5, Cydonia: 5, Cupressus: 7, Thuja: 7, Platycladus: 7, Libocedrus: 7, Chamaecyparis: 7, Taxus: 7, Cedrus: 8, Picea: 8, Abies: 8, Taxodium: 8, Pinus: 9 };
const tk = (x, z) => Math.round(x*10)*100000 + Math.round(z*10), spec = new Map();
for (const e of read(3)) if (e.type === 'node') { const t = tag(e), g = t.genus || (t.species || t.taxon || '').split(' ')[0]; let c = CODE[g]; if (g === 'Populus') c = /nigra|canescens/.test(t.species || '') || !t.species ? 6 : 0; if (c === undefined && t.leaf_type === 'needleleaved') c = H(e.id) < .5 ? 8 : 9; if (c !== undefined || g) spec.set(tk(...pt(e)), c ?? 0); }
const species = {}, parkG = new Grid(60); for (const e of green) if (/^(park|garden|grass|meadow|village_green|recreation_ground)$/.test(tag(e).leisure || tag(e).landuse || '')) for (const g of ringOf(e)) parkG.add(...box(g), g);
let known = 0, all = 0; for (const [k, t] of tiles) { let s = ''; for (let i = 0; i < t.t.length; i += 2) { const x = t.t[i], z = t.t[i+1]; all++; let c = spec.get(tk(x, z)); if (c === undefined) { const h = H(x, z); c = h < .5 ? 0 : h < .72 ? 3 : h < .86 ? 1 : h < .94 ? 5 : 8; } else known++; s += c;
  const [d] = kerbD(x, z, 6); if (d < 4 && d > .2 && ![...parkG.near(x, z, 0)].some(g => inside(x, z, g))) { const l = nearestRoad(x, z, 14); if (l && (l.s._?.urban || l.s.k === 'pedestrian')) { const u = dirOf(l.a, l.b); mark(P.pit, 0, [x-u[0]*.65, z-u[1]*.65], [x+u[0]*.65, z+u[1]*.65]); } } } if (s) species[k] = s; }

// ---- write
fs.rmSync(`${out}/props`, { recursive: true, force: true }); fs.mkdirSync(`${out}/props`, { recursive: true }); const files = new Map();
for (const [k, v] of T) { const [i, j] = k.split(',').map(Number), f = [Math.floor(i/2), Math.floor(j/2)].join('_'); (files.get(f) || files.set(f, {}).get(f))[k] = v; }
let sum = 0, big = 0; for (const [f, v] of files) { const s = JSON.stringify(v); sum += s.length; big = Math.max(big, s.length); fs.writeFileSync(`${out}/props/${f}.json`, s); }
fs.writeFileSync(`${out}/props/species.json`, JSON.stringify(species));
console.log({ roads: roads.length, matched, unmatched, zebras, signsWanted: signs.length, nSign, treesWithSpecies: `${known}/${all}`, files: files.size, MB: (sum/1e6).toFixed(1), biggestKB: big/1024|0 }); console.log(count);
