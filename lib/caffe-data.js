// The bars around Piazza Maggiore. Names and addresses are those of real places (OpenStreetMap nodes and the pages listed
// in README.md), positions are the nearest bay of the hand-made palaces; interiors, colours and menus are invented.
// a, b: the ends of the wall the bar is built into, t: metres from a to the middle of the bar, n: a point inside the building
// side; terrace: tables in front, [along the front, distance from the wall]; path: distance at which the waiter steps out.
export const BARS = [
  { name: 'Caffè Vittorio Emanuele', address: 'Piazza Maggiore 1', sub: 'Palazzo del Podestà', a: [-11.02, -33.99], b: [15.43, -28.24], t: 7.2, inward: [.212, -.977], W: 7, h: 22.5,
    paint: '#5a2a26', dark: '#3a1917', sign: '#421b18', wall: '#e3c79a', floor: '#b7a48c', wood: '#5a3322', top: '#e7e0d4', chair: '#8a5a34', cloth: '#efe5d2', umbrella: '#7a2a24',
    terrace: [[-2.3, 7.3], [2.3, 7.3], [-3.6, 9.8], [0, 10.2], [3.6, 9.8]], umbrellas: [[-2.95, 8.55], [2.95, 8.55]], path: 6, passage: 0,
    menu: [['caffe', 1.6], ['cappuccino', 2.2], ['cornetto', 1.8], ['spritz', 7], ['vino', 6], ['tagliere', 16], ['acqua', 2]] },
  { name: 'La Torinese', address: 'Piazza Re Enzo 1/c', sub: 'Palazzo del Podestà', a: [45.09, -21.73], b: [47.78, -34.45], t: 9.2, inward: [-.978, -.207], W: 6.8, h: 22.5,
    paint: '#2f4a3a', dark: '#1c2f25', sign: '#1d3326', wall: '#e9dcc0', floor: '#a9a08f', wood: '#4a3020', top: '#d9d3c6', chair: '#3d5a48', cloth: '#f2ead9', umbrella: '#e6d6b8',
    terrace: [[-2.2, 5.1], [2.2, 5.1], [-2.6, 7.2], [2.6, 7.2]], umbrellas: [[0, 6.6]], path: 4.2, passage: 0,
    menu: [['cioccolata', 4.5], ['caffe', 1.6], ['cappuccino', 2], ['cornetto', 1.7], ['spritz', 6], ['panino', 7], ['acqua', 1.5]] },
  { name: 'Bidibo', address: 'Piazza Maggiore 2/d', sub: 'Palazzo dei Banchi', a: [71.95, -16.28], b: [68.22, 5.94], t: 11, inward: [.986, .166], W: 7, h: 23,
    paint: '#2b3a55', dark: '#1a2438', sign: '#1b2740', wall: '#d8cdb9', floor: '#8d857a', wood: '#6a4a31', top: '#c3c0b9', chair: '#2b2d33', cloth: '#e9f0f6', umbrella: '#2d5a86',
    terrace: [[-2.3, 5.4], [2.3, 5.4], [-2.5, 7.8], [2.5, 7.8]], umbrellas: [[-2.4, 6.6], [2.4, 6.6]], path: 4.4, passage: 0,
    menu: [['caffe', 1.5], ['cappuccino', 2], ['spritz', 6], ['gintonic', 9], ['birra', 6], ['panino', 7], ['tagliere', 15], ['acqua', 1.5]] },
  { name: 'Bar Romano', address: 'Via de\' Pignattari 1', sub: 'Palazzo dei Notai', a: [-23.7, 32], b: [-29.2, 54.5], t: 8, inward: [-.971, -.237], W: 6.6, h: 20,
    paint: '#6a4a31', dark: '#41301f', sign: '#33231a', wall: '#d9b98c', floor: '#7d6a58', wood: '#6d4c35', top: '#d6cdbb', chair: '#7a3f33', cloth: '#f7eedb', umbrella: '#d99a2b',
    terrace: [[-2.2, 1.7], [2.2, 1.7], [-2.2, 3.9], [2.2, 3.9]], umbrellas: [[2.3, 2.8]], path: 1, passage: 0,
    menu: [['caffe', 1.3], ['cappuccino', 1.7], ['cornetto', 1.5], ['birramedia', 5], ['vino', 4], ['piadina', 7], ['acqua', 1]] },
];
