// node tools/patch-kerbs.mjs — after build-transit and build-lamps: what stands in the carriageway (bus poles and shelters,
// street lamps, benches and bins) goes back past the kerb, by the shortest way that stays out of the houses. Running it
// twice changes nothing. Traffic lights are placed at load (lib/signals.js).
import fs from 'node:fs';
const root = new URL('..', import.meta.url), read = f => JSON.parse(fs.readFileSync(new URL(f, root))), write = (f, d) => fs.writeFileSync(new URL(f, root), JSON.stringify(d));
const CAR = 1, HIDDEN = 8, C = 32, IN = .2;
const grid = () => { const m = new Map(); return { add(x0, z0, x1, z1, v) { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = i + ',' + j; (m.get(k) || m.set(k, []).get(k)).push(v); } }, at: (x, z) => m.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || [] }; };
const roads = grid(), houses = grid(), seen = new Set();
for (const f of fs.readdirSync(new URL('data/graph/', root))) { const d = read('data/graph/' + f); for (const e of d.e || []) { const [id, , , , flags, , , , w, , , , , p] = e; if (seen.has(id) || !(flags & CAR) || flags & HIDDEN) continue; seen.add(id);
  for (let i = 2; i < p.length; i += 2) { const s = [p[i-2] / 10, p[i-1] / 10, p[i] / 10, p[i+1] / 10, w / 20]; roads.add(Math.min(s[0], s[2]) - s[4], Math.min(s[1], s[3]) - s[4], Math.max(s[0], s[2]) + s[4], Math.max(s[1], s[3]) + s[4], s); } } }
for (const f of fs.readdirSync(new URL('data/t/', root))) for (const t of Object.values(read('data/t/' + f))) for (const b of t.b) { if (b.k === 'roof') continue; for (const r of b.gf ? b.gf.g : [b.p]) { const rings = b.gf ? r : r, x = rings[0].map(q => q[0]), z = rings[0].map(q => q[1]); houses.add(Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z), rings); } }
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const built = (x, z) => houses.at(x, z).some(r => inside(x, z, r[0]) && !r.slice(1).some(h => inside(x, z, h)));
const depth = (x, z) => { let d = 0; for (const [ax, az, bx, bz, h] of roads.at(x, z)) { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.max(d, h - Math.hypot(x - ax - u * dx, z - az - u * dz)); } return d; };
// the shortest shift that takes every point off the road, or null; `dirs` are tried in order at each distance
function shift(points, reach, dirs) {
  if (points.every(q => depth(...q) <= IN)) return null;
  for (let d = .2; d <= reach; d += .2) for (const [ux, uz] of dirs) if (points.every(([x, z]) => depth(x + ux * d, z + uz * d) <= IN - .08 && !built(x + ux * d, z + uz * d))) return [ux * d, uz * d];
  return false;
}
const ROUND = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
const count = {}, tally = (k, v) => { const c = count[k] ||= { moved: 0, stuck: 0 }; if (v) c.moved++; else if (v === false) c.stuck++; };
{ const d = read('data/transit.json'), s = d.stops;
  for (let i = 0; i < s.length; i += 6) { const f = s[i+4]; if (f & 1) continue; const x = s[i] / 10, z = s[i+1] / 10, yaw = s[i+2] / 100, c = Math.cos(yaw), n = Math.sin(yaw), at = (lx, lz) => [x + c * lx + n * lz, z - n * lx + c * lz];
    const pts = [at(.27, -2.9)]; if (f >> 3 & 1 && f >> 1 & 1) for (const lx of [.75, 1.85]) for (const lz of [-1.8, 1.8]) pts.push(at(lx, lz));
    const m = shift(pts, 7, [[c, -n], ...ROUND]); tally('fermate', m); if (m) { s[i] = Math.round((x + m[0]) * 10); s[i+1] = Math.round((z + m[1]) * 10); } }
  write('data/transit.json', d); }
{ const d = read('data/lamps.json'), L = d.lamps;
  for (let i = 0; i < L.length; i += 7) { const t = L[i] & 7; if (t !== 0 && t <= 2) continue; const x = L[i+1] / 10, z = L[i+2] / 10, m = shift([[x, z]], 6, ROUND); tally('lampioni', m); if (m) { L[i+1] = Math.round((x + m[0]) * 10); L[i+2] = Math.round((z + m[1]) * 10); } }
  write('data/lamps.json', d); }
for (const f of fs.readdirSync(new URL('data/props/', root))) { if (f === 'species.json') continue; const d = read('data/props/' + f); let changed = false;
  for (const [k, v] of Object.entries(d)) { const [i, j] = k.split(',').map(Number); for (const type of ['bench', 'bin']) { const a = v.p?.[type]; if (!a) continue; for (let n = 0; n < a.length; n += 4) { const x = i * 500 + a[n] / 100, z = j * 500 + a[n+1] / 100, m = shift([[x, z]], 5, ROUND); tally(type, m); if (m) { a[n] += Math.round(m[0] * 100); a[n+1] += Math.round(m[1] * 100); changed = true; } } } }
  if (changed) write('data/props/' + f, d); }
console.table(count);
