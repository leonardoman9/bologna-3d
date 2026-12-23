// Usage: node --max-old-space-size=6000 tools/build-city.mjs <folder with r1..r5.json> <output-dir>
// r1..r5 are the Overpass answers to tools/queries/q1..q5.txt
import fs from 'node:fs';
import { bands, corridor, plan, borders } from '../lib/portico-plan.js';
import { OWN, OPEN, SKIP, NO_TREES, monumentGroundFloor } from '../lib/places-ids.js';
const [,, raw, out] = process.argv;
const read = i => JSON.parse(fs.readFileSync(`${raw}/r${i}.json`, 'utf8')).elements;
const LAT0 = 44.4938, LON0 = 11.3430, SUB = 500, FILE = 1000;
const r0 = LAT0 * Math.PI / 180;
const MLAT = 111132.92 - 559.82 * Math.cos(2*r0) + 1.175 * Math.cos(4*r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3*r0);
const r1 = v => Math.round(v * 10) / 10, pt = g => [r1((g.lon - LON0) * MLON), r1(-(g.lat - LAT0) * MLAT)];
const area2 = p => { let a = 0; for (let i = 0, j = p.length-1; i < p.length; j = i++) a += p[j][0]*p[i][1] - p[i][0]*p[j][1]; return a / 2; };
const hash = n => { let x = Math.imul((n ^ (n >>> 15)) | 0, 0x45d9f3b); x = Math.imul(x ^ (x >>> 13), 0x45d9f3b); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) c = !c; return c; };
const inPoly = (x, z, rings) => inside(x, z, rings[0]) && !rings.slice(1).some(h => inside(x, z, h));
const same = (a, b) => Math.abs(a[0]-b[0]) < .05 && Math.abs(a[1]-b[1]) < .05;
const num = s => { const v = parseFloat(String(s ?? '').replace(',', '.')); return v > 0 ? v : 0; };
const segD = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1], u = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1))); return Math.hypot(x-a[0]-u*dx, z-a[1]-u*dz); };
const centroid = p => p.reduce((s, q) => [s[0]+q[0]/p.length, s[1]+q[1]/p.length], [0, 0]);
function clean(ring, sign) {
  let p = ring.filter((q, i) => i === 0 || !same(q, ring[i-1])); if (p.length > 1 && same(p[0], p.at(-1))) p.pop();
  for (let i = 0; i < p.length && p.length > 3;) { const a = p[(i+p.length-1)%p.length], b = p[i], c = p[(i+1)%p.length], L = Math.hypot(c[0]-a[0], c[1]-a[1]) || 1; if (Math.abs((c[0]-a[0])*(b[1]-a[1]) - (c[1]-a[1])*(b[0]-a[0])) / L < .08) p.splice(i, 1); else i++; }
  if (p.length < 3 || Math.abs(area2(p)) < .5) return null; if (Math.sign(area2(p)) !== sign) p.reverse(); return p;
}
function stitch(ways) {
  const segs = ways.map(w => w.filter(Boolean).map(pt)), rings = [];
  while (segs.length) { let cur = segs.pop(), grew = true;
    while (!same(cur[0], cur.at(-1)) && grew) { grew = false; for (let i = 0; i < segs.length; i++) { const s = segs[i], e = cur.at(-1); if (same(s[0], e)) cur = cur.concat(s.slice(1)); else if (same(s.at(-1), e)) cur = cur.concat([...s].reverse().slice(1)); else continue; segs.splice(i, 1); grew = true; break; } }
    if (same(cur[0], cur.at(-1))) rings.push(cur); }
  return rings;
}
function polys(e) {
  if (e.type === 'way') { const g = e.geometry; if (!g || g.length < 4 || !same(pt(g[0]), pt(g.at(-1)))) return []; const o = clean(g.map(pt), 1); return o ? [[o]] : []; }
  const m = inner => stitch((e.members || []).filter(x => x.type === 'way' && x.geometry && inner === (x.role === 'inner')).map(x => x.geometry));
  const outs = m(false).map(o => clean(o, 1)).filter(Boolean).map(o => [o]);
  for (const h of m(true).map(h => clean(h, -1)).filter(Boolean)) (outs.find(o => inside(h[0][0], h[0][1], o[0])) || outs[0])?.push(h);
  return outs;
}
function dp(p, tol) {                   // Douglas-Peucker for an open line
  if (p.length < 3) return p; let m = 0, k = 0; for (let i = 1; i < p.length-1; i++) { const d = segD(...p[i], p[0], p.at(-1)); if (d > m) { m = d; k = i; } }
  return m <= tol ? [p[0], p.at(-1)] : [...dp(p.slice(0, k+1), tol).slice(0, -1), ...dp(p.slice(k), tol)];
}
const dpRing = (p, tol) => { let k = 0, m = 0; p.forEach((q, i) => { const d = Math.hypot(q[0]-p[0][0], q[1]-p[0][1]); if (d > m) { m = d; k = i; } }); const q = [...dp(p.slice(0, k+1), tol).slice(0, -1), ...dp([...p.slice(k), p[0]], tol).slice(0, -1)]; return q.length >= 3 && Math.abs(area2(q)) > 1 ? q : p; };
class Grid { constructor(c) { this.c = c; this.m = new Map(); } add(x0, z0, x1, z1, v) { const c = this.c; for (let i = Math.floor(x0/c); i <= Math.floor(x1/c); i++) for (let j = Math.floor(z0/c); j <= Math.floor(z1/c); j++) { const k = i*8192+j, a = this.m.get(k); a ? a.push(v) : this.m.set(k, [v]); } } at(x, z) { return this.m.get(Math.floor(x/this.c)*8192 + Math.floor(z/this.c)) || []; } }
const box = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of p) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const cell = (x, z) => [Math.floor(x/SUB), Math.floor(z/SUB)].join();
const subs = new Map(), sub = k => subs.get(k) || subs.set(k, { b: [], s: [], a: [], t: [] }).get(k);

// ---- streets first: they give the ring road and the porticoes
const ways = read(2), wallEls = read(5), lines = [], arcSeg = new Grid(20), passGrid = new Grid(20), arcWays = [], roadGrid = new Grid(30), areas = [], ringPts = [];
const RING = /^Viale (Pietro Pietramellara|Angelo Masini|Carlo Berti Pichat|Quirico Filopanti|Giambattista Ercolani|Giosu[eè] Carducci|Giovanni Gozzadini|Enrico Panzacchi|Antonio Aldini|Carlo Pepoli|Giovanni Vicini|Antonio Silvani)/;
for (const e of ways) {
  const t = e.tags || {}, g = e.geometry;
  const closed = e.type === 'relation' || (g?.length > 3 && same(pt(g[0]), pt(g.at(-1))));
  if ((num(-(t.layer || 0)) > 0 && t.tunnel !== 'building_passage') || t.tunnel === 'yes' || t.indoor === 'yes') continue;   // building passages are at ground level even when tagged layer=-1
  if (closed && (t.place === 'square' || t.area === 'yes' || e.type === 'relation')) { if (!/platform/.test(t.highway || '')) for (const p of polys(e)) areas.push({ k: t.place === 'square' ? 'square' : t.highway, p }); continue; }
  if (!g || t.place || /platform|construction|proposed|corridor|bus_stop|services/.test(t.highway || '') || (t.railway === 'tram')) continue;
  const p = g.map(pt), s = { k: t.railway ? 'rail' : t.highway.replace(/_link$/, ''), p }; if (/_link$/.test(t.highway || '')) s.link = 1;
  if (t.name && !/motorway|trunk/.test(s.k)) s.n = t.name; if (num(t.width) && num(t.width) < 20) s.w = num(t.width); if (t.surface) s.s = t.surface; if (t.bridge === 'yes' && p.some(q => q[0] > 190 && q[0] < 270 && q[1] > -1465 && q[1] < -1285)) s.br = 1;
  const arc = /arcade|portico|colonnade/.test(t.covered || ''); if (arc || t.tunnel === 'building_passage') s.cov = 1; if (t.tunnel === 'building_passage') s.pass = 1;   // pass: goes through a building, as opposed to along a portico
  const covered = arc || (t.covered === 'yes' && /footway|pedestrian/.test(t.highway) && !t.tunnel);   // some porticoes are only tagged covered=yes
  if (covered) for (let i = 1; i < p.length; i++) { const b = box([p[i-1], p[i]]); arcSeg.add(b[0]-6, b[1]-6, b[2]+6, b[3]+6, [p[i-1], p[i], arc]); } if (arc) arcWays.push(p);
  // Passages to open through buildings; arcade ways count too, so that every mapped portico stays connected end to end
  if (covered || t.tunnel === 'building_passage' || (t.covered === 'yes' && /service|residential|living_street|tertiary|primary/.test(t.highway) && !t.tunnel)) {
    const w = covered && !/service|residential/.test(t.highway) ? 2 : { service: 3.8, pedestrian: 4, footway: 2.6, corridor: 2.6, path: 2.4, steps: 2.4, cycleway: 2.6, living_street: 4.4 }[t.highway] || 5, b = box(p); if (t.highway) passGrid.add(b[0]-2, b[1]-2, b[2]+2, b[3]+2, { p, w, b, arc: covered, drive: (!covered || t.tunnel === 'building_passage') && !/footway|corridor|path|steps|cycleway|pedestrian/.test(t.highway) }); }
  if (!s.cov) for (let i = 1; i < p.length; i++) { const b = box([p[i-1], p[i]]); roadGrid.add(b[0]-6, b[1]-6, b[2]+6, b[3]+6, [p[i-1], p[i], s.k]); }
  if (t.name && RING.test(t.name)) ringPts.push(...p);
  lines.push(s);
}
const C0 = [0, 40], sect = Array.from({ length: 72 }, () => []);
for (const [x, z] of ringPts) sect[Math.floor((Math.atan2(z-C0[1], x-C0[0]) + Math.PI) / (2*Math.PI) * 72) % 72].push(Math.hypot(x-C0[0], z-C0[1]));
const ring = sect.map((l, i) => { if (!l.length) return null; const R = l.sort((a, b) => a-b)[l.length >> 1], a = (i+.5)/72*2*Math.PI - Math.PI; return [r1(C0[0]+Math.cos(a)*R), r1(C0[1]+Math.sin(a)*R)]; }).filter(Boolean);
if (area2(ring) < 0) ring.reverse(); const oldTown = (x, z) => inside(x, z, ring);
console.log('ring road points', ring.length, 'km2 inside', (area2(ring)/1e6).toFixed(2));

// ---- buildings, gates and surviving city walls
const CUSTOM = new Set(Object.values(OWN).flat()), UNWANTED = new Set(SKIP);
const LAND = new Set([...CUSTOM, 46965352, 845479145, 46965353, 328013918, 149040834, 955358940, 149041143, 149041079, 149041229, 149041238, 149040971, 149040819, 149040735, 149041112, 149041115, 954540942]);
const NAMED = new Set([149040794]), SANLUCA = 137518974, PALACE = new Set([149040859, 149040903, 149040794, 149041070, 149040845, 149040873, 149041270, 149041256]);
// Brick palaces round Piazza Maggiore: some carry battlements, and the clock tower with its lantern is a tower, not a house
const BATTLED = new Set([149040859, 149040845, 149041256, 149040903]), CLOCK = new Set([149041465, 149041496, 149041503, 149041507]), MERCANZIA = [278, 32];
let all = [], real = 0; const lm = [];
const INDUSTRIAL = /industrial|warehouse|hangar|retail|supermarket|garages?|shed|greenhouse|service|manufacture|train_station|commercial|farm_auxiliary|storage/;
const rawBuildings = read(1);
// Mapped 3D parts of the buildings that are modelled by hand (domes, naves) would stand inside them a second time
const handmade = rawBuildings.filter(e => CUSTOM.has(e.id) && !e.tags?.['building:part']).flatMap(e => polys(e));
for (const e of rawBuildings) {
  if (UNWANTED.has(e.id) || (e.tags?.['building:part'] && !LAND.has(e.id) && polys(e).some(p => handmade.some(q => inPoly(...centroid(p[0]), q))))) continue;
  const t = e.tags || {}, part = !!t['building:part'] && !t.building; if (t.location === 'underground' || num(-(t.layer || 0)) > 0 || /^(no|ruins|construction)$/.test(t.building || '')) continue;
  const tagged = num(t.height) || (num(t['building:levels']) ? num(t['building:levels']) * 3.3 + 1.5 : 0); if (part && !tagged) continue;
  for (const p of polys(e)) {
    const c = centroid(p[0]), a = p.reduce((s, q) => s + area2(q), 0), h1 = hash(e.id), old = oldTown(...c); if (a < 5 && !part) continue;
    const gate = t.historic === 'city_gate', merc = inPoly(...MERCANZIA, p);
    const k = gate ? 'gate' : /church|chapel|cathedral|monastery|basilica/.test(t.building) ? 'church' : CLOCK.has(e.id) || /tower/.test(t.building) || /tower/.test(t.man_made || '') ? 'tower' : /^(roof|canopy|carport)$/.test(t.building) ? 'roof' : INDUSTRIAL.test(t.building) ? 'plain' : 'house';
    let h = tagged;
    if (!h) h = gate ? (/Torresotto|Grada/.test(t.name) ? 12 : 14 + h1*2) : k === 'church' ? (a > 600 ? 20 + h1*4 : a > 150 ? 12 + h1*4 : 7 + h1*4) : k === 'tower' ? (old ? 26 + h1*14 : 20 + h1*8) : k === 'roof' ? 4.2 : k === 'plain' ? (a < 60 ? 2.8 + h1 : a < 500 ? 5 + h1*2 : 8 + h1*4)
      : old ? (a < 25 ? 3.5 + h1*2.5 : a < 70 ? 6 + h1*5 : a < 160 ? 10.5 + h1*5 : 13 + h1*6)
      : /apartments|hotel|office|hospital|university|dormitory/.test(t.building) ? 15 + h1*9 : /house|detached|terrace/.test(t.building) ? 7 + h1*2.5 : a < 30 ? 2.8 + h1 : a < 90 ? 5.5 + h1*3 : a < 200 ? 8 + h1*4.5 : a < 900 ? 13 + h1*7.5 : 9 + h1*6;
    else real++;
    // style: 0 old town, 1 modern with pitched roof, 2 modern flat, 3 industrial, 4 church brick, 5 tower, gate or wall
    const st = k === 'church' ? 4 : k === 'tower' || gate ? 5 : k === 'plain' ? 3 : old ? 0 : a > 700 || h > 24 ? 2 : 1;
    const b = { tag: tagged > 0, r: Math.round((Math.abs(Math.sin(e.id * 12.9898) * 43758.5453) % 1) * 1000) / 1000, k, h: r1(h), st, p, c, a, part }; if (part) b.part = 1; else delete b.part; if (PALACE.has(e.id) || merc) b.pal = 1; if (BATTLED.has(e.id) || merc) b.mer = 1; if (NAMED.has(e.id)) b.por = 1; if (e.id === SANLUCA) b.sl = 1;
    if (LAND.has(e.id)) lm.push({ id: e.id, ...b }); all.push(b); b.lm = LAND.has(e.id);
  }
}
let wallM = 0;
for (const e of wallEls) { const t = e.tags || {}; if (t.barrier !== 'city_wall' || t.building || !e.geometry) continue;
  const g = e.geometry.map(pt), closed = g.length > 3 && same(g[0], g.at(-1)), h = num(t.height) || 7, add = p => { const c = centroid(p); all.push({ r: .5, k: 'wall', h, st: 5, p: [p], c, a: area2(p) }); };
  const o = closed && clean(g, 1); if (o && Math.abs(area2(o)) < 400) { add(o); wallM += 1; continue; }
  for (let i = 1; i < g.length; i++) { const [a, b] = [g[i-1], g[i]], L = Math.hypot(b[0]-a[0], b[1]-a[1]); if (L < .6) continue; wallM += L; const nx = -(b[1]-a[1])/L*.8, nz = (b[0]-a[0])/L*.8; const q = clean([[a[0]+nx, a[1]+nz], [a[0]-nx, a[1]-nz], [b[0]-nx, b[1]-nz], [b[0]+nx, b[1]+nz]].map(v => v.map(r1)), 1); if (q) add(q); } }
let bg = new Grid(20); all.forEach(b => bg.add(...box(b.p[0]), b));
const drop = new Set(), partsOf = new Map();
for (const q of all) if (q.part) for (const b of bg.at(...q.c)) if (!b.part && b.k !== 'wall' && inPoly(...q.c, b.p)) (partsOf.get(b) || partsOf.set(b, []).get(b)).push(q);
for (const [b, l] of partsOf) { if (b.k === 'church') l.forEach(q => { q.k = 'church'; q.st = 4; }); if (l.reduce((s, q) => s + q.a, 0) > .7 * b.a) drop.add(b); }
all = all.filter(b => !drop.has(b)); bg = new Grid(20); all.forEach(b => bg.add(...box(b.p[0]), b));

// ---- porticoes. A wall is a portico where a mapped arcade way runs along its inner side
const arcAt = (x, z) => arcSeg.at(x, z), free1 = (x, z, b) => !bg.at(x, z).some(o => o !== b && o.k !== 'roof' && inPoly(x, z, o.p));
const roadD = (x, z) => { let d = 99; for (const [a, b, k] of roadGrid.at(x, z)) if (!/footway|path|steps|cycleway/.test(k)) d = Math.min(d, segD(x, z, a, b)); return d; };
function arcadeDepth(b, x, z, dx, dz) {      // distance from this spot of a wall to the way under its portico, or 0
  let best = 0; const nx = -dz, nz = dx;     // inward
  for (const [p, q, sure] of arcAt(x, z)) { const ex = q[0]-p[0], ez = q[1]-p[1], l = Math.hypot(ex, ez); if (l < .4 || Math.abs(ex*dx + ez*dz)/l < .85) continue;
    const den = nx*ez - nz*ex, d = ((p[0]-x)*ez - (p[1]-z)*ex) / den, u = ((p[0]-x)*nz - (p[1]-z)*nx) / den; if (u < -1.5/l || u > 1 + 1.5/l) continue;   // the way must pass right behind this spot
    if (d < (sure ? -1.8 : .6) || d > (sure ? 5.2 : 3.4)) continue; const wx = x + nx*d, wz = z + nz*d;
    if (d > .4 ? !inPoly(wx, wz, b.p) : !free1(wx, wz, b)) continue;
    let back = 99; if (d > .4) for (let k = .3; k < 6; k += .3) if (!inPoly(wx + nx*k, wz + nz*k, b.p)) { if (free1(wx + nx*(k+.3), wz + nz*(k+.3), b)) back = k; break; }
    // A strip open to the air on both sides: the arches face the road
    if (d + back < 7.5) { if (roadD(x - nx*2, z - nz*2) > roadD(wx + nx*(back+2), wz + nz*(back+2)) - .01) continue; } else if (back < d) continue;
    const v = Math.max(d, 1.2); if (!best || v < best) best = v; }
  return best;
}
{ let bent = 0, raised = 0;
  for (const b of all) { if (b.k !== 'roof' || b.a < 40 || b.sl) continue; let L = 0; for (const p of arcWays) for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0]-p[i-1][0], p[i][1]-p[i-1][1]), m = [(p[i][0]+p[i-1][0])/2, (p[i][1]+p[i-1][1])/2]; if (Math.hypot(m[0]-b.c[0], m[1]-b.c[1]) < 1500 && inPoly(...m, b.p)) L += l; }
    if (L > 12 && b.a / L < 9) { b.k = 'house'; b.st = 0; b.h = 6.2; b.loggia = 1; bent++; } }        // the long climb to San Luca is not touched: the terrain layer builds it
  for (const b of all) { if (!/house|plain|church/.test(b.k) || b.a < 25) continue; let found = 0; b.dep = [];
    b.p = b.p.map((rg, ri) => { const out = [], dep = [];
      rg.forEach((a, j) => { const c = rg[(j+1)%rg.length], L = Math.hypot(c[0]-a[0], c[1]-a[1]), dx = (c[0]-a[0])/L, dz = (c[1]-a[1])/L; out.push(a); if (L < 1.2) { dep.push(-1); return; }
        const n = Math.max(1, Math.round(L)), s = Array.from({ length: n }, (_, k) => { const u = (k+.5)/n*L; return arcadeDepth(b, a[0]+dx*u, a[1]+dz*u, dx, dz); });
        const runs = []; s.forEach(d => { const on = d > 0; runs.length && runs.at(-1).on === on ? runs.at(-1).d.push(d) : runs.push({ on, d: [d] }); });
        for (let k = 1; k < runs.length;) if (runs.length > 1 && runs[k].d.length < 4 || runs[k-1].d.length < 4) { const m = runs[k-1].d.length >= runs[k].d.length ? runs[k-1].on : runs[k].on; runs.splice(k-1, 2, { on: m, d: [...runs[k-1].d, ...runs[k].d] }); k = Math.max(1, k-1); } else k++;
        const m = [runs[0]]; for (const r of runs.slice(1)) r.on === m.at(-1).on ? m.at(-1).d.push(...r.d) : m.push(r);
        let u = 0; m.forEach((r, k) => { if (k) out.push([a[0]+dx*u, a[1]+dz*u].map(v => Math.round(v*100)/100)); u += r.d.length/n*L; const g = r.d.filter(d => d > 0).sort((p, q) => p-q); const on = r.on && g.length; dep.push(on ? g[g.length >> 1] : 0); if (on) found = 1; }); });
      dep.forEach((d, j) => { if (d < 0) { const p = dep[(j+dep.length-1)%dep.length], q = dep[(j+1)%dep.length]; dep[j] = p > 0 && q > 0 ? (p+q)/2 : 0; } });
      b.dep.push(dep); return out; });
    if (!found) { delete b.dep; continue; }
    if (b.h < 6) { if (!b.tag) { b.h = 6 + b.r*.6; raised++; } } }
  console.log({ roofsTurnedIntoPorticoes: bent, lowBuildingsRaised: raised }); }
const wallCode = b => b.p.map((rg, ri) => rg.map((a, j) => {
  const c = rg[(j+1)%rg.length], L = Math.hypot(c[0]-a[0], c[1]-a[1]), dx = (c[0]-a[0])/L, dz = (c[1]-a[1])/L, mx = (a[0]+c[0])/2, mz = (a[1]+c[1])/2, px = mx+dz*.6, pz = mz-dx*.6;
  if (bg.at(px, pz).some(o => o !== b && o.h > b.h*.6 && inPoly(px, pz, o.p))) return 2;
  if (b.por) return 1;
  return b.dep?.[ri][j] > 0 && b.h > 4 ? 1 : 0;
}).join(''));
for (const b of all) b.w = wallCode(b);

// ---- ground floors: carve porticoes and passages out of the footprints
const plans = new Map(), tallest = b => Math.min(5, b.h - .5);
{ const t0 = Date.now(), W = ways.length;
  const near = (b, m = .6) => { const [x0, z0, x1, z1] = box(b.p[0]), s = new Set(); for (let x = x0-m; x < x1+m+20; x += 20) for (let z = z0-m; z < z1+m+20; z += 20) for (const o of bg.at(Math.min(x, x1+m), Math.min(z, z1+m))) if (o !== b && o.k !== 'roof') s.add(o); return s; };
  const passOf = b => { const [x0, z0, x1, z1] = box(b.p[0]), s = new Set(); for (let x = x0; x < x1+20; x += 20) for (let z = z0; z < z1+20; z += 20) for (const w of passGrid.at(Math.min(x, x1), Math.min(z, z1))) if (w.b[0] < x1 && w.b[2] > x0 && w.b[1] < z1 && w.b[3] > z0) s.add(w); return [...s]; };
  const across = (b, ux, uz) => { let a = 1e9, c = -1e9; for (const [x, z] of b.p[0]) { const h = -x*uz + z*ux; a = Math.min(a, h); c = Math.max(c, h); } return [a, c]; };
  let shallow = 0, gatesOpen = 0;
  for (const b of all) { if (b.k === 'roof' || b.h < 2.2) continue;
    const porch = b.w.some(w => w.includes('1')), pw = passOf(b).filter(w => { for (let i = 1; i < w.p.length; i++) { const [p, q] = [w.p[i-1], w.p[i]], n = Math.ceil(Math.hypot(q[0]-p[0], q[1]-p[1]) / .4) || 1; for (let k = 0; k <= n; k++) if (inPoly(p[0]+(q[0]-p[0])*k/n, p[1]+(q[1]-p[1])*k/n, b.p)) return true; } return false; });
    if (b.h < 4.2) { if (pw.some(w => w.drive || w.arc) && b.k !== 'wall') b.h = 4.4; else if (b.h < 3.6) continue; }   // no headroom for a passage otherwise
    let pass = pw.filter(w => !w.drive).flatMap(w => corridor(w.p, b.k === 'gate' ? 4.6 : w.w)), roads = pw.filter(w => w.drive).flatMap(w => corridor(w.p, w.w, .8));
    if (b.k === 'gate') { const road = pw.find(w => !w.arc && w.w > 3); let ux, uz, mx = b.c[0], mz = b.c[1], line;
      if (road) { const i = road.p.findIndex((q, k) => k && [.2, .5, .8].some(t => inPoly(road.p[k-1][0]+(q[0]-road.p[k-1][0])*t, road.p[k-1][1]+(q[1]-road.p[k-1][1])*t, b.p))), p = road.p[Math.max(1, i)-1], q = road.p[Math.max(1, i)], l = Math.hypot(q[0]-p[0], q[1]-p[1]); ux = (q[0]-p[0])/l; uz = (q[1]-p[1])/l; line = road.p; }
      else {                                  // no way mapped through it: the arch leads out of the old town, square to the longest wall that allows it
        const rx = b.c[0]-C0[0], rz = b.c[1]-C0[1], R = Math.hypot(rx, rz); let best = 0; b.p[0].forEach((a, i) => { const c = b.p[0][(i+1)%b.p[0].length], L = Math.hypot(c[0]-a[0], c[1]-a[1]), nx = (c[1]-a[1])/L, nz = -(c[0]-a[0])/L, k = Math.abs(nx*rx+nz*rz)/R; if (k > .7 && L*k > best) { best = L*k; ux = nx; uz = nz; mx = (a[0]+c[0])/2; mz = (a[1]+c[1])/2; } });
        if (best > 5) line = [[mx - ux*30, mz - uz*30], [mx + ux*30, mz + uz*30]]; }
      if (line && ux !== undefined) { const [lo, hi] = across(b, ux, uz), w = Math.min(4.6, (hi - lo) - 2.4); if (w > 2) { pass = []; roads = corridor(line, w); gatesOpen++; } } }
    if (!porch && !pass.length && !roads.length) continue;
    // One depth for the whole front when it hardly varies, so the inner wall runs straight; never deeper than the building allows
    const all1 = b.w.flatMap((w, ri) => [...w].map((c, i) => c === '1' ? (b.por ? 1.8 : b.dep?.[ri][i] || 1.7) : 0)).filter(Boolean).sort((p, q) => p-q), mid = all1[all1.length >> 1];
    const depth = (ri, i) => { const d = b.por ? 1.8 : b.dep?.[ri][i] || mid, v = Math.abs(d - mid) < .8 ? mid : d; return b.loggia ? 12 : Math.round(Math.max(2.9, Math.min(6, v*2)) * 10) / 10; };
    const D = mid ? Math.max(...b.w.flatMap((w, ri) => [...w].map((c, i) => c === '1' ? depth(ri, i) : 0))) : 0, z = porch ? bands(b, depth) : [];
    plans.set(b, { D, z, pass, roads, res: plan(b, z, pass, roads) }); }
  // Volumes that overlap a portico (mapped building parts) must not stand in it
  const own = new Map(), rank = b => (b.k === 'gate' ? 1e6 : 0) + (b.w.some(w => w.includes('1')) ? 1e5 : 0) + b.a;
  for (const [b, q] of plans) for (const o of near(b)) { const zone = [...q.res.portico, ...q.res.passage]; let hit = false;
    for (const s of [...q.z, ...q.pass, ...q.roads]) { const [x0, z0, x1, z1] = box(s); for (let i = 1; i < 12 && !hit; i++) for (let j = 1; j < 12 && !hit; j++) { const x = x0+(x1-x0)*i/12, zz = z0+(z1-z0)*j/12; hit = zone.some(p => inPoly(x, zz, p)) && inPoly(x, zz, o.p) && [[.3,0],[-.3,0],[0,.3],[0,-.3]].every(([a, c]) => inPoly(x+a, zz+c, o.p)); } }
    if (hit) { if (b.k === 'gate') b.low = 1; if (o.k === 'gate') o.low = 1; const r = own.get(o) || own.set(o, { top: [], low: [] }).get(o); (plans.has(o) && rank(o) > rank(b) ? r.low : r.top).push(...zone); } }
  for (const [o, { top, low }] of own) { const q = plans.get(o) || { D: 0, z: [], pass: [], roads: [] }; q.res = plan(o, q.z, q.pass, q.roads, top, low); plans.set(o, q); }
  let n = 0;
  for (const [b, q] of plans) { if (!q.res.portico.length && !q.res.passage.length && !own.has(b)) { shallow++; plans.delete(b); } }
  for (const [b, q] of plans) { const others = [...near(b)];
    const around = (x, z) => { let r = 0; for (const o of others) { if (o.h < 2.2 || !inPoly(x, z, o.p)) continue; const p = plans.get(o); if (!p || p.res.solid.some(s => inPoly(x, z, s))) return 1; if (p.res.portico.some(s => inPoly(x, z, s)) || p.res.passage.some(s => inPoly(x, z, s))) r = 2; } return r; };
    const E = r => r.map((a, i) => [a, r[(i+1)%r.length]]), lines = others.flatMap(o => { const p = plans.get(o); return [...o.p.flatMap(E), ...(p ? [...p.res.portico, ...p.res.passage].flat().flatMap(E) : [])]; });
    b.gf = borders(b, q.res, around, lines, Math.max(q.D, 3)); if (q.D) b.gf.d = q.D; if (b.low) b.gf.low = 1;   // low: another building sits on top of this gate
    if (++n % 400 === 0) console.log('ground floors', n, '/', plans.size); }
  let arc = 0, end = 0, arch = 0, floor = 0; for (const b of plans.keys()) { for (const [,, u, v, t] of b.gf.o) t === 1 ? arc += v-u : t === 2 ? end++ : t === 3 ? arch++ : 0; for (const p of b.gf.f) floor += p.reduce((s, r) => s + area2(r), 0); }
  console.log({ groundFloors: plans.size, arcadeMetres: arc|0, openEnds: end, passageMouths: arch, porticoFloorM2: floor|0, overlapping: own.size, paintedOnly: shallow, gatesOpen, seconds: (Date.now()-t0)/1000|0 }); }
for (const b of all) { if (!b.lm) sub(cell(...b.c)).b.push(b); }
lm.forEach(l => { const b = all.find(q => q.lm && q.c[0] === l.c[0] && q.c[1] === l.c[1]); if (b) l.p = b.p; if (b?.gf) { l.gf = b.gf; if (CUSTOM.has(l.id)) l.gf.o.forEach(o => { if (o[4] === 1) o[4] = 5; }); } if (b && OPEN[l.id]) l.gf = { d: 6, g: [], i: [], q: [], f: [l.p], o: OPEN[l.id].map(([r, i, t]) => { const a = l.p[r][i], c = l.p[r][(i+1)%l.p[r].length]; return [r, i, 0, Math.round(Math.hypot(c[0]-a[0], c[1]-a[1])*100)/100, t]; }) }; l.w = b ? b.w : l.p.map(r => '0'.repeat(r.length)); monumentGroundFloor(l); });

// ---- cut streets into tiles
function cut(s, emit) {
  let cur = [s.p[0]], key = null;
  for (let i = 1; i < s.p.length; i++) {
    const a = s.p[i-1], b = s.p[i], ts = [0, 1];
    for (const ax of [0, 1]) { const lo = Math.min(a[ax], b[ax]), hi = Math.max(a[ax], b[ax]); for (let g = Math.floor(lo/SUB)*SUB + SUB; g < hi; g += SUB) ts.push((g-a[ax])/(b[ax]-a[ax])); }
    ts.sort((p, q) => p-q);
    for (let j = 1; j < ts.length; j++) { if (ts[j]-ts[j-1] < 1e-9) continue; const at = u => u === 1 ? b : [r1(a[0]+(b[0]-a[0])*u), r1(a[1]+(b[1]-a[1])*u)], m = (ts[j]+ts[j-1])/2, k = cell(a[0]+(b[0]-a[0])*m, a[1]+(b[1]-a[1])*m);
      if (key !== null && k !== key) { emit(key, cur); cur = [cur.at(-1)]; } key = k; cur.push(at(ts[j])); }
  }
  if (key !== null && cur.length > 1) emit(key, cur);
}
const FAR = { rail: [10, 3.2], motorway: [1, 13], trunk: [1, 11], primary: [1, 9.5], secondary: [1, 9], tertiary: [1, 8.5], unclassified: [1, 6], residential: [1, 6], living_street: [1, 5.5], pedestrian: [2, 7], service: [1, 4] }, farRoads = [];
for (const s of lines) {
  if (FAR[s.k] && !s.cov) { const q = dp(s.p, 1); farRoads.push([FAR[s.k][0], s.w || (s.link ? 6 : FAR[s.k][1]), ...q.flat()]); }
  if (s.k === 'rail') continue; cut(s, (k, p) => { const o = { k: s.k, p }; for (const f of ['n', 'w', 's', 'cov', 'pass', 'link']) if (s[f]) o[f] = s[f]; sub(k).s.push(o); });
}
farRoads.sort((a, b) => (b[0] === 10) - (a[0] === 10) || a[1] - b[1]);
for (const a of areas) sub(cell(...centroid(a.p[0]))).a.push({ k: a.k, p: a.p });

// ---- ground cover: one city-wide layer, large areas underneath
const land = [{ k: 0, a: 1e12, p: [ring] }], woods = [], parks = [];
const K = t => { const v = t.landuse || t.leisure || t.natural; return /^(residential|commercial|retail|religious|education|garages)$/.test(v) ? 6 : /^(industrial|railway|construction|brownfield|military|quarry|landfill)$/.test(v) ? 11 : /^(farmland|farmyard|orchard|vineyard|allotments|greenhouse_horticulture|plant_nursery)$/.test(v) ? 7 : /^(forest|wood|scrub|heath)$/.test(v) ? 8 : /^(water|basin|reservoir)$/.test(v) ? 9 : /^(grass|meadow|park|garden|playground|golf_course|grassland|cemetery|recreation_ground|flowerbed|village_green|greenfield|stadium)$/.test(v) ? 3 : v === 'pitch' ? (/soccer|rugby|football/.test(t.sport || 'soccer') ? 3 : 12) : null; };
for (const e of read(4)) { const t = e.tags || {};
  if (t.waterway && !t.landuse && !t.natural) { if (t.tunnel || t.covered || num(-(t.layer || 0)) > 0) continue; const p = dp(e.geometry.map(pt), .8); land.push({ k: 9, a: 1, w: num(t.width) || { river: 16, canal: 6, stream: 2.5 }[t.waterway], p: [p] }); continue; }
  const k = K(t); if (k === null) continue;
  for (const p of polys(e)) { const a = area2(p[0]); if (a < 12) continue; if (k === 6 && inside(...centroid(p[0]), ring)) continue;
    const q = a > 300 ? p.map((r) => dpRing(r, a > 20000 ? 1.5 : .6)) : p; land.push({ k, a, p: q }); if (k === 8) woods.push({ p, a, scrub: /scrub|heath/.test(t.natural || '') }); if (/^(park|garden)$/.test(t.leisure || '')) parks.push({ p, a }); } }
land.sort((a, b) => b.a - a.a);

// ---- trees: mapped ones, rows, and a loose scatter in woods and in parks with none mapped
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const tg = new Grid(3), trees = []; let scattered = 0, dropped = 0;
const HALFROAD = { motorway: 6.5, trunk: 5.5, primary: 4.75, secondary: 4.5, tertiary: 4.25, unclassified: 3, residential: 3, living_street: 2.75, pedestrian: 3.5, busway: 2.5, service: 2, track: 1.3 };
const plant = (x, z, gap, road) => { x = r1(x); z = r1(z); if (NO_TREES.some(q => Math.hypot(q[0]-x, q[1]-z) < q[2])) return 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (tg.at(x+i*3, z+j*3).some(q => Math.hypot(q[0]-x, q[1]-z) < gap)) return 0;
  if (bg.at(x, z).some(b => b.k !== 'roof' && inPoly(x, z, b.p))) return 0; for (const [i, j] of [[1,0],[-1,0],[0,1],[0,-1]]) if (bg.at(x+i, z+j).some(b => b.k !== 'roof' && inPoly(x+i, z+j, b.p))) return 0;
  if (roadGrid.at(x, z).some(([a, b, k]) => segD(x, z, a, b) < (/footway|path|steps|cycleway/.test(k) ? .7 : Math.max(road, (HALFROAD[k] || 2) + .8)))) return 0; const q = [x, z]; tg.add(x, z, x, z, q); trees.push(q); return 1; };
for (const e of read(3)) { if (e.type === 'node') { plant(...pt(e), 1.8, 1.6) || dropped++; continue; } const g = e.geometry.map(pt); for (let i = 1; i < g.length; i++) { const L = Math.hypot(g[i][0]-g[i-1][0], g[i][1]-g[i-1][1]); for (let d = 0; d < L; d += 7) plant(g[i-1][0]+(g[i][0]-g[i-1][0])*d/L, g[i-1][1]+(g[i][1]-g[i-1][1])*d/L, 3.5, 1.6); } }
const mapped = trees.length, tc = new Grid(50); trees.forEach(q => tc.add(q[0], q[1], q[0], q[1], q));
const fill = (p, per, gap) => { const [x0, z0, x1, z1] = box(p[0]); for (let i = 0, n = (x1-x0)*(z1-z0)/per; i < n; i++) { const x = x0+rnd()*(x1-x0), z = z0+rnd()*(z1-z0); if (inPoly(x, z, p)) scattered += plant(x, z, gap, 3.5); } };
for (const w of woods) fill(w.p, w.scrub ? 420 : 170, 6);
for (const g of parks) { const [x0, z0, x1, z1] = box(g.p[0]); let any = 0; for (let x = x0; x <= x1+50; x += 50) for (let z = z0; z <= z1+50; z += 50) any += tc.at(x, z).filter(q => inPoly(...q, g.p)).length; if (any < g.a / 1500) fill(g.p, 150, 6); }
for (const q of trees) if (!NO_TREES.some(t => Math.hypot(t[0]-q[0],t[1]-q[1]) < t[2])) sub(cell(...q)).t.push(q);

// ---- write
fs.rmSync(`${out}/t`, { recursive: true, force: true }); fs.mkdirSync(`${out}/t`, { recursive: true });
for (const k of [...subs.keys()]) { const [i, j] = k.split(',').map(Number); if (i < -18 || i > 14 || j < -14 || j > 16) subs.delete(k); }   // railways run on beyond the city limits
const files = new Map(), far = {};
for (const [k, s] of subs) { const [i, j] = k.split(',').map(Number), f = [Math.floor(i*SUB/FILE), Math.floor(j*SUB/FILE)].join('_'), ox = i*SUB, oz = j*SUB, d = v => Math.round(v*10);
  (files.get(f) || files.set(f, {}).get(f))[k] = { b: s.b.map(b => { const o = { r: b.r, k: b.k, h: b.h, st: b.st, p: b.p, w: b.w }; if (b.gf) o.gf = b.gf; if (b.pal) o.pal = 1; if (b.mer) o.mer = 1; return o; }), s: s.s, a: s.a, t: s.t.flat() };
  far[k] = { b: s.b.filter(b => b.a > 22 && b.k !== 'roof').map(b => [d(b.h), Math.round(b.r*1000), b.pal ? 4 : b.st, ...dpRing(b.p[0], .9).flatMap(q => [d(q[0]-ox), d(q[1]-oz)])]), t: s.t.flatMap(q => [d(q[0]-ox), d(q[1]-oz)]) }; }
for (const [f, v] of files) fs.writeFileSync(`${out}/t/${f}.json`, JSON.stringify(v));
const bounds = [...subs.keys()].map(k => k.split(',').map(Number)).reduce((b, [i, j]) => [Math.min(b[0], i*SUB), Math.min(b[1], j*SUB), Math.max(b[2], i*SUB+SUB), Math.max(b[3], j*SUB+SUB)], [1e9, 1e9, -1e9, -1e9]);
const W = (n, v) => { fs.writeFileSync(`${out}/${n}.json`, JSON.stringify(v)); console.log(n, (fs.statSync(`${out}/${n}.json`).size/1024|0)+' KB'); };
lm.forEach(b => { delete b.c; delete b.a; delete b.lm; delete b.dep; delete b.tag; });
W('city', { bounds, ring, files: [...files.keys()] }); W('land', land.map(l => l.w ? { k: l.k, w: l.w, p: l.p } : { k: l.k, p: l.p })); W('far', far); W('roads', farRoads); W('landmarks', lm);
const sz = fs.readdirSync(`${out}/t`).map(f => fs.statSync(`${out}/t/${f}`).size);
console.log({ buildings: all.length, realHeights: real, gates: all.filter(b => b.k === 'gate').length, cityWallMetres: Math.round(wallM), landmarks: lm.length, mappedTrees: mapped, droppedTrees: dropped, scattered, subTiles: subs.size, files: files.size, tilesMB: (sz.reduce((a, b) => a+b)/1e6).toFixed(1), biggestKB: Math.max(...sz)/1024|0, bounds });
for (const n of ['Porta Saragozza', 'Porta Galliera', 'Porta Maggiore', 'Porta Lame']) { const e = wallEls.find(q => q.tags?.name === n), p = polys(e)[0]; if (p) console.log(n, centroid(p[0]).map(Math.round)); }
const place = (n, re) => { const l = read(4).filter(e => re.test(e.tags?.name || '')); for (const e of l.slice(0, 2)) for (const p of polys(e).slice(0, 1)) console.log(n, centroid(p[0]).map(Math.round), Math.round(area2(p[0]))); };
place('Margherita', /Giardini Margherita|Giardini Regina Margherita/); place('Montagnola', /Montagnola/);
for (const e of read(1)) if (/Santuario.*San Luca|Bologna Centrale|Renato Dall/.test(e.tags?.name || '')) { const p = polys(e)[0]; if (p) console.log(e.tags.name, centroid(p[0]).map(Math.round), e.tags.height); }
