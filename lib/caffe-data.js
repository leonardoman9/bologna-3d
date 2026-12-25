// The bars around Piazza Maggiore. Names and addresses are those of real places (OpenStreetMap nodes and the pages listed
// in README.md), positions are the nearest bay of the hand-made palaces; interiors, colours and menus are invented.
// a, b: the ends of the wall the bar is built into, t: metres from a to the middle of the bar, n: a point inside the building
// side; rows, cols: the grid of tables in front (distance from the wall, offset along the front; the middle is left as the
// waiter's aisle, and places that are not free are left out); path: distance at which the waiter steps out of the arcade.
export const BARS = [
  { name: 'Caffè Vittorio Emanuele', address: 'Piazza Maggiore 1', sub: 'Palazzo del Podestà', a: [-11.02, -33.99], b: [15.43, -28.24], t: 7.2, inward: [.212, -.977], W: 7, h: 22.5,
    paint: '#5a2a26', dark: '#3a1917', sign: '#421b18', wall: '#e3c79a', floor: '#b7a48c', wood: '#5a3322', top: '#e7e0d4', chair: '#8a5a34', cloth: '#efe5d2', umbrella: '#7a2a24',
    rows: [7.2, 9.8, 12.4, 15], cols: [-7, -3.5, 3.5, 7],
    umbrellas: [[-3.5, 8.5], [3.5, 8.5], [-7, 13.7], [3.5, 13.7]], path: 6,
    menu: [['caffe', 1.6], ['cappuccino', 2.2], ['cornetto', 1.8], ['spritz', 7], ['vino', 6], ['tagliere', 16], ['acqua', 2]] },
  { name: 'La Torinese', address: 'Piazza Re Enzo 1/c', sub: 'Palazzo del Podestà', a: [45.09, -21.73], b: [47.78, -34.45], t: 9.2, inward: [-.978, -.207], W: 6.8, h: 22.5,
    paint: '#2f4a3a', dark: '#1c2f25', sign: '#1d3326', wall: '#e9dcc0', floor: '#a9a08f', wood: '#4a3020', top: '#d9d3c6', chair: '#3d5a48', cloth: '#f2ead9', umbrella: '#e6d6b8',
    rows: [3.2, 5, 6.8], cols: [-4.5, -2.1, 2.1, 4.5],         // close to the palace: bus line A passes a dozen metres out
    umbrellas: [[0, 4.1], [-3.3, 5.9], [3.3, 5.9]], path: 2.2,
    menu: [['cioccolata', 4.5], ['caffe', 1.6], ['cappuccino', 2], ['cornetto', 1.7], ['spritz', 6], ['panino', 7], ['acqua', 1.5]] },
  { name: 'Bidibo', address: 'Piazza Maggiore 2/d', sub: 'Palazzo dei Banchi', a: [71.95, -16.28], b: [68.22, 5.94], t: 11, inward: [.986, .166], W: 7, h: 23,
    paint: '#2b3a55', dark: '#1a2438', sign: '#1b2740', wall: '#d8cdb9', floor: '#8d857a', wood: '#6a4a31', top: '#c3c0b9', chair: '#2b2d33', cloth: '#e9f0f6', umbrella: '#2d5a86',
    rows: [5.4, 8, 10.6, 13.2], cols: [-5.6, -2.3, 2.3, 5.6],
    umbrellas: [[-4, 6.7], [4, 6.7], [-4, 11.9], [4, 11.9]], path: 4.4,
    menu: [['caffe', 1.5], ['cappuccino', 2], ['spritz', 6], ['gintonic', 9], ['birra', 6], ['panino', 7], ['tagliere', 15], ['acqua', 1.5]] },
  { name: 'Bar Romano', address: 'Via de\' Pignattari 1', sub: 'Palazzo dei Notai', a: [-23.7, 32], b: [-29.2, 54.5], t: 8, inward: [-.971, -.237], W: 6.6, h: 20,
    paint: '#6a4a31', dark: '#41301f', sign: '#33231a', wall: '#d9b98c', floor: '#7d6a58', wood: '#6d4c35', top: '#d6cdbb', chair: '#7a3f33', cloth: '#f7eedb', umbrella: '#d99a2b',
    rows: [1.7, 3.9, 6.1], cols: [-4.6, -2.2, 2.2, 4.6],
    umbrellas: [[3.4, 2.8], [-3.4, 5]], path: 1,
    menu: [['caffe', 1.3], ['cappuccino', 1.7], ['cornetto', 1.5], ['birramedia', 5], ['vino', 4], ['piadina', 7], ['acqua', 1]] },
];
