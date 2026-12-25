// Builds the human body as lofted rings (like a tailor's dummy): anatomy first, clothes as slightly larger shells.
// Rest pose: 1.75 m tall, standing, arms down, facing -z, feet at y = 0. The vertex shader (people-shader.js) bends it.
// Per-vertex data: aB = (bone, second bone, weight of the second, colour id + 16 * optional-part id)
import * as THREE from 'three';
export const BONE = { pelvis: 0, torso: 1, head: 2, uaL: 3, faL: 4, hdL: 5, uaR: 6, faR: 7, hdR: 8, thL: 9, shL: 10, ftL: 11, thR: 12, shR: 13, ftR: 14 };
export const COL = { skin: 0, hair: 1, top: 2, bottom: 3, shoe: 4, accent: 5, bag: 6, dark: 7, drink: 8, steel: 9 };
// Optional parts are in every mesh and folded away in the shader unless the person has them (bit = id - 1); 16+ are hair styles
export const PART = { phone: 1, shopping: 2, backpack: 3, handbag: 4, cap: 5, sunhat: 6, stick: 7, camera: 8, glasses: 9, drink: 10, beard: 11, helmet: 12, visor: 13 };
export const HAIR = { short: 0, curly: 1, long: 2, bob: 3, tail: 4, bun: 5, fringe: 6, crew: 7 };
const S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;

export class Parts {
  constructor(level) { this.level = level; this.p = []; this.b = []; this.n = []; this.i = []; }
  // grid: rows of points (closed rings), optional end caps; smooth normals; orientation fixed by the sign of the volume
  grid(rows, meta, capA, capB) {
    const o = this.p.length / 3, n = rows[0].length, idx = [], pts = rows.flat();
    for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) { const a = (r-1)*n+k, b = (r-1)*n+(k+1)%n, c = r*n+k, d = r*n+(k+1)%n; idx.push(a, b, c, b, d, c); }
    const cap = (row, flip) => { const m = [0, 0, 0]; row.forEach(q => { for (let j = 0; j < 3; j++) m[j] += q[j] / n; }); return m; };
    if (capA) { const m = capA === true ? cap(rows[0]) : capA, c = pts.push(m) - 1; for (let k = 0; k < n; k++) idx.push(c, (k+1)%n, k); }
    if (capB) { const R = (rows.length-1)*n, m = capB === true ? cap(rows.at(-1)) : capB, c = pts.push(m) - 1; for (let k = 0; k < n; k++) idx.push(c, R+k, R+(k+1)%n); }
    let vol = 0; for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [pts[idx[t]], pts[idx[t+1]], pts[idx[t+2]]]; vol += a[0]*(b[1]*c[2]-b[2]*c[1]) - a[1]*(b[0]*c[2]-b[2]*c[0]) + a[2]*(b[0]*c[1]-b[1]*c[0]); }
    const N = pts.map(() => [0, 0, 0]);
    for (let t = 0; t < idx.length; t += 3) { if (vol < 0) [idx[t+1], idx[t+2]] = [idx[t+2], idx[t+1]]; const [a, b, c] = [pts[idx[t]], pts[idx[t+1]], pts[idx[t+2]]], u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]], m = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]; for (const q of [idx[t], idx[t+1], idx[t+2]]) for (let j = 0; j < 3; j++) N[q][j] += m[j]; }
    pts.forEach((q, k) => { const l = Math.hypot(...N[k]) || 1; this.p.push(...q); this.n.push(N[k][0]/l, N[k][1]/l, N[k][2]/l); const m = meta(q); this.b.push(m[0], m[1], m[2], m[3]); });
    for (const k of idx) this.i.push(o + k);
  }
  pick(rings) { return rings.filter(r => (r.q || 0) <= 2 - this.level); }
  // rings stacked along y: { y, x, z, rx, f (front), b (back), q (0 always, 1 not in the far version, 2 only close up) }
  tube(rings, seg, meta, capA = true, capB = true, squash = 1) {
    this.grid(this.pick(rings).map(r => Array.from({ length: seg }, (_, k) => { const t = k / seg * Math.PI * 2, s = Math.sin(t), c = Math.cos(t), e = a => Math.sign(a) * Math.abs(a) ** squash; return [(r.x || 0) + r.rx * e(s), r.y, (r.z || 0) - (c > 0 ? r.f ?? r.rx : r.b ?? r.f ?? r.rx) * e(c)]; })), meta, capA, capB);
  }
  // rings stacked along z (shoes)
  shoe(x, rings, seg, meta) { this.grid(this.pick(rings).map(r => Array.from({ length: seg }, (_, k) => { const t = k / seg * Math.PI * 2, s = Math.sin(t), c = Math.cos(t); return [x + (r.x || 0) + r.w * Math.sign(s) * Math.abs(s) ** .7, r.y0 + (r.y1 - r.y0) * (.5 + .5 * Math.sign(c) * Math.abs(c) ** .7), r.z]; })), meta, true, true); }
  box(cx, cy, cz, w, h, d, meta) { const g = new THREE.BoxGeometry(w, h, d).translate(cx, cy, cz), o = this.p.length / 3, m = meta([cx, cy, cz]); this.p.push(...g.attributes.position.array); this.n.push(...g.attributes.normal.array); for (let i = 0; i < 24; i++) this.b.push(...m); for (const k of g.index.array) this.i.push(o + k); }
  geometry() { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(this.b, 4)); g.setIndex(this.i); return g; }
}

// ---- head: half-widths, front and back depth at each height
const HEAD = [[1.518, .026, .050, .020], [1.528, .041, .082, .030], [1.545, .051, .0935, .042], [1.563, .058, .0945, .060], [1.585, .0635, .0935, .076], [1.61, .0685, .0935, .089], [1.632, .0715, .0915, .096], [1.65, .0735, .0895, .100], [1.672, .0750, .0935, .102], [1.70, .0745, .0915, .101], [1.722, .0695, .083, .094], [1.74, .058, .067, .079], [1.753, .038, .043, .052], [1.76, .012, .014, .016]];
function headAt(y) { let i = 0; while (i < HEAD.length - 2 && y > HEAD[i+1][0]) i++; const a = HEAD[i], b = HEAD[i+1], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }
// squarer than an ellipse so that the face has a front and cheeks
const headPt = (y, th, grow = 0) => { const [rx, f, b] = headAt(y), s = Math.sin(th), c = Math.cos(th), front = c > 0, p = front ? .86 : 1; return [(rx + grow) * Math.sign(s) * Math.abs(s) ** p, y, -((front ? f : b) + grow) * Math.sign(c) * Math.abs(c) ** p]; };
function face([x, y, z], woman) {                           // nose, eye sockets, lips, chin: only on the front
  if (z > -.04) return [x, y, z];
  const g = (v, s) => Math.exp(-((v / s) ** 2)), ax = Math.abs(x);
  const ridge = S(1.668, 1.612, y) * S(1.598, 1.609, y);          // grows downwards, ends under the tip
  z -= g(x, .0125 + .004 * S(1.64, 1.61, y)) * ridge * (woman ? .0225 : .029);
  z += g(ax - .031, .017) * g(y - 1.650, .012) * .0085;           // sockets
  z -= g(ax - .03, .024) * g(y - 1.673, .008) * (woman ? .0008 : .0028);            // brow
  z -= g(x, .021) * g(y - 1.584, .009) * (woman ? .006 : .0045);                   // lips
  z -= g(x, .02) * g(y - 1.540, .013) * .005;                     // chin
  z += g(ax - .045, .016) * g(y - 1.585, .02) * .003;             // under the cheekbones
  return [x, y, z];
}
function head(P, sex) {
  const L = P.level, seg = [24, 10, 5][L], meta = () => [BONE.head, BONE.head, 0, COL.skin];
  const ys = L === 0 ? [1.518, 1.526, 1.538, 1.552, 1.566, 1.576, 1.584, 1.592, 1.6, 1.609, 1.618, 1.63, 1.642, 1.65, 1.66, 1.672, 1.69, 1.712, 1.735, 1.752] : L === 1 ? [1.52, 1.54, 1.575, 1.61, 1.65, 1.69, 1.73, 1.753] : [1.52, 1.56, 1.66, 1.74];
  const th = Array.from({ length: seg }, (_, k) => { const t = k / seg * Math.PI * 2; return L ? t : t - .5 * Math.sin(t); });     // more columns on the face
  const slim = sex ? .955 : 1;
  P.grid(ys.map(y => th.map(t => { const q = L < 2 ? face(headPt(y, t), sex) : headPt(y, t); q[0] *= y < 1.62 ? slim * (sex ? lerp(.86, 1, S(1.52, 1.625, y)) : 1) : slim; return q; })), meta, true, [0, 1.761, 0]);
  if (L < 2) for (const s of [-1, 1]) P.grid([[0, .3], [.55, 1], [1, .62]].map(([o, r]) => Array.from({ length: L ? 5 : 8 }, (_, k) => { const t = k / (L ? 5 : 8) * Math.PI * 2; return [s * (.0665 * slim + o * .017), 1.643 + Math.cos(t) * .030 * r + (Math.cos(t) > 0 ? .003 : 0), .012 + Math.sin(t) * .017 * r + o * .007]; })), meta, true, true);
}
// Hair is a shell over the skull whose lower edge (hairline) depends on the direction: [angle from the front, height]
const LINE = {
  [HAIR.short]: { k: [[0, 1.712], [.55, 1.712], [.95, 1.69], [1.2, 1.648], [1.42, 1.66], [1.75, 1.672], [2.05, 1.62], [2.5, 1.575], [3.2, 1.565]], t: .011, top: .017 },
  [HAIR.crew]: { k: [[0, 1.718], [.6, 1.716], [.95, 1.695], [1.2, 1.655], [1.42, 1.665], [1.75, 1.675], [2.05, 1.63], [2.5, 1.59], [3.2, 1.58]], t: .0045, top: .006 },
  [HAIR.curly]: { k: [[0, 1.708], [.6, 1.702], [1.0, 1.68], [1.25, 1.635], [1.6, 1.63], [2.1, 1.59], [2.6, 1.56], [3.2, 1.555]], t: .026, top: .036, lump: .011 },
  [HAIR.long]: { k: [[0, 1.716], [.5, 1.711], [.9, 1.688], [1.08, 1.63], [1.28, 1.52], [1.6, 1.43], [2.4, 1.37], [3.2, 1.345]], t: .013, top: .015, drape: 1 },
  [HAIR.bob]: { k: [[0, 1.695], [.5, 1.692], [.8, 1.66], [1.0, 1.575], [1.3, 1.535], [2, 1.53], [3.2, 1.525]], t: .018, top: .018, drape: 1 },
  [HAIR.tail]: { k: [[0, 1.716], [.6, 1.71], [.95, 1.685], [1.3, 1.65], [1.7, 1.668], [2.1, 1.62], [3.2, 1.585]], t: .007, top: .010 },
  [HAIR.bun]: { k: [[0, 1.716], [.6, 1.71], [.95, 1.685], [1.3, 1.65], [1.7, 1.668], [2.1, 1.62], [3.2, 1.585]], t: .007, top: .011 },
  [HAIR.fringe]: { k: [[0, 1.76], [.9, 1.74], [1.15, 1.66], [1.42, 1.66], [1.75, 1.672], [2.05, 1.62], [2.5, 1.575], [3.2, 1.565]], t: .009, top: .009, open: 1.712 },
};
// the nun's veil and the white coif under it are shaped like heads of hair, in cloth colours
LINE.veil = { k: [[0, 1.714], [.6, 1.708], [1.0, 1.69], [1.2, 1.60], [1.35, 1.46], [1.7, 1.40], [2.4, 1.35], [3.2, 1.30]], t: .024, top: .026, drape: 1 };
LINE.coif = { k: [[0, 1.696], [.5, 1.69], [.85, 1.655], [1.05, 1.56], [1.35, 1.50], [3.2, 1.50]], t: .012, top: .014, drape: 1 };
function hair(P, style, code = COL.hair + 16 * (16 + style)) {
  const L = P.level, h = LINE[style], seg = [20, 9, 5][L], rows = [7, 3, 2][L];
  const line = a => { let i = 0; while (i < h.k.length - 2 && a > h.k[i+1][0]) i++; const [p, q] = [h.k[i], h.k[i+1]]; return lerp(p[1], q[1], Math.max(0, Math.min(1, (a - p[0]) / (q[0] - p[0])))); };
  const pt = (v, k) => {                             // v = 0 at the hairline, 1 at the crown
    const t = k / seg * Math.PI * 2, a = Math.min(t, Math.PI * 2 - t), y0 = line(a), top = h.open ? Math.max(y0, h.open) : 1.757, y = lerp(y0, top, Math.sin(Math.min(1, v) * Math.PI / 2));
    const g = h.t * S(-.05, .22, v) + (h.top - h.t) * S(1.66, 1.75, y) + (h.lump ? h.lump * Math.sin(k * 2.4 + y * 95) * Math.cos(y * 120 + k) : 0) + .0016;
    const q = headPt(h.drape ? Math.max(y, 1.628) : y, t, g); q[1] = y + (y > 1.7 ? (h.top) * ((y - 1.7) / .057) : 0);
    if (h.drape && y < 1.628) { const d = (1.628 - y) / .25; if (q[2] > 0) q[2] += d * .012; q[0] *= 1 + d * .10; if (y < 1.47) q[2] = q[2] > 0 ? Math.max(q[2], .108) : q[2]; }
    return q;
  };
  const meta = q => [BONE.head, BONE.torso, h.drape ? S(1.56, 1.38, q[1]) * .85 : 0, code];
  P.grid(Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: seg }, (_, k) => pt(r / rows * .97, k))), meta, false, h.open ? false : [0, 1.757 + h.top, .004]);
  if (style === HAIR.tail) P.tube([{ y: 1.70, z: .108, rx: .014, f: .014 }, { y: 1.69, z: .13, rx: .024, f: .02, q: 1 }, { y: 1.62, z: .138, rx: .026, f: .022 }, { y: 1.53, z: .13, rx: .021, f: .018, q: 1 }, { y: 1.43, z: .124, rx: .006, f: .006 }], [8, 5, 4][L], q => [BONE.head, BONE.torso, S(1.6, 1.42, q[1]) * .6, code]);
  if (style === HAIR.bun) P.tube([[-.9, .3], [-.5, .85], [.1, 1], [.6, .75], [.95, .25]].map(([u, r], i) => ({ y: 1.715 + u * .032, z: .112, rx: r * .035, f: r * .034, q: i % 2 })), [8, 6, 4][L], meta);
}

// ---- clothes and limbs
const R = (y, rx, f, b, q = 0, z = 0) => ({ y, rx, f, b, q, z });
const MAN = [R(.80, .085, .06, .075), R(.84, .150, .095, .112, 1), R(.90, .168, .106, .127), R(.97, .165, .106, .118, 1), R(1.05, .153, .108, .098), R(1.13, .152, .111, .098, 1), R(1.22, .162, .117, .108), R(1.30, .173, .122, .117, 1), R(1.37, .186, .112, .117), R(1.405, .190, .094, .106, 1), R(1.432, .172, .072, .090), R(1.456, .128, .060, .080, 1), R(1.472, .096, .057, .074), R(1.488, .072, .054, .068, 1)];
const WOMAN = [R(.80, .085, .06, .08), R(.84, .152, .092, .118, 1), R(.90, .172, .100, .130), R(.97, .162, .099, .115, 1), R(1.05, .132, .092, .086), R(1.10, .124, .090, .080, 1), R(1.18, .136, .100, .087), R(1.255, .150, .126, .097, 1), R(1.30, .155, .122, .102, 1), R(1.37, .163, .100, .106), R(1.402, .165, .080, .096, 1), R(1.43, .150, .062, .082), R(1.453, .113, .053, .072, 1), R(1.468, .086, .050, .067), R(1.485, .064, .048, .062, 1)];
const spine = q => { const w = S(.98, 1.14, q[1]); return [BONE.pelvis, BONE.torso, w]; };
function trunk(P, sex, from, to, grow, col, extra = []) {
  const src = (sex ? WOMAN : MAN).filter(r => r.y >= from - .001 && r.y <= to + .001).map(r => ({ ...r, rx: r.rx + grow, f: r.f + grow, b: r.b + grow }));
  P.tube([...extra, ...src], [18, 10, 6][P.level], q => [...spine(q), typeof col === 'function' ? col(q) : col], true, true, .92);
}
function neck(P, sex) { const k = sex ? .86 : 1; P.tube([R(1.44, .085 * k, .06 * k, .075 * k, 1), R(1.475, .066 * k, .056 * k, .068 * k), R(1.50, .057 * k, .054 * k, .062 * k, 1, .004), R(1.535, .054 * k, .054 * k, .060 * k, 0, .008), R(1.575, .055 * k, .045 * k, .064 * k, 1, .012)], [12, 6, 4][P.level], q => [BONE.torso, BONE.head, S(1.47, 1.55, q[1]), COL.skin], false, false); }
// height, radius, detail, how far the ring sits towards the neck: the shoulder flows into the trunk instead of sitting on it like a ball
const ARM = [[1.449, .022, 0, .052], [1.440, .038, 1, .030], [1.418, .0475, 1, .012], [1.38, .0515, 0, .002], [1.32, .0495, 1], [1.25, .047, 1], [1.17, .042, 1], [1.115, .0395, 0], [1.07, .042, 1], [1.02, .0405, 0], [.95, .034, 1], [.89, .0275, 0], [.865, .0265, 2]];
function arm(P, s, x, from, to, grow, col, thin, cuff) {
  const [ua, fa, hd] = s < 0 ? [3, 4, 5] : [6, 7, 8];
  const rings = ARM.filter(r => r[0] <= from && r[0] >= to - .001).map(([y, r, q, i = 0]) => ({ y, x: s * (x - i), z: y < 1.1 ? -.004 : .002, rx: (r * thin + grow) * .93, f: (r * thin + grow) * 1.05, q }));
  if (cuff) rings.push({ y: to, x: s * x, rx: rings.at(-1).rx * .8, f: rings.at(-1).f * .8, q: 1 });
  P.tube(rings, [12, 6, 3][P.level], q => q[1] > 1.39 ? [ua, 1, S(1.39, 1.45, q[1]) * .5, col] : q[1] > 1.0 ? [ua, fa, S(1.155, 1.075, q[1]), col] : [fa, hd, S(.90, .86, q[1]) * .5, col], true, true);
}
function hand(P, s, x, thin) {
  const hd = s < 0 ? 5 : 8, m = () => [hd, hd, 0, COL.skin], k = lerp(1, thin, .6), X = s * x;
  P.tube([{ y: .885, x: X, rx: .021 * k, f: .025 * k, q: 1 }, { y: .855, x: X, rx: .0165 * k, f: .032 * k }, { y: .825, x: X - s * .001, rx: .0165 * k, f: .041 * k, q: 1 }, { y: .79, x: X - s * .003, rx: .0145 * k, f: .040 * k, z: -.002 }, { y: .755, x: X - s * .009, rx: .0115 * k, f: .035 * k, z: -.003, q: 1 }, { y: .725, x: X - s * .019, rx: .0095 * k, f: .028 * k, z: -.004, q: 2 }, { y: .705, x: X - s * .027, rx: .007 * k, f: .018 * k, z: -.004 }].filter((r, i) => P.level < 2 || i === 1 || i === 6), [10, 5, 3][P.level], m);
  if (P.level === 0) P.tube([{ y: .845, x: X - s * .004, z: -.026, rx: .011, f: .012 }, { y: .815, x: X - s * .012, z: -.043, rx: .0105, f: .0115 }, { y: .785, x: X - s * .017, z: -.050, rx: .009, f: .0095 }, { y: .765, x: X - s * .019, z: -.050, rx: .0055, f: .006 }], 6, m);
}
//            y     r-side front back  z
const LEG = [[.935, .070, .078, .085, 0, 2], [.90, .083, .088, .102, .002, 0], [.84, .086, .090, .098, .002, 1], [.74, .079, .084, .086, 0, 0], [.64, .069, .073, .075, 0, 1], [.55, .060, .063, .063, 0, 1], [.49, .056, .060, .056, 0, 0], [.43, .053, .054, .062, .004, 1], [.355, .054, .050, .070, .006, 0], [.26, .044, .043, .055, .006, 1], [.16, .034, .035, .042, .004, 0], [.10, .032, .034, .040, .002, 1]];
function leg(P, s, x, from, to, grow, col, thin = 1, flare = 0, hide = false) {
  const [th, sh, ft] = s < 0 ? [9, 10, 11] : [12, 13, 14];
  const rings = LEG.filter(r => r[0] <= from && r[0] >= to - .001).map(([y, a, f, b, z, q]) => { const g = grow * S(.95, .8, y) + flare * S(.5, .1, y) - (hide ? .016 * S(.55, .70, y) : 0);              // hide: slimmer under a skirt, so that no knee pokes through
    return { y, x: s * (x + (y > .8 ? 0 : -.004 * (.8 - y))), z, rx: a * thin + g, f: f * thin + g, b: b * thin + g * .8, q }; });
  if (rings.at(-1).y > to + .01) { const l = rings.at(-1); rings.push({ ...l, y: to, q: 0 }); }
  P.tube(rings, [12, 7, 4][P.level], q => { const y = q[1]; return y > .7 ? [0, th, S(.955, .80, y), col] : y > .2 ? [th, sh, S(.55, .43, y), col] : [sh, ft, S(.13, .07, y) * .5, col]; }, true, true);
}
function foot(P, s, x, heel = 0) {
  const ft = s < 0 ? 11 : 14, sh = s < 0 ? 10 : 13, m = q => [ft, sh, S(.085, .12, q[1]) * .6, COL.shoe], X = s * (x + .004), k = heel ? .88 : 1;
  P.shoe(X, [{ z: .070, w: .022 * k, y0: .008, y1: .058 }, { z: .056, w: .034 * k, y0: 0, y1: .088, q: 1 }, { z: .030, w: .037 * k, y0: 0, y1: .108 }, { z: -.012, w: .036 * k, y0: 0, y1: .106, q: 1 }, { z: -.045, w: .039 * k, x: s * .002, y0: 0, y1: .080 }, { z: -.090, w: .0455 * k, x: s * .004, y0: 0, y1: .062, q: 1 }, { z: -.130, w: .045 * k, x: s * .003, y0: 0, y1: .054 }, { z: -.165, w: .035 * k, y0: .003, y1: .046, q: 1 }, { z: -.186, w: .017 * k, y0: .010, y1: .034 }].filter((r, i) => P.level < 2 || i !== 0 && i !== 4), [10, 6, 3][P.level], m);
}
function skirt(P, sex, hem, flare, col, top = 1.05) {
  const mid = .9, r0 = sex ? .132 : .155, rows = []; const n = [7, 5, 3][P.level];
  for (let i = 0; i <= n; i++) { const y = lerp(top, hem, i / n), t = S(top, mid, y), d = Math.max(0, mid - y); rows.push({ y, rx: lerp(r0, .182, t) + d * flare, f: lerp(.097, .118, t) + d * flare * .9, b: lerp(.092, .142, t) + d * flare * .75 }); }
  // Each side of the cloth follows its own thigh, the middle stays with the hips, so walking opens it like real fabric
  P.tube(rows, [18, 11, 6][P.level], q => [q[1] > .98 ? 0 : 0, q[0] < 0 ? 9 : 12, S(.95, .62, q[1]) * S(0, .10, Math.abs(q[0])) * .82, col], true, true, .95);
}
// Religious dress: cassock, friar's habit with hood and cord, nun's habit with veil. The skirts reach the ankles, so
// below the knee they follow the shins (sitting and kneeling stay believable) and no legs are needed inside them.
function robe(P, X, H, thin, kind) {
  const L = P.level, C = COL, friar = kind === 'habit', nun = kind === 'nun', sex = nun ? 1 : 0, wide = friar ? .022 : nun ? .018 : .012;
  for (const s of [-1, 1]) { hand(P, s, X, thin); arm(P, s, X, 1.47, .89, wide, C.top, thin, friar || nun ? 0 : 1); leg(P, s, H, .34, .10, .004, C.top, .9); foot(P, s, H, 0); }
  trunk(P, sex, 1.0, 1.485, nun ? .016 : .012, C.top);
  const n = [9, 6, 4][L], rows = Array.from({ length: n + 1 }, (_, i) => { const y = lerp(1.04, .12, i / n), t = S(1.04, .9, y), d = Math.max(0, .9 - y), f = friar ? 1.04 : 1; return { y, rx: (lerp(sex ? .14 : .165, .19, t) + d * .055) * f, f: (lerp(.115, .128, t) + d * .07) * f, b: (lerp(.11, .15, t) + d * .05) * f, q: i % 2 }; });
  const hang = q => { const y = q[1], th = q[0] < 0 ? 9 : 12, sh = th + 1; return y > .56 ? [0, th, S(.97, .62, y) * (.5 + .45 * S(0, .09, Math.abs(q[0]))), C.top] : [th, sh, S(.58, .42, y), C.top]; };
  P.tube(rows, [18, 12, 7][L], hang, true, true, .95);
  if (friar) {
    P.tube([R(1.36, .205, .135, .145), R(1.43, .165, .112, .125, 1), R(1.50, .085, .075, .09)], [16, 10, 6][L], () => [BONE.torso, BONE.torso, 0, C.top]);                       // cowl
    P.tube([{ y: 1.17, z: .135, rx: .018, f: .012 }, { y: 1.29, z: .15, rx: .085, f: .028 }, { y: 1.41, z: .135, rx: .13, f: .05, q: 1 }, { y: 1.50, z: .085, rx: .095, f: .06 }], [12, 8, 5][L], () => [BONE.torso, BONE.torso, 0, C.top]);   // hood
    P.tube([R(.985, .178, .123, .122), R(1.005, .188, .134, .132, 1), R(1.025, .178, .122, .122)], [18, 12, 7][L], () => [BONE.pelvis, BONE.pelvis, 0, C.accent]);                // cord
    if (L < 2) P.tube([1.0, .86, .72, .58].map(y => ({ y, x: .07, z: -.135 - (1 - y) * .075, rx: .012, f: .012, q: y < .6 ? 1 : 0 })), 5, q => [0, 12, S(.97, .62, q[1]) * .75, C.accent]);
  } else if (nun) {
    hair(P, 'coif', C.accent); hair(P, 'veil', C.top);
    P.tube([R(1.37, .16, .122, .12), R(1.44, .12, .095, .10, 1), R(1.49, .065, .062, .07)], [14, 9, 5][L], () => [BONE.torso, BONE.torso, 0, C.accent]);                          // white bib
  } else {
    P.tube([R(1.455, .088, .070, .082), R(1.49, .070, .066, .074, 1), R(1.505, .062, .060, .072)], [14, 9, 5][L], () => [BONE.torso, BONE.torso, 0, C.top]);
    P.tube([R(1.497, .060, .064, .068), R(1.515, .058, .062, .067, 1)], [14, 9, 5][L], () => [BONE.torso, BONE.torso, 0, C.accent]);                                                // white collar
  }
}
// Things people carry. Folded away unless the person has them.
function extras(P, x) {
  const id = (b, c, p) => () => [b, b, 0, c + 16 * p], L = P.level, s8 = [10, 5, 3][L];
  if (L < 2) P.box(x - .022, .765, -.012, .010, .145, .072, id(8, COL.dark, PART.phone));
  P.grid([[.47, .15, .055], [.60, .14, .05], [.735, .12, .03]].map(([y, w, d]) => [[-d, -w], [d, -w], [d, w], [-d, w]].map(([a, b]) => [-x + a, y, b])), id(5, COL.bag, PART.shopping), true, true); if (L < 2) P.box(-x, .755, 0, .006, .06, .10, id(5, COL.bag, PART.shopping));
  P.tube([{ y: 1.04, z: .155, rx: .10, f: .055 }, { y: 1.07, z: .172, rx: .135, f: .075, q: 1 }, { y: 1.22, z: .180, rx: .142, f: .080 }, { y: 1.38, z: .165, rx: .125, f: .066, q: 1 }, { y: 1.44, z: .140, rx: .07, f: .035 }], [12, 7, 4][L], id(1, COL.bag, PART.backpack), true, true, .7);
  if (L < 2) for (const s of [-1, 1]) P.grid([[1.40, .11, .06], [1.462, .10, -.01], [1.42, .118, -.105], [1.28, .128, -.136], [1.14, .137, -.112], [1.08, .15, -.02], [1.10, .13, .10]].map(([y, a, z]) => [[-.018, -.004], [.018, -.004], [.018, .006], [-.018, .006]].map(([u, v]) => [s * (a + u), y + v * .8, z - v])), id(1, COL.bag, PART.backpack), true, true);
  P.tube([{ y: .84, x: x + .055, rx: .035, f: .13 }, { y: .87, x: x + .055, rx: .045, f: .14, q: 1 }, { y: 1.0, x: x + .05, rx: .035, f: .12 }, { y: 1.03, x: x + .045, rx: .01, f: .09, q: 1 }], [10, 6, 4][L], id(1, COL.bag, PART.handbag), true, true, .6);
  if (L < 2) for (const z of [-1, 1]) P.grid([[1.02, x + .046, .07], [1.25, x + .038, .062], [1.40, x - .02, .055], [1.47, x - .075, .015]].map(([y, a, d]) => [[-.004, -.008], [.006, -.008], [.006, .008], [-.004, .008]].map(([u, v]) => [a + u, y, z * d + v])), id(1, COL.bag, PART.handbag), true, true);
  P.tube([R(1.695, .086, .104, .112, 0), R(1.715, .086, .104, .112, 1), R(1.75, .075, .088, .096), R(1.776, .045, .05, .058, 1)], [16, 9, 5][L], id(2, COL.accent, PART.cap), true, [0, 1.787, 0]);
  P.grid([[1.703, -.075, .072], [1.700, -.13, .066], [1.690, -.165, .040]].map(([y, z, w]) => [[-w, 0], [w, 0], [w, .006], [-w, .006]].map(([a, b]) => [a, y + b, z + Math.abs(a) * .25])), id(2, COL.accent, PART.cap), true, true);
  // crash helmet: an open shell down to the nape, its brow above the eyes; the visor belongs to full-face ones
  { const n = [20, 10, 6][L], hel = [[0, 1.690], [.7, 1.688], [1.0, 1.66], [1.2, 1.585], [1.6, 1.560], [3.2, 1.555]], ln = a => { let i = 0; while (i < hel.length - 2 && a > hel[i+1][0]) i++; const [p, q] = [hel[i], hel[i+1]]; return lerp(p[1], q[1], Math.max(0, Math.min(1, (a - p[0]) / (q[0] - p[0])))); }, m = [6, 4, 2][L];
    P.grid(Array.from({ length: m + 1 }, (_, r) => Array.from({ length: n }, (_, k) => { const t = k / n * Math.PI * 2, y0 = ln(Math.min(t, Math.PI*2 - t)), u = r / m, y = lerp(y0, 1.80, Math.sin(u * Math.PI / 2 * .98)), w = Math.sqrt(Math.max(.02, 1 - ((y - 1.665) / .142) ** 2)); return [Math.sin(t) * .115 * w, y, .006 - Math.cos(t) * .142 * w]; })), id(2, COL.accent, PART.helmet), false, [0, 1.803, .006]);
    P.grid([[1.695, .120, .150], [1.655, .121, .158], [1.612, .117, .154]].filter((_, i) => L < 2 || i !== 1).map(([y, a, b]) => { const c = [8, 5, 3][L], o = []; for (let k = 0; k <= c; k++) { const t = (k / c * 2 - 1) * 1.22; o.push([Math.sin(t) * a, y, .006 - Math.cos(t) * b]); } for (let k = c; k >= 0; k--) { const t = (k / c * 2 - 1) * 1.22; o.push([Math.sin(t) * (a - .006), y, .006 - Math.cos(t) * (b - .006)]); } return o; }), id(2, 10, PART.visor), true, true);
    P.grid([[1.614, .118, .156], [1.575, .112, .152], [1.545, .098, .132]].filter((_, i) => L < 2 || i !== 1).map(([y, a, b]) => { const c = [8, 5, 3][L], o = []; for (let k = 0; k <= c; k++) { const t = (k / c * 2 - 1) * 1.45; o.push([Math.sin(t) * a, y, .006 - Math.cos(t) * b]); } for (let k = c; k >= 0; k--) { const t = (k / c * 2 - 1) * 1.45; o.push([Math.sin(t) * (a - .012), y, .006 - Math.cos(t) * (b - .012)]); } return o; }), id(2, COL.accent, PART.visor), true, true); }
  P.tube([R(1.706, .165, .175, .18), R(1.712, .165, .175, .18, 1), R(1.72, .09, .106, .114), R(1.77, .078, .092, .098, 1), R(1.785, .055, .065, .07)], [18, 10, 6][L], id(2, COL.accent, PART.sunhat));
  P.tube([{ y: .02, x: x - .012, z: -.03, rx: .011, f: .011 }, { y: .78, x: x - .012, z: -.03, rx: .012, f: .012 }], 5, id(8, COL.dark, PART.stick)); P.box(x - .012, .785, -.012, .026, .026, .12, id(8, COL.dark, PART.stick));
  if (L < 2) P.box(x - .045, .765, .0, .055, .085, .125, id(8, COL.dark, PART.camera)); if (L < 2) P.tube([{ y: .72, x: x - .045, z: 0, rx: .03, f: .03 }, { y: .66, x: x - .045, rx: .032, f: .032 }], s8, id(8, COL.dark, PART.camera));
  if (L < 2) P.grid([[.0, .020], [-.10, .033]].map(([z, r]) => Array.from({ length: s8 }, (_, k) => [x - .03 + Math.cos(k / s8 * 6.2832) * r, .80 + Math.sin(k / s8 * 6.2832) * r, z + .02])), id(8, COL.drink, PART.drink), true, true);        // stands upright when the forearm is level
  if (L === 0) for (const s of [-1, 1]) { P.grid([0, 1].map(i => Array.from({ length: 10 }, (_, k) => { const t = k / 10 * Math.PI * 2; return [s * .032 + Math.cos(t) * .0215, 1.648 + Math.sin(t) * .0165 * (Math.sin(t) > 0 ? .8 : 1), -.1005 + i * .003 + Math.abs(Math.cos(t) * .0215 + .032) * .1]; })), id(2, COL.dark, PART.glasses), true, true); P.box(s * .071, 1.655, -.045, .003, .004, .095, id(2, COL.dark, PART.glasses)); }
}
// only the carried things, for the avatars of lib/people-avatars.js (same attributes as Parts)
export function buildExtras(level, x) { const P = new Parts(level); extras(P, x); return P; }
// The wardrobe: what each body shape wears. sex 0 man, 1 woman
export const OUTFITS = [
  { n: 'tee', sex: 0, hair: [0, 1, 7, 6] }, { n: 'jacket', sex: 0, hair: [0, 1, 7, 6] }, { n: 'shirt', sex: 0, hair: [0, 1, 7, 6] }, { n: 'shorts', sex: 0, hair: [0, 1, 7, 6] },
  { n: 'tee', sex: 1, hair: [2, 3, 4, 5] }, { n: 'jacket', sex: 1, hair: [2, 3, 4, 5] }, { n: 'dress', sex: 1, hair: [2, 3, 4, 5] }, { n: 'skirt', sex: 1, hair: [2, 3, 4, 5] }, { n: 'coat', sex: 1, hair: [2, 3, 4, 5] },
  // clergy and religious: never drawn by chance, only by whoever dresses them on purpose
  { n: 'cassock', sex: 0, hair: [0, 7, 6], robe: true }, { n: 'habit', sex: 0, hair: [7, 6], robe: true }, { n: 'nun', sex: 1, hair: [], robe: true },
];
export const JOINTS = [{ sh: .190, hip: .092 }, { sh: .166, hip: .088 }];
export function buildBody(outfit, level) {
  const { n, sex, hair: styles } = outfit, P = new Parts(level), { sh: X, hip: H } = JOINTS[sex], thin = sex ? .83 : 1, lt = sex ? .95 : 1, C = COL;
  head(P, sex); neck(P, sex); for (const s of styles) hair(P, s);
  if (outfit.robe) { robe(P, X, H, thin, n); extras(P, X); return P.geometry(); }
  const long = n === 'jacket' || n === 'coat' || n === 'shirt', bare = n === 'dress' || n === 'skirt';
  for (const s of [-1, 1]) {
    hand(P, s, X, thin);
    if (n === 'jacket' || n === 'coat') arm(P, s, X, 1.47, .89, .0125, C.top, thin, 1); else if (n === 'shirt') arm(P, s, X, 1.47, .89, .007, C.top, thin, 1);
    else { arm(P, s, X, 1.47, 1.25, .0085, C.top, thin, 0); arm(P, s, X, 1.33, .865, 0, C.skin, thin); }
    if (bare || n === 'shorts') leg(P, s, H, .85, .10, 0, C.skin, lt * .97, 0, bare); if (n === 'shorts') leg(P, s, H, .94, .55, .012, C.bottom, lt);
    if (!bare && n !== 'shorts') leg(P, s, H, .94, .10, sex ? .004 : .010, C.bottom, lt, sex ? .008 : .014, n === 'coat');
    foot(P, s, H, sex);
  }
  if (n === 'dress') { trunk(P, sex, 1.05, 1.474, .004, C.top); skirt(P, sex, .52, .16, C.top, 1.07); }
  else if (n === 'skirt') { trunk(P, sex, 1.0, 1.474, .004, C.top); skirt(P, sex, .60, .10, C.bottom, 1.07); }
  else if (n === 'coat') { trunk(P, sex, 1.05, 1.49, .016, C.top); skirt(P, sex, .50, .10, C.top, 1.07); trunk(P, sex, .80, .97, .003, C.bottom); }
  else { trunk(P, sex, .80, 1.05, .004, C.bottom); const g = n === 'jacket' ? .017 : n === 'shirt' ? .008 : .007, base = (sex ? WOMAN : MAN).find(r => r.y === .90);
    trunk(P, sex, .97, n === 'shirt' ? 1.49 : 1.474, g, C.top, [{ y: n === 'jacket' ? .87 : .90, rx: base.rx + g + .004, f: base.f + g + .006, b: base.b + g + .003 }]); }
  if (n === 'jacket' || n === 'coat' || n === 'shirt') { const k = sex ? .88 : 1, g = n === 'shirt' ? 0 : .006;           // collar
    P.tube([R(1.455, (.088 + g) * k, (.070 + g) * k, (.082 + g) * k), R(1.487, (.072 + g) * k, (.066 + g) * k, (.074 + g) * k, 1), R(1.512, (.064 + g) * k, (.056 + g) * k, (.070 + g) * k, 0, .004)], [14, 9, 5][level], q => [1, 2, S(1.48, 1.54, q[1]) * .5, C.top], false, false); }
  extras(P, X);
  return P.geometry();
}
