// Torresotto di San Vitale, the gate of the second ring of walls across Via San Vitale. The map already stands its arch and
// lower storeys; this adds what rises above the roofs in photographs: brick upper storeys, three arched windows towards
// each end of the street and a low tiled roof. Heights are estimated.
import { C, BRICK, VOID } from './places-kit.js';

const R = [[686.6, -50], [691.1, -49.4], [691.5, -43.7], [686.9, -43.6]], c = '#96664c';
function* torresotto(K) {
  const win = (L, y, w, h, n) => Array.from({ length: n }, (_, i) => ({ u: L * (i + 1) / (n + 1), y, w, h, t: 'r', d: .35, fill: VOID }));
  R.forEach((a, i) => {
    const b = R[(i + 1) % 4], L = K.edge(b, a), street = i % 2 === 1;          // edges 1 and 3 face along the street
    K.wall(0, L, 12, 23.5, .06, { k: BRICK, c, holes: [...(street ? win(L, 15.2, 1, 2, 1) : []), ...win(L, 19.6, street ? 1.25 : 1.1, 2.4, street ? 3 : 2)] });
    K.mould(-.1, L + .1, 14.4, 14.65, .2, C.brickDark, BRICK); K.mould(-.1, L + .1, 19.1, 19.45, .22, C.brickDark, BRICK); K.mould(-.15, L + .15, 23.2, 23.5, .3, C.brickDark, BRICK);
    K.world();
  });
  K.hip(R, 23.5, .34, .55); yield;
}
export default [{ name: 'torresotto', x: 689, z: -46.8, r: 8, reach: 1.6, build: torresotto }];
