// Piazza di Porta Ravegnana: the two leaning towers, San Bartolomeo and the Mercanzia.
// Height and overhang of the Garisenda are the published ones (48 m leaning 3.2 m south-east); the rest is scaled from photographs.
import { C, BRICK, STONE, MARBLE, PLASTER, VOID, GLASS, ARCHLETS, TEETH, METAL, DOOR, CARVED, LOZENGE, SHUTTER, ROUGH, FACE } from './places-kit.js';
import { fronts, along, posts, arcade, carcass, vaults, row, centre, closed, len } from './places-common.js';

const OLD = '#a5785b';
const scale = (r, k) => { const c = centre(r); return r.map(p => [c[0] + (p[0]-c[0])*k, c[1] + (p[1]-c[1])*k]); };
// Everything drawn while lean() runs is tapered and tilted round the foot of a tower
const lean = (K, r, h, top, dx, dz, f) => { const c = centre(r); K.warp = (x, y, z) => { const k = 1 - (1-top)*y/h; return [c[0] + (x-c[0])*k + dx*y/h, y, c[1] + (z-c[1])*k + dz*y/h]; }; f(); K.warp = null; };
// Outer faces of a ring, one at a time in facade coordinates
const faces = (K, r, f) => { r.forEach((b, i) => { const a = r[(i+1)%r.length], l = K.edge(a, b); f(l, i); K.world(); }); };

// The Asinelli and its rocchetta are climbable and live in layers/asinelli.js; the Garisenda is closed to visitors.
function* towers(K, G, B) {
  const D = B.get(46965353).p[0]; K.world();
  // Garisenda, cut down in the fourteenth century: selenite blocks at the foot, never finished on top
  lean(K, D, 48, .9, 2.27, 2.27, () => { K.prism(D, 0, 48, 5, '#98795f', { top: [PLASTER, '#7e6e60'] }); faces(K, D, l => { K.box(-.35, l+.35, 0, 4.4, -.1, .35, STONE, '#a9a297'); K.mould(-.3, l+.3, 4.4, 4.6, .32, '#8f877c', STONE); K.box(l/2-.3, l/2+.3, 7.2, 9.6, 0, .03, VOID, '#2f251e'); for (const [u, y] of [[.3,29],[.7,29],[.5,38]]) K.box(l*u-.25, l*u+.25, y, y+1.5, 0, .03, VOID, '#3a2c22'); if (!K.far) K.box(l/2-1.1, l/2+1.1, 9.7, 10, 0, .1, STONE, '#a9a297'); }); });
}

function* bartolomeo(K, G, B) {
  const c = '#a8674f', sand = '#c0a27c'; K.at(332, -45);
  { const b = B.get(148889161), r = b.p[0]; r.forEach((p, i) => K.sideWall(p, r[(i+1)%r.length], 0, 19, BRICK, c)); K.hip(r, 19, .3, .5); } yield;
  for (const [id, h] of [[148889872, 11.4], [148889944, 13], [148889541, 10.6], [148889977, 13], [148889711, 10.6]]) { const b = B.get(id), r = b.p[0]; r.forEach((p, i) => { const q = r[(i+1)%r.length]; if (id === 148889711 && i !== 5) return; if ((id === 148889711 && i === 5) || (id === 148889872 && i === 0)) return; K.sideWall(p, q, 0, h, b.w[0][i] === '2' ? 3 : id === 148889944 ? 1.25 : BRICK, id === 148889944 ? '#d5a964' : c, b.r); }); K.hip(r, h, .22, .4); }
  // The portico of Formigine: carved sandstone pillars, a tall storey with framed windows above
  const front = (p, q, n, H, open) => { const L = K.edge(p, q), P = L/n; if (open && n > 1) vaults(K, 0, L, n, 5.3, 3.8, 2.6, '#cfa57c'); K.wall(0, L, 0, H, 0, { c, thick: open ? .9 : 0, inner: [STONE, sand], back: [PLASTER, '#cfa57c'], holes: [...row(n, 0, L, { y: 0, w: P-1.35, h: 5.9, fill: VOID, c: '#5d4433', d: 2.2, open, f: [.35, .14, sand, CARVED] }), ...row(n, 0, L, { y: 7.5, w: 1.15, h: 1.9, t: 'q', fill: GLASS, f: [.25, .12, sand], sill: .15 })] }); if (!K.far) for (let i = 0; i <= n; i++) { const u = Math.min(L-.5, Math.max(.5, P*i)); K.box(u-.5, u+.5, 0, .7, 0, .34, STONE, sand); K.box(u-.4, u+.4, .7, 5.9, 0, .24, CARVED, sand); K.box(u-.55, u+.55, 5.9, 6.3, 0, .36, CARVED, sand); }
    for (let i = 0; i < n && !K.far && !open; i++) K.box(P*(i+.5)-1.1, P*(i+.5)+1.1, 0, 2.9, -2.19, -2.1, i % 2 ? DOOR : GLASS, i % 2 ? '#5a3b28' : '#55524a'); K.mould(0, L, 6.3, 6.75, .35, sand, STONE); K.band(0, L, 9.7, 10.2, 0, TEETH, sand, .4, .35); K.mould(0, L, 10.2, H, .5, sand); K.world(); };
  front([309.3,-28.6], [338.9,-12.9], 6, 10.6, true); front([311.8,-33.5], [309.3,-28.6], 1, 10.6, true); if (G) G.poly([[309.3,-28.6],[311.8,-33.5],[324.2,-27],[331.6,-23.4],[329.8,-19.9],[339.8,-14.8],[338.9,-12.9]], 4, '#8a6a55'); yield; front([325.2,-59.5], [311.8,-33.5], 5, 11.4); yield;
  // dome over the crossing
  { const m = [344.4, -53], oct = r => Array.from({ length: 8 }, (_, i) => { const a = (i+.5)*Math.PI/4+.48; return [m[0]+Math.cos(a)*r, m[1]+Math.sin(a)*r]; }), o = oct(6.7); K.prism(o, 17, 30.4, BRICK, '#a45c43', { top: false }); faces(K, o, l => { K.wall(0, l, 21, 30.4, .1, { c: '#a45c43', holes: [{ u: l/2, y: 22.6, w: 2.1, h: 4.6, t: 'q', fill: GLASS, d: .09, f: [.3, .12, '#b87a5e'] }] }); K.box(-.25, .55, 21, 28.6, .1, .35, BRICK, '#a8644b'); K.box(l-.55, l+.25, 21, 28.6, .1, .35, BRICK, '#a8644b'); K.box(-.3, l+.3, 28.6, 29.2, .1, .6, STONE, '#b07a60', { bottom: true }); K.box(-.3, l+.3, 30, 30.4, 0, .4, PLASTER, '#a0705a', { bottom: true }); });
    const cu = C.copper, N = 8, a0 = .48+Math.PI/8, d = p => K.lathe(...m, p, METAL, cu, { n: N, a0, a1: a0+Math.PI*2 }), arc = []; for (let i = 0; i <= 6; i++) { const t = i/6*1.34; arc.push([6.9*Math.cos(t), 30.4+7.6*Math.sin(t)]); } d(arc); K.lathe(...m, [[1.9,37.6],[1.9,41.4],[2.2,41.6],[2.2,41.9]], BRICK, '#a45c43', { n: 8, a0, a1: a0+6.2832 }); for (let i = 0; i < 8; i++) K.sub(m[0], 0, m[1], i*Math.PI/4+a0, () => K.box(-.38, .38, 38.2, 40.9, 0, 1.84, GLASS, '#39414a')); K.dome(...m, 41.9, 2, 1.9, METAL, cu, { n: 8 }); K.lathe(...m, [[.3,43.7],[.4,44.3],[.1,44.8],[0,45.4]], STONE, C.stone, { n: 8 }); K.rod([m[0],45,m[1]],[m[0],47,m[1]], .05, .03, METAL, C.iron); }
  yield;
  // bell tower with its tall lead spire
  { const t = B.get(148889976).p[0], o = [[332.6,-64.9],[334.9,-69.7],[339.3,-67.4],[336.9,-62.6]], z = '#a97a62'; K.prism(o, 0, 41, BRICK, z, { top: false }); faces(K, o, l => { for (const y of [20.4, 30, 39.4]) K.box(-.3, l+.3, y, y+.6, 0, .4, STONE, '#a98a70', { bottom: true }); for (const u of [0, l-.8]) K.box(u, u+.8, 21, 39.4, 0, .18, BRICK, z); K.wall(.8, l-.8, 31, 39, .05, { c: z, holes: [{ u: l/2, y: 32, w: 1.7, h: 4.8, fill: VOID, d: .04 }] }); K.ring({ u: l/2, y: 40, w: l*.72, h: 1.6, t: 's', rise: 1.6 }, .4, .35, '#a98a70', STONE, 0); K.lathe(l/2, .06, [[0,0]], STONE, z); const y = 24.9; K.poly(Array.from({ length: 20 }, (_, i) => [l/2+Math.cos(i*.31416)*1.45, y+Math.sin(i*.31416)*1.45, .1]), FACE+.2, '#ddd2bd'); });
    const c8 = r => Array.from({ length: 8 }, (_, i) => { const a = (i+.5)*Math.PI/4+.48; return [centre(o)[0]+Math.cos(a)*r, centre(o)[1]+Math.sin(a)*r]; }); K.lid(o, 41, PLASTER, '#8f7f70'); K.prism(c8(2.5), 41, 44.2, BRICK, z, { top: false }); K.prism(c8(2.8), 44.2, 44.6, STONE, '#a98a70', { bottom: true }); K.lathe(...centre(o), [[2.7,44.6],[1.8,45.7],[1.05,47.4],[.6,49.4],[.35,51.4],[.3,51.8]], METAL, '#a4acb2', { n: 8 }); K.ball(centre(o)[0], 52.1, centre(o)[1], .42, METAL, C.copper, 8); K.rod([centre(o)[0],52.4,centre(o)[1]],[centre(o)[0],54.4,centre(o)[1]], .05, .03, METAL, C.iron); }
}

// ---- Palazzo degli Strazzaroli (1486-96), facing the towers: nine shops with no portico, nine small windows between
// pilasters, the balcony with the Madonna in its niche, four arched windows, a row of round ones and square battlements.
// Proportions from photographs. One bay is left open below for the tobacconist (layers/tobacco.js).
function* strazzaroli(K, G, B) {
  const b = B.get(149034542), brick = '#b0745a', pink = '#cf8a70', pil = '#96604c', trim = '#c9a58a', stone = '#c8bca6';
  carcass(K, G, b, { h: 18, side: [1, '#b9826a'], slope: .12, over: 0, skip: (ri, i) => ri === 0 && i === 3 }); K.world();
  const E = [[269.9, .9], [272.8, -35.8]], L = K.edge(...E), W = L / 9, mid = i => W * (i + .5), SHOP = 7, a = mid(SHOP) - 1.92, z = mid(SHOP) + 1.92;
  const shop = i => i === 4 ? { u: mid(i), y: 0, w: 2.7, h: 4, t: 'r', rise: 1.35, fill: DOOR, c: '#4a3124', d: .4, f: [.4, .2, stone, CARVED] } : { u: mid(i), y: 0, w: 2.6, h: 3.8, t: 'r', rise: 1.3, fill: i === 6 ? VOID : GLASS, d: .3, f: [.24, .1, trim] };
  K.wall(0, a, 0, 4.5, 0, { k: PLASTER, c: pink, holes: [0, 1, 2, 3, 4, 5, 6].map(shop) }); K.wall(a, z, 3.4, 4.5, 0, { k: PLASTER, c: pink }); K.wall(z, L, 0, 4.5, 0, { k: PLASTER, c: pink, holes: [shop(8)] });
  K.wall(0, L, 4.5, 9, 0, { k: PLASTER, c: pink, holes: row(9, 0, L, { y: 5.4, w: 1.25, h: 1.9, fill: GLASS, d: .2, f: [.18, .09, stone], sill: .14 }) });
  if (!K.far) for (let i = 0; i < 9; i++) { K.box(mid(i) - .6, mid(i) + .6, 6.75, 7.28, -.16, -.1, PLASTER, '#a03a30'); K.ring({ u: mid(i), y: 4.6, w: W - .75, h: 4.05, t: 'r', rise: (W - .75) / 2 }, .2, .14, trim, CARVED, 0); }
  for (let i = 0; i <= 9; i++) { const u = Math.min(L - .2, Math.max(.2, W * i)), h = i === SHOP || i === SHOP + 1 ? .1 : .2; K.box(u - h, u + h, 0, 8.9, 0, .14, BRICK, pil); K.mould(u - .3, u + .3, 8.45, 8.9, .24, trim, CARVED); }
  yield;
  K.mould(0, L, 4.4, 4.62, .14, trim, CARVED); K.mould(0, L, 8.9, 9.45, .4, trim, CARVED);
  const big = [.19, .39, .61, .82].map(f => ({ u: f * L, y: 10.3, w: 2.1, h: 3.5, t: 'r', rise: 1.05, fill: GLASS, c: '#5a2b2b', d: .25, f: [.34, .16, trim, CARVED], sill: .25 })), niche = { u: L / 2, y: 10.6, w: 1.9, h: 3.1, fill: VOID, d: .45, f: [.3, .18, stone, CARVED] };
  K.wall(0, L, 9.45, 15.2, 0, { c: brick, holes: [...big, niche] });
  if (!K.far) for (const w of big) { K.box(w.u - .06, w.u + .06, 10.3, 13.1, -.2, -.08, STONE, stone); K.ring({ u: w.u, y: 12.45, w: .6, t: 'o' }, .12, .08, stone, STONE, -.18, 'all'); K.ball(w.u, 14.35, .12, .28, CARVED, trim, 6); }
  for (const f of [.01, .09, .29, .445, .555, .71, .91, .99]) { const u = Math.min(L - .22, Math.max(.22, f * L)); K.box(u - .2, u + .2, 9.45, 15.2, 0, .12, BRICK, pil); K.mould(u - .3, u + .3, 14.75, 15.2, .2, trim, CARVED); }
  // the balcony and, above it, the Madonna under her little roof
  { const u = L / 2; K.box(u - 2.5, u + 2.5, 9.2, 9.5, 0, 1.15, STONE, stone, { bottom: true }); K.box(u - 2.5, u + 2.5, 10.4, 10.55, .98, 1.15, STONE, stone, { bottom: true });
    if (!K.far) { for (let q = -2.4; q <= 2.41; q += .3) K.box(u + q - .06, u + q + .06, 9.5, 10.4, 1.01, 1.11, STONE, stone); for (const q of [-2.5, 2.38]) K.box(u + q, u + q + .12, 9.5, 10.55, 0, 1.15, STONE, stone); for (const q of [-1.7, 1.55]) K.box(u + q, u + q + .2, 8.1, 9.2, 0, .7, STONE, stone, { bottom: true });
      K.figure(u, -.12, 10.7, 2.2, '#d9cdb4', MARBLE); }
    K.box(u - 1.4, u + 1.4, 14.05, 14.35, 0, .85, PLASTER, '#6d5142', { bottom: true }); K.box(u - 1.2, u + 1.2, 14.35, 14.6, 0, .55, PLASTER, '#7d6050'); }
  yield;
  K.mould(0, L, 15.2, 15.65, .3, trim, CARVED);
  K.wall(0, L, 15.65, 17.3, 0, { c: brick, holes: row(9, 0, L, { y: 15.95, w: 1, h: 1, t: 'o', fill: GLASS, d: .2, f: [.2, .1, stone] }) });
  K.mould(0, L, 17.3, 17.65, .28, trim, CARVED); K.mould(0, L, 17.65, 18, .55, trim, CARVED);
  K.world(); K.line(...E, 18, { c: brick, w: 1.05, gap: 1.05, h: 1.6, t: .5, tail: false }); K.world(); K.edge(...E);
  for (const [u, h, w] of [[.75, 3.6, .7], [L / 2, 3.3, 1.5], [L - .75, 3.6, .7]]) { K.box(u - w, u + w, 18, 18 + h, -.75, .05, BRICK, brick, { back: true }); K.mould(u - w - .12, u + w + .12, 18 + h, 18.25 + h, .2, trim, PLASTER); K.box(u - .3, u + .3, 18.25 + h, 19.2 + h, -.55, -.1, BRICK, brick, { back: true }); K.box(u - .42, u + .42, 19.2 + h, 19.4 + h, -.65, 0, PLASTER, trim, { back: true }); }
  K.world();
}

// ---- Mercanzia: 15 m wide, two pointed arches, traceried windows, marble balcony in the middle
function* mercanzia(K, G, B) {
  const b = B.get(148845016), c = '#a4604a', h = 16.9; carcass(K, G, b, { h, T: 9, side: [1.25, c], inn: '#b4785c', over: 0, slope: .2, skip: (ri, i) => i === 12 }); K.world(); const o = B.get(148845103); carcass(K, null, o, { h: 13.6, side: [1, '#cf8a5c'] }); yield;
  const f = fronts(b)[0], L = K.edge(f.l, f.r), n = 2, P = L/n; vaults(K, 0, L, 2, 3.4, 4.6, 4);
  const win = u => { K.ring({ u, y: 10.9, w: 2, h: 4.2, t: 'p', rise: 1.5 }, .4, .16, '#b3725a', CARVED, 0); if (K.far) return K.box(u-.9, u+.9, 10.9, 14.6, 0, .05, GLASS, '#3c4244'); K.fill({ u, y: 10.9, w: 2, h: 4.2, fill: MARBLE, c: C.marble }, [[u-1,10.9],[u+1,10.9],[u+1,13.6],[u+.55,14.6],[u,15.1],[u-.55,14.6],[u-1,13.6]], .04); for (const s of [-.48, .48]) K.opening({ u: u+s, y: 11, w: .74, h: 2.7, t: 'p', fill: GLASS, c: '#3c4244', d: -.02 }, .06, {}); K.opening({ u, y: 13.65, w: .62, t: 'o', fill: GLASS, c: '#3c4244', d: -.02 }, .06, {}); K.lathe(u, .12, [[.11,11],[.08,11.1],[.08,12.8],[.14,13.1]], MARBLE, C.marble, { n: 6 }); K.box(u-1.3, u+1.3, 10.4, 10.9, 0, .3, CARVED, C.marble, { bottom: true }); };
  const wall = (L, n, e) => { const P = L/n; K.wall(0, L, 0, h, 0, { c, thick: .8, holes: row(n, 0, L, { y: 0, w: P-1.5, h: Math.min(8.6, 4.6+(P-1.5)*.68), t: 'p', rise: Math.min(4, (P-1.5)*.68), open: true, f: [.6, .16, '#b0694f', CARVED] }) }); K.mould(0, L, 9.1, 9.45, .25, '#b98168', CARVED); K.band(0, L, 15.6, 16.6, 0, LOZENGE, '#b98168', .8, .12); K.mould(0, L, 16.6, h, .3, '#b98168'); K.mould(0, L, 15.3, 15.6, .15, '#b98168', CARVED); if (!K.far) for (let i = 0; i <= n; i++) { const u = Math.min(L-.7, Math.max(.7, P*i)); K.box(u-.78, u+.78, 0, 1, -.9, .14, STONE, '#b9a68c', { back: true }); K.box(u-.85, u+.85, 4, 4.7, -.95, .22, CARVED, '#b98168', { back: true, bottom: true }); for (const s of [-.5, 0, .5]) K.lathe(u+s, .05, [[.16,1],[.16,4]], BRICK, c, { n: 6 }); } };
  wall(L, 2); for (const u of [P/2, P*1.5]) win(u); if (!K.far) for (const u of [.75, L-.75]) { K.ring({ u, y: 7.4, w: .95, t: 'o' }, .2, .16, C.marble, STONE, 0, 'all'); K.ball(u, 7.85, .1, .3, MARBLE, C.marble, 8); }
  yield; { const u = L/2, m = C.marble; K.ring({ u, y: 7, w: 1.3, t: 'o' }, .25, .2, m, STONE, 0, 'all'); K.lathe(u, 0, [[.1,9],[.35,9.5],[1.05,10.2],[1.05,10.45]], CARVED, m, { a0: 0, a1: Math.PI, n: 5 }); K.lathe(u, 0, [[1.02,10.4],[1.02,11.4],[1.1,11.5]], CARVED, m, { a0: 0, a1: Math.PI, n: 5 }); K.box(u-.6, u+.6, 10.5, 13, 0, .06, VOID, '#3c2f28'); for (const a of [.02, .9, 2.24, 3.12]) K.rod([u+Math.cos(a)*1, 11.4, Math.sin(a)*1],[u+Math.cos(a)*1, 13.4, Math.sin(a)*1], .07, .07, MARBLE, m); K.lathe(u, 0, [[1.1,13.4],[1.2,13.8],[1,14.3],[.65,15.2],[.35,16.8],[.12,18.3],[.18,18.5],[0,18.9]], CARVED, m, { a0: 0, a1: Math.PI, n: 5 }); if (!K.far) for (let i = 0; i <= 5; i++) { const a = i/5*Math.PI; K.lathe(u+Math.cos(a)*1.12, Math.sin(a)*1.12, [[.1,13.6],[.1,14.6],[0,15.6]], MARBLE, m, { n: 4 }); } }
  K.world();
  { const L2 = K.edge([294,26.2], [291.5,18.7]); K.wall(0, L2, 9, h, .02, { c }); win(L2/2); K.mould(0, L2, 9.1, 9.45, .25, '#b98168', CARVED); K.band(0, L2, 15.6, 16.6, .02, LOZENGE, '#b98168', .8, .12); K.world(); }
  { const L3 = K.edge([277,22.6], [277.1,45.5]); K.wall(0, L3, 9, h, .02, { c, holes: row(4, 2, L3, { y: 11, w: 1.1, h: 2.4, fill: GLASS, d: .01, f: [.25, .1, '#b98168'] }) }); K.world(); }
  K.world(); K.merlon([[277,22.6],[291.5,18.7],[294,26.2],[284.7,29.6],[277.05,31]], h, { c, w: 1.2, gap: .95, h: 2.4, t: .45 });
}

export default [
  { name: 'Torre Garisenda', kind: 'tower', x: 299, z: -52, r: 16, reach: 1.3, view: [276, -50, -97], build: towers },
  { name: 'Santi Bartolomeo e Gaetano', kind: 'church', x: 336, z: -44, r: 34, view: [306, -16, -52], build: bartolomeo, solid(geo) { const p = [309.3,-28.6], q = [338.9,-12.9]; for (let i = 0; i <= 6; i++) for (const s of [-.3, .3]) geo.addPost(...along(p, q, Math.min(33, Math.max(.5, 33.5*i/6+s)), -.45), .45); } },
  { name: 'Palazzo degli Strazzaroli', kind: 'palace', x: 271, z: -18, r: 24, view: [296, -18, 90], build: strazzaroli },
  { name: 'Palazzo della Mercanzia', kind: 'palace', x: 284, z: 32, r: 22, view: [279, 0, 187], build: mercanzia, solid(geo, B) { const f = fronts(B.get(148845016))[0]; for (const u of [.75, f.L/2, f.L-.75]) for (const s of [-.35, .35]) geo.addPost(...along(f.l, f.r, u+s, -.4), .42); } },
];
