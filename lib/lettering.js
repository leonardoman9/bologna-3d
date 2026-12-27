// A name painted on particular vehicles (a mission's `ride.lettering`), on the delivery box and the body: on both sides and
// behind. Kept apart from the models, which are shared by every vehicle of their kind.
import * as THREE from 'three';

// per model: [x, y, z, turn (radians round the upright axis), width]; metres, x right, z towards the back
const SPOTS = {
  'food-delivery-scooter': [[0, 1.14, 1.027, 0, .36], [.232, 1.14, .8, Math.PI / 2, .34], [-.232, 1.14, .8, -Math.PI / 2, .34], [.242, .6, .55, Math.PI / 2, .36], [-.242, .6, .55, -Math.PI / 2, .36]],
};

export function lettering(ctx) {
  const materials = new Map(), worn = [];
  function material(text) {
    let m = materials.get(text); if (m) return m;
    const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d');
    g.font = 'italic 900 150px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 18; g.strokeStyle = '#2b140c'; g.strokeText(text, 256, 92, 480); g.fillStyle = '#fff6e2'; g.fillText(text, 256, 92, 480);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    materials.set(text, m = new THREE.MeshLambertMaterial({ map, alphaTest: .5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .1, polygonOffset: true, polygonOffsetFactor: -2 }));
    return m;
  }
  const plane = new THREE.PlaneGeometry(1, 192 / 512), O = [0, 0, 0], A = [0, 0, 0], X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  const axis = (v, x, y, z, out) => { ctx.riders.local(v, x, y, z, 1, A); return out.set(A[0] - O[0], A[1] - O[1], A[2] - O[2]); };
  return {
    add(v, text) {
      const spots = SPOTS[v.model]; if (!spots || worn.some(w => w.v === v)) return;
      const group = new THREE.Group(); group.matrixAutoUpdate = false; group.visible = false;
      for (const [x, y, z, turn, width] of spots) {
        const o = new THREE.Mesh(plane, material(text)); o.position.set(x, y, z); o.rotation.y = turn; o.scale.setScalar(width); o.updateMatrix(); o.matrixAutoUpdate = false; group.add(o);
      }
      ctx.scene.add(group); worn.push({ v, group });
    },
    // every frame: the group goes where its vehicle is, leaning with it
    update() {
      const T = ctx.traffic; if (!T || !ctx.riders) return;
      for (let i = 0; i < worn.length; i++) {
        const { v, group } = worn[i], there = !v.hid && (T.driving?.v === v || T.dropped.includes(v) || T.cars.includes(v));
        group.visible = there; if (!there) continue;
        ctx.riders.local(v, 0, 0, 0, 1, O); M.makeBasis(axis(v, 1, 0, 0, X), axis(v, 0, 1, 0, Y), axis(v, 0, 0, 1, Z)).setPosition(O[0], O[1], O[2]);
        group.matrix.copy(M); group.matrixWorldNeedsUpdate = true;
      }
    },
  };
}
