// Every place you can walk into or visit. The map (M) and the minimap always show all of them the same way: the building
// itself tinted amber with an orange outline (no other markers). A new enterable place must be listed here, or call
// registerVisitable(ctx, { name, x, z, yaw, sub, poly, h }) from its layer (poly: its outline [[x, z], ...], h: roof height).
import { at as station, WIDTH, DEPTH, WINGS, PAVILIONS, PAV, PALACE, HOUSES } from './station-plan.js';
import { ENTRANCE } from './binari-plan.js';
import { at as coach, W as CW, D as CD } from './autostazione-plan.js';
import { GX, GZ, TOP } from './salaborsa-plan.js';
export function registerVisitable(ctx, place) { (ctx.visitable ||= []).push(place); ctx.poi?.refresh?.(); }

// fixed places, or ones whose layer publishes its own door; `named` borrows entries of the other map lists so that
// a place moved there (station levels, memorials) moves here too
export function visitable(ctx, named) {
  const out = [];
  const add = (name, x, z, yaw, sub) => out.push({ name, x, z, yaw, sub });
  if (ctx.sanpetronio) { const [x, z] = ctx.sanpetronio.at(31.93, -2.5); add('Basilica di San Petronio', x, z, undefined, 'Piazza Maggiore'); }
  if (ctx.salaborsa) out.push(ctx.salaborsa.poi);
  if (ctx.scuderia) add('La Scuderia', ctx.scuderia.door[0], ctx.scuderia.door[1], undefined, 'Piazza Verdi 2');
  { const at = (u, w) => [51.6 + u * .982 - w * .189, -73.3 + u * .189 + w * .982];      // PLACE and turn of layers/modernissimo.js
    out.push({ name: 'Cinema Modernissimo', x: 48.7, z: -66.5, sub: 'Piazza Re Enzo', poly: [at(-3.2, -7), at(3.2, -7), at(3.2, 7), at(-3.2, 7)], h: 4 }); }
  add('Palazzo Re Enzo', -13, -61.2, -Math.PI / 2, 'scale e loggia');
  add('Autostazione', 228.4, -1158.8, -1.88, 'atrio e biglietterie');
  add('Bologna Centrale', 23.9, -1323.9, -.18, 'atrio');
  out.push(...named);
  for (const s of ctx.tobacco?.shops || []) add(s.name, s.x, s.z);
  return out.concat(ctx.visitable || []);
}

// ---- the outlines to tint
const rect = (at, u0, u1, d0, d1) => [at(u0, d0), at(u1, d0), at(u1, d1), at(u0, d1)];
const within = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
function big(ctx) {
  const out = [], add = (poly, h) => out.push({ poly, h });
  if (ctx.sanpetronio) add(rect(ctx.sanpetronio.at, 0, 63.86, 0, 122), 30);
  if (ctx.salaborsa) add(rect(ctx.salaborsa.world, -GX, GX, -GZ, GZ), TOP);
  add(rect(station, 0, WIDTH, 0, DEPTH), 10); add(rect(station, WINGS.west[0], WINGS.west[1], 0, WINGS.d), WINGS.h); add(rect(station, WINGS.east[0], WINGS.east[1], 0, WINGS.d), WINGS.h);
  for (const [a, b] of PAVILIONS) add(rect(station, a, b, PAV.d0, PAV.d1), PAV.h);
  for (const q of [PALACE, ...HOUSES]) add(rect(station, q.u0, q.u1, q.d0, q.d1), q.h);
  add(rect(coach, 0, CW, 0, CD), 10.2);
  add(rect(station, ENTRANCE.u0, ENTRANCE.u1, ENTRANCE.d0, ENTRANCE.d1), 5.4);      // the AV entrance on via de' Carracci
  return out;
}
// the map's own building at (or next to) a door
function building(ctx, x, z) {
  for (const r of [0, 2, 4, 6]) for (let i = 0; i < (r ? 8 : 1); i++) { const b = ctx.geo.inBuilding(x + Math.cos(i * Math.PI / 4) * r, z + Math.sin(i * Math.PI / 4) * r); if (b) return { poly: b.p[0], h: b.h || 12 }; }
  return null;
}
let cache = [], key = '', at = 0;
export function enterable(ctx) {
  if (performance.now() - at < 1000) return cache; at = performance.now();
  const list = ctx.poi?.cats.find(c => c.always)?.list() || [], k = list.length + ':' + (ctx.tobacco?.shops.length || 0) + ':' + !!ctx.scuderia + !!ctx.salaborsa + !!ctx.sanpetronio;
  if (k === key) return cache; key = k;
  const out = big(ctx);
  if (ctx.scuderia?.rect) out.push({ poly: ctx.scuderia.rect, h: 0 });
  for (const s of ctx.tobacco?.shops || []) if (s.rect) out.push({ poly: s.rect, h: 0 });
  for (const p of list) {
    if (p.below || p.noOutline || p === ctx.salaborsa?.poi || out.some(o => within(p.x, p.z, o.poly))) continue;
    if (p.poly) { out.push({ poly: p.poly, h: p.h || 0 }); continue; }
    if (ctx.tobacco?.shops.some(s => s.x === p.x && s.z === p.z) || p.name === 'La Scuderia') continue;
    out.push(building(ctx, p.x, p.z) || { poly: rect((a, b) => [a, b], p.x - 4, p.x + 4, p.z - 4, p.z + 4), h: 0 });
  }
  for (const o of out) { o.y = o.poly.map(q => (ctx.geo.height?.(q[0], q[1]) ?? 0) + o.h + .3); }
  return cache = out;
}
