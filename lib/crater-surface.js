// What a crater is dug through, for its colours: river cobbles, asphalt, slabs, the pink granite of the Crescentone,
// lawn or gravel. The colours are the linear ones of the ground shaders (layers/streets.js), so the broken paving
// matches what is around it. Read from the streets and areas of the map; asked only when a crater is made.
import * as THREE from 'three';
import { inPoly } from './geo.js';
import { ZONES } from './crater-ground.js';

const c = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const pal = (top, sub, soft = false) => ({ top: c(...top), sub: c(...sub), soft });
export const PALETTE = {
  asphalt: pal([.128, .126, .125], [.22, .19, .145]),
  stone: pal([.36, .32, .27], [.35, .29, .195]),
  pavement: pal([.31, .295, .265], [.34, .28, .19]),
  cobble: pal([.29, .255, .215], [.3, .24, .16]),
  granite: pal([.37, .28, .24], [.36, .3, .2]),
  grass: pal([.11, .165, .042], [.17, .105, .048], true),
  gravel: pal([.33, .29, .22], [.25, .18, .1], true),
};
const WIDTH = { motorway: 13, trunk: 11, primary: 9.5, secondary: 9, tertiary: 8.5, unclassified: 6, residential: 6, living_street: 5.5, pedestrian: 7, busway: 5, service: 4, track: 2.6, footway: 2.2, steps: 2.4, cycleway: 2, path: 1.5 };
const FOOT = new Set(['footway', 'path', 'steps', 'cycleway', 'track', 'bridleway']);
const LOOSE = /gravel|ground|dirt|compacted|unpaved|grass|earth|sand/, STONY = /sett|paving|cobble|stone/;
const LAND = { 1: PALETTE.asphalt, 3: PALETTE.grass, 4: PALETTE.stone, 6: PALETTE.pavement, 8: PALETTE.grass, 11: PALETTE.gravel };

export function createSurfaces(ctx) {
  let land = [];
  ctx.json?.('land')?.then(all => { land = all.filter(l => !l.w && LAND[l.k]).map(l => ({ p: l.p, k: l.k, box: box(l.p[0]) })); }).catch(() => {});
  const box = r => { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (const [x, z] of r) { if (x < a) a = x; if (x > d) d = x; if (z < b) b = z; if (z > e) e = z; } return [a, b, d, e]; };
  const roads = [], areas = [], greens = [];
  const touches = (B, x0, z0, x1, z1) => B[0] <= x1 && B[2] >= x0 && B[1] <= z1 && B[3] >= z0;
  const within = (x, z, a) => x >= a.box[0] && x <= a.box[2] && z >= a.box[1] && z <= a.box[3] && inPoly(x, z, a.p);
  // what lies in a rectangle: every later at() inside it looks only at these
  function gather(x0, z0, x1, z1) {
    roads.length = areas.length = greens.length = 0;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, reach = Math.hypot(x1 - x0, z1 - z0) / 2 + 10;
    for (const q of ctx.geo.roads?._near?.(mx, mz, reach) || []) if (q.s && !q.s.br && !q.s.cov && !roads.includes(q)) roads.push(q);
    for (const t of ctx.tiles?.subs?.values() || []) for (const a of t.a || []) { if (a.k !== 'square' && a.k !== 'pedestrian') continue; const B = a.box ||= box(a.p[0]); if (touches(B, x0, z0, x1, z1)) areas.push(a); }
    for (const l of land) if (touches(l.box, x0, z0, x1, z1)) greens.push(l);
  }
  // order as they are painted: the carriageway over the squares, those over the pavements and the land
  function at(x, z) {
    for (const q of ZONES) if (q.has(x, z)) return PALETTE[q.kind] || PALETTE.stone;
    let side = false, path = null;
    for (const q of roads) {
      const [ax, az] = q.a, dx = q.b[0] - ax, dz = q.b[1] - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * u, z - az - dz * u), s = q.s, half = Math.min(s.w || WIDTH[s.k] || 4, 16) / 2, foot = FOOT.has(s.k);
      if (d <= half) {
        if (foot) { path = LOOSE.test(s.s || '') || s.k === 'track' || s.k === 'path' ? PALETTE.gravel : s.s === 'asphalt' ? PALETTE.asphalt : PALETTE.pavement; continue; }
        return s.k === 'pedestrian' || STONY.test(s.s || '') ? PALETTE.cobble : LOOSE.test(s.s || '') ? PALETTE.gravel : PALETTE.asphalt;
      }
      if (!foot && d <= half + 2.2) side = true;
    }
    for (const a of areas) if (within(x, z, a)) return PALETTE.stone;
    if (path) return path;
    for (const l of greens) if (within(x, z, l)) return LAND[l.k];
    return side ? PALETTE.pavement : PALETTE.stone;
  }
  return { gather, at };
}
