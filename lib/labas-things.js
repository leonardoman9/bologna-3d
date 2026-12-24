// What stands in Làbas and can be shoved about: the beer-garden tables and benches, the round café tables, the market
// gazebos with their crates, the bar, the bike workshop. Everything loose is carved from one painted group (lib/indoor.js)
// or is its own prop, so running into it moves it.
import * as THREE from 'three';
import { registerProp } from './indoor.js';
import { builder } from './verdi-kit.js';
import { W, D, BAR, PASS } from './labas-plan.js';

export const LEVEL = -4096;                       // builder.finish: aGround = 0, everything follows the ground
const WOODL = '#a8743e', WOODD = '#6b4526', METAL = '#33483c', IRON = '#2a2724', STEEL = '#8d9296';

export function drawThings(ctx, b, atlas, root) {
  const specs = [], seats = [], stalls = [];
  const prop = (x, z, hx, hz, y0, y1, mass, extra) => specs.push({ at: [x, z], half: [hx, hz], y: [y0, y1], mass, ...extra });
  const seat = (x, z, tx, tz, h = .47, top = .77, spare = false) => seats.push({ x, z, a: Math.atan2(tx - x, tz - z), h, table: [tx, tz, top], spare });

  // ---- beer-garden sets: a long orange table and its two benches
  const beer = (x, z) => {
    for (let k = -1; k <= 1; k++) b.box(2.2, .045, .215, x, .75, z + k * .225, WOODL);
    for (const s of [-.85, .85]) { b.box(.05, .72, .06, x + s, .39, z - .24, METAL); b.box(.05, .72, .06, x + s, .39, z + .24, METAL); b.box(.05, .05, .6, x + s, .08, z, METAL); b.box(.05, .05, .6, x + s, .7, z, METAL); }
    prop(x, z, 1.11, .34, .02, .78, 16);
    for (const d of [-.62, .62]) { b.box(2.2, .045, .26, x, .45, z + d, WOODL); for (const s of [-.85, .85]) { b.box(.05, .43, .05, x + s, .24, z + d, METAL); b.box(.05, .04, .3, x + s, .06, z + d, METAL); } prop(x, z + d, 1.11, .16, .02, .48, 8);
      for (const k of [-.72, 0, .72]) seat(x + k, z + d, x + k, z + Math.sign(d) * .14); }
  };
  for (const [u, v] of [[6, 6], [11.4, 6], [6, 19], [11.4, 19], [6, 23.6], [11.4, 23.6]]) beer(u, v);

  // ---- round folding tables and their chairs
  const round = (x, z, colour, n = 3) => {
    b.cyl(.36, .36, .025, x, .735, z, '#5d6469', 18); b.cyl(.025, .025, .72, x, .37, z, IRON); for (let i = 0; i < 3; i++) b.box(.62, .03, .04, x, .03, z, IRON, i * 1.047);
    prop(x, z, .35, .35, .01, .76, 7);
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + x, cx = x + Math.sin(a) * .66, cz = z + Math.cos(a) * .66;
      b.at(cx, cz, a, () => { b.box(.4, .035, .38, 0, .45, 0, colour); for (const s of [-.17, .17]) { b.box(.025, .5, .025, s, .24, 0, IRON, 0, 0, .38); b.box(.025, .5, .025, s, .24, 0, IRON, 0, 0, -.38); b.box(.025, .46, .025, s, .66, .18, IRON); } b.box(.4, .14, .02, 0, .82, .18, colour); });
      specs.push({ at: [cx, cz], half: [.21, .21], yaw: a, y: [0, .9], mass: 4 }); seat(cx, cz, x, z, .47, .75, i === 2); }
  };
  round(16.2, 8.2, '#b8392e'); round(16.6, 14.6, '#2f6b4a'); round(15.6, 21, '#c9732e'); round(16.4, 26.2, '#b8392e'); round(4.2, 26.8, '#2f6b4a', 2); round(2.9, 3, '#c9732e', 2);

  // ---- planters by the columns
  for (const [u, v] of [[.7, .7], [W - .7, .7], [.7, D - .7], [W - .7, D - .7], [9.64, .7], [14.46, D - .7]]) {
    b.cyl(.2, .26, .42, u, .22, v, '#a9603f', 12); for (let i = 0; i < 9; i++) b.ball(.15, u + Math.sin(i * 2.4) * .17, .55 + (i % 3) * .14, v + Math.cos(i * 2.4) * .17, ['#4e6b39', '#5f7f43', '#436034'][i % 3]);
    prop(u, v, .34, .34, .01, 1.0, 22, { core: [.24, .5], mat: 'ceramic' });
  }

  // ---- the stalls of the Wednesday market along the east side: a table of crates under a white gazebo
  const produce = [['#c9362a', '#e2702a', '#7fa63a'], ['#e8c35a', '#d9a35a', '#b9732f'], ['#4e7a32', '#6a3f8a', '#e2702a']];
  [5.4, 10.6, 15.8].forEach((v, n) => {
    const u = 21.3;
    b.box(.8, .04, 2.2, u, .78, v, '#d9cdb4'); b.box(.82, .42, 2.22, u, .56, v, ['#2f5d38', '#8a5a2a', '#5b3d6a'][n]); for (const x of [-.34, .34]) for (const z of [-1.04, 1.04]) b.box(.05, .76, .05, u + x, .39, v + z, IRON);
    prop(u, v, .42, 1.12, .01, .8, 24);
    [-.7, 0, .7].forEach((dz, k) => { b.box(.56, .16, .5, u, .885, v + dz, WOODD); for (let i = 0; i < 12; i++) b.ball(.065, u - .18 + (i % 3) * .18, .985, v + dz - .17 + Math.floor(i / 3) * .11, produce[n][(k + (i > 8 ? 1 : 0)) % 3]);
      prop(u, v + dz, .29, .26, .8, 1.06, 3, { floor: 0 });      /* rests on the table: if that goes, so does the crate */ });
    stalls.push({ u: u + .85, v });
    // the gazebo: four legs and a roof, one thing when it goes over
    const g = new THREE.Group(); g.position.set(u + .15, 0, v); root.add(g);
    for (const x of [-1.35, 1.35]) for (const z of [-1.35, 1.35]) { const m = builder(atlas); m.box(.05, 2.25, .05, x, 1.125, z, STEEL); m.finish(g, LEVEL, null); }
    { const m = builder(atlas); for (const z of [-1.35, 1.35]) m.box(2.8, .22, .03, 0, 2.3, z, '#efece4'); for (const x of [-1.35, 1.35]) m.box(.03, .22, 2.72, x, 2.3, 0, '#efece4');
      m.shape(new THREE.ConeGeometry(1.98, .7, 4, 1, true), 0, 2.76, 0, '#f4f1e9', Math.PI / 4); const under = new THREE.ConeGeometry(1.96, .68, 4, 1, true); under.index.array.reverse(); under.attributes.normal.array.forEach((q, i, a) => a[i] = -q); m.shape(under, 0, 2.75, 0, '#ddd8cc', Math.PI / 4); m.finish(g, LEVEL, null); }
    registerProp(ctx, g, { mass: 30, mat: 'metal' });
  });
  b.card('market', 2.5, .6, 19.93, 2.22, 10.6, -Math.PI / 2);

  // ---- the bike workshop under the west gallery
  { const x = -4.1, z = 25.6;
    b.box(.7, .06, 1.8, x, .9, z, WOODD); for (const dx of [-.3, .3]) for (const dz of [-.85, .85]) b.box(.05, .88, .05, x + dx, .45, z + dz, IRON); b.box(.66, .03, 1.7, x, .3, z, WOODD);
    b.box(.3, .2, .45, x, 1.03, z - .5, '#b8322a'); b.cyl(.05, .05, .18, x + .1, 1.02, z + .1, STEEL); b.box(.3, .025, .05, x, .945, z + .45, STEEL, .5); b.box(.26, .025, .04, x, .945, z + .65, STEEL, -.3);
    prop(x, z, .37, .92, .01, 1.15, 34);
    const wheel = (u, y, v, ry) => { b.shape(new THREE.TorusGeometry(.3, .022, 6, 22), u, y, v, '#1d1c1b', ry); b.shape(new THREE.TorusGeometry(.265, .009, 4, 22), u, y, v, STEEL, ry); for (let i = 0; i < 4; i++) b.box(.004, .53, .004, u, y, v, STEEL, 0, 0, i * .785); };
    for (const [v, y] of [[24.6, 1.75], [25.4, 2.05], [26.2, 1.75], [27, 2.05]]) wheel(-4.53, y, v, Math.PI / 2);
    // a stand with a bare frame clamped to it
    const sx = -2.1, sz = 27.4; b.cyl(.025, .025, 1.3, sx, .66, sz, IRON); for (let i = 0; i < 3; i++) b.box(.72, .03, .04, sx, .03, sz, IRON, i * 1.047);
    const tube = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); b.cyl(.018, .018, l, sx, (p[1] + q[1]) / 2, sz + (p[0] + q[0]) / 2, '#2d6fb0', 6, 0, Math.atan2(dx, dy)); };
    tube([-.36, .9], [0, .98]); tube([0, .98], [.02, 1.34]); tube([0, .98], [.44, 1.34]); tube([.02, 1.3], [.44, 1.34]); tube([-.36, .9], [.02, 1.3]); tube([.44, 1.34], [.5, 1.06]); b.box(.08, .04, .24, sx, 1.4, sz + .03, '#1d1c1b');
    prop(sx, sz, .3, .55, .01, 1.45, 9);
    b.cyl(.2, .17, .4, -3.9, .2, 28, '#4a5a66', 12); prop(-3.9, 28, .21, .21, .01, .42, 4);
  }

  // ---- the bar (no photograph of the inside was found: a plausible self-managed bar)
  { const { u0, u1, v0, v1, h } = BAR, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    for (let x = u0; x < u1 - .01; x += (u1 - u0) / 7) b.box((u1 - u0) / 7 - .008, .03, v1 - v0, x + (u1 - u0) / 14, .034, cv, ['#8a6744', '#93704c', '#7f5e3e'][Math.round((x - u0) * 7) % 3]);
    b.box(.06, h, v1 - v0, u0 + .03, h / 2, cv, '#8f3b2e'); b.box(u1 - u0, h, .06, cu, h / 2, v0 + .03, '#e6cf9a'); b.box(u1 - u0, h, .06, cu, h / 2, v1 - .03, '#e6cf9a');
    b.box(.06, h, BAR.door[0] - v0, u1 - .03, h / 2, (v0 + BAR.door[0]) / 2, '#e6cf9a'); b.box(.06, h, v1 - BAR.door[1], u1 - .03, h / 2, (v1 + BAR.door[1]) / 2, '#e6cf9a'); b.box(.06, h - 2.7, BAR.door[1] - BAR.door[0], u1 - .03, (h + 2.7) / 2, (BAR.door[0] + BAR.door[1]) / 2, '#e6cf9a');
    b.box(u1 - u0, .08, v1 - v0, cu, h + .04, cv, '#d8c9a4'); for (let z = v0 + 1; z < v1; z += 1.6) b.box(u1 - u0, .2, .16, cu, h - .1, z, WOODD);
    for (const z of [16.4, 19.6, 22.4]) { b.cyl(.008, .008, .5, -6.6, h - .25, z, IRON); b.cyl(.2, .08, .16, -6.6, h - .56, z, '#2f6b4a', 14); b.glow(.08, .06, .08, -6.6, h - .65, z, '#ffd99a'); }
    // the counter: pallet-wood front, dark top, taps, coffee machine; shelves of bottles behind
    const C = -7.85, c0 = 18.9, c1 = 22.9, cm = (c0 + c1) / 2;
    for (let i = 0; i < 16; i++) b.box(.06, 1.02, .22, C + .27, .53, c0 + .125 + i * .25, ['#c28a4c', '#a8743e', '#8f5f34', '#2f6b4a', '#b8392e'][(i * 3) % 5]);
    b.box(.55, 1.02, .06, C, .53, c0 + .03, WOODD); b.box(.55, 1.02, .06, C, .53, c1 - .03, WOODD); b.box(.82, .06, c1 - c0 + .1, C + .04, 1.08, cm, '#2a2320');
    b.box(.36, .4, .6, C - .02, 1.31, c0 + .6, STEEL); b.box(.38, .07, .62, C - .02, 1.54, c0 + .6, IRON); b.cyl(.03, .03, .3, C, 1.26, 21.2, STEEL); b.cyl(.04, .04, .55, C, 1.42, 21.2, STEEL, 8, 0, Math.PI / 2);
    for (const [k, c] of [[-.2, '#b8392e'], [0, '#e8c35a'], [.2, '#2f6b4a']]) b.box(.05, .16, .06, C + .03, 1.55, 21.2 + k, c);
    for (let i = 0; i < 6; i++) b.cyl(.035, .028, .1, C - .15, 1.16, 22 + i * .11, '#e9eef0', 8);
    b.box(.34, .9, 4.2, u0 + .23, .45, cm, WOODD);
    const COL = ['#3c6850', '#8a5a32', '#d3a850', '#a8402e', '#d9d5c4', '#1f4a2a'];
    [1.35, 1.8, 2.25].forEach((y, j) => { b.box(.24, .035, 3.8, u0 + .18, y, cm, WOODL); for (let z = c0 + .2, i = j * 2; z < c1 - .2; z += .14, i++) { b.cyl(.043, .043, .22, u0 + .2, y + .13, z, COL[(i * 5 + (i >> 2)) % 6], 6); b.cyl(.016, .016, .09, u0 + .2, y + .28, z, COL[(i * 5) % 6], 5); } });
    b.card('chalk', .8, 1.3, u0 + .08, 1.9, v0 + 2.6, Math.PI / 2); b.card('cat', 2.1, 1.5, cu, 1.9, v0 + .07); b.card('poster', .55, 1.08, -5.6, 1.8, v1 - .07, Math.PI); b.card('poster', .55, 1.08, -6.5, 1.9, v1 - .07, Math.PI);
    const stool = (x, z, tx, tz) => { b.cyl(.17, .17, .045, x, .47, z, WOODL, 12); for (let i = 0; i < 4; i++) b.box(.03, .45, .03, x + Math.cos(i * 1.571) * .11, .23, z + Math.sin(i * 1.571) * .11, IRON); prop(x, z, .18, .18, .01, .5, 3.5); seat(x, z, tx, tz, .49); };
    const table = (x, z) => { b.cyl(.34, .34, .035, x, .75, z, WOODL, 16); b.cyl(.03, .03, .72, x, .37, z, IRON); b.cyl(.22, .24, .03, x, .03, z, IRON, 12); prop(x, z, .34, .34, .01, .78, 8); };
    for (const [x, z] of [[-5.75, 15.6], [-8.1, 15.8], [-5.7, 22.6]]) { table(x, z); stool(x, z - .62, x, z); stool(x, z + .62, x, z); }
    // a sofa by the door to the way in
    b.box(1.9, .34, .7, -7.9, .27, v0 + .48, '#7a4a62'); b.box(1.9, .5, .18, -7.9, .68, v0 + .18, '#6a3f55'); for (const s of [-1, 1]) b.box(.16, .58, .7, -7.9 + s * .95, .39, v0 + .48, '#6a3f55');
    prop(-7.9, v0 + .46, 1.05, .39, .04, .94, 45); for (const k of [-.45, .45]) seats.push({ x: -7.9 + k, z: v0 + .55, a: 0, h: .46, spare: k > 0 });
    b.box(.12, .03, .2, C + .15, 1.125, 20.3, IRON); b.ball(.07, C + .15, 1.18, 20.3, '#e8861c'); prop(C + .15, 20.3, .09, .12, 1.1, 1.26, .8, { floor: 1.11 });
  }
  return { specs, seats, stalls };
}

// bunting strung across the courtyard and the banner hung in one of the arches: overhead, out of reach
export function drawHanging(b) {
  const sag = (t) => 6.25 - Math.sin(t * Math.PI) * .95;
  const tri = (s) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.14, 0, 0, 0, -.3, 0, .14, 0, 0, .14, 0, 0, 0, -.3, 0, -.14, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3)); return g; };
  for (const [v0, v1] of [[5, 9], [13, 10], [17, 21], [27, 23]]) {
    const N = 26, P = i => [W * i / N, sag(i / N), v0 + (v1 - v0) * i / N];
    for (let i = 0; i < N; i++) { const [a, ya, za] = P(i), [c, yc, zc] = P(i + 1), l = Math.hypot(c - a, zc - za), ry = Math.atan2(-(zc - za), c - a);
      b.box(Math.hypot(l, yc - ya), .012, .012, (a + c) / 2, (ya + yc) / 2, (za + zc) / 2, '#4a453c', ry, Math.atan2(yc - ya, l));
      for (const k of [.25, .75]) b.shape(tri(), a + (c - a) * k, ya + (yc - ya) * k, za + (zc - za) * k, (i * 2 + (k > .5)) % 2 ? '#e8c230' : '#3f8a46', ry); }
  }
  b.card('banner', 5.4, .8, W * .3, 3.75, .34);
  for (const s of [-2.7, 2.7]) b.box(.02, .5, .02, W * .3 + s, 4.35, .32, IRON);
}
