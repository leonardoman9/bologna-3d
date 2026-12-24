// The four streets of the university quarter and the Pratello: the boards of their best known venues (parody names),
// drawn from one atlas as a single mesh. Wall boards like the map's own, so no collisions of their own.
import * as THREE from 'three';
import { VENUES } from '../lib/vie-data.js';

const W = 1024, H = 160, COLS = 2, SIZE = 2048, ROWS = Math.ceil(VENUES.length / COLS);
const STYLE = [['#1d3326', '#ecd9a4'], ['#5a1f1a', '#f3dfb6'], ['#e9ddc0', '#4a2b1f'], ['#1f2b40', '#e8d9b0'], ['#3b2a20', '#f1d79a'], ['#15151a', '#ff8a5c']];

function atlas() {
  const c = document.createElement('canvas'); c.width = SIZE; c.height = Math.max(SIZE, ROWS * H); const g = c.getContext('2d');
  VENUES.forEach(([name, sub, , , , , w, , style], i) => {
    const [bg, fg] = STYLE[style], x = (i % COLS) * W, y = Math.floor(i / COLS) * H, k = w / .5 / (W / H);      // the board is wider or narrower than its tile: letters are pre-squeezed
    g.save(); g.translate(x, y); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.globalAlpha = .55; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20); g.globalAlpha = 1;
    g.translate(W / 2, 0); g.scale(1 / k, 1); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${style === 1 || style === 4 ? 'italic ' : ''}700 82px ${style === 5 || style === 3 ? '"Gill Sans",Optima,sans-serif' : 'Palatino,Georgia,serif'}`; g.fillText(name, 0, 62, (W - 70) * k);
    g.font = '500 30px "Gill Sans",Optima,sans-serif'; g.fillText(sub.toUpperCase(), 0, 126, (W - 90) * k); g.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export async function add(ctx) {
  const pos = [], nor = [], uv = [], idx = [], CH = Math.max(SIZE, ROWS * H);
  VENUES.forEach(([name, , x, z, ox, oz, w, y], i) => {
    if (name === 'Gelateria Giannino') return;      // the real shop front of layers/giannino.js (the row stays: named() keeps generic boards off it)
    const rx = oz, rz = -ox, hw = w / 2, hh = .25, x0 = (i % COLS) * W / SIZE, x1 = x0 + W / SIZE, v1 = 1 - Math.floor(i / COLS) * H / CH, v0 = v1 - H / CH;      // r: to the reader's right
    const P = (u, h, d) => [x + rx * u + ox * d, y + h, z + rz * u + oz * d];
    const face = (q, n, t) => { const k = pos.length / 3; q.forEach((p, m) => { pos.push(...p); nor.push(...n); uv.push(...t[m]); }); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const d = .13, side = [[x0 + .004, v0 + .004], [x0 + .006, v0 + .004], [x0 + .006, v0 + .006], [x0 + .004, v0 + .006]];
    face([P(-hw, -hh, d), P(hw, -hh, d), P(hw, hh, d), P(-hw, hh, d)], [ox, 0, oz], [[x0, v0], [x1, v0], [x1, v1], [x0, v1]]);
    face([P(-hw, hh, d), P(hw, hh, d), P(hw, hh, 0), P(-hw, hh, 0)], [0, 1, 0], side);
    face([P(-hw, -hh, 0), P(hw, -hh, 0), P(hw, -hh, d), P(-hw, -hh, d)], [0, -1, 0], side);
    face([P(-hw, -hh, 0), P(-hw, -hh, d), P(-hw, hh, d), P(-hw, hh, 0)], [-rx, 0, -rz], side);
    face([P(hw, -hh, d), P(hw, -hh, 0), P(hw, hh, 0), P(hw, hh, d)], [rx, 0, rz], side);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const map = atlas(), m = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0 });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'vie-boards'; ctx.scene.add(mesh);
  return () => { m.emissiveIntensity = ctx.uniforms.uNight.value * .8; };
}
