// The station's outlying buildings (lib/station-plessi.js): signal towers, railway houses, names on the fronts.
import * as THREE from 'three';
import { Kit, placeMaterial, col, GLASS } from '../lib/places-kit.js';
import { at, local, unbuild, ROT } from '../lib/station-plan.js';
import { PAINT, SUNK, TOWERS, SIGNS, tower, towerWalls, clockOf, paintSign } from '../lib/station-plessi.js';
import { registerProp } from '../lib/indoor.js';
import * as art from '../lib/station-art.js';

const near = (u, d, c) => Math.abs(u - c[0]) < .8 && Math.abs(d - c[1]) < .8;
const middle = pts => { let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const [x, z] of pts) { const [u, d] = local(x, z); a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, d); e = Math.max(e, d); } return [(a + b) / 2, (c + e) / 2]; };

function replace(ctx) {
  const previous = ctx.sift;
  ctx.sift = (name, data) => {
    if (previous) data = previous(name, data);
    if (name.startsWith('t/')) for (const v of Object.values(data)) v.b = v.b.map(b => {
      const [u, d] = middle(b.p[0]);
      if (SUNK.some(c => near(u, d, c))) return { ...b, k: 'roof', h: -1.5, gf: undefined, mer: undefined, pal: undefined };
      const p = PAINT.find(p => near(u, d, p.c)); return p ? { ...b, col: p.col, st: p.st ?? b.st, k: p.k ?? (b.k === 'plain' && p.st === 1 ? 'house' : b.k) } : b;
    });
    else if (name === 'far') for (const [key, v] of Object.entries(data)) { const [i, j] = key.split(',').map(n => n * 500);
      v.b = v.b.filter(b => { const p = []; for (let q = 3; q < b.length; q += 2) p.push([b[q] / 10 + i, b[q + 1] / 10 + j]); const [u, d] = middle(p); return !SUNK.some(c => Math.abs(u - c[0]) < 4 && Math.abs(d - c[1]) < 4); }); }
    return data;
  };
  unbuild(ctx.geo, (x, z) => { const [u, d] = local(x, z); return SUNK.some(c => near(u, d, c)); });
}

export async function add(ctx) {
  const { scene, geo, uniforms } = ctx, H = geo.height ? (x, z) => geo.height(x, z) : () => 0;
  replace(ctx);
  const material = placeMaterial(uniforms); material.userData.kitGlass = GLASS;      // a fist cracks the towers' glazing
  const fix = (mesh, y) => { const g = mesh.geometry; g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + y), 1)); mesh.matrixAutoUpdate = false; mesh.updateMatrix(); return mesh; };
  const face = art.clockFace(), black = new THREE.MeshBasicMaterial({ color: '#15171c' }), dial = new THREE.MeshStandardMaterial({ map: face, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: .28, roughness: .5 });
  for (const T of TOWERS) {
    const [cx, cz] = at((T.u0 + T.u1) / 2, (T.d0 + T.d1) / 2), y = H(cx, cz), group = new THREE.Group(); group.name = 'stazione'; scene.add(group);
    const K = new Kit(false); K.at(cx, cz);
    let t = performance.now(); for (const _ of tower(K, T)) if (performance.now() - t > 12) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); }
    const g = K.geometry(); g.deleteAttribute('aAnchor');
    const mesh = fix(new THREE.Mesh(g, material), y); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    // the clock: dial and hands in one piece, which comes off its housing when hit
    const c = clockOf(T), [x, z] = at(c.u + c.side * .13, c.d), clock = new THREE.Group(); clock.position.set(x, c.y, z); clock.rotation.y = ROT + c.side * Math.PI / 2;
    clock.add(fix(new THREE.Mesh(new THREE.CircleGeometry(.72, 28), dial), y));
    for (const [len, w, a] of [[.42, .07, 1.05], [.62, .05, -1.05]]) { const h = new THREE.BoxGeometry(w, len, .02); h.translate(0, len * .38, .02); h.rotateZ(a); clock.add(fix(new THREE.Mesh(h, black), y)); }
    for (const m of clock.children) { m.matrixAutoUpdate = true; }
    group.add(clock); clock.updateMatrixWorld(true); registerProp(ctx, clock, { mass: 30, floor: y });
    towerWalls(geo, T);
  }
  for (const [text, u, d, h, w, style] of SIGNS) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96; paintSign(canvas.getContext('2d'), 512, 96, text, style);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const [x, z] = at(u, d - .3), y = H(x, z);
    const m = fix(new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 512), new THREE.MeshStandardMaterial({ map, roughness: .7, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .25 })), y);
    m.position.set(x, h, z); m.rotation.y = ROT; m.name = 'stazione insegna'; scene.add(m); m.matrixAutoUpdate = true; m.updateMatrixWorld(true); registerProp(ctx, m, { mass: 9, floor: y });
  }
  ctx.shadowsDirty = true;
}
