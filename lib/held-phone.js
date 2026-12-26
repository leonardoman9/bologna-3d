// The phone in the hand of the player's own figure, when it is seen from outside taking a picture (photo mode, layers/controls.js).
// The crowd's phones are a sliver painted on the arm: this one is big enough to be read, screen towards the one who holds it.
import * as THREE from 'three';

const ER = 6, AR = 8;                                       // right elbow and hand in ctx.people.joints (lib/ragdoll.js)
function screen() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 264; const g = c.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, 128, 264);
  const sky = g.createLinearGradient(0, 30, 0, 214); sky.addColorStop(0, '#7fb4ee'); sky.addColorStop(.55, '#cfe0f2'); sky.addColorStop(.56, '#b4623f'); sky.addColorStop(1, '#8d4a32');
  g.fillStyle = sky; g.fillRect(5, 30, 118, 184);
  g.fillStyle = '#5d2f22'; for (let x = 16; x < 112; x += 26) { g.beginPath(); g.arc(x + 7, 180, 8, Math.PI, 0); g.lineTo(x + 15, 214); g.lineTo(x - 1, 214); g.fill(); }
  g.strokeStyle = '#ffd84a'; g.lineWidth = 3; g.strokeRect(36, 86, 56, 56);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 238, 16, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function makeHeldPhone() {
  const root = new THREE.Group(), W = .082, H = .168, D = .012;
  const shell = new THREE.MeshLambertMaterial({ color: '#17191d' }), lens = new THREE.MeshLambertMaterial({ color: '#8d96a5' });
  root.add(new THREE.Mesh(new THREE.BoxGeometry(W, H, D), shell));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W * .9, H * .94), new THREE.MeshBasicMaterial({ map: screen() })); face.position.z = D / 2 + .001; root.add(face);
  for (const y of [.062, .042]) { const l = new THREE.Mesh(new THREE.CircleGeometry(.008, 10), lens); l.position.set(-W * .24, y, -D / 2 - .001); l.rotation.y = Math.PI; root.add(l); }
  const pts = new Float32Array(39), dir = new THREE.Vector3();
  root.visible = false;
  return {
    root,
    // put it in the right hand of figure p, upright, facing the way p faces
    follow(ctx, p) {
      root.visible = !!p && !p.hidden && !!ctx.people?.joints; if (!root.visible) return;
      ctx.people.joints(p, pts);
      dir.set(pts[AR*3] - pts[ER*3], pts[AR*3+1] - pts[ER*3+1], pts[AR*3+2] - pts[ER*3+2]).normalize();
      root.position.set(pts[AR*3], pts[AR*3+1] + (p.fl || 0) + .035, pts[AR*3+2]).addScaledVector(dir, .05);
      root.rotation.set(-.08, p.yaw, 0, 'YXZ'); root.scale.setScalar(p.scale);
    },
    hide() { root.visible = false; }
  };
}
