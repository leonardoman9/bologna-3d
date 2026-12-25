// A pair of wired earphones; the two leads meet on the chest and continue into the trouser pocket.
import * as THREE from 'three';
export function makeEarphones() {
  const root = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: '#eee9df', roughness: .8 });
  mat.userData.noTerrain = true;
  const wire = points => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, .0045, 5, false), mat));
  };
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6), mat); ear.position.set(side*.095, 1.62, -.006); root.add(ear);
    wire([[side*.095,1.62,-.006],[side*.12,1.55,-.075],[side*.12,1.43,-.14],[side*.075,1.31,-.17],[.01,1.24,-.18]]);
  }
  wire([[.01,1.24,-.18],[.035,1.12,-.19],[.075,1.01,-.18],[.14,.91,-.14],[.16,.85,-.105]]);
  root.visible = false; root.traverse(o => o.layers.enableAll()); return root;
}
