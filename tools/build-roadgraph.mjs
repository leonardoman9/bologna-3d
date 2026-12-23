// Usage: node --max-old-space-size=6000 tools/build-roadgraph.mjs <folder with r2.json and r6.json> <data-dir>
// Reads the raw Overpass answers (tools/queries/q2, q6) plus the finished tiles in <data-dir>/t (for walls and trees)
// and writes <data-dir>/graph/{i}_{j}.json, 1 km files that are loaded together with the city tiles.
//
// One file:  { n: [[id, x, z, carDegree]], e: [edge], g: [[cluster, x, z, groups]], x: [[x, z, cluster, group]], p: [x, z, yaw*cat ...] }
//   edge  [id, from, to, class, flags, lanesFwd, lanesBack, km/h, width, parkLeft, parkRight, yieldAtStart, yieldAtEnd, points, crossings, signals]
//         lengths in decimetres; signals: [distance, direction(1|-1), cluster, group] four at a time
//   p     parked vehicles: x dm, z dm, degrees + 360 * category (0 car, 1 scooter, 2 bay across the kerb: car)
import fs from 'node:fs';
const [,, raw, out] = process.argv;
const read = i => JSON.parse(fs.readFileSync(`${raw}/r${i}.json`, 'utf8')).elements;
// same projection as build-city.mjs, otherwise cars and asphalt would not line up
const LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0 * Math.PI / 180;
const MLAT = 111132.92 - 559.82 * Math.cos(2*r0) + 1.175 * Math.cos(4*r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3*r0);
const r1 = v => Math.round(v * 10) / 10, pt = g => [r1((g.lon - LON0) * MLON), r1(-(g.lat - LAT0) * MLAT)];
const hash = n => { let x = Math.imul((n ^ (n >>> 15)) | 0, 0x45d9f3b); x = Math.imul(x ^ (x >>> 13), 0x45d9f3b); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const num = s => { const v = parseFloat(String(s ?? '').replace(',', '.')); return v > 0 ? v : 0; };
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) c = !c; return c; };
const inPoly = (x, z, r) => inside(x, z, r[0]) && !r.slice(1).some(h => inside(x, z, h));
const segD = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1], u = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1))); return Math.hypot(x-a[0]-u*dx, z-a[1]-u*dz); };
class Grid { constructor(c = 16) { this.c = c; this.m = new Map(); } add(x0, z0, x1, z1, v) { const c = this.c; for (let i = Math.floor(x0/c); i <= Math.floor(x1/c); i++) for (let j = Math.floor(z0/c); j <= Math.floor(z1/c); j++) { const k = i*8192+j, a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]); } }
  near(x, z, r) { const s = new Set(), c = this.c; for (let i = Math.floor((x-r)/c); i <= Math.floor((x+r)/c); i++) for (let j = Math.floor((z-r)/c); j <= Math.floor((z+r)/c); j++) for (const v of this.m.get(i*8192+j) || []) s.add(v); return s; } }

// ---- the finished city: walls, streets as drawn, squares and trees decide what fits
const WIDTH = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, living_street: 5.5, pedestrian: 7, busway: 5, service: 4, track: 2.6, footway: 2.2, steps: 2.4, cycleway: 2, path: 1.5 };
const solid = new Grid(), walls = new Grid(), ribbons = new Grid(), squares = new Grid(), posts = new Grid();
const boxOf = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const seg = (g, a, b, v) => g.add(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]), v);
for (const f of fs.readdirSync(`${out}/t`)) for (const t of Object.values(JSON.parse(fs.readFileSync(`${out}/t/${f}`)))) {
  for (const b of t.b) { if (b.k === 'roof') continue; solid.add(...boxOf(b.p[0]), b); b.p.forEach(r => r.forEach((a, i) => { const c = r[(i+1) % r.length]; seg(walls, a, c, { a, b: c }); })); }
  for (const s of t.s) if (!s.cov) for (let i = 1; i < s.p.length; i++) seg(ribbons, s.p[i-1], s.p[i], { a: s.p[i-1], b: s.p[i], w: Math.min(s.w || (s.link ? 6 : WIDTH[s.k]) || 4, 16), k: s.k });
  for (const a of t.a) squares.add(...boxOf(a.p[0]), a.p);
  for (let i = 0; i < t.t.length; i += 2) posts.add(t.t[i], t.t[i+1], t.t[i], t.t[i+1], [t.t[i], t.t[i+1]]);
}
// lawns, woods and water as painted: the topmost shape wins
const ground = new Grid(64); JSON.parse(fs.readFileSync(`${out}/land.json`)).forEach((l, i) => { if (!l.w) ground.add(...boxOf(l.p[0]), { i, l }); });
const green = (x, z) => { let top = -1, k = 0; for (const { i, l } of ground.near(x, z, 0)) if (i > top && inPoly(x, z, l.p)) { top = i; k = l.k; } return k === 3 || k === 8 || k === 9; };
const inBuilding = (x, z) => { for (const b of solid.near(x, z, 0)) if (inPoly(x, z, b.p)) return true; return false; };
const wallD = (x, z, r) => { let d = r; for (const w of walls.near(x, z, r)) d = Math.min(d, segD(x, z, w.a, w.b)); return d; };

const ring = JSON.parse(fs.readFileSync(`${out}/city.json`)).ring;
const inOld = (x, z) => inside(x, z, ring) && ring.every((a, i) => segD(x, z, a, ring[(i+1) % ring.length]) > 28);

// ---- which ways carry traffic
const CLASS = ['path', 'cycleway', 'pedestrian', 'service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'];
const F = { CAR: 1, BIKE: 2, ROUND: 4, HIDDEN: 8, OLD: 16, PERMIT: 32, LINK: 64, NOPARK: 128 };
const SPEED = { motorway: 110, trunk: 90, primary: 50, secondary: 50, tertiary: 40, unclassified: 40, residential: 30, living_street: 15, service: 15, pedestrian: 12, cycleway: 20, path: 14 };
const all = read(2), ways = [], aisles = [];
for (const e of all) {
  const t = e.tags || {}; if (e.type !== 'way' || !t.highway || !e.nodes || t.area === 'yes' || t.indoor === 'yes') continue;
  const link = /_link$/.test(t.highway), h = t.highway.replace(/_link$/, ''); let k = CLASS.indexOf(h === 'footway' ? 'path' : h);
  if (k < 0) continue;
  if (/arcade|portico|colonnade/.test(t.covered || '')) continue;
  const passage = t.tunnel === 'building_passage';   // an archway through a building: open to traffic although the plan shows a solid block
  const pts = e.geometry.map(pt);
  if (t.service === 'parking_aisle') { aisles.push({ p: pts, w: num(t.width) || 4 }); continue; }
  const mv = t.motor_vehicle || t.motorcar || t.vehicle || t.access || 'yes';
  let car = k >= 3 && !/^(no|private|emergency|permit|customers|delivery)$/.test(mv), permit = 0;
  if (k >= 4 && (t.motor_vehicle === 'permit' || t.motor_vehicle === 'destination' || t['motor_vehicle:conditional'])) { permit = 1; car = true; }
  if (k === 3 && (t.service || t.access)) car = false;             // drives, yards and car parks: nobody is just passing through
  if (/bus|psv/.test(t.access || '') || t.highway === 'busway') car = false;
  const bk = t.bicycle || '', bike = k <= 10 && !/^(no|dismount|private)$/.test(bk) && (k >= 4 && k <= 9 || k === 1 || k === 2 || (k === 0 && /designated|yes/.test(bk)));
  if (!car && !bike) continue;
  const one = t.oneway === 'yes' || t.junction === 'roundabout' || t.junction === 'circular' || (h === 'motorway' && t.oneway !== 'no');
  if (t.oneway === '-1') pts.reverse(), e.nodes.reverse();
  const w = Math.min(num(t.width) && num(t.width) < 20 ? num(t.width) : link ? 6 : WIDTH[t.highway.replace(/_link$/, '')] || 4, 16);
  let lanes = num(t.lanes) || (h === 'motorway' ? 2 : 1), lf = one ? lanes : Math.max(1, num(t['lanes:forward']) || Math.round(lanes / 2)), lb = one ? 0 : Math.max(1, num(t['lanes:backward']) || Math.floor(lanes / 2));
  const psv = (t['psv:lanes'] || '').split('|'); if (one && lf > 1 && psv.at(-1) === 'designated') lf--;   // buses keep their lane
  let v = num(t.maxspeed) || SPEED[h] || 30; if (k <= 2) v = SPEED[CLASS[k]];
  const flags = (car ? F.CAR : 0) | (bike ? F.BIKE : 0) | (/roundabout|circular/.test(t.junction || '') ? F.ROUND : 0) | (t.tunnel === 'yes' || num(t.layer) > 0 ? F.HIDDEN : 0) | (permit ? F.PERMIT : 0) | (link ? F.LINK : 0)
    | (t.embedded_rails || k < 5 || k > 9 || t['parking:both'] === 'no' || /lane/.test(t['cycleway:right'] || t['cycleway:both'] || '') ? F.NOPARK : 0);
  ways.push({ passage, k, p: pts, n: e.nodes, one, w, lf, lb, v, flags, id: e.id });
}
const info = new Map(); for (const e of read(6)) if (e.type === 'node' && e.tags) info.set(e.id, { ...e.tags, _p: pt(e), id: e.id });

// ---- split at shared nodes
const use = new Map(); for (const w of ways) w.n.forEach((n, i) => use.set(n, (use.get(n) || 0) + (i === 0 || i === w.n.length - 1 ? 1 : 2)));
const ids = new Map(), nodes = [], edges = [], nid = (o, p) => { if (!ids.has(o)) { ids.set(o, nodes.length); nodes.push({ id: nodes.length, x: p[0], z: p[1], car: 0, in: [], out: [], osm: o }); } return ids.get(o); };
const len = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); return L; };
for (const w of ways) { let s = 0; for (let i = 1; i < w.n.length; i++) if (i === w.n.length - 1 || use.get(w.n[i]) > 2) {
  const p = w.p.slice(s, i + 1), ns = w.n.slice(s, i + 1); s = i; if (len(p) < .4) { continue; }
  const a = nid(ns[0], p[0]), b = nid(ns.at(-1), p.at(-1)); let flags = w.flags; const q = p[p.length >> 1];
  if (inOld(...q)) flags |= F.OLD;
  edges.push({ passage: w.passage, a, b, p, ns, k: w.k, one: w.one, w: w.w, lf: w.lf, lb: w.lb, v: w.v, flags, L: len(p), ya: 0, yb: 0, sig: [], cr: [], pl: 0, pr: 0 }); } }

const at = (p, s) => { for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]); if (s <= l || i === p.length - 1) { const u = l ? Math.min(1, s / l) : 0, dx = (p[i][0]-p[i-1][0])/(l||1), dz = (p[i][1]-p[i-1][1])/(l||1); return [p[i-1][0]+dx*l*u, p[i-1][1]+dz*l*u, dx, dz]; } s -= l; } };
// ---- streets that would take a car through a wall lose their cars; narrow ones become one-way for our traffic
let lost = 0, narrowed = 0;
for (const e of edges) { if (!(e.flags & F.CAR) || e.flags & F.HIDDEN) continue; if (e.passage) { e.w = Math.min(e.w, 4); e.lb = 0; e.flags |= F.NOPARK; continue; } let clr = 9, bad = false;
  for (let s = 1; s < e.L; s += 2) { const [x, z] = at(e.p, s); if (inBuilding(x, z)) { bad = true; break; } clr = Math.min(clr, wallD(x, z, 9)); }
  if (bad || clr < 1.35) { e.flags &= ~F.CAR; lost++; continue; }
  e.w = Math.min(e.w, clr * 2 - .3); if (!e.one && e.w < 4.5) { e.lb = 0; narrowed++; } }
for (const e of edges) if (e.flags & F.BIKE && !e.passage && !(e.flags & F.HIDDEN)) for (let s = 1; s < e.L; s += 1.5) { const [x, z] = at(e.p, s); if (inBuilding(x, z)) { e.flags &= ~F.BIKE; break; } }
for (const e of edges) { if (e.one) e.lb = 0; const max = Math.max(1, Math.floor(e.w / 2.7)); if (e.lb) { const h = Math.max(1, Math.floor(max / 2)); e.lf = Math.min(e.lf, h); e.lb = Math.min(e.lb, h); } else e.lf = Math.min(e.lf, max); }
const keep = edges.filter(e => e.flags & (F.CAR | F.BIKE));
for (const e of keep) { if (e.flags & F.CAR) { nodes[e.a].car++; nodes[e.b].car++; } nodes[e.a].out.push(e); nodes[e.b].in.push(e); }

// ---- who gives way at each end
const rank = e => e.flags & F.ROUND ? 20 : e.flags & F.CAR ? e.k - (e.flags & F.LINK ? .5 : 0) - (e.k === 6 ? 1 : 0) : 0;
for (const n of nodes) { const es = new Set([...n.in, ...n.out]); if (es.size < 3) continue; let top = 0; for (const e of es) top = Math.max(top, rank(e));
  for (const e of es) { const y = rank(e) < top - .4 ? 1 : 0; if (e.b === n.id) e.yb = Math.max(e.yb, y); if (e.a === n.id) e.ya = Math.max(e.ya, y); } }
const dirOf = t => /back/.test(t['traffic_signals:direction'] || t.direction || '') ? -1 : /forw/.test(t['traffic_signals:direction'] || t.direction || '') ? 1 : 0;
const byNode = new Map(); for (const e of keep) if (e.flags & F.CAR) { let s = 0; e.ns.forEach((n, i) => { if (i) s += Math.hypot(e.p[i][0]-e.p[i-1][0], e.p[i][1]-e.p[i-1][1]); if (info.has(n)) (byNode.get(n) || byNode.set(n, []).get(n)).push({ e, s }); }); }
const busy = n => nodes[n].car >= 3;
// follow a street through nodes that are no real crossroads, to learn which way the next junction lies
const ahead = (e, dir, s) => { let d = dir > 0 ? e.L - s : s, n = dir > 0 ? e.b : e.a, g = 0; while (!busy(n) && d < 90 && g++ < 12) { const o = [...nodes[n].in, ...nodes[n].out].find(q => q !== e && q.flags & F.CAR); if (!o) return 999; d += o.L; n = o.a === n ? o.b : o.a; e = o; } return busy(n) ? d : 999; };
const sigs = [], cross = [];
for (const [n, l] of byNode) { const t = info.get(n);
  if (t.highway === 'give_way' || t.highway === 'stop') { const y = t.highway === 'stop' ? 2 : 1; for (const { e, s } of l) { let d = dirOf(t) || (e.lb ? (s > e.L / 2 ? 1 : -1) : 1); if (d > 0 && s > .5) e.yb = Math.max(e.yb, y); if (d < 0 && s < e.L - .5) e.ya = Math.max(e.ya, y); } }
  if (t.highway === 'crossing' || t.crossing) { const done = new Set(); for (const { e, s } of l) { if (s < e.L - .5 || !done.size) e.cr.push(s); done.add(e); } cross.push({ t, l, p: t._p }); }
  if (t.highway === 'traffic_signals') { const real = busy(ids.get(n) ?? 0) && ids.has(n);
    for (const { e, s } of l) for (const d of e.lb ? [1, -1] : [1]) { if (d > 0 ? s < .5 : s > e.L - .5) continue;           // only those driving towards the lamp
      const want = dirOf(t); if (want && want !== d) continue;
      if (!want && !real && e.lb && ahead(e, d, s) > ahead(e, -d, s)) continue; sigs.push({ e, s, d }); } } }
// signalled pedestrian crossings with no lamp for cars nearby get a pair of their own
const sigPos = q => at(q.e.p, q.s);
for (const c of cross) { c.sig = /traffic_signals|pedestrian_signals/.test(c.t.crossing || '') || c.t['crossing:signals'] === 'yes'; if (!c.sig) continue;
  if (sigs.some(q => { const p = sigPos(q); return Math.hypot(p[0]-c.p[0], p[1]-c.p[1]) < 45; })) continue; const { e, s } = c.l[0]; for (const d of e.lb ? [1, -1] : [1]) sigs.push({ e, s: Math.max(1, Math.min(e.L - .1, s - d * 3)), d }); }
// lamps close together belong to one junction and share a clock
const par = sigs.map((_, i) => i), root = i => par[i] === i ? i : (par[i] = root(par[i])), pos = sigs.map(sigPos);
for (let i = 0; i < sigs.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(pos[i][0]-pos[j][0], pos[i][1]-pos[j][1]) < 34) par[root(i)] = root(j);
const clusters = new Map(); sigs.forEach((q, i) => { const k = root(i); (clusters.get(k) || clusters.set(k, []).get(k)).push(i); });
const G = []; const axis = (x, y) => { let d = Math.abs(x - y) % Math.PI; return Math.min(d, Math.PI - d); };
for (const l of clusters.values()) { const id = G.length, ang = l.map(i => { const p = pos[i]; return (Math.atan2(p[3], p[2]) + Math.PI * 2) % Math.PI; });
  let main = l.reduce((a, i, j) => rank(sigs[i].e) + sigs[i].e.L * .001 > rank(sigs[l[a]].e) + sigs[l[a]].e.L * .001 ? j : a, 0), A = ang[main], B = A + Math.PI / 2;
  for (let it = 0; it < 6; it++) for (const w of [0, 1]) { let sx = 0, sy = 0; ang.forEach(a => { if ((axis(a, A) <= axis(a, B) ? 0 : 1) === w) { sx += Math.cos(2*a); sy += Math.sin(2*a); } }); if (sx || sy) { const m = (Math.atan2(sy, sx) / 2 + Math.PI) % Math.PI; w ? B = m : A = m; } }
  let two = 0; const c = [0, 0]; l.forEach((i, j) => { const g = axis(ang[j], A) <= axis(ang[j], B) ? 0 : 1; two |= g; sigs[i].e.sig.push([sigs[i].s, sigs[i].d, id, g]); c[0] += pos[i][0] / l.length; c[1] += pos[i][1] / l.length; });
  G.push({ id, x: c[0], z: c[1], n: two + 1, A, B }); }
const pedX = []; for (const c of cross) if (c.sig) { let best = null, bd = 60; for (const g of G) { const d = Math.hypot(g.x - c.p[0], g.z - c.p[1]); if (d < bd) { bd = d; best = g; } } if (!best) continue; const { e, s } = c.l[0], q = at(e.p, s), a = (Math.atan2(q[3], q[2]) + Math.PI * 2) % Math.PI; pedX.push([c.p[0], c.p[1], best.id, best.n > 1 && axis(a, best.B) < axis(a, best.A) ? 1 : 0]); }

// ---- parked vehicles: only where the car, a walkway beside it and the lane all fit
const slots = [], sg = new Grid();
const corners = (x, z, dx, dz, hl, hw) => [[x+dx*hl-dz*hw, z+dz*hl+dx*hw], [x+dx*hl+dz*hw, z+dz*hl-dx*hw], [x-dx*hl-dz*hw, z-dz*hl+dx*hw], [x-dx*hl+dz*hw, z-dz*hl-dx*hw]];
const overlap = (a, b) => { for (const o of [a, b]) for (const [ux, uz] of [[o.dx, o.dz], [-o.dz, o.dx]]) { const ra = Math.abs(a.dx*ux+a.dz*uz)*a.hl + Math.abs(-a.dz*ux+a.dx*uz)*a.hw, rb = Math.abs(b.dx*ux+b.dz*uz)*b.hl + Math.abs(-b.dz*ux+b.dx*uz)*b.hw; if (Math.abs((a.x-b.x)*ux+(a.z-b.z)*uz) > ra + rb) return false; } return true; };
// `own` is the street the car stands on: its ribbon may be shared, all others must stay clear
function fits(x, z, dx, dz, hl, hw, { own = null, walk = 0, side = 1, lot = false }) {
  const o = { x, z, dx, dz, hl, hw }; for (const s of sg.near(x, z, 6)) if (overlap(o, s)) return null;
  const pts = [[x, z], ...corners(x, z, dx, dz, hl, hw), [x-dz*hw, z+dx*hw], [x+dz*hw, z-dx*hw]];
  if (walk) for (const u of [-hl, 0, hl]) pts.push([x + dx*u - dz*side*(hw+walk), z + dz*u + dx*side*(hw+walk)]);
  for (const [a, b] of pts) if (inBuilding(a, b) || wallD(a, b, .25) < .25) return null;
  for (const q of posts.near(x, z, hl + 1)) { const u = (q[0]-x)*dx+(q[1]-z)*dz, v = -(q[0]-x)*dz+(q[1]-z)*dx; if (Math.abs(u) < hl + .5 && Math.abs(v) < hw + .5) return null; }
  if (!lot) for (const p of squares.near(x, z, 3)) if (pts.slice(0, 7).some(q => inPoly(q[0], q[1], p))) return null;
  for (const r of ribbons.near(x, z, 12)) { if (own && own(r)) continue; for (const q of pts.slice(0, 7)) if (segD(q[0], q[1], r.a, r.b) < r.w / 2 - (r.k === 'footway' || r.k === 'path' ? .5 : 0)) return null; }
  return o;
}
const put = (o, cat) => { sg.add(o.x-3, o.z-3, o.x+3, o.z+3, o); const yaw = Math.round(Math.atan2(-o.dx, -o.dz) * 180 / Math.PI + 360) % 360; slots.push([o.x, o.z, yaw + 360 * cat]); };
let seed = 7; const rnd = () => hash(seed++ * 7919);
let inBay = 0;
for (const e of keep) { if (!(e.flags & F.CAR) || e.flags & (F.HIDDEN | F.ROUND | F.NOPARK | F.PERMIT | F.LINK) || e.L < 18) continue;
  const mine = r => { const m = at(e.p, e.L / 2); const c = [(r.a[0]+r.b[0])/2, (r.a[1]+r.b[1])/2]; for (let i = 1; i < e.p.length; i++) if (segD(c[0], c[1], e.p[i-1], e.p[i]) < .3 || (segD(m[0], m[1], r.a, r.b) < .3)) return true; return false; };
  const lanes = e.lf + e.lb, need = lanes * (lanes === 1 ? 3 : 2.85), A = nodes[e.a].car > 2 ? 8 + e.w / 2 : 3, B = nodes[e.b].car > 2 ? 8 + e.w / 2 : 3, full = e.flags & F.OLD ? .8 : e.k >= 8 ? .55 : .74;
  const near = s => e.cr.some(c => Math.abs(c - s) < 5.5) || e.sig.some(q => Math.abs(q[0] - s) < 16);
  let room = e.w - need; const inR = room >= 2.05, inL = !e.lb && room >= 4.1;
  for (const side of [1, -1]) { const ins = side > 0 ? inR : inL, off = ins ? e.w / 2 - 1.02 : e.w / 2 + 1.0; let n = 0; if (!ins && e.k > 7) continue;
    for (let s = A + 2.5; s < e.L - B - 2.5; s += 5.35 + rnd() * .5) { if (near(s)) continue; const [x0, z0, dx, dz] = at(e.p, s), x = x0 - dz * side * off, z = z0 + dx * side * off; if (!ins && green(x, z)) continue; const flip = side < 0 && e.lb ? -1 : 1;
      const moto = rnd() < (e.flags & F.OLD ? .22 : .07), empty = rnd() > full; const o = fits(x, z, dx * flip, dz * flip, 2.35, .95, { own: mine, walk: 1.15, side: side * flip }); if (!o) continue;
      n++; if (empty) continue;
      if (moto) { for (let i = -2; i <= 2; i++) if (rnd() < .85) slots.push([x + dx * i * .95, z + dz * i * .95, (Math.round(Math.atan2(dz * -side, -dx * -side) * 180 / Math.PI + 360 + rnd() * 10 - 5) % 360 + 360) % 360 + 360]); sg.add(x-3, z-3, x+3, z+3, o); }
      else put(o, 0); }
    if (ins && n) { side > 0 ? e.pr = 2.1 : e.pl = 2.1; inBay++; } } }
// car parks: bays square to the aisles, otherwise along the edges
const lots = []; for (const e of read(6)) if (e.type === 'way' && e.tags?.amenity === 'parking' && !/underground|multi|rooftop|sheds|garage/.test(e.tags.parking || '') && e.geometry?.length > 3) { const p = e.geometry.map(pt); p.pop(); lots.push({ p, b: boxOf(p), t: e.tags }); }
const lg = new Grid(); for (const l of lots) lg.add(...l.b, l);
const inLot = (x, z) => { for (const l of lg.near(x, z, 0)) if (inside(x, z, l.p)) return l; return null; };
for (const a of aisles) { const L = len(a.p); for (const side of [1, -1]) for (let s = 1.6; s < L - 1; s += 2.55) { const [x0, z0, dx, dz] = at(a.p, s), off = a.w / 2 + 2.6, x = x0 - dz*side*off, z = z0 + dx*side*off; if (!inLot(x, z) || rnd() > .72) continue; const f = rnd() < .8 ? side : -side; const o = fits(x, z, -dz*f, dx*f, 2.3, .95, { lot: true }); if (o) put(o, 2); } }
for (const l of lots) { const n = l.p.length; let best = 0, bi = 0; for (let i = 0; i < n; i++) { const a = l.p[i], b = l.p[(i+1)%n], d = Math.hypot(b[0]-a[0], b[1]-a[1]); if (d > best) { best = d; bi = i; } } if (best < 5) continue;
  const ed = i => { const a = l.p[i], b = l.p[(i+1)%n], d = Math.hypot(b[0]-a[0], b[1]-a[1]); return [a, (b[0]-a[0])/d, (b[1]-a[1])/d, d]; };
  const [a0, ux, uz] = ed(bi); let lo = 0, hi = 0; for (const p of l.p) { const v = -(p[0]-a0[0])*uz + (p[1]-a0[1])*ux; lo = Math.min(lo, v); hi = Math.max(hi, v); } const depth = hi - lo;
  for (let i = 0; i < n; i++) { const [a, dx, dz, d] = ed(i); if (d < 5) continue; if (depth < 9 && i !== bi) continue;
    const side = inside(a[0]+dx*d/2-dz*.4, a[1]+dz*d/2+dx*.4, l.p) ? 1 : -1, par = depth < 4, step = par ? 5.6 : 2.6;
    for (let s = step / 2 + .3; s < d - step / 2; s += step) { if (rnd() > .7) continue; const off = par ? depth / 2 : Math.min(2.6, depth / 2), x = a[0]+dx*s-dz*side*off, z = a[1]+dz*s+dx*side*off; if (!inside(x, z, l.p)) continue;
      const o = par ? fits(x, z, dx, dz, 2.35, .95, {}) : fits(x, z, -dz, dx, 2.3, .95, { lot: true }); if (o) put(o, par ? 0 : 2); } } }

// ---- write 1 km files
const files = new Map(), file = (x, z) => { const k = `${Math.floor(x/1000)}_${Math.floor(z/1000)}`; return files.get(k) || files.set(k, { n: new Map(), e: [], g: new Map(), x: [], p: [] }).get(k); };
const dm = v => Math.round(v * 10);
keep.forEach((e, i) => { const m = at(e.p, e.L / 2), f = file(m[0], m[1]); for (const n of [e.a, e.b]) { const q = nodes[n]; f.n.set(n, [n, dm(q.x), dm(q.z), q.car]); } for (const s of e.sig) { const g = G[s[2]]; f.g.set(g.id, [g.id, dm(g.x), dm(g.z), g.n]); }
  f.e.push([i, e.a, e.b, e.k, e.flags, e.lf, e.lb, e.v, dm(e.w), dm(e.pl), dm(e.pr), e.ya, e.yb, e.p.flatMap(p => p.map(dm)), e.cr.map(dm), e.sig.flatMap(s => [dm(s[0]), s[1], s[2], s[3]])]); });
for (const x of pedX) { const f = file(x[0], x[1]); f.x.push([dm(x[0]), dm(x[1]), x[2], x[3]]); const g = G[x[2]]; f.g.set(g.id, [g.id, dm(g.x), dm(g.z), g.n]); }
for (const s of slots) file(s[0], s[1]).p.push(dm(s[0]), dm(s[1]), s[2]);
fs.rmSync(`${out}/graph`, { recursive: true, force: true }); fs.mkdirSync(`${out}/graph`);
let bytes = 0; for (const [k, f] of files) { const s = JSON.stringify({ n: [...f.n.values()], e: f.e, g: [...f.g.values()], x: f.x, p: f.p }); bytes += s.length; fs.writeFileSync(`${out}/graph/${k}.json`, s); }
fs.writeFileSync(`${out}/graph/index.json`, JSON.stringify([...files.keys()]));
console.log({ files: files.size, MB: (bytes / 1e6).toFixed(1), nodes: nodes.length, edges: keep.length, car: keep.filter(e => e.flags & 1).length, blockedByWalls: lost, narrowed, signals: sigs.length, junctions: G.length, pedX: pedX.length, parked: slots.length, inBay, maxFile: Math.max(...[...files.values()].map(f => f.e.length)) });
