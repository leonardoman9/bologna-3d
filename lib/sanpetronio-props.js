// The movable furniture of San Petronio: rush-seated chairs, benches, rope posts, votive stands, palms and notice
// stands. One instanced mesh for each kind; each piece is handed to the shared indoor props, which move it about.
import * as THREE from 'three';
import { M, D0, Mesher, rgb, lightAt, finish } from './sanpetronio-kit.js';
import { pierD } from './sanpetronio-kit.js';
import { MERIDIAN, deck } from './sanpetronio-choir.js';

function chair() {
  const K = new Mesher(), w = '#7a5230', rush = '#b69a62';
  // the builder's d points at the altar: whoever sits looks that way, so the back is at negative d
  for (const x of [-.2, .2]) { K.box('a', x - .022, x + .022, 0, .44, .156, .2, w); K.box('a', x - .022, x + .022, 0, .92, -.204, -.16, w); }
  K.box('a', -.22, .22, .43, .47, -.2, .21, rush); for (const y of [.62, .8]) K.box('a', -.19, .19, y, y + .075, -.195, -.17, w);
  return K;
}
function bench() {
  const K = new Mesher(), w = '#3f2a1c';
  for (const x of [-1.75, -.6, .6, 1.75]) { K.lathe('a', x, .12, [[.07, 0], [.05, .12], [.09, .3], [.05, .44]], w, 6); K.box('a', x - .05, x + .05, .44, 1.0, -.22, -.16, w); K.box('a', x - .07, x + .07, 0, .07, -.28, .3, w); }
  K.box('a', -1.9, 1.9, .44, .52, -.18, .24, '#553823'); K.box('a', -1.9, 1.9, .9, 1.02, -.24, -.15, '#4a3120'); K.box('a', -1.8, 1.8, .66, .72, -.21, -.17, w);
  return K;
}
function stanchion(rope) {
  const K = new Mesher(), w = '#2f1f18';
  K.box('a', -.22, .22, 0, .07, -.05, .05, w); K.box('a', -.05, .05, 0, .07, -.22, .22, w); K.lathe('a', 0, 0, [[.07, .06], [.05, .2], [.038, .8], [.06, .9], [.03, .95], [.05, 1.02], [.005, 1.07]], w, 8);
  if (rope) K.rib('a', Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [t * rope, .9 - Math.sin(t * Math.PI) * .2, 0]; }), .05, .05, '#8c1c20', [0, -1, 0]);
  return K;
}
function votive() {
  const K = new Mesher(), b = '#a98a4e';
  K.box('a', -.3, .3, 0, .05, -.25, .25, b); K.box('a', -.04, .04, .05, .78, -.04, .04, b);
  K.box('a', -.46, .46, .78, .84, -.28, .28, b); for (let r = 0; r < 4; r++) { K.box('a', -.46, .46, .84, .9 + r * .07, -.26 + r * .13, -.14 + r * .13, '#c0a45f'); for (let i = 0; i < 9; i++) { const x = -.4 + i * .1, y = .9 + r * .07, z = -.2 + r * .13; K.lathe('a', x, z, [[.028, y], [.028, y + .045]], '#c23a2c', 5); if ((i * 7 + r * 3) % 4) K.lathe('a', x, z, [[.012, y + .045], [.001, y + .1]], '#ffdd90', 4); } }
  return K;
}
function palm() {
  const K = new Mesher();
  K.lathe('a', 0, 0, [[.2, 0], [.3, .42], [.33, .46], [.28, .46]], '#8d5a3c', 10); K.lathe('a', 0, 0, [[.27, .44], [.01, .45]], '#3b2a1c', 10);
  for (let i = 0; i < 11; i++) { const a = i * 2.4, r = .35 + (i % 3) * .14, h = 1.0 + (i % 4) * .22, c = i % 2 ? '#4b6d34' : '#5d7f3c', mid = [Math.cos(a) * r * .55, h, Math.sin(a) * r * .55], tip = [Math.cos(a) * r * 1.35, h - .3, Math.sin(a) * r * 1.35], s = [-Math.sin(a) * .1, 0, Math.cos(a) * .1];
    K.rod('a', [0, .45, 0], mid, .018, .012, '#56702f', 4); K.tri('a', [mid[0] + s[0], mid[1], mid[2] + s[2]], [mid[0] - s[0], mid[1], mid[2] - s[2]], tip, c, [0, 1, 0]); K.tri('a', [mid[0] * .4 , h * .75, mid[2] * .4], [mid[0] + s[0], mid[1], mid[2] + s[2]], [mid[0] - s[0], mid[1], mid[2] - s[2]], c, [0, 1, 0]); }
  return K;
}
function notice() {
  const K = new Mesher(), k = '#26221f';
  K.lathe('a', 0, 0, [[.24, 0], [.22, .04], [.03, .07]], k, 10); K.box('a', -.02, .02, .06, 1.15, -.02, .02, k); K.box('a', -.34, .34, 1.1, 1.55, -.03, .03, k); K.box('a', -.29, .29, 1.15, 1.5, -.037, -.03, '#e7e2d4');
  return K;
}

export function props(ctx, group, indoor, base, mat, sitters = {}) {
  const q = ctx.quality ?? 2, specs = [], meshes = [], o = new THREE.Object3D(), c = new THREE.Color();
  // face shading is baked in the shape; where each piece stands sets how bright it is
  const kind = (mesher, places, mass, extra = {}) => {
    const tmp = new THREE.Group(); finish(mesher, { a: mat }, tmp, { chunk: false, light: false });
    const geo = tmp.children[0].geometry, col = geo.attributes.color, nor = geo.attributes.normal;
    for (let i = 0; i < col.count; i++) { const k = .72 + .28 * Math.max(0, nor.getY(i)) + .08 * nor.getZ(i) + .05 * nor.getX(i); col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k); }
    const im = new THREE.InstancedMesh(geo, mat, places.length); im.name = 'sp-prop'; im.frustumCulled = false;
    places.forEach(([u, d, yaw = 0, y = deck(u, d)], i) => { o.position.set(u, y, -d); o.rotation.set(0, yaw, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); const l = lightAt(u, 1.6, d); im.setColorAt(i, c.setRGB(l[0], l[1], l[2])); specs.push({ instances: [[im, i]], mass, ...extra, ...(extra.each?.(i) || {}) }); });
    group.add(im); meshes.push(im); return im;
  };
  // two blocks of chairs facing the high altar, a broad way between them
  const chairs = [], cols = q ? 8 : 6, rows = q === 2 ? 19 : q === 1 ? 14 : 8;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) for (const s of [-1, 1]) chairs.push([M + s * (2.3 + k * .66), 81.2 - r * 1.08, (((r * 13 + k * 7) % 9) - 4) * .012]);
  for (let k = 0; k < 14; k++) chairs.push([M + 16.6 - (k % 2) * .62, 70 + Math.floor(k / 2) * .8, -Math.PI / 2 + ((k % 3) - 1) * .06]);
  // a chair knocked from under somebody tells whoever was sitting on it; chairs skid and topple, they do not fly across the nave
  const seats = chairs.map(([u, d]) => [u, d]);
  kind(chair(), chairs, 5, { vmax: 5.5, each: i => ({ onMove: () => sitters.moved?.(i), onReset: () => sitters.back?.(i) }) });
  const benches = []; for (const s of [-1, 1]) { benches.push([M + s * 4.6, 16.5, 0], [M + s * 4.6, 57.6, 0]); for (const d of [33.6, 52, 70.4]) benches.push([M + s * 16.4, d, 0]); }
  kind(bench(), benches, 34);
  // ropes keep the two sides of the meridian and the foot of the steps
  const ropes = [], ends = [], [au, ad] = MERIDIAN.a, [bu, bd] = MERIDIAN.b, L = Math.hypot(bu - au, bd - ad), t = [(bu - au) / L, (bd - ad) / L], yaw = Math.atan2(t[1], t[0]);
  for (const s of [-1, 1]) for (let i = 0; i <= 4; i++) { const a = 10 + i * 2.6, p = [au + t[0] * a - t[1] * s * 1.7, ad + t[1] * a + t[0] * s * 1.7]; if (i < 4) ropes.push([p[0], p[1], yaw]); else ends.push([p[0], p[1], 0]); }
  for (const s of [-1, 1]) for (let i = 0; i <= 2; i++) { const u = M + s * (2.6 + i * 2.6); if (i < 2) ropes.push([u, 82.4, s > 0 ? 0 : Math.PI]); else ends.push([u, 82.4, 0]); }
  kind(stanchion(2.6), ropes, 7, { core: [.16, 1.05] }); kind(stanchion(0), ends, 6);
  const sd = pierD(2) - 2.45;
  kind(votive(), [[M - 10.9, sd - 2.4, .25], [M - 9.3, sd - 2.6, 0], [M - 7.7, sd - 2.3, -.3], [M + 17.6, D0 + 9.2 * 3 + 2, -Math.PI / 2], [M - 17.6, D0 + 9.2 * 1 + 7, Math.PI / 2], [M + 17.6, D0 + 9.2 * 7 + 3, -Math.PI / 2]], 16, { core: [.4, 1.0] });
  kind(palm(), [[M - 7.3, sd - .8], [M - 12, sd - .7], [M - 8.9, 83], [M + 8.9, 83], [M - 6.6, 87.1], [M - 4.4, 87.1], [M + 4.4, 87.1], [M + 6.6, 87.1], [M - 3.4, 1.0 + D0 + .9], [M + 3.4, 1.0 + D0 + .9]], 22, { core: [.3, .5] });
  kind(notice(), [[M + 3.4, 12, .15], [M - 13.5, 6, -.3], [M + NAVE_GAP, 40, -Math.PI / 2]], 8);
  group.updateWorldMatrix(true, true);
  for (const m of meshes) { const a = new Float32Array(m.geometry.attributes.position.count).fill(4096 + base); m.geometry.setAttribute('aGround', new THREE.BufferAttribute(a, 1)); }
  // things on the platform rest at its height
  indoor.carveProps?.(ctx, group, specs);
  return { count: specs.length, meshes, seats, cols };
}
const NAVE_GAP = 7.2;
