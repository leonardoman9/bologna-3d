// Between the tracks and via de' Carracci lies the roof slab of the Alta Velocita station, as aerial and street views of
// 2024-2026 show it: the tall perforated white screen along the whole street under its dark curved canopy, the fence over
// the tracks (OpenStreetMap way 1233796543), the white louvred ventilation blocks, low sheds and rows of grey louvres, and
// the viaduct of the Marconi Express with its station over the entrance (ways 450310827, 1233796555). Points are
// [u, y, d] in the station frame, y over the ground.
import * as THREE from 'three';
import { Bake, frame, canvas } from './binari-kit.js';
import { canopyBreak } from './canopy-break.js';
import * as P from './binari-plan.js';
import { ROT } from './station-plan.js';

const { at, local } = P, E = P.ENTRANCE;
export const ROOF = { west: -368, east: 150, south: 105, screen: 156.5, gate: 133 };
const NEED = { screen: 2500, fence: 6000, post: 3000, shed: 9000, louvre: 7000 };
// [u0, u1, d0, d1, height]
const BLOCKS = [[-345, -318, 148.5, 155.2, 9], [-215, -176, 131, 143, 8], [30, 62, 128, 141, 8]];
const SHEDS = [[-352, -333], [-296, -276], [-226, -206], [-160, -142], [-78, -56], [8, 24], [96, 116]];
const LOUVRES = [[-328, -300], [-270, -231], [-200, -164], [-136, -84], [-50, 2], [30, 90], [122, 146]];
const BOXES = [[-331, 128], [-300, 135], [-262, 124], [-247, 139], [-228, 127], [-158, 133], [-149, 123], [-120, 138], [-108, 126], [-86, 131], [-61, 122], [-42, 134], [-27, 126], [-6, 137], [12, 124], [20, 136], [74, 122], [88, 131], [108, 126], [128, 124], [141, 138]];

export function roof(ctx, { T, lambert }) {
  const { geo, scene } = ctx;
  T.tag = [canvas(256, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = 'italic 900 70px "Arial Black", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.save(); g.translate(w / 2, h / 2); g.rotate(-.06); g.strokeStyle = '#141414'; g.lineWidth = 16; g.strokeText('NEBO!', 0, 4); g.strokeStyle = '#f4f1e6'; g.lineWidth = 6; g.strokeText('NEBO!', 0, 4); g.fillStyle = '#c9a44a'; g.fillText('NEBO!', 0, 4); g.restore(); }), 1];

  const zones = [], Z = [-250, -130, -10, 70, 1e9].map((end, i) => { const z = { end, B: new Bake(T), L: new Bake(T), C: new Bake(T), group: frame(scene, 'binari-tetto-' + i) }; z.B.floorY = z.L.floorY = () => 0; zones.push(z); return z; });
  const zone = u => Z.find(z => u < z.end);
  const ranges = [], walls = [], posts = [], solid = [];
  const piece = (name, B, keys, make) => { const from = keys.map(k => B.list(k).p.length / 3); make(); keys.forEach((k, i) => ranges.push({ name, B, key: k, start: from[i], count: B.list(k).p.length / 3 - from[i] })); };
  const each = (u0, u1, step, f) => { for (let u = u0; u < u1 - .01; u += step) { const e = Math.min(u1, u + step); f(zone((u + e) / 2), u, e); } };
  const tube = (B, u, d, r, y0, y1, col, n = 8) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; B.quad('plain', [u + Math.cos(a) * r, y0, d + Math.sin(a) * r], [u + Math.cos(b) * r, y0, d + Math.sin(b) * r], [u + Math.cos(b) * r, y1, d + Math.sin(b) * r], [u + Math.cos(a) * r, y1, d + Math.sin(a) * r], col); } };
  const { west: W, east: X, south: S, screen: F, gate: G } = ROOF;

  // ---- the ground: the grey slab with its joints. It leaves open the entrance hall and the open trench of the taxi ramp
  const hall = (u, d) => u > E.u0 && u < E.u1 && d > E.d0;
  const trench = (u, d) => !!P.driveAt(u, d, .5)?.s[5];
  const slab = (B, key, u0, u1, d0, d1, y, col) => {
    const near = u1 > 60 && u0 < G + 8 && d1 > 134 || u1 > E.u0 && u0 < E.u1 && d1 > E.d0;
    if (!near) return B.floor(key, u0, u1, d0, d1, y, col, { lit: true });
    for (let u = u0; u < u1 - .01; u += 1) for (let d = d0, run = null; d < d1 - .01; d += 1) { const e = Math.min(u1, u + 1), f = Math.min(d1, d + 1), m = (u + e) / 2, n = (d + f) / 2, open = hall(m, n) || trench(m, n);
      if (!open && run === null) run = d; if (run !== null && (open || f >= d1 - .01)) { B.floor(key, u, e, run, open ? d : f, y, col, { lit: true }); run = null; } }
  };
  each(W, X, 8, (z, u, e) => { for (let d = S; d < F - .01; d += 8) slab(z.B, 'speck', u, e, d, Math.min(F, d + 8), .012, '#aaa9a3'); });
  each(W, X, 8, (z, u, e) => { for (const d of [121, 136]) slab(z.B, 'plain', u, e, d, d + .25, .02, '#77786f'); });
  for (let u = W + 24; u < X - 4; u += 31) slab(zone(u).B, 'plain', u, u + .3, S, F - 1, .021, '#6f7069');
  // the pavement between the screen and the kerb
  each(W, G, 8, (z, u, e) => { slab(z.B, 'speck', u, e, F, 158.75, .014, '#6a6c70'); });

  // ---- fences: panels about 3 m long between posts, each its own wall until something heavy takes it off
  const fence = (ax, ad, bx, bd, { h, need, col, key = 'plain', tag }) => {
    const len = Math.hypot(bx - ax, bd - ad), n = Math.max(1, Math.round(len / 3)), p = k => [ax + (bx - ax) * k / n, ad + (bd - ad) * k / n];
    for (let i = 0; i < n; i++) { const [u0, d0] = p(i + .05), [u1, d1] = p(i + .95), name = `tet-${tag}${i}`, B = zone((u0 + u1) / 2).B;
      piece(name, B, [key, 'plain'].filter((k, j, l) => l.indexOf(k) === j), () => {
        if (tag[0] === 's') B.quad(key, [u0, .12, d0], [u1, .12, d1], [u1, h, d1], [u0, h, d0], col);
        else { B.rod('plain', [u0, .15, d0], [u1, .15, d1], .3, '#8d8d87'); for (const y of [.75, h - .25]) B.rod('plain', [u0, y, d0], [u1, y, d1], .09, col); for (let k = 0; k < 9; k++) { const a = (k + .5) / 9, u = u0 + (u1 - u0) * a, d = d0 + (d1 - d0) * a; B.rod('plain', [u, .3, d], [u, h, d], .07, col); } }
      });
      walls.push([name, p(i + .05), p(i + .95), need]); }
    for (let i = 0; i <= n; i++) { const [u, d] = p(i), name = `tet-${tag}p${i}`, B = zone(u).B; piece(name, B, ['plain'], () => B.box('plain', u - .06, u + .06, 0, h + .1, d - .06, d + .06, tag[0] === 's' ? '#e8eae8' : '#3f4447')); posts.push([name, u, d, .06]); }
  };
  const screen = { h: 2.85, need: NEED.screen, col: '#f4f1e6', key: 'mesh' }, barrier = { h: 2.6, need: NEED.fence, col: '#4a5054' };
  fence(W, F, E.u0 - .15, F, { ...screen, tag: 'sa' }); fence(E.u1 + .15, F, G, F, { ...screen, tag: 'sb' }); fence(W, S, W, F, { ...screen, tag: 'sw' });
  fence(-440, S, -255, 104.6, { ...barrier, tag: 'fa' }); fence(-255, 104.6, 43, S, { ...barrier, tag: 'fb' }); fence(43, S, 198, S, { ...barrier, tag: 'fc' });

  // the two sides of the taxi ramp's mouth, and the edge towards the memorial: no way from the street round onto the slab
  fence(G, F, G, 155.2, { ...screen, tag: 'sg' }); fence(138.1, 150.1, 149.6, 150.1, { ...screen, tag: 'se' }); fence(149.6, 150.1, 149.6, S, { ...screen, tag: 'sf' });

  // ---- the canopy over the pavement: the dark curved wing on white columns, lamps under it, masts and tie rods to the east
  const SECT = [[156, 4.2], [157.9, 4.32], [159.3, 4.62], [160.5, 5.05], [160.75, 5.3], [159.9, 5.38], [157.5, 5.3], [155.8, 4.85]];
  const canopy = (from, to) => { each(from, to, 6, (z, u, e) => {
      for (let i = 0; i < SECT.length; i++) { const [d0, y0] = SECT[i], [d1, y1] = SECT[(i + 1) % SECT.length]; z.C.quad('plain', [u, y0, d0], [e - .06, y0, d0], [e - .06, y1, d1], [u, y1, d1], i < 3 ? (i % 2 ? '#62666c' : '#6b6f75') : i < 4 ? '#a3a6ab' : '#55585e', { glow: true }); }
      for (const x of [u, e - .06]) for (let i = 1; i < SECT.length - 2; i += 2) z.C.quad('plain', [x, SECT[0][1], SECT[0][0]], [x, SECT[i][1], SECT[i][0]], [x, SECT[i + 1][1], SECT[i + 1][0]], [x, SECT[i + 2][1], SECT[i + 2][0]], '#4a4d53', { glow: true });
      tube(z.B, u + 2, 155.9, .14, 0, 4.5, '#e4e1d6'); solid.push([u + 2, 155.9, .15]);
      z.L.floor('plain', u + 3, u + 3.35, 157.7, 158.05, 4.27, '#fff6dc', { glow: true }); }); };
  canopy(-300, E.u0 - .6); canopy(E.u1 + 1, G);
  for (let u = E.u1 + 8; u < G; u += 18) { const B = zone(u).B; tube(B, u, 155.2, .16, 0, 8.4, '#eeeee8'); solid.push([u, 155.2, .18]); B.rod('plain', [u, 8.2, 155.2], [u, 5.3, 159.6], .05, '#c9ccc8'); B.rod('plain', [u, 8.2, 155.2], [u, .3, 153.2], .05, '#c9ccc8'); }

  // ---- the ventilation blocks: white, the grey louvres in their upper half (those on the street side can be torn off)
  const wallAll = (u0, u1, d0, d1, need, name) => { for (const [a, b] of [[[u0, d0], [u1, d0]], [[u1, d0], [u1, d1]], [[u1, d1], [u0, d1]], [[u0, d1], [u0, d0]]]) name ? walls.push([name, a, b, need]) : geo.addWall(at(...a), at(...b), 0, { h: 99 }); };
  BLOCKS.forEach(([u0, u1, d0, d1, h], k) => {
    const B = zone((u0 + u1) / 2).B;
    B.box('wall', u0, u1, 0, h, d0, d1, '#eceae2', { open: true }); B.floor('plain', u0, u1, d0, d1, h, '#c3c4c0');
    B.box('plain', u0 - .15, u1 + .15, h - .25, h + .1, d0 - .15, d1 + .15, '#f4f3ee', { open: true });
    B.wallU('plain', u0 + 2, u0 + 3.4, d1 + .02, 0, 2.2, '#7d8286');
    for (let u = u0 + 1.5, i = 0; u + 4 <= u1 - 1; u += 4.6, i++) { const name = `tet-v${k}-${i}`;
      piece(name, B, ['louvre'], () => B.quad('louvre', [u, h * .5, d1 + .06], [u + 4, h * .5, d1 + .06], [u + 4, h - .8, d1 + .06], [u, h - .8, d1 + .06], '#ffffff'));
      walls.push([name, [u, d1 + .1], [u + 4, d1 + .1], NEED.louvre]);
      B.quad('louvre', [u + 4, h * .5, d0 - .06], [u, h * .5, d0 - .06], [u, h - .8, d0 - .06], [u + 4, h - .8, d0 - .06], '#d8d8d8'); }
    wallAll(u0, u1, d0, d1);
  });
  { const [u0, , , d1] = BLOCKS[0], B = zone(u0).B; B.quad('tag', [u0 + 6, 3.1, d1 + .04], [u0 + 14, 3.1, d1 + .04], [u0 + 14, 6.1, d1 + .04], [u0 + 6, 6.1, d1 + .04], '#ffffff', { uv: [0, 0, 1, 1], glow: true }); }

  // ---- the low white sheds along the tracks: something heavy enough carries one away
  SHEDS.forEach(([u0, u1], k) => { const d0 = 107.5, d1 = 113.5, B = zone((u0 + u1) / 2).B, name = 'tet-c' + k;
    piece(name, B, ['wall', 'plain'], () => { B.box('wall', u0, u1, 0, 3.2, d0, d1, '#f1f0ea', { open: true }); B.floor('plain', u0, u1, d0, d1, 3.2, '#d9dad5'); B.box('plain', u0 - .2, u1 + .2, 3.2, 3.42, d0 - .2, d1 + .2, '#cfd1cc', { bottom: true }); B.wallU('plain', u0 + 1.2, u0 + 2.4, d1 + .02, 0, 2.15, '#737a7f'); });
    wallAll(u0, u1, d0, d1, NEED.shed, name); });
  // ---- the long rows of sloping grey louvres
  LOUVRES.forEach(([u0, u1], k) => each(u0, u1, 6.5, (z, u, e) => { const name = `tet-l${k}-${Math.round(u)}`, B = z.B, d0 = 115.5, d1 = 119;
    piece(name, B, ['louvre', 'plain'], () => { B.quad('louvre', [u, 1.5, d0], [e - .15, 1.5, d0], [e - .15, .45, d1], [u, .45, d1], '#aebccd', { lit: true }); B.wallU('plain', u, e - .15, d0, 0, 1.5, '#8d949b'); B.wallU('plain', u, e - .15, d1, 0, .45, '#8d949b'); for (const x of [u, e - .15]) B.quad('plain', [x, 0, d0], [x, 0, d1], [x, .45, d1], [x, 1.5, d0], '#8d949b'); });
    walls.push([name, [u, d1], [e - .15, d1], NEED.screen], [name, [u, d0], [e - .15, d0], NEED.screen]); }));
  // ---- the technical boxes and vent stacks scattered over the slab (loose: they are props)
  BOXES.forEach(([u, d], i) => { const B = zone(u).B, w = i % 3 ? 1.6 : 2.6, h = i % 4 ? 1.1 : 1.7;
    if (i % 5 === 3) { tube(B, u, d, .35, 0, 1.3, '#9fa3a2'); tube(B, u, d, .55, 1.3, 1.55, '#c9ccc8'); B.floor('plain', u - .39, u + .39, d - .39, d + .39, 1.55, '#b0b4b2'); B.prop(u - .57, u + .57, 0, 1.57, d - .57, d + .57, { mass: 90 }); return; }
    B.box('plain', u - w / 2, u + w / 2, 0, h, d - .7, d + .7, i % 2 ? '#e3e3dc' : '#b9bdbb'); for (let y = .25; y < h - .2; y += .18) B.wallU('plain', u - w / 2 + .2, u + w / 2 - .2, d + .705, y, y + .07, '#6d7376');
    B.prop(u - w / 2 - .01, u + w / 2 + .01, 0, h + .01, d - .71, d + .72, { mass: 110 }); });
  // the lamp masts of the yard
  for (let u = W + 40; u < X - 10; u += 62) { const B = zone(u).B; piece(`tet-mast${u}`, B, ['plain'], () => { tube(B, u, 120, .12, 0, 9, '#8f9496', 6); B.box('plain', u - .5, u + .5, 8.7, 9, 119.8, 120.2, '#3b3f42', { bottom: true }); }); posts.push([`tet-mast${u}`, u, 120, .15, 5200]); }

  // ---- the Marconi Express: the white beam on its columns going west to the airport, and the station over the entrance
  each(-440, -76, 12, (z, u, e) => { z.B.box('plain', u, e, 7.2, 8.3, 145.2, 147, '#e9e9e3', { open: true }); z.B.floor('plain', u, e, 145.2, 147, 8.3, '#d4d5cf'); z.B.floor('plain', u, e, 145.2, 147, 7.2, '#b4b6b0'); z.B.box('plain', u, e, 8.3, 8.55, 145.9, 146.3, '#8b9093', { open: true }); });
  for (let u = -424; u < -100; u += 24) { const B = zone(u).B; tube(B, u, 146.1, .45, 0, 6.8, '#e4e4de', 10); B.box('plain', u - .5, u + .5, 6.8, 7.2, 145, 147.2, '#dcdcd6', { bottom: true }); solid.push([u, 146.1, .46]); }
  each(-76, -37, 6.5, (z, u, e) => { const B = z.B;
    B.box('plain', u, e, 4.72, 5.3, 141.8, 148.2, '#dddeda', { open: true }); B.floor('plain', u, e, 141.8, 148.2, 5.3, '#9a9d9e');
    for (const d of [141.9, 148.1]) { B.quad('louvre', [u + .1, 5.3, d], [e - .1, 5.3, d], [e - .1, 6.5, d], [u + .1, 6.5, d], '#e8ecee'); B.wallU('plain', u + .1, e - .1, d, 6.5, 8.6, '#5c7885'); B.box('plain', u - .08, u + .08, 5.3, 8.7, d - .08, d + .08, '#f0f0ea', { open: true }); }
    B.box('plain', u, e, 8.7, 9.1, 141.3, 148.7, '#f3f3ee', { bottom: true }); });
  { const B = zone(-60).B; B.wallD('plain', -76, 141.9, 148.1, 5.3, 8.7, '#5c7885'); B.wallD('plain', -37, 141.9, 148.1, 5.3, 8.7, '#5c7885'); }

  // ---- meshes: zone by zone, so that what is out of sight is not drawn
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true });
  const shade = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: true });
  const tagMat = new THREE.MeshLambertMaterial({ map: T.tag[0], alphaTest: .5, side: THREE.DoubleSide, vertexColors: true });
  const meshes = new Map();
  for (const z of Z) for (const bake of [z.B, z.L, z.C]) { for (const [k, l] of bake.lists) if (!l.p.length) bake.lists.delete(k); const keys = [...bake.lists.keys()], of = new Map(); meshes.set(bake, of);
    bake.meshes((key, map) => bake === z.L ? lampMat : bake === z.C ? shade : key === 'tag' ? tagMat : lambert(key, map)).forEach((m, i) => { m.receiveShadow = bake === z.B; z.group.add(m); of.set(keys[i], m); }); }

  // ---- what gives way
  const pieces = new Map(); for (const r of ranges) { if (!r.count) continue; (pieces.get(r.name) || pieces.set(r.name, []).get(r.name)).push({ mesh: meshes.get(r.B).get(r.key), start: r.start, count: r.count }); }
  for (const [name] of posts) if (!pieces.has(name)) pieces.set(name, []);
  const broken = canopyBreak(ctx, { canopy: null, flat: true, yaw: ROT, H0: 0, world: (x, z) => at(x, -z), pieces });
  const marks = [];
  for (const [id, a, b, need] of walls) { broken.wall(id, [a[0], -a[1]], [b[0], -b[1]], need); marks.push([id, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); }
  for (const [id, u, d, r, need = NEED.post] of posts) { if (pieces.get(id).length) broken.post(id, u, -d, r, need); else geo.addPost(...at(u, d), r); }
  for (const [u, d, r] of solid) geo.addPost(...at(u, d), r);
  ctx.bus?.on('impact', e => { if (e.by !== 'explosion') return; const [u, d] = local(e.x, e.z), r = (e.r || 4) + 1; for (const [name, mu, md] of marks) { const l = Math.hypot(mu - u, md - d); if (l >= r) continue; const [x, z] = at(mu, md), k = 4 / (Math.hypot(x - e.x, z - e.z) || 1), [nx, nz] = at(mu, md + (md > d + .1 || md > S + 1 && md <= d + .1 && Math.random() < .5 ? 6 : -6)); broken.broke(name, (x - e.x) * k + nx - x, (z - e.z) * k + nz - z); } });

  const spans = Z.map((z, i) => [i ? Z[i - 1].end : -440, Math.min(z.end, 200)]);
  return {
    broken, groups: Z.map(z => ({ group: z.group, loose: z.B.loose })),
    update(dt, visible) {
      broken.update(dt); const c = ctx.camera.position, [cu, cd] = local(c.x, c.z), dd = Math.max(S - cd, 0, cd - 161);
      for (let i = 0; i < Z.length; i++) Z[i].group.visible = visible && Math.hypot(Math.max(spans[i][0] - cu, 0, cu - spans[i][1]), dd) < 380;
      shade.color.setScalar(1 - .65 * ctx.uniforms.uNight.value);
    },
  };
}
