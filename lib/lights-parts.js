import * as THREE from 'three';
// The shapes, in metres. Local -z is the way the arm points. Posts stand on y = 0, the others hang around y = 0 (the bulb).
const IRON = [.045, .05, .05], STEEL = [.16, .165, .165], LAMP = [.8, .74, .62];
function merge(list) {
  const pos = [], nor = [], col = [], glow = [], idx = [];
  for (const [g, c, e = 0] of list) { const o = pos.length / 3, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(...c); glow.push(e); }
    if (g.index) for (const i of g.index.array) idx.push(o + i); else for (let i = 0; i < p.count; i++) idx.push(o + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1)); g.setIndex(idx); return g;
}
const tube = (r0, r1, a, b, n = 6) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); return new THREE.CylinderGeometry(r1, r0, L, n, 1).translate(0, L / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z); };
const v = (x, y, z) => new THREE.Vector3(x, y, z), box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), cone = (r0, r1, h, y, n = 8, z = 0) => new THREE.CylinderGeometry(r1, r0, h, n, 1).translate(0, y, z);
const lantern = (y, z) => [[cone(.10, .17, .34, y, 6, z), LAMP, 1], [cone(.21, .04, .16, y + .25, 6, z), IRON], [cone(.09, .11, .05, y - .19, 6, z), IRON], [cone(.03, .0, .1, y + .37, 6, z), IRON]];
const arm = (H, s) => [[tube(.05, .045, v(0, H - 1.1, 0), v(0, H - .25, -.35 * s)), STEEL], [tube(.045, .035, v(0, H - .25, -.35 * s), v(0, H + .08, -1.2 * s)), STEEL], [box(.26, .09, .74, 0, H + .1, -1.6 * s), STEEL], [box(.19, .03, .5, 0, H + .045, -1.66 * s), LAMP, 1]];
export function mergeParts() {
  const post = H => [[cone(.13, .1, .9, .45), STEEL], [cone(.085, .055, H - 1.6, .8 + (H - 1.6) / 2), STEEL]];
  return {
    height: [8, 1, 1, 4.2, 8, 12],
    shapes: [
      merge([...post(8), ...arm(8, 1)]),
      merge([[box(.12, .34, .04, 0, .12, 0), IRON], [tube(.022, .018, v(0, .02, 0), v(0, .42, -.3)), IRON], [tube(.018, .016, v(0, .42, -.3), v(0, .42, -.62)), IRON], [tube(.014, .014, v(0, .24, 0), v(0, .42, -.4)), IRON], ...lantern(0, -.62)]),
      merge([[cone(.27, .07, .2, .12, 10), STEEL], [cone(.2, .24, .07, -.01, 10), LAMP, 1], [cone(.03, .03, .12, .26, 5), IRON]]),
      merge([[cone(.14, .08, .5, .25), IRON], [cone(.06, .045, 3.4, 2.1), IRON], [cone(.09, .09, .06, .55), IRON], [cone(.05, .09, .1, 3.88), IRON], ...lantern(4.2, 0)]),
      merge([...post(8), ...arm(8, 1), ...arm(8, -1)]),
      // the tall mast with a flat disc on top (piazza delle Medaglie d'Oro)
      merge([[cone(.19, .15, .9, .45), STEEL], [cone(.14, .08, 10.9, 6.3), STEEL], [cone(.5, .8, .16, 11.82, 18), STEEL], [cone(.8, .72, .14, 11.97, 18), STEEL], [cone(.56, .56, .04, 11.72, 18), LAMP, 1]]),
    ],
    wire: merge([[box(.022, .022, 1, 0, 0, -.5), IRON]]),
  };
}
