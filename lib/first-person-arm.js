// The player's own arm in first person: a sleeved arm with a closed fist, built in camera space so it always
// enters from the bottom edge of the view and never looks like a floating limb.
import * as THREE from 'three';

export function makePunchArm() {
  const g = new THREE.Group();
  const mat = (color, roughness) => { const m = new THREE.MeshStandardMaterial({ color, roughness }); m.userData.noTerrain = true; m.depthTest = false; m.depthWrite = false; return m; };
  const skin = mat('#b98666', .82), cloth = mat('#354151', .9), cuff = mat('#27313c', .88), seam = mat('#2c3747', .95);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const UP = V(0, 1, 0);
  const add = (geo, m, pos, quat) => { const o = new THREE.Mesh(geo, m); o.position.copy(pos); if (quat) o.quaternion.copy(quat); o.renderOrder = 1000; o.frustumCulled = false; g.add(o); return o; };
  const link = (a, b, r0, r1, m, sides = 18) => {
    const d = b.clone().sub(a), len = d.length(), q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    return add(new THREE.CylinderGeometry(r1, r0, len, sides), m, a.clone().lerp(b, .5), q);
  };
  const ball = (p, r, m, sx = 1, sy = 1, sz = 1) => { const o = add(new THREE.SphereGeometry(r, 18, 12), m, p); o.scale.set(sx, sy, sz); return o; };
  // Shoulder (kept well beyond the bottom edge of the view), elbow, wrist
  const A = V(0, 0, .14), W = V(-.064, .028, -.548), d = V(-.064, .028, -.70).sub(W).normalize();
  const W2 = W.clone().addScaledVector(d, .035);
  link(A, W, .062, .047, cloth); link(W.clone().addScaledVector(d, -.022), W2, .050, .048, cuff);   // one continuous sleeve, then the cuff band
  const wrist = V(-.080, .032, -.585), F = V(-.100, .034, -.650);
  link(W2, wrist, .039, .042, skin); ball(wrist, .042, skin);
  // Closed fist: palm, knuckles and folded fingers, thumb across the front
  ball(F, .055, skin, 1.06, .95, 1.16);
  for (let i = 0; i < 4; i++) { const k = i / 3, x = F.x + (k - .5) * .090, y = F.y + .012 - Math.abs(k - .5) * .016, z = F.z - .050 + (i === 0 || i === 3 ? .004 : 0); ball(V(x, y, z), .0192, skin, 1, .95, 1.05); }
  link(V(F.x - .052, F.y - .032, F.z - .020), V(F.x + .052, F.y - .032, F.z - .020), .026, .026, skin, 14);   // folded fingers under the knuckles
  link(V(F.x - .055, F.y - .014, F.z + .008), V(F.x - .036, F.y + .014, F.z - .044), .022, .020, skin, 12);   // thumb
  ball(V(F.x - .036, F.y + .014, F.z - .044), .020, skin);
  // cuff seam, a small dark line where the sleeve meets the cuff
  link(W.clone().addScaledVector(d, -.014), W.clone().addScaledVector(d, -.008), .052, .051, seam);
  g.visible = false;
  return g;
}
