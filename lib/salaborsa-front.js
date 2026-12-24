// The wall of Palazzo d'Accursio on Piazza del Nettuno: brick below, the corbelled arches with their coats of arms, the
// small windows under the old cornice, the plastered upper floor with pedimented windows, and the door of Sala Borsa.
// Drawn with the places kit on the edge a -> b (u to the right, w outwards). The plaques and the Sacrario are in the layer.
import { BRICK, STONE, PLASTER, GLASS, VOID, CARVED, METAL, C } from './places-kit.js';
import { DOOR_U as U, STEP, L } from './salaborsa-plan.js';

const LOW = '#99755c', UP = '#bd8d6a', ST = '#c9b497', RED = '#94604d';
export function salaborsaFront(K, a, b, h) {
  K.edge(a, b);
  const grates = [6.2, 16.3, 32.1, 43].map((u, i) => ({ u, y: i === 1 ? 1.7 : 1.5, w: i < 2 ? 1.6 : 1.45, h: 2.3, t: 's', fill: VOID, c: '#1f1a16', d: .35 }));
  grates[0].u = 8.25; grates[1].u = 14.7;
  const small = [2.2, 9.4, 18.9, 29.2, 40.6, 45].map(u => ({ u: Math.min(u, L - .7), y: 10, w: .75, h: 1.25, fill: VOID, c: '#2a211b', d: .3 }));
  K.wall(0, L, 0, 12.6, 0, { c: LOW, thick: .6, holes: [{ u: U, y: STEP, w: 2, h: 3.5, fill: VOID, c: '#15110e', d: .5 }, ...grates, ...small] });
  const top = [5.4, 10.1, 15, 20.3, 27, 30.2, 35.4, 37.8, 43.6].map(u => ({ u, y: 16.4, w: 1.15, h: 2.35, fill: GLASS, c: '#3a3f42', f: [.22, .08, ST, STONE] }));
  K.wall(0, L, 12.6, h, 0, { c: UP, thick: .6, holes: top });
  // door surround
  K.box(U - 1.4, U - 1, STEP, STEP + 3.75, 0, .12, STONE, RED, { back: true }); K.box(U + 1, U + 1.4, STEP, STEP + 3.75, 0, .12, STONE, RED, { back: true }); K.box(U - 1.4, U + 1.4, STEP + 3.5, STEP + 3.95, 0, .14, STONE, RED, { back: true, bottom: true });
  // cornices and the machicolation: wide arches on the older half, narrow ones towards Via Ugo Bassi
  K.mould(0, L, 12.55, 12.95, .42, ST); K.mould(0, L, 16.1, 16.3, .18, ST); K.mould(0, L, h - .5, h, .5, ST);
  if (K.far) { K.box(0, L, 6.8, 9.3, 0, .35, BRICK, LOW, { back: true }); K.world(); return; }
  for (let u = 0; u < L - .5;) {
    const wide = u < 25.4, w = wide ? 2.28 : 1.22, e = Math.min(u + w, L);
    K.box(u, u + .26, wide ? 6.3 : 6.9, 8.2, 0, .5, BRICK, LOW, { back: true, bottom: true }); K.box(u + .03, u + .23, wide ? 6.0 : 6.6, 6.35, 0, .28, STONE, '#a9937a', { back: true, bottom: true });
    K.ring({ u: (u + e + .26) / 2, y: wide ? 7.1 : 7.6, w: e - u - .26, h: wide ? 1.9 : 1.4, t: 'r' }, .3, .5, LOW, BRICK, 0);
    u += w;
  }
  K.box(0, L, 9.0, 9.35, 0, .55, BRICK, LOW, { back: true, bottom: true });
  // coats of arms in five of the arches
  for (const u of [14.8, 17.1, 19.4, 24, 26.2]) { K.box(u - .5, u + .5, 6.95, 8.35, 0, .1, STONE, ST, { back: true }); K.poly([[u - .3, 8.1, .12], [u - .3, 7.45, .12], [u, 7.15, .12], [u + .3, 7.45, .12], [u + .3, 8.1, .12]], CARVED, '#b29b7e'); K.box(u - .12, u + .12, 7.5, 7.85, .1, .16, CARVED, '#a98a6c'); }
  // the ragged pilaster strips between the small windows
  for (let u = .9; u < L - .5; u += 1.55) { K.box(u - .13, u + .13, 9.4, 11.9, 0, .16, BRICK, '#a57e62', { back: true }); K.box(u - .42, u + .42, 11.85, 12.15, 0, .2, BRICK, LOW, { back: true, bottom: true }); }
  // iron grilles
  for (const g of grates) { for (let k = 0; k <= 6; k++) K.box(g.u - g.w / 2 + k * g.w / 6 - .02, g.u - g.w / 2 + k * g.w / 6 + .02, g.y, g.y + g.h, .02, .08, METAL, C.iron); for (let y = g.y; y <= g.y + g.h; y += .45) K.box(g.u - g.w / 2, g.u + g.w / 2, y, y + .04, .02, .09, METAL, C.iron); K.box(g.u - g.w / 2 - .12, g.u + g.w / 2 + .12, g.y - .14, g.y, 0, .14, STONE, ST, { back: true, bottom: true }); }
  // pediments, curved and pointed in turn, and the red blinds
  for (const [i, o] of top.entries()) { const y = o.y + o.h + .2; K.box(o.u - .85, o.u + .85, y, y + .14, 0, .28, STONE, ST, { back: true, bottom: true }); K.poly([[o.u - .82, y + .14, .14], [o.u + .82, y + .14, .14], [o.u + (i % 2 ? .45 : 0), y + .62, .14], ...(i % 2 ? [[o.u - .45, y + .62, .14]] : [])], STONE, ST); K.box(o.u - .52, o.u + .52, o.y + o.h - .55, o.y + o.h, .02, .05, PLASTER, '#8e3b31', { back: true }); K.box(o.u - .8, o.u + .8, o.y - .16, o.y, 0, .22, STONE, ST, { back: true, bottom: true }); }
  for (const u of [5.4, 10.1, 15, 20.3, 27]) K.box(u - .6, u + .6, 13.3, 14.8, 0, .05, PLASTER, '#a87a5c', { back: true });
  // the steps up to the door
  for (let k = 0; k < 3; k++) K.box(12.5 + k * .0, 33.5 - k * .0, 0, STEP - k * .15, 0, 1.1 + k * .42, STONE, k % 2 ? '#b9b2a6' : '#c6c0b4', { back: true });
  K.world();
}
