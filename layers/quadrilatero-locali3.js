// More places of the Quadrilatero one walks into (piani/via-pescherie-vecchie.md): the food hall in Via degli Orefici, the
// Neapolitan pizzeria and the chocolate shop in Via Clavature, the gelato and chocolate shop and the tigelle takeaway in
// Via degli Orefici. Fronts and rooms after Street View and published photographs; every name is bent, the rooms are
// simplified, the people are ours. Same pattern as layers/quadrilatero-locali.js (helpers copied, that file is not touched).
import { venue, sheet } from '../lib/luoghi-kit.js';
import { faces, assign } from '../lib/quadrilatero-plan.js';
import { gelatoId, FLAVOURS } from '../lib/gelato.js';

const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif';
const WOOD = '#8a5428', WOOD_D = '#3e2616', STEEL = '#c9ccd0', STONE = '#cdbfa4', DARK = '#1b1a1d';

const sign = (label, bg, fg, font = SERIF, under) => [640, 130, bg, (g, w, h, text) => { g.strokeStyle = fg; g.globalAlpha = .5; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18); g.globalAlpha = 1;
  text(label, w / 2, under ? 50 : h / 2 + 3, under ? 60 : 68, fg, font, 700, w - 40); if (under) text(under, w / 2, 100, 30, fg, SANS, 500); }];
const board = (title, rows, bg = '#1e211d', fg = '#e9e6da') => [320, 400, bg, (g, w, h, text) => { text(title, w / 2, 34, 30, fg, SERIF); rows.forEach((r, i) => text(r, w / 2, 90 + i * 34, 21, fg, SANS, 500)); }];
function atlas() {
  return sheet({
    eatally: sign('EATALLY', '#16171a', '#f4f0e4', SANS, 'BOLOGNA · mercato italiano'), rosso: sign('ROSSOPOMODORINO', '#b2231c', '#f8efdc', SERIF, 'pizzeria napoletana'),
    vanchi: sign('VANCHI', '#f1e2c6', '#5a2a1a', SERIF, 'cioccolato · gelato'), roccotti: sign('ROCCOTTI', '#34190f', '#e2bd64', SERIF, 'cioccolato · confetteria'),
    tigelle: sign('TIGELLERIA', '#7a2418', '#f6e8cc', SANS, 'TIGELLONE'),
    formaggi: board('FORMAGGI E SALUMI', ['Parmigiano 24 mesi', 'Squacquerone', 'Mortadella', 'Prosciutto crudo', 'Salame rosa'], '#3a2018', '#f1e4c4'), pasta: board('PASTA FRESCA', ['Tortellini in brodo', 'Tagliatelle al ragù', 'Lasagne', 'Gramigna', 'Passatelli'], '#f1e4c4', '#6a2a1e'),
    pizza: board('PIZZA', ['Margherita', 'Marinara', 'Diavola', 'Bufala', 'Focaccia'], '#c4402a', '#f8efdc'), bar: board('IL BAR', ['Spritz', 'Birra', 'Lambrusco', 'Negroni', 'Caffè'], '#16171a', '#e8c66a'),
    dolci: board('DOLCI E CAFFÈ', ['Cornetto', 'Cappuccino', 'Caffè', 'Torta tenerina', 'Gelato'], '#efe2c2', '#5a3520'),
    rossomenu: board('LA PIZZA', ['Margherita', 'Marinara', 'Bufala', 'Diavola', 'Birra · Vino'], '#f6efdc', '#b2231c'),
    gusti: board('I GUSTI', ['Cioccolato fondente', 'Nocciola', 'Pistacchio', 'Stracciatella', 'Crema'], '#f6ead4', '#5a2a1a'),
    cacao: board('CIOCCOLATO', ['Praline', 'Gianduiotti', 'Tavolette', 'Uova di Pasqua', 'Scatole regalo'], '#34190f', '#e2bd64'),
    tigmenu: board('LE TIGELLE', ['Con crudo', 'Con mortadella', 'Con lardo e rosmarino', 'Con nutella', 'Birra · Lambrusco'], '#7a2418', '#f6e8cc'),
    ham: [128, 256, null, (g, w, h) => { g.strokeStyle = '#d8c8a0'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, 40); g.stroke(); g.fillStyle = '#7a2a1e'; g.beginPath(); g.ellipse(w / 2, 120, 38, 80, 0, 0, 7); g.fill(); g.fillStyle = '#b9553e'; g.beginPath(); g.ellipse(w / 2 - 8, 100, 14, 44, 0, 0, 7); g.fill(); }],
    pralines: [256, 128, '#34190f', (g, w, h) => { let n = 7; for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { n = (n * 31 + 17) % 97; g.fillStyle = ['#5a2a14', '#7a4426', '#2a1208', '#c89a4a', '#8a3a2a'][n % 5]; g.beginPath(); g.arc(24 + c * 42, 26 + r * 36, 15, 0, 7); g.fill(); g.fillStyle = '#e2bd64'; g.globalAlpha = .5; g.fillRect(14 + c * 42, 24 + r * 36, 20, 3); g.globalAlpha = 1; } }],
  }, 2048);
}

export async function add(ctx) {
  const art = atlas(), updates = [], list = assign(faces());
  const find = name => { for (const f of list) for (const s of f.shops) if (s.name === name) return { f, s }; return null; };
  const open = (a, b) => h => a < b ? h >= a && h < b : h >= a || h < b;
  const seatsFor = (name, menu) => ctx.sit?.venue({ name, menu }) ?? null;

  // a room behind a face: plaster, a door, windows, a sign, perhaps an awning (the same front as Via delle Moline)
  function place(name, o) {
    const hit = find(name); if (!hit) { console.warn('quadrilatero-locali3: no front for', name); return null; }
    const { f, s } = hit, half = o.half ?? s.w / 2, H = o.H ?? 3.4, depth = o.depth, [x, z] = f.F.at(f.at(s.m), 0);
    const F = { x, z, yaw: f.F.yaw, at: (lx, lz) => f.F.at(f.at(s.m) + lx, lz), to: (wx, wz) => { const [u, v] = f.F.to(wx, wz); return [u - f.at(s.m), v]; } };
    const door = { x: o.doorX ?? 0, w: o.doorW ?? 1.3, h: 2.6 }, windows = o.windows ?? [[-half + .35, door.x - door.w / 2 - .4, .7, 2.55], [door.x + door.w / 2 + .4, half - .35, .7, 2.55]].filter(w => w[1] - w[0] > .5);
    const v = venue(ctx, { id: 'quad-' + name.toLowerCase().replace(/\W+/g, '-'), F, name: o.title ?? name, sub: o.sub, cat: o.cat ?? 'locali', x0: -half, x1: half, zb: -depth, H, top: H + .2, doors: [door], windows, atlas: art, light: o.light ?? 'cosy', lightMore: { gap: 2.4 }, lamp: o.lamp ?? .4,
      walls: o.walls, floor: o.floor, tile: .5, ceiling: o.ceiling, reveal: o.frame, doorColour: o.frame, open: o.open });
    const { o: out } = v, top = Math.max(3.9, H + .25);
    const cuts = [[door.x - door.w / 2, door.x + door.w / 2, 0, door.h], ...windows], xs = [...new Set([-half - .1, half + .1, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; const q = cuts.find(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2), put = (y0, y1) => { if (y1 - y0 <= .02) return; out.box(c - a, y1 - y0, .05, (a + c) / 2, (y0 + y1) / 2, .035, o.plaster); };
      if (!q) put(-.3, top); else { put(-.3, q[2]); put(q[3], top); } }
    for (const [a, c, lo, hi] of windows) { for (const x of [a, (a + c) / 2, c]) out.box(.07, hi - lo + .1, .09, x, (lo + hi) / 2, .08, o.frame); for (const y of [lo, hi - .45, hi]) out.box(c - a + .07, .07, .09, (a + c) / 2, y, .08, o.frame); out.box(c - a + .2, .09, .18, (a + c) / 2, lo - .05, .1, STONE); }
    for (const sd of [-1, 1]) out.box(.12, door.h + .1, .11, door.x + sd * (door.w / 2 + .06), (door.h + .1) / 2, .09, o.frame);
    if (o.sign) { const sw = Math.min(half * 1.9, o.signW ?? 3.2), [, , pw, ph] = art.regions[o.sign]; out.box(sw + .12, sw * ph / pw + .12, .05, door.x * .3, o.signY ?? 3.25, .08, DARK); out.card(o.sign, sw, sw * ph / pw, door.x * .3, o.signY ?? 3.25, .115, 0, 0, 'screen'); }
    if (o.awning) { out.box(half * 2 - .2, .05, 1, 0, 2.86, .52, o.awning, 0, 0, .3); out.box(half * 2 - .2, .2, .03, 0, 2.6, 1, o.awning); }
    v.depth = depth; v.half = half; return v;
  }
  // a counter along the back wall (side 0) or along a side wall (side -1 / 1), and the place to order from it
  function counter(v, { x = 0, w = 2.6, z, menu, title, colour = WOOD_D, top = WOOD, role = 'clerk', glass = false, side = 0 }) {
    const b = v.b;
    if (side) { const cx = side * (v.half - 1.15); b.box(.55, 1.02, w, cx, .51, z, colour); b.box(.7, .06, w + .1, cx - side * .03, 1.05, z, top); b.cyl(.022, .022, w, cx - side * .38, .2, z, STEEL, 8, 0, Math.PI / 2); v.block(cx, z, .7, w + .1, 1.08);
      if (glass) b.glass(.5, .36, w, cx, 1.27, z); v.person(side * (v.half - .45), z, -side * Math.PI / 2, { role }); v.service(cx - side * .85, z, { r: 1.5, title, menu }); return; }
    b.box(w, 1.02, .55, x, .51, z, colour); b.box(w + .1, .06, .7, x, 1.05, z + .03, top); b.cyl(.022, .022, w, x, .2, z + .38, STEEL, 8, Math.PI / 2); v.block(x, z, w + .1, .7, 1.08);
    if (glass) b.glass(w, .36, .5, x, 1.27, z);
    v.person(x, z - .7, 0, { role }); v.service(x, z + .85, { r: 1.5, title, menu });
  }
  const stools = (v, seatVenue, spots, { colour = '#c9a06a', h = .72 } = {}) => { for (const [x, z, who] of spots) { v.table(x, z, .7, .7, { colour: WOOD_D, legs: DARK, pedestal: true, h: 1.04 });
      for (const [i, sd] of [-1, 1].entries()) v.chair(x + sd * .62, z, -sd * Math.PI / 2, { colour, legs: '#e8e6e0', stool: true, h, seatVenue, table: { x: x + sd * .16, z }, person: who?.[i] ? 'guest' : null }); } };
  // a table with its chairs on the two long sides (who: [left, right] flags for a seated guest)
  const dine = (v, seatVenue, spots, { w = 1.1, d = .8, colour = '#e8e6e1', chairs = '#6a4a30' } = {}) => { for (const [x, z, who] of spots) { v.table(x, z, w, d, { colour, legs: DARK });
      for (const [i, sd] of [-1, 1].entries()) v.chair(x + sd * (w / 2 + .3), z, -sd * Math.PI / 2, { colour: chairs, seatVenue, table: { x: x + sd * .1, z }, person: who?.[i] ? 'guest' : null }); } };
  const lamps = (v, spots, shade, y) => { for (const [x, z] of spots) { v.b.box(.012, .5, .012, x, y - .25, z, DARK); v.b.cyl(.16, .06, .14, x, y - .55, z, shade, 12); v.b.glow(.09, .05, .09, x, y - .64, z, '#ffd28a'); } };
  // shelves of boxes of chocolate along a wall: [x or z of the run, ..] drawn as boxes on boards
  const boxes = (v, x, z, along, len, ys, n, ry = 0) => { const b = v.b, cols = ['#5a2a14', '#7a2a2a', '#c89a4a', '#2a4a3a', '#34190f', '#8a3a2a', '#e2bd64'];
    for (const y of ys) { b.box(along ? len : .34, .04, along ? .34 : len, x, y, z, WOOD); for (let i = 0; i < n; i++) { const t = (i + .5) / n - .5, c = cols[(i + Math.round(y * 5)) % cols.length], hh = .12 + (i % 3) * .04; b.box(along ? len / n * .8 : .26, hh, along ? .26 : len / n * .8, along ? x + t * len : x, y + .02 + hh / 2, along ? z : z + t * len, c); b.box(along ? .02 : .27, .01 + hh * .1, along ? .27 : .02, along ? x + t * len : x, y + .02 + hh * .55, along ? z : z + t * len, '#e2bd64'); } } };
  const done = v => { const api = v.done(); updates.push(api.update); return api; };
  ctx.quadrilateroLocali ||= {};

  // ================================================================ Eatally Bologna, Via degli Orefici 19: the food hall in the former Cinema Ambasciatori
  { const MENU = n => ({ formaggi: [['Tagliere di salumi e formaggi', 12, 'tagliere'], ['Panino con mortadella', 6, 'panino'], ['Lambrusco', 4, 'vino'], ['Acqua', 1.5, 'acqua']],
      pasta: [['Tortellini in brodo', 10, 'tagliere'], ['Tagliatelle al ragù', 10, 'piadina'], ['Lasagne', 9, 'panino'], ['Acqua', 1.5, 'acqua']],
      pizza: [['Pizza margherita', 8, 'pizza'], ['Pizza diavola', 9, 'pizza'], ['Birra', 5, 'birra'], ['Acqua', 1.5, 'acqua']],
      bar: [['Spritz', 5, 'spritz'], ['Birra', 5, 'birra'], ['Birra media', 6, 'birramedia'], ['Lambrusco', 4, 'vino'], ['Negroni', 8, 'negroni'], ['Gin tonic', 8, 'gintonic'], ['Caffè', 1.4, 'caffe']],
      dolci: [['Cornetto', 1.6, 'cornetto'], ['Cappuccino', 1.8, 'cappuccino'], ['Caffè', 1.4, 'caffe'], ['Patatine', 3, 'patatine']] })[n];
    const D = 9.5, X = 3.5, Hh = 4.4;
    const v = place('Eatally Bologna', { title: 'Eatally Bologna', sub: 'Via degli Orefici 19', half: X, depth: D, H: Hh, plaster: '#cdbba0', frame: '#1b1c1f', sign: 'eatally', signW: 5.2, signY: 3.55, walls: '#ece4d2', floor: ['#bdb4a2', '#c8bfae', '#b4ab99'], ceiling: '#e6dfd0', open: open(9, 24), lamp: .5, light: 'hall', doorW: 2.2, doorX: 0, windows: [[-3.2, -1.5, .6, 2.9], [1.5, 3.2, .6, 2.9]] });
    if (v) { const b = v.b;
      // back wall: four counters, each under its board
      const KS = [['formaggi', 'Formaggi e salumi', -2.45, '#efe9da', '#3a2018'], ['pasta', 'Pasta fresca', -.8, '#efe2c2', '#c4402a'], ['pizza', 'Pizza', .8, '#c4402a', '#efe2c2'], ['dolci', 'Dolci e caffè', 2.45, '#6a3a1e', '#e8d8b8']];
      for (const [id, title, x, c1, c2] of KS) { counter(v, { x, w: 1.4, z: -D + 1.15, menu: MENU(id), title: 'Eatally Bologna · ' + title, colour: c1, top: c2, glass: true }); b.card(id, .9, 1.12, x, 2.35, -D + .06); b.box(1.5, .06, .5, x, 3.35, -D + .35, c2); }
      for (const dx of [-.4, 0, .4]) b.card('ham', .16, .34, -2.45 + dx, 2.95, -D + .5);
      // the bar along the right wall, the wine and cheese shelf along the left
      counter(v, { side: 1, w: 2.4, z: -4.9, menu: MENU('bar'), title: 'Eatally Bologna · il bar', colour: '#16171a', top: '#8a5428' }); b.card('bar', .9, 1.12, X - .06, 2.2, -4.9, -Math.PI / 2);
      b.box(.3, 2.0, 2.6, -X + .17, 1.0, -4.9, WOOD_D); for (const y of [.5, 1.0, 1.5, 2.0]) for (let i = 0; i < 6; i++) b.cyl(.05, .05, .3, -X + .2, y + .17, -4.9 - 1.1 + i * .44, ['#4a1a22', '#2a3a1a', '#6a2a1e'][i % 3], 8);
      // tables down the middle of the hall
      const s = seatsFor('Eatally Bologna', MENU('pizza')); dine(v, s, [[0, -2.4, [1, 1]], [0, -4.4, [1, 0]], [0, -6.4, [0, 1]]], { w: 1.2, d: .8 });
      lamps(v, [[0, -2.4], [0, -4.4], [0, -6.4]], '#2a2c2e', Hh);
      for (const [x, z] of [[-2.4, -D + 2.4], [.8, -D + 2.4]]) v.person(x, z, Math.PI, { role: 'customer' });
      ctx.quadrilateroLocali.eatally = done(v); } }

  // ================================================================ Rossopomodorino, Via Clavature 12: Neapolitan pizzeria with its wood oven
  { const MENU = [['Pizza margherita', 7, 'pizza'], ['Pizza marinara', 6, 'pizza'], ['Pizza diavola', 8.5, 'pizza'], ['Birra', 5, 'birra'], ['Vino della casa', 4, 'vino'], ['Acqua', 1.5, 'acqua']];
    const D = 9, X = 3;
    const v = place('Rossopomodorino', { title: 'Rossopomodorino', sub: 'Via Clavature 12', half: X, depth: D, H: 3.7, plaster: '#b2231c', frame: '#f4ecd8', sign: 'rosso', signW: 4.4, signY: 3.4, walls: '#f4ecd8', floor: ['#c9b89a', '#bfae90', '#d2c2a4'], ceiling: '#efe6d2', open: h => (h >= 12 && h < 15) || (h >= 19 && h < 23.5), lamp: .46, awning: '#f4ecd8', doorW: 1.4, windows: [[-2.7, -.9, .7, 2.55], [.9, 2.7, .7, 2.55]] });
    if (v) { const b = v.b;
      for (const sd of [-1, 1]) b.box(.04, .9, D - .4, sd * (X - .03), 1.05, -D / 2, '#b2231c');      // the red band on the walls
      // the wood oven in the back: stone base, tiled dome, glowing mouth, a stack of logs
      b.box(2.2, .9, 1.3, 0, .45, -D + .7, '#7a6a58'); b.ball(.95, 0, 1.2, -D + .75, '#b2231c'); b.box(2.1, .5, 1.2, 0, .95, -D + .75, '#b2231c'); b.glow(.7, .36, .05, 0, 1.15, -D + 1.32, '#ff8a2a'); b.box(.9, .5, .2, 0, 1.15, -D + 1.3, '#2a1f18', 0, 0, 0);
      b.glow(.6, .3, .04, 0, 1.15, -D + 1.355, '#ff9a3a'); b.cyl(.13, .13, .9, 0, 2.35, -D + .75, '#4a4a4a', 10);
      for (let i = 0; i < 6; i++) b.cyl(.07, .07, .5, -1.25 + (i % 3) * .17, .1 + Math.floor(i / 3) * .13, -D + 1.1, '#6a4020', 7, Math.PI / 2);
      v.block(0, -D + .75, 2.4, 1.4, 1.1);
      counter(v, { x: 0, w: 2.2, z: -D + 2.2, menu: MENU, title: 'Rossopomodorino · pizzeria', colour: '#b2231c', top: '#e8dcc4', role: 'clerk' });
      b.card('rossomenu', .9, 1.12, -2.3, 2.3, -D + .06); b.card('rossomenu', .9, 1.12, 2.3, 2.3, -D + .06);
      // red and white checked tables
      const s = seatsFor('Rossopomodorino', MENU);
      dine(v, s, [[-1.4, -2.2, [1, 1]], [1.4, -2.2, [0, 1]], [-1.4, -3.9, [1, 0]], [1.4, -3.9, [1, 1]]], { w: 1, d: .8, colour: '#e9e1cf', chairs: '#b2231c' });
      for (const [x, z] of [[-1.4, -2.2], [1.4, -2.2], [-1.4, -3.9], [1.4, -3.9]]) b.box(1.04, .02, .84, x, .775, z, '#c4402a');
      lamps(v, [[-1.4, -2.2], [1.4, -2.2], [-1.4, -3.9], [1.4, -3.9]], '#b2231c', 3.7);
      v.person(1.2, -D + 3.5, Math.PI, { role: 'customer' }); ctx.quadrilateroLocali.rosso = done(v); } }

  // ================================================================ Vanchi, Via degli Orefici 23: chocolate and gelato, the counter with its tubs
  { const GUSTI = [[17, 'Cioccolato'], [16, 'Nocciola'], [15, 'Pistacchio'], [18, 'Stracciatella'], [14, 'Crema']];
    const MENU = [['Cono cioccolato e nocciola', 3, gelatoId(true, [17, 16])], ['Cono pistacchio e stracciatella', 3, gelatoId(true, [15, 18])], ['Coppetta crema e cioccolato', 3, gelatoId(false, [14, 17])], ['Coppetta fragola e limone', 2.8, gelatoId(false, [21, 22])], ['Caffè', 1.3, 'caffe'], ['Acqua', 1, 'acqua']];
    const D = 5, X = 1.5;
    const v = place('Vanchi', { title: 'Vanchi', sub: 'Via degli Orefici 23', half: X, depth: D, H: 3.3, plaster: '#e6d2ac', frame: '#5a2a1a', sign: 'vanchi', signW: 2.8, walls: '#f6ecd8', floor: ['#d6c6a8', '#cdbd9e'], ceiling: '#f6ecd8', open: open(10, 20), lamp: .48, light: 'shop', awning: '#5a2a1a', doorW: 1.1, doorX: .4, windows: [[-1.2, -.2, .7, 2.55]] });
    if (v) { const b = v.b;
      counter(v, { x: 0, w: 2.6, z: -D + 1.2, menu: MENU, title: 'Vanchi · gelato e cioccolato', colour: '#f6ecd8', top: '#5a2a1a', glass: true });
      // the tubs under the glass, each with its colour, and the cones on a stand
      for (let i = 0; i < 6; i++) { const fl = FLAVOURS[[17, 16, 15, 18, 14, 22][i]]; b.cyl(.14, .14, .09, -1.0 + i * .4, 1.12, -D + 1.2, fl[2], 14); b.cyl(.1, .1, .02, -1.0 + i * .4, 1.18, -D + 1.2, fl[3], 12); }
      for (let i = 0; i < 3; i++) b.cyl(.0, .05, .2, 1.0 + i * .1, 1.17, -D + 1.0, '#d9a85a', 8);
      b.card('gusti', .9, 1.12, -.8, 2.2, -D + .06); b.card('cacao', .9, 1.12, .8, 2.2, -D + .06);
      // the chocolate shelves on the left wall
      boxes(v, -X + .2, -2.1, false, 1.6, [1.1, 1.55, 2.0], 5);
      b.card('pralines', .7, .35, -X + .03, 2.55, -2.1, Math.PI / 2);
      v.person(-.7, -2.0, Math.PI, { role: 'customer' }); ctx.quadrilateroLocali.vanchi = done(v); } }

  // ================================================================ Roccotti, Via Clavature 17a: the chocolate shop, shelves of boxes
  { const MENU = [['Scatola di praline', 14, 'cornetto'], ['Gianduiotti', 6, 'cornetto'], ['Tavoletta di cioccolato', 4, 'cornetto'], ['Caffè', 1.3, 'caffe'], ['Cioccolata calda', 3.5, 'cappuccino']];
    const D = 6, X = 2;
    const v = place('Roccotti', { title: 'Roccotti', sub: 'Via Clavature 17a', half: X, depth: D, H: 3.4, plaster: '#4a2a1c', frame: '#e2bd64', sign: 'roccotti', signW: 3.4, walls: '#3a2014', floor: ['#cdb58e', '#c4ab84'], ceiling: '#46281a', open: open(9, 19.5), lamp: .5, light: 'shop', doorW: 1.2, doorX: 0, windows: [[-1.7, -.9, .7, 2.55], [.9, 1.7, .7, 2.55]] });
    if (v) { const b = v.b;
      counter(v, { x: .5, w: 1.6, z: -D + 1.0, menu: MENU, title: 'Roccotti · al banco', colour: '#34190f', top: '#e2bd64', glass: true });
      b.card('cacao', .9, 1.12, -.7, 2.2, -D + .06);
      boxes(v, -X + .2, -D / 2 + .3, false, 3.6, [.6, 1.1, 1.6, 2.1], 8); boxes(v, X - .2, -D / 2 + .3, false, 3.6, [.6, 1.1, 1.6, 2.1], 8);
      for (const x of [-.7, .7]) boxes(v, x, -D + .25, true, 1.2, [1.3, 1.8], 4);
      // a small table in the middle with boxes and a basket
      v.table(0, -2.4, .9, .9, { colour: '#34190f', legs: DARK, h: .9 }); for (let i = 0; i < 4; i++) b.box(.2, .1, .28, -.25 + i * .17, .97, -2.4 + (i % 2) * .15 - .07, ['#7a2a2a', '#c89a4a', '#2a4a3a', '#e2bd64'][i]);
      lamps(v, [[-.9, -2.4], [.9, -2.4]], '#e2bd64', 3.4);
      v.person(-.5, -3.3, 0, { role: 'customer' }); ctx.quadrilateroLocali.roccotti = done(v); } }

  // ================================================================ Tigelleria Tigellone, Via degli Orefici: tigelle takeaway, a griddle and a few high stools
  { const MENU = [['Tigelle imbottite col crudo', 5, 'panino'], ['Tigelle con mortadella', 5, 'panino'], ['Tigelle con lardo e rosmarino', 5, 'panino'], ['Tagliere con crescentine', 12, 'tagliere'], ['Lambrusco', 4, 'vino'], ['Birra', 5, 'birra'], ['Acqua', 1, 'acqua']];
    const D = 4.5, X = 1.3;
    const v = place('Tigelleria Tigellone', { title: 'Tigelleria Tigellone', sub: 'Via degli Orefici', half: X, depth: D, H: 3.2, plaster: '#9a4a2a', frame: '#2a1a10', sign: 'tigelle', signW: 2.4, walls: '#ecd9b6', floor: ['#b79a76', '#a98c68'], ceiling: '#efe2c4', open: open(11, 22), lamp: .46, doorX: .15, doorW: 1.0, windows: [] });
    if (v) { const b = v.b;
      counter(v, { x: .3, w: 1.7, z: -D + 1.3, menu: MENU, title: 'Tigelleria Tigellone · da asporto', colour: '#7a2418', top: '#e8d8b8' });
      // the griddle with its tigelle irons, the stack of baskets, the menu on the back wall
      b.box(1.0, .9, .6, -.75, .45, -D + .4, STEEL); b.box(1.0, .06, .6, -.75, .93, -D + .4, '#2a2b2e'); for (let i = 0; i < 6; i++) b.cyl(.075, .075, .03, -1.05 + (i % 3) * .22, .97, -D + .3 + Math.floor(i / 3) * .22, '#d9a85a', 12);
      b.glow(.9, .02, .5, -.75, .91, -D + .4, '#ff7a2a'); v.block(-.75, -D + .4, 1.0, .6, 1.0);
      b.card('tigmenu', .8, 1.0, .5, 2.0, -D + .06);
      for (let i = 0; i < 4; i++) b.cyl(.14, .14, .08, .8, 1.12 + i * .09, -D + 1.3, '#c9a06a', 10);
      const s = seatsFor('Tigelleria Tigellone', MENU); stools(v, s, [[-.2, -1.5, [1, 0]]], { colour: '#7a2418' });
      ctx.quadrilateroLocali.tigelleria = done(v); } }

  return dt => { for (const u of updates) u(dt); };
}
