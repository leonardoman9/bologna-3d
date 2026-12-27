// The places of the Quadrilatero one walks into (piani/via-pescherie-vecchie.md): the Mercato di Mezzo (ground floor only),
// Salumeria Simeoni and Forno Atto. Fronts and rooms after Street View and published photographs; every name is bent,
// the rooms are simplified, the people are ours. Built on the same kit as Via delle Moline (lib/luoghi-kit.js).
import * as THREE from 'three';
import { venue, sheet } from '../lib/luoghi-kit.js';
import { signEntry, boardEntry } from '../lib/quadrilatero-sign.js';
import { faces, assign } from '../lib/quadrilatero-plan.js';

const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif';
const WOOD = '#8a5428', WOOD_D = '#3e2616', STEEL = '#c9ccd0', STONE = '#cdbfa4', DARK = '#1b1a1d';

const sign = (label, bg, fg, font = SERIF, under) => signEntry([640, 130], { bg, ink: fg, font, lines: under ? [label, under] : [label], seed: 5 });
const board = (title, rows, bg = '#1e211d', fg = '#e9e6da') => boardEntry([320, 400], title, rows, bg, fg);
function atlas() {
  return sheet({
    mercato: [768, 150, '#4a2820', (g, w, h, text) => { g.strokeStyle = '#e8d8bc'; g.globalAlpha = .45; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18); g.globalAlpha = 1; text('MERCATO DI MEZZO', w / 2, h / 2 + 4, 76, '#f1e7d2', SERIF, 600, w - 60); }],
    simeoni: sign('SIMEONI', '#121212', '#f1e8d2', SERIF, 'salumeria · gastronomia'), forno: sign('PAOLO ATTO & FIGLI', '#2a1a10', '#e0c070', SERIF, 'PANIFICIO'),
    pasta: board('PASTA FRESCA', ['Tortellini in brodo', 'Tagliatelle al ragù', 'Gramigna', 'Lasagne', 'Passatelli'], '#f1e4c4', '#6a2a1e'), salumi: board('SALUMI E FORMAGGI', ['Mortadella', 'Prosciutto crudo', 'Salame', 'Parmigiano', 'Squacquerone'], '#3a2018', '#f1e4c4'),
    pesce: board('PESCE FRITTO', ['Frittura mista', 'Calamari', 'Cozze', 'Baccalà', 'Patatine'], '#dfeaf0', '#1f3f5c'), vino: board('PIZZA E VINO', ['Pizza al taglio', 'Lambrusco', 'Pignoletto', 'Spritz', 'Birra'], '#241c18', '#e8c66a'),
    pane: board('IL PANE', ['Crescentine', 'Ciabatta', 'Pane di Altedo', 'Ciambella', 'Biscotti'], '#f1e4c4', '#6a3a1e'),
    brick: [256, 256, null, (g, w, h) => { g.fillStyle = '#a89480'; g.fillRect(0, 0, w, h); let n = 5; for (let r = 0; r < 22; r++) for (let c = -1; c < 8; c++) { n = (n * 37 + 11) % 101; g.fillStyle = ['#9a5a42', '#8c5240', '#a4664a', '#7d4c3a', '#a97058', '#8f6150'][n % 6]; g.fillRect(c * 37 + (r % 2) * 18 + 1, r * 11.7 + 1, 35, 9.6); } }],
    ham: [128, 256, null, (g, w, h) => { g.strokeStyle = '#d8c8a0'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, 40); g.stroke(); g.fillStyle = '#7a2a1e'; g.beginPath(); g.ellipse(w / 2, 120, 38, 80, 0, 0, 7); g.fill(); g.fillStyle = '#b9553e'; g.beginPath(); g.ellipse(w / 2 - 8, 100, 14, 44, 0, 0, 7); g.fill(); }],
  }, 2048);
}

export async function add(ctx) {
  const art = atlas(), updates = [], list = assign(faces());
  const find = name => { for (const f of list) for (const s of f.shops) if (s.name === name) return { f, s }; return null; };
  const open = (a, b) => h => a < b ? h >= a && h < b : h >= a || h < b;
  const seatsFor = (name, menu) => ctx.sit?.venue({ name, menu }) ?? null;

  // a room behind a face: plaster, a door, windows, a sign, perhaps an awning (the same front as Via delle Moline)
  function place(name, o) {
    const hit = find(name); if (!hit) { console.warn('quadrilatero-locali: no front for', name); return null; }
    const { f, s } = hit, half = o.half ?? s.w / 2, H = o.H ?? 3.4, depth = o.depth, [x, z] = f.F.at(f.at(s.m), 0);
    const F = { x, z, yaw: f.F.yaw, at: (lx, lz) => f.F.at(f.at(s.m) + lx, lz), to: (wx, wz) => { const [u, v] = f.F.to(wx, wz); return [u - f.at(s.m), v]; } };
    const door = { x: o.doorX ?? 0, w: o.doorW ?? 1.3, h: 2.6 }, windows = o.windows ?? [[-half + .35, door.x - door.w / 2 - .4, .7, 2.55], [door.x + door.w / 2 + .4, half - .35, .7, 2.55]].filter(w => w[1] - w[0] > .5);
    const v = venue(ctx, { id: 'quad-' + name.toLowerCase().replace(/\W+/g, '-'), F, name: o.title ?? name, sub: o.sub, cat: o.cat ?? 'locali', x0: -half, x1: half, zb: -depth, H, top: H + .2, doors: [door], windows, atlas: art, light: o.light ?? 'cosy', lightMore: { gap: 2.4 }, lamp: o.lamp ?? .4,
      walls: o.walls, floor: o.floor, tile: .5, ceiling: o.ceiling, reveal: o.frame, doorColour: o.frame, open: o.open });
    const { o: out } = v, top = Math.max(3.9, H + .25);
    const cuts = [[door.x - door.w / 2, door.x + door.w / 2, 0, door.h], ...windows], xs = [...new Set([-half - .1, half + .1, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; const q = cuts.find(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2), put = (y0, y1) => { if (y1 - y0 <= .02) return; out.box(c - a, y1 - y0, .05, (a + c) / 2, (y0 + y1) / 2, .035, o.plaster);
        if (o.brick) { const ny = Math.max(1, Math.ceil((y1 - y0) / 1.6)), nx = Math.max(1, Math.ceil((c - a) / 1.6)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.card('brick', (c - a) / nx + .003, (y1 - y0) / ny + .003, a + (c - a) * (i + .5) / nx, y0 + (y1 - y0) * (j + .5) / ny, .063); } };
      if (!q) put(-.3, top); else { put(-.3, q[2]); put(q[3], top); } }
    for (const [a, c, lo, hi] of windows) { for (const x of [a, (a + c) / 2, c]) out.box(.07, hi - lo + .1, .09, x, (lo + hi) / 2, .08, o.frame); for (const y of [lo, hi - .45, hi]) out.box(c - a + .07, .07, .09, (a + c) / 2, y, .08, o.frame); out.box(c - a + .2, .09, .18, (a + c) / 2, lo - .05, .1, STONE); }
    for (const sd of [-1, 1]) out.box(.12, door.h + .1, .11, door.x + sd * (door.w / 2 + .06), (door.h + .1) / 2, .09, o.frame);
    if (o.sign) { const sw = Math.min(half * 1.9, o.signW ?? 3.2), [, , pw, ph] = art.regions[o.sign]; out.box(sw + .12, sw * ph / pw + .12, .05, door.x * .3, o.signY ?? 3.45, .08, DARK); out.card(o.sign, sw, sw * ph / pw, door.x * .3, o.signY ?? 3.45, .115, 0, 0, 'screen'); }
    if (o.awning) { out.box(half * 2 - .2, .05, 1, 0, 2.68, .52, o.awning, 0, 0, .3); out.box(half * 2 - .2, .2, .03, 0, 2.42, 1, o.awning); }
    v.depth = depth; v.half = half; return v;
  }
  // a counter along the back wall, and the place to order from it
  function counter(v, { x = 0, w = 2.6, z, menu, title, colour = WOOD_D, top = WOOD, role = 'clerk', glass = false }) {
    const b = v.b; b.box(w, 1.02, .55, x, .51, z, colour); b.box(w + .1, .06, .7, x, 1.05, z + .03, top); b.cyl(.022, .022, w, x, .2, z + .38, STEEL, 8, Math.PI / 2); v.block(x, z, w + .1, .7, 1.08);
    if (glass) b.glass(w, .36, .5, x, 1.27, z);
    v.person(x, z - .55, 0, { role }); v.service(x, z + .85, { r: 1.5, title, menu });
  }
  const stools = (v, seatVenue, spots, { colour = '#c9a06a', h = .72 } = {}) => { for (const [x, z, who] of spots) { v.table(x, z, .7, .7, { colour: WOOD_D, legs: DARK, pedestal: true, h: 1.04 });
      for (const [i, sd] of [-1, 1].entries()) v.chair(x + sd * .62, z, -sd * Math.PI / 2, { colour, legs: '#e8e6e0', stool: true, h, seatVenue, table: { x: x + sd * .16, z }, person: who?.[i] ? 'guest' : null }); } };
  const lamps = (v, spots, shade, y) => { for (const [x, z] of spots) { v.b.box(.012, .5, .012, x, y - .25, z, DARK); v.b.cyl(.16, .06, .14, x, y - .55, z, shade, 12); v.b.glow(.09, .05, .09, x, y - .64, z, '#ffd28a'); } };
  const done = v => { const api = v.done(); updates.push(api.update); return api; };
  ctx.quadrilateroLocali ||= {};

  // ================================================================ Mercato di Mezzo, Via Clavature 12: the hall with its glass roof and the food counters
  { const MENU = n => ({ pasta: [['Tortellini in brodo', 9, 'tagliere'], ['Tagliatelle al ragù', 9, 'piadina'], ['Lasagne', 9, 'panino'], ['Acqua', 1.5, 'acqua']],
      salumi: [['Tagliere misto', 12, 'tagliere'], ['Panino con mortadella', 6, 'panino'], ['Piadina', 6.5, 'piadina'], ['Vino della casa', 4, 'vino']], pesce: [['Frittura mista', 11, 'tagliere'], ['Cartoccio di calamari', 8, 'panino'], ['Birra', 5, 'birra'], ['Acqua', 1.5, 'acqua']],
      vino: [['Pizza al taglio', 4, 'piadina'], ['Lambrusco', 4, 'vino'], ['Spritz', 5, 'spritz'], ['Birra', 5, 'birra'], ['Caffè', 1.4, 'caffe']] })[n];
    const v = place('Mercato di Mezzo', { title: 'Mercato di Mezzo', sub: 'Via Clavature 12', half: 3.3, depth: 11, H: 5, plaster: '#8a5a44', brick: true, frame: '#2a1a14', sign: 'mercato', signW: 5.4, signY: 3.4, walls: '#d9cdb4', floor: ['#cbb89a', '#d3c2a4', '#c3b08e'], ceiling: '#e6e1d4', open: open(9, 24.5), lamp: .5, light: 'hall', doorW: 2.4, doorX: 0, windows: [[-3, -1.5, .6, 2.9], [1.5, 3, .6, 2.9]] });
    if (v) { const b = v.b, D = 11, X = 3.3, Hh = 5;
      // the roof: a solid ceiling (the city's own roofs are only seen from outside, so an open top would show nothing) with steel
      // arches under it and long skylight panels lit like the sky between the ribs
      for (let z = -.6; z > -D; z -= 1.5) { for (let k = 0; k < 8; k++) { const a0 = Math.PI * k / 8, a1 = Math.PI * (k + 1) / 8, x0 = -Math.cos(a0) * X, y0 = Hh - .1 - (1 - Math.sin(a0)) * .0 + Math.sin(a0) * .55, x1 = -Math.cos(a1) * X, y1 = Hh - .1 + Math.sin(a1) * .55;
          b.box(Math.hypot(x1 - x0, y1 - y0) + .04, .09, .12, (x0 + x1) / 2, (y0 + y1) / 2 - .05, z, '#2a2c2e', 0, Math.atan2(y1 - y0, x1 - x0)); }
        for (const sd of [-1, 1]) b.box(.08, .9, .12, sd * (X - .1), Hh - .55, z, '#2a2c2e'); }
      for (let z = -.6; z > -D + .8; z -= 1.5) for (const x of [-1.6, 0, 1.6]) b.glow(1.2, .02, 1.1, x, Hh - .02, z - .75, '#d8e6f0');
      // the counters on the back wall: four kiosks, each with its own board and hanging goods
      const KS = [['pasta', 'Pasta fresca', -2.4, '#efe2c2', '#c4402a'], ['salumi', 'Salumi e formaggi', -.8, '#3a2018', '#d9a53a'], ['pesce', 'Pesce fritto', .8, '#dfeaf0', '#1f3f5c'], ['vino', 'Pizza e vino', 2.4, '#241c18', '#e8c66a']];
      for (const [id, title, x, c1, c2] of KS) { counter(v, { x, w: 1.4, z: -D + 1.15, menu: MENU(id), title: 'Mercato di Mezzo · ' + title, colour: c1, top: c2, glass: true }); b.card(id, .9, 1.12, x, 2.3, -D + .06); b.box(1.5, .06, .5, x, 3.3, -D + .35, c2); }
      for (const x of [-2.4, -.8]) for (const dx of [-.4, 0, .4]) b.card('ham', .16, .34, x + dx, 2.9, -D + .5);
      // high tables with stools down the middle of the hall
      const s = seatsFor('Mercato di Mezzo', MENU('salumi')); stools(v, s, [[-1.6, -2.4, [1, 1]], [1.6, -2.4, [0, 1]], [-1.6, -4.6, [1, 0]], [1.6, -4.6, [1, 1]], [-1.6, -6.8, [1, 1]], [1.6, -6.8, [0, 1]]]);
      lamps(v, [[-1.6, -2.4], [1.6, -2.4], [-1.6, -4.6], [1.6, -4.6], [-1.6, -6.8], [1.6, -6.8]], '#2a2c2e', Hh);
      for (const [x, z] of [[-2.4, -D + 2.4], [.8, -D + 2.2], [2.5, -D + 2.4]]) v.person(x, z, Math.PI, { role: 'customer' });
      ctx.quadrilateroLocali.mercato = done(v); } }

  // ================================================================ Salumeria Simeoni, Via Drapperie 5: dark front, ham and cheese, the counter with the slicer
  { const MENU = [['Panino con mortadella', 6, 'panino'], ['Tagliere misto', 12, 'tagliere'], ['Piadina con crudo', 7, 'piadina'], ['Vino della casa', 4, 'vino'], ['Acqua', 1.5, 'acqua']];
    const v = place('Salumeria Simeoni', { title: 'Salumeria Simeoni', sub: 'Via Drapperie 5/2', half: 2.1, depth: 4.6, H: 3.4, plaster: '#d4a64a', frame: '#17181a', sign: 'simeoni', signW: 3.4, walls: '#e9dfc4', floor: ['#8a7a66', '#96866f'], ceiling: '#efe7d4', open: open(8, 19.5), lamp: .46, doorX: .9, doorW: 1.2, windows: [[-1.8, .1, .7, 2.55]] });
    if (v) { const b = v.b, D = 4.6, X = 2.1; counter(v, { x: -.2, w: 2.6, z: -D + 1.1, menu: MENU, title: 'Salumeria Simeoni · al banco', colour: '#efe9da', top: '#c9ccd0', glass: true });
      for (let i = 0; i < 6; i++) b.card('ham', .2, .4, -1.3 + i * .5, 2.5, -D + .6); b.box(X * 2 - .3, 1.4, .2, 0, 1.95, -D + .15, WOOD_D); for (const y of [1.6, 2.1]) b.box(X * 2 - .3, .04, .24, 0, y, -D + .2, WOOD);
      b.box(.6, .5, .5, .9, 1.3, -D + 1.1, '#c0281e'); b.cyl(.2, .2, .08, .9, 1.58, -D + 1.1, STEEL, 14);      // the slicer
      for (let i = 0; i < 4; i++) b.cyl(.2, .2, .12, -1.5 + i * .4, 1.12, -D + 1.1, '#d9b04a', 14);
      v.person(.5, -1.5, Math.PI, { role: 'customer' }); ctx.quadrilateroLocali.simeoni = done(v); } }

  // ================================================================ Forno Atto, Via Drapperie 6: the bakery with its bread shelves
  { const MENU = [['Crescentina', 2, 'panino'], ['Panino', 2.5, 'panino'], ['Ciambella', 2, 'cornetto'], ['Caffè', 1.3, 'caffe'], ['Acqua', 1, 'acqua']];
    const v = place('Forno Atto', { title: 'Forno Atto', sub: 'Via Drapperie 6', half: 2, depth: 4.4, H: 3.3, plaster: '#a9764a', frame: '#2a1a10', sign: 'forno', signW: 3.2, walls: '#efe2c4', floor: ['#cdb89a', '#d6c4a4'], ceiling: '#f1e8d4', open: open(7.5, 19.5), lamp: .46, doorX: -.9, doorW: 1.2, windows: [[-.1, 1.7, .7, 2.55]] });
    if (v) { const b = v.b, D = 4.4, X = 2; counter(v, { x: .3, w: 2.4, z: -D + 1.1, menu: MENU, title: 'Forno Atto · al banco', colour: '#6a3a1e', top: '#e8d8b8', shelves: false });
      b.card('pane', .9, 1.12, 1.2, 2.2, -D + .06); for (const y of [1.3, 1.75, 2.2]) { b.box(2, .04, .3, -.8, y, -D + .2, WOOD); for (let i = 0; i < 6; i++) b.box(.22 + (i % 2) * .08, .1, .2, -1.55 + i * .3, y + .08, -D + .2, ['#c98a42', '#b97a34', '#d9a458'][i % 3]); }
      for (let i = 0; i < 5; i++) b.box(.3, .1, .2, -.4 + i * .42, 1.14, -D + 1.1, ['#d9a458', '#c98a42'][i % 2]);
      v.person(-.4, -1.6, Math.PI, { role: 'customer' }); ctx.quadrilateroLocali.forno = done(v); } }

  return dt => { for (const u of updates) u(dt); };
}
