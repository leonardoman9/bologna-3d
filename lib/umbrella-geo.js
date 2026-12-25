import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
// The umbrella held over walkers in the rain and dropped when they are knocked down: eight curved panels with a
// scalloped edge, ribs, a metal tip, a shaft and a crooked wooden handle. The canopy is white (lighter and darker in
// turn), so that each umbrella takes its own colour; its rim is at y = 0, the handle hangs below.
export const UMBRELLA_COLORS = ['#1c1f26', '#1c1f26', '#1c1f26', '#27364f', '#7a2a2a', '#2f4a3a', '#6b6f78', '#b3541e', '#c8a62c', '#a63a5b', '#2a6d8f'];
export const umbrellaColor = seed => Math.floor(((seed * 131.7) % 1) * UMBRELLA_COLORS.length);
const R = .54, H = .23, GORES = 8, ACROSS = 6, OUT = 7, BEND = 1.3;

function paint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
// a point of the canopy: `t` from the top (0) to the rim (1), `u` across one panel (0 and 1 are on the ribs)
function at(i, u, t, drop = 0) {
  const a = (i + u) / GORES * Math.PI * 2, sag = Math.sin(Math.PI * u), r = R * Math.sin(t * BEND) / Math.sin(BEND) * (1 - .05 * sag * t);
  const y = H * (Math.cos(t * BEND) - Math.cos(BEND)) / (1 - Math.cos(BEND)) + .045 * sag * t ** 4 - drop;
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
}
const tube = (points, radius, hex, sides = 5) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(2, points.length * 2), radius, sides), hex);

export function umbrellaGeometry() {
  const parts = [];
  for (let i = 0; i < GORES; i++) {
    const pos = [];
    for (let k = 0; k < OUT; k++) for (let j = 0; j < ACROSS; j++) {
      const q = (u, t) => at(i, u / ACROSS, t / OUT), a = q(j, k), b = q(j + 1, k), c = q(j + 1, k + 1), d = q(j, k + 1);
      for (const p of k ? [a, b, c, a, c, d] : [a, c, d]) pos.push(p.x, p.y, p.z);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    parts.push(paint(g, i % 2 ? '#ffffff' : '#d4d4d4'));
    const rib = []; for (let k = 0; k <= 5; k++) rib.push(at(i, 0, k / 5, .006));
    parts.push(tube(rib, .004, '#5a5a5a', 3));
    const end = at(i, 0, 1, .004), tip = new THREE.SphereGeometry(.011, 5, 4); tip.translate(end.x, end.y, end.z); parts.push(paint(tip, '#c9ccd2'));
  }
  const spike = new THREE.CylinderGeometry(.003, .012, .09, 8); spike.translate(0, H + .04, 0); parts.push(paint(spike, '#c9ccd2'));
  const shaft = new THREE.CylinderGeometry(.008, .008, H + .74, 8); shaft.translate(0, (H - .74) / 2, 0); parts.push(paint(shaft, '#8d9096'));
  const grip = [[0, -.72], [0, -.8], [0, -.84], [.018, -.875], [.052, -.883], [.082, -.862], [.088, -.826]].map(([x, y]) => new THREE.Vector3(x, y, 0));
  parts.push(tube(grip, .019, '#7a4a26', 8));
  return mergeGeometries(parts);
}
