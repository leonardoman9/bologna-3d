// The two places of Via San Vitale one can order at, where the real ones are (OpenStreetMap: Pizza Casa at no. 45a,
// Patatata at no. 80a), under the names the owner of the map chose. x, z: a point of the shop wall under the portico;
// o: the way out of the wall towards the street; depth: how far the arches stand from it.
export const SPOTS = [
  { id: 'mafia', name: 'PIZZA MAFIA', sub: 'pizza al taglio e al tavolo', address: 'Via San Vitale 45/a', x: 779, z: -28.3, o: [.058, -.998], depth: 3,
    bg: '#14100e', fg: '#f4e8d0', line: '#c22a1e', tables: [-2.9, 2.9], menu: [['pizza', 3.5], ['pizzaintera', 8], ['bibita', 2], ['birramedia', 4]] },
  { id: 'potato', indoor: true, name: 'POTATATO', sub: 'patatine fritte · salse', address: 'Via San Vitale 80/a', x: 828, z: -38.95, o: [-.079, .997], depth: 3,
    bg: '#f2b81c', fg: '#8a1a12', line: '#8a1a12', tables: [-2.8], menu: [['patatine', 3.5], ['patatone', 5], ['bibita', 2], ['birramedia', 4]] },
];
