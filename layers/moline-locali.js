// The places of Via delle Moline one walks into (piani/via-delle-moline.md): Gelateria delle Moline, Bottega Moline, the
// Vecchia Orsa brewpub, Bounty pub, Le Moline osteria, Le Stanze (the bar in the Bentivoglio chapel) and the Teatro delle
// Moline. Fronts and rooms after Street View and published photographs; paintings, busts, posters and people are ours.
// Only the Stanze hall is large enough to be judged against its photographs; the other rooms are simplified.
import * as THREE from 'three';
import { venue, sheet } from '../lib/luoghi-kit.js';
import { face, PLACES } from '../lib/moline-plan.js';
import { gelatoId } from '../lib/gelato.js';

const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif';
const WOOD = '#8a5428', WOOD_D = '#3e2616', STEEL = '#c9ccd0', STONE = '#cdbfa4', DARK = '#1b1a1d';
const DRINKS = [['Birra artigianale', 5, 'birra'], ['Birra media', 4, 'birramedia'], ['Spritz', 5, 'spritz'], ['Negroni', 7, 'negroni'], ['Gin tonic', 7, 'gintonic'], ['Vino della casa', 4, 'vino'], ['Bibita', 3, 'bibita'], ['Acqua', 1.5, 'acqua']];

const sign = (label, bg, fg, font = SERIF, under) => [640, 130, bg, (g, w, h, text) => { g.strokeStyle = fg; g.globalAlpha = .5; g.lineWidth = 4; g.strokeRect(9, 9, w - 18, h - 18); g.globalAlpha = 1;
  text(label, w / 2, under ? 50 : h / 2 + 3, under ? 60 : 68, fg, font); if (under) text(under, w / 2, 100, 30, fg, SANS, 500); }];
const list = (title, rows, bg = '#1e211d', fg = '#e9e6da') => [320, 400, bg, (g, w, h, text) => { text(title, w / 2, 34, 30, fg, SERIF); rows.forEach((r, i) => text(r, w / 2, 90 + i * 34, 21, fg, SANS, 500)); }];
const pictures = seed => [1024, 160, null, g => { let n = seed; const r = () => (n = (n * 75 + 74) % 65537) / 65537;
  for (let i = 0; i < 8; i++) { const x = i * 128; g.fillStyle = ['#2b2420', '#b08a3e', '#5a2a22', '#d8d0bc'][i % 4]; g.fillRect(x + 8, 6, 112, 148); g.fillStyle = ['#e9dfc4', '#2e4a66', '#c9b084', '#3a4a30'][(i * 3) % 4]; g.fillRect(x + 18, 16, 92, 128);
    for (let k = 0; k < 6; k++) { g.fillStyle = `hsl(${r() * 360},45%,${30 + r() * 40}%)`; g.beginPath(); g.ellipse(x + 30 + r() * 66, 32 + r() * 96, 6 + r() * 18, 5 + r() * 22, r() * 3, 0, 7); g.fill(); } } }];

function atlas() {
  return sheet({
    gelateria: [640, 170, '#f3e6c8', (g, w, h, text) => { text('GELATERIA', w / 2, 56, 72, '#8a2a1e', SERIF); text('DELLE MULINETTE', w / 2, 126, 50, '#8a2a1e', SERIF); for (const x of [56, w - 56]) { g.fillStyle = '#c99a52'; g.beginPath(); g.moveTo(x - 26, 86); g.lineTo(x + 26, 86); g.lineTo(x, 150); g.fill(); [['#e8b7c4', -15, 70], ['#b9cf7a', 15, 70], ['#f1dc9a', 0, 46]].forEach(([c, dx, y]) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx, y, 22, 0, 7); g.fill(); }); } }],
    bombo: sign('BOMBOCLAT ★', '#f3dfe4', '#7a2440', SANS), lebanon: sign('LEBANON SNACK', '#b72a22', '#fff6ea', SERIF, 'falafel · shawarma · meze'),
    photos: [320, 400, '#b72a22', (g, w, h, text) => { let n = 7; const r = () => (n = (n * 75 + 74) % 65537) / 65537; [['KEBBE', 12], ['FALAFEL', 10], ['SHAWARMA', 11], ['MEZE', 10]].forEach(([name, price], i) => { const y = 14 + i * 96; g.fillStyle = '#efe4c8'; g.fillRect(16, y, 130, 82); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(81, y + 41, 54, 32, 0, 0, 7); g.fill(); for (let k = 0; k < 26; k++) { g.fillStyle = ['#8a5a20', '#c98a2a', '#4f7a2a', '#c0362c', '#e8d29a'][k % 5]; g.beginPath(); g.arc(46 + r() * 70, y + 22 + r() * 38, 4 + r() * 7, 0, 7); g.fill(); } text(name, 232, y + 32, 34, '#fff6ea', SANS, 900); text('€ ' + price + ',00', 232, y + 66, 24, '#ffe6b0', SANS); }); }],
    stone: [256, 256, '#8f867a', g => { let n = 11; const r = () => (n = (n * 75 + 74) % 65537) / 65537; for (let y = 0; y < 256; y += 22) for (let x = -40 * r(); x < 256;) { const w = 40 + r() * 70, v = 100 + r() * 70 | 0; g.fillStyle = `rgb(${v + 14},${v + 6},${v - 6})`; g.fillRect(x + 1, y + 1, w - 2, 20); x += w; } }],
    bombe: list('LE BOMBE', ['crema · cioccolato', 'nutella e panna', 'pistacchio', 'marmellata', 'CRÊPES', 'dolci e salate'], '#f3dfe4', '#7a2440'),
    bottega: sign('BOTTEGA MOLINELLA', '#1f3a33', '#efe6cc'), pubA: sign('BOUNCE PUB', '#7d2233', '#f2c94c', SERIF), pubB: sign('CUCINA NON STOP', '#7d2233', '#f2c94c', SERIF),
    proverb: [768, 200, '#f1e2bd', (g, w, h, text) => { g.strokeStyle = '#6e1f1a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); text('CHI BEVE SOLO ACQUA', w / 2, 68, 56, '#6e1f1a', SANS, 900); text('HA DEI SEGRETI DA NASCONDERE', w / 2, 138, 46, '#6e1f1a', SANS, 900); }],
    banner: [384, 256, '#c4342c', (g, w, h, text) => { text('teatro delle', w / 2, 96, 58, '#fff4ee', SANS); text('macine', w / 2, 172, 70, '#fff4ee', SANS); }],
    brick: [256, 256, null, (g, w, h) => { g.fillStyle = '#a89480'; g.fillRect(0, 0, w, h); let n = 5; for (let r = 0; r < 22; r++) for (let c = -1; c < 8; c++) { n = (n * 37 + 11) % 101; g.fillStyle = ['#9a5a42', '#8c5240', '#a4664a', '#7d4c3a', '#a97058', '#8f6150'][n % 6]; g.fillRect(c * 37 + (r % 2) * 18 + 1, r * 11.7 + 1, 35, 9.6); } }],
    leaves: [256, 256, '#24382c', g => { let n = 3; const r = () => (n = (n * 75 + 74) % 65537) / 65537; for (let i = 0; i < 260; i++) { g.fillStyle = ['#3f5c3c', '#2f4a34', '#5a7048', '#1b2c22', '#6a7a52'][i % 5]; g.beginPath(); g.ellipse(r() * 256, r() * 256, 5 + r() * 15, 2 + r() * 6, r() * 3.2, 0, 7); g.fill(); } }],
    net: [256, 128, '#17181a', (g, w, h) => { g.strokeStyle = '#9a9690'; g.lineWidth = 2.5; for (let x = -h; x < w + h; x += 18) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.moveTo(x + h, 0); g.lineTo(x, h); g.stroke(); } }],
    match: [256, 144, '#1f6a34', (g, w, h) => { g.strokeStyle = '#e8f0e0'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w / 2, h - 10); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 26, 0, 7); g.stroke(); let n = 9; for (let i = 0; i < 22; i++) { n = (n * 75 + 74) % 65537; g.fillStyle = i % 2 ? '#d8362c' : '#f4f4f4'; g.fillRect(20 + n % 210, 20 + (n * 7) % 100, 6, 11); } }], orsa: sign('FUORI L’ORSO', '#17171a', '#f2efe6', 'Impact,"Arial Narrow",sans-serif', 'M U L I N E'), sociale: sign('BIRRA SOLIDALE', '#17171a', '#f2efe6', SERIF, 'artigianale'),
    bounty: sign('BOUNCE', '#1d3a2a', '#e8c66a', SERIF, 'ristopub · pizzeria'), lemoline: sign('LE MOLINARE Osteria', '#efe6d2', '#8a1f1a', SERIF), stanze: sign('le STANZETTE', '#2a211a', '#e8d6a8', SERIF, 'FOOD · WINE · SPIRITS · BISTROT'), teatro: sign('TEATRO DELLE MACINE', '#1a1416', '#e6c9a0', SERIF),
    taps: list('ALLA SPINA', ['Bionda · 4,8° ... 5', 'Ambrata · 5,6° ... 5', 'Scura · 6° ... 5,5', 'IPA · 6,2° ... 5,5', 'Blanche ... 5', 'Sidro ... 5']), menu: list('OGGI', ['Tagliatelle al ragù', 'Tortellini in brodo', 'Gramigna alla salsiccia', 'Cotoletta', 'Tagliere misto', 'Zuppa inglese'], '#5a2218'),
    gusti: list('I GUSTI', ['crema · fior di latte', 'nocciola · pistacchio', 'cioccolato · stracciatella', 'amarena · tiramisù', 'fragola · limone', 'panna montata'], '#f3e6c8', '#5a2a22'), show: list('PROSSIMAMENTE', [], '#1a1416', '#e6c9a0'),
    art: pictures(9), art2: pictures(4421),
    paint: [512, 640, '#b99a74', (g, w, h) => { let n = 17; const r = () => (n = (n * 75 + 74) % 65537) / 65537; for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${90 + r() * 120 | 0},${65 + r() * 90 | 0},${45 + r() * 60 | 0},.16)`; g.beginPath(); g.ellipse(r() * w, r() * h, 4 + r() * 46, 3 + r() * 26, r() * 3, 0, 7); g.fill(); }
      g.strokeStyle = '#6a4a30'; g.lineWidth = 7; g.strokeRect(46, 60, w - 92, h - 190); g.strokeStyle = '#e6d3ac'; g.lineWidth = 3; g.strokeRect(58, 72, w - 116, h - 214); g.strokeStyle = '#6a4a3088'; g.lineWidth = 4;
      for (const s of [-1, 1]) { g.beginPath(); for (let t = 0; t < 1; t += .02) g.lineTo(w / 2 + s * (60 + 90 * Math.sin(t * 6)) * (1 - t * .4), 120 + t * 320); g.stroke(); } g.beginPath(); g.ellipse(w / 2, 250, 70, 100, 0, 0, 7); g.stroke(); }],
    coffer: [256, 256, '#8d6c46', (g, w, h) => { g.fillStyle = '#5d422a'; g.fillRect(28, 28, w - 56, h - 56); g.strokeStyle = '#d9bd86'; g.lineWidth = 10; g.strokeRect(34, 34, w - 68, h - 68); g.lineWidth = 4; g.strokeRect(70, 70, w - 140, h - 140); g.fillStyle = '#d9bd86'; g.beginPath(); g.arc(w / 2, h / 2, 26, 0, 7); g.fill(); for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(w / 2 + Math.cos(i * .785) * 44, h / 2 + Math.sin(i * .785) * 44, 16, 7, i * .785, 0, 7); g.fill(); } }],
  }, 3072);
}

export async function add(ctx) {
  const art = atlas(), updates = [];
  const night = (a, b) => h => a < b ? h >= a && h < b : h >= a || h < b;

  // a room behind a face, with the front everybody has: plaster, a door, two windows, a sign, perhaps an awning
  function place(id, o) {
    const P = PLACES[id], f = face(P.face), [x, z] = f.F.at(f.at(P.m), 0);
    const F = { x, z, yaw: f.F.yaw, at: (lx, lz) => f.F.at(f.at(P.m) + lx, lz), to: (wx, wz) => { const [u, v] = f.F.to(wx, wz); return [u - f.at(P.m), v]; } };
    const half = P.half, H = P.H, door = { x: o.doorX ?? 0, w: o.doorW ?? 1.3, h: 2.6 }, windows = o.windows ?? [[-half + .35, door.x - door.w / 2 - .4, .7, 2.55], [door.x + door.w / 2 + .4, half - .35, .7, 2.55]].filter(w => w[1] - w[0] > .5);
    const v = venue(ctx, { id: 'moline-' + id, F, name: o.name, sub: o.sub, cat: o.cat ?? 'locali', x0: -half, x1: half, zb: -P.depth, H, top: H + .2, doors: [door], windows, atlas: art, light: 'cosy', lightMore: { gap: 2.2 }, lamp: o.lamp ?? .36,
      walls: o.walls, floor: o.floor, tile: .5, ceiling: o.ceiling, reveal: o.frame, doorColour: o.frame, open: o.open });
    const { o: out } = v, top = Math.max(3.9, H + .25);
    const cuts = [[door.x - door.w / 2, door.x + door.w / 2, 0, door.h], ...windows], xs = [...new Set([-half - .1, half + .1, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; const q = cuts.find(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2), put = (y0, y1) => { if (y1 - y0 <= .02) return; out.box(c - a, y1 - y0, .05, (a + c) / 2, (y0 + y1) / 2, .035, o.plaster); if (o.brick) { const ny = Math.max(1, Math.ceil((y1 - y0) / 1.6)), nx = Math.max(1, Math.ceil((c - a) / 1.6)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.card('brick', (c - a) / nx + .003, (y1 - y0) / ny + .003, a + (c - a) * (i + .5) / nx, y0 + (y1 - y0) * (j + .5) / ny, .063); } };
      if (!q) put(-.3, top); else { put(-.3, q[2]); put(q[3], top); } }
    for (const [a, c, lo, hi] of windows) { for (const x of [a, (a + c) / 2, c]) out.box(.07, hi - lo + .1, .09, x, (lo + hi) / 2, .08, o.frame); for (const y of [lo, hi - .45, hi]) out.box(c - a + .07, .07, .09, (a + c) / 2, y, .08, o.frame); out.box(c - a + .2, .09, .18, (a + c) / 2, lo - .05, .1, STONE); }
    for (const s of [-1, 1]) out.box(.12, door.h + .1, .11, door.x + s * (door.w / 2 + .06), (door.h + .1) / 2, .09, o.frame);
    if (o.sign) { const sw = Math.min(half * 1.7, o.signW ?? 3.2), [, , pw, ph] = art.regions[o.sign]; out.box(sw + .12, sw * ph / pw + .12, .05, door.x * .3, 3.25, .08, DARK); out.card(o.sign, sw, sw * ph / pw, door.x * .3, 3.25, .115, 0, 0, 'screen'); }
    if (o.awning) { out.box(half * 2 - .2, .05, 1, 0, 2.86, .52, o.awning, 0, 0, .3); out.box(half * 2 - .2, .2, .03, 0, 2.6, 1, o.awning); }
    return v;
  }
  // a counter along the back with shelves of bottles, whoever serves behind it, and the place to order
  function counter(v, id, { x = 0, w = 2.6, menu, title, colour = WOOD_D, top = WOOD, taps = 0, shelves = true, role = 'clerk' }) {
    const P = PLACES[id], z = -P.depth + 1.15, b = v.b;
    b.box(w, 1.02, .55, x, .51, z, colour); for (let u = x - w / 2 + .3; u < x + w / 2 - .1; u += .6) b.box(.44, .7, .02, u, .54, z + .29, top);
    b.box(w + .1, .06, .7, x, 1.05, z + .03, top); b.cyl(.022, .022, w, x, .2, z + .38, STEEL, 8, Math.PI / 2); v.block(x, z, w + .1, .7, 1.08);
    for (let i = 0; i < taps; i++) { const u = x - taps * .11 + i * .22; b.box(.05, .3, .05, u, 1.23, z, STEEL); b.box(.07, .11, .07, u, 1.43, z, ['#1c1c1e', '#8a1a20', '#2f5a34', '#c99a3a'][i % 4]); }
    for (let i = 0; i < 6; i++) b.cyl(.03, .036, .11, x - w / 2 + .3 + i * (w - .6) / 5, 1.135, z + .18, ['#e8743a', '#c9e0ea', '#8a1a20', '#e8b23a'][i % 4], 8);
    if (shelves) { let n = 11; const inks = ['#2f5a34', '#6a3a1a', '#d8d0bc', '#8a1a20', '#c99a3a', '#1f3a5a', '#3a1a12', '#e8e4da'];
      b.box(w, 1.5, .04, x, 1.75, -P.depth + .03, WOOD_D); for (const y of [1.2, 1.65, 2.1]) { b.box(w, .04, .22, x, y, -P.depth + .14, WOOD); for (let u = x - w / 2 + .08; u < x + w / 2 - .1; u += .11) { n = (n * 37 + 17) % 101; const t = .16 + n % 5 * .018; b.cyl(.036, .036, t, u, y + .02 + t / 2, -P.depth + .14, inks[n % 8], 7); b.cyl(.012, .018, .1, u, y + .07 + t, -P.depth + .14, inks[n % 8], 6); u += .03; } } }
    v.person(x, z - .7, 0, { role }); v.service(x, z + .85, { r: 1.5, title, menu });
  }
  // tables with chairs: [x, z, people on the two sides]
  function tables(v, venueSit, spots, { colour = WOOD, legs = WOOD_D, chair = colour, round = false, outside = false, w = .65 } = {}) {
    for (const [x, z, people = [0, 0]] of spots) { v.table(x, z, w, w, { colour, legs, pedestal: true, round, outside });
      for (const [i, s] of [-1, 1].entries()) v.chair(x + s * (w / 2 + .3), z, -s * Math.PI / 2, { colour: chair, legs, seatVenue: venueSit, table: { x: x + s * .16, z }, person: people[i] ? 'guest' : null, outside }); }
  }
  const seatsFor = (name, menu) => ctx.sit?.venue({ name, menu }) ?? null;
  const lamps = (v, spots, shade, y = v.H) => { for (const [x, z] of spots) { v.b.box(.012, .5, .012, x, y - .25, z, DARK); v.b.cyl(.16, .06, .14, x, y - .55, z, shade, 12); v.b.glow(.09, .05, .09, x, y - .64, z, '#ffd28a'); } };
  const done = v => { const api = v.done(); updates.push(api.update); return api; };

  // ================================================================ Gelateria delle Moline, 13b
  { const MENU = [['Cono crema e nocciola', 2.8, gelatoId(true, [14, 16])], ['Cono pistacchio e stracciatella', 3, gelatoId(true, [15, 18])], ['Coppetta cioccolato e tiramisù', 3, gelatoId(false, [17, 19])], ['Coppetta limone e fragola', 2.8, gelatoId(false, [22, 21])], ['Acqua', 1, 'acqua'], ['Caffè', 1.3, 'caffe']];
    const v = place('gelateria', { name: 'Gelateria delle Mulinette', sub: 'Via delle Moline 13b', plaster: '#e3a23f', frame: '#2b3038', sign: 'gelateria', signW: 2.6, awning: '#7d1f1c', walls: '#f3e6c8', floor: ['#cbb89a', '#d6c5a8'], ceiling: '#f4efe2', open: night(9, 1), lamp: .42 });
    counter(v, 'gelateria', { w: 3.2, menu: MENU, title: 'Gelateria delle Mulinette · al banco', colour: '#efe9da', top: '#c9ccd0', shelves: false });
    const P = PLACES.gelateria, z = -P.depth + 1.15; v.b.glass(3.2, .36, .5, 0, 1.28, z); FL.forEach((c, i) => { const x = -1.35 + (i % 6) * .54, zz = z - .12 + Math.floor(i / 6) * .22; v.b.box(.44, .07, .2, x, 1.12, zz, STEEL); v.b.ball(.085, x - .09, 1.16, zz, c); v.b.ball(.095, x + .08, 1.17, zz, c); });
    v.b.card('gusti', 1.1, 1.38, 0, 2.2, -P.depth + .04);
    tables(v, seatsFor('Gelateria delle Mulinette', MENU), [[-1.65, .75], [1.65, .75, [1, 0]]], { colour: STEEL, legs: '#8a8d92', round: true, outside: true, w: .5 });
    v.person(.6, -1.5, Math.PI, { role: 'customer' }); ctx.moline ||= {}; ctx.moline.gelateria = done(v); }

  // ================================================================ Bottega Moline, 20c: leaf wallpaper, a netted counter lit from behind, brass tables and velvet stools
  { const MENU = [['Negroni', 8, 'negroni'], ['Spritz', 6, 'spritz'], ['Gin tonic', 8, 'gintonic'], ['Vino della casa', 5, 'vino'], ['Tagliere', 9, 'tagliere'], ['Acqua', 1.5, 'acqua']];
    const v = place('bottega', { name: 'Bottega Molinella', sub: 'Via delle Moline 20c', plaster: '#d9795a', frame: '#1f3a33', sign: 'bottega', walls: '#24382c', floor: ['#4a3424', '#543a28'], ceiling: '#6e6248', open: night(17, 3), lamp: .28 });
    const P = PLACES.bottega, b = v.b, D = P.depth, X = P.half;
    counter(v, 'bottega', { x: -.7, w: 3, menu: MENU, title: 'Bottega Molinella · al banco', colour: '#17181a', top: '#b89a5a', taps: 2 });
    b.card('net', 2.9, .9, -.7, .52, -D + 1.445); for (const y of [1.22, 1.67, 2.12]) b.glow(2.9, .018, .02, -.7, y, -D + .27, '#fff0c8'); b.box(1.5, .5, .03, -.7, 2.68, -D + .06, '#b89a5a'); b.box(1.4, .42, .03, -.7, 2.68, -D + .08, '#7a8a90');
    for (const s of [-1, 1]) for (let z = -1.2; z > -D + .8; z -= 1.5) b.card('leaves', 1.5, 2.3, s * (X - .03), 1.5, z, -s * Math.PI / 2);
    b.card('leaves', 1.3, 2.3, X - .7, 1.5, -D + .04);
    const s = seatsFor('Bottega Molinella', MENU);
    for (const [x, z, who] of [[1.7, -1.3, [1, 1]], [1.7, -3, [0, 1]], [-1.7, -1.5, [1, 0]]]) { v.table(x, z, .55, .55, { colour: '#b89a5a', legs: '#17181a', pedestal: true, h: 1.02 });
      for (const [i, k] of [-1, 1].entries()) v.chair(x + k * .55, z, -k * Math.PI / 2, { colour: i ? '#2f4a6e' : '#d99a94', legs: '#17181a', stool: true, h: .66, seatVenue: s, table: { x: x + k * .14, z }, person: who[i] ? 'guest' : null });
      b.cyl(.014, .014, .22, x, 1.14, z, '#b89a5a', 8); b.glow(.11, .05, .11, x, 1.28, z, '#fff0c8'); }
    for (const [x, z] of [[-1.5, -D + 1.6], [-.5, -D + 1.6], [.4, -D + 1.6], [1.7, -2.1]]) { b.box(.01, P.H - 2.5, .01, x, (P.H + 2.5) / 2, z, DARK); b.cyl(.06, .2, .2, x, 2.42, z, '#141416', 14); b.glow(.2, .015, .2, x, 2.31, z, '#ffcf70'); }
    tables(v, s, [[-1.85, .7, [1, 1]], [1.85, .7, [0, 1]]], { colour: '#b89a5a', legs: '#17181a', chair: '#2f4a6e', outside: true, round: true, w: .5 });
    v.person(-1.4, -3.6, Math.PI, { role: 'customer' }); ctx.moline.bottega = done(v); }

  // ================================================================ Vecchia Orsa, 10: the brewpub
  { const MENU = [['Birra artigianale', 5, 'birra'], ['Birra media', 4.5, 'birramedia'], ['Piadina', 7, 'piadina'], ['Tagliere', 10, 'tagliere'], ['Patatine', 4, 'patatine'], ['Spritz', 5, 'spritz'], ['Bibita', 3, 'bibita']];
    const v = place('orsa', { name: 'Vetusta Orsa', sub: 'Via delle Moline 10 · birreria', plaster: '#e79a52', frame: DARK, sign: 'orsa', signW: 2.8, walls: '#a8332a', floor: ['#6e5a42', '#7a6449'], ceiling: '#d9a530', open: h => h >= 12 && h < 24, doorX: -1.6, lamp: .34 });
    counter(v, 'orsa', { x: .7, w: 4, menu: MENU, title: 'Vetusta Orsa · alla spina', taps: 6 });
    const P = PLACES.orsa; v.b.card('taps', 1.05, 1.31, -2.5, 1.95, -P.depth + .04); v.b.box(3.4 * 2 - .02, .9, .03, 0, 2.95, -P.depth + .05, '#d9a530');
    for (let i = 0; i < 3; i++) { v.b.card('art', 3.6, .56, -3.37, 1.45 + i * .6, -3, Math.PI / 2); v.b.card('art2', 3.6, .56, 3.37, 1.45 + i * .6, -2.7, -Math.PI / 2); }
    const s = seatsFor('Vetusta Orsa', MENU); tables(v, s, [[-2.3, -2.2, [1, 1]], [-2.3, -4, [0, 1]], [2.35, -1.5, [1, 0]], [2.35, -3.4, [1, 1]]]);
    tables(v, s, [[.5, .75, [1, 0]], [1.75, .9, [1, 1]], [2.9, .75, [0, 1]]], { colour: '#3a3a3c', legs: DARK, outside: true, w: .55 });
    for (const x of [.6, 2.5]) { const d = v.lie(x, 1.05); v.o.cyl(.02, .02, 2.3 - d, x, 1.15 + d / 2, 1.05, STEEL); v.o.cyl(.85, .06, .26, x, 2.4, 1.05, '#efece4', 10); }
    v.o.card('sociale', 1.3, .264, 2.1, 2.75, .1); lamps(v, [[-2.3, -2.2], [-2.3, -4], [2.35, -2.4], [.7, -6.2]], DARK);
    v.person(.2, -5.1, Math.PI, { role: 'customer' }); v.person(1.3, -5, Math.PI - .4, { role: 'customer' }); ctx.moline.orsa = done(v); }

  // ================================================================ Bounty pub, 6a: orange front, two wine-red awnings, panelling, beams, the match on
  { const MENU = [...DRINKS.slice(0, 5), ['Hamburger', 9, 'hamburger'], ['Pizza margherita', 8, 'pizzaintera'], ['Patatine', 4, 'patatine']];
    const v = place('bounty', { name: 'Bounce Pub', sub: 'Via delle Moline 6a', plaster: '#dd9446', frame: '#3a2012', walls: '#27452f', floor: ['#2e1c10', '#362214'], ceiling: '#c9b98f', open: night(11.5, 3.5), lamp: .26 });
    const P = PLACES.bounty, b = v.b, o = v.o, D = P.depth, X = P.half, WD = '#3a2012';
    for (const [x, w, label] of [[-1.55, 4.5, 'pubA'], [2.4, 2.8, 'pubB']]) { o.box(w, .05, 1.05, x, 3, .54, '#7d2233', 0, 0, .32); o.box(w, .34, .03, x, 2.68, 1.04, '#7d2233'); o.card(label, Math.min(2, w - .3), .3, x, 2.68, 1.062); }
    for (let x = -X + .15; x < X; x += .42) o.glow(.04, .06, .04, x, 2.4 - .05 * Math.abs(Math.sin(x * 2.3)), 1.02, '#ffd77a');
    for (const s of [-1, 1]) { o.box(.25, .5, .04, s * .91, 1.6, .09, WD); o.card('menu', .21, .27, s * .91, 1.6, .115); o.glow(.08, .14, .07, s * .91, 2.2, .13, '#ffcf80'); }      // on the piers between door and windows
    counter(v, 'bounty', { x: -1.5, w: 3.6, menu: MENU, title: 'Bounce Pub · al banco', colour: WD, top: '#6a4022' });
    { const z = -D + 1.15; for (const u of [-.55, .55]) b.cyl(.035, .035, .55, -1.5 + u, 1.35, z, '#d9a53a', 10); b.cyl(.05, .05, 1.25, -1.5, 1.62, z, '#d9a53a', 12, Math.PI / 2);
      for (let i = 0; i < 6; i++) { const u = -2 + i * .2; b.box(.035, .16, .035, u, 1.76, z, '#17181a'); b.glow(.13, .13, .03, u, 1.62, z + .08, ['#f4f4f4', '#d83a2c', '#2a5aa8', '#e8c23a', '#2f7a44', '#f4f4f4'][i]); } }
    for (const s of [-1, 1]) { b.box(.05, 1.25, D - .4, s * (X - .03), .62, -D / 2 - .1, WD); b.box(.09, .07, D - .4, s * (X - .05), 1.28, -D / 2 - .1, '#6a4022'); for (let z = -.8; z > -D + .5; z -= .8) b.box(.03, .9, .55, s * (X - .065), .66, z, '#4a2a16'); }
    for (let z = -1.1; z > -D + .4; z -= 1.35) b.box(X * 2 - .1, .2, .22, 0, P.H - .1, z, '#2a180c'); b.box(.22, .24, D - .4, .9, P.H - .12, -D / 2, '#2a180c');
    for (const [x, z, ry] of [[2.2, -D + .09, 0], [X - .09, -3.4, -Math.PI / 2]]) { b.at(x, z, ry, () => { b.box(1.28, .76, .05, 0, 0, 0, '#0c0c0e'); b.card('match', 1.2, .68, 0, 0, .03, 0, 0, 'screen'); }, 2.35); }
    b.box(.05, .09, D - 2.6, .9, 1.02, -D / 2 - .2, '#6a4022'); for (let z = -1.5; z > -D + 1.2; z -= .5) b.box(.07, 1.0, .07, .9, .5, z, WD); v.block(.9, -D / 2 - .2, .1, D - 2.6, 1.05);
    const s = seatsFor('Bounce Pub', MENU); tables(v, s, [[2.4, -1.5, [1, 1]], [2.4, -3.4, [0, 1]], [2.4, -5.3, [1, 0]], [-1.8, -2.2, [1, 1]], [-1.8, -4.2]], { colour: '#4a2814', legs: '#1d1009', chair: '#5a2a18', w: .7 });
    tables(v, s, [[-2.9, .75, [1, 1]], [-1.6, .9, [0, 1]], [1.5, .9, [1, 0]], [2.9, .75, [1, 1]]], { colour: '#3a2416', legs: DARK, chair: '#24262a', outside: true, w: .55 });
    b.card('art', 3.6, .56, -X + .09, 1.95, -3, Math.PI / 2); lamps(v, [[2.4, -2.4], [2.4, -5], [-1.8, -3.2], [-1.5, -6.6]], '#c99a3a', P.H - .2); ctx.moline.bounty = done(v); }

  // ================================================================ Le Moline, 2f: brick, dark beams, the iron gallery hung with plants
  { const MENU = [['Tagliere', 12, 'tagliere'], ['Panino con mortadella', 5, 'panino'], ['Piadina', 7, 'piadina'], ['Vino della casa', 4, 'vino'], ['Birra media', 4, 'birramedia'], ['Acqua', 1.5, 'acqua'], ['Caffè', 1.3, 'caffe']];
    const v = place('lemoline', { name: 'Le Molinare Osteria', sub: 'Via delle Moline 2f', plaster: '#e0b463', frame: '#1c1a1a', sign: 'lemoline', awning: '#d8654a', walls: '#ecd9a6', floor: ['#8c5a34', '#96633a'], ceiling: '#4a3222', open: h => h >= 12 && h < 23.5, lamp: .34 });
    const P = PLACES.lemoline, b = v.b, o = v.o, D = P.depth, X = P.half;
    counter(v, 'lemoline', { x: -2.2, w: 2.6, menu: MENU, title: 'Le Molinare · al banco', colour: '#2a1c12' });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) b.card('brick', 1.3, 1.17, -.7 + i * 1.3, .59 + j * 1.17, -D + .035);
    for (let z = -.9; z > -D + .3; z -= 1.1) b.box(X * 2 - .1, .2, .18, 0, P.H - .1, z, '#2a1a10');
    // the gallery, over head height: deck, iron railing, what hangs from it
    const G = 2.45, front = -D + 1.9;
    b.box(X * 2 - .1, .14, 1.85, 0, G, -D + .95, '#2a2422'); b.box(X * 2 - .1, .2, .1, 0, G - .02, front, '#1a1a1c'); b.box(X * 2 - .1, .06, .06, 0, G + .98, front, '#1a1a1c');
    for (let x = -X + .15; x < X; x += .22) b.box(.022, .92, .022, x, G + .5, front, '#1a1a1c');
    for (const x of [-X + .9, -.9, .9, X - .9]) { b.box(.012, .34, .012, x, G - .26, front + .04, DARK); b.cyl(.09, .06, .12, x, G - .48, front + .04, '#b56a3a', 10); for (let i = 0; i < 6; i++) b.ball(.07, x + Math.cos(i) * .09, G - .42 - (i % 3) * .07, front + .04 + Math.sin(i) * .09, i % 2 ? '#4a7a34' : '#5f9040'); }
    for (const x of [-1.6, 1.4]) { b.box(.75, .05, .6, x, G + .72, -D + .9, '#a87a48'); b.box(.06, .65, .06, x, G + .38, -D + .9, DARK); for (const k of [-1, 1]) { b.box(.4, .05, .4, x + k * .65, G + .5, -D + .9, '#ece8de'); b.box(.05, .5, .4, x + k * .84, G + .75, -D + .9, '#ece8de'); } }
    b.card('proverb', 2.6, .68, 0, 3.15, -.37, Math.PI); b.card('menu', .85, 1.06, 1.9, 1.55, -D + .07);
    const s = seatsFor('Le Molinare Osteria', MENU), spots = [[-2.4, -1.4, [1, 1]], [1.6, -1.4, [0, 1]], [1.8, -3.4, [1, 1]], [3, -4.8, [1, 0]]];
    tables(v, s, spots, { colour: '#b9874f', legs: DARK, chair: '#ece8de' });
    for (const [x, z] of spots) { for (const k of [-1, 1]) { b.box(.22, .004, .34, x + k * .17, .765, z, '#d9bd86'); b.box(.09, .012, .09, x + k * .17, .772, z + .2, '#8e1f2a'); } b.cyl(.035, .045, .24, x, .88, z - .18, '#2f5a34', 8); }
    tables(v, s, [[-3.3, .75, [1, 1]], [-1.9, .9, [1, 0]], [1.7, .9, [0, 1]], [3.2, .75, [1, 1]]], { colour: '#e9e2cc', legs: DARK, chair: '#4a4c50', outside: true, w: .6 });
    for (let x = -X + .2; x < X; x += .5) { const y = 2.5 - .12 * Math.abs(Math.sin(x * 1.6)); o.box(.008, .1, .008, x, y + .06, 1.04, DARK); o.glow(.055, .075, .055, x, y - .02, 1.04, '#ffe2a0'); }
    b.card('art', 3.6, .56, -X + .03, 1.6, -2.4, Math.PI / 2); b.card('art2', 3.6, .56, X - .03, 1.6, -2.4, -Math.PI / 2); lamps(v, [[-2.4, -1.4], [1.7, -2.4]], '#1a1a1c', P.H - .2); ctx.moline.lemoline = done(v); }

  // ================================================================ Bomboclat: a hatch of a place, the counter full of jars, griddles for the crêpes
  { const MENU = [['Bombolone alla crema', 3.5, 'cornetto'], ['Bombolone alla nutella', 4, 'cornetto'], ['Cioccolata calda', 3, 'cioccolata'], ['Bibita', 2.5, 'bibita'], ['Acqua', 1, 'acqua'], ['Caffè', 1.3, 'caffe']];
    const v = place('bombo', { name: 'Bomboclat', sub: 'Via delle Moline · crêpes e bomboloni', plaster: '#8e4a5e', frame: '#d9c9cc', sign: 'bombo', signW: 3, walls: '#f1e7d6', floor: ['#c9bfae', '#d5ccbc'], ceiling: '#efe8da', open: night(11, 2), lamp: .44, doorX: 1, doorW: 1.2, windows: [[-1.45, .05, 1.0, 2.6]] });
    const P = PLACES.bombo, b = v.b, D = P.depth;
    counter(v, 'bombo', { x: -.5, w: 2.1, menu: MENU, title: 'Bomboclat · al banco', colour: '#7a2440', top: '#c9ccd0', shelves: false });
    const z = -D + 1.15; b.glass(2.1, .34, .5, -.5, 1.26, z);
    for (let i = 0; i < 9; i++) b.cyl(.06, .06, .17, -1.45 + i * .23, 1.17, z + .14, ['#4a2716', '#9cae55', '#e8475a', '#f1dc9a', '#f7f0e0'][i % 5], 10);
    for (let i = 0; i < 6; i++) { b.ball(.085, -1.35 + i * .2, 1.15, z - .1, '#c8862e'); b.ball(.03, -1.35 + i * .2, 1.23, z - .1, '#f7f0e0'); }
    for (const x of [.15, .45]) { b.cyl(.14, .14, .07, x, 1.12, z, '#141416', 16); b.cyl(.11, .11, .008, x, 1.16, z, '#d9a95a', 16); }
    b.box(.55, 1.7, .4, 1.3, .85, -D + .24, '#b8261f'); b.box(.45, 1.3, .02, 1.3, .95, -D + .45, '#20262a'); v.block(1.3, -D + .24, .55, .4, 1.7);
    for (const y of [1.3, 1.8, 2.3]) { b.box(1.9, .04, .24, -.55, y, -D + .14, STEEL); for (let x = -1.4; x < .4; x += .2) b.cyl(.06, .06, .2, x, y + .12, -D + .14, ['#c99a3a', '#6a3a1a', '#d8d0bc', '#8a1a20'][Math.round(x * 10 + y * 10) & 3], 8); }
    b.card('bombe', .8, 1, P.half - .03, 1.75, -2, -Math.PI / 2);
    const s = seatsFor('Bomboclat', MENU); tables(v, s, [[-1, .8, [1, 1]]], { colour: '#e9e2cc', legs: STEEL, chair: '#7a2440', outside: true, w: .5, round: true });
    v.person(.2, -1.7, Math.PI, { role: 'customer' }); ctx.moline.bombo = done(v); }

  // ================================================================ Lebanon Snack: stone cladding, red boards with the dishes, the grill behind
  { const MENU = [['Panino con falafel', 5, 'panino'], ['Piadina con shawarma', 6, 'piadina'], ['Tagliere di meze', 10, 'tagliere'], ['Patatine', 3.5, 'patatine'], ['Bibita', 2.5, 'bibita'], ['Acqua', 1, 'acqua']];
    const v = place('lebanon', { name: 'Lebanon Snack', sub: 'Via delle Moline · cucina libanese', plaster: '#d98a74', frame: '#b72a22', sign: 'lebanon', signW: 2.8, walls: '#e9dcc4', floor: ['#8a7a66', '#96866f'], ceiling: '#eee6d4', open: night(11, 2), lamp: .46, doorX: .9, doorW: 1.2, windows: [[-1.35, -.05, .9, 2.6]] });
    const P = PLACES.lebanon, b = v.b, D = P.depth, X = P.half;
    counter(v, 'lebanon', { x: -.45, w: 2, menu: MENU, title: 'Lebanon Snack · al banco', colour: '#b72a22', top: '#c9ccd0', shelves: false });
    const z = -D + 1.15; b.glass(2, .36, .5, -.45, 1.27, z);
    for (let i = 0; i < 6; i++) { b.box(.28, .06, .34, -1.25 + i * .32, 1.11, z - .04, STEEL); for (let k = 0; k < 5; k++) b.ball(.055, -1.3 + i * .32 + (k % 3) * .06, 1.16, z - .1 + k * .035, ['#8a5a20', '#4f7a2a', '#c0362c', '#e8d29a', '#c98a2a', '#f1ead4'][i]); }
    b.box(.14, .2, .14, .4, 1.18, z + .2, '#c0281e');
    b.box(1.3, .9, .5, -.6, .45, -D + .27, STEEL); b.glow(.9, .03, .2, -.6, .92, -D + .3, '#ff6a2a'); b.box(1.5, .3, .6, -.6, 2.25, -D + .32, '#9a9ca0'); b.cyl(.14, .1, .7, .55, 1.45, -D + .25, '#8a4a22', 12); b.cyl(.012, .012, 1, .55, 1.45, -D + .25, STEEL, 6);
    for (let i = 0; i < 2; i++) b.card('stone', 2.2, 2.3, -X + .03, 1.45, -1.2 - i * 2.2, Math.PI / 2);
    b.card('photos', 1, 1.25, X - .03, 1.75, -2, -Math.PI / 2); b.card('photos', .75, .94, .85, 1.9, -D + .04);
    const s = seatsFor('Lebanon Snack', MENU); v.table(-X + .35, -1.9, .4, 1.3, { colour: '#a87a48', legs: DARK, h: 1.05 }); for (const zz of [-1.5, -2.3]) v.chair(-X + .85, zz, -Math.PI / 2, { colour: '#b72a22', legs: DARK, stool: true, h: .66, seatVenue: s, table: { x: -X + .45, z: zz }, person: zz > -2 ? 'guest' : null });
    tables(v, s, [[-.8, .8, [1, 0]]], { colour: '#b72a22', legs: DARK, chair: '#24262a', outside: true, w: .5 });
    v.person(.4, -1.6, Math.PI, { role: 'customer' }); ctx.moline.lebanon = done(v); }

  // ================================================================ Le Stanze: the Bentivoglio chapel, via del Borgo di San Pietro 1a
  { const MENU = [...DRINKS.slice(2, 6), ['Tagliere', 12, 'tagliere'], ['Trancio di margherita', 5, 'pizza'], ['Caffè', 1.5, 'caffe'], ['Acqua', 1.5, 'acqua']];
    const v = place('stanze', { name: 'Le Stanzette', sub: 'Via del Borgo di San Pietro 1a', plaster: '#a9765a', frame: '#2a1d14', sign: 'stanze', signW: 3, walls: '#c9a878', floor: ['#8a4a30', '#934f33', '#7f4229'], ceiling: null, open: night(12, 1.5), lamp: .3, doorW: 1.5,
      windows: [[-3.8, -2, .8, 3.0], [2, 3.8, .8, 3.0]] });
    const P = PLACES.stanze, X = P.half, D = P.depth, H = P.H, b = v.b, S = 3.4, R = 2.2;      // S: springing of the barrel vault, R: its rise
    // the barrel vault with its coffers, running from the door to the back
    const N = 12, at = i => { const t = Math.PI * i / N; return [-Math.cos(t) * X, S + Math.sin(t) * R]; };
    for (let i = 0; i < N; i++) { const [x0, y0] = at(i), [x1, y1] = at(i + 1), w = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), x = (x0 + x1) / 2, y = (y0 + y1) / 2;
      for (let z = -.3; z > -D + .1; z -= 1.3) { const d = Math.min(1.3, z + D); b.at(x, z - d / 2, 0, () => { b.box(w + .02, .06, d + .01, 0, 0, 0, '#8d6c46', 0, a); b.card('coffer', w - .1, d - .1, Math.sin(a) * .035, -Math.cos(a) * .035, 0, 0, Math.PI / 2, 'screen'); }, y); } }
    // the two half moons closing it, the walls up to the springing with their painted panels, cornice
    for (const z of [-.32, -D + .03]) for (let i = 0; i < 24; i++) { const x = -X + X * 2 * (i + .5) / 24, h = Math.sqrt(Math.max(0, 1 - (x / X) ** 2)) * R; b.box(X / 12 + .01, H - S + .1, .05, x, (S + H) / 2, z + (z < -1 ? -.03 : .03), '#b99a74'); }
    for (const s of [-1, 1]) { b.box(.18, .2, D - .3, s * (X - .1), S - .05, -D / 2 - .15, '#d9c29a'); for (let z = -1.5; z > -D + 1; z -= 2.2) b.card('paint', 1.8, 2.25, s * (X - .02), 2.15, z, -s * Math.PI / 2); }
    for (const x of [-X + 1, X - 1]) b.card('paint', 1.7, 2.15, x, 2.2, -D + .04);
    // the doorway to the next rooms: jambs, pediment, the bust in its medallion
    { const z = -D + .08; b.box(1.5, 2.6, .04, 0, 1.3, z, '#2b2018'); b.glow(.5, 1.5, .02, 0, 1.0, z + .03, '#e9d4a8'); for (const s of [-1, 1]) b.box(.22, 2.75, .12, s * .87, 1.37, z + .05, STONE); b.box(2.1, .22, .16, 0, 2.85, z + .07, STONE);
      for (const s of [-1, 1]) b.box(1.1, .12, .14, s * .5, 3.2, z + .06, STONE, 0, -s * .36); b.shape(new THREE.TorusGeometry(.36, .07, 8, 24), 0, 3.55, z + .1, '#d9c29a'); b.shape(new THREE.CircleGeometry(.34, 24), 0, 3.55, z + .06, '#8a6c4a'); b.ball(.14, 0, 3.62, z + .14, '#e4d5b4'); b.box(.3, .2, .1, 0, 3.4, z + .13, '#e4d5b4'); }
    // the chandelier
    { const z = -D / 2; b.box(.02, H - 4.3, .02, 0, (H + 4.3) / 2, z, '#8a7a50'); b.ball(.14, 0, 4.25, z, '#c9a84e');
      for (const [r, y, n] of [[.62, 3.85, 10], [.34, 4.2, 6]]) { b.shape(new THREE.TorusGeometry(r, .025, 6, 30), 0, y, z, '#c9a84e', 0, 'solid', Math.PI / 2); for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = Math.cos(a) * r, zz = z + Math.sin(a) * r; b.glow(.045, .12, .045, x, y + .11, zz, '#fff0c4'); b.ball(.035, x, y - .12, zz, '#e8f2f8'); b.ball(.022, x * .94, y - .22, z + Math.sin(a) * r * .94, '#e8f2f8'); } } }
    // the dark curved counter on the left, bottles behind; the antique cupboard on the right
    { const cx = -X + 1.3; b.box(.6, 1.05, 3, cx, .52, -4.2, '#2a1c14'); b.cyl(.3, .3, 1.05, cx, .52, -2.7, '#2a1c14', 14); b.box(.75, .07, 3.1, cx, 1.08, -4.2, '#4a2f1e'); b.cyl(.38, .38, .07, cx, 1.08, -2.7, '#4a2f1e', 14); v.block(cx, -4.05, .75, 3.4, 1.1);
      let n = 5; b.box(.04, 1.6, 2.8, -X + .06, 1.6, -4.2, WOOD_D); for (const y of [1.1, 1.55, 2]) { b.box(.24, .04, 2.8, -X + .16, y, -4.2, WOOD); for (let z = -5.5; z < -2.9; z += .12) { n = (n * 37 + 17) % 101; b.cyl(.034, .034, .2 + n % 5 * .025, -X + .16, y + .13, z, ['#2f5a34', '#6a3a1a', '#d8d0bc', '#8a1a20', '#c99a3a', '#1f3a5a'][n % 6], 7); } }
      v.person(-X + .55, -4.2, Math.PI / 2, { role: 'clerk' }); v.service(cx + .95, -4, { r: 1.6, title: 'Le Stanzette · al banco', menu: MENU });
      b.box(.45, 2.1, 1.5, X - .25, 1.05, -5.6, '#4a2416'); for (const z of [-5.95, -5.25]) b.glass(.02, 1.2, .6, X - .5, 1.35, z); b.box(.55, .12, 1.65, X - .26, 2.14, -5.6, WOOD_D); v.block(X - .25, -5.6, .5, 1.6, 2.1); }
    const s = seatsFor('Le Stanzette', MENU); tables(v, s, [[1.7, -1.6, [1, 1]], [2.9, -3.2, [0, 1]], [1.5, -4.4, [1, 0]], [-.6, -6.2], [1.6, -6.4, [1, 1]], [-1.9, -1.5]], { colour: '#2c2420', legs: DARK, chair: '#ece8de' });
    tables(v, s, [[-3, .8, [1, 1]], [2.9, .8, [1, 0]]], { colour: '#2c2420', legs: DARK, chair: '#ece8de', outside: true, w: .55 });
    for (const [a, c] of [[-3.8, -2], [2, 3.8]]) for (const x of [a - .1, c + .1]) b.box(.22, 2.6, .08, x, 1.9, -.45, '#e9ddc4');      // the pale curtains
    ctx.moline.stanze = done(v); }

  // ================================================================ Teatro delle Moline, 1/b: forty seats, and something on
  { const v = place('teatro', { name: 'Teatro delle Macine', sub: 'Via delle Moline 1/b', plaster: '#8f6a54', brick: true, frame: '#4a2e1c', walls: '#161214', floor: ['#2a2226', '#241d20'], ceiling: '#0f0c0e', open: h => h >= 17 && h < 24, lamp: .16, windows: [] });
    const P = PLACES.teatro, D = P.depth, X = P.half, b = v.b, s = seatsFor('Teatro delle Macine', [['Acqua', 1, 'acqua']]);
    // the red banner over the door, cut in battlements, and the two notice cases
    v.o.card('banner', 1.6, 1.07, 0, 3.45, .1); for (let i = 0; i < 5; i++) v.o.box(.19, .2, .03, -.66 + i * .33, 2.82, .1, '#c4342c');
    for (const x of [-1.25, 1.25]) { v.o.box(.6, .85, .06, x, 1.6, .09, '#2a1a10'); v.o.card('show', .5, .72, x, 1.6, .125); }
    b.box(X * 2 - .2, .04, 2.6, 0, .03, -D + 1.4, '#5a3d28'); for (const x of [-X + .5, X - .5]) b.box(.8, 3.6, .1, x, 1.8, -D + .25, '#6e1418'); b.box(X * 2, .5, .12, 0, 3.9, -D + 2.5, '#6e1418');
    for (let x = -X + .5; x < X; x += .9) { b.box(.14, .16, .14, x, P.H - .14, -D + 3, DARK); b.glow(.09, .02, .09, x, P.H - .23, -D + 3, x < 0 ? '#ffd9a0' : '#a8c8ff'); }
    for (let r = 0; r < 4; r++) for (const x of [-2.6, -1.85, -1.1, 1.1, 1.85, 2.6]) v.chair(x, -1.5 - r * 1.05, Math.PI, { colour: '#7a1a20', legs: DARK, seatVenue: s });
    ctx.moline.teatro = done(v); }

  return dt => { for (const u of updates) u(dt); };
}
const FL = ['#f1dc9a', '#c08f55', '#9cae55', '#4a2716', '#f7efdc', '#e6cfa4', '#f8f2b4', '#e8475a', '#fbf7ee', '#8d1632', '#efe0c2', '#f7a624'];
