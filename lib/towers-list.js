// The towers a bazooka can bring down: every building of the map with k === 'tower', with the shape each one is really
// drawn in (some taper and lean, some are drawn on a plan of their own). Coordinates are flat (y above the local ground).
import * as P from './asinelli-plan.js';
import { isProtected } from './protected.js';
import { inPoly } from './geo.js';

const square = (x, z, half, yaw) => { const c = Math.cos(yaw), s = -Math.sin(yaw); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => [x + u * half * c - w * half * s, z + u * half * s + w * half * c]); };
// name (as in "La torre ... sta crollando"), drawn top, and what differs from the mapped footprint
const SPECIAL = {
  46965352: { name: 'la Torre degli Asinelli', H: 97.2, need: 10, base: 13, top: 30, margin: .9, ring: y => { const h = y < P.ROC ? P.RH : y > P.TOP - 1 ? 4.4 : P.outer(y) + .05; return [[-h, h], [h, h], [h, -h], [-h, -h]].map(q => P.world(q[0], q[1], y)); }, lean: [-1, .0] },
  46965353: { name: 'la Torre Garisenda', H: 48, lean: [.707, .707], taper: (c, r) => y => { const k = 1 - .1 * Math.min(y, 48) / 48, d = 2.27 * Math.min(y, 48) / 48; return r.map(p => [c[0] + (p[0] - c[0]) * k + d, c[1] + (p[1] - c[1]) * k + d]); } },
  148875235: { name: 'il campanile di San Francesco', H: 50, quad: square(-570.9, -73.2, 2.85, -.278) },
  148875489: { name: 'il campanile minore di San Francesco', H: 33, quad: square(-567.4, -86.3, 1.55, -.278) },
  149647561: { name: 'il campanile dei Servi', H: 40, quad: [[784.4, 264.4], [787.3, 258.6], [791.2, 260.7], [788.3, 266.4]] },
  149026744: { name: 'il campanile di via Zamboni' },
  149041036: { name: 'la Torre dei Lambertini' },
  149041210: { name: 'la Torre Galluzzi' },
  149211222: { name: 'la Torre Scappi' },
  149211227: { name: 'il campanile di San Pietro', H: 70 },
  149211251: { name: 'la Torre Prendiparte' },
  149211257: { name: 'la Torre Azzoguidi' },
  149478699: { name: 'il campanile di San Domenico' },
  954540942: { name: 'il campanile di San Petronio', H: 66 },
  1173957347: { name: 'la Torre dell’Arengo', H: 47 },
};

export function towerList(ctx) {
  const out = [], all = ctx.data.buildings;
  for (const b of all) {
    if (b.k !== 'tower' || b.id === 149041465) continue;      // the clock tower stands on Palazzo d'Accursio, over the Sacrario: it stays
    const o = SPECIAL[b.id] || {}, quad = o.quad || b.p[0];
    const c = [quad.reduce((s, q) => s + q[0], 0) / quad.length, quad.reduce((s, q) => s + q[1], 0) / quad.length];
    if (isProtected(c[0], c[1], 6)) continue;      // (places of remembrance and what stands by them stay)
    const H = o.H || b.h, ring = o.ring || (o.taper ? o.taper(c, quad) : () => quad), margin = o.margin ?? 1.15;
    // the map may describe one tower with several outlines (the Asinelli: its rocchetta and its shaft)
    const parts = [b, ...all.filter(q => q !== b && q.k !== 'roof' && q.h > H * .6 && inPoly(q.p[0].reduce((s, p) => s + p[0], 0) / q.p[0].length, q.p[0].reduce((s, p) => s + p[1], 0) / q.p[0].length, b.p))];
    // what a stump must stay above: the houses built against the tower
    let base = o.base || 7;
    for (const q of all) if (!parts.includes(q) && q.k !== 'roof' && q.h > 3) {
      const near = (p, r) => p.some(v => inPoly(v[0], v[1], [r]) || r.some((a, i) => { const e = r[(i + 1) % r.length], dx = e[0] - a[0], dz = e[1] - a[1], u = Math.max(0, Math.min(1, ((v[0] - a[0]) * dx + (v[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(v[0] - a[0] - dx * u, v[1] - a[1] - dz * u) < 1.5; }));
      if (Math.hypot(q.p[0][0][0] - c[0], q.p[0][0][1] - c[1]) < 120 && (near(quad, q.p[0]) || near(q.p[0], quad))) base = Math.max(base, q.h + (q.k === 'church' ? 8 : 4));
    }
    base = Math.min(base, H * .65);
    const x0 = [], z0 = [];
    for (let y = 0; y <= H; y += H / 8) for (const p of ring(y)) { x0.push(p[0]); z0.push(p[1]); }
    out.push({ id: b.id, b, parts, name: o.name || 'una torre', H, ring, margin, base, top: Math.max(base, o.top ?? H * .35), need: o.need || Math.max(3, Math.round(H / 10)), x: c[0], z: c[1], lean: o.lean || null,
      box: [Math.min(...x0) - 4, Math.min(...z0) - 4, Math.max(...x0) + 4, Math.max(...z0) + 4], width: Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]) || 6 });
  }
  return out;
}
// how far (x, z) is outside a ring (negative: inside), and the way out of the nearest face
const E = { d: 0, nx: 0, nz: 0, x: 0, z: 0, i: 0, u: 0 };
export function edge(r, x, z) {
  let best = 1e9, inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], b = r[i];
    if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), px = a[0] + dx * u, pz = a[1] + dz * u, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; E.x = px; E.z = pz; E.i = j; E.u = u; }
  }
  E.d = inside ? -best : best; const l = best || 1, s = inside ? -1 : 1; E.nx = (x - E.x) / l * s; E.nz = (z - E.z) / l * s; return E;
}
