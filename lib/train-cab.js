// What a train driver sees from the seat, the lamps at the two ends of a train being driven, and the line on the track
// that shows the way set at the next switch. The cab is one room for every train: its windscreen, its desk. Its own
// frame: the eye at (0, EYE, 0), forward -z, the floor at y = 0.
import * as THREE from 'three';
import { Shape } from './trains.js';

export const CAB_EYE = 1.62;

function cabShape() {
  const S = new Shape(), FRAME = '#20242a', WALL = '#8e959c', ROOF = '#b9bab4', DESK = '#3b424b', TOP = '#2b3139', FLOOR = '#44474c';
  const box = (x0, x1, y0, y1, z0, z1, c, lot = 0) => S.box(x0, x1, y0, y1, z0, z1, c, lot);
  box(-1.34, 1.34, -.05, 0, -1.42, 1.06, FLOOR);
  box(-1.34, 1.34, 2.42, 2.47, -1.42, 1.06, ROOF);
  box(-1.34, 1.34, 0, 2.42, 1.04, 1.1, WALL);
  box(-.45, .45, 0, 2.05, 1.02, 1.04, '#6d747c'); box(.25, .33, 1, 1.06, 1, 1.02, '#c9ced4');      // the door to the saloon
  // the windscreen: low wall, header, the two pillars and a sun blind
  box(-1.34, 1.34, 0, .96, -1.42, -1.36, DESK);
  box(-1.34, 1.34, 2.2, 2.42, -1.42, -1.3, FRAME); box(-1.02, 1.02, 2.13, 2.2, -1.36, -1.34, '#3d3a30');
  for (const s of [-1, 1]) {
    box(s > 0 ? 1.12 : -1.34, s > 0 ? 1.34 : -1.12, .96, 2.2, -1.42, -1.32, FRAME);
    const a = s > 0 ? 1.28 : -1.34, b = s > 0 ? 1.34 : -1.28;      // the sides, with a window each
    box(a, b, 0, 1.02, -1.36, 1.04, WALL); box(a, b, 2.1, 2.42, -1.36, 1.04, WALL);
    for (const z of [-.35, .62]) box(a, b, 1.02, 2.1, z, z + .14, FRAME);
    box(a, b, 1.02, 2.1, .76, 1.04, WALL);
  }
  // the desk, a sloping panel with its screens, the controller and the brake, buttons
  box(-1.28, 1.28, .84, .94, -1.36, -.86, DESK);
  S.quad([-1.28, .94, -1.04], [1.28, .94, -1.04], [1.28, 1.1, -1.34], [-1.28, 1.1, -1.34], TOP);
  box(-1.28, 1.28, .9, .945, -.87, -.83, '#6d747c');
  const screen = (x, w, c, bars) => { const P = (u, v, lift) => [x + u, .958 + v * .128 + lift, -1.06 - v * .24 + lift * .6]; S.quad(P(-w, 0, .004), P(w, 0, .004), P(w, 1, .004), P(-w, 1, .004), c, 1);
    for (let i = 0; i < bars; i++) { const u = -w + .04 + i * (2 * w - .08) / bars, h = .25 + ((i * 37) % 11) / 18; S.quad(P(u, .12, .007), P(u + .035, .12, .007), P(u + .035, h, .007), P(u, h, .007), '#7fe0b0', 1); }
    S.quad(P(-w + .03, .8, .007), P(w - .03, .8, .007), P(w - .03, .9, .007), P(-w + .03, .9, .007), '#c8d6e4', 1); };
  screen(-.62, .22, '#123048', 6); screen(0, .2, '#101418', 3); screen(.62, .22, '#123048', 5);
  for (const [x, knob] of [[-.3, '#c8102e'], [.3, '#20242a']]) { box(x - .012, x + .012, .94, 1.09, -.93, -.9, '#c9ced4'); box(x - .045, x + .045, 1.08, 1.13, -.95, -.88, knob); }
  ['#e8b020', '#2a9a4a', '#c8102e', '#e9e7e0', '#2a62b0', '#e9e7e0'].forEach((c, i) => { const x = (i < 3 ? -1.14 + i * .09 : .9 + (i - 3) * .09); box(x, x + .045, .94, .965, -.96, -.915, c, 1); });
  // the seat behind
  box(-.27, .27, .5, 1.22, .42, .52, '#2f4d78'); box(-.27, .27, .46, .54, .05, .44, '#2f4d78'); box(-.05, .05, 0, .46, .22, .32, '#20242a');
  return S;
}

// av: underground everything stands at a fixed level, is unlit like the rest and seen by the layer of down below
export function trainCab(base, av) {
  const S = cabShape(), group = new THREE.Group(), lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const [lot, material] of [[0, lit], [1, glow]]) {
    const g = S.geometry(lot);
    // a touch of light from above and from the windscreen, or every face of a corner reads alike
    if (!lot) { const n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < n.count; i++) { const k = .78 + .22 * Math.abs(n.getY(i)) + .1 * Math.abs(n.getZ(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } }
    if (av) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1));
    const m = new THREE.Mesh(g, material); m.frustumCulled = false; if (av) { m.layers.set(2); m.renderOrder = 816; } group.add(m);
  }
  group.visible = false;
  return { group, lit };
}

// the lamps of one end (white ahead, red behind) with their glow, and ahead the light they throw on the track
export function endLamps(base, av, front) {
  const S = new Shape(), colour = front ? '#fff4cf' : '#ff2a20', dim = front ? '#6a6248' : '#5a1410';
  for (const x of [-.72, .72]) { S.box(x - .09, x + .09, -.07, .07, -.05, .03, colour);
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, b = (i + 1) / 10 * Math.PI * 2, r = .34; S.a[1].push(x, 0, -.07, x + Math.cos(a) * r, Math.sin(a) * r, -.07, x + Math.cos(b) * r, Math.sin(b) * r, -.07); const c = new THREE.Color(dim); S.c[1].push(c.r, c.g, c.b, 0, 0, 0, 0, 0, 0); } }
  // the beam: brightest close by, dying away (added light: black adds nothing). Its own mesh: seen from the cab too,
  // where the lamps themselves are under one's feet
  const T = new Shape();
  if (front) { const c = new THREE.Color('#4a4430'); for (let i = 0; i < 8; i++) { const z0 = -1 - i * 5, z1 = z0 - 5, w0 = 1.1 + i * .3, w1 = w0 + .3, k0 = 1 - i / 8, k1 = 1 - (i + 1) / 8, y = -.83;
    T.a[1].push(-w0, y, z0, w0, y, z0, w1, y, z1, -w0, y, z0, w1, y, z1, -w1, y, z1);
    for (const k of [k0, k0, k1, k0, k1, k1]) T.c[1].push(c.r * k, c.g * k, c.b * k); } }
  const group = new THREE.Group(), solid = new THREE.MeshBasicMaterial({ vertexColors: true }), halo = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (const [shape, lot, material] of [[S, 0, solid], [S, 1, halo], ...(front ? [[T, 1, halo]] : [])]) {
    const g = shape.geometry(lot); if (av) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + base), 1));
    const m = new THREE.Mesh(g, material); m.frustumCulled = false; if (av) { m.layers.set(2); m.renderOrder = 816; } group.add(m);
  }
  group.visible = false;
  return { group, halo };
}

// the way ahead through the next switch, a green strip between the rails
const STEPS = 90;
export function wayRibbon() {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(STEPS * 18); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#35e07a', transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2;
  let n = 0;
  return { mesh,
    begin() { n = 0; },
    // one stretch from (x0, z0) to (x1, z1)
    add(x0, z0, x1, z1) {
      if (n >= STEPS) return; const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l * .28, nz = (x1 - x0) / l * .28, y = .23, o = n++ * 18;
      pos[o] = x0 + nx; pos[o + 1] = y; pos[o + 2] = z0 + nz; pos[o + 3] = x0 - nx; pos[o + 4] = y; pos[o + 5] = z0 - nz; pos[o + 6] = x1 - nx; pos[o + 7] = y; pos[o + 8] = z1 - nz;
      pos[o + 9] = x0 + nx; pos[o + 10] = y; pos[o + 11] = z0 + nz; pos[o + 12] = x1 - nx; pos[o + 13] = y; pos[o + 14] = z1 - nz; pos[o + 15] = x1 + nx; pos[o + 16] = y; pos[o + 17] = z1 + nz;
    },
    end() { g.setDrawRange(0, n * 6); g.attributes.position.needsUpdate = true; mesh.visible = n > 0; },
    hide() { mesh.visible = false; },
  };
}
