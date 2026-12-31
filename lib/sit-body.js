// What one sees of oneself when sitting: legs under the table and two arms resting on it (or on the thighs), or holding
// the newspaper. Built in the world at the seat, so that turning one's head does not drag the body round.
import * as THREE from 'three';
import { SKIN, CUFF, CLOTH, JEANS, SHOE, skinMaterial, sleeveMaterial } from './fp-material.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export function makeSitBody(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const mat = (color, roughness = .85) => { const m = new THREE.MeshStandardMaterial({ color, roughness, emissive: color, emissiveIntensity: .16 }); m.userData.noTerrain = true; return m; };
  const skin = skinMaterial({ color: SKIN }), cloth = sleeveMaterial(CLOTH), cuff = sleeveMaterial(CUFF), jeans = sleeveMaterial(JEANS), shoe = sleeveMaterial(SHOE), paper = mat('#e9e4d6', 1);
  paper.side = THREE.DoubleSide;
  const add = (parent, geo, m, pos, quat) => { const o = new THREE.Mesh(geo, m); o.position.copy(pos); if (quat) o.quaternion.copy(quat); o.renderOrder = 960; o.frustumCulled = false; parent.add(o); return o; };
  const link = (g, a, b, r0, r1, m) => { const d = b.clone().sub(a), len = d.length(); add(g, new THREE.CylinderGeometry(r1, r0, len, 14), m, a.clone().lerp(b, .5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); add(g, new THREE.SphereGeometry(r1, 12, 9), m, b); };
  const ball = (g, p, r, m, sx = 1, sy = 1, sz = 1) => { add(g, new THREE.SphereGeometry(r, 14, 10), m, p).scale.set(sx, sy, sz); };
  // a relaxed hand from the wrist, fingers along `dir`; s: -1 left, 1 right
  function hand(g, wrist, s, dir) {
    const f = dir.clone().normalize(), side = f.clone().cross(UP).normalize(), palm = wrist.clone().addScaledVector(f, .045);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), f);
    add(g, new THREE.SphereGeometry(.042, 14, 10), skin, palm, q).scale.set(.98, .46, 1.18);
    for (let i = 0; i < 4; i++) { const k = (i - 1.5) * .019, a = palm.clone().addScaledVector(side, k).addScaledVector(f, .033), b = a.clone().addScaledVector(f, .032 - Math.abs(k) * .25).add(V(0, -.004, 0)), c = b.clone().addScaledVector(f, .022).add(V(0, -.012, 0));
      link(g, a, b, .0098, .009, skin); link(g, b, c, .009, .0078, skin); }
    const t = palm.clone().addScaledVector(side, -s * .034), u = t.clone().addScaledVector(side, -s * .02).addScaledVector(f, .032);
    link(g, t, u, .013, .0095, skin);
  }
  function arm(g, s, shoulder, elbow, wrist, dir) {
    link(g, shoulder, elbow, .052, .042, cloth); link(g, elbow, wrist.clone().lerp(elbow, .14), .042, .031, cloth);
    link(g, wrist.clone().lerp(elbow, .18), wrist.clone().lerp(elbow, .06), .034, .033, cuff); link(g, wrist.clone().lerp(elbow, .07), wrist, .026, .027, skin);
    hand(g, wrist, s, dir);
  }
  const clear = g => { g.traverse(o => o.geometry?.dispose()); g.clear(); };
  const legs = new THREE.Group(), left = new THREE.Group(), right = new THREE.Group(), read = new THREE.Group(); root.add(legs, left, right, read);

  // h: seat height, eye: camera height, table: { d (distance to its middle), top } or null, all above the floor
  function build(h, eye, table) {
    for (const g of [legs, left, right, read]) clear(g);
    const stool = h > .65;
    for (const s of [-1, 1]) {
      const hip = V(s * .1, h + .075, .03), knee = V(s * .14, stool ? h - .08 : h + .085, -.37), ankle = V(s * .15, stool ? .3 : .1, stool ? -.36 : -.41);
      link(legs, hip, knee, .088, .062, jeans); link(legs, knee, ankle, .058, .045, jeans);
      ball(legs, ankle.clone().add(V(0, -.045, -.06)), .058, shoe, .95, .7, 1.9);
      const g = s < 0 ? left : right, shoulder = V(s * .22, eye - .27, .1);
      if (table && table.top > h + .15) {                    // forearms on the edge of the table or counter
        const z = -Math.min(.36, Math.max(.2, table.d - .3)), y = table.top + .045;
        arm(g, s, shoulder, V(s * .29, y + .005, z + .22), V(s * .14, y, z), V(-s * .35, -.05, -1));
      } else arm(g, s, shoulder, V(s * .27, h + .27, -.02), V(s * .14, h + .175, -.25), V(-s * .12, -.22, -1));
      // holding the paper up
      arm(read, s, shoulder, V(s * .3, eye - .46, -.12), V(s * .25, eye - .34, -.36), V(-s * .35, .45, -.55));
    }
    ball(legs, V(0, h + .08, .06), .12, jeans, 1.45, .7, .9);
    for (const s of [-1, 1]) add(read, new THREE.PlaneGeometry(.21, .3), paper, V(s * .105, eye - .27, -.43), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.55, -s * .16, 0, 'YXZ')));
    read.visible = false;
  }
  return {
    group: root,
    show(x, y, z, yaw, h, eye, table) { build(h, eye, table); root.position.set(x, y, z); root.rotation.y = yaw; root.visible = true; this.pose(false, false); root.traverse(o => o.layers.enableAll()); },
    pose(reading, handBusy, leftBusy) { read.visible = reading; left.visible = !reading && !leftBusy; right.visible = !reading && !handBusy; },
    hide() { root.visible = false; },
  };
}
