// More places of the Quadrilatero one walks into (piani/via-pescherie-vecchie.md): Osteria del Sale and La Frasca al Vicoletto
// (Vicolo Ranocchi), Zerocinquantotto (Via Pescherie Vecchie) and Raviolame vario (Via Drapperie). Same pattern as
// layers/quadrilatero-locali.js; fronts and rooms after Street View and published photographs, names bent, people ours.
import { venue, sheet } from '../lib/luoghi-kit.js';
import { faces, assign } from '../lib/quadrilatero-plan.js';

const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif', SCRIPT = '"Brush Script MT","Snell Roundhand",cursive';
const WOOD = '#8a5428', WOOD_D = '#3e2616', STEEL = '#c9ccd0', STONE = '#cdbfa4', DARK = '#1b1a1d', BORDEAUX = '#6a1a24', RED = '#b3262e';

const frame = (g, w, h, fg) => { g.strokeStyle = fg; g.globalAlpha = .5; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18); g.globalAlpha = 1; };
const board = (title, rows, bg, fg) => [320, 400, bg, (g, w, h, text) => { text(title, w / 2, 34, 30, fg, SERIF); rows.forEach((r, i) => text(r, w / 2, 90 + i * 34, 21, fg, SANS, 500)); }];
function atlas() {
  return sheet({
    sale: [640, 130, '#2c1a14', (g, w, h, text) => { frame(g, w, h, '#e8d8bc'); text('OSTERIA DEL SALE', w / 2, 52, 56, '#f1e7d2', SERIF); text('vini · salumi · cucina bolognese', w / 2, 100, 26, '#d9b87a', SANS, 500); }],
    frasca: [640, 150, '#1b1a1d', (g, w, h, text) => { text('La Frasca', w / 2, 62, 84, '#f08a2c', SCRIPT, 'italic 700'); text('al Vicoletto', w / 2, 118, 44, '#f08a2c', SCRIPT, 'italic 700'); }],
    z058: [640, 130, BORDEAUX, (g, w, h, text) => { text('058', w / 2, 56, 84, '#f1e6c8', SERIF, 700); text('tigelle · crescentine · aperitivi', w / 2, 108, 26, '#f1e6c8', SANS, 500); }],
    ravio: [640, 130, '#f1e4c4', (g, w, h, text) => { frame(g, w, h, '#8a2a1e'); text('RAVIOLAME VARIO', w / 2, 50, 56, '#8a2a1e', SERIF); text('pasta fresca · da portare via', w / 2, 100, 28, '#5a3a22', SANS, 500); }],
    menuS: board('OSTERIA', ['Tagliatelle al ragù', 'Tortelloni burro e salvia', 'Tagliere misto', 'Lambrusco', 'Pignoletto'], '#241c18', '#e8c66a'),
    menuF: board('LA FRASCA', ['Tagliere', 'Panino', 'Birra alla spina', 'Vino', 'Spritz'], '#1b1a1d', '#f08a2c'),
    menuZ: board('TIGELLE', ['Tigelle', 'Crescentine', 'Taglieri', 'Birra', 'Spritz'], '#f1e6c8', BORDEAUX),
    pasta: board('PASTA FRESCA', ['Tortellini', 'Tortelloni', 'Tagliatelle', 'Lasagne', 'Gramigna'], '#f1e4c4', '#6a2a1e'),
    ham: [128, 256, null, (g, w, h) => { g.strokeStyle = '#d8c8a0'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, 40); g.stroke(); g.fillStyle = '#7a2a1e'; g.beginPath(); g.ellipse(w / 2, 120, 38, 80, 0, 0, 7); g.fill(); g.fillStyle = '#b9553e'; g.beginPath(); g.ellipse(w / 2 - 8, 100, 14, 44, 0, 0, 7); g.fill(); }],
    brick: [256, 256, null, (g, w, h) => { g.fillStyle = '#a89480'; g.fillRect(0, 0, w, h); let n = 5; for (let r = 0; r < 22; r++) for (let c = -1; c < 8; c++) { n = (n * 37 + 11) % 101; g.fillStyle = ['#9a5a42', '#8c5240', '#a4664a', '#7d4c3a', '#a97058', '#8f6150'][n % 6]; g.fillRect(c * 37 + (r % 2) * 18 + 1, r * 11.7 + 1, 35, 9.6); } }],
  }, 2048);
}

export async function add(ctx) {
  const art = atlas(), updates = [], list = assign(faces());
  const find = name => { for (const f of list) for (const s of f.shops) if (s.name === name) return { f, s }; return null; };
  const open = (a, b) => h => a < b ? h >= a && h < b : h >= a || h < b;
  const seatsFor = (name, menu) => ctx.sit?.venue({ name, menu }) ?? null;

  function place(name, o) {
    const hit = find(name); if (!hit) { console.warn('quadrilatero-locali2: no front for', name); return null; }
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
    if (o.sign) { const sw = Math.min(half * 1.9, o.signW ?? 3.2), [, , pw, ph] = art.regions[o.sign]; out.box(sw + .12, sw * ph / pw + .12, .05, door.x * .3, o.signY ?? 3.25, .08, DARK); out.card(o.sign, sw, sw * ph / pw, door.x * .3, o.signY ?? 3.25, .115, 0, 0, 'screen'); }
    if (o.awning) { out.box(half * 2 - .2, .05, 1, 0, 2.86, .52, o.awning, 0, 0, .3); out.box(half * 2 - .2, .2, .03, 0, 2.6, 1, o.awning); }
    v.depth = depth; v.half = half; return v;
  }
  function counter(v, { x = 0, w = 2.6, z, menu, title, colour = WOOD_D, top = WOOD, role = 'clerk', glass = false }) {
    const b = v.b; b.box(w, 1.02, .55, x, .51, z, colour); b.box(w + .1, .06, .7, x, 1.05, z + .03, top); b.cyl(.022, .022, w, x, .2, z + .38, STEEL, 8, Math.PI / 2); v.block(x, z, w + .1, .7, 1.08);
    if (glass) b.glass(w, .36, .5, x, 1.27, z);
    v.person(x, z - .7, 0, { role }); v.service(x, z + .85, { r: 1.5, title, menu });
  }
  const stools = (v, seatVenue, spots, { colour = '#c9a06a', h = .72, top = WOOD_D } = {}) => { for (const [x, z, who] of spots) { v.table(x, z, .7, .7, { colour: top, legs: DARK, pedestal: true, h: 1.04 });
      for (const [i, sd] of [-1, 1].entries()) v.chair(x + sd * .62, z, -sd * Math.PI / 2, { colour, legs: '#e8e6e0', stool: true, h, seatVenue, table: { x: x + sd * .16, z }, person: who?.[i] ? 'guest' : null }); } };
  // a bistro table for two, seats on both sides (cloth: a red-checked cloth over the top)
  const bistro = (v, seatVenue, x, z, who, { cloth = false, colour = '#9a6a3a', seat = '#3a2a20' } = {}) => { v.table(x, z, .8, .8, { colour, legs: DARK, h: .75 });
    if (cloth) { v.b.box(.9, .012, .9, x, .766, z, RED); for (const d of [-.3, -.1, .1, .3]) { v.b.box(.9, .004, .05, x, .774, z + d, '#f1e8e0'); v.b.box(.05, .004, .9, x + d, .774, z, '#f1e8e0'); } }
    for (const [i, sd] of [-1, 1].entries()) v.chair(x + sd * .6, z, -sd * Math.PI / 2, { colour: seat, legs: DARK, seatVenue, table: { x: x + sd * .1, z }, person: who?.[i] ? 'guest' : null }); };
  const lamps = (v, spots, shade, y) => { for (const [x, z] of spots) { v.b.box(.012, .5, .012, x, y - .25, z, DARK); v.b.cyl(.16, .06, .14, x, y - .55, z, shade, 12); v.b.glow(.09, .05, .09, x, y - .64, z, '#ffd28a'); } };
  const bottles = (b, x0, x1, y, z, cols) => { const n = Math.round((x1 - x0) / .14); for (let i = 0; i < n; i++) b.cyl(.04, .04, .3, x0 + (i + .5) * (x1 - x0) / n, y + .15, z, cols[i % cols.length], 8); };
  const done = v => { const api = v.done(); updates.push(api.update); return api; };
  ctx.quadrilateroLocali ||= {};

  // ================================================================ Osteria del Sale, Vicolo Ranocchi 1d: brick walls, wine on the shelves, cured meats at the bar
  { const MENU = [['Tagliatelle al ragù', 10, 'piadina'], ['Tagliere misto', 12, 'tagliere'], ['Panino con mortadella', 6, 'panino'], ['Vino della casa', 4, 'vino'], ['Birra', 5, 'birra'], ['Acqua', 1.5, 'acqua']];
    const v = place('Osteria del Sale', { title: 'Osteria del Sale', sub: 'Vicolo Ranocchi 1d', half: 1.6, depth: 7.4, H: 3.4, plaster: '#8a5a44', brick: true, frame: '#2a1a14', sign: 'sale', signW: 3, walls: '#c9a888', floor: ['#7a5a40', '#86654a'], ceiling: '#e8dcc4',
      open: h => open(12, 15)(h) || open(19, 24)(h), lamp: .4, doorX: -.9, doorW: 1.2, windows: [[-.1, 1.3, .7, 2.55]] });
    if (v) { const b = v.b, D = 7.4, s = seatsFor('Osteria del Sale', MENU);
      counter(v, { x: .1, w: 2.4, z: -D + 1.1, menu: MENU, title: 'Osteria del Sale · al banco', colour: WOOD_D, top: '#d9c8a4' });
      for (const y of [1.45, 1.95]) { b.box(3, .04, .22, 0, y, -D + .14, WOOD); bottles(b, -1.4, 1.4, y + .02, -D + .14, ['#2a3a22', '#4a2a22', '#d8d0a0']); }
      for (let i = 0; i < 4; i++) b.card('ham', .18, .36, -1 + i * .45, 2.7, -D + .6);
      bistro(v, s, -.7, -2.5, [1, 1]); bistro(v, s, -.7, -3.9, [0, 1]); bistro(v, s, -.7, -5.3, [1, 0]);
      stools(v, s, [[.75, -3.2, [1, 0]]]); b.card('menuS', .5, .62, 1.55, 1.7, -3.2, -Math.PI / 2);
      lamps(v, [[-.7, -2.5], [-.7, -3.9], [-.7, -5.3], [.75, -3.2]], '#3a2418', 3.4);
      v.person(.7, -D + 2.4, Math.PI, { role: 'customer' }); ctx.quadrilateroLocali.sale = done(v); } }

  // ================================================================ La Frasca al Vicoletto, Vicolo Ranocchi 4: dark fascia, bordeaux awning, vine garlands, a salumeria window
  { const MENU = [['Tagliere con salumi e formaggi', 12, 'tagliere'], ['Panino con mortadella', 6, 'panino'], ['Birra alla spina', 5, 'birra'], ['Vino della casa', 4, 'vino'], ['Spritz', 5, 'spritz'], ['Patatine', 3, 'patatine'], ['Acqua', 1.5, 'acqua']];
    const v = place('La Frasca al Vicoletto', { title: 'La Frasca al Vicoletto', sub: 'Vicolo Ranocchi 4', half: 1.7, depth: 4.8, H: 3.3, plaster: '#d8b48a', frame: '#1b1a1d', sign: 'frasca', signW: 2.8, signY: 3.2, awning: BORDEAUX, walls: '#e2c9a0', floor: ['#6a4a34', '#76563e'], ceiling: '#e8dcc4',
      open: open(12, 24), lamp: .4, doorX: .9, doorW: 1.2, windows: [[-1.6, .1, .7, 2.55]] });
    if (v) { const b = v.b, o = v.o, D = 4.8, s = seatsFor('La Frasca al Vicoletto', MENU);
      // vine garlands with string lights under the awning
      for (let i = 0; i < 9; i++) { const x = -1.5 + i * .375; o.box(.34, .1, .16, x, 2.5 - (i % 2) * .05, .9, '#4f6b34'); o.glow(.05, .05, .05, x + .1, 2.4 - (i % 2) * .05, .95, '#ffd890'); }
      // the salumeria window: a sill with cheese wheels, hanging salumi, and the old red slicer
      b.box(1.6, .05, .3, -.75, 1.0, -.35, WOOD_D); for (let i = 0; i < 4; i++) b.cyl(.2, .2, .09 + (i % 2) * .05, -1.3 + i * .38, 1.07 + (i % 2) * .025, -.35, ['#e8cf8a', '#d9b866', '#efd9a0', '#c9a24e'][i], 16);
      for (let i = 0; i < 5; i++) b.card('ham', .16, .34, -1.45 + i * .33, 2.1, -.45); b.box(1.7, .03, .03, -.75, 2.4, -.45, DARK);
      b.box(.45, .45, .4, -.1, 1.25, -.4, '#9a1e1a'); b.cyl(.19, .19, .03, -.1, 1.55, -.4, STEEL, 16); b.box(.18, .05, .26, -.1, 1.28, -.2, STEEL);
      b.box(.5, 1.0, .45, -.1, .5, -.4, WOOD_D);
      counter(v, { x: .3, w: 2.2, z: -D + 1.1, menu: MENU, title: 'La Frasca · al banco', colour: '#2a1a14', top: '#c9a06a' });
      for (let i = 0; i < 3; i++) b.cyl(.2, .2, .1, -.4 + i * .5, 1.13, -D + 1.1, ['#e8cf8a', '#d9b866', '#efd9a0'][i], 16);
      for (let i = 0; i < 5; i++) b.card('ham', .16, .34, -.7 + i * .42, 2.3, -D + .5);
      bistro(v, s, -.8, -2.1, [1, 1], { cloth: true }); bistro(v, s, -.8, -3.3, [0, 1], { cloth: true });
      stools(v, s, [[1.0, -2.6, [1, 0]]], { colour: '#f1ede4', top: '#e8e6e0' });
      lamps(v, [[-.8, -2.1], [-.8, -3.3], [1.0, -2.6]], '#2a1a14', 3.3);
      ctx.quadrilateroLocali.frasca = done(v); } }

  // ================================================================ Zerocinquantotto, Via Pescherie Vecchie 3f: tigelleria bar, bordeaux awning, terracotta walls, wooden bistro tables
  { const MENU = [['Tigelle (6)', 7, 'panino'], ['Crescentine con salumi', 9, 'tagliere'], ['Tagliere misto', 12, 'tagliere'], ['Birra', 5, 'birra'], ['Spritz', 5, 'spritz'], ['Vino', 4, 'vino'], ['Caffè', 1.3, 'caffe'], ['Acqua', 1.5, 'acqua']];
    const v = place('Zerocinquantotto', { title: 'Zerocinquantotto', sub: 'Via Pescherie Vecchie 3f', half: 1.5, depth: 6, H: 3.4, plaster: '#a8613f', frame: '#3a1a14', sign: 'z058', signW: 2.8, signY: 3.25, awning: BORDEAUX, walls: '#b8683f', floor: ['#8a6a4a', '#947454'], ceiling: '#d9c4a0',
      open: open(11, 1), lamp: .42, doorX: -.8, doorW: 1.2, windows: [[-.05, 1.2, .7, 2.55]] });
    if (v) { const b = v.b, D = 6, s = seatsFor('Zerocinquantotto', MENU);
      counter(v, { x: .1, w: 2.2, z: -D + 1.1, menu: MENU, title: 'Zerocinquantotto · al banco', colour: '#4a2a1a', top: '#c9a06a', glass: true });
      for (const y of [1.5, 2.0]) { b.box(2.6, .04, .2, .1, y, -D + .14, WOOD); bottles(b, -1.1, 1.3, y + .02, -D + .14, ['#2a3a22', '#7a2a1e', '#d8d0a0']); }
      b.card('menuZ', .5, .62, 1.45, 1.7, -2.3, -Math.PI / 2);
      bistro(v, s, -.65, -2.3, [1, 1], { colour: '#a8774a', seat: '#6a4a30' }); bistro(v, s, -.65, -3.6, [0, 1], { colour: '#a8774a', seat: '#6a4a30' });
      stools(v, s, [[.8, -3.0, [1, 1]]], { colour: '#a8774a' });
      lamps(v, [[-.65, -2.3], [-.65, -3.6], [.8, -3.0]], '#3a1a14', 3.4);
      v.person(.4, -D + 2.4, Math.PI, { role: 'customer' }); ctx.quadrilateroLocali.z058 = done(v); } }

  // ================================================================ Raviolame vario, Via Drapperie 7b: a small fresh-pasta takeaway
  { const MENU = [['Tortellini (etto)', 4.5, 'piadina'], ['Tortelloni burro e salvia', 5, 'piadina'], ['Tagliatelle al ragù', 5, 'piadina'], ['Lasagne', 5.5, 'panino'], ['Acqua', 1, 'acqua']];
    const v = place('Raviolame vario', { title: 'Raviolame vario', sub: 'Via Drapperie 7b', half: 1.3, depth: 4.2, H: 3.3, plaster: '#e2d4b0', frame: '#6a2a1e', sign: 'ravio', signW: 2.4, walls: '#f0e8d4', floor: ['#cdb89a', '#d6c4a4'], ceiling: '#f4eddc',
      open: open(9, 19.5), lamp: .46, doorX: -.55, doorW: 1.0, windows: [[.1, 1.1, .7, 2.55]] });
    if (v) { const b = v.b, D = 4.2;
      counter(v, { x: 0, w: 2.2, z: -D + 1.0, menu: MENU, title: 'Raviolame vario · al banco', colour: '#efe9da', top: '#c9ccd0', glass: true });
      // trays of pasta under the glass, a rolling board and boards of the day
      for (let i = 0; i < 4; i++) b.box(.4, .06, .34, -.75 + i * .5, 1.12, -D + 1.0, ['#e8cf7a', '#d9a84a', '#efe0a0', '#c98a42'][i]);
      b.card('pasta', .8, 1.0, 0, 2.2, -D + .06); b.box(.9, .05, .5, -.9, 1.0, -.9, WOOD); for (let i = 0; i < 4; i++) b.box(.08, .04, .08, -1.1 + i * .14, 1.05, -.9, '#e8cf7a');
      for (const y of [1.4, 1.8]) b.box(.9, .04, .24, 0, y, -D + .16, WOOD);
      v.person(.5, -1.6, Math.PI, { role: 'customer' }); ctx.quadrilateroLocali.ravio = done(v); } }

  return dt => { for (const u of updates) u(dt); };
}
