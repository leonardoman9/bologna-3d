// The tracks round Bologna Centrale on their real course (data/rail.json): ballast, sleepers, rails, point machines,
// and overhead the contact wire with its masts and gantries. Drawn in lengths of track, one mesh each, so that only
// what is in view is drawn; sleepers and wires only near.
import * as THREE from 'three';
import { Shape } from './trains.js';
import { at, local } from './station-plan.js';
import { joinGaps } from './rail-graph.js';

const ZONE = 160, WIRE = 5.55, GAUGE = .75;

export async function railNet(ctx, root, material) {
  let data = await ctx.json('rail').catch(() => null); if (!data) return { update() {} };
  data = { ...data, ways: joinGaps(data.ways) };
  const zones = new Map();
  const zone = (x, z) => { const k = Math.floor(x / ZONE) * 4096 + Math.floor(z / ZONE); let q = zones.get(k);
    if (!q) zones.set(k, q = { bed: new Shape(), tie: new Shape(), wire: [], x: (Math.floor(x / ZONE) + .5) * ZONE, z: (Math.floor(z / ZONE) + .5) * ZONE }); return q; };
  const BALLAST = '#6d655c', RAIL = '#8d8076', TOP = '#c9c4bc', TIE = '#98938a', STEEL = '#70767c', BOX = '#5a5f66';
  const quad = (S, a, b, c, d, color) => S.quad(a, b, c, d, color);
  // the pieces, at most 6 m each so that they follow the ground; heights are over the ground (the terrain lifts them)
  const pieces = [];
  for (const way of data.ways) for (let i = 1; i < way.length; i++) {
    const a = way[i - 1], b = way[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .01) continue;
    const n = Math.ceil(l / 6), tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
    for (let k = 0; k < n; k++) pieces.push({ x: a[0] + tx * l * k / n, z: a[1] + tz * l * k / n, tx, tz, l: l / n, at: k * l / n });
  }
  let ties = 0;
  for (const s of pieces) {
    const q = zone(s.x, s.z), nx = -s.tz, nz = s.tx;
    const P = (t, w, y) => [s.x + s.tx * t + nx * w, y, s.z + s.tz * t + nz * w];
    // ballast: a flat crown and two shoulders; neighbouring tracks overlap, so each piece keeps its own hair of height
    const y = .016 + (Math.abs(Math.round(s.x * 7 + s.z * 13)) % 5) * .0012;
    quad(q.bed, P(-.05, -1.55, y), P(s.l + .05, -1.55, y), P(s.l + .05, 1.55, y), P(-.05, 1.55, y), BALLAST);
    for (const e of [-1, 1]) quad(q.bed, P(0, e * 1.55, y), P(s.l, e * 1.55, y), P(s.l, e * 2.15, .004), P(0, e * 2.15, .004), BALLAST);
    for (const g of [-GAUGE, GAUGE]) {
      quad(q.bed, P(0, g - .035, .17), P(s.l, g - .035, .17), P(s.l, g + .035, .17), P(0, g + .035, .17), TOP);
      for (const e of [-.035, .035]) quad(q.bed, P(0, g + e, .06), P(s.l, g + e, .06), P(s.l, g + e, .17), P(0, g + e, .17), RAIL);
    }
    for (let t = (.65 - s.at % .65) % .65; t < s.l; t += .65, ties++) quad(q.tie, P(t, -1.25, .058), P(t + .25, -1.25, .058), P(t + .25, 1.25, .058), P(t, 1.25, .058), TIE);
    q.wire.push(...P(0, 0, WIRE), ...P(s.l, 0, WIRE), ...P(0, 0, WIRE + .9), ...P(s.l, 0, WIRE + .9), ...P(0, 0, WIRE), ...P(0, 0, WIRE + .9));
  }
  // point machines: where the way parts (three or more lengths of track meet)
  const joints = new Map(); for (const way of data.ways) way.forEach((p, i) => { const k = p.join(), j = joints.get(k) || { p, n: 0, dir: null }; j.n += i === 0 || i === way.length - 1 ? 1 : 2; j.dir ||= way[i + 1] ? [way[i + 1][0] - p[0], way[i + 1][1] - p[1]] : [p[0] - way[i - 1][0], p[1] - way[i - 1][1]]; joints.set(k, j); });
  for (const { p, n, dir } of joints.values()) if (n >= 3) { const l = Math.hypot(...dir) || 1, x = p[0] - dir[1] / l * 1.85, z = p[1] + dir[0] / l * 1.85; zone(x, z).bed.box(x - .35, x + .35, 0, .28, z - .22, z + .22, BOX); }

  // masts and gantries of the overhead line, out beyond the platforms: across the tracks every 55 m along the station
  const across = u => { const list = []; for (const way of data.ways) for (let i = 1; i < way.length; i++) { const a = local(...way[i - 1]), b = local(...way[i]); if ((a[0] - u) * (b[0] - u) <= 0 && a[0] !== b[0]) list.push(a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])); } return list.sort((p, q) => p - q); };
  const posts = [];
  for (let u = -870; u <= 870; u += 55) {
    if (u > -250 && u < 320) continue;                                      // by the platforms the canopies carry the wire
    const ds = across(u); if (!ds.length) continue;
    const groups = [[ds[0], ds[0]]]; for (const d of ds.slice(1)) { const g = groups[groups.length - 1]; if (d - g[1] < 9 && d - g[0] < 34) g[1] = d; else groups.push([d, d]); }
    for (const [a, b] of groups) {
      const one = b - a < 3, ends = one ? [a - 2.6] : [a - 2.6, b + 2.6];
      for (const d of ends) { if (ds.some(e => Math.abs(e - d) < 2.1)) continue; const [x, z] = at(u, d); zone(x, z).bed.box(x - .14, x + .14, 0, WIRE + 1.7, z - .14, z + .14, STEEL); posts.push([x, z]); }
      const [x0, z0] = at(u, one ? a - 2.6 : a - 2.6), [x1, z1] = at(u, one ? a + .4 : b + 2.6), q = zone(x0, z0), h = WIRE + 1.5;
      quad(q.bed, [x0, h, z0], [x1, h, z1], [x1, h + .22, z1], [x0, h + .22, z0], STEEL);
      for (const d of ds) if (d >= a && d <= b) { const [x, z] = at(u, d); q.wire.push(x, h, z, x, WIRE, z); }
    }
  }
  for (const [x, z] of posts) ctx.geo.addWall([x - .2, z], [x + .2, z]);

  const line = new THREE.LineBasicMaterial({ color: '#3b3f44' }), made = [];
  for (const q of zones.values()) {
    const mesh = S => { const m = new THREE.Mesh(S.geometry(0), material); m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); return m; };
    const e = { x: q.x, z: q.z, bed: mesh(q.bed), tie: mesh(q.tie), wire: null };
    if (q.wire.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.wire, 3)); g.computeBoundingSphere(); e.wire = new THREE.LineSegments(g, line); e.wire.matrixAutoUpdate = false; root.add(e.wire); }
    made.push(e);
  }
  return {
    stats: { pieces: pieces.length, ties, zones: made.length, posts: posts.length },
    update(p) { for (const e of made) { const d = Math.hypot(e.x - p.x, e.z - p.z); e.bed.visible = d < 1500; e.tie.visible = d < 260; if (e.wire) e.wire.visible = d < 380; } },
  };
}
