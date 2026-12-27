// Palazzo Paleotti, via Zamboni 25, after the photographs (Street View Oct 2024, Affluences, Archivio Storico Unibo,
// "Palazzi e luoghi del sapere"): brick over a sand coloured base, five barred windows and five shuttered windows, the
// arched stone portal towards Piazza Verdi, deep wooden eaves; inside the 15th-century courtyard porticoed on three sides
// with a loggia, the baroque portal, the stairs and the noble floor (the great hall with the coffered ceiling and the
// painted warrior over the fireplace, and two smaller frescoed rooms). Drawn with lib/places-kit.js (Kit).
import * as THREE from 'three';
import { BRICK, STONE, MARBLE, PLASTER, GLASS, METAL, SHUTTER, DOOR, CARVED, VOID } from './places-kit.js';
import * as P from './paleotti-plan.js';

const SAND = '#cdb28c', BRICKC = '#b58467', STONEC = '#d2c5aa', WOOD = '#5c3e29', IRON = '#24211d', CREAM = '#ebe2cf', DARK = '#2f3238', COTTO = '#a65f40';
const rect = (u0, u1, w0, w1) => [[u0, w0], [u1, w0], [u1, w1], [u0, w1]];

export function drawPaleotti(K) {
  const pf = () => K.edge(P.at(0, 0), P.at(1, 0));               // frame where Kit's (u, w) are the plan's own (u, w)
  const box = (u0, u1, y0, y1, w0, w1, c, k = PLASTER, both = true) => { pf(); K.box(u0, u1, y0, y1, Math.min(w0, w1), Math.max(w0, w1), k, c, { back: both, bottom: true }); };
  const slab = (u0, u1, w0, w1, y0, y1, c, k = PLASTER) => box(u0, u1, y0, y1, w0, w1, c, k);
  const wall = (u0, u1, wc, y0, y1, c = CREAM) => box(u0, u1, y0, y1, wc - .12, wc + .12, c);       // wall along u, centre w
  const wwall = (wc, w0, w1, y0, y1, c = CREAM) => box(wc - .12, wc + .12, y0, y1, w0, w1, c);      // wall along w, centre u

  // ================================================================ outer walls
  // via Zamboni front: sand base below, brick above; holes and stone frames; eaves along the whole front
  { K.edge(P.at(P.P2[0], 0), P.at(P.P1[0], 0)); const fs = u => u + P.HALF, L = P.FRONT;
    const portal = { u: fs(P.PORTAL), y: 0, w: 2.1, h: 3.45, t: 'r', open: true, thick: .55, f: [.3, .16, STONEC, STONE] };
    const grates = P.WIN.map(u => ({ u: fs(u), y: P.GRATE_Y, w: P.GRATE_W, h: P.GRATE_H, t: 'q', fill: GLASS, c: '#6d6a5f', d: .18, f: [.15, .09, STONEC, STONE], sill: .2 }));
    K.wall(0, L, -1, 3.45, 0, { k: PLASTER, c: SAND, holes: [...grates, portal], thick: .55, back: [PLASTER, CREAM], inner: [STONE, STONEC] });
    K.box(0, L, 3.26, 3.46, 0, .1, STONE, STONEC);
    const wins = P.WIN.map(u => ({ u: fs(u), y: P.WIN_Y, w: P.WIN_W, h: P.WIN_H, t: 'q', fill: GLASS, c: DARK, d: .2, f: [.17, .1, STONEC, STONE], sill: .2 }));
    K.wall(0, L, 3.45, P.EAVE, 0, { k: BRICK, c: BRICKC, holes: wins, thick: .55, back: [PLASTER, CREAM], inner: [BRICK, '#9b5b3f'] });
    // fascia below the eaves with its small square vents, the eaves moulding and the wooden rafters
    K.box(0, L, P.EAVE - 1.05, P.EAVE - .35, 0, .05, PLASTER, '#c9af87'); for (const u of P.WIN) K.box(fs(u) - .16, fs(u) + .16, P.EAVE - .95, P.EAVE - .52, .05, .07, PLASTER, '#3a332a');
    K.box(0, L, P.EAVE - .38, P.EAVE - .22, 0, .22, STONE, STONEC); for (let u = .28; u < L; u += .56) K.box(u - .05, u + .05, P.EAVE - .55, P.EAVE - .25, .02, .72, PLASTER, WOOD);
    // shutters of the noble floor: grey slats, folded open beside the windows, closed over two of them
    for (let i = 0; i < P.WIN.length; i++) { const u = fs(P.WIN[i]), y = P.WIN_Y, h = P.WIN_H, w = P.WIN_W;
      if (i === 2 || i === 4) { K.box(u - w / 2 - .03, u + w / 2 + .03, y - .03, y + h + .03, .04, .1, SHUTTER, '#a6a7a2'); }
      else for (const s of [-1, 1]) { K.box(u + s * (w / 2 + .34) - .31, u + s * (w / 2 + .34) + .31, y - .02, y + h + .02, .03, .09, SHUTTER, '#a6a7a2'); } }
    // iron grilles and brick relieving arches over the ground-floor windows
    for (const u of P.WIN) { const s = fs(u), y0 = P.GRATE_Y, y1 = y0 + P.GRATE_H;
      for (let k = -3; k <= 3; k++) K.box(s + k * .155 - .013, s + k * .155 + .013, y0, y1, .12, .155, METAL, IRON);
      for (let k = 0; k < 4; k++) K.box(s - P.GRATE_W / 2, s + P.GRATE_W / 2, y0 + .18 + k * .48, y0 + .21 + k * .48, .125, .16, METAL, IRON);
      K.box(s - .8, s + .8, y1 + .06, y1 + .3, 0, .04, BRICK, '#a05a3d'); }
    // plaques and the little posters near the portal (as in the photographs, our own wording/graphics)
    K.box(fs(.4) - .42, fs(.4) + .42, 6.65, 7.55, 0, .06, MARBLE, '#e4dfd3'); K.box(fs(6.0) - .3, fs(6.0) + .3, 2.0, 2.6, 0, .05, MARBLE, '#e4dfd3');
    K.box(fs(9.9) - .16, fs(9.9) + .16, .9, 2.3, 0, .05, PLASTER, '#b3382e'); K.box(fs(10.35) - .14, fs(10.35) + .14, 1.1, 2.0, 0, .05, PLASTER, '#e8e0cc');
    // the open wooden leaves inside the portal, drainpipes
    for (const s of [-1, 1]) K.box(fs(P.PORTAL) + s * .95 - .45, fs(P.PORTAL) + s * .95 + .45, .02, 2.45, -.3, -.22, DOOR, '#4a2f1f');
    for (const u of [-16.2, 12.3]) K.box(fs(u) - .05, fs(u) + .05, -1, P.EAVE - .3, .02, .1, PLASTER, '#4a3b30'); }

  // east side on Largo Alfredo Trombetti (frame from P3 to P2: u = L at the via Zamboni corner)
  { const L = K.edge(P.at(...P.P3), P.at(...P.P2));
    K.wall(0, L, -1, 3.45, 0, { k: PLASTER, c: SAND, holes: [{ u: L - 2.95, y: P.GRATE_Y, w: 1.3, h: 2.05, t: 'q', fill: GLASS, c: '#6d6a5f', d: .2, f: [.16, .09, STONEC, STONE], sill: .2 }], thick: .5, back: [PLASTER, CREAM] });
    K.box(0, L, 3.26, 3.46, 0, .1, STONE, STONEC);
    K.wall(0, L, 3.45, P.EAVE, 0, { k: BRICK, c: BRICKC, holes: [{ u: L - 3.0, y: P.WIN_Y, w: P.WIN_W, h: P.WIN_H, t: 'q', fill: GLASS, c: DARK, d: .2, f: [.17, .1, STONEC, STONE], sill: .2 }], thick: .5, back: [PLASTER, CREAM] });
    for (const s of [-1, 1]) K.box(L - 3.0 + s * 1.0 - .31, L - 3.0 + s * 1.0 + .31, P.WIN_Y - .02, P.WIN_Y + P.WIN_H + .02, .03, .09, SHUTTER, '#a6a7a2');
    for (let k = -4; k <= 4; k++) K.box(L - 2.95 + k * .15 - .013, L - 2.95 + k * .15 + .013, P.GRATE_Y, P.GRATE_Y + 2.05, .12, .155, METAL, IRON);
    K.box(L - 1.55, L - .55, 2.75, 3.05, 0, .05, MARBLE, '#e4dfd3');
    K.box(0, L, P.EAVE - 1.05, P.EAVE - .35, 0, .05, PLASTER, '#c9af87'); K.box(0, L, P.EAVE - .38, P.EAVE - .22, 0, .22, STONE, STONEC);
    for (let u = .28; u < L; u += .56) K.box(u - .05, u + .05, P.EAVE - .55, P.EAVE - .25, .02, .72, PLASTER, WOOD); }

  // west side on Piazza Verdi: the painted wall (muralL, layers/graffiti.js) stays on this line; we draw the wall behind it
  { const L = K.edge(P.at(...P.P1), P.at(...P.P7));
    K.wall(0, L, -1, 3.45, 0, { k: PLASTER, c: SAND, thick: .5, back: [PLASTER, CREAM] });
    K.box(0, L, 3.26, 3.46, 0, .1, STONE, STONEC);
    K.wall(0, L, 3.45, P.EAVE, 0, { k: BRICK, c: BRICKC, holes: [4.2, 9.2].map(u => ({ u, y: P.WIN_Y, w: P.WIN_W, h: P.WIN_H, t: 'q', fill: GLASS, c: DARK, d: .2, f: [.17, .1, STONEC, STONE], sill: .2 })), thick: .5, back: [PLASTER, CREAM] });
    for (const u of [4.2, 9.2]) for (const s of [-1, 1]) K.box(u + s * 1.0 - .31, u + s * 1.0 + .31, P.WIN_Y - .02, P.WIN_Y + P.WIN_H + .02, .03, .09, SHUTTER, '#a6a7a2');
    K.box(0, L, P.EAVE - 1.05, P.EAVE - .35, 0, .05, PLASTER, '#c9af87'); K.box(0, L, P.EAVE - .38, P.EAVE - .22, 0, .22, STONE, STONEC);
    for (let u = .28; u < L; u += .56) K.box(u - .05, u + .05, P.EAVE - .55, P.EAVE - .25, .02, .72, PLASTER, WOOD); }

  // shared back walls towards the neighbours (P4-P3, P5-P4, P6-P5, P7-P6), so the block closes up from above
  { const edges = [[P.P4, P.P3], [P.P5, P.P4], [P.P6, P.P5], [P.P7, P.P6]];
    for (const [a, b] of edges) { const dx = b[0] - a[0], dw = b[1] - a[1], L = Math.hypot(dx, dw), n = [-dw / L, dx / L], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out = mid[0] * n[0] + (mid[1] + 8) * n[1] > 0, p = out ? a : b, q = out ? b : a;
      K.edge(P.at(...p), P.at(...q)); K.wall(0, L, -1, P.EAVE, 0, { k: BRICK, c: '#a87860', thick: .4, back: [PLASTER, '#d9cfb9'] }); } }

  // ================================================================ roofs (four hipped wings round the open courtyard)
  { K.world(); const c = new THREE.Color('#b57355');
    for (const [u0, u1, w0, w1] of [[-17.2, 17.2, -7.6, .85], [-20.2, 6.6, -18.3, -13.0], [-20.2, -5.85, -13.0, -7.6], [2.65, 17.0, -13.0, -7.6]]) K.roof([rect(u0, u1, w0, w1).map(p => P.at(...p))], P.EAVE, c, .5 + u0 * .01, .42);
    pf(); for (const [u, w] of [[-9, -3.0], [10, -3.2], [1, -15.6], [-15.5, -9]]) { box(u - .35, u + .35, P.EAVE + .3, P.EAVE + 2.6, w - .3, w + .3, '#b98a6c', BRICK); box(u - .45, u + .45, P.EAVE + 2.6, P.EAVE + 2.78, w - .4, w + .4, STONEC, STONE); } }

  // ================================================================ ground floor: floors, atrium, courtyard, portico, stairs
  pf();
  // floors (warm stone in the atrium, terracotta in the courtyard and on the noble floor)
  slab(3.3, 14.1, -7.4, -.3, -.25, .02, '#b3a894');                            // atrium floor (warm stone)
  slab(-8.0, 4.8, -15.1, -7.4, -.25, .035, COTTO);                             // courtyard and portico floor
  slab(-16.2, -7.8, -13.5, -12.5, -.25, .02, '#b3a894');                       // corridor behind the court
  // courtyard front wall (w -7.44..-7.0) with the closed baroque portal and the doorway into the atrium (u 3.55..4.45)
  box(-8.0, P.COURT_PORTAL.u0, 0, P.UP, -7.44, -7.0, '#e8d9b9'); box(P.COURT_PORTAL.u1, 4.6, 0, P.UP, -7.44, -7.0, '#e8d9b9'); box(P.COURT_PORTAL.u0, P.COURT_PORTAL.u1, P.COURT_PORTAL.h, P.UP, -7.44, -7.0, '#e8d9b9');
  { const pu = P.PORTAL_U, hw = P.PORTAL_W / 2;
    box(pu - hw, pu + hw, 0, 3.0, -7.5, -7.44, '#4a2f1f', DOOR);
    for (const s of [-1, 1]) { box(pu + s * (hw + .22) - .2, pu + s * (hw + .22) + .2, 0, 3.35, -7.58, -7.36, STONEC, STONE); box(pu + s * (hw + .22) - .27, pu + s * (hw + .22) + .27, 0, .34, -7.62, -7.34, STONEC, STONE); }
    box(pu - hw - .5, pu + hw + .5, 3.35, 3.68, -7.62, -7.34, STONEC, STONE); box(pu - .7, pu + .7, 3.68, 4.05, -7.56, -7.4, STONEC, CARVED); K.ball(pu, 3.9, -7.5, .3, CARVED, STONEC, 8); }
  // atrium walls (east wall at u 3.5, west at 14, back to the courtyard) and the first-floor slab
  box(4.45, 14.1, 0, P.UP, -7.2, -6.96, '#e4d8c2'); wwall(3.5, -7.0, -.5, 0, P.UP, '#e4d8c2'); wwall(14.0, -7.0, -.5, 0, P.UP, '#e4d8c2');
  box(-8.0, -7.8, 0, P.UP, -15.0, -7.44, '#e4d8c2');
  slab(-16.2, 14.1, -7.6, -.2, P.CEIL0, P.UP, '#d8cfbd');                      // first-floor slab (also the atrium ceiling)
  // portico outer walls (east, back, west) under the courtyard vaults
  box(-8.0, -7.8, 0, P.UP, -15.0, -13.4, '#e4d8c2'); box(-8.0, -7.8, 0, P.UP, -12.6, -7.44, '#e4d8c2');
  box(-8.0, 4.8, 0, P.UP, -15.14, -14.9, '#e4d8c2');                            // back portico outer wall
  box(4.6, 4.84, 0, P.UP, -15.0, -7.4, '#e4d8c2');                              // west portico outer wall
  // columns of the three portico sides (fluted stone shafts, simple capitals) and the arches above them
  const cols = []; for (let i = 0; i < 4; i++) { const t = i / 3; cols.push([-6.0, -13.2 + 5.8 * t], [-6.0 + 8.8 * t, -13.2], [2.8, -13.2 + 5.8 * t]); }
  for (const [u, w] of cols) { pf(); K.column(u, w, 2.95, .26, { c: '#d6c9ad', k: STONE, cap: STONEC, capH: .42, base: .32, y: 0, n: 12 }); }
  // arch walls above the columns (three bays a side) with cross vaults over the portico
  const arch = (p, q, bays) => { const L = K.edge(P.at(...p), P.at(...q)), bw = L / bays, rise = (bw - .58) / 2;
    K.wall(0, L, 2.95, P.UP, 0, { k: PLASTER, c: '#e9d8b4', holes: Array.from({ length: bays }, (_, i) => ({ u: bw * (i + .5), y: 2.95, w: bw - .58, h: rise, t: 'r', open: true })), thick: .34, back: [PLASTER, '#dcc9a3'] }); };
  arch([-6.0, -13.2], [-6.0, -7.4], 3); arch([-6.0, -13.2], [2.8, -13.2], 3); arch([2.8, -13.2], [2.8, -7.4], 3);
  pf();
  for (let i = 0; i < 3; i++) { const a = -13.2 + 5.8 * i / 3, b = -13.2 + 5.8 * (i + 1) / 3; K.vault(-7.8, -6.0, a + .03, b - .03, 3.05, .85, '#e6d8bb'); K.vault(2.8, 4.6, a + .03, b - .03, 3.05, .85, '#e6d8bb'); const c = -6.0 + 8.8 * i / 3, d = -6.0 + 8.8 * (i + 1) / 3; K.vault(c + .03, d - .03, -14.9, -13.2, 3.05, .85, '#e6d8bb'); }
  // loggia above the east portico: three arched openings filled with dark glazing, on a string course
  { const L = K.edge(P.at(-6.0, -13.2), P.at(-6.0, -7.4)), bw = L / 3; K.wall(0, L, P.UP, P.UP + 3.0, 0, { k: PLASTER, c: '#e6d5b0', holes: Array.from({ length: 3 }, (_, i) => ({ u: bw * (i + .5), y: P.UP + .15, w: bw - .7, h: .95, t: 'r', fill: GLASS, c: DARK, d: .15, f: [.14, .08, STONEC, STONE] })), thick: .3, back: [PLASTER, CREAM] });
  }
  // upper court walls: windows on the other sides and the wall above the front portico side
  box(-8.0, 4.8, P.UP, P.EAVE, -15.16, -14.9, '#dfc9a4'); box(-8.0, -7.8, P.UP, P.EAVE, -15.0, -7.4, '#dfc9a4'); box(4.6, 4.84, P.UP, P.EAVE, -15.0, -7.4, '#dfc9a4');
  box(-7.8, 4.8, P.UP, P.EAVE, -7.46, -7.0, '#e6d5b0');                         // wall above the court front (below the Salone back windows)
  for (const [u, w] of [[-3.6, -14.88], [.2, -14.88]]) box(u - .5, u + .5, P.UP + 1.3, P.UP + 3.2, w, w + .1, DARK);
  for (const [u, w] of [[-3.2, -7.22], [.2, -7.22], [7.0, -7.42], [11.4, -7.42]]) box(u - .5, u + .5, P.UP + 1.25, P.UP + 3.15, w, w + .1, DARK);

  // ================================================================ stairs and landing (east end) and the corridor behind the court
  { const { u0, u1, wf, wt, steps } = P.STAIR, run = wt - wf, rise = P.UP / steps, tread = run / steps;
    for (let i = 0; i < steps; i++) { const w = wf + i * tread, y = (i + 1) * rise; box(u0, u1, y - rise - .02, y, w, w + tread + .02, '#cdc1ac', STONE); }
    K.rod([u0 + .12, 1.0, wf + .2], [u0 + .12, P.UP + 1.0, wt - .1], .035, .035, METAL, '#30281f', 6); for (let i = 1; i < steps; i += 3) { const w = wf + i * tread, y = i * rise; K.rod([u0 + .12, y, w], [u0 + .12, y + 1.0, w], .022, .022, METAL, '#30281f', 5); }
    slab(u0, u1, P.LANDING.w0, P.LANDING.w1, P.UP - .18, P.UP, '#b9ad9a');      // landing
    box(u0 - .1, u1 + .1, 0, P.UP, -12.6, -12.6, '#d9ccb2');                    // entry step at the foot
    box(-16.2, -16.0, 0, P.EAVE, -13.9, -5.5, '#d8c9ad'); box(-16.0, -14.4, P.UP, P.EAVE, -5.72, -5.52, '#e6d5b0'); box(-14.52, -14.28, 0, P.EAVE, -7.0, -6.87, '#e4d8c2'); box(-14.52, -14.28, 0, P.EAVE, -5.73, -.5, '#e4d8c2'); box(-14.52, -14.28, P.UP + 2.3, P.EAVE, -6.87, -5.73, '#e4d8c2'); }

  // ================================================================ noble floor: enfilade of three halls (Prudenza, Paesaggi, Salone)
  slab(-14.4, 3.4, -7.0, -.5, P.UP - .04, P.UP + .015, '#b5673f');
  // partitions with their doorways (u -11 and -6.5) and the wall behind (w -7.42..-7.0)
  for (const u of [-10.0, -4.6]) { wwall(u, -7.0, -4.6, P.UP, P.EAVE, '#e9dfcb'); wwall(u, -3.6, -.5, P.UP, P.EAVE, '#e9dfcb'); box(u - .12, u + .12, P.UP + 2.35, P.EAVE, -4.6, -3.6, '#e9dfcb'); }
  wwall(3.5, -7.0, -.5, P.UP, P.EAVE, '#e9dfcb');
  box(-14.4, -7.8, P.UP, P.EAVE, -7.42, -7.0, '#e9dfcb');
  // ceilings: dark timber beams over the great hall, plain plastered vaults in the two smaller rooms
  slab(-4.6, 3.4, -7.0, -.5, P.CEIL1, P.CEIL1 + .16, '#5a3b24'); for (let w = -6.6; w < -.6; w += 1.08) box(-4.6, 3.4, P.CEIL1 - .2, P.CEIL1, w - .07, w + .07, '#4d321f');
  slab(-14.4, -4.6, -7.0, -.5, P.CEIL1 - .06, P.CEIL1 + .06, '#d8c6a4');
  // fireplace with the painted warrior in the Salone, between its two windows
  { const u = -.1; box(u - 1.05, u + 1.05, P.UP, P.UP + 1.55, -.72, -.5, '#c9b99d', STONE); box(u - 1.2, u + 1.2, P.UP + 1.5, P.UP + 1.68, -.8, -.5, STONEC, STONE); box(u - .62, u + .62, P.UP, P.UP + 1.1, -.83, -.7, '#1f1b17'); }
  // fireplaces in the two smaller rooms (the painted Prudence in Prudenza, the landscapes room)
  { const u = -12.7; box(u - .75, u + .75, P.UP, P.UP + 1.3, -.7, -.5, '#c9b99d', STONE); box(u - .9, u + .9, P.UP + 1.26, P.UP + 1.42, -.78, -.5, STONEC, STONE); }
  // dark interior shutters beside the windows of the three halls
  for (const u of P.WIN.filter(v => v < 3.4)) for (const s of [-1, 1]) box(u + s * (P.WIN_W / 2 + .35) - .3, u + s * (P.WIN_W / 2 + .35) + .3, P.WIN_Y - .02, P.WIN_Y + P.WIN_H + .02, -.53, -.47, SHUTTER, '#6f6b63');
  // hanging fixtures in the Salone
  for (let u = -3.4; u < 3; u += 3.2) for (const w of [-2.4, -5.2]) { pf(); K.box(u - .09, u + .09, P.CEIL1 - .3, P.CEIL1 - .12, w - .09, w + .09, PLASTER, '#3a332c'); }
}

// ---- solid walls, columns and posts, for the walker and vehicles (geo.addWall / addPost)
export function solidPaleotti(geo) {
  const seg = (a, b) => geo.addWall(P.at(a[0], a[1]), P.at(b[0], b[1]));
  // the map already has the footprint walls; here the interior partitions, the courtyard walls and the columns
  seg([-7.8, -7.44], [3.55, -7.44]); seg([4.45, -7.44], [4.6, -7.44]);
  seg([3.5, -7.0], [3.5, -.5]); seg([4.45, -7.2], [14.1, -7.2]); seg([14.0, -7.0], [14.0, -.5]);
  seg([-8.0, -7.44], [-8.0, -13.4]); seg([-8.0, -12.6], [-8.0, -7.44]); seg([-8.0, -15.0], [4.84, -15.0]);
  seg([4.72, -15.0], [4.72, -7.44]);
  seg([-16.1, -13.5], [-16.1, -5.5]); seg([-14.4, -6.87], [-14.4, -5.73]);
  seg([-14.4, -7.42], [-7.8, -7.42]); seg([-7.8, -7.42], [3.5, -7.42]);
  for (const u of [-10.0, -4.6]) { seg([u, -7.0], [u, -4.6]); seg([u, -3.6], [u, -.5]); }
  for (const [u, w] of [[-6.0, -13.2], [-6.0, -11.27], [-6.0, -9.33], [-6.0, -7.4], [-3.07, -13.2], [-.13, -13.2], [2.8, -13.2], [2.8, -11.27], [2.8, -9.33], [2.8, -7.4]]) geo.addPost(...P.at(u, w), .34);
}
