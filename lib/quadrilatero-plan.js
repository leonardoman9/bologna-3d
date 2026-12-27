// The Quadrilatero (piani/via-pescherie-vecchie.md): the faces of the lanes, the shops on them and the stalls in the street.
// Positions come from OpenStreetMap (26/12/2026); every name is bent a little on purpose (the game never shows a real
// business name), only streets, squares and historic buildings keep theirs.
import { FACES } from './quadrilatero-faces.js';
// the frame of a face (the same as lib/verdi-kit.js frameAt, copied so that Node tools can read this file)
function frameAt(origin, nx, nz) {
  const l = Math.hypot(nx, nz), yaw = Math.atan2(nx / l, nz / l), c = Math.cos(yaw), s = Math.sin(yaw), [ox, oz] = origin;
  return { x: ox, z: oz, yaw, at: (lx, lz) => [ox + lx * c + lz * s, oz - lx * s + lz * c], to: (x, z) => { const dx = x - ox, dz = z - oz; return [dx * c - dz * s, dx * s + dz * c]; } };
}

// [name in the game, kind, x, z, street style]. kinds: food (counter/bar), deli (salumeria, formaggi), bake, butch, green,
// fish, bar, rest (restaurant), cloth (shop), jewel, hotel, book, wine, sweet, flor, shop, pizza
export const SHOPS = [
  // Via Pescherie Vecchie
  ['Baita dei Formaggi', 'deli', 92, 19], ['Salumeria Simeoni Laboratorio', 'deli', 101, 22], ['Zerocinquantotto', 'bar', 111, 24], ['Birrona', 'bar', 94, 10],
  ['Caffè del Mercatino', 'bar', 87, 8], ['Zerocinquantino', 'bar', 89, 8], ['Barettino', 'bar', 106, 8], ['Dante Zanotti', 'deli', 105, 12], ['Cecchinelli', 'shop', 112, 14],
  ['Macelleria Agnolotto', 'butch', 118, 15], ['Kasbah', 'shop', 123, 17], ['Macelleria Gheri', 'butch', 129, 19], ['Frutta e Verdura', 'green', 117, 24], ['Bardolli', 'green', 122, 26],
  ['Frutta e Verdura', 'green', 129, 25], ['Frutta e Verdura', 'green', 139, 29], ['Bar Ferro', 'bar', 134, 21], ['Pescheria del Padiglione', 'fish', 141, 24], ['Assut', 'food', 150, 32],
  ['Mercato di Mezzo', 'market', 142, 60], ['Eatally Bologna', 'market', 136, -13], ['Rossopomodorino', 'rest', 149, 34], ['Pane & Pasta', 'bake', 106, 11], ['Pizza al Taglio', 'pizza', 107, 12],
  // Via Drapperie
  ['Albergo delle Drapperine', 'hotel', 166, 21], ['Drogheria Eliso', 'deli', 170, 24], ['Salumeria Simeoni', 'deli', 166, 38], ['Raviolame vario', 'food', 165, 48],
  ['Forno Atto', 'bake', 180, 19], ['Drappelli', 'bar', 176, 50], ['Antica Aguzzeria del Cavalletto', 'shop', 170, 61], ['Fiori Drapperie', 'flor', 172, 32],
  // Via Clavature
  ['Regina Sophie', 'rest', 76, 53], ['Bell’Avita', 'bar', 78, 44], ['Brookfield', 'cloth', 84, 54], ['WP Stor', 'cloth', 89, 46], ['Cinto', 'cloth', 96, 58], ['Momini', 'cloth', 103, 50],
  ['Woolrick', 'cloth', 115, 65], ['Borbonesi', 'shop', 134, 70], ['Luciana Conte', 'cloth', 146, 72], ['Atipiche', 'cloth', 153, 63],
  ['Melenga', 'deli', 160, 64], ['Ottica Paoletto', 'shop', 160, 76], ['Tommy Hilfinger', 'cloth', 171, 69], ['Polo Ralf Laurent', 'cloth', 178, 70], ['Bottega della Luna', 'shop', 189, 73],
  ['Rosarosa bistrot', 'rest', 193, 74], ['Camprer', 'cloth', 204, 77], ['Trattoria Gianna', 'rest', 200, 59], ['Roccotti', 'sweet', 216, 92], ['Panificio Armando Priore', 'bake', 222, 83],
  ['Pim Local', 'shop', 233, 97], ['Nove24', 'jewel', 181, 80], ['Il calice', 'bar', 173, 78], ['Libreria Nanno', 'book', 89, 85],
  // Via degli Orefici
  ['Signorvini', 'wine', 39, -26], ['Stringhetto', 'sweet', 73, -22], ['Carobbi', 'jewel', 74, -24], ['Giustini', 'deli', 81, -40], ['NAV!', 'shop', 93, -21], ['Bruscello', 'rest', 101, -19],
  ['Fleur du Vino', 'rest', 122, -11], ['Roberto Caffettino', 'bar', 128, -10], ['Caffè Tabacchi', 'rest', 142, -9], ['Otelo', 'bar', 148, -5], ['Farmacia SS. Annunziata', 'shop', 155, -7],
  ['Librerie Coup', 'book', 158, 3], ['Osteria del Podestino', 'rest', 165, -5], ['Vanchi', 'sweet', 171, -5], ['Caffè degli Orafi', 'bar', 162, -22], ['Bottega del caffè', 'bar', 170, -22],
  ['Murtadellina', 'food', 172, -28], ['Tigelleria Tigellone', 'food', 175.0, -2.9], ['Coine', 'cloth', 193, -21], ['Piadineria la Piadina', 'food', 177, -51],
  // Vicolo Ranocchi
  ['La Frasca al Vicoletto', 'rest', 114, -1], ['Osteria del Sale', 'rest', 107, 1],
];
// shops that have a room one walks into (layers/quadrilatero-locali.js draws their fronts)
export const VENUES = new Set(['Mercato di Mezzo', 'Salumeria Simeoni', 'Forno Atto', 'Osteria del Sale', 'La Frasca al Vicoletto', 'Zerocinquantotto', 'Raviolame vario', 'Eatally Bologna', 'Rossopomodorino', 'Vanchi', 'Roccotti', 'Tigelleria Tigellone']);
export const kindWidth = { market: 7.2, food: 2.6, deli: 3.2, bake: 2.8, butch: 2.6, green: 3.4, fish: 3.4, bar: 3.2, rest: 3.4, cloth: 3, jewel: 2.2, hotel: 2.4, book: 2.6, wine: 3, sweet: 2.4, flor: 2.6, shop: 2.6, pizza: 2.2 };

export { PALETTE, AWNING } from './quadrilatero-palette.js';

// the face as the layer draws on it: frame, length, and local x of a spot m metres from end a
export function faces() {
  return FACES.map(([id, street, ax, az, bx, bz, nx, nz, h]) => {
    const L = Math.hypot(bx - ax, bz - az), F = frameAt([(ax + bx) / 2, (az + bz) / 2], nx, nz), s = F.to(bx, bz)[0] > 0 ? 1 : -1;
    return { id, street, a: [ax, az], b: [bx, bz], n: [nx, nz], L, F, h, s, at: m => s * (m - L / 2), shops: [] };
  });
}
// the shops go to the face they are behind, at their metre along it
export function assign(list) {
  for (const [name, kind, x, z] of SHOPS) {
    let best = null;
    for (const f of list) {
      const ex = f.b[0] - f.a[0], ez = f.b[1] - f.a[1], t = ((x - f.a[0]) * ex + (z - f.a[1]) * ez) / (f.L * f.L), m = t * f.L, depth = -((x - f.a[0]) * f.n[0] + (z - f.a[1]) * f.n[1]);
      if (m < -.5 || m > f.L + .5 || depth < -3 || depth > 20) continue;
      const d = Math.abs(depth - 1.5); if (!best || d < best.d) best = { d, f, m: Math.max(.9, Math.min(f.L - .9, m)) };
    }
    if (best && best.d < 18) best.f.shops.push({ name, kind, m: best.m, w: kindWidth[kind] || 2.6 });
  }
  for (const f of list) { f.shops.sort((p, q) => p.m - q.m); const keep = []; for (const s of f.shops) { const prev = keep.at(-1); if (prev && s.m - s.w / 2 < prev.m + prev.w / 2 + .2) { if (s.m + s.w / 2 > f.L - .3) continue; s.m = prev.m + prev.w / 2 + .2 + s.w / 2; } if (s.m + s.w / 2 <= f.L - .2) keep.push(s); } f.shops = keep; }
  return list;
}
