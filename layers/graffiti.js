// The walls of the university quarter as they really look round Piazza Verdi: painted political writings, hammers and
// sickles, tags, flyers and stickers, and bed sheets hung from the porticoes. Only plain university-quarter walls listed
// here are painted: no memorial, plaque, church or monument, and nothing round the door and plaques of La Scuderia.
// Two draw calls (paint on the walls, hanging cloth), built once; no per-frame work beyond showing and hiding them.
import * as THREE from 'three';
import { graffitiAtlas } from '../lib/graffiti-art.js';
import { muralAtlas } from '../lib/mural-art.js';
import { openable } from '../lib/openings.js';
import { prewarm, deferBoot } from '../lib/prewarm.js';

// Walls as footprint edges of real buildings: [from, to] as in the map data, the side they are seen from, and the depth
// of the wall behind the line a -> b (0: the line is the wall itself).
export const WALLS = {
  scuderie: { a: [608.05, -243.9], b: [627.9, -254.28], see: [610, -262], of: [604.4, -245.6], porch: true },      // back wall of the portico of the Scuderie
  zamboni:  { a: [580.82, -265.63], b: [521.84, -234.58], see: [550, -240], of: [524.3, -232.6], porch: true },   // long portico of Via Zamboni
  west:     { a: [544.6, -306.5], b: [582.8, -263.4], see: [590, -295], of: [524.3, -232.6] },                    // west side of the square
  corner:   { a: [582.7, -233.6], b: [598.89, -242.55], see: [588, -250], of: [604.4, -245.6], porch: true, depth: 3.2 },   // towards Via Zamboni, up to the passage: back wall of the arcade
  east:     { a: [639.1, -281.1], b: [667.4, -298.3], see: [645, -300], of: [639.1, -281.1] },
  teatro:   { a: [591.5, -273.6], b: [632, -295], see: [600, -262], of: [591.5, -273.6], porch: true, depth: 4.4 },   // back wall of the arcade of the Teatro Comunale
  muralL:   { a: [639.1, -281.1], b: [648.1, -271.2], see: [630, -268], of: [639.1, -281.1] },   // the red mural corner: towards Via Zamboni
  muralR:   { a: [641.1, -264.8], b: [648.1, -271.2], see: [630, -268], of: [641.1, -264.8] },   // and next to the Scuderie
  petroniA: { a: [614.42, -237.51], b: [624.32, -224.76], see: [606, -222], of: [620.1, -241.3], porch: true },
  petroniB: { a: [628.91, -218.86], b: [642.99, -200.38], see: [626, -204], of: [626.6, -217.1], porch: true },
};
// [wall, metres from its left end as you face it, height of the centre, height, piece, tilt]
const PAINT = [
  // portico of the Scuderie (the left end is the Via Zamboni side)
  ['scuderie', 1.6, 1.45, 1.25, 'freeRed'], ['scuderie', 3.3, 1.5, .85, 'falce'], ['scuderie', 5.2, 1.2, 1.25, 'scraps0'], ['scuderie', 4.9, 1.45, .62, 'flyer0', .03], ['scuderie', 5.45, 1.38, .62, 'flyer1', -.04],
  ['scuderie', 7.6, 1.55, .7, 'tag0'], ['scuderie', 10, 1.4, 1.2, 'guerra'], ['scuderie', 11.9, 1.6, .62, 'flyer4'], ['scuderie', 12.4, 1.55, .62, 'flyer1', .05], ['scuderie', 14.6, 1.35, .9, 'affitti'],
  ['scuderie', 17, 1.6, .75, 'tag2', .06], ['scuderie', 18.9, 1.5, .75, 'falceRing'], ['scuderie', 20.6, 1.4, .95, 'libera'], ['scuderie', 20.5, .45, .5, 'tag5'],
  // Via Zamboni portico (the left end is towards the square)
  ['zamboni', 2.4, 1.5, 1.15, 'guerra'], ['zamboni', 4.3, 1.35, .7, 'falce'], ['zamboni', 6.5, 1.55, .65, 'tag4'], ['zamboni', 8.8, 1.45, 1.1, 'freeRed'], ['zamboni', 11, 1.35, 1.35, 'corteo'],
  ['zamboni', 13.4, 1.55, .62, 'flyer1'], ['zamboni', 13.9, 1.5, .62, 'flyer0', -.03], ['zamboni', 14.45, 1.56, .62, 'flyer4', .04], ['zamboni', 16.5, 1.4, .95, 'libera'], ['zamboni', 19.4, 1.5, .6, 'freeBlack'],
  ['zamboni', 22.3, 1.3, .9, 'casa'], ['zamboni', 24.4, 1.45, .8, 'falceBlack'], ['zamboni', 27, 1.5, .9, 'studio'], ['zamboni', 30.4, 1.45, 1, 'freeGaza'], ['zamboni', 34, 1.4, .9, 'resist'],
  ['zamboni', 38.5, 1.5, .55, 'antifa'], ['zamboni', 43, 1.4, .9, 'affitti'], ['zamboni', 48, 1.5, .8, 'falceRing'], ['zamboni', 53, 1.45, .9, 'freeRed'], ['zamboni', 58, 1.35, 1, 'guerra'],
  // west side of the square: the big writings (left end is the north one)
  ['west', 7, 1.3, .9, 'notav'], ['west', 12, 1.45, 1.35, 'resist'], ['west', 17.5, 1.7, 1.3, 'falceRing'], ['west', 23.5, 1.35, 1.55, 'libera'], ['west', 29, 1.2, 1, 'saperi'],
  ['west', 34, 1.5, 1.6, 'freeRed'], ['west', 37.2, 1.4, 1, 'falce'], ['west', 41.5, 1.25, .75, 'freeBlack'], ['west', 45.8, 1.4, 1.25, 'verdi'], ['west', 49.3, 1.5, 1.2, 'casa'],
  ['west', 26.3, 1.5, .66, 'flyer2', .03], ['west', 26.9, 1.46, .66, 'flyer5', -.05], ['west', 39.4, 1.5, .66, 'flyer1'],
  // south-west front, seen from Via Zamboni
  // (the first eight metres from the passage are Bar Freud's doors, layers/freud.js: nothing is painted there)
  ['corner', 12, 1.4, 1.05, 'studio'], ['corner', 15, 1.45, .7, 'tag3'], ['corner', 17, 1.5, .62, 'flyer4'],
  // east of the square, along Via Zamboni
  ['east', 3, 1.4, 1.1, 'affitti'], ['east', 7.5, 1.5, .95, 'falce'], ['east', 11.5, 1.3, 1.05, 'libera'], ['east', 17, 1.45, .75, 'antifa'], ['east', 23, 1.4, 1.1, 'freeRed'], ['east', 28.5, 1.5, .7, 'tag6'],
  // Teatro Comunale: ten bays of 4.58 m; on the piers between the openings, and under the window sills
  ...[['freeRed', 1.3], ['falce', 1.1], ['guerra', 1.5], ['tag1', 1], ['falceRing', 1.2], ['antifa', .8], ['freeBlack', .9], ['tag3', 1], ['resist', 1.4]].map(([piece, h], i) => ['teatro', 4.58 * (i + 1), 1.65, h, piece, 0, 1.55]),
  // under the sills there are the theatre's notice cases, so the second row sits low on the piers
  ...[['libera', 1], ['freeGaza', 3], ['affitti', 4], ['verdi', 6], ['saperi', 7], ['casa', 9]].map(([piece, k]) => ['teatro', 4.58 * k, .6, .8, piece, 0, 1.5]),
  // Via Petroni
  ['petroniA', 3, 1.4, .85, 'casa'], ['petroniA', 6, 1.5, .7, 'tag1'], ['petroniA', 9, 1.4, .8, 'falce'], ['petroniA', 12, 1.35, .9, 'freeGaza'],
  ['petroniB', 3.5, 1.45, .75, 'tag4'], ['petroniB', 8, 1.4, .9, 'affitti'], ['petroniB', 13, 1.5, .62, 'flyer0'], ['petroniB', 13.6, 1.46, .62, 'flyer2', .05], ['petroniB', 18, 1.45, .8, 'falceBlack'],
];
// Bed sheets and flags: [wall, metres along, height of the top edge, width, piece]
const HUNG = [
  ['west', 20, 5.7, 4.3, 'bFree'], ['west', 39, 5.6, 4, 'bCasa'], ['west', 30, 5.4, 2.1, 'flag'],
  ['corner', 9, 5.3, 2.8, 'bGaza'], ['east', 14, 5.5, 3, 'bGuerra'], ['east', 25, 5.2, 1.5, 'flag'],
];
// The front of the Scuderie: its columns stand every 3.765 m from the Via Zamboni end, 0.3 m behind the facade line
const FRONT = { a: [604.4, -245.6], b: [641.1, -264.8], bay: 41.42 / 11, setback: .3, r: .25, spring: 2.76 };
const ARCH_SHEETS = [[2, 'bFree'], [5, 'bGuerra']];          // bays hung with a sheet between two columns

export async function add(ctx) {
  const { scene, uniforms } = ctx;
  const { canvas, cells } = graffitiAtlas();
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  ctx.renderer.initTexture(map);          // upload now, not on the first frame that sees it
  // Lit like the walls below: sun and lamps, plus the warm night light that the portico walls carry in their own shader
  const material = (paint, tex = map) => {
    const m = new THREE.MeshLambertMaterial({ map: tex, transparent: paint, depthWrite: !paint, alphaTest: paint ? .02 : .4, polygonOffset: paint, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.onBeforeCompile = s => {
      s.uniforms.uNight = uniforms.uNight;
      s.vertexShader = 'attribute float aGlow; varying float vGlow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
      s.fragmentShader = 'uniform float uNight; varying float vGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.6,.3) * vGlow * uNight;');
    };
    return m;
  };
  // All three materials (and the mural's texture) exist from the start; only the geometry waits for the square to be near.
  const muralArt = muralAtlas(), muralTex = new THREE.CanvasTexture(muralArt.canvas);
  muralTex.colorSpace = THREE.SRGBColorSpace; muralTex.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  ctx.renderer.initTexture(muralTex);
  const paintMat = material(true), clothMat = material(false), muralMat = openable(material(false, muralTex));
  {
    const g = new THREE.BufferGeometry(), n = 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), glow = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = i; nor[i * 3 + 2] = 1; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    if (ctx.terrain) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setIndex([0, 1, 2]);
    const kit = new THREE.Group(); for (const m of [paintMat, clothMat, muralMat]) kit.add(new THREE.Mesh(g, m));
    deferBoot(ctx, 2400, () => prewarm(ctx, kit).finally(() => g.dispose()));
  }

  // The building each wall belongs to: its pieces must stand on the same level floor as the building (lib/terrain.js)
  const near = (p, q) => Math.abs(p[0] - q[0]) < .15 && Math.abs(p[1] - q[1]) < .15;
  const keyOf = corner => {
    for (const s of [...ctx.tiles.subs.values(), { b: (ctx.data?.buildings || []).filter(b => b.id === 148753535) }]) for (const b of s.b) if (b.k !== 'church' && b.p[0].some(p => near(p, corner))) {
      const c = b.p[0].reduce((t, p) => [t[0] + p[0] / b.p[0].length, t[1] + p[1] / b.p[0].length], [0, 0]);
      const key = Math.round(c[0] * 10) + ',' + Math.round(c[1] * 10);
      if (!ctx.terrain || ctx.terrain.floors?.has(key)) return key;
      if (b.id === 148753535) return 'slope';      // the theatre follows the ground, it has no level floor
    }
    return null;
  };
  // Frame of a wall as seen from its open side: origin at the left end, u to the right, n out of the wall
  const frame = (a, b, see) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];
    if ((see[0] - a[0]) * n[0] + (see[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]];
    const u = [n[1], -n[0]], o = (b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1] > 0 ? a : b;
    return { o, u, n, L, at: (s, out) => [o[0] + u[0] * s + n[0] * out, o[1] + u[1] * s + n[1] * out] };
  };

  function build() {
    const keys = {}; for (const [name, w] of Object.entries(WALLS)) if (!(keys[name] = keyOf(w.of))) return null;
    const frontKey = keyOf(FRONT.a); if (!frontKey) return null;
    const buffer = () => ({ pos: [], nor: [], uv: [], glow: [], ground: [], idx: [], parts: [] });
    const paint = buffer(), cloth = buffer();
    // A grid of nx x ny cells; f(s, t) -> [x, y, z, normal x, normal z] with s, t in 0..1
    const patch = (B, c, f, nx, ny, glow, key) => {
      const base = B.pos.length / 3, fl = ctx.terrain?.floors.get(key), from = B.idx.length;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const s = i / nx, t = j / ny, [x, y, z, ax, az] = f(s, t);
        B.pos.push(x, y, z); B.nor.push(ax, 0, az); B.uv.push(c.u0 + (c.u1 - c.u0) * s, c.v0 + (c.v1 - c.v0) * t); B.glow.push(glow);
        B.ground.push(fl && !fl.bend ? 4096 + fl.l + fl.gx * (x - fl.x) + fl.gz * (z - fl.z) : 0);
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = base + j * (nx + 1) + i; B.idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
      B.parts.push([from, B.idx.length]);      // one writing, sheet or cord: it comes down whole
    };
    // ---- paint and paper flat on the walls; later entries lie a hair further out, so that overlaps never fight
    let layer = 0;
    const flat = (name, s, y, h, piece, tilt = 0, fit = Infinity) => {      // fit: the widest it may be
      const w = WALLS[name], f = frame(w.a, w.b, w.see), c = cells[piece]; h = Math.min(h, fit / c.aspect); const width = h * c.aspect, out = .012 + (layer++ % 5) * .0015 - (w.depth || 0);
      if (s - width / 2 < 0 || s + width / 2 > Math.min(f.L, w.until ?? f.L)) return;
      const cos = Math.cos(tilt), sin = Math.sin(tilt);
      patch(paint, c, (a, b) => { const dx = (a - .5) * width, dy = (b - .5) * h, [x, z] = f.at(s + dx * cos - dy * sin, out); return [x, y + dx * sin + dy * cos, z, f.n[0], f.n[1]]; }, 1, 1, w.porch ? .2 : 0, keys[name]);
    };
    for (const p of PAINT) flat(...p);
    // small tags, stickers and torn paper in the gaps between the big pieces, the same every time
    let seed = 4271; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const [name, w] of Object.entries(WALLS)) {
      if (name === 'teatro' || name === 'corner' || name.startsWith('mural')) continue;          // doors, shop and awning: only the placed pieces
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      for (let s = 1; s < L - .8; s += 1.7 + R() * 1.6) {
        const k = R(), low = .42 + R() * .35, tilt = (R() - .5) * .16;
        if (k < .46) flat(name, s, low, .34 + R() * .22, 'tag' + Math.floor(R() * 8), tilt);
        else if (k < .6) flat(name, s, 1.55 + R() * .5, .5, 'stickers', tilt);
        else if (k < .7) flat(name, s, 1.9 + R() * .3, .34, 'doodle' + Math.floor(R() * 3), tilt);
        else if (k < .8) flat(name, s, 1.45, .8, 'notes');
        else if (k < .9) flat(name, s, 1 + R() * .5, .7, R() < .5 ? 'scraps0' : 'scraps1', tilt);
      }
    }
    // ---- flyers and notes wrapped round the columns of the Scuderie, between their iron straps
    const F = frame(FRONT.a, FRONT.b, [610, -262]);
    for (let k = 1; k <= 8; k++) {
      const u = FRONT.bay * k, cx = FRONT.a[0] + (FRONT.b[0] - FRONT.a[0]) * u / F.L - F.n[0] * FRONT.setback, cz = FRONT.a[1] + (FRONT.b[1] - FRONT.a[1]) * u / F.L - F.n[1] * FRONT.setback;
      const radius = y => FRONT.r * (1 - .1 * (y - .3) / (FRONT.spring - .82));
      const wrap = (piece, y, h, turn) => { const c = cells[piece], arc = Math.min(1.9, h * c.aspect / FRONT.r), mid = Math.atan2(F.n[1], F.n[0]) + turn;
        patch(paint, c, (a, b) => { const t = mid + (.5 - a) * arc, yy = y + (b - .5) * h, r = radius(yy) + .007; return [cx + Math.cos(t) * r, yy, cz + Math.sin(t) * r, Math.cos(t), Math.sin(t)]; }, 8, 1, .08, frontKey); };
      wrap(['flyer1', 'flyer0', 'flyer5', 'flyer4', 'flyer2', 'flyer3', 'flyer1', 'flyer0'][k - 1], 1.15 + (k % 3) * .03, .56, (k % 2 ? .25 : -.3));
      if (k % 2) wrap('stickers', 1.85, .34, -.3); else wrap('tag' + (k % 8), 1.82, .3, .2);
      if (k % 3 === 0) wrap('scraps1', .55, .38, .5);
    }
    // ---- hanging cloth: a few ripples that only stand out from the wall, and a top edge that sags between its ties
    const hang = (f, s, top, width, out, piece, key, back) => {
      const c = cells[piece], h = width / c.aspect, phase = s * 1.7;
      const shape = (a, b) => { const drop = 1 - b, sag = Math.sin(a * Math.PI) * .07 * width / 3, wave = (.5 + .5 * Math.sin(a * 11 + phase + drop * 2)) * (.02 + .08 * drop) + drop * drop * .03;
        return [s + (a - .5) * width, top - h * drop - sag, out + wave]; };
      patch(cloth, c, (a, b) => { const [u, y, o] = shape(a, b), [x, z] = f.at(u, o); return [x, y, z, f.n[0], f.n[1]]; }, 18, 4, 0, key);
      if (back) patch(cloth, cells.blank, (a, b) => { const [u, y, o] = shape(1 - a, b), [x, z] = f.at(u, o - .004); return [x, y, z, -f.n[0], -f.n[1]]; }, 18, 4, .15, key);
      for (const side of [-1, 1]) {      // the cords it is tied with
        const [u, y] = shape(side < 0 ? 0 : 1, 1), cord = cells.blank;
        patch(cloth, cord, (a, b) => { const [x, z] = f.at(u + side * b * .16 + (a - .5) * .016, out + .004 - b * (back ? 0 : out - .02)); return [x, y + b * .3, z, f.n[0], f.n[1]]; }, 1, 1, 0, key);
      }
    };
    for (const [name, s, top, width, piece] of HUNG) { const w = WALLS[name]; hang(frame(w.a, w.b, w.see), s, top, width, .14, piece, keys[name]); }
    // between two columns, inside the arch; seen from the square, with the blank side towards the portico
    for (const [bay, piece] of ARCH_SHEETS) {
      // u of `frame` runs left to right as seen from the square, which here is from the Via Zamboni end
      const u = FRONT.bay * (bay + .5), s = (F.o === FRONT.a) ? u : F.L - u;
      hang(F, s, 3.6, FRONT.bay - .75, -.24, piece, frontKey, true);
    }
    const mesh = (B, mat) => {
      const g = new THREE.BufferGeometry();
      for (const [n, a, k] of [['position', B.pos, 3], ['normal', B.nor, 3], ['uv', B.uv, 2], ['aGlow', B.glow, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
      if (ctx.terrain) g.setAttribute('aGround', new THREE.Float32BufferAttribute(B.ground, 1));
      g.setIndex(B.idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.userData.parts = B.parts; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); return m;
    };
    // ---- the mural, one panel per wall, and its two banners (their own texture)
    const mural = buffer();
    const panel = (name, piece, s0, s1, y0, y1, out) => { const w = WALLS[name], f = frame(w.a, w.b, w.see);
      patch(mural, muralArt.cells[piece], (a, b) => { const [x, z] = f.at(s0 + (s1 - s0) * a, out); return [x, y0 + (y1 - y0) * b, z, f.n[0], f.n[1]]; }, 8, 1, .05, keys[name]); };
    for (const [name, piece] of [['muralL', 'left'], ['muralR', 'right']]) { const w = WALLS[name], L = frame(w.a, w.b, w.see).L; panel(name, piece, 0, L, 0, 3.3, .04); }
    panel('muralL', 'sheet', 6.2, 9, 3.05, 4.45, .09);
    panel('muralR', 'yellow', .25, 1, 3.5, 5.8, .09);
    // openable: while the UniBo Store is open its doorway is cut through the shutter painted here (layers/unibostore.js)
    const big = mesh(mural, muralMat); big.name = 'mural';
    const walls = mesh(paint, paintMat), sheets = mesh(cloth, clothMat);
    walls.name = 'graffiti'; sheets.name = 'banners';
    return [walls, sheets, big];
  }

  let meshes = null, wait = 0;
  // takes down whatever writing, poster or sheet has any point for which `gone(x, y above the ground, z)` is true
  function strip(gone) {
    for (const m of meshes || []) {
      const g = m.geometry, P = g.attributes.position, I = g.index.array; let cut = false;
      for (const [from, to] of m.userData.parts) {
        let hit = false;
        for (let t = from; t < to && !hit; t += 3) {
          const a = I[t], b = I[t + 1], c = I[t + 2]; if (a === b && b === c) continue;
          for (let i = 0; i <= 6 && !hit; i++) for (let j = 0; j <= 6 - i && !hit; j++) { const u = i / 6, v = j / 6, w = 1 - u - v;
            hit = gone(P.getX(a) * w + P.getX(b) * u + P.getX(c) * v, P.getY(a) * w + P.getY(b) * u + P.getY(c) * v, P.getZ(a) * w + P.getZ(b) * u + P.getZ(c) * v); }
        }
        if (hit) { for (let t = from; t < to; t += 3) I[t + 1] = I[t + 2] = I[t]; cut = true; }
      }
      if (cut) g.index.needsUpdate = true;
    }
  }
  // an explosion at (x, y, z) takes off what is within r of it, wall or no wall
  const scrape = (x, y, z, r) => strip((a, b, c) => Math.hypot(a - x, b - y, c - z) < r);
  return dt => {
    const p = ctx.camera.position, d = Math.hypot(p.x - 595, p.z + 260);
    // built once the buildings round the square are standing, so that nothing ever hangs in empty air
    if (!meshes) { if (d < 500 && (wait -= dt) <= 0) { wait = .25; meshes = build(); if (meshes) ctx.graffiti = { scrape, strip, triangles: meshes.reduce((t, m) => t + m.geometry.index.count / 3, 0) }; } return; }
    // beyond this the pieces are only a few pixels, lost in the haze
    const see = d < 450 && p.y < 250;
    for (const m of meshes) m.visible = see;
  };
}
