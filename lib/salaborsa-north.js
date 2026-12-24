// The north wall of Palazzo d'Accursio on Via Ugo Bassi, where Sala Borsa has its second door: plain brick pierced by
// grated windows, the Fontana Vecchia (Tommaso Laureti, 1563-65) leaning against it, the door framed in red brick beside
// it, the corbelled arches and the small windows with red blinds above, the taller plastered wing to the west. Drawn with the
// places kit on the straight edge NE -> NW (u from the east end, w out into the street). After photographs of the front.
import { BRICK, STONE, PLASTER, GLASS, VOID, CARVED, METAL, DOOR, C } from './places-kit.js';
import { NE, NW, NL, FOUNTAIN_U as F, EXIT_U as E } from './salaborsa-plan.js';

const LOW = '#9a7258', UP = '#a87a5c', ORANGE = '#c58a62', ST = '#c9bda4', MAR = '#d8ccb0', SHADE = '#bfae8e';

export function northFront(K) {
  K.edge(NE, NW);
  const grates = [{ u: E + 4.6, y: 1.9, w: 1.2, h: 1.9 }, { u: E + 8.4, y: 1.9, w: 1.2, h: 1.9 }, { u: E + 12.2, y: 1.9, w: 1.2, h: 1.9 }, { u: 5.5, y: 2.2, w: 1.1, h: 1.4 }, { u: 22, y: 2.2, w: 1.1, h: 1.4 }]
    .filter(g => g.u < NL - 1).map(g => ({ ...g, t: 's', fill: VOID, c: '#221c17', d: .3 }));
  const small = []; for (let u = 4; u < E - 1; u += 6.1) small.push({ u, y: 13.2, w: .85, h: 1.2, fill: VOID, c: '#2a211b', d: .25 });
  K.wall(0, NL, 0, 15.8, 0, { c: LOW, thick: .5, holes: [{ u: E, y: 0, w: 2.64, h: 3.42, fill: VOID, c: '#15110e', d: .45 }, { u: 13.5, y: 0, w: 1.5, h: 3.4, t: 'q', fill: DOOR, c: '#4b3527', d: .35 }, ...grates, ...small] });
  K.mould(0, NL, 15.8, 16.1, .5, '#8a6f58');
  // the taller wing over the western end, its windows with red blinds
  const w0 = E + 1.5, w1 = NL - .2, tall = [];
  for (const y of [11.3, 14.4, 17.2]) for (let u = w0 + 1.6; u < w1 - 1; u += 3.4) tall.push({ u, y, w: 1.1, h: 1.9, fill: GLASS, c: '#3a3f42', f: [.14, .06, ST, STONE] });
  K.wall(w0, w1, 9.6, 19.6, .14, { k: PLASTER, c: ORANGE, thick: .2, holes: tall }); K.mould(w0, w1, 19.6, 19.95, .6, '#8a6f58');
  if (K.far) { K.box(0, E, 9.4, 11.6, 0, .35, BRICK, LOW, { back: true });
    // the fountain keeps its outline from afar, so that nothing appears out of the blue
    for (const [u0, u1, y0, y1, w1] of [[-5.2, 5.2, 0, 2.25, .9], [-3.95, 3.95, 2.25, 6.35, .22], [-1.4, 1.4, 6.35, 8.4, .4], [-3.95, -3.45, 6.35, 8.9, .4], [-1.8, -1.3, 6.35, 8.9, .4], [1.3, 1.8, 6.35, 8.9, .4], [3.45, 3.95, 6.35, 8.9, .4]]) K.box(F + u0, F + u1, y0, y1, 0, w1, STONE, MAR, { back: true });
    K.world(); return; }
  for (const o of tall) K.box(o.u - .5, o.u + .5, o.y + o.h - .7, o.y + o.h, .16, .2, PLASTER, '#9a3428', { back: true });
  for (const o of small) K.box(o.u - .4, o.u + .4, o.y + o.h - .45, o.y + o.h, .02, .05, PLASTER, '#8e3b31', { back: true });
  // the corbelled arches, all along
  for (let u = .2; u < NL - 1.6; u += 1.55) { const lift = u > w0 ? -1.6 : 0;
    K.box(u, u + .24, 9.2 + lift, 10.6 + lift, 0, .46, BRICK, LOW, { back: true, bottom: true }); K.box(u + .02, u + .22, 8.85 + lift, 9.25 + lift, 0, .26, STONE, ST, { back: true, bottom: true });
    K.ring({ u: u + .9, y: 10 + lift, w: 1.55, h: 1.4, t: 'r' }, .24, .46, LOW, BRICK, 0); }
  K.box(0, w0, 11.55, 11.85, 0, .5, BRICK, LOW, { back: true, bottom: true }); K.box(w0, NL, 9.95, 10.25, 0, .5, BRICK, LOW, { back: true, bottom: true });
  K.mould(0, E - 2.2, 6.9, 7.15, .14, '#8a6f58'); K.mould(E + 2.2, NL, 6.9, 7.15, .14, '#8a6f58');
  // iron grilles
  for (const g of grates) { for (let k = 0; k <= 5; k++) K.box(g.u - g.w / 2 + k * g.w / 5 - .018, g.u - g.w / 2 + k * g.w / 5 + .018, g.y, g.y + g.h, .02, .07, METAL, C.iron); for (let y = g.y; y <= g.y + g.h; y += .4) K.box(g.u - g.w / 2, g.u + g.w / 2, y, y + .035, .02, .08, METAL, C.iron); K.box(g.u - g.w / 2 - .14, g.u + g.w / 2 + .14, g.y - .14, g.y, 0, .14, STONE, ST, { back: true, bottom: true }); K.box(g.u - g.w / 2 - .14, g.u + g.w / 2 + .14, g.y + g.h, g.y + g.h + .14, 0, .12, STONE, ST, { back: true, bottom: true }); }
  // the door of Sala Borsa: a broad band of red brick round it
  for (const s of [-1, 1]) K.box(E + s * 1.7 - .38, E + s * 1.7 + .38, 0, 5.1, 0, .12, BRICK, '#c2714f', { back: true });
  K.box(E - 2.08, E + 2.08, 4.6, 5.45, 0, .16, BRICK, '#c2714f', { back: true, bottom: true }); K.box(E - 1.32, E + 1.32, 3.42, 4.6, 0, .04, PLASTER, '#d6cdb8', { back: true });
  // the other door to the east
  K.box(12.4, 14.6, 3.4, 3.85, 0, .14, BRICK, '#c2714f', { back: true, bottom: true }); for (const s of [-1, 1]) K.box(13.5 + s * .95 - .2, 13.5 + s * .95 + .2, 0, 3.4, 0, .1, BRICK, '#c2714f', { back: true });

  // ---------------------------------------------------------------- the Fontana Vecchia
  const stone = (u0, u1, y0, y1, w1, c = MAR, k = STONE) => K.box(F + u0, F + u1, y0, y1, 0, w1, k, c, { back: true, bottom: true });
  // the long basin and the two lower side ones
  stone(-3.7, 3.7, 0, .28, 1.25, SHADE); stone(-3.55, 3.55, .28, .9, 1.05); stone(-3.75, 3.75, .9, 1.12, 1.22); stone(-3.45, 3.45, 1.12, 1.16, .9, '#5f7f80', GLASS);
  for (const s of [-1, 1]) { stone(s * 4.5 - .85, s * 4.5 + .85, 0, .55, .9, SHADE); stone(s * 4.5 - .95, s * 4.5 + .95, .55, .72, 1); stone(s * 4.5 - .7, s * 4.5 + .7, .72, .75, .7, '#5f7f80', GLASS); }
  // the screen of stone behind: base, the two side bays with their pediments, the middle one with the tablet
  stone(-5.2, 5.2, .7, 2.25, .2); stone(-3.95, 3.95, 2.25, 6.35, .22);
  for (const s of [-1, 1]) { const u = s * 2.7;
    for (const p of [-1.02, 1.02]) stone(u + p - .17, u + p + .17, 2.25, 5.35, .4);
    stone(u - .72, u + .72, 3.2, 5.05, .3, SHADE, CARVED); stone(u - 1.3, u + 1.3, 5.35, 5.62, .52);
    K.poly([[F + u - 1.3, 5.62, .46], [F + u + 1.3, 5.62, .46], [F + u, 6.3, .46]], STONE, MAR);
    // a winged staff carved on each side, a lion's head that pours into the basin
    K.rod([F + u, 3.4, .34], [F + u, 4.9, .34], .05, .05, CARVED, MAR); for (const d of [-1, 1]) { K.rod([F + u, 4.55, .34], [F + u + d * .5, 4.85, .34], .08, .03, CARVED, MAR); K.rod([F + u - d * .2, 3.7, .35], [F + u + d * .2, 4.3, .35], .04, .04, CARVED, MAR); }
    K.ball(F + u, 1.9, .34, .24, CARVED, '#bfa984', 8); K.rod([F + u, 1.82, .5], [F + u, 1.2, .72], .03, .02, GLASS, '#9fc4c8');
    // coats of arms on the volutes that close the sides
    K.poly([[F + s * 3.95, 2.25, .18], [F + s * 5.2, 2.25, .18], [F + s * 3.95, 4.7, .18]].slice()[s > 0 ? 'slice' : 'reverse'](), STONE, MAR);
    K.ball(F + s * 4.6, 1.65, .24, .34, CARVED, '#c4b08c', 10);
    // arms of the city and of the legate above the side bays
    K.ball(F + s * 2.6, 6.95, .2, .46, CARVED, '#c9b794', 10); stone(s * 2.6 - .34, s * 2.6 + .34, 6.3, 6.55, .34, SHADE, CARVED);
    // the obelisks
    for (const o of [1.55, 3.7]) { stone(s * o - .3, s * o + .3, 6.35, 6.75, .42); K.spire([[F + s * o - .24, .1], [F + s * o + .24, .1], [F + s * o + .24, .4], [F + s * o - .24, .4]], 6.75, 8.9, STONE, MAR); } }
  for (const p of [-1.32, 1.32]) stone(p - .2, p + .2, 2.25, 6.1, .46);
  stone(-1.1, 1.1, 3.1, 5.8, .42); stone(-1.55, 1.55, 6.1, 6.45, .58);
  K.poly([[F - 1.55, 6.45, .5], [F + 1.55, 6.45, .5], [F, 7.3, .5]], STONE, MAR);
  // the pope's arms over everything
  K.ball(F, 7.55, .5, .55, CARVED, '#c9b794', 12); K.ball(F, 8.25, .5, .26, CARVED, '#c9b794', 8); for (const d of [-1, 1]) K.rod([F + d * .2, 7.1, .55], [F + d * .8, 7.9, .55], .09, .06, CARVED, '#c9b794');
  // the shell that catches the middle jet, and the mask over it
  K.lathe(F, .55, [[.12, 1.85], [.3, 1.98], [.62, 2.14], [.66, 2.22], [0, 2.18]], STONE, MAR, { n: 14, sq: .7 });
  K.ball(F, 2.62, .46, .22, CARVED, '#bfa984', 10); K.rod([F, 2.5, .68], [F, 2.2, .72], .025, .02, GLASS, '#9fc4c8');
  K.world();
}
// what stops a walker in front of the fountain: its basins
export function northSolid(geo) {
  const du = [(NW[0] - NE[0]) / NL, (NW[1] - NE[1]) / NL], out = [-du[1], du[0]];
  const at = (u, w) => [NE[0] + du[0] * u + out[0] * w, NE[1] + du[1] * u + out[1] * w];
  for (let u = F - 4.9; u <= F + 4.9; u += .7) geo.addPost(...at(u, Math.abs(u - F) < 3.6 ? .6 : .35), .6);
}
