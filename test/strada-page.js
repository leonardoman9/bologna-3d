// Runs inside the game (test/strada.mjs, or from tools/vivo.mjs): poles, signs, stops and lamps standing in the
// carriageway, over the whole city. "In" means more than MARGIN metres inside the edge of a street cars drive on.
import { CAR, HIDDEN } from '../lib/roadgraph.js';
const MARGIN = .25;
export default async function (b) {
  const G = b.traffic.graph, S = b.traffic.signals, out = [];
  for (const k of G.exists) G.load(k);
  await Promise.all([...G.files.values()]); await Promise.all([...b.tiles.exists].map(k => b.tiles.load(k)));
  const near = [];
  const depth = (x, z) => { let d = 0; for (const e of G.near(x, z, 14, near)) { if (!(e.flags & CAR) || e.flags & HIDDEN) continue; const p = e.p; for (let i = 2; i < p.length; i += 2) { const ax = p[i-2], az = p[i-1], dx = p[i]-ax, dz = p[i+1]-az, u = Math.max(0, Math.min(1, ((x-ax)*dx + (z-az)*dz) / (dx*dx + dz*dz || 1))); d = Math.max(d, e.w/2 - Math.hypot(x-ax-u*dx, z-az-u*dz)); } } return d; };
  const count = {}, check = (kind, x, z) => { count[kind] ||= { all: 0, road: 0 }; count[kind].all++; const d = depth(x, z); if (d > MARGIN) { count[kind].road++; out.push({ kind, at: [+x.toFixed(1), +z.toFixed(1)], in: +d.toFixed(1) }); } };
  const seen = [];
  for (const e of G.edges.values()) { if (e.flags & HIDDEN) continue; for (const s of e.sig) { const q = S.spot(e, s); if (seen.some(o => (o[0]-q.sx)**2 + (o[1]-q.sz)**2 < 64 && o[2]*q.dx + o[3]*q.dz > .7)) continue; seen.push([q.sx, q.sz, q.dx, q.dz]); check('semaforo', q.x, q.z); } }
  const walks = [];
  for (const p of G.pedX) for (const q of S.walkSpots(p)) if (q && !walks.some(o => (o[0]-q[0])**2 + (o[1]-q[1])**2 < 9)) { walks.push(q); check('semaforo pedonale', q[0], q[1]); }
  const lamps = (await b.json('lamps')).lamps;
  for (let i = 0; i < lamps.length; i += 7) { const t = lamps[i] & 7; if (t === 0 || t > 2) check('lampione', lamps[i+1]/10, lamps[i+2]/10); }
  const done = new Set();
  for (const l of b.geo.posts.m.values()) for (const p of l) { if (done.has(p) || p.off) continue; done.add(p); if (p.wireHit) check('palo del filobus', p.x, p.z); else if (p.stopHit) check(p.stopHit.stop?.tram ? 'fermata del tram (isola)' : 'fermata', p.x, p.z); }
  const P = new Set(['sign', 'post', 'bin', 'bench', 'rack', 'recycle', 'poster', 'kiosk', 'planter', 'table', 'chair', 'parasol', 'menu', 'fountain', 'stall']);
  for (const f of new Set([...G.exists])) { let d; try { d = await b.json('props/' + f); } catch { continue; } for (const [k, v] of Object.entries(d)) { const [i, j] = k.split(',').map(Number); for (const [type, a] of Object.entries(v.p || {})) if (P.has(type)) for (let n = 0; n < a.length; n += 4) check('arredo ' + type, i*500 + a[n]/100, j*500 + a[n+1]/100); } }
  return { count, out };
}
