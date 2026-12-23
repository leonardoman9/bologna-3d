// Usage: node --max-old-space-size=6000 tools/build-transit.mjs <folder with r2, r6, r7.json> <data folder (reads t/, writes transit.json)>
// Turns OpenStreetMap route relations and tram tracks into smooth driving paths with stops, speeds, supports and wires.
import fs from 'node:fs';
const [,, raw, out] = process.argv, read = i => JSON.parse(fs.readFileSync(`${raw}/r${i}.json`, 'utf8')).elements;
const LAT0 = 44.4938, LON0 = 11.3430, r0 = LAT0 * Math.PI / 180;       // same projection as build-city.mjs
const MLAT = 111132.92 - 559.82 * Math.cos(2*r0) + 1.175 * Math.cos(4*r0), MLON = 111412.84 * Math.cos(r0) - 93.5 * Math.cos(3*r0);
const pt = g => [(g.lon - LON0) * MLON, -(g.lat - LAT0) * MLAT], D = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
const near = (x, z, a, b) => { const dx = b[0]-a[0], dz = b[1]-a[1], u = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz || 1))); return [a[0]+u*dx, a[1]+u*dz, u]; };
class Grid { constructor(c) { this.c = c; this.m = new Map(); } add(a, b, pad, v) { const c = this.c; for (let i = Math.floor((Math.min(a[0],b[0])-pad)/c); i <= Math.floor((Math.max(a[0],b[0])+pad)/c); i++) for (let j = Math.floor((Math.min(a[1],b[1])-pad)/c); j <= Math.floor((Math.max(a[1],b[1])+pad)/c); j++) { const k = i*8192+j, s = this.m.get(k); s ? s.push(v) : this.m.set(k, [v]); } } at(x, z) { return this.m.get(Math.floor(x/this.c)*8192 + Math.floor(z/this.c)) || []; } }

// ---- the city as the map draws it: walls and streets
const walls = new Grid(12), roads = new Grid(12), solids = new Grid(24);
const addB = b => { if (b.k === 'roof') return; for (const r of b.p) r.forEach((a, i) => walls.add(a, r[(i+1)%r.length], 12, [a, r[(i+1)%r.length], b.h])); const xs = b.p[0].map(q => q[0]), zs = b.p[0].map(q => q[1]); solids.add([Math.min(...xs), Math.min(...zs)], [Math.max(...xs), Math.max(...zs)], 0, b); };
for (const f of fs.readdirSync(`${out}/t`)) for (const v of Object.values(JSON.parse(fs.readFileSync(`${out}/t/${f}`)))) v.b.forEach(addB);
JSON.parse(fs.readFileSync(`${out}/landmarks.json`)).forEach(addB);
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length-1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0]) c = !c; return c; };
const built = (x, z) => solids.at(x, z).some(b => inside(x, z, b.p[0]) && !b.p.slice(1).some(h => inside(x, z, h)));
const wallAt = (x, z) => { let d = 12, c = null; for (const [a, b, h] of walls.at(x, z)) { const q = near(x, z, a, b), e = Math.hypot(x-q[0], z-q[1]); if (e < d) { d = e; c = [q[0], q[1], h]; } } return [d, c]; };
const WIDTH = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, living_street: 5.5, pedestrian: 7, busway: 5, service: 4 };   // drawn widths, see layers/streets.js
const SPEED = { trunk: 50, primary: 50, secondary: 50, tertiary: 50, pedestrian: 20, living_street: 20, service: 20 };
const r2 = new Map(), plat = new Map();
for (const e of read(2)) { if (e.type !== 'way') continue; const t = e.tags || {}; if (/platform/.test((t.highway || '') + (t.railway || ''))) plat.set(e.id, e); if (!t.highway) continue; const k = t.highway.replace(/_link$/, ''); if (!WIDTH[k]) continue; const w = Math.min(+t.width > 0 && +t.width < 20 ? +t.width : /_link$/.test(t.highway) ? 6 : WIDTH[k], 16); r2.set(e.id, { t, w, k }); if (t.area === 'yes' || t.tunnel === 'yes' || t.covered) continue; const g = e.geometry.map(pt); for (let i = 1; i < g.length; i++) roads.add(g[i-1], g[i], 12, [g[i-1], g[i], w]); }
const roadGap = (x, z) => { let d = 12; for (const [a, b, w] of roads.at(x, z)) { const q = near(x, z, a, b); d = Math.min(d, Math.hypot(x-q[0], z-q[1]) - w/2); } return d; };   // > 0: beside the carriageway

const r6 = new Map(read(6).filter(e => e.type === 'node').map(e => [e.id, e])), r7 = read(7), rel = new Map(r7.filter(e => e.type === 'relation').map(e => [e.id, e]));

// ---- helpers for paths. A path is a list of [x, z, offset, speed, wire]
function resample(p, step) { const o = [p[0].slice()]; let need = step; for (let i = 1; i < p.length; i++) { const L = D(p[i-1], p[i]); let u = need; while (u <= L) { const f = u / L; o.push([p[i-1][0]+(p[i][0]-p[i-1][0])*f, p[i-1][1]+(p[i][1]-p[i-1][1])*f, ...p[i].slice(2)]); u += step; } need = u - L; } if (D(o.at(-1), p.at(-1)) > .3) o.push(p.at(-1).slice()); return o; }
function smooth(p, r, cols, loop = false) { const n = p.length; for (const c of cols) { const v = p.map(q => q[c]); for (let i = 0; i < n; i++) { const k = loop ? r : Math.min(r, i, n-1-i); let s = 0; for (let j = -k; j <= k; j++) s += v[(i+j+n)%n]; p[i][c] = s / (2*k+1); } } return p; }
const right = (p, i) => { const a = p[Math.max(0, i-1)], b = p[Math.min(p.length-1, i+1)], L = D(a, b) || 1; return [-(b[1]-a[1])/L, (b[0]-a[0])/L]; };
function dp(p, tol) { const keep = new Uint8Array(p.length); keep[0] = keep[p.length-1] = 1; const st = [[0, p.length-1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, k = 0; for (let i = a+1; i < b; i++) { const q = near(p[i][0], p[i][1], p[a], p[b]), d = Math.hypot(p[i][0]-q[0], p[i][1]-q[1]); if (d > m) { m = d; k = i; } } if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i]); }
const cum = p => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i-1] + D(p[i-1], p[i])); return s; };
function curveLimit(p, i, lat) { const a = p[Math.max(0, i-3)], b = p[i], c = p[Math.min(p.length-1, i+3)], A = D(a, b), B = D(b, c), C = D(a, c), k = Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))*2/(A*B*C || 1); return Math.sqrt(lat / Math.max(k, 1e-4)); }
// Best increasing positions of the stops along the path (dynamic programming, because loops pass the same street twice)
function place(p, S, pts) {
  const cand = pts.map(q => { const l = []; let prev = 1e9, cur = null; for (let i = 1; i < p.length; i++) { const c = near(q[0], q[1], p[i-1], p[i]), d = Math.hypot(q[0]-c[0], q[1]-c[1]); if (d < prev) cur = [S[i-1] + (S[i]-S[i-1])*c[2], d]; else if (cur) { if (cur[1] < 40) l.push(cur); cur = null; } prev = d; } if (cur && cur[1] < 40) l.push(cur); return l; });
  let best = [{ s: -1, c: 0, up: null }]; cand.forEach((l, i) => { const nx = []; for (const b of best) { nx.push({ s: b.s, c: b.c + 60, up: b, skip: 1 }); for (const [s, d] of l) if (s > b.s + (i ? 15 : -1)) nx.push({ s, c: b.c + d, up: b }); } nx.sort((a, b) => a.c - b.c); const seen = new Set(); best = nx.filter(q => { const k = q.s.toFixed(0); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 40); });
  const r = []; for (let b = best[0]; b.up; b = b.up) r.unshift(b.skip ? null : b.s); return r;
}

// ---- stops shared by all lines
const names = [], nameId = n => { let i = names.indexOf(n); if (i < 0) i = names.push(n) - 1; return i; };
const stops = [];                             // { x, z, yaw, n, tram, shelter, side, w }
function stopFor(o) { let i = stops.findIndex(s => s.tram === o.tram && Math.hypot(s.x-o.x, s.z-o.z) < (o.tram ? 6 : 14) && Math.cos(s.yaw-o.yaw) > .5 && (o.tram || s.n === o.n || Math.hypot(s.x-o.x, s.z-o.z) < 5)); if (i < 0) i = stops.push(o) - 1; return i; }

// ---- buses
const LINES = [                               // number, relations (one per direction), minutes between buses at peak, vehicle: 0 minibus, 1 12 m, 2 18 m, 3 18 m trolleybus
  ['11', [16750977, 2022857], 8, 2], ['13', [6662155, 6662154], 6, 3], ['14', [6683820, 6683821], 7, 3], ['15', [11257998, 14955230], 10, 3], ['19', [6693263, 6693264], 8, 2], ['20', [6696942, 6698685], 7, 2], ['21', [6699051, 6699052], 12, 1], ['25', [6705298, 6705299], 8, 2], ['27', [2020365, 2021125], 6, 2], ['28', [6713404, 6713405], 12, 1], ['32', [1771324], 10, 3], ['33', [1772794], 10, 3], ['35', [6720933, 6720934], 12, 1], ['36', [6721651, 6721656], 12, 1], ['A', [6731759, 6731760], 15, 0], ['C', [6732403, 6732404], 15, 0], ['D', [1240586, 1240587], 20, 0], ['T2', [23131399], 12, 0]];
const routes = [], lines = [], log = [];
function chain(r) {                           // relation members -> one line of points with the street they belong to
  const ways = r.members.filter(m => m.type === 'way' && !/platform|stop/.test(m.role) && m.geometry), G = ways.map(m => m.geometry.filter(Boolean).map(pt)), o = []; let gaps = 0, end = null;
  const find = (g, q, tol = .6) => { let b = -1, d = tol; g.forEach((v, i) => { const e = D(v, q); if (e < d) { d = e; b = i; } }); return b; };
  for (let i = 0; i < G.length; i++) { const g = G[i], nx = G[i+1], m = ways[i]; if (g.length < 2) continue;
    const closed = D(g[0], g.at(-1)) < .5, info = r2.get(m.ref), T = info?.t || {}; let a = end ? find(g, end) : -1, seq;
    const exits = nx ? g.map((v, k) => [k, find(nx, v)]).filter(q => q[1] >= 0).map(q => q[0]) : [];
    if (closed) { const n = g.length - 1; if (a < 0) a = 0; const b = exits.length ? exits[0] % n : a; seq = []; let k = a % n; const seen = new Set(exits.map(e => e % n)); do { seq.push(g[k]); if (seq.length > 1 && seen.has(k)) break; k = (k+1) % n; } while (seq.length <= n); }
    else { if (a < 0) { if (end) { const d0 = D(end, g[0]), d1 = D(end, g.at(-1)); a = d0 < d1 ? 0 : g.length-1; if (exits.length) { const far = exits.at(-1); if (far === a) a = a ? 0 : g.length-1; } if (Math.min(d0, d1) > 2) { gaps++; log.push(`${r.tags.name}: gap ${Math.min(d0, d1).toFixed(0)} m at ${end.map(Math.round)}`); } } else a = exits.includes(0) && !exits.includes(g.length-1) ? g.length-1 : 0; }
      let b = exits.length ? exits.reduce((p, q) => Math.abs(q-a) > Math.abs(p-a) ? q : p) : a === 0 ? g.length-1 : 0; if (b === a) b = a === 0 ? g.length-1 : 0; seq = a <= b ? g.slice(a, b+1) : g.slice(b, a+1).reverse(); if (T.oneway === 'yes' && a > b) seq.rev = 1; }
    const one = (T.oneway === 'yes' || T.junction === 'roundabout') && !seq.rev, w = info?.w || 6, lanes = +T.lanes || (one ? 1 : 2);
    let off = one ? Math.min((lanes-1)*1.5, Math.max(0, w/2-1.7)) : Math.max(1.3, Math.min(w/2-1.75, 2.9)); if (T.junction === 'roundabout') off = 0;
    const sp = +T.maxspeed || SPEED[info?.k] || 30; seq.forEach((q, k) => { if (!k && o.length && D(o.at(-1), q) < .3) return; o.push([q[0], q[1], off, Math.max(15, Math.min(50, sp)), 0]); }); end = seq.at(-1); }
  return { p: o, gaps };
}
function speeds(p, S, lat) { const o = []; for (let s = 0; s < S.at(-1); s += 8) { let v = 14; for (let i = Math.max(0, Math.floor(s/2)-1); i < p.length && S[i] < s+10; i++) if (S[i] >= s-2) v = Math.min(v, p[i][3]/3.6*.92, Math.max(2.4, curveLimit(p, i, lat))); o.push(String.fromCharCode(48 + Math.round(v*3))); } return o.join(''); }
const enc = p => { let x = 0, z = 0; const o = []; for (const q of p) { const a = Math.round(q[0]*20), b = Math.round(q[1]*20); o.push(a-x, b-z); x = a; z = b; } return o; };       // 5 cm steps

for (const [ref, ids, head, veh] of LINES) {
  const li = lines.push({ ref, head, veh, routes: [] }) - 1;
  for (const id of ids) { const r = rel.get(id), loop = r.tags.from === r.tags.to, { p: P, gaps } = chain(r);
    const mem = []; for (const m of r.members) { if (m.type === 'node' && /stop/.test(m.role)) mem.push({ q: pt(m), n: r6.get(m.ref)?.tags?.name, t: r6.get(m.ref)?.tags }); else if (/platform/.test(m.role)) { const g = m.type === 'node' ? [pt(m)] : m.geometry.map(pt); const c = g.reduce((s, q) => [s[0]+q[0]/g.length, s[1]+q[1]/g.length], [0, 0]); let b = null; for (const s of mem) if (!s.g && D(s.q, c) < 45 && (!b || D(s.q, c) < D(b.q, c))) b = s; if (b) { b.g = g; b.pt = plat.get(m.ref)?.tags; b.n ||= b.pt?.name; } } }
    let p = resample(P, 2); smooth(p, 3, [0, 1]); smooth(p, 5, [2]); smooth(p, 2, [0, 1]);
    // stay inside the municipality: outside it the map has no streets, so the line is cut at the last named stop
    let run = null, bestRun = [0, 0]; mem.forEach((m, i) => { if (m.n) { run ??= i; if (i - run >= bestRun[1] - bestRun[0]) bestRun = [run, i]; } else run = null; });
    let use = mem.slice(bestRun[0], bestRun[1]+1), S = cum(p); const at0 = place(p, S, use.map(m => m.q)); use = use.filter((m, i) => (m.s = at0[i]) !== null);
    // move to the right-hand lane, closer to the kerb where the bus stops
    const base = p.map(q => q.slice()); for (const m of use) { const i0 = Math.round(m.s/2); if (!base[i0]) continue; const R = right(base, i0), b = base[i0]; m.lat = null; if (m.g) { let e = -99, d = 99; for (let k = 0; k < Math.max(1, m.g.length-1); k++) { const c = near(b[0], b[1], m.g[k], m.g[k+1] || m.g[k]), l = (c[0]-b[0])*R[0]+(c[1]-b[1])*R[1], h = Math.hypot(c[0]-b[0], c[1]-b[1]); if (h < d) { d = h; e = l; } } if (e > 1) m.lat = e; }
      const want = Math.max(0, Math.min((m.lat ?? b[2]+3) - 1.65, b[2]+2.6)); for (let k = -14; k <= 14; k++) { const q = p[i0+k]; if (!q) continue; const f = Math.min(1, Math.max(0, (14-Math.abs(k))/8)); q[2] += (want-base[i0+k][2])*f; } }
    p = p.map((q, i) => { const R = right(base, i); return [q[0]+R[0]*q[2], q[1]+R[1]*q[2], ...q.slice(2)]; }); smooth(p, 2, [0, 1]);
    let hit = 0; for (let pass = 0; pass < 6; pass++) { for (const q of p) { const [d, c] = wallAt(q[0], q[1]); if (d < 1.85 && d > .01 && !built(q[0], q[1])) { const f = (1.85-d)*.6/d; q[0] += (q[0]-c[0])*f; q[1] += (q[1]-c[1])*f; } } smooth(p, 1, [0, 1]); }
    p = resample(p, 2); S = cum(p); const at = place(p, S, use.map(m => m.q)); use = use.filter((m, i) => (m.s = at[i]) !== null);
    const i0 = Math.max(0, Math.floor(use[0].s/2) - 12), i1 = Math.min(p.length, Math.ceil(use.at(-1).s/2) + 5); if (!loop) p = p.slice(i0, i1); const s0 = loop ? 0 : S[i0]; S = cum(p);
    for (const q of p) if (built(q[0], q[1]) && !hit++) console.log('  in building at', q.slice(0,2).map(Math.round));
    const st = use.map(m => { const s = m.s - s0, i = Math.min(p.length-2, Math.max(1, Math.round(s/2))), R = right(p, i), q = p[i]; let lat = 1.95; if (m.g) { const c = m.g.reduce((a, v) => [a[0]+v[0]/m.g.length, a[1]+v[1]/m.g.length], [0, 0]), l = (c[0]-q[0])*R[0]+(c[1]-q[1])*R[1]; if (l > 1.7 && l < 6) lat = Math.max(1.95, l-.6); }
      const x = q[0]+R[0]*lat, z = q[1]+R[1]*lat, o = { x, z, yaw: Math.atan2(-R[1], R[0]), n: nameId(m.n), tram: 0, shelter: /yes/.test(m.pt?.shelter || m.t?.shelter || '') ? 1 : 0 }; return [stopFor(o), s]; });
    // yaw of a stop is the direction of travel: forward = (-sin, -cos), right = (cos, -sin)
    const ri = routes.push({ line: li, to: (loop ? r.tags.name.replace(/^.*: */, '').replace(' T-Days 2', '') : r.tags.to).replace(/^Deposito |Fioravanti (?=Piazza)| 2$/g, '').replace('Rontonda', 'Rotonda'), loop: loop ? 1 : 0, p, S, st, lat: 1.3 }) - 1; lines[li].routes.push(ri);
    console.log(ref.padEnd(3), r.tags.name, `| ${(S.at(-1)/1000).toFixed(1)} km, stops ${st.length}/${mem.length}, gaps ${gaps}, points in buildings ${hit}`); }
}

// ---- trams: shortest directed path through the mapped tracks, stop by stop
const adj = new Map(), pos = new Map(), wired = new Set();
const tw = r7.filter(e => e.type === 'way' && (e.tags.railway === 'tram' || e.tags.construction === 'tram'));
for (const e of tw) for (let i = 0; i < e.nodes.length; i++) { const n = e.nodes[i], q = pt(e.geometry[i]); pos.set(n, q); if (!i) continue; const m = e.nodes[i-1], L = D(pos.get(m), q) * (e.tags.service === 'yard' ? 4 : e.tags.service === 'crossover' ? 2 : 1); const w = e.tags.electrified === 'contact_line' ? 1 : 0, link = (a, b, c) => (adj.get(a) || adj.set(a, []).get(a)).push([b, c, w]); link(m, n, L); link(n, m, e.tags.oneway === 'yes' ? L*30 : L); }
function path(a, b) { const dist = new Map([[a, 0]]), prev = new Map(), heap = [[0, a]]; while (heap.length) { let k = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[k][0]) k = i; const [d, n] = heap[k]; heap[k] = heap.at(-1); heap.pop(); if (n === b) break; if (d > dist.get(n)) continue; for (const [m, L, w] of adj.get(n) || []) { const e = d + L; if (e < (dist.get(m) ?? 1e9)) { dist.set(m, e); prev.set(m, [n, w]); heap.push([e, m]); } } } if (!dist.has(b)) return null; const o = []; let w = 0; for (let n = b; n !== undefined;) { const q = prev.get(n); o.unshift([n, q ? q[1] : o[0]?.[1] ?? 1]); n = q?.[0]; } return { c: dist.get(b), o }; }
const ts = [...r6.values()].filter(e => e.tags?.railway === 'tram_stop'), full = {}; for (const e of ts) { const n = e.tags.name.replace(/\s+/g, ' '); (full[n] ||= []).push(e.id); }
const NAMES = { Pontelungo: 'Pontelungo - Mast', 'Santa Viola': 'Santa Viola - Opificio Golinelli', Triumvirato: 'Triumvirato - Fabbri 1905', 'Stazione Borgo Panigale': 'Stazione Borgo Panigale - Teatri di Vita', Zucca: 'Zucca - Museo Ustica', 'San Donnino': 'San Donnino - Casalone', Lipparini: "Lipparini - Ca' Bura", Bentini: 'Bentini - Villa Torchi', Gorki: 'Gorki - Teatro Centofiori' };   // official long names
const RED = ['Emilio Lepido', 'Villaggio Ina', 'Ducati', 'Manuzio', 'Stazione Borgo Panigale', 'Triumvirato', 'Pontelungo', 'Santa Viola', 'Prati di Caprara', 'Ospedale Maggiore', 'Saffi', 'Porta San Felice', 'Paladozza-San Felice', 'Paladozza-Riva Reno', 'Canale di Reno-Lame', 'Ugo Bassi', 'Piazza Maggiore-San Pietro', 'Indipendenza-8 Agosto', 'Stazione Centrale', 'Giacomo Matteotti-Stazione AV', "Piazza dell'Unità", 'Zucca', 'Stalingrado', 'Aldo Moro-Regione-Fiera'];
const TRAMS = [['Rossa', 9, [[...RED, 'Repubblica', 'Piazza Spadolini', 'San Donato', 'San Donnino'], [...RED, 'Viale della Fiera-Liceo Copernico', 'Michelino-Fiera nord']]], ['Verde', 7.5, [['Mille', 'Stazione Centrale', 'Giacomo Matteotti-Stazione AV', "Piazza dell'Unità", "Ca' dei Fiori", 'Ippodromo', 'Aldini Valeriani', 'Caserme Rosse', 'Croce Coperta', 'Pinardi', 'Don Fiammelli', 'Lipparini', 'Bentini', 'Gorki', "Sant'Anna-Byron", 'Shakespeare', 'Stazione Corticella']]]];
const MAYBE = new Set(['Paladozza-San Felice', 'Paladozza-Riva Reno', 'Canale di Reno-Lame']);     // served in one direction only
const plats = [...plat.values()].filter(e => e.tags.tram === 'yes' || e.tags.railway === 'platform').map(e => e.geometry.map(pt)), used = new Set();
for (const [ref, head, list] of TRAMS) { const li = lines.push({ ref, head, veh: 4, routes: [] }) - 1;
  for (const base of list) for (const dir of [0, 1]) { const seq = dir ? [...base].reverse() : base, core = seq.filter(n => !MAYBE.has(n)); let front = full[core[0]].map(id => ({ id, c: 0, o: [[id, 1]], st: [id] }));
    for (const n of core.slice(1)) { const nx = []; for (const id of full[n]) { let b = null; for (const f of front) { const q = path(f.id, id); if (q && (!b || f.c + q.c < b.c)) b = { id, c: f.c + q.c, o: [...f.o, ...q.o.slice(1)], st: [...f.st, id] }; } if (b) nx.push(b); } if (!nx.length) { console.log('NO TRACK to', n); break; } front = nx; }
    const w = front.sort((a, b) => a.c - b.c)[0], ids = w.o.map(q => q[0]), at = ids.map(i => pos.get(i)), len = cum(at).at(-1); if (w.c > len*1.5) console.log('  note: wrong-way or yard track used', ref, dir, (w.c/len).toFixed(2));
    for (const n of MAYBE) for (const id of full[n]) if (ids.includes(id) && seq.includes(n)) w.st.push(id); w.st.sort((a, b) => ids.indexOf(a) - ids.indexOf(b)); for (let i = 1; i < ids.length; i++) used.add(ids[i-1]+'>'+ids[i]);
    let P = w.o.map(([id, e]) => [...pos.get(id), 0, 50, e]); const ext = (a, b, d) => { const L = D(a, b) || 1; return [b[0]+(b[0]-a[0])/L*d, b[1]+(b[1]-a[1])/L*d, 0, 20, b[4]]; }; P.unshift(ext(P[1], P[0], 24)); P.push(ext(P.at(-2), P.at(-1), 24));   // room for a whole tram at the first and last platform
    const p = smooth(resample(P, 2), 2, [0, 1]), S = cum(p), cen = at.length; let hit = 0; for (const q of p) { if (Math.hypot(q[0]+100, q[1]+500) < 1150) q[3] = 30; if (built(q[0], q[1])) { hit++; if (hit === 1) console.log('  in building at', q.slice(0,2).map(Math.round)); } }
    const pl = place(p, S, w.st.map(i => pos.get(i))), st = w.st.map((id, k) => { const s = pl[k], i = Math.max(1, Math.round(s/2)), R = right(p, i), q = p[i]; let side = 1, bd = 9; for (const g of plats) { const c = g.reduce((a, v) => [a[0]+v[0]/g.length, a[1]+v[1]/g.length], [0, 0]); if (Math.hypot(c[0]-q[0], c[1]-q[1]) > 45) continue; for (let j = 1; j < g.length; j++) { const e = near(q[0], q[1], g[j-1], g[j]), d = Math.hypot(e[0]-q[0], e[1]-q[1]); if (d < bd && d > .4) { bd = d; side = (e[0]-q[0])*R[0]+(e[1]-q[1])*R[1] > 0 ? 1 : -1; } } }
      const n = r6.get(id).tags.name.replace(/\s+/g, ' '), nm = NAMES[n] || n.replace(/-(?=\S)/g, ' - '); let wd = 3; while (wd > 1.4 && [-14, -7, 0, 7, 14].some(k => { const a = p[i+(k>>1)] || q; return built(a[0]+R[0]*side*(1.3+wd), a[1]+R[1]*side*(1.3+wd)); })) wd -= .2;
      return [stopFor({ x: q[0]+R[0]*side*2.9, z: q[1]+R[1]*side*2.9, yaw: Math.atan2(-R[1], R[0]), n: nameId(nm), tram: 1, shelter: 1, side, w: +wd.toFixed(1) }), s]; });
    const ri = routes.push({ line: li, to: NAMES[seq.at(-1)] || seq.at(-1).replace(/-(?=\S)/g, ' - '), loop: 0, p, S, st, lat: 1.0 }) - 1; lines[li].routes.push(ri);
    console.log('TRAM', ref, seq[0], '>', seq.at(-1), `| ${(S.at(-1)/1000).toFixed(1)} km, stops ${st.length}, sides ${st.map(s => stops[s[0]].side > 0 ? 'R' : 'L').join('')}, no wire ${(p.filter(q => !q[4]).length*2)} m, in buildings ${hit}`); } }
// rails: every piece of track once, although several routes run on it
const seenR = new Grid(6), rails = []; for (const r of routes) { if (lines[r.line].veh !== 4) continue; let cur = null; const flush = () => { if (cur && cur.length > 2) rails.push(enc(dp(cur, .04))); cur = null; };
  r.p.forEach((q, i) => { const R = right(r.p, i), dup = seenR.at(q[0], q[1]).some(s => s[4] !== r && s[2]*R[0]+s[3]*R[1] > .9 && Math.hypot(s[0]-q[0], s[1]-q[1]) < 1.3 && Math.abs((q[0]-s[0])*s[2]+(q[1]-s[1])*s[3]) < .12); if (dup) { if (cur) cur.push(q); return flush(); } if (!cur) cur = i ? [r.p[i-1]] : []; cur.push(q); seenR.add(q, q, 1.5, [q[0], q[1], ...R, r]); }); flush(); }
// depot, sidings and crossovers: drawn as rails only
const yard = tw.filter(e => e.nodes.some((n, i) => i && !used.has(e.nodes[i-1]+'>'+n) && !used.has(n+'>'+e.nodes[i-1]))).map(e => enc(dp(e.geometry.map(pt), .05)));

// ---- supports of the overhead wires: a pole beside the street, or an anchor on the facade
const segs = new Grid(8), wires = [], poles = [], poleGrid = new Grid(6);
for (const tram of [1, 0]) for (const r of routes) { const v = lines[r.line].veh; if (tram ? v !== 4 : v !== 3) continue; let cur = null, last = -99; const flush = () => { if (cur && cur.length > 3) wires.push([tram, ...enc(dp(cur, .05))]); cur = null; };
  r.p.forEach((q, i) => { const R = right(r.p, i), dup = segs.at(q[0], q[1]).some(s => s[2] === tram && Math.hypot(s[0]-q[0], s[1]-q[1]) < (tram ? .5 : 1.7) && s[3]*R[0]+s[4]*R[1] > .8 && s[5] !== r); if ((tram && !q[4]) || dup) { if (cur) cur.push(q); return flush(); }
    if (!cur) cur = i ? [r.p[i-1]] : []; cur.push(q); segs.add(q, q, 2, [q[0], q[1], tram, R[0], R[1], r]);
    if (i*2 - last < 32) return; let hit = null;
    for (const side of [1, -1]) { for (let d = 1.9; d < 12 && !hit; d += .3) { const x = q[0]+R[0]*d*side, z = q[1]+R[1]*d*side; if (built(x, z)) { const h = wallAt(x, z)[1]; if (h && h[2] > 7) hit = [1, d-.15]; break; } if (d < 8 && roadGap(x, z) > .35 && wallAt(x, z)[0] > .35 && !segs.at(x, z).some(s => Math.hypot(s[0]-x, s[1]-z) < 1.6)) hit = [0, d]; } if (hit) { hit = [hit[0], q[0], q[1], q[0]+R[0]*hit[1]*side, q[1]+R[1]*hit[1]*side]; break; } }
    if (!hit) return; last = i*2; const shared = !hit[0] && poleGrid.at(hit[3], hit[4]).find(o => Math.hypot(o[3]-hit[3], o[4]-hit[4]) < 5); if (shared) { hit[3] = shared[3]; hit[4] = shared[4]; hit[0] = 2; } else if (!hit[0]) poleGrid.add([hit[3], hit[4]], [hit[3], hit[4]], 0, hit); poles.push([hit[0], ...hit.slice(1).map(v => Math.round(v*10)), tram]); });
  flush(); }

const roomy = s => { const c = Math.cos(s.yaw), n = -Math.sin(s.yaw), fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw); return [-2, 0, 2].every(f => [.5, 1.2, 2].every(l => { const x = s.x+c*l+fx*f, z = s.z+n*l+fz*f; return !built(x, z) && wallAt(x, z)[0] > .3 && (l < 1 || roadGap(x, z) > -.8); })); };   // space for a shelter
const o = { note: 'Bus lines and stops: OpenStreetMap (ODbL), municipality of Bologna only. Tram: OpenStreetMap tracks; stop names from trambologna.it (Dec 2026, service expected in spring 2027).', names, lines,
  stops: stops.flatMap(s => [Math.round(s.x*10), Math.round(s.z*10), Math.round(s.yaw*100), s.n, s.tram | s.shelter << 1 | (s.side < 0 ? 4 : 0) | (s.tram || roomy(s) ? 8 : 0), Math.round((s.w || 0)*10)]),
  routes: routes.map(r => { const w = []; if (lines[r.line].veh === 4) { let on = 0; r.p.forEach((q, i) => { if (q[4] !== on) { w.push(i*2); on = q[4]; } }); } return { l: r.line, to: r.to, loop: r.loop, p: enc(dp(r.p, .06)), v: speeds(r.p, r.S, r.lat), st: r.st.flatMap(([i, s]) => [i, Math.round(s)]), w }; }), wires, poles: poles.flat(), rails, yard };
fs.writeFileSync(`${out}/transit.json`, JSON.stringify(o));
console.log(log.join('\n')); console.log({ KB: fs.statSync(`${out}/transit.json`).size/1024|0, lines: lines.length, routes: routes.length, stops: stops.length, tramStops: stops.filter(s => s.tram).length, poles: poles.length, wires: wires.length, yard: yard.length });
