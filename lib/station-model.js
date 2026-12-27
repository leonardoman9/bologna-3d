// Bologna Centrale seen from outside: the historic passenger building (Gaetano Ratti, 1871-76) with its rusticated front,
// paired arched windows, the entrance canopy on eight columns, the low wings and end pavilions, and the shelter of platform 1.
import { STONE, PLASTER, GLASS, METAL, LEAF, DOOR, ROUGH, CLOTH, CONCRETE, FACE, col } from './places-kit.js';
import { at, WIDTH as W, DEPTH, AXES, COLUMNS, PORCH, BACK_DOORS, WINGS, PAVILIONS, PAV, ROOM, ROOMS, HALL_STAIR, ARCADE } from './station-plan.js';

export const YELLOW = '#cdaa70', TRIM = '#e2d8c2', STONEC = '#b9ab96', IRON = '#2c2e31', ROOF = '#a9624a', GRANITE = '#b9a196';
// The front of a wall: from (u0,d0) on the left to (u1,d1) on the right, as seen from outside
export const face = (K, u0, d0, u1, d1) => K.edge(at(u0, d0), at(u1, d1));

// Rusticated voussoirs: a flat ring with its joints, round the head of an arch
function voussoirs(K, u, spring, r, width, n, c = '#d5b67e', w = 0) {
  for (let i = 0; i < n; i++) {
    const a0 = i/n*Math.PI + .012, a1 = (i+1)/n*Math.PI - .012, P = (a, q) => [u + Math.cos(a)*q, spring + Math.sin(a)*q, w + .07];
    K.quad(P(a0, r), P(a0, r + width), P(a1, r + width), P(a1, r), STONE, c);
    K.quad(P(a1, r), P(a1, r + width), [u + Math.cos(a1)*(r + width), spring + Math.sin(a1)*(r + width), w], [u + Math.cos(a1)*r, spring + Math.sin(a1)*r, w], PLASTER, col(c, .8));
  }
}
// The paired window of the upper floor: two narrow arches on a colonnette under one wide arch, with a roundel above
function biforate(K, u, y, w = 2.05, h = 3.3) {
  const spring = y + h - w/2, half = w/2, sw = half - .14, sh = spring - y - .1;
  for (const s of [-1, 1]) K.opening({ u: u + s*half/2, y, w: sw, h: sh + sw*.2, fill: GLASS, d: .004, t: 'r' }, .025, { k: STONE, c: TRIM });
  K.opening({ u, y: spring + .24, w: .46, h: .46, t: 'o', fill: GLASS, d: .004 }, .025, { k: STONE, c: TRIM });
  for (const s of [-1, 1]) K.ring({ u: u + s*half/2, y, w: sw, h: sh + sw*.2, t: 'r' }, .1, .09, TRIM, PLASTER, 0, true);
  K.ring({ u, y: spring + .24, w: .46, h: .46, t: 'o' }, .11, .08, TRIM, PLASTER, 0, 'all');
  K.column(u, .06, sh - .05, .07, { c: TRIM, cap: TRIM, capH: .2, base: .14, y, n: 8 });
  K.ring({ u, y, w, h, t: 'r' }, .2, .14, TRIM, PLASTER, 0, true);
  voussoirs(K, u, spring, half + .22, .72, 9);
  K.box(u - half - .25, u + half + .25, y - .2, y, 0, .24, PLASTER, TRIM, { bottom: true });
}
// Dentilled cornice along a front of length L
function cornice(K, L, y, deep = 1) {
  K.mould(-.12, L + .12, y - 2.3, y - 2.05, .12, TRIM);
  K.mould(-.14, L + .14, y - 1.0, y - .82, .18, TRIM);
  for (let u = .2; u < L - .15; u += .46) K.box(u, u + .22, y - .82, y - .58, 0, .34*deep, PLASTER, TRIM, { bottom: true });
  K.box(-.45*deep, L + .45*deep, y - .58, y - .36, -.1, .55*deep, PLASTER, TRIM, { bottom: true });
  K.box(-.62*deep, L + .62*deep, y - .36, y - .16, -.1, .72*deep, PLASTER, TRIM, { bottom: true });
  K.box(-.2, L + .2, y - .16, y + .3, -.35, .2, PLASTER, TRIM, { back: true });
}
function lantern(K, u, y) {
  const z = .42;
  K.box(u - .09, u + .09, y + .55, y + .95, 0, .05, METAL, IRON);
  K.rod([u, y + .62, .04], [u, y + .98, z], .022, .022, METAL, IRON, 5);
  K.rod([u, y + .9, .04], [u, y + .98, z], .016, .016, METAL, IRON, 4);
  K.rod([u, y + .98, z], [u, y + .72, z], .018, .018, METAL, IRON, 4);
  K.rod([u, y + .58, z], [u, y + .74, z], .2, .03, METAL, IRON, 6);
  K.rod([u, y + .12, z], [u, y + .58, z], .11, .17, FACE, '#f2d596', 6);
  K.rod([u, y + .05, z], [u, y + .12, z], .05, .13, METAL, IRON, 6);
  K.ball(u, y + .02, z, .045, METAL, IRON, 6);
}
// The station's own emblem (invented) on top of the digital clock: rails running into a rising sun
function emblem(K, u, y, w) {
  const R = .52, P = (a, r, dz = 0) => [u + Math.cos(a)*r, y + Math.sin(a)*r, w + dz], BLUE = '#1d3557', GOLD = '#d9b65a';
  for (let i = 0; i < 24; i++) { const a = i/24*Math.PI*2, b = (i + 1)/24*Math.PI*2;
    K.quad(P(a, 0), P(a, R), P(b, R), P(b, 0), METAL, BLUE); K.quad(P(a, R - .07, .02), P(a, R + .03, .02), P(b, R + .03, .02), P(b, R - .07, .02), METAL, GOLD); }
  for (let i = 0; i < 8; i++) { const a = i/8*Math.PI, b = (i + 1)/8*Math.PI; K.quad(P(a, 0, .015), P(a, .17), P(b, .17), P(b, 0, .015), METAL, GOLD); }
  for (let i = 1; i < 6; i++) { const a = i/6*Math.PI; K.rod(P(a, .22, .02), P(a, .37, .02), .022, .012, METAL, GOLD, 4); }
  for (const s of [-1, 1]) K.rod([u + s*.3, y - .36, w + .03], [u + s*.05, y - .02, w + .03], .032, .016, METAL, GOLD, 4);
  for (const [dy, h] of [[-.3, .24], [-.19, .16], [-.1, .1]]) K.rod([u - h, y + dy, w + .02], [u + h, y + dy, w + .02], .016, .016, METAL, GOLD, 4);
  K.box(u - .16, u + .16, y - R - .12, y - R + .03, w - .2, w, METAL, '#4a4c50', { back: true });
}
const plinth = (K, u0, u1, w = 0) => K.box(u0, u1, -.9, 1.0, w - .1, w + .14, ROUGH, STONEC);
const archFill = { k: STONE, c: YELLOW };
// Ground floor arch: stone voussoirs round a through door or a barred window
function groundArch(K, u, w, h, barred) {
  const spring = h - w/2;
  voussoirs(K, u, spring, w/2 + .2, .75, 9);
  K.ring({ u, y: barred ? 1.2 : 0, w, h: barred ? h - 1.2 : h, t: 'r' }, .22, .1, STONEC, STONE, 0, true);
  if (barred) { for (let x = -w/2 + .22; x < w/2; x += .22) K.box(u + x - .018, u + x + .018, 1.2, spring + Math.sqrt(Math.max(0, w*w/4 - x*x)), -.12, -.08, METAL, IRON, { back: true });
    for (const y of [2.3, 3.4, spring]) K.box(u - w/2, u + w/2, y - .03, y + .03, -.12, -.07, METAL, IRON, { back: true }); return; }
  // dark metal door frame with its transom and fanlight bars, set deep in the wall
  const z0 = -.5, z1 = -.4;
  K.box(u - w/2, u + w/2, spring - .14, spring + .06, z0, z1, METAL, IRON, { back: true, bottom: true });
  for (const x of [-w/2 + .06, w/2 - .06]) K.box(u + x - .06, u + x + .06, 0, spring, z0, z1, METAL, IRON, { back: true });
  for (let i = 1; i < 4; i++) { const a = i/4*Math.PI; K.rod([u, spring, (z0 + z1)/2], [u + Math.cos(a)*w/2, spring + Math.sin(a)*w/2, (z0 + z1)/2], .035, .035, METAL, IRON, 4); }
}
export function* central(K) {
  const H = 17.8;
  // ---- front
  face(K, 0, 0, W, 0);
  K.wall(0, W, -1.4, 0, 0, { k: STONE, c: STONEC });
  const doors = AXES.slice(1, 8).map(u => ({ u, y: 0, w: 2.7, h: 5.9, t: 'r', open: true }));
  const bars = [AXES[0], AXES[8]].map(u => ({ u, y: 1.2, w: 2.5, h: 4.7, t: 'r', fill: GLASS, d: .35, c: '#22262b' }));
  const ups = AXES.map(u => ({ u, y: 9.35, w: 2.05, h: 3.3, t: 'r', fill: PLASTER, c: '#d8cbaa', d: .14 }));
  K.wall(0, W, 0, H - 2.05, 0, { k: STONE, c: YELLOW, holes: [...doors, ...bars, ...ups], thick: .6, back: [STONE, STONEC] });
  K.wall(0, W, H - 2.05, H - .4, 0, { k: PLASTER, c: YELLOW });
  plinth(K, -.14, AXES[1] - 1.55);
  for (let i = 1; i < 7; i++) plinth(K, AXES[i] + 1.55, AXES[i+1] - 1.55);
  plinth(K, AXES[7] + 1.55, W + .14);
  yield;
  for (const u of AXES.slice(1, 8)) groundArch(K, u, 2.7, 5.9, false);
  yield;
  for (const u of [AXES[0], AXES[8]]) groundArch(K, u, 2.5, 5.9, true);
  for (const u of AXES) { K.sub(0, 0, -.14, 0, () => { K.ring({ u, y: 9.35, w: 2.05, h: 3.3, t: 'r' }, -.02, .02, TRIM, PLASTER, 0, true); biforate(K, u, 9.35); }); yield; }
  K.mould(-.14, W + .14, 8.55, 8.95, .2, TRIM);
  cornice(K, W, H);
  // wrought-iron lanterns on the piers between the doors; their panes (FACE) glow at night
  for (let i = 1; i < 7; i++) lantern(K, (AXES[i] + AXES[i+1])/2, 3.3);
  yield;
  // ---- the two sides above the wings, and the back towards the tracks
  for (const [u0, d0, u1, d1] of [[0, DEPTH, 0, 0], [W, 0, W, DEPTH]]) {
    const L = face(K, u0, d0, u1, d1), list = [3.4, 9.5, 15.6];
    const door = u0 === 0 ? [{ u: DEPTH - (HALL_STAIR.d0 + HALL_STAIR.d1)/2, y: 0, w: HALL_STAIR.d1 - HALL_STAIR.d0, h: 3, t: 'q', open: true }, { u: DEPTH - 13.05, y: 0, w: 2.24, h: 2.53, t: 'q', open: true }] : [];      // to the underpass and to the lift
    K.wall(0, L, -.9, H - 2.05, 0, { k: STONE, c: YELLOW, thick: door.length ? .01 : 0, holes: [...door, ...list.map(u => ({ u, y: 10.2, w: 1.5, h: 2.6, t: 'r', fill: GLASS, d: .2, f: [.2, .1, TRIM, PLASTER] }))] });
    for (const u of list) voussoirs(K, u, 12.05, .97, .6, 9);
    K.wall(0, L, H - 2.05, H - .4, 0, { k: PLASTER, c: YELLOW }); K.mould(0, L, 8.55, 8.95, .2, TRIM); cornice(K, L, H, .9);
    yield;
  }
  face(K, W, DEPTH, 0, DEPTH);
  K.wall(0, W, -1.4, 0, 0, { k: STONE, c: STONEC });
  const back = BACK_DOORS.map(u => ({ u: W - u, y: 0, w: 2.6, h: 4.7, t: 'r', open: true }));
  const rest = AXES.filter(u => !BACK_DOORS.includes(u)).map(u => ({ u: W - u, y: 1.2, w: 2.2, h: 3.5, t: 'r', fill: GLASS, d: .3, f: [.22, .08, STONEC, STONE] }));
  K.wall(0, W, 0, H - 2.05, 0, { k: STONE, c: YELLOW, thick: .6, back: [STONE, STONEC], holes: [...back, ...rest, ...AXES.map(u => ({ u, y: 9.35, w: 1.8, h: 3.2, t: 'r', fill: GLASS, d: .2, f: [.2, .1, TRIM, PLASTER] }))] });
  for (const h of back) groundArch(K, h.u, 2.6, 4.7, false);
  for (const u of AXES) voussoirs(K, u, 11.65, 1.12, .6, 9);
  K.wall(0, W, H - 2.05, H - .4, 0, { k: PLASTER, c: YELLOW }); K.mould(0, W, 8.55, 8.95, .2, TRIM); cornice(K, W, H, .9);
  plinth(K, -.14, W - BACK_DOORS[4] - 1.5); plinth(K, W - BACK_DOORS[0] + 1.5, W + .14);
  face(K, 0, 0, W, 0);
  K.hip([[.2, -.2], [W - .2, -.2], [W - .2, -DEPTH + .2], [.2, -DEPTH + .2]], H + .1, .22, 0, ROOF);
  yield;
  // ---- the canopy before the entrance: eight granite columns, a stone beam, a terrace of planters and three flags
  face(K, 0, 0, W, 0);
  const wc = PORCH - .45;
  for (const u of COLUMNS) { K.column(u, wc, 6.75, .34, { c: GRANITE, k: PLASTER, cap: '#cfc4ae', capH: .62, base: .42, n: 14 }); yield; }
  const a = .35, b = W - .35;
  K.box(a, b, 6.75, 7.1, PORCH - .9, PORCH, STONE, STONEC, { bottom: true, back: true });
  K.box(a, b, 7.1, 7.65, PORCH - .82, PORCH - .06, PLASTER, '#a89b88', { back: true });
  for (const u of [a + .02, b - .72]) K.box(u, u + .7, 6.75, 7.65, 0, PORCH - .8, STONE, STONEC, { bottom: true });
  K.box(a - .2, b + .2, 7.65, 7.95, -.05, PORCH + .25, STONE, '#c4b8a2', { bottom: true });
  // coffered ceiling seen from the pavement
  K.quad([a, 7.0, 0], [b, 7.0, 0], [b, 7.0, PORCH - .5], [a, 7.0, PORCH - .5], PLASTER, '#8d806b');
  for (const u of COLUMNS.slice(1, -1)) K.box(u - .25, u + .25, 6.75, 7.0, 0, PORCH - .9, STONE, STONEC, { bottom: true });
  for (let u = a + .2; u < b - 1.4; u += 1.55) {
    if (u + 1.3 > W/2 - 2.4 && u < W/2 + 2.4) continue;
    K.box(u, u + 1.3, 7.95, 8.35, PORCH - .42, PORCH + .1, STONE, '#cfc7b6', { bottom: true, back: true });
    for (let i = 0; i < 4; i++) K.ball(u + .2 + i*.31, 8.45 + (i % 2)*.09, PORCH - .16, .24 + (i % 3)*.03, LEAF, '#55703f', 6);
  }
  yield;
  // housing of the digital clock (the three flags over it are cloth in the wind: lib/station-flags.js)
  K.box(W/2 - 2.3, W/2 + 2.3, 7.95, 9.45, PORCH - .5, PORCH + .06, METAL, '#4a4c50', { back: true });
  emblem(K, W/2, 10.08, PORCH - .03);
  yield;
  // ---- the two clocks on their brackets at the corners (faces and hands are added by the layer)
  for (const u of [-.12, W + .12]) {
    K.box(u - .72, u + .72, 13.25, 14.75, .05, .72, METAL, '#20262f', { bottom: true, back: true });
    K.box(u - .84, u + .84, 14.75, 14.92, 0, .86, METAL, '#20262f', { bottom: true, back: true });
    K.box(u - .66, u + .66, 13.0, 13.25, 0, .6, PLASTER, TRIM, { bottom: true });
    K.box(u - .2, u + .2, 12.3, 13.0, 0, .42, PLASTER, TRIM, { bottom: true });
    K.ball(u, 12.95, .42, .19, PLASTER, TRIM, 8); K.ball(u, 12.32, .2, .14, PLASTER, TRIM, 8);
  }
  K.world();
}
// a ground-floor bay: an open door, or a glazed arch with the dark frames of its shutters
const bay = (u, w, h, open) => open ? { u, y: 0, w, h, t: 'r', open: true } : { u, y: 0, w, h, t: 'r', fill: GLASS, d: .32, c: '#27302f' };
const near = (list, v) => list.some(x => Math.abs(x - v) < .3);
// the moulded stone surround and the voussoirs of a ground-floor arch, with the iron of its fanlight
export function surround(K, u, w, h, open) {
  const spring = h - w/2;
  voussoirs(K, u, spring, w/2 + .2, .55, 9);
  K.ring({ u, y: 0, w, h, t: 'r' }, .2, .1, STONEC, STONE, 0, true);
  const z = -.2;
  K.box(u - w/2, u + w/2, spring - .07, spring + .05, z - .1, z, METAL, IRON, { back: true, bottom: true });
  for (const x of open ? [-w/2 + .05, w/2 - .05] : [-w/2 + .05, 0, w/2 - .05]) K.box(u + x - .04, u + x + .04, 0, spring, z - .1, z, METAL, IRON, { back: true });
  for (let i = 1; i < 4; i++) { const a = i/4*Math.PI; K.rod([u, spring, z], [u + Math.cos(a)*w/2, spring + Math.sin(a)*w/2, z], .03, .03, METAL, IRON, 4); }
}
// The low wings, one storey and a half: tall arches, a row of small square windows, a tiled roof with its skylights;
// an iron shelter on brackets towards the square, shop arches towards platform 1
export function* wings(K) {
  const h = WINGS.h, d = WINGS.d;
  for (const [u0, u1] of [WINGS.west, WINGS.east]) {
    const west = u0 < 0, n = Math.round((u1 - u0)/4), step = (u1 - u0)/n, room = west ? null : ROOMS.find(r => r.id === 'edicola');
    for (const back of [false, true]) {
      const dd = back ? DEPTH : d, L = back ? face(K, u1, dd, u0, dd) : face(K, u0, dd, u1, dd), local = u => back ? u1 - u : u - u0;
      const holes = [], lows = [];
      for (let i = 0; i < n; i++) {
        const u = u0 + step*(i + .5);
        if (!west || back) holes.push({ u: local(u), y: 6.05, w: 1.0, h: 1.1, t: 'q', fill: GLASS, d: .22, f: [.12, .06, TRIM, PLASTER] });
        if (west && u > ROOM.u0 - 1.2 && u < ROOM.u1 + 1.2) continue;          // the waiting room has openings of its own
        lows.push(bay(local(u), 2.3, 4.3, !!room && near(back ? room.back : room.front, u) || !back && ARCADE.some(r => near(r.front, u))));
      }
      const own = lows.length;
      if (west && !back) lows.push({ u: local(ROOM.front), y: 0, w: 2.3, h: 3.6, t: 'r', open: true }, ...ROOM.windows.map(u => ({ u: local(u), y: 1.0, w: 2.0, h: 3.1, t: 'r', fill: GLASS, d: .3 })));
      if (west && back) lows.push({ u: local(ROOM.back), y: 0, w: 2.1, h: 3.9, t: 'r', open: true });
      // the back of the west wing leaves the breach free: two walls with the gap between them
      const cut = west && back ? [local(ROOM.breach[1]) - .35, local(ROOM.breach[0]) + .35] : null;
      const opt = hs => ({ k: STONE, c: YELLOW, holes: hs, thick: .4, back: [STONE, STONEC] });
      if (cut) { const all = [...holes, ...lows]; K.wall(0, cut[0], 0, h - .7, 0, opt(all.filter(q => q.u < cut[0]))); K.wall(cut[1], L, 0, h - .7, 0, opt(all.filter(q => q.u > cut[1]))); K.wall(cut[0], cut[1], 5.05, h - .7, 0, { k: STONE, c: YELLOW }); }
      else K.wall(0, L, 0, h - .7, 0, opt([...holes, ...lows]));
      K.wall(0, L, h - .7, h, 0, { k: PLASTER, c: TRIM });
      K.wall(0, L, -1.4, 0, 0, { k: STONE, c: STONEC });      // down to the ground, which lies well under the floor on the track side
      K.box(-.05, L + .05, h - .16, h + .05, -.05, .4, PLASTER, TRIM, { bottom: true });
      for (let u = .3; u < L - .2; u += .7) K.box(u, u + .2, h - .42, h - .16, 0, .24, PLASTER, TRIM, { bottom: true });
      K.mould(0, L, 5.2, 5.45, .12, TRIM);
      lows.forEach((q, i) => { if (i < own) surround(K, q.u, q.w, q.h, !!q.open); else if (q.t === 'r') voussoirs(K, q.u, q.y + q.h - q.w/2, q.w/2 + .06, .5, 9); });
      { const gaps = lows.filter(q => !q.y).map(q => [q.u - q.w/2 - .15, q.u + q.w/2 + .15]); if (cut) gaps.push(cut); let a = 0; for (const [g0, g1] of gaps.sort((p, r) => p[0] - r[0])) { if (g0 > a) plinth(K, a, g0); a = g1; } if (L > a) plinth(K, a, L); }      // none in front of a door or of the breach
      yield;
      if (!back) {              // the iron shelter, on scrolled brackets
        K.shed(.15, L - .15, 0, 3.1, 4.6, 5.05, '#4d5358', METAL);
        K.box(.15, L - .15, 4.4, 4.62, 3.0, 3.12, METAL, IRON, { bottom: true, back: true });
        K.quad([.15, 5.03, 0], [.15, 4.58, 3.08], [L - .15, 4.58, 3.08], [L - .15, 5.03, 0], METAL, '#3a3f43');
        for (let i = 0; i <= n; i++) { const u = Math.max(.3, Math.min(L - .3, step*i));
          K.rod([u, 4.65, 0], [u, 4.55, 3.05], .06, .05, METAL, IRON, 5); K.rod([u, 3.1, .04], [u, 4.7, .04], .05, .05, METAL, IRON, 5);
          let prev = [u, 3.2, .06]; for (let k = 1; k <= 6; k++) { const a = k/6*Math.PI/2, p = [u, 3.2 + Math.sin(a)*1.33, .06 + (1 - Math.cos(a))*2.4]; K.rod(prev, p, .045, .045, METAL, IRON, 4); prev = p; }
          K.ball(u, 4.15, .5, .12, METAL, IRON, 6); }
        for (let i = 1; i < n; i += 2) { const u = step*i + 1.1; K.rod([u, 4.55, 1.7], [u, 4.05, 1.7], .012, .012, METAL, IRON, 4); K.rod([u, 4.0, 1.7], [u, 4.1, 1.7], .14, .05, METAL, IRON, 6); K.ball(u, 3.86, 1.7, .14, FACE, '#f2e6c4', 8); }
      }
      yield;
    }
    face(K, u0, d, u1, d);
    const L = u1 - u0, deep = DEPTH - d;
    K.hip([[0, .3], [L, .3], [L, -deep - .3], [0, -deep - .3]], h, .3, 0, ROOF);
    // the little skylights in a row on the slope towards the square
    if (!west) for (let i = 0; i < n; i++) { const u = step*(i + .5); K.box(u - .5, u + .5, h + .5, h + 1.25, -2.9, -2.0, PLASTER, TRIM, { back: true }); K.quad([u - .38, h + .66, -1.98], [u + .38, h + .66, -1.98], [u + .38, h + 1.12, -1.98], [u - .38, h + 1.12, -1.98], GLASS, '#3a454d'); }
    K.world(); yield;
  }
}
// The end pavilions, reaching forward into the square: arches, a row of small squares level with the wings' windows, then
// a tall upper floor of round-headed windows, a bracketed cornice and a hipped roof with its chimneys
export function* pavilions(K) {
  for (const [u0, u1] of PAVILIONS) {
    const room = ROOMS.find(r => r.u0 === u0);
    yield* house(K, { u0, u1, d0: PAV.d0, d1: PAV.d1, h: PAV.h, doors: room, bays: [5, 10], chimneys: [[.3, 6], [.68, 9], [.45, 27]] });
  }
}
// A house of the station in the manner of the end pavilions: ground arches (open where `doors` says: u on the front and
// back, d on the sides), a row of small squares, above 11 m a floor of tall round-headed windows, cornice and hipped roof.
// `open` lists sides whose doors are elsewhere, `skip` sides not to draw (built against a neighbour)
export function* house(K, { u0, u1, d0, d1, h, doors = null, bays = null, chimneys = [[.3, 6], [.7, 8]], skip = [], roof = true }) {
  const tall = h >= 12, mid = h >= 9;
  for (const [a, da, b, db, side] of [[u0, d0, u1, d0, 'front'], [u1, d0, u1, d1, 'east'], [u1, d1, u0, d1, 'back'], [u0, d1, u0, d0, 'west']]) {
    if (skip.includes(side)) continue;
    const L = face(K, a, da, b, db), across = side === 'front' || side === 'back', n = bays ? bays[across ? 0 : 1] : Math.max(1, Math.round(L/3.9)), step = L/n, holes = [], lows = [];
    for (let i = 0; i < n; i++) { const u = step*(i + .5), pos = side === 'front' ? u0 + u : side === 'back' ? u1 - u : side === 'east' ? d0 + u : d1 - u;
      lows.push(bay(u, Math.min(2.3, step - 1), Math.min(4.3, h - .9), !!doors && near(doors[side], pos)));
      if (mid) holes.push({ u, y: 6.0, w: 1.0, h: 1.1, t: 'q', fill: GLASS, d: .22, f: [.12, .06, TRIM, PLASTER] });
      if (tall) holes.push({ u, y: 9.45, w: 1.35, h: Math.min(3.2, h - 10.3), t: 'r', fill: GLASS, d: .25, c: '#2b3238', f: [.16, .09, TRIM, PLASTER] });
      if (h >= 14) holes.push({ u, y: 13.3, w: .55, h: .4, t: 'q', fill: GLASS, d: .15 }); }
    K.wall(0, L, -.9, h - .9, 0, { k: STONE, c: YELLOW, holes: [...lows, ...holes], thick: .4, back: [STONE, STONEC] });
    K.wall(0, L, h - .9, h - .3, 0, { k: PLASTER, c: YELLOW });
    for (const q of lows) surround(K, q.u, q.w, q.h, !!q.open);
    if (tall) for (let i = 0; i < n; i++) { const u = step*(i + .5); voussoirs(K, u, 9.45 + Math.min(3.2, h - 10.3) - .675, .85, .42, 7); K.box(u - .9, u + .9, 9.28, 9.45, 0, .18, PLASTER, TRIM, { bottom: true }); }
    if (mid) K.mould(-.1, L + .1, 5.2, 5.45, .12, TRIM); if (h >= 11) K.mould(-.14, L + .14, 8.5, 8.95, .2, TRIM); if (h >= 14) K.mould(-.1, L + .1, 12.9, 13.05, .1, TRIM);
    for (let u = .25; u < L - .2; u += .62) K.box(u, u + .2, h - .62, h - .34, 0, .34, PLASTER, TRIM, { bottom: true });
    K.box(-.55, L + .55, h - .34, h - .14, -.1, .62, PLASTER, TRIM, { bottom: true }); K.box(-.3, L + .3, h - .14, h + .12, -.2, .36, PLASTER, TRIM, { bottom: true, back: true });
    { let v = 0; for (const q of lows) { plinth(K, v, q.u - q.w/2 - .15); v = q.u + q.w/2 + .15; } plinth(K, v, L); }
    yield;
  }
  if (!roof) return;
  face(K, u0, d0, u1, d0);
  const L = u1 - u0, deep = d1 - d0;
  K.hip([[-.4, .4], [L + .4, .4], [L + .4, -deep - .4], [-.4, -deep - .4]], h + .05, .34, .4, '#8a4a38');
  for (const [u, w] of chimneys) { if (w > deep - 2) continue; K.box(L*u - .35, L*u + .35, h + .5, h + 3.6, -w - .3, -w + .3, PLASTER, '#c9a878', { back: true }); K.box(L*u - .45, L*u + .45, h + 3.6, h + 3.78, -w - .4, -w + .4, PLASTER, TRIM, { back: true, bottom: true }); }
  K.world(); yield;
}
// the walls of a palace towards its courtyard, with a door on each side, and its roof round the open middle
export function* court(K, { u0, u1, d0, d1, h, court: [a, b, c, e] }) {
  for (const [x0, y0, x1, y1, door] of [[b, c, a, c, b - (-82.55)], [a, e, b, e, -82.55 - a], [a, c, a, e, 1.7 - c], [b, e, b, c, e - 1.7]]) {
    const L = face(K, x0, y0, x1, y1), holes = [{ u: door, y: 0, w: 2.3, h: 4.3, t: 'r', open: true }], n = Math.round(L/3.9);
    for (let i = 0; i < n; i++) { const u = L*(i + .5)/n; holes.push({ u, y: 6.0, w: 1.0, h: 1.1, t: 'q', fill: GLASS, d: .2, f: [.12, .06, TRIM, PLASTER] }); if (h >= 12) holes.push({ u, y: 8.7, w: 1.2, h: 2.4, t: 'r', fill: GLASS, d: .2, f: [.14, .08, TRIM, PLASTER] }); }
    K.wall(0, L, -.9, h - .3, 0, { k: STONE, c: YELLOW, holes, thick: .35, back: [STONE, STONEC] });
    surround(K, door, 2.3, 4.3, true); K.mould(0, L, 5.2, 5.45, .1, TRIM); K.box(-.1, L + .1, h - .3, h + .1, -.2, .3, PLASTER, TRIM, { bottom: true, back: true });
    K.world(); yield;
  }
}
export function* palaceRoof(K, { u0, u1, d0, d1, h, court: [a, b, c, e] }) {
  for (const [x0, x1, y0, y1] of [[u0, u1, d0, c], [u0, u1, e, d1], [u0, a, c, e], [b, u1, c, e]]) { face(K, x0, y0, x1, y0); const L = x1 - x0, deep = y1 - y0; K.hip([[-.4, .4], [L + .4, .4], [L + .4, -deep - .4], [-.4, -deep - .4]], h + .05, .34, .2, '#8a4a38'); K.world(); }
  face(K, u0, d0, u1, d0); for (const u of [5, 13, 23, 31]) K.box(u - .35, u + .35, h + .5, h + 3.2, -4.2, -3.6, PLASTER, '#c9a878', { back: true }); K.world(); yield;
}
// Platform 1: a pitched roof on iron trusses with a skylight along the ridge, on iron posts. Heights follow the ground
// (no fixed floor), so it is cut every few metres
export function* shelter(K, { d0, d1, roof, u0, u1 }) {
  K.world();
  const IRONC = '#3d474b', RISE = 1.35;
  for (let u = u0; u < u1 - .1; u += 10) {
    const e = Math.min(u1, u + 10);
    face(K, u, d0, e, d0); const L = e - u, D = d1 - d0 - .2, mid = -D / 2;
    // the two slopes: boards under, felt over, and a band of glass either side of the ridge
    for (const [w0, sign] of [[0, -1], [-D, 1]]) {
      const P = (x, k) => [x, roof + RISE * k, w0 + sign * D / 2 * k], lay = (k0, k1, under, top) => {
        const a = P(0, k0), b = P(L, k0), c = P(L, k1), d = P(0, k1);
        if (sign < 0) { K.quad(a, b, c, d, PLASTER, under); K.quad([0, a[1] + .08, a[2]], [0, d[1] + .08, d[2]], [L, c[1] + .08, c[2]], [L, b[1] + .08, b[2]], CONCRETE, top); }
        else { K.quad(a, d, c, b, PLASTER, under); K.quad([0, a[1] + .08, a[2]], [L, b[1] + .08, b[2]], [L, c[1] + .08, c[2]], [0, d[1] + .08, d[2]], CONCRETE, top); }
      };
      lay(0, .68, '#cdc8bb', '#8f8a80'); lay(.68, 1, '#f1f6f7', '#b9c6ca');
      K.box(0, L, roof - .12, roof + .12, w0 - .06, w0 + .06, METAL, '#4f5d62', { bottom: true, back: true });
    }
    K.rod([0, roof + RISE + .05, mid], [L, roof + RISE + .05, mid], .07, .07, METAL, IRONC, 5);
    // a truss every five metres: bottom chord, the two rafters, struts and ties between them
    for (const x of [1.2, 6.2]) { if (x > L) continue;
      K.rod([x, roof, 0], [x, roof, -D], .05, .05, METAL, IRONC, 5); K.rod([x, roof, 0], [x, roof + RISE, mid], .05, .05, METAL, IRONC, 5); K.rod([x, roof + RISE, mid], [x, roof, -D], .05, .05, METAL, IRONC, 5);
      for (let i = 1; i < 8; i++) { const w = -D * i / 8, h = RISE * (1 - Math.abs(i / 4 - 1)); K.rod([x, roof, w], [x, roof + h, w], .028, .028, METAL, IRONC, 4);
        if (i !== 4) { const to = i < 4 ? i + 1 : i - 1; K.rod([x, roof, w], [x, roof + RISE * (1 - Math.abs(to / 4 - 1)), -D * to / 8], .022, .022, METAL, IRONC, 4); } } }
    const c = 1.2; K.rod([c, -.6, -6.1], [c, roof, -6.1], .12, .09, METAL, IRONC, 8); K.rod([c, roof - 1, -6.1], [c, roof, -5.1], .05, .05, METAL, IRONC, 5); K.rod([c, roof - 1, -6.1], [c, roof, -7.1], .05, .05, METAL, IRONC, 5);
    K.box(c + 3, c + 6, roof - .12, roof - .02, -3.6, -3.35, PLASTER, '#f4f1e6', { bottom: true });
    K.world(); yield;
  }
}
// What platform 1 has on its walls: the arches that become shop windows, wrought-iron lanterns between them, post boxes.
// Every place is [u, d of the wall, height of the sill].
export const SHOPFRONTS = [
  ...PAVILIONS.flatMap(([a, b]) => [0, 1, 2, 3, 4].map(i => [a + (b - a) * (i + .5) / 5, PAV.d1, .05])),
  ...WINGS.east.length ? (([a, b]) => { const n = Math.round((b - a) / 4), room = ROOMS.find(r => r.id === 'edicola');
    return Array.from({ length: n }, (_, i) => [a + (b - a) / n * (i + .5), DEPTH, .05]).filter(([u]) => !near(room?.back, u)); })(WINGS.east) : [],
  ...[0, 1, 7, 8].map(i => [AXES[i], DEPTH, 1.2]),
];
export const PLATFORM_LAMPS = [...[41, 49, 57, 65].map(u => [u, DEPTH]), ...[2, 4].map(i => [(PAVILIONS[1][1] - PAVILIONS[1][0]) * i / 5 + PAVILIONS[1][0], PAV.d1]), ...[2, 4].map(i => [(PAVILIONS[0][1] - PAVILIONS[0][0]) * i / 5 + PAVILIONS[0][0], PAV.d1]), [3.1, DEPTH], [W - 3.1, DEPTH]];
export const POSTBOXES = [[AXES[1] + 2.2, DEPTH], [AXES[7] - 2.2, DEPTH]];
export function* platformWalls(K) {
  for (const [u, d] of PLATFORM_LAMPS) { face(K, u + 1, d, u - 1, d); lantern(K, 1, 3.3); K.world(); yield; }
  for (const [u, d] of POSTBOXES) { face(K, u + 1, d, u - 1, d); K.box(.78, 1.22, .95, 1.6, .02, .26, METAL, '#b3242c', { bottom: true }); K.box(.74, 1.26, 1.6, 1.68, .02, .32, METAL, '#8c1c22', { bottom: true }); K.box(.86, 1.14, 1.38, 1.42, .26, .265, METAL, '#1c1c1c'); K.world(); yield; }
}
