// Via delle Moline (piani/via-delle-moline.md): the ground floors with their real shops, shutters and doors, the brick
// house at the corner of Via Oberdan, the long brick side of Palazzo Bentivoglio, wall lanterns and bollards. Drawn after
// Street View and published photographs; lettering is ours, no logos, and every graffito is invented.
import * as THREE from 'three';
import { sheet } from '../lib/luoghi-kit.js';
import { builder, counterPanel } from '../lib/verdi-kit.js';
import { carveProps } from '../lib/indoor.js';
import { merge } from '../lib/merge.js';
import { wall } from '../lib/graffiti-styles.js';
import { face, taken, PLACES, FACES } from '../lib/moline-plan.js';
import { attachFacadeFaces } from '../lib/breach-geometry.js';
import { T } from '../lib/vehicles.js';

const SERIF = 'Palatino,"Book Antiqua",Georgia,serif', SANS = '"Gill Sans",Optima,Helvetica,sans-serif';
const STONE = '#cdbfa4', PLINTH = '#8d8a84', IRON = '#27241f', WOOD = '#5a3520', BRICK_RED = '#a45f45';

// ---------------------------------------------------------------- the sheet: signs, shutters, doors, brick
const sign = (label, bg, fg, font = SERIF, under) => [512, 100, bg, (g, w, h, text) => { g.strokeStyle = fg; g.globalAlpha = .5; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16); g.globalAlpha = 1;
  text(label, w / 2, under ? 38 : h / 2 + 2, under ? 46 : 54, fg, font); if (under) text(under, w / 2, 76, 26, fg, SANS, 500); }];
const slats = (g, w, h, base, dark) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 14) { g.fillStyle = dark; g.fillRect(0, y + 10, w, 3); g.fillStyle = '#ffffff22'; g.fillRect(0, y, w, 2); } };
// Graffiti cut from freely licensed photographs (CREDITS.md), in one picture with transparency: [x, y, w, h]
const PIECES = { blue: [412, 0, 480, 377], yellow: [898, 0, 443, 346], orange: [1347, 0, 480, 304], green: [0, 486, 480, 286], teal: [486, 486, 480, 255], lime: [972, 486, 398, 235], plum: [0, 778, 384, 218], ring: [390, 778, 258, 176] };
const photos = new Image(); photos.src = new URL('../textures/graffiti.webp', import.meta.url).href;
// [name, centre x, centre y, width] as shares of the card
const paste = (g, w, h, list) => { if (!photos.naturalWidth) return; for (const [name, cx, cy, cw] of list) { const [sx, sy, sw, sh] = PIECES[name]; let dw = cw * w, dh = dw * sh / sw; if (dh > h * .96) { dw *= h * .96 / dh; dh = h * .96; } g.drawImage(photos, sx, sy, sw, sh, Math.max(0, Math.min(w - dw, cx * w - dw / 2)), Math.max(0, Math.min(h - dh, cy * h - dh / 2)), dw, dh); } };
// a shutter as they are round here: old tags, then the pieces, with the slats still showing through the paint
const shutter = (base, dark, seed, o, list) => [384, 448, null, (g, w, h) => { slats(g, w, h, base, dark); wall(g, w, h, seed, { dense: .4, ...o }); paste(g, w, h, list);
  g.globalAlpha = .4; g.fillStyle = dark; for (let y = 10; y < h; y += 14) g.fillRect(0, y, w, 3); g.globalAlpha = 1; }];
const patch = (seed, o, list) => [640, 384, null, (g, w, h) => { wall(g, w, h, seed, { dense: .35, ...o }); paste(g, w, h, list); }];
const brick = (g, w, h) => { g.fillStyle = '#b39a85'; g.fillRect(0, 0, w, h); let n = 5; for (let r = 0; r < 22; r++) for (let c = -1; c < 8; c++) { n = (n * 37 + 11) % 101;
  g.fillStyle = ['#a45f45', '#98563f', '#ae6a4c', '#8c5240', '#b37458', '#9d6650'][n % 6]; g.fillRect(c * 37 + (r % 2) * 18 + 1, r * 11.7 + 1, 35, 9.6); if (n % 13 === 0) { g.fillStyle = '#6a4436aa'; g.fillRect(c * 37 + (r % 2) * 18 + 4, r * 11.7 + 2, 26, 7); } } };
// what is seen through a shop window: bottles, crates of fruit, hanging clothes, or a few things well spaced
const goods = (seed, kind) => [256, 256, '#241d19', (g, w, h) => { let n = seed; const R = () => (n = (n * 75 + 74) % 65537) / 65537, hsl = (a, s, l) => `hsl(${a},${s}%,${l}%)`;
  g.fillStyle = hsl(30, 20, 20); g.fillRect(0, 0, w, h);
  if (kind === 'bottles') for (let y = 60; y < h; y += 62) { g.fillStyle = '#7a5434'; g.fillRect(6, y, w - 12, 5); for (let x = 18; x < w - 16; x += 19 + R() * 6) { const t = 30 + R() * 14; g.fillStyle = hsl([110, 20, 45, 350][R() * 4 | 0], 45, 24 + R() * 30); g.fillRect(x, y - t, 11, t); g.fillRect(x + 3.5, y - t - 10, 4, 10); g.fillStyle = '#e8ddc4'; g.fillRect(x + 1, y - t * .6, 9, 9); } }
  else if (kind === 'crates') for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const x = 10 + c * 80, y = 96 + r * 52, hue = [8, 36, 95, 52, 320][(r * 3 + c + seed) % 5]; g.fillStyle = '#9a7248'; g.fillRect(x, y + 20, 74, 28); g.fillStyle = '#6a4c30'; g.fillRect(x, y + 32, 74, 3); for (let i = 0; i < 16; i++) { g.fillStyle = hsl(hue, 70, 36 + R() * 24); g.beginPath(); g.arc(x + 9 + R() * 56, y + 10 + R() * 12, 7 + R() * 3, 0, 7); g.fill(); } }
  else if (kind === 'clothes') { g.fillStyle = '#d8d0c0'; g.fillRect(6, 34, w - 12, 4); for (let x = 30; x < w - 20; x += 44) { g.fillStyle = hsl(R() * 360, 30 + R() * 25, 35 + R() * 30); g.beginPath(); g.moveTo(x - 8, 46); g.lineTo(x + 8, 46); g.lineTo(x + 20, 66); g.lineTo(x + 13, 74); g.lineTo(x + 17, 160 + R() * 50); g.lineTo(x - 17, 160 + R() * 50); g.lineTo(x - 13, 74); g.lineTo(x - 20, 66); g.fill(); g.strokeStyle = '#aaa'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 36); g.lineTo(x, 46); g.stroke(); } }
  else { g.fillStyle = '#ffe9b022'; g.fillRect(0, 0, w, 90); for (const y of [118, 204]) { g.fillStyle = '#c9b48c'; g.fillRect(20, y, w - 40, 6); for (let x = 30; x < w - 60; x += 52 + R() * 20) { const t = 22 + R() * 46, bw = 24 + R() * 20; g.fillStyle = hsl(R() * 360, 35, 40 + R() * 30); g.beginPath(); if (R() < .5) g.ellipse(x + bw / 2, y - t / 2, bw / 2, t / 2, 0, 0, 7); else g.rect(x, y - t, bw, t); g.fill(); } } }
  const l = g.createLinearGradient(0, 0, w, h); l.addColorStop(.35, '#ffffff00'); l.addColorStop(.5, '#dff0ff30'); l.addColorStop(.65, '#ffffff00'); g.fillStyle = l; g.fillRect(0, 0, w, h); }];
function atlas() {
  return sheet({
    brick: [256, 256, null, brick],
    tags1: patch(41, { words: ['NO TAV'] }, [['plum', .68, .36, .56]]), tags2: patch(977, {}, [['lime', .42, .52, .7]]), tags3: patch(313, { words: ['AULA LIBERA'] }, [['blue', .7, .45, .5]]), tags4: patch(5081, {}, [['green', .5, .55, .8], ['ring', .12, .2, .24]]),
    grey: shutter('#6f7072', '#515254', 7, {}, [['yellow', .5, .62, .94]]), plain: shutter('#77787a', '#57585a', 99, {}, [['ring', .34, .28, .55], ['orange', .52, .66, .92]]), red: shutter('#8c2b25', '#681d19', 23, {}, [['teal', .5, .64, .96]]),
    painted: shutter('#b9b2a4', '#8f897e', 61, { dense: .8 }, [['lime', .5, .36, .92], ['plum', .46, .74, .72]]),
    carraio: [256, 320, null, (g, w, h) => { slats(g, w, h, '#77787a', '#57585a'); g.fillStyle = '#b7312a'; g.fillRect(8, h * .56, w - 16, 46); g.fillStyle = '#fff'; g.font = `700 26px ${SANS}`; g.textAlign = 'center'; g.fillText('PASSO CARRAIO', w / 2, h * .56 + 32); g.strokeStyle = '#1f4f9a'; g.lineWidth = 16; g.fillStyle = '#b7312a'; g.beginPath(); g.arc(w / 2, h * .3, 46, 0, 7); g.fill(); g.strokeStyle = '#b7312a'; g.stroke(); g.fillStyle = '#1f4f9a'; g.beginPath(); g.arc(w / 2, h * .3, 36, 0, 7); g.fill(); g.strokeStyle = '#b7312a'; g.lineWidth = 12; g.beginPath(); g.moveTo(w / 2 - 28, h * .3 - 28); g.lineTo(w / 2 + 28, h * .3 + 28); g.stroke(); }],
    mesh: [256, 320, null, (g, w, h) => { g.fillStyle = '#2b2623'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9a86a40'; for (let i = 0; i < 18; i++) g.fillRect(10 + (i * 71) % 220, 90 + (i * 43) % 200, 30, 24); g.strokeStyle = '#a9a7a2'; g.lineWidth = 2.5; for (let x = 0; x <= w; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } }],
    door: [192, 384, WOOD, (g, w, h) => { g.strokeStyle = '#2f1b0f'; g.lineWidth = 5; for (const x of [12, w / 2 + 6]) for (const [y, hh] of [[20, 110], [145, 130], [290, 76]]) g.strokeRect(x, y, w / 2 - 18, hh); g.fillStyle = '#2f1b0f'; g.fillRect(w / 2 - 3, 0, 6, h); g.strokeStyle = '#1c1c1c'; g.lineWidth = 4; for (const x of [w / 2 - 24, w / 2 + 24]) { g.beginPath(); g.arc(x, 196, 11, 0, 7); g.stroke(); } }],
    studded: [192, 384, '#4a3020', (g, w, h) => { g.fillStyle = '#2a1a10'; for (let x = 8; x < w; x += 34) g.fillRect(x, 0, 3, h); g.fillStyle = '#17120e'; for (let y = 16; y < h; y += 40) for (let x = 24; x < w; x += 34) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } wall(g, w, h, 131, { dense: .7 }); }],
    fan: [256, 128, null, (g, w, h) => { g.fillStyle = '#1b1612'; g.beginPath(); g.arc(w / 2, h, w / 2 - 6, Math.PI, 0); g.fill(); g.strokeStyle = '#b7a27a'; g.lineWidth = 4; for (let i = 1; i < 6; i++) { const a = Math.PI + i * Math.PI / 6; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2 + Math.cos(a) * 118, h + Math.sin(a) * 118); g.stroke(); } for (const r of [40, 80]) { g.beginPath(); g.arc(w / 2, h, r, Math.PI, 0); g.stroke(); } }],
    goodsA: goods(12, 'things'), goodsB: goods(501, 'bottles'), goodsC: goods(88, 'crates'), goodsD: goods(7000, 'clothes'),
    kasa: sign('KASA STOCK', '#e8e4da', '#222', SANS), kamit: sign('KAMUT EXPRESS', '#e9ddbd', '#3a2418', SERIF, 'bar · aperitivi'), ego: sign('SUPER EGO', '#f1efe9', '#222', SANS),
    qbio: sign('Qbì', '#1f6b3c', '#f3f5ee', SANS, 'POKERIA & BUBBLE TEA'), gioielli: sign('Gioielli di Gadda', '#2b2a6e', '#efe6ff', 'italic ' + SERIF), beirut: sign('Beyrouth Snack', '#b72a22', '#fff6ea', 'italic ' + SERIF), ferra: sign('FERRAMENTA', '#6e1f1a', '#efe2c0'),
    frutta: sign('FRUTTA e VERDURA', '#8a2f22', '#f4e6c4'), net: sign('INTERNET POINT', '#b4271f', '#fff', SANS), frappe: sign('BombaCrêp', '#efe9f2', '#6a3a8a', SERIF, 'crêpes e frappè'),
    vineria: sign('VINERIA · MESCITA E ASPORTO', '#e9dfc4', '#3d4a3a'), bottega: sign('BOTTEGA E SPECIALITÀ ALIMENTARI', '#e9dfc4', '#3d4a3a'), pattino: sign('IL MONOPATTINO', '#e9ddc4', '#7a2a22'),
    bambu: sign('BAMBOLO SUSHIBAR', '#e8c930', '#5a1f14', SERIF, 'tavola calda e fredda · aperitivi'), tabacchi: sign('TABACCHI', '#17304f', '#fff', SANS), maialetto: sign('MaiAdieta 2', '#efeae0', '#3a2a26', SERIF, 'focacceria romana'),
    forchetta: sign('OSTERIA', '#f0ece0', '#a0241c'), love: [256, 352, '#2a2320', (g, w, h, text) => { g.strokeStyle = '#4a4440'; g.lineWidth = 5; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 44) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } text('LOVE', w / 2, 80, 76, '#e8a23a', SANS, 900); text('&', w / 2, 170, 90, '#f2efe6', SERIF); text('PIRCING', w / 2, 268, 56, '#f2efe6', SANS, 900); }], sart: sign('SARTORIA', '#d8c48a', '#2a1c10'), meri: sign('RISTORO DEL MEZZODÌ', '#7a1f1a', '#f2dfb4'), poste: sign('Postamatto', '#f2cf2a', '#17408a', SANS),
    hotel: [96, 512, '#20242c', (g, w, h, text) => { [...'S.GIORGIA'].forEach((c, i) => text(c, w / 2, 40 + i * 54, 46, '#f3ecd8', SERIF)); }],
    accad: [96, 512, '#1f4a36', (g, w, h, text) => { [...'ARCADEMIA'].forEach((c, i) => text(c, w / 2, 36 + i * 55, 44, '#f3e2a8', SERIF)); }],
    n1: [64, 56, '#f2efe6', (g, w, h, t) => t('1', w / 2, h / 2, 40, '#222', SERIF)], n3: [64, 56, '#f2efe6', (g, w, h, t) => t('3', w / 2, h / 2, 40, '#222', SERIF)], n5: [64, 56, '#f2efe6', (g, w, h, t) => t('5', w / 2, h / 2, 40, '#222', SERIF)],
    board: [256, 192, '#6a4a2e', (g, w, h) => { let n = 9; for (let i = 0; i < 14; i++) { n = (n * 75 + 74) % 65537; g.fillStyle = ['#efe9da', '#f2cf52', '#e08a7a', '#bcd8e8'][i % 4]; g.fillRect(8 + n % 190, 8 + (n * 5) % 130, 44, 52); } }],
    ramen: sign('RAMEN SCIFFU', '#1d1a19', '#f2d9b0', SANS), hostaria: sign('HOSTARIA VA PUR LÀ', '#3f5a3a', '#f4ead2'),
    ztl: [192, 192, '#f4f2ec', (g, w, h, text) => { g.strokeStyle = '#b7312a'; g.lineWidth = 16; g.beginPath(); g.arc(w / 2, 78, 58, 0, 7); g.stroke(); text('ZTL', w / 2, 80, 46, '#1b1b1b', SANS); text('varco attivo', w / 2, 166, 28, '#1b1b1b', SANS, 500); }],
    frieze: [512, 64, '#8a7a5a', (g, w, h) => { g.strokeStyle = '#e3d3a8'; g.lineWidth = 4; for (let x = 0; x < w; x += 64) { g.beginPath(); g.arc(x + 32, 32, 20, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x, 50); g.quadraticCurveTo(x + 16, 6, x + 32, 32); g.quadraticCurveTo(x + 48, 58, x + 64, 14); g.stroke(); } }],
  }, 4096);
}

export async function add(ctx) {
  await photos.decode().catch(() => console.warn('moline: graffiti photos missing'));
  const art = atlas(), root = new THREE.Group(); ctx.scene.add(root);
  const ground = (x, z) => ctx.geo.height?.(x, z) ?? 0, meshes = [], lamps = [], isOpen = h => h >= 9 && h < 19.5;
  // one batch per stretch of street: fixed things, and the two states of the ordinary shops
  const batch = names => { const M = face(names).F, level = ground(M.x, M.z); return { level, b: builder(art), day: builder(art), night: builder(art) }; };
  const groups = [], day = [], night = [];

  // draws on a face: f(P) with P.k the builder in the face's own frame (x right, z out)
  function on(k, name, fn) {
    const f = face(name); k.at(f.F.x, f.F.z, f.F.yaw, () => fn(k, f));
  }
  const tile = (k, x0, x1, y0, y1, z) => { const nx = Math.max(1, Math.round((x1 - x0) / 2.2)), ny = Math.max(1, Math.round((y1 - y0) / 2.2)), w = (x1 - x0) / nx, h = (y1 - y0) / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) k.card('brick', w + .004, h + .004, x0 + w * (i + .5), y0 + h * (j + .5), z); };

  // ---------------------------------------------------------------- openings of a ground floor
  const surround = (k, x, w, h, z, c = STONE) => { for (const s of [-1, 1]) k.box(.13, h, .07, x + s * (w / 2 + .065), h / 2, z, c); k.box(w + .3, .14, .09, x, h + .07, z + .005, c); k.box(w + .16, .07, .2, x, .035, z + .04, PLINTH); };
  function archTop(k, x, w, y, z, c, fill) { const r = w / 2; k.card('fan', w, r, x, y + r / 2, z + .012); k.shape(new THREE.TorusGeometry(r + .07, .08, 6, 20, Math.PI), x, y, z, c); if (fill) k.shape(new THREE.CircleGeometry(r, 20, 0, Math.PI), x, y, z - .004, fill); }
  const UNIT = {
    door(k, x, w, o, z) { k.card(o.studded ? 'studded' : 'door', w, 2.5, x, 1.25, z + .012); surround(k, x, w, 2.5, z); archTop(k, x, w, 2.56, z + .02, STONE); if (o.n) k.card(o.n, .2, .18, x + w / 2 + .3, 2.1, z + .03); },
    shutter(k, x, w, o, z) { k.card(o.tex || 'grey', w, 2.85, x, 1.425, z + .012); surround(k, x, w, 2.85, z); k.box(w + .1, .2, .12, x, 2.78, z + .03, '#4c4d50'); },
    glass(k, x, w, o, z) { k.card(o.goods || 'goodsA', w, 2.3, x, 1.55, z + .008); k.box(w, .4, .05, x, .2, z + .01, o.frame || '#2a2b2e'); for (const e of [x - w / 2, x, x + w / 2]) k.box(.07, 2.85, .08, e, 1.42, z + .03, o.frame || '#2a2b2e'); for (const y of [.4, 2.7]) k.box(w, .07, .08, x, y, z + .03, o.frame || '#2a2b2e'); surround(k, x, w, 2.85, z); },
  };
  // units: [type, metres from end a to the middle, width, options]. o.shop: glazed by day, its shutter down outside hours
  function front(B, name, wall, units, { top = 3.72, z = .045, plinth = PLINTH, base = true } = {}) {
    const f = face(name), skip = taken(name);
    on(B.b, name, k => {
      if (base) { const cuts = [...skip, ...units.map(([, m, w]) => [m - w / 2, m + w / 2])].sort((p, q) => p[0] - q[0]); let u = 0;
        const fill = (a, c, y0, y1) => { if (c - a > .03) k.box(c - a, y1 - y0, .03, (f.at(a) + f.at(c)) / 2, (y0 + y1) / 2, z - .02, wall, 0, 0, 0, 'wall'); };
        for (const [a, c] of [...cuts, [f.L, f.L]]) { if (a > u) { fill(u, a, -.3, top); if (a - u > .03) k.box(a - u, .55, .05, (f.at(u) + f.at(a)) / 2, .2, z, plinth); } u = Math.max(u, c); }
        for (const [, m, w] of units) if (!skip.some(([a, c]) => m > a && m < c)) fill(m - w / 2, m + w / 2, 2.85, top);
        // the string course over the ground floor, not across the places
        let v = 0; for (const [a, c] of [...skip, [f.L, f.L]].sort((p, q) => p[0] - q[0])) { if (a - v > .05) k.box(a - v, .14, .14, (f.at(v) + f.at(a)) / 2, top + .04, z + .02, STONE); v = c; }
        // tags low on every stretch of bare wall between one opening and the next
        const busy = [...skip, ...units.map(([, m, w]) => [m - w / 2 - .15, m + w / 2 + .15])].sort((p, q) => p[0] - q[0]); let e = 0, n = Math.round(f.a[0]);
        for (const [a, c] of [...busy, [f.L, f.L]]) { const gap = a - e; if (gap > .7) { const gw = Math.min(gap - .1, 2.2); k.card(['tags1', 'tags3', 'tags2', 'tags4'][n++ % 4], gw, gw * .6, (f.at(e) + f.at(a)) / 2, .75 + (n % 3) * .18, z + .012 + (n % 2) * .002); } e = Math.max(e, c); }
      }
    });
    for (const [type, m, w, o = {}] of units) {
      const x = f.at(m), put = (k, t, opt) => on(k, name, k => { UNIT[t](k, x, w, opt, z); });
      if (o.shop) { put(B.day, 'glass', o); put(B.night, 'shutter', o); } else put(B.b, type, o);
      if (o.sign) on(B.b, name, k => { k.box(w + .06, .46, .05, x, 3.22, z + .05, '#2b2826'); k.card(o.sign, w, .42, x, 3.22, z + .08); });
      if (o.awning) on(B.b, name, k => { k.box(w + .5, .05, .85, x, 2.98, z + .42, o.awning, 0, 0, .34); k.box(w + .5, .2, .03, x, 2.75, z + .83, o.awning); });
      if (o.tags) on(B.b, name, k => k.card(o.tags, 2.1, 1.26, x + w / 2 + .9, 1.3, z + .002));
    }
  }
  const lantern = (B, name, m, y = 3.95) => { const f = face(name), x = f.at(m); on(B.b, name, k => {
      k.box(.05, .34, .04, x, y, .06, IRON); k.box(.03, .03, .55, x, y + .12, .32, IRON); k.box(.02, .02, .4, x, y - .04, .24, IRON, 0, 0, -.6);
      k.glow(.2, .26, .2, x, y - .14, .58, '#ffe3a8'); k.box(.3, .06, .3, x, y + .02, .58, IRON); k.box(.18, .04, .18, x, y - .29, .58, IRON); for (const sx of [-.11, .11]) for (const sz of [-.11, .11]) k.box(.015, .28, .015, x + sx, y - .14, .58 + sz, IRON); });
    const [wx, wz] = f.F.at(x, .6); lamps.push([wx, wz, y - .2]); };

  // ================================================================ south-west side
  const A = batch('sw2'), B = batch('sw5'), C = batch('sw8'), D = batch('ne3');
  front(A, 'sw2', '#c96f4a', [['shutter', 1.6, 2.2, { tex: 'mesh', sign: 'kasa' }], ['shutter', 4.3, 2.3, { tex: 'carraio' }], ['shutter', 7, 2.2, { tex: 'painted', sign: 'kamit' }], ['door', 9.4, 1.5, { n: 'n3' }], ['shutter', 13.6, 2.6, { tex: 'grey', tags: 'tags1' }]]);
  front(A, 'sw3', '#d9795a', [['shutter', 2.2, 2.4, { tex: 'mesh', shop: true, goods: 'goodsB' }], ['door', 4.3, 1.4], ['shutter', 13.6, 2.4, { tex: 'mesh', shop: true }]]);
  front(A, 'sw4', '#dd8f72', [['shutter', 2.4, 2.6, { tex: 'mesh', sign: 'ego', shop: true, goods: 'goodsD' }], ['door', 5.8, 1.6], ['shutter', 9, 2.4, { tex: 'grey', sign: 'qbio', tags: 'tags2' }], ['shutter', 12.6, 2.4, { tex: 'plain', sign: 'qbio' }], ['shutter', 16.2, 2.4, { tex: 'painted', sign: 'qbio' }]]);
  front(B, 'sw5', '#d98a74', [['shutter', 1.7, 2.3, { tex: 'grey', sign: 'gioielli' }], ['door', 4.6, 1.6], ['shutter', 7.4, 2.4, { tex: 'red' }], ['shutter', 10.4, 2.2, { tex: 'grey' }],
    ['shutter', 14, 2.6, { tex: 'painted', sign: 'ferra' }], ['door', 16.6, 1.5, { n: 'n5' }], ['shutter', 22.4, 1.8, { tex: 'grey' }]], { plinth: '#cdb58a' });
  front(B, 'sw6', '#e0955a', [['shutter', 2, 2.6, { tex: 'grey', sign: 'frutta', shop: true, goods: 'goodsC' }], ['shutter', 5.4, 2.3, { tex: 'plain', sign: 'net', shop: true, goods: 'goodsB' }], ['door', 8.4, 1.6], ['door', 18.5, .9]]);
  front(C, 'sw7', '#dcb473', [['door', 2.2, 1.5, { n: 'n3' }], ['shutter', 14.6, 2.6, { tex: 'grey' }], ['door', 17.6, 1.5], ['shutter', 20.4, 2.4, { tex: 'grey', tags: 'tags1' }]]);
  front(C, 'sw8', '#d9b06a', [['shutter', 2.6, 2.6, { tex: 'plain' }], ['door', 6, 1.6], ['shutter', 13.6, 2.4, { tex: 'red' }], ['shutter', 25.4, 2.4, { tex: 'red' }],
    ['glass', 29.4, 2.2, { sign: 'vineria', frame: '#4a5548', goods: 'goodsC' }], ['glass', 33.4, 2.6, { sign: 'bottega', frame: '#4a5548', shop: true, tex: 'mesh', goods: 'goodsA' }], ['door', 37, 1.6]]);
  front(C, 'sw9', '#d9b06a', [['glass', 2.2, 2.2, { sign: 'meri', frame: '#4a2a20' }], ['glass', 5.6, 1.6, { sign: 'poste', frame: '#8a8a8e', goods: 'goodsB' }]]);
  lantern(A, 'sw2', 5.6, 4.1); lantern(A, 'sw3', 12.2); lantern(A, 'sw4', 4.2); lantern(B, 'sw5', 6); lantern(B, 'sw5', 20.6); lantern(B, 'sw6', 9.8); lantern(C, 'sw7', 16); lantern(C, 'sw8', 7.8); lantern(C, 'sw8', 27.4);

  // ================================================================ north-east side
  front(D, 'ne1', '#c8693f', [['shutter', 2.2, 2.6, { tex: 'mesh', shop: true, goods: 'goodsD' }], ['door', 5.6, 1.4], ['shutter', 8.8, 2.8, { tex: 'mesh', shop: true, goods: 'goodsA' }], ['shutter', 12.2, 2.4, { tex: 'mesh' }]]);
  front(D, 'ne2', '#c8693f', [['shutter', 3.7, 2.6, { tex: 'mesh', shop: true, goods: 'goodsB' }]]);
  front(D, 'ne3', '#e0a84e', [['shutter', 2, 2.2, { tex: 'grey', tags: 'tags2' }], ['shutter', 6.4, 2.6, { tex: 'mesh', sign: 'pattino', awning: '#7d1f1c', shop: true, goods: 'goodsD' }], ['door', 15.6, 1.4, { n: 'n3' }]]);
  front(D, 'ne4', '#d9c29a', [['glass', 2.6, 2.6, { sign: 'bambu', frame: '#3a1712', goods: 'goodsC' }], ['glass', 6.2, 2.4, { frame: '#3a1712', goods: 'goodsA', sign: 'bambu' }]]);
  front(D, 'ne5', '#d9c29a', [['shutter', 2.4, 2.2, { tex: 'grey', sign: 'tabacchi', shop: true }]]);
  // under the portico: the inner wall, yellow past the vaults
  front(B, 'portico', '#d9a95c', [['door', 2.4, 1.5], ['shutter', 5.4, 2.4, { tex: 'red' }], ['shutter', 9, 2.4, { tex: 'grey', tags: 'tags3' }], ['door', 12.4, 1.6], ['shutter', 16, 2.6, { tex: 'mesh', shop: true }],
    ['shutter', 19.6, 2.4, { tex: 'plain' }], ['door', 23, 1.5, { n: 'n5' }], ['shutter', 26.2, 2.6, { tex: 'grey', sign: 'maialetto' }], ['glass', 29.6, 1.9, { sign: 'hostaria', frame: '#3f5a3a', shop: true, tex: 'grey', goods: 'goodsA' }], ['glass', 33, 1.8, { sign: 'ramen', frame: '#1d1a19', shop: true, tex: 'grey', goods: 'goodsB' }], ['glass', 37.6, 3, { sign: 'forchetta', frame: '#a0241c', goods: 'goodsA' }]], { top: 3.7 });

  // ================================================================ the brick house at the corner of Via Oberdan
  { const BH = 13.1;
    for (const name of ['sw1', 'oberdan']) { const f = face(name), L = f.L, bays = name === 'sw1' ? 4 : 5, w = L / bays;
      on(A.b, name, k => {
        // ground floor: pale pink plaster, three arched shop doors
        k.box(L + .1, 3.9, .03, 0, 1.65, .03, '#e2a58a'); k.box(L + .1, .6, .06, 0, .25, .05, PLINTH);
        for (let i = 0; i < 3; i++) { const x = -L / 2 + L * (i + .5) / 3; k.card(i === 1 ? 'goodsB' : 'mesh', 1.7, 2.4, x, 1.2, .062); for (const s of [-1, 1]) k.box(.16, 2.4, .08, x + s * .93, 1.2, .07, BRICK_RED); archTop(k, x, 1.7, 2.4, .07, BRICK_RED); k.card(['tags1', 'tags4', 'tags3'][i], 1.5, .9, x + 1.75, 1.1, .052); }
        tile(k, -L / 2, L / 2, 3.6, BH, .05); k.box(L + .2, .18, .2, 0, 3.66, .1, BRICK_RED); k.box(L + .2, .16, .18, 0, 6.6, .09, BRICK_RED);
        for (let i = 0; i < bays; i++) { const x = -L / 2 + w * (i + .5);
          k.box(.9, 1.5, .03, x, 5.3, .07, '#8c2f26'); for (const s of [-1, 1]) k.box(.14, 1.62, .1, x + s * .52, 5.3, .08, '#c07a55'); k.box(1.2, .14, .16, x, 6.14, .1, '#c07a55'); k.box(1.2, .1, .18, x, 4.5, .11, STONE);
          for (const [y0, hh] of [[7.3, 1.35], [10.1, 1.25]]) { k.box(.86, hh, .03, x, y0 + hh / 2, .07, '#7c2a22'); k.box(.03, hh, .02, x, y0 + hh / 2, .095, '#3a1a14'); for (const s of [-1, 1]) k.box(.14, hh, .1, x + s * .5, y0 + hh / 2, .08, '#c07a55');
            k.shape(new THREE.CircleGeometry(.43, 16, 0, Math.PI), x, y0 + hh, .086, '#57201b'); k.shape(new THREE.TorusGeometry(.52, .09, 6, 18, Math.PI), x, y0 + hh, .08, '#c07a55'); k.box(1.2, .1, .18, x, y0 - .05, .11, STONE); } }
        k.card('frieze', L, .75, 0, BH - .45, .065); k.box(L + .5, .12, .55, 0, BH + .02, .28, '#4a2f22'); for (let x = -L / 2 + .2; x < L / 2; x += .55) k.box(.12, .14, .42, x, BH - .1, .22, '#5a3a28');
      });
    }
    // the balcony round the corner: it hangs on both fronts
    for (const [name, m] of [['sw1', 2.1], ['oberdan', face('oberdan').L - 2.1]]) { const f = face(name), x = f.at(m); on(A.b, name, k => {
      k.box(4.2, .16, .85, x, 6.95, .45, STONE); for (let i = -3; i <= 3; i += 2) k.box(.16, .4, .6, x + i * .55, 6.7, .32, '#c07a55'); k.box(4.2, .1, .14, x, 7.98, .83, BRICK_RED); for (let i = 0; i <= 14; i++) k.box(.09, .9, .09, x - 2.05 + i * .293, 7.48, .83, '#c07a55'); }); }
  }

  // ================================================================ Palazzo Bentivoglio, its side on the street (and Le Stanze on Via del Borgo)
  { const grille = (k, x, y, w, h) => { k.box(w, h, .03, x, y, .065, '#1d1a18'); for (let i = 0; i <= 4; i++) k.box(.03, h + .16, .03, x - w / 2 + w * i / 4, y, .2, IRON); for (let j = 0; j <= 5; j++) k.box(w + .1, .025, .03, x, y - h / 2 + h * j / 5, .215, IRON);
      for (const s of [-1, 1]) { k.box(.14, h + .1, .12, x + s * (w / 2 + .08), y, .09, STONE); k.box(.03, .03, .2, x + s * w / 2, y + h / 2, .12, IRON); k.box(.03, .03, .2, x + s * w / 2, y - h / 2, .12, IRON); } k.box(w + .42, .18, .3, x, y - h / 2 - .12, .18, '#a9987c'); k.box(w + .42, .14, .14, x, y + h / 2 + .1, .1, STONE); };
    for (const [name, H, extra] of [['fl1', 14.3, { door: 6.5, sart: true, tags: [2.2, 10] }], ['fl2', 15.1, { door: 9, tags: [1.8, 14] }], ['fl3', 14.6, { door: 3, board: 6.2, tags: [9.6] }], ['fl4', 14.6, { love: 9.7, tags: [] }], ['fl5', 11.3, { door: 6, tags: [2.5] }], ['stanze', 14.3, { tags: [2, 8], stop: 12 }]]) {
      const f = face(name), L = f.L, skip = taken(name), span = (a, c) => [Math.min(f.at(a), f.at(c)), Math.max(f.at(a), f.at(c))], free = (m, w) => !skip.some(([a, c]) => m + w / 2 > a && m - w / 2 < c);
      on(C.b, name, k => {
        let u = 0; for (const [a, c] of [...skip, [L, L]].sort((p, q) => p[0] - q[0])) { if (a - u > .05) { tile(k, ...span(u, a), -.2, 4, .05); k.box(a - u, .9, .1, (f.at(u) + f.at(a)) / 2, .3, .06, '#86604c'); } u = Math.max(u, c); }
        tile(k, -L / 2, L / 2, 4, H, .05); k.box(L + .2, .2, .2, 0, 4.05, .09, '#8c5a44'); k.box(L + .4, .22, .55, 0, H, .26, '#5a3c2c');
        for (let m = 1.7; m < L - 1; m += 3.1) { const x = f.at(m);
          if (free(m, 1.2) && !(extra.door && Math.abs(m - extra.door) < 1.7)) grille(k, x, 2.35, 1.05, 1.75);
          for (const [y, h] of [[6.2, 1.9], [9.6, 1.7], [12.6, 1.1]]) { if (y + h / 2 > H - .4) continue; k.box(.95, h, .03, x, y, .07, '#2c2320'); for (const s of [-1, 1]) k.box(.44, h - .08, .05, x + s * .24, y, .1, '#4d5a44'); k.box(1.2, .12, .2, x, y - h / 2 - .06, .12, STONE); k.box(1.15, .1, .14, x, y + h / 2 + .05, .09, '#b39a80'); } }
        for (let m = 1; m < L; m += 6.4) k.box(.1, H - .6, .1, f.at(m - .8), (H - .6) / 2, .11, '#54443a');
        if (extra.door && free(extra.door, 1.8)) { const x = f.at(extra.door); k.card('studded', 1.55, 2.75, x, 1.375, .075); surround(k, x, 1.55, 2.75, .075, '#c2ae8a'); if (extra.sart) k.card('sart', 1.2, .24, x, 3.05, .11); }
        if (extra.love) { const x = f.at(extra.love); grille(k, x, 2.7, 2.1, 3); k.card('love', 1.7, 2.3, x, 2.75, .245); }
        if (extra.board) { const x = f.at(extra.board); k.box(1.3, 1, .06, x, 1.7, .09, WOOD); k.card('board', 1.15, .86, x, 1.7, .125); }
        for (let m = 1.4, i = name.length; m < L - 1; m += 2.6, i++) if (free(m, 2.4) && !(extra.door && Math.abs(m - extra.door) < 2)) k.card(['tags1', 'tags4', 'tags3', 'tags2'][i % 4], 2.4, 1.44, f.at(m), .95 + (i % 3) * .14, .116 + (i % 2) * .003);
      });
    }
    lantern(C, 'fl2', 2); lantern(C, 'fl4', 1);
  }
  // the hanging signs of the two hotels
  const blade = (B, name, m, tex, y) => { const f = face(name), x = f.at(m); on(B.b, name, k => { k.box(.12, 2.9, .62, x, y, .5, '#14161a'); for (const s of [-1, 1]) k.card(tex, .52, 2.75, x + s * .064, y, .5, s * Math.PI / 2); for (const d of [-1.3, 1.3]) k.box(.04, .04, .3, x, y + d, .12, IRON); }); };
  blade(D, 'ne1', 1.2, 'hotel', 5); blade(C, 'sw9', 3.8, 'accad', 6.2);

  // ---------------------------------------------------------------- over the street: hanging lamps, the two ZTL cameras
  for (const [S, name, m] of [[B, 'sw5', 9], [C, 'sw7', 8], [C, 'sw8', 18], [A, 'sw4', 9]]) { const f = face(name), x = f.at(m), W = 9.6;
    on(S.b, name, k => { k.box(.012, .012, W, x, 6.2, W / 2, IRON); k.box(.02, .4, .02, x, 6, W / 2, IRON); k.cyl(.3, .1, .18, x, 5.72, W / 2, '#3a3b3e', 14); k.glow(.16, .06, .16, x, 5.6, W / 2, '#ffe3a8'); });
    const [wx, wz] = f.F.at(x, W / 2); lamps.push([wx, wz, 5.4]); }
  for (const [S, name, m] of [[A, 'sw2', .8], [C, 'sw8', 36]]) { const f = face(name), x = f.at(m); on(S.b, name, k => {
      k.box(.05, .05, .7, x, 4.5, .38, '#9a9ca0'); k.box(.18, .18, .36, x, 4.38, .78, '#d8dadd'); k.box(.1, .1, .02, x, 4.38, .97, '#17181a'); k.card('ztl', .62, .62, x, 3.55, .09); }); }

  // ---------------------------------------------------------------- into the scene
  for (const s of [A, B, C, D]) {
    const g = new THREE.Group(), d = new THREE.Group(), n = new THREE.Group(); root.add(g, d, n);
    s.b.finish(g, s.level, null); s.day.finish(d, s.level, null); s.night.finish(n, s.level, null);
    day.push(d); night.push(n); groups.push(g, d, n);
  }
  for (const g of groups) for (const m of g.children) { meshes.push(m); const p = m.geometry.attributes.position, a = m.geometry.attributes.aGround; for (let i = 0; i < p.count; i++) a.setX(i, 4096 + ground(p.getX(i), p.getZ(i))); }
  // shop fronts, shutters and glass cards registered on the host walls so a breach cuts them with the wall
  { const geo = ctx.breachGeometry || ctx.breach?.store?.geometry;
    if (geo) attachFacadeFaces(geo, Object.keys(FACES).map(name => { const f = face(name); return { a: f.a, b: f.b, nx: f.n[0], nz: f.n[1] }; }), meshes, { role: 'facade', faceRole: 'overlay' }); }
  for (const [x, z, y] of lamps) ctx.lights?.add?.({ x, y, z, color: '#ffbe6a', intensity: 1.1, radius: 7, night: true, glow: .9 });

  // ---------------------------------------------------------------- a blast or a lorry takes the front off with the wall
  const hurt = new Map();
  function strip(x, y, z, r) {
    for (const m of meshes) { const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const S = g.boundingSphere; if (Math.hypot(S.center.x - x, S.center.y - y, S.center.z - z) > S.radius + r) continue;      // a blow far from this mesh: no triangle of it can be within r
        const a = m.geometry.attributes.position, p = a.array; let hit = false;
      for (let i = 0; i < p.length; i += 9) { const cx = (p[i] + p[i + 3] + p[i + 6]) / 3, cy = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, cz = (p[i + 2] + p[i + 5] + p[i + 8]) / 3; if (Math.hypot(cx - x, cy - y, cz - z) > r) continue;
        if (!hurt.has(a)) hurt.set(a, p.slice()); p.copyWithin(i + 3, i, i + 3); p.copyWithin(i + 6, i, i + 3); hit = true; }
      if (hit) a.needsUpdate = true; }
  }
  const balconies = ctx.balconies?.hit;
  if (balconies) ctx.balconies.hit = (x, y, z, r = 4) => { strip(x, y, z, r * .75); return balconies(x, y, z, r); };
  ctx.bus?.on('crash', e => { if (e.wall && (e.mass || 0) * (e.speed || 0) >= 4000) strip(e.x, 1.2, e.z, 2); });
  (ctx.menders ||= []).push(far => { if (hurt.size && far(350, -480)) { for (const [a, p] of hurt) { a.array.set(p); a.needsUpdate = true; } hurt.clear(); } });

  // ---------------------------------------------------------------- bollards along the narrow first stretch: run into them and they go
  // one instanced mesh per material: they were fifty-odd draw calls, a mesh per piece
  const painted = (parts) => merge(parts.map(([geo, color]) => { const g = geo.toNonIndexed(), c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }));
  const street = new THREE.Group(); ctx.scene.add(street);
  const stand = (geo, material, spots) => { const m = new THREE.InstancedMesh(geo, material, spots.length), at = new THREE.Matrix4(); spots.forEach(([x, z], i) => m.setMatrixAt(i, at.makeTranslation(x, 0, z))); street.add(m); return m; };
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 });
  { const bollard = painted([[new THREE.CylinderGeometry(.06, .08, .9, 10).translate(0, .45, 0), '#26252a'], [new THREE.SphereGeometry(.085, 10, 8).translate(0, .93, 0), '#26252a'], [new THREE.CylinderGeometry(.068, .068, .07, 10).translate(0, .78, 0), '#d9a62a']]), spots = [];
    for (const [name, from, to] of [['sw2', 2, 10], ['sw3', 1, 16], ['ne1', 3, 13], ['ne3', 1.5, 7.5]]) { const f = face(name); for (let m = from; m < Math.min(to, f.L - .3); m += 2.6) spots.push(f.F.at(f.at(m), 1.25)); }
    const posts = stand(bollard, metal, spots);
    carveProps(ctx, street, spots.map((_, i) => ({ instances: [[posts, i]], mass: 35, walls: false }))); }

  // ---------------------------------------------------------------- the five-globe lamp posts of the first stretch: physical
  { const glass = new THREE.MeshStandardMaterial({ color: '#f4ead2', emissive: '#ffcf80', emissiveIntensity: .25, roughness: .3 });
    const post = painted([[new THREE.CylinderGeometry(.055, .1, 3.8, 10).translate(0, 1.9, 0), '#232226'], [new THREE.BoxGeometry(.9, .05, .05).translate(0, 3.55, 0), '#232226'], [new THREE.BoxGeometry(.05, .05, .9).translate(0, 3.55, 0), '#232226']]);
    const globes = merge([[0, 3.95, 0], [-.45, 3.68, 0], [.45, 3.68, 0], [0, 3.68, -.45], [0, 3.68, .45]].map(([x, y, z]) => new THREE.SphereGeometry(.14, 12, 10).translate(x, y, z).toNonIndexed()));
    const spots = [['ne1', 8], ['ne3', 4]].map(([name, m]) => { const f = face(name); return f.F.at(f.at(m), 1.1); });
    const poles = stand(post, metal, spots), lit = stand(globes, glass, spots);
    carveProps(ctx, street, spots.map((_, i) => ({ instances: [[poles, i], [lit, i]], mass: 220, walls: false })));
    for (const [x, z] of spots) ctx.lights?.add?.({ x, y: 3.7, z, color: '#ffd9a0', intensity: 1.3, radius: 9, night: true, glow: .8 }); }

  // ---------------------------------------------------------------- counters on the street: order from the pavement
  { const panel = counterPanel(ctx), act = { label: '', dist: 0, run: () => {} };
    const SHOPS = [
      ['portico', 33, 'Ramen Sciffu', 'Via delle Moline 1/2a', [['Panino bao al maiale', 5, 'panino'], ['Patatine', 3.5, 'patatine'], ['Birra', 4, 'birra'], ['Acqua', 1, 'acqua']]],
      ['portico', 29.6, 'Hostaria Va Pur Là', 'Via delle Moline 3', [['Tagliere', 11, 'tagliere'], ['Piadina', 7, 'piadina'], ['Vino della casa', 4, 'vino'], ['Caffè', 1.3, 'caffe']]]]
      .map(([name, m, title, sub, items]) => { const f = face(name), [x, z] = f.F.at(f.at(m), .9); return { x, z, title, sub, items }; });
    ctx.actions.push(() => { if (ctx.driver || ctx.mode !== 'walk' || !isOpen((((ctx.time ?? 12) % 24) + 24) % 24)) return null;
      const P = ctx.player; for (const s of SHOPS) { const d = Math.hypot(P.x - s.x, P.z - s.z); if (d > 1.3) continue; act.label = `Ordina · ${s.title}`; act.dist = d * .4;
        act.run = () => panel.open({ title: s.title, sub: s.sub, items: s.items, verb: 'Ordina', note: 'B per mangiare o bere, X per metterlo via.', buy: ([, price, id]) => { if (!ctx.food) return 'La cassa non va.'; const paid = ctx.food.can(price), msg = ctx.food.buy(id, price); return paid && ctx.food.hold(id) ? `${ctx.food.FOOD[id].name}: ecco a te.` : msg; } });
        return act; } return null; }); }

  // ---------------------------------------------------------------- the street's day: a van unloading in the morning, a resident's car
  // in the evening (both ordinary parked vehicles: take them, hit them), and students standing outside the bars after dark
  const stands = [{ type: T.van, when: h => h >= 6 && h < 10.5, face: 'fl2', m: 7, v: null }, { type: T.saloon, when: h => h >= 20 || h < 1, face: 'fl3', m: 8, v: null }];
  function park(s, hour, cx, cz) {
    const t = ctx.traffic; if (!t?.make) return; const f = face(s.face), [x, z] = f.F.at(f.at(s.m), 1.3), far = Math.hypot(x - cx, z - cz) > 45 || !t.seen?.(x, z);
    if (s.v && s.v !== 'taken' && (!t.dropped.includes(s.v) || Math.hypot(s.v.x - x, s.v.z - z) > 3)) s.v = 'taken';      // driven or pushed away: leave it be
    if (s.v === 'taken' && Math.hypot(x - cx, z - cz) > 120) s.v = null;      // nobody is looking: it may come back
    if (s.when(hour)) { if (!s.v && far && Math.hypot(x - cx, z - cz) < 160) { const u = [(f.b[0] - f.a[0]) / f.L, (f.b[1] - f.a[1]) / f.L], v = t.make(s.type, x, z, Math.atan2(-u[0], -u[1])); v.mode = 3; v.driver = false; v.flags = 0; t.reg(v, true); t.drop(v, true); s.v = v; } }
    else if (s.v && far) { if (s.v !== 'taken') { t.reg(s.v, false); t.drop(s.v, false); } s.v = null; }
  }
  let gather = 9;
  const spots = [['orsa', -2.6], ['orsa', 2.8], ['bounty', -3], ['bounty', 3.2], ['lemoline', -3.4], ['lemoline', 3.2], ['bottega', 1.8], ['gelateria', -1.6], ['gelateria', 2], ['lebanon', 1], ['bombo', -1], ['stanze', 2.5]]
    .map(([id, dx], i) => { const p = PLACES[id], f = face(p.face); const [x, z] = f.F.at(f.at(p.m) + dx, 2 + (i % 3) * .4); return { x, z, size: 3 + i % 3, group: [] }; });
  const WAY = [[275, -529], [296, -519], [313, -510], [330, -497], [345, -487], [360, -477], [374, -468], [390, -457], [403, -447], [416, -436], [430, -421]], walkers = [];
  const alive = h => h.alive;      // (a handle, not the person: looking it up in the list never found it, and the street filled without end)
  function students(hour, cx, cz) {
    if (!ctx.people?.spawnGroup || Math.hypot(cx - 350, cz + 480) > 190) return;
    const evening = hour >= 17.5 || hour < 1.5, noon = hour >= 11 && hour < 17.5;
    if (!evening && !noon) return;
    // walkers: a steady coming and going along the whole street, never appearing right in front of one
    for (let i = walkers.length - 1; i >= 0; i--) if (!alive(walkers[i])) walkers.splice(i, 1);
    for (let n = 0; n < 8 && walkers.length < (evening ? 46 : 20); n++) { const k = Math.floor(Math.random() * (WAY.length - 1)), t = Math.random(), x = WAY[k][0] + (WAY[k + 1][0] - WAY[k][0]) * t, z = WAY[k][1] + (WAY[k + 1][1] - WAY[k][1]) * t;
      if (Math.hypot(x - cx, z - cz) < 14) continue; const h = ctx.people.spawn?.({ x, z, yaw: Math.random() * 6.28, crowd: true, student: Math.random() < .8 }); if (h) walkers.push(h); }
    if (!evening) return;
    for (const s of spots) { s.group = s.group.filter(alive); const d = Math.hypot(s.x - cx, s.z - cz);
      if (s.group.length || d < 16 || d > 150) continue; s.group = ctx.people.spawnGroup({ x: s.x, z: s.z, size: s.size, student: true }); }
  }

  let tick = 1, open = null;
  return dt => { if ((tick += dt) < .5) return; tick = 0;
    const hour = (((ctx.time ?? 12) % 24) + 24) % 24, p = ctx.camera.position;
    for (const s of stands) park(s, hour, p.x, p.z);
    if ((gather += .5) >= 2.5) { gather = 0; students(hour, p.x, p.z); }
    const c = ctx.camera.position; root.visible = Math.hypot(c.x - 350, c.z + 480) < 300;
    const now = isOpen((((ctx.time ?? 12) % 24) + 24) % 24); if (now !== open) { open = now; for (const g of day) g.visible = now; for (const g of night) g.visible = !now; } };
}
