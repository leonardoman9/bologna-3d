// Loose furniture of Salaborsa. Every kind is drawn once at the origin and instanced wherever it stands, so that the shared
// indoor physics (lib/indoor.js) can move each piece by itself. Yaw 0: the front of the piece looks towards -z (a sitter
// faces -z and the back of the chair is at +z). y = 0 is the floor the piece stands on.
import * as THREE from 'three';
import { Bake } from './salaborsa-kit.js';

const STEEL = '#b9bcbc', DARK = '#3b332c', WOOD = '#c98a52', BLACK = '#17171a';
// light of a template: even, a little brighter from above; where it stands tints the instance (setColorAt)
const flat = (x, y, z, nx, ny, nz, L) => { const d = .86 + .12 * ny + .05 * nx, n = .6 + .12 * ny; L[0] = d; L[1] = d * .97; L[2] = d * .92; L[3] = n; L[4] = n * .82; L[5] = n * .6; };

const legs = (B, hx, hz, h, col, r = .022) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.rod('plain', [a * hx, 0, b * hz], [a * hx, h, b * hz], r, { col }); };
const box = (B, key, x0, x1, y0, y1, z0, z1, col, o) => B.box(key, x0, x1, y0, y1, z0, z1, { col, step: 3, ...o });
const spines = (B, hx, hz, y0, y1, key = 'books') => { for (const [z, a, b] of [[hz + .006, -hx, hx], [-hz - .006, hx, -hx]]) B.quad(key, [a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z], { uv: [0, 0, hx, (y1 - y0) / 1.8], step: 3 }); };
const screen = (B, x, y, z, w, h, face) => { const a = face * w / 2; B.quad('screen', [x - a, y, z], [x + a, y, z], [x + a, y + h, z], [x - a, y + h, z], { uv: [0, 0, 1, 1], glow: [1, 1], step: 3 }); };

function chair(B, shell) {
  const q = (a, b, c, d) => B.quad('plain', a, b, c, d, { col: shell, step: 3 });
  q([-.23, .45, .2], [.23, .45, .2], [.23, .45, -.2], [-.23, .45, -.2]); q([-.23, .42, -.2], [.23, .42, -.2], [.23, .45, -.2], [-.23, .45, -.2]);
  q([-.22, .52, .2], [0, .52, .24], [0, .86, .28], [-.21, .84, .24]); q([0, .52, .24], [.22, .52, .2], [.21, .84, .24], [0, .86, .28]);
  for (const u of [-.19, .19]) { B.rod('plain', [u, 0, -.19], [u * .85, .43, -.14], .013, { col: STEEL, n: 3 }); B.rod('plain', [u, 0, .23], [u * .85, .58, .2], .013, { col: STEEL, n: 3 }); }
}

// kind: draw(B, variant), mass in kg, half [x, z] and height h of what it occupies
export const KINDS = {
  chair: { draw: chair, mass: 5, half: [.24, .27], h: .86 },
  stool: { draw: (B, c) => { B.lathe('plain', 0, 0, [[.19, 0], [.03, .03], [.03, .72], [.19, .75], [.19, .8], [0, .8]], 10, { col: c }); B.lathe('plain', 0, 0, [[.13, .3], [.14, .32]], 10, { col: STEEL }); }, mass: 6, half: [.19, .19], h: .8 },
  table: { draw: (B, c) => { B.lathe('plain', 0, 0, [[.26, 0], [.04, .05], [.04, .72], [.4, .74], [.4, .77], [0, .77]], 14, { col: c }); }, mass: 14, half: [.4, .4], h: .77 },
  lowtable: { draw: (B, c) => { box(B, 'plain', -.6, .6, .46, .52, -.4, .4, c); legs(B, .5, .3, .46, STEEL); }, mass: 9, half: [.6, .4], h: .52 },
  desk: { draw: (B, pc) => { box(B, 'wood', -.9, .9, .72, .76, -.45, .45, '#e0b783'); legs(B, .82, .37, .72, '#55585a', .025);
    B.rod('plain', [0, .76, 0], [0, 1.12, 0], .012, { col: BLACK }); B.lathe('glow', 0, 0, [[.13, 1.08], [.09, 1.16], [.02, 1.19]], 8, { col: '#ffe3a8', glow: [.9, 1.5] });
    for (const x of [-.45, .45]) if (pc) { box(B, 'plain', x - .26, x + .26, .86, 1.22, -.02, .02, '#141519'); screen(B, x, .88, .03, .48, .32, 1); screen(B, x, .88, -.03, .48, .32, -1); box(B, 'plain', x - .03, x + .03, .76, .86, -.02, .02, '#141519'); }
      else box(B, 'plain', x - .16, x + .16, .762, .79, -.11, .11, x < 0 ? '#9b3a2e' : '#2f5478'); }, mass: 34, half: [.9, .45], h: .8, heavy: true },
  shelf: { draw: B => { box(B, 'wood', -1, 1, 0, 2, -.24, .24, WOOD); spines(B, .96, .24, .12, 1.92); }, mass: 95, half: [1, .25], h: 2, heavy: true },
  lowshelf: { draw: B => { box(B, 'wood', -.9, .9, 0, 1.15, -.24, .24, '#d9a86c'); spines(B, .86, .24, .1, 1.08); }, mass: 55, half: [.9, .25], h: 1.15, heavy: true },
  comics: { draw: (B, c) => { box(B, 'plain', -.8, .8, 0, 1.3, -.22, .22, c); spines(B, .76, .22, .1, 1.24, 'magazines'); }, mass: 45, half: [.8, .23], h: 1.3, heavy: true },
  rack: { draw: B => { box(B, 'wood', -1.1, 1.1, 0, 1.3, -.28, .28, WOOD); for (const [z, a, b] of [[.287, -1.1, 1.1], [-.287, 1.1, -1.1]]) B.quad('magazines', [a, .42, z], [b, .42, z], [b, 1.26, z], [a, 1.26, z], { uv: [0, 0, 1, 1], step: 3 }); }, mass: 60, half: [1.1, .29], h: 1.3, heavy: true },
  dvd: { draw: B => { box(B, 'plain', -.9, .9, 0, 1.55, -.18, .18, '#2b3036'); for (const [z, a, b] of [[.187, -.86, .86], [-.187, .86, -.86]]) B.quad('dvds', [a, .1, z], [b, .1, z], [b, 1.5, z], [a, 1.5, z], { uv: [0, 0, 1, 1], step: 3 }); box(B, 'plain', -.9, .9, 1.55, 1.6, -.2, .2, '#c9322f'); }, mass: 48, half: [.9, .19], h: 1.6, heavy: true },
  station: { draw: B => { box(B, 'plain', -.6, .6, .72, .76, -.34, .34, '#e7e4dc'); legs(B, .52, .26, .72, DARK, .025); box(B, 'plain', -.34, .34, .86, 1.32, -.24, -.2, '#141519'); screen(B, 0, .89, -.19, .62, .4, 1); box(B, 'plain', -.03, .03, .76, .86, -.24, -.2, '#141519');
    B.lathe('plain', .42, .08, [[.07, .76], [.09, .8], [.05, .84]], 8, { col: BLACK }); }, mass: 18, half: [.6, .34], h: 1.32 },
  armchair: { draw: (B, c) => { B.lathe('plain', 0, 0, [[.3, 0], [.04, .06], [.04, .31], [.36, .38], [.4, .48], [.3, .5], [0, .48]], 12, { col: c });
    for (let k = 0; k < 8; k++) { const a = -Math.PI * .45 + .9 * Math.PI * k / 8, b = -Math.PI * .45 + .9 * Math.PI * (k + 1) / 8, p = (t, r, y) => [Math.sin(t) * r, y, Math.cos(t) * r]; B.quad('plain', p(a, .42, .46), p(b, .42, .46), p(b, .48, .94), p(a, .48, .94), { col: c, step: 3 }); } }, mass: 14, half: [.44, .44], h: .94 },
  sofa: { draw: (B, c) => { box(B, 'plain', -.9, .9, .12, .45, -.4, .4, c); box(B, 'plain', -.9, .9, .45, .9, .2, .4, c); for (const x of [-.9, .76]) box(B, 'plain', x, x + .14, .45, .65, -.4, .2, c); legs(B, .8, .3, .12, DARK); }, mass: 45, half: [.9, .4], h: .9, heavy: true },
  bench: { draw: (B, c) => { B.lathe('plain', 0, 0, [[.3, 0], [.28, .03], [.05, .06], [.05, .38]], 10, { col: STEEL }); box(B, 'plain', -.8, .8, .38, .52, -.28, .28, c); }, mass: 30, half: [.8, .28], h: .52 },
  stanchion: { draw: B => { B.rod('plain', [0, 0, 0], [0, 1, 0], .035, { col: BLACK }); B.lathe('plain', 0, 0, [[.17, 0], [.16, .04], [.04, .06]], 8, { col: BLACK }); B.lathe('plain', 0, 0, [[.05, .96], [.05, 1.02], [0, 1.03]], 8, { col: '#2e50a8' }); }, mass: 7, half: [.17, .17], h: 1.02 },
  trolley: { draw: B => { box(B, 'plain', -.25, .25, .35, 1.35, -.7, .7, '#c8ccc8'); for (const [x, a, b] of [[.26, .65, -.65], [-.26, -.65, .65]]) B.quad('magazines', [x, .45, a], [x, .45, b], [x, 1.28, b], [x, 1.28, a], { uv: [0, 0, .7, 1], step: 3 }); for (const z of [-.5, .5]) B.lathe('plain', 0, z, [[.18, 0], [.18, .34]], 10, { col: '#1d1d20' }); }, mass: 28, half: [.27, .7], h: 1.35 },
  totem: { draw: B => { box(B, 'plain', -.35, .35, 0, 1.5, -.3, .3, '#c9322f'); screen(B, 0, 1, .31, .5, .4, 1); }, mass: 40, half: [.35, .31], h: 1.5 },
  plant: { draw: B => { B.lathe('plain', 0, 0, [[.18, 0], [.26, .45], [.28, .48], [0, .46]], 12, { col: '#a8553a' }); for (const [r, y0, y1] of [[.34, .46, 1.05], [.26, .85, 1.45], [.15, 1.3, 1.75]]) B.lathe('plain', 0, 0, [[.04, y0], [r, (y0 + y1) / 2], [0, y1]], 7, { col: '#4f7042' }); }, mass: 16, half: [.28, .28], h: 1.2 },
  bin: { draw: B => { B.lathe('plain', 0, 0, [[.17, 0], [.2, .62], [.22, .64], [.19, .66], [0, .6]], 12, { col: '#6e757a' }); }, mass: 5, half: [.2, .2], h: .66 },
  kidseat: { draw: (B, c) => { B.lathe('plain', 0, 0, [[.24, 0], [.3, .12], [.27, .3], [.12, .36], [0, .34]], 12, { col: c }); }, mass: 3, half: [.29, .29], h: .36 },
  globe: { draw: B => { const r = .95; B.lathe('glow', 0, 0, Array.from({ length: 11 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 10; return [Math.cos(a) * r, 1.05 + Math.sin(a) * r]; }), 18, { col: '#f4f1e8', glow: [.85, .5] });
    for (const [a, h] of [[0, 0], [1.1, .4], [2.2, -.2], [3.3, .3], [4.4, -.35], [5.5, .1], [.6, -.45], [1.8, .1]]) { const k = Math.sqrt(1 - h * h), n = [Math.sin(a) * k, h, Math.cos(a) * k], side = [Math.cos(a), 0, -Math.sin(a)], up = [-n[1] * Math.sin(a), k, -n[1] * Math.cos(a)];
      for (let i = 0; i < 8; i++) { const p = t => [0, 1, 2].map(j => [0, 1.05, 0][j] + n[j] * (r + .012) + (side[j] * Math.cos(t) + up[j] * Math.sin(t)) * .2); B.quad('glow', p(i / 8 * 6.283), p((i + .5) / 8 * 6.283), p((i + 1) / 8 * 6.283), [n[0] * (r + .02), 1.05 + n[1] * (r + .02), n[2] * (r + .02)], { col: '#f2c415', glow: [.9, .5] }); } }
    B.lathe('plain', 0, 0, [[1.1, .02], [1.05, .09], [.5, .12]], 20, { col: '#d8c51e' }); }, mass: 70, half: [.95, .95], h: 2 },
};

// list: [{ kind, variant, x, y, z, yaw }]. Returns the group of instanced meshes and, for each item, its instances.
export function* furniture(list, materials, level, shade) {
  const group = new THREE.Group(), by = new Map(), out = [], dummy = new THREE.Object3D(), col = new THREE.Color();
  for (const it of list) { const k = it.kind + '|' + (it.variant ?? ''); (by.get(k) || by.set(k, []).get(k)).push(it); }
  for (const l of by.values()) {
    const B = new Bake(flat); KINDS[l[0].kind].draw(B, l[0].variant);
    const template = new THREE.Group(); B.meshes(materials, level, template);
    for (const t of template.children) {
      const m = new THREE.InstancedMesh(t.geometry, t.material, l.length); m.name = l[0].kind;
      l.forEach((it, i) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, it.yaw || 0, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col.setScalar(shade(it))); (it.instances ||= []).push([m, i]); });
      m.computeBoundingSphere(); m.matrixAutoUpdate = false; group.add(m);
    }
    yield;
  }
  return group;
}
