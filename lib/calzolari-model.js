// Via Alfredo Calzolari 34: three-dimensional model of the two 2022-23 residential buildings (front B = civico 34 and
// rear A), including the street facade, the boxed balconies, the 7th-floor terrace with its photovoltaic band, the
// entrance forecourt with the low wall, letterboxes and green parking fence, and the walkable interior shell
// (lobby, stairwell, lift shaft, landings, three flats). Geometry is built in the plan's local frame (u along the
// street, v inland, y above ground) and placed in the world by one group transform; builder.finish gets the terrain
// height H0 so that the terrain shader lifts everything as one building.
import * as THREE from 'three';
import { builder } from './verdi-kit.js';
import { sheet } from './luoghi-kit.js';
import * as P from './calzolari-plan.js';

const CREAM = '#e6dcc8', CREAM_LIT = '#efe7d6', TAUPE = '#9c8065', TAUPE_D = '#7d6550', TAUPE_L = '#b0977b',
  BRONZE = '#3b2e25', FRAME = '#f5f3ee', GLASS = '#9fb0b6', SHUTTER = '#8d8a84', TILE = '#c9b79c',
  WHITE = '#f0ede7', SKIRT = '#d6d0c4', DOOR = '#e9e7e2';

export function makeAtlas() {
  return sheet({
    plaque34: [180, 128, '#d8d3c6', (g, w, h, text) => { g.strokeStyle = '#777369'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); text('34', w / 2, 58, 78, '#3a3834', 'Georgia,serif'); text('VIA A. CALZOLARI', w / 2, 106, 15, '#4a4741'); }],
    plaque36: [180, 128, '#d8d3c6', (g, w, h, text) => { g.strokeStyle = '#777369'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); text('36', w / 2, 58, 78, '#3a3834', 'Georgia,serif'); text('VIA A. CALZOLARI', w / 2, 106, 15, '#4a4741'); }],
    letterbox: [256, 340, '#3a3b3c', (g, w, h, text) => {
      g.fillStyle = '#262728'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b9b8b2'; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14);
      for (let r = 0; r < 7; r++) for (let c = 0; c < 4; c++) {
        const x = 20 + c * 56, y = 20 + r * 44;
        g.fillStyle = '#4c4e50'; g.fillRect(x, y, 46, 34); g.fillStyle = '#b8b6ae'; g.fillRect(x + 4, y + 4, 38, 10);
        g.fillStyle = '#1a1b1c'; g.fillRect(x + 6, y + 20, 32, 3);
      }
      g.fillStyle = '#1f2021'; g.fillRect(w / 2 - 18, h - 42, 36, 28); g.fillStyle = '#cfcfc8'; g.fillRect(w / 2 - 10, h - 36, 20, 5);
    }],
    intercom: [128, 180, '#343536', (g, w, h, text) => {
      g.fillStyle = '#242526'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c6c5bf'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#5a5c5e'; g.fillRect(22, 22, 84, 30); g.fillStyle = '#b8b6ae'; g.fillRect(30, 30, 68, 6);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) { g.fillStyle = '#c9c7bf'; g.fillRect(20 + c * 30, 66 + r * 20, 18, 10); }
    }],
    solar: [256, 256, '#16233c', (g, w, h) => {
      g.fillStyle = '#101a2e'; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const x = c * 32, y = r * 32; const grd = g.createLinearGradient(x, y, x + 30, y + 30); grd.addColorStop(0, '#22395f'); grd.addColorStop(.5, '#162a4c'); grd.addColorStop(1, '#253f68'); g.fillStyle = grd; g.fillRect(x + 2, y + 2, 28, 28); g.strokeStyle = '#6c80a0'; g.lineWidth = 1; for (let k = 8; k < 30; k += 7) { g.beginPath(); g.moveTo(x + 2, y + k); g.lineTo(x + 30, y + k); g.stroke(); } }
      g.strokeStyle = '#cfd8e4'; g.lineWidth = 2; for (let i = 0; i <= w; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
    }],
    doorPlate: [256, 90, '#f4f1ea', (g, w, h, text) => { g.strokeStyle = '#b9b4a8'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); text('34', 64, 46, 44, '#3a3834', 'Georgia,serif'); text('Scala A', 160, 48, 26, '#55514a'); }],
    doorPlateB: [256, 90, '#f4f1ea', (g, w, h, text) => { g.strokeStyle = '#b9b4a8'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); text('34', 64, 46, 44, '#3a3834', 'Georgia,serif'); text('Scala B', 160, 48, 26, '#55514a'); }],
    notice: [220, 300, '#f5f3ec', (g, w, h, text) => { g.strokeStyle = '#9d9a91'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); text('AVVISO', w / 2, 36, 26, '#7a2620'); for (let i = 0; i < 11; i++) { g.fillStyle = '#77746c'; g.fillRect(22, 66 + i * 19, w - 44 - (i * 37 % 54), 3); } }],
  }, 1024);
}

// Builder wrapper that keeps vertex ranges of supported elements (balconies, parapets, windows/frames)
// in their own mesh, so the breach system can detach them as whole fragments when their wall support
// is destroyed instead of clipping them into loose slabs. All attached parts are boxes (36 vertices each).
function trackedBuilder(raw, items) {
  let n = 0;
  const obj = { ...raw };
  obj.box = (...args) => { raw.box(...args); n += 36; };
  obj.record = (kind, meta, fn) => {
    const from = n; fn(); const to = n;
    if (to > from) items.push({ kind, ...meta, from, to });
  };
  return obj;
}

// Wall along one axis with rectangular openings. axis 'u': wall runs along u at fixed v; axis 'v': along v at fixed u.
function wallWith(b, { axis, fixed, from, to, thick = .26, y0, y1, openings = [], color, face = 0 }) {
  const cuts = openings.filter(o => o.b > from && o.a < to).map(o => ({ ...o, a: Math.max(from, o.a), b: Math.min(to, o.b) })).sort((p, q) => p.a - q.a);
  let cur = from;
  const put = (a, c, lo, hi, col = color) => {
    if (c - a < .015 || hi - lo < .015) return;
    const w = c - a, h = hi - lo, mid = (a + c) / 2, ym = (lo + hi) / 2;
    if (axis === 'u') b.box(w, h, thick, mid, ym, fixed, col);
    else b.box(thick, h, w, fixed, ym, mid, col);
  };
  for (const o of [...cuts, { a: to, b: to, lo: y0, hi: y0 }]) {
    if (o.a > cur) put(cur, o.a, y0, y1);
    if (o.b > o.a) {
      if (o.lo > y0 + .02) put(o.a, o.b, y0, o.lo);
      if (o.hi < y1 - .02) put(o.a, o.b, o.hi, y1);
      cur = o.b;
    }
  }
}

function windowDressing(b, { axis, fixed, o, outward = -1, edge = null }) {
  const draw = () => {
  const { a, b: c, lo, hi, kind } = o, w = c - a, h = hi - lo, mid = (a + c) / 2, ym = (lo + hi) / 2;
  const frame = (bw, bh, bd, x, y, z, col) => b.box(bw, bh, bd, x, y, z, col);
  if (axis === 'u') {
    if (kind === 'door') {
      // open terrace door: frame only + one glass leaf parked at the left side, passage clear
      for (const s of [-1, 1]) frame(.07, h, .16, mid + s * (w / 2 - .035), ym, fixed + outward * .04, FRAME);
      frame(w, .09, .16, mid, hi - .045, fixed + outward * .04, FRAME);
      frame(w, .05, .2, mid, lo + .025, fixed + outward * .05, '#c9c2b6');
      const lw = Math.min(.44, w * .32), lu = mid - w / 2 + .07 + lw / 2;
      b.box(lw, h - .16, .035, lu, ym - .02, fixed + outward * .08, '#33454f');
      for (const s of [-1, 1]) frame(.05, h - .14, .07, lu + s * (lw / 2 - .02), ym - .02, fixed + outward * .09, FRAME);
      frame(lw, .06, .07, lu, lo + .14, fixed + outward * .09, FRAME);
      frame(lw, .06, .07, lu, hi - .16, fixed + outward * .09, FRAME);
      return;
    }
    b.box(w - .06, h - .06, .03, mid, ym, fixed + outward * .02, '#26343d');
    for (const s of [-1, 1]) frame(.07, h, .12, mid + s * (w / 2 - .045), ym, fixed + outward * .04, FRAME);
    for (const y of [lo + .05, hi - .05]) frame(w, .08, .12, mid, y, fixed + outward * .04, FRAME);
    frame(w + .16, .09, .26, mid, lo - .04, fixed + outward * .1, '#d7d2c7');
    const drop = kind === 'slit' ? .18 : .42;
    frame(w - .05, drop, .035, mid, hi - drop / 2 - .01, fixed + outward * .095, SHUTTER);
    frame(w - .02, .06, .08, mid, hi - drop, fixed + outward * .11, '#6e6b66');
    if (kind === 'window') frame(.045, h - .1, .05, mid, ym, fixed + outward * .05, FRAME);
  } else {
    if (kind === 'door') {
      // open balcony door on a gable: frame only + one glass leaf parked to one side
      for (const s of [-1, 1]) frame(.16, h, .07, fixed + outward * .04, ym, mid + s * (w / 2 - .035), FRAME);
      frame(.16, .09, w, fixed + outward * .04, hi - .045, mid, FRAME);
      frame(.2, .05, w, fixed + outward * .05, lo + .025, mid, '#c9c2b6');
      const lw = Math.min(.44, w * .32), lv = mid - w / 2 + .07 + lw / 2;
      b.box(.035, h - .16, lw, fixed + outward * .08, ym - .02, lv, '#33454f');
      for (const s of [-1, 1]) frame(.07, h - .14, .05, fixed + outward * .09, ym - .02, lv + s * (lw / 2 - .02), FRAME);
      frame(.07, .06, lw, fixed + outward * .09, lo + .14, lv, FRAME);
      frame(.07, .06, lw, fixed + outward * .09, hi - .16, lv, FRAME);
      return;
    }
    b.box(.03, h - .06, w - .06, fixed + outward * .02, ym, mid, '#26343d');
    for (const s of [-1, 1]) frame(.12, h, .07, fixed + outward * .04, ym, mid + s * (w / 2 - .045), FRAME);
    for (const y of [lo + .05, hi - .05]) frame(.12, .08, w, fixed + outward * .04, y, mid, FRAME);
    frame(.26, .09, w + .16, fixed + outward * .1, lo - .04, mid, '#d7d2c7');
    frame(.035, Math.min(h * .4, .4), w - .05, fixed + outward * .095, hi - .21, mid, SHUTTER);
  }
  };
  if (b.record && edge != null) {
    const p0 = axis === 'u' ? [o.a, fixed] : [fixed, o.a], p1 = axis === 'u' ? [o.b, fixed] : [fixed, o.b];
    b.record('window', { edge, p0, p1, y0: o.lo, y1: o.hi }, draw);
  } else draw();
}

function doorGroundness(b, o, edge = null) {       // ground-floor openings on the street facade (doors, garage doors, entry)
  const draw = () => {
  const { a, b: c, lo, hi, kind } = o, w = c - a, h = hi - lo, mid = (a + c) / 2, ym = (lo + hi) / 2;
  if (kind === 'garage') {
    b.box(w, h, .12, mid, ym, -7.01, TAUPE_D);
    for (let k = 1; k <= 4; k++) b.box(w - .04, .035, .03, mid, lo + k * h / 5, -7.075, '#6d5846');
    for (const s of [-1, 1]) b.box(.12, h + .1, .22, mid + s * (w / 2 + .06), ym + .05, -7.0, CREAM_LIT);
    b.box(w + .2, .14, .3, mid, hi + .07, -7.0, CREAM_LIT);
  } else if (kind === 'entry') {
    for (const s of [-1, 1]) b.box(.12, h + .06, .22, mid + s * (w / 2 + .06), ym + .03, -7.0, TAUPE);
    b.box(w + .14, .14, .26, mid, hi + .07, -7.0, TAUPE);
    b.box(w + .12, .07, .6, mid, hi + .22, -7.15, '#6a645d');      // small canopy
    b.box(w, .045, .2, mid, lo + .022, -7.0, '#8c857c');
  } else {
    b.box(w, h, .1, mid, ym, -7.01, '#6f665e');
    b.box(w - .14, h * .35, .03, mid, ym + .1, -7.065, '#3a3d40');
    b.box(w - .14, h * .35, .03, mid, ym - .35, -7.065, '#3a3d40');
    for (const s of [-1, 1]) b.box(.11, h + .08, .2, mid + s * (w / 2 + .055), ym + .04, -7.0, CREAM_LIT);
    b.box(w + .25, .13, .26, mid, hi + .065, -7.0, CREAM_LIT);
  }
  };
  if (b.record && edge != null) b.record('door', { edge, p0: [o.a, -7.0], p1: [o.b, -7.0], y0: o.lo, y1: o.hi }, draw);
  else draw();
}

// One floor of the street facade of B (floors 0..6): wall around openings + glass/frames, balconies for n>=1.
function bStreetFloor(b, atlas, n, opts = {}, ab = null) {
  const base = n * P.FLOOR_H, top = base + P.FLOOR_H;
  const openings = P.facadeOpenings(n);
  const wallOpen = openings.map(o => ({ a: o.u0, b: o.u1, lo: o.y0, hi: o.y1, kind: o.kind }));
  wallWith(b, { axis: 'u', fixed: -6.99, from: -9.4, to: 9.4, thick: .28, y0: n === 0 ? -.4 : base, y1: top, openings: wallOpen, color: CREAM });
  if (n > 0) b.box(18.9, .11, .34, 0, base - .055, -7.0, '#d9d1c1');       // floor line / string course
  for (const o of openings) {
    const d = { a: o.u0, b: o.u1, lo: o.y0, hi: o.y1, kind: o.kind };      // facadeOpenings uses u0/u1/y0/y1; helpers use a/b/lo/hi
    const target = ab || b;
    if (n === 0) doorGroundness(target, d, 0);
    else windowDressing(target, { axis: 'u', fixed: -7.0, o: d, outward: -1, edge: 0 });
  }
  // taupe vertical reveals near the ends of the white street facade
  if (!opts.noPilasters) for (const u of [-9.28, 9.28]) b.box(.2, P.ROOF_Y - .4, .16, u, (P.ROOF_Y - .4) / 2, -7.1, TAUPE);
  // plaster base band and cornice
  if (n === 0) b.box(18.9, .55, .3, 0, .275, -7.0, '#bfb39f');
}

// boxed balcony stack on a gable of B or A; side = -1 west, +1 east
function gableBalconyFloor(b, n, side, uWall = 9.4, vA = -6.3, vB = -3.7, vC = -3.1, vD = -0.5, ab = null) {
  const base = n * P.FLOOR_H;
  const edge = side < 0 ? 7 : 1;
  const one = (v0, v1, draw) => {
    if (ab?.record) ab.record('balcony', { edge, p0: [uWall, v0], p1: [uWall, v1], y0: base - .22, y1: base + 1.12 }, draw);
    else draw();
  };
  for (const [v0, v1] of [[vA, vB], [vC, vD]]) {
    const d = v1 - v0, vc = (v0 + v1) / 2, uc = uWall + side * .75, target = ab || b;
    one(v0, v1, () => {
      target.box(1.5, .22, d, uc, base - .11, vc, TAUPE);
      target.box(1.38, .035, d - .04, uc, base + .018, vc, TILE);
      target.box(.16, 1.05, d, uWall + side * 1.42, base + .525, vc, TAUPE);
      target.box(.2, .07, d + .02, uWall + side * 1.42, base + 1.08, vc, TAUPE_L);
      for (const v of [v0, v1]) {
        target.box(1.5, 1.05, .16, uc, base + .525, v, TAUPE);
        target.box(1.54, .07, .2, uc, base + 1.08, v, TAUPE_L);
      }
    });
  }
  // shadow line under the two boxes (part of the balcony brackets, stays with the balconies)
  const target = ab || b;
  for (const [v0, v1] of [[vA, vB], [vC, vD]]) one(v0, v1, () => target.box(.12, .07, v1 - v0 - .04, uWall + side * 1.4, base - .215, (v0 + v1) / 2, TAUPE_D));
}

// street-side (north) facade of B: white/cream wall with vertical slit windows and, at ground, the low taupe wall
function gableFloor(b, n, ab = null) {
  const base = n * P.FLOOR_H, top = base + P.FLOOR_H;
  // WEST gable: ground garage door + slits; upper floors glass door to W1 balcony and window behind W2
  const opsW = [];
  if (n === 0) {
    opsW.push({ a: -5.75, b: -5.3, lo: 1.0, hi: 2.5, kind: 'slit' });
    opsW.push({ a: -4.35, b: -3.9, lo: 1.0, hi: 2.5, kind: 'slit' });
    opsW.push({ a: -2.7, b: -2.25, lo: 1.0, hi: 2.5, kind: 'slit' });
    opsW.push({ a: -1.3, b: -.85, lo: 1.0, hi: 2.5, kind: 'slit' });
  } else {
    opsW.push({ a: -5.95, b: -4.65, lo: base + .02, hi: base + 2.35, kind: 'door' });
    opsW.push({ a: -2.75, b: -1.4, lo: base + .9, hi: base + 2.35, kind: 'window' });
  }
  wallWith(b, { axis: 'v', fixed: -9.27, from: -7.0, to: 1.2, thick: .26, y0: n === 0 ? -.4 : base, y1: top, openings: opsW, color: CREAM_LIT });
  for (const o of opsW) windowDressing(ab || b, { axis: 'v', fixed: -9.27, o, outward: -1, edge: 7 });
  // EAST gable: slits at ground; upper floors door to E1 balcony and window behind E2
  const opsE = [];
  if (n === 0) {
    opsE.push({ a: -4.3, b: -3.85, lo: 1.0, hi: 2.5, kind: 'slit' });
    opsE.push({ a: -1.8, b: -1.35, lo: 1.0, hi: 2.5, kind: 'slit' });
    opsE.push({ a: .0, b: .45, lo: 1.0, hi: 2.5, kind: 'slit' });
  } else {
    opsE.push({ a: -5.55, b: -4.25, lo: base + .02, hi: base + 2.35, kind: 'door' });
    opsE.push({ a: -2.75, b: -1.4, lo: base + .9, hi: base + 2.35, kind: 'window' });
  }
  wallWith(b, { axis: 'v', fixed: 9.27, from: -7.0, to: 1.2, thick: .26, y0: n === 0 ? -.4 : base, y1: top, openings: opsE, color: CREAM });
  for (const o of opsE) windowDressing(ab || b, { axis: 'v', fixed: 9.27, o, outward: 1, edge: 1 });
}

function rearWalls(b, n, ab = null) {
  const base = n * P.FLOOR_H, top = base + P.FLOOR_H;
  // step walls and narrow rear block
  wallWith(b, { axis: 'u', fixed: 1.2, from: 6.4, to: 9.4, thick: .26, y0: base, y1: top, color: CREAM });
  wallWith(b, { axis: 'u', fixed: 1.2, from: -9.4, to: -6.4, thick: .26, y0: base, y1: top, color: CREAM });
  wallWith(b, { axis: 'v', fixed: 6.4, from: 1.2, to: 4.8, thick: .26, y0: base, y1: top, color: CREAM });
  wallWith(b, { axis: 'v', fixed: -6.4, from: 1.2, to: 4.8, thick: .26, y0: base, y1: top, color: CREAM });
  const ops = [];
  if (n >= 0) for (const u of [-4.3, -2.2, 2.2, 4.3]) if (n > 0) ops.push({ a: u - .38, b: u + .38, lo: base + 1.15, hi: base + 2.45, kind: 'slit' });
  wallWith(b, { axis: 'u', fixed: 4.8, from: -6.4, to: 6.4, thick: .26, y0: base, y1: top, openings: ops, color: CREAM });
  for (const o of ops) windowDressing(ab || b, { axis: 'u', fixed: 4.8, o, outward: 1, edge: 4 });
}

// Terrace/penthouse at floor 7 (attico) on top of the floor-6 roof
function buildAttico(b, atlas, ab = null) {
  const y = P.floorY(7), T = P.TERRACE_7, pent = P.PENTHOUSE;
  // floor slab that caps floor 6 (wide block + narrow block), above it the roof terrace
  b.box(18.8, .24, 8.2, 0, y - .12, -2.9, '#d8cfbc');
  b.box(12.8, .24, 3.6, 0, y - .12, 3.0, '#d8cfbc');
  // structural overhang carrying the north strip of the roof terrace over the balconies below
  b.box(17.8, .22, 1.4, 0, y - .11, -7.7, '#d7cfbf');
  // ochre parapet around the terrace (visible in the attic photo: full-height ochre wall with a pale coping)
  const par = (u0, u1, v0, v1, edge) => {
    const draw = () => {
      const t = ab || b;
      t.box(u1 - u0, 1.08, v1 - v0, (u0 + u1) / 2, y + .54, (v0 + v1) / 2, TAUPE);
      t.box(u1 - u0, .07, v1 - v0, (u0 + u1) / 2, y + 1.11, (v0 + v1) / 2, TAUPE_L);
    };
    if (ab?.record) {
      const horizontal = (u1 - u0) >= (v1 - v0);
      const p0 = horizontal ? [u0, (v0 + v1) / 2] : [(u0 + u1) / 2, v0], p1 = horizontal ? [u1, (v0 + v1) / 2] : [(u0 + u1) / 2, v1];
      ab.record('parapet', { edge, p0, p1, y0: y, y1: y + 1.15 }, draw);
    } else draw();
  };
  par(-8.9, 8.9, -8.4, -8.26, 0);          // north edge (street facade support)
  par(-8.9, -8.76, -8.4, -1.5, 7);         // west edge (west gable)
  par(8.76, 8.9, -8.4, -1.5, 1);           // east edge (east gable)
  par(-8.9, -6.8, -1.63, -1.5, 0);         // south edge of west terrace strip
  par(2.8, 8.9, -1.63, -1.5, 0);           // south edge of east terrace strip
  // penthouse shell: cream walls with large sliding glass doors on the terrace
  const top = P.ROOF_Y;
  wallWith(b, { axis: 'u', fixed: pent.v0, from: pent.u0, to: pent.u1, thick: .22, y0: y, y1: top, openings: [{ a: -1.4, b: 1.6, lo: y + .02, hi: y + 2.4, kind: 'door' }], color: CREAM_LIT });
  wallWith(b, { axis: 'v', fixed: pent.u1, from: pent.v0, to: pent.v1, thick: .22, y0: y, y1: top, openings: [{ a: -4.4, b: -2.4, lo: y + .02, hi: y + 2.4, kind: 'door' }, { a: -5.08, b: -4.66, lo: y + .9, hi: y + 2.2, kind: 'window' }], color: CREAM });
  wallWith(b, { axis: 'v', fixed: pent.u0, from: pent.v0, to: pent.v1, thick: .22, y0: y, y1: top, openings: [{ a: -4.4, b: -3.6, lo: y + .95, hi: y + 2.2, kind: 'window' }], color: CREAM });
  windowDressing(b, { axis: 'u', fixed: pent.v0, o: { a: -1.4, b: 1.6, lo: y + .02, hi: y + 2.4, kind: 'door' }, outward: -1 });
  windowDressing(b, { axis: 'v', fixed: pent.u1, o: { a: -4.4, b: -2.4, lo: y + .02, hi: y + 2.4, kind: 'door' }, outward: 1 });
  windowDressing(b, { axis: 'v', fixed: pent.u1, o: { a: -5.08, b: -4.66, lo: y + .9, hi: y + 2.2, kind: 'window' }, outward: 1 });
  windowDressing(b, { axis: 'v', fixed: pent.u0, o: { a: -4.4, b: -3.6, lo: y + .95, hi: y + 2.2, kind: 'window' }, outward: -1 });
  // roof slab
  b.box(pent.u1 - pent.u0 + .5, .18, pent.v1 - pent.v0 + .5, (pent.u0 + pent.u1) / 2, top + .09, (pent.v0 + pent.v1) / 2, '#d7cfbf');
  // photovoltaic roof array over the penthouse (dark panels in a grid)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const u = -5.3 + i * 2.1, v = -4.0 + j * 1.75;
    b.card('solar', 1.95, 1.6, u, top + .26, v, 0, -Math.PI / 2);
  }
  // photovoltaic fascia above the penthouse north wall (the band seen in the attic photos)
  for (let i = 0; i < 5; i++) {
    const u = -5.6 + i * 1.72;
    b.box(1.62, 1.02, .08, u, y + 2.62, pent.v0 - .22, '#1a2740');
    b.card('solar', 1.58, .98, u, y + 2.62, pent.v0 - .265, Math.PI);
  }
  b.box(8.6, .1, .16, -1.9, y + 3.12, pent.v0 - .2, '#3a3d42');
  // railing / parapet inner face on the east side where the AC unit stands
  b.box(.55, .72, .32, 7.9, y + .38, -4.7, '#e9e6de');              // outdoor unit
  b.box(.45, .42, .04, 7.9, y + .42, -4.52, '#b9b6ad');
  // little roof over the stair core (narrow block) + its solar array
  b.box(12.9, .2, 3.7, 0, top + .1, 3.0, '#d7cfbf');
  for (let i = 0; i < 5; i++) b.card('solar', 2.2, 2.6, -5.0 + i * 2.5, top + .23, 3.0, 0, -Math.PI / 2);
}

function buildExteriorB(b, atlas, ab = null) {
  // street facade floors 0..6, side gables and rear walls
  for (let n = 0; n <= 6; n++) { bStreetFloor(b, atlas, n, {}, ab); gableFloor(b, n, ab); rearWalls(b, n, ab); }
  // rear narrow block ground floor wall drawn in rearWalls? rearWalls(0) skips ops but wallWith still called? ensure ground closure:
  // (rearWalls draws all rear walls for every n including 0)
  for (let n = 1; n <= 6; n++) { gableBalconyFloor(b, n, -1, -9.4, -6.3, -3.7, -3.1, -0.5, ab); gableBalconyFloor(b, n, 1, 9.4, -6.3, -3.7, -3.1, -0.5, ab); }
  buildAttico(b, atlas, ab);
  // main cornice and gable coping
  b.box(19.0, .18, .34, 0, P.floorY(7) - .02, -7.0, '#d9d1c1');
  b.box(.34, .18, 8.4, -9.4, P.floorY(7) - .02, -2.9, '#d9d1c1');
  b.box(.34, .18, 8.4, 9.4, P.floorY(7) - .02, -2.9, '#d9d1c1');
  // street front: low taupe wall with mailboxes, pedestrian gate, garage door, then the parking court entrance west
  streetFront(b);
}

function streetFront(b) {
  // low taupe plinth wall with pale coping east of the entrance bay (photo: low wall runs from the mailboxes eastwards)
  const plinth = (u0, u1) => {
    if (u1 - u0 < .05) return;
    b.box(u1 - u0, 1.12, .14, (u0 + u1) / 2, .56, -7.2, '#b9a48a');
    b.box(u1 - u0 + .04, .09, .22, (u0 + u1) / 2, 1.165, -7.2, '#d2c3ab');
  };
  plinth(-4.25, 9.4);
  // mailbox pier just east (left from the street) of the pedestrian gate
  b.box(1.03, 1.78, .24, -4.765, .89, -7.19, '#b9a48a');
  b.box(1.08, .09, .32, -4.765, 1.825, -7.19, '#d2c3ab');
  b.card('letterbox', .78, 1.04, -4.79, 1.2, -7.322, Math.PI);
  b.card('intercom', .16, .22, -5.33, 1.46, -7.122, Math.PI);
  // stone apron in front of the garage door (car ramp crossing the pavement)
  b.box(2.9, .035, .55, -7.82, .018, -7.52, '#cfccc3');
  // hedge wrapping the north-west corner between garage door and the plaque pier
  const hg = (u0, u1, v0, v1, hgt = .85) => {
    b.box(u1 - u0, .24, v1 - v0, (u0 + u1) / 2, .12, (v0 + v1) / 2, '#6c655a');
    b.box(u1 - u0 - .06, hgt, v1 - v0 - .06, (u0 + u1) / 2, .24 + hgt / 2, (v0 + v1) / 2, '#355a35');
    b.box(u1 - u0 - .03, .15, v1 - v0 - .03, (u0 + u1) / 2, .24 + hgt + .05, (v0 + v1) / 2, '#3f6a3d');
  };
  hg(-9.82, -9.42, -6.92, -5.75, .82);
  // taupe pier with the house plaque, west of the corner hedge
  b.box(.72, 1.95, .3, -10.32, .975, -7.18, '#a58d72');
  b.box(.8, .09, .38, -10.32, 1.995, -7.18, '#c9b89e');
  b.card('plaque34', .5, .35, -10.32, 1.42, -7.335, Math.PI);
  // white low wall + green mesh fence (bins behind) between the plaque pier and the white pillar
  b.box(3.3, .68, .22, -12.32, .34, -7.2, '#d9d4c8');
  b.box(3.34, .07, .28, -12.32, .715, -7.2, '#ece8de');
  const fenceU = (ua, ub, v, y0, y1, col = '#284b3a', step = .14) => {
    const a = Math.min(ua, ub), c = Math.max(ua, ub);
    for (let u = a; u <= c + .01; u += step) b.box(.026, y1 - y0, .026, Math.min(u, c), (y0 + y1) / 2, v, col);
    for (const y of [y0, (y0 + y1) / 2, y1]) b.box(c - a, .045, .045, (a + c) / 2, y, v, col);
  };
  fenceU(-13.95, -10.68, -7.2, .74, 1.78);
  for (const u of [-13.95, -12.9, -11.8, -10.68]) b.box(.075, 1.82, .075, u, .91, -7.2, '#284b3a');
  // two wheelie bins / cages in the little yard behind the fence
  for (const [u, col] of [[-12.35, '#7f8587'], [-11.25, '#6f7678']]) {
    b.box(1.0, 1.05, .95, u, .555, -6.25, col);
    b.box(1.04, .07, .99, u, 1.115, -6.25, '#3c4a42');
    for (let k = 1; k <= 3; k++) b.box(.92, .03, .02, u, .25 * k, -6.735, '#4f5658');
  }
  // white stone pillar with intercom beside the car gate
  b.box(.58, 2.05, .55, -14.28, 1.025, -7.16, '#e2dfd6');
  b.box(.66, .09, .63, -14.28, 2.095, -7.16, '#f0ede5');
  b.card('intercom', .14, .2, -14.28, 1.38, -7.446, Math.PI);
  // big green sliding car gate and fixed fence along the street edge of the parking court
  fenceU(-18.9, -14.62, -7.2, .14, 1.78, '#284b3a', .16);
  for (const [y, h] of [[.12, .13], [1.78, .09], [.92, .055]]) b.box(4.32, h, .07, -16.76, y, -7.2, '#284b3a');
  for (const u of [-14.62, -15.9, -17.6, -18.9]) b.box(.09, 1.84, .09, u, .92, -7.2, '#284b3a');
  b.box(.36, .5, .025, -15.55, 1.18, -7.26, '#e9e5d8');                  // small sign on the gate
  b.box(.28, .12, .028, -15.55, 1.1, -7.275, '#2e5d8c');
  fenceU(-22.2, -18.95, -7.2, .14, 1.78, '#284b3a', .16);
  for (const u of [-19.0, -20.1, -21.2, -22.2]) b.box(.09, 1.84, .09, u, .92, -7.2, '#284b3a');
  // paved parking court west of B and the paved strip along its west side
  b.box(12.8, .075, 5.3, -15.82, .0245, -4.45, '#8b8c8a');
  b.box(12.55, .09, 10.0, -15.82, .027, 3.2, '#858684');
  for (let k = 0; k < 5; k++) b.box(.09, .012, 4.5, -21.8 + k * 2.55, .068, -4.5, '#d9d6cc');
  // fixed hedge along the east gable end (away from the street)
  hg(9.48, 9.85, -6.5, -5.4, .78);
}

// Rear building A: twin of B, slightly different footprint; white side walls, boxed balconies on both gables and on the
// south/rear facade (as in the aerial imagery), photovoltaic roof.
function buildExteriorA(b, atlas) {
  const u0 = -8.8, u1 = 8.6, v0 = 8.1, v1 = 18.6, H = 21.0;
  // walls
  for (const [axis, fixed, f0, f1] of [['u', v0, u0, u1], ['u', v1, u0, u1], ['v', u0, v0, v1], ['v', u1, v0, v1]])
    wallWith(b, { axis, fixed, from: f0, to: f1, thick: .26, y0: -.4, y1: H, color: CREAM });
  // north facade towards the street/B: narrow slit windows and a taupe vertical pier
  for (let n = 1; n <= 6; n++) {
    const base = n * P.FLOOR_H;
    for (const u of [-7.4, -6.1, -4.8, 4.6, 5.9, 7.2]) {
      const lo = base + (n % 2 ? 1.05 : .95), hi = base + 2.5;
      b.box(.42, hi - lo, .04, u, (lo + hi) / 2, v0 - .145, '#26343d');
      for (const s of [-1, 1]) b.box(.06, hi - lo, .07, u + s * .24, (lo + hi) / 2, v0 - .16, FRAME);
      b.box(.58, .07, .09, u, hi + .03, v0 - .16, FRAME); b.box(.64, .07, .18, u, lo - .04, v0 - .18, '#d7d2c7');
    }
  }
  for (let n = 0; n <= 6; n++) {
    const base = n * P.FLOOR_H, top = base + P.FLOOR_H;
    // west gable: two boxed balcony stacks with door/window behind
    const opsW = n === 0 ? [{ a: 10.1, b: 10.55, lo: 1.0, hi: 2.5, kind: 'slit' }, { a: 12.1, b: 12.55, lo: 1.0, hi: 2.5, kind: 'slit' }, { a: 15.2, b: 15.65, lo: 1.0, hi: 2.5, kind: 'slit' }]
      : [{ a: 9.1, b: 10.1, lo: base + .02, hi: base + 2.35, kind: 'door' }, { a: 12.5, b: 13.8, lo: base + .9, hi: base + 2.35, kind: 'window' }];
    wallWith(b, { axis: 'v', fixed: u0 - .13, from: v0, to: v1, thick: .26, y0: n === 0 ? -.4 : base, y1: top, openings: opsW, color: CREAM_LIT });
    for (const o of opsW) windowDressing(b, { axis: 'v', fixed: u0 - .13, o, outward: -1 });
    // east gable
    const opsE = n === 0 ? [{ a: 10.1, b: 10.55, lo: 1.0, hi: 2.5, kind: 'slit' }, { a: 12.1, b: 12.55, lo: 1.0, hi: 2.5, kind: 'slit' }, { a: 15.2, b: 15.65, lo: 1.0, hi: 2.5, kind: 'slit' }]
      : [{ a: 9.3, b: 10.3, lo: base + .02, hi: base + 2.35, kind: 'door' }, { a: 12.5, b: 13.8, lo: base + .9, hi: base + 2.35, kind: 'window' }];
    wallWith(b, { axis: 'v', fixed: u1 + .13, from: v0, to: v1, thick: .26, y0: n === 0 ? -.4 : base, y1: top, openings: opsE, color: CREAM });
    for (const o of opsE) windowDressing(b, { axis: 'v', fixed: u1 + .13, o, outward: 1 });
    // south facade: windows/slits (ground garage doors)
  }
  b.box(1.15, H, .7, -3.0, H / 2, v0 - .35, TAUPE);
  b.box(.26, H - .4, .16, -2.1, H / 2, v0 - .16, BRONZE); b.box(.26, H - .4, .16, 2.4, H / 2, v0 - .16, BRONZE);
  for (const u of [-6.6, 3.2]) { b.box(2.3, 2.25, .1, u, 1.13, v0 - .145, TAUPE_D); for (let k = 1; k <= 4; k++) b.box(2.26, .03, .03, u, k * .45, v0 - .2, '#6d5846'); }
  // gable balconies + windows/doors on the south face behind them
  for (let n = 1; n <= 6; n++) {
    const base = n * P.FLOOR_H;
    // boxed stacks on west and east gables (two per side along v)
    for (const [side, uWall] of [[-1, u0], [1, u1]]) {
      for (const [va, vb] of [[8.8, 11.4], [12.0, 14.6]]) {
        const d = vb - va, vc = (va + vb) / 2, uc = uWall + side * .75;
        b.box(1.5, .22, d, uc, base - .11, vc, TAUPE);
        b.box(1.38, .035, d - .04, uc, base + .018, vc, TILE);
        b.box(.16, 1.05, d, uWall + side * 1.42, base + .525, vc, TAUPE);
        b.box(.2, .07, d + .02, uWall + side * 1.42, base + 1.08, vc, TAUPE_L);
        for (const v of [va, vb]) { b.box(1.5, 1.05, .16, uc, base + .525, v, TAUPE); b.box(1.54, .07, .2, uc, base + 1.08, v, TAUPE_L); }
      }
    }
    // south facade: two boxed stacks and tall windows behind
    for (const [a, c] of [[-7.5, -3.2], [-2.5, 1.8]]) {
      const w = c - a, uc = (a + c) / 2;
      b.box(w, .22, 1.4, uc, base - .11, v1 + .7, TAUPE);
      b.box(w - .04, .035, 1.28, uc, base + .018, v1 + .66, TILE);
      b.box(w, 1.05, .16, uc, base + .525, v1 + 1.32, TAUPE);
      b.box(w + .02, .07, .2, uc, base + 1.08, v1 + 1.32, TAUPE_L);
      for (const u of [a, c]) { b.box(.16, 1.05, 1.32, u, base + .525, v1 + .66, TAUPE); b.box(.2, .07, 1.36, u, base + 1.08, v1 + .66, TAUPE_L); }
      const du = a + w * .32, wu = a + w * .72;
      b.box(1.25, 2.3, .04, du, base + 1.17, v1 + .145, '#26343d');
      for (const s of [-1, 1]) b.box(.07, 2.32, .09, du + s * .66, base + 1.17, v1 + .16, FRAME);
      b.box(1.4, .08, .1, du, base + 2.36, v1 + .16, FRAME);
      b.box(.95, 1.45, .04, wu, base + 1.62, v1 + .145, '#26343d');
      for (const s of [-1, 1]) b.box(.06, 1.5, .09, wu + s * .5, base + 1.62, v1 + .16, FRAME);
      b.box(1.1, .08, .1, wu, base + 2.4, v1 + .16, FRAME); b.box(1.16, .08, .18, wu, base + .86, v1 + .18, '#d7d2c7');
    }
    for (const u of [4.4, 6.6]) {
      const lo = base + .95, hi = base + 2.35;
      b.box(.45, hi - lo, .04, u, (lo + hi) / 2, v1 + .145, '#26343d');
      for (const s of [-1, 1]) b.box(.06, hi - lo, .09, u + s * .25, (lo + hi) / 2, v1 + .16, FRAME);
      b.box(.6, .08, .1, u, hi + .04, v1 + .16, FRAME); b.box(.66, .08, .18, u, lo - .04, v1 + .18, '#d7d2c7');
    }
  }
  // flat roof with parapet and solar array
  b.box(u1 - u0 + .3, .22, v1 - v0 + .3, (u0 + u1) / 2, H + .11, (v0 + v1) / 2, '#d7cfbf');
  b.box(u1 - u0 + .35, .55, .18, (u0 + u1) / 2, H + .38, v0 - .14, CREAM_LIT);
  b.box(u1 - u0 + .35, .55, .18, (u0 + u1) / 2, H + .38, v1 + .14, CREAM);
  b.box(.18, .55, v1 - v0 + .35, u0 - .14, H + .38, (v0 + v1) / 2, CREAM_LIT);
  b.box(.18, .55, v1 - v0 + .35, u1 + .14, H + .38, (v0 + v1) / 2, CREAM);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) b.card('solar', 3.9, 2.1, -6.2 + i * 4.2, H + .24, v0 + 1.45 + j * 2.3, 0, -Math.PI / 2);
}

// ------------------------------------------------------------------ interior shell
function buildInteriorShell(b, atlas) {
  const T = .13, WT = .12;
  // ground slab under the whole footprint (no terrain/grass showing through the stairwell or the core)
  b.box(18.8, .12, 8.2, 0, -.032, -2.9, '#8f8d88');
  b.box(12.8, .12, 3.6, 0, -.032, 3.0, '#8f8d88');
  // floors and ceilings over every walkable flat rectangle; partitions generated from the plan
  for (let n = 0; n <= P.TOP_FLOOR; n++) {
    const base = P.floorY(n), ceilY = base + P.FLOOR_H - .12;
    const plain = [];
    if (n === 0) plain.push(['lobby', P.LOBBY, P.FLOOR_COLORS.lobby], ['landing', P.LANDING, P.FLOOR_COLORS.landing]);
    else if (n === 1 || n === 2 || n === 4 || n === 5) plain.push(['landing', P.LANDING, P.FLOOR_COLORS.landing]);
    else {
      plain.push(['landing', P.LANDING, P.FLOOR_COLORS.landing]);
      for (const r of P.APTS[n].rooms) plain.push([r.name, r.rect, r.kind === 'bath' ? P.FLOOR_COLORS.tile : (n === 7 ? P.FLOOR_COLORS.parquetLight : P.FLOOR_COLORS.parquet)]);
    }
    // terraces
    if (n === 3 || n === 6) for (const r of P.APTS[n].terraces) plain.push(['terrace', r.rect, P.FLOOR_COLORS.terrace]);
    if (n === 7) for (const r of TERRACE7_RECTS) plain.push(['terrace', r, P.FLOOR_COLORS.terrace]);

    for (const [name, rect, col] of plain) {
      const [u0, u1, v0, v1] = rect, w = u1 - u0, d = v1 - v0, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
      if (name === 'terrace') {
        // small tile pattern on terraces; floors 3 and 6 stand on the balcony slab drawn outside, the attic floor is drawn here
        if (n === 7) b.box(w, .04, d, uc, base + .01, vc, col);
        const yy = n === 7 ? base + .034 : base + .039;
        for (let x = u0; x < u1 - .05; x += .9) b.box(.015, .006, d, x, yy, vc, '#b09672');
        for (let z = v0; z < v1 - .05; z += .9) b.box(w, .006, .015, uc, yy, z, '#b09672');
        continue;
      }
      b.box(w, .14, d, uc, base - .07, vc, '#d8d0c1');                    // slab
      b.box(w, .035, d, uc, base + .018, vc, col);
      if (name !== 'lobby' && name !== 'landing' && name !== 'bath') {
        // parquet strip direction: thin dark seams
        for (let z = v0 + .25; z < v1 - .05; z += .32) b.box(w - .04, .006, .012, uc, base + .037, z, '#b2844f');
      }
      if (name === 'bath') {
        for (let z = v0 + .3; z < v1 - .05; z += .3) b.box(w - .04, .005, .012, uc, base + .037, z, '#9e9c98');
        for (let x = u0 + .3; x < u1 - .05; x += .3) b.box(.012, .005, d - .04, x, base + .037, vc, '#9e9c98');
      }
      // ceiling (white) with a round ceiling lamp; not over terraces or stair opening
      if (name !== 'landing') {
        b.box(w, .1, d, uc, ceilY, vc, P.FLOOR_COLORS.ceiling);
        b.cyl(.13, .13, .035, uc, ceilY - .065, vc, '#f6f3ec', 14);
        b.glow(.2, .012, .2, uc, ceilY - .086, vc, '#fff3d6');
      }
    }
    // landing ceilings (with skylight over the stair)
    b.box(8.4, .1, 1.3, 0, ceilY, -.85, P.FLOOR_COLORS.ceiling);
    b.cyl(.1, .1, .03, 0, ceilY - .065, -.85, '#f6f3ec', 12);
    b.glow(.16, .01, .16, 0, ceilY - .082, -.85, '#fff3d6');

    // generated partitions (skipping facade perimeter and door openings)
    const walls = P.interiorWalls(n);
    for (const w of walls) {
      const horiz = Math.abs(w.v0 - w.v1) < 1e-3, len = horiz ? Math.abs(w.u1 - w.u0) : Math.abs(w.v1 - w.v0);
      if (len < .02) continue;
      const uc = (w.u0 + w.u1) / 2, vc = (w.v0 + w.v1) / 2;
      if (horiz) {
        b.box(len + T, P.FLOOR_H - .09, T, uc, base + (P.FLOOR_H - .09) / 2, vc, P.FLOOR_COLORS.wall);
        b.box(len + T, .1, T + .025, uc, base + .05, vc, P.FLOOR_COLORS.skirting);
      } else {
        b.box(T, P.FLOOR_H - .09, len + T, uc, base + (P.FLOOR_H - .09) / 2, vc, P.FLOOR_COLORS.wall);
        b.box(T + .025, .1, len + T, uc, base + .05, vc, P.FLOOR_COLORS.skirting);
      }
    }
  }
  // thresholds under every door connector (bridge the exterior wall depth and hide floor gaps)
  for (let n = 0; n <= P.TOP_FLOOR; n++) {
    const base = P.floorY(n);
    const list = n === 0 ? [P.DOOR_ENTRY] : (P.APTS[n] ? P.APTS[n].doors.map(d => d.rect) : []);
    for (const r of list) {
      const w = r[1] - r[0], d = r[3] - r[2];
      b.box(w, .008, d, (r[0] + r[1]) / 2, base + .036, (r[2] + r[3]) / 2, '#cfc8ba');
    }
  }
  // lintels above the opened doorways of the flats (the wall generator leaves full-height gaps for walking)
  for (const n of P.APARTMENT_FLOORS) {
    const base = P.floorY(n), topY = base + P.FLOOR_H - .09, col = P.FLOOR_COLORS.wall;
    for (const d of P.APTS[n].doors) {
      if (d.name.startsWith('terrace')) continue;
      const [u0, u1, v0, v1] = d.rect, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
      const doorTop = base + (d.name === 'entry' ? 2.2 : 2.05);
      const headH = topY - doorTop; if (headH < .02) continue;
      if (u1 - u0 > v1 - v0) b.box(u1 - u0 + .02, headH, .13, uc, doorTop + headH / 2, vc, col);
      else b.box(.13, headH, v1 - v0 + .02, uc, doorTop + headH / 2, vc, col);
    }
  }
  // lift call buttons on the landing wall beside every lift door
  for (let n = 0; n <= P.TOP_FLOOR; n++) {
    const y = P.floorY(n);
    b.box(.11, .2, .035, .42, y + 1.35, -.295, '#484b4e');
    b.glow(.032, .032, .012, .42, y + 1.39, -.315, '#ffd58a');
    b.box(.055, .035, .015, .42, y + 1.29, -.315, '#c9ccd0');
  }

  // ---- core walls of the stairwell / lift shaft (drawn for all floors, full height)
  const coreWall = (u0, u1, v0, v1, y0, y1, col = P.FLOOR_COLORS.wall) => b.box(u1 - u0, y1 - y0, v1 - v0, (u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2, col);
  coreWall(-2.73, -2.6, -.2, 4.7, 0, P.ROOF_Y - .1, CREAM_LIT);
  coreWall(2.4, 2.53, -.2, 4.7, 0, P.ROOF_Y - .1, CREAM_LIT);
  coreWall(-2.6, 2.4, 4.7, 4.83, 0, P.ROOF_Y - .1, CREAM_LIT);
  // core north wall at v=-0.2 with openings for both stair flights and the lift door
  for (const [a, c] of [[-4.2, -2.55], [-1.5, -1.35], [-0.25, 0.55], [1.65, 4.2]]) coreWall(a, c, -.27, -.13, 0, P.ROOF_Y - .1, CREAM_LIT);
  // lift shaft enclosure
  coreWall(0.28, 0.35, -.2, 4.7, 0, P.ROOF_Y - .1, '#d8d4cb');
  coreWall(1.85, 1.92, -.2, 4.7, 0, P.ROOF_Y - .1, '#d8d4cb');
  coreWall(0.35, 1.85, 1.6, 1.72, 0, P.ROOF_Y - .1, '#d8d4cb');
  // lift door frame at every floor
  for (let n = 0; n <= P.TOP_FLOOR; n++) {
    const y = P.floorY(n);
    b.box(.1, 2.3, .16, P.LIFT_DOOR.u0 - .05, y + 1.15, -.2, '#c5c3bd');
    b.box(.1, 2.3, .16, P.LIFT_DOOR.u1 + .05, y + 1.15, -.2, '#c5c3bd');
    b.box(1.3, .12, .16, 1.1, y + 2.3, -.2, '#c5c3bd');
  }
  // ---- stair flights: drawn as real steps, the walker uses the matching ramps
  const steps = 9, H = P.FLOOR_H, rise = H / (2 * steps), len = 4.2 / steps;
  for (let n = 0; n < P.FLOORS; n++) {
    const base = P.floorY(n);
    for (let i = 0; i < steps; i++) {
      const vMidA = P.STAIR_A[3] - (i + .5) * len, vMidB = P.STAIR_B[2] + (i + .5) * len;
      const hA = (steps - i) * rise, hB = (steps - i) * rise;
      // flight A: landing (v=-0.2) -> mid landing (v=4.0), rising towards +v
      b.box(1.05, hA, len + .01, (-2.55 + -1.5) / 2, base + hA / 2, vMidA, '#cfcbc1');
      b.box(1.05, .03, len + .02, (-2.55 + -1.5) / 2, base + hA + .006, vMidA, '#dedad1');
      // flight B: mid landing (v=4.0) -> next landing (v=-0.2), rising towards -v
      b.box(1.1, hB, len + .01, (-1.35 + -0.25) / 2, base + H / 2 + hB / 2, vMidB, '#cfcbc1');
      b.box(1.1, .03, len + .02, (-1.35 + -0.25) / 2, base + H / 2 + hB + .006, vMidB, '#dedad1');
    }
    // mid landing
    b.box(2.3, .16, .7, -1.4, base + H / 2 - .08, 4.35, '#c9c5bc');
    b.box(2.3, .03, .7, -1.4, base + H / 2 + .016, 4.35, '#dedad1');
    // handrails / balustrades along the flights (visible barriers at the walkable edges)
    const rail = (u, v0, v1, y0, y1) => {
      b.box(.05, .05, Math.hypot(v1 - v0, y1 - y0), u, (y0 + y1) / 2, (v0 + v1) / 2, '#5b5e62', 0, 0, Math.atan2(y1 - y0, v1 - v0));
      const k = 4; for (let j = 0; j <= k; j++) { const t = j / k, vv = v0 + (v1 - v0) * t, yy = y0 + (y1 - y0) * t; b.box(.035, .9, .035, u, yy - .45, vv, '#5b5e62'); }
    };
    rail(-2.52, -.2, 4.0, base + .9, base + H / 2 + .9);
    rail(-1.47, -.2, 4.0, base + .9, base + H / 2 + .9);
    rail(-.28, -.2, 4.0, base + H / 2 + .9, base + H + .9);
    rail(-1.32, -.2, 4.0, base + H / 2 + .9, base + H + .9);
    // side wall between the two flights (low stringer) and at the mid landing
    b.box(.1, .95, .1, -1.4, base + H / 2 - .3, 4.0, '#c9c5bc');
    b.box(.05, .04, 4.2, -1.4, base + H / 2 * 1 + .95, 1.9, '#5b5e62');
  }
  // stair roof skylight (glowing panel at the top of the stairwell)
  b.glow(2.0, .03, 3.6, -1.35, P.ROOF_Y - .28, 2.1, '#f2f5f7');
  // ---- lobby furnishings: mailboxes, notice board, lift mirror, garage doors inside
  b.card('letterbox', .82, 1.08, -6.42, 1.35, -2.2, Math.PI / 2);
  b.card('notice', .6, .82, 4.08, 1.55, -3.6, -Math.PI / 2);
  b.box(.08, 1.9, 2.4, 4.14, .95, 2.6, '#9c8267');
  // apartment entrance doors: frames + open white leaves (visited floors) or closed doors mounted on the wall (other floors)
  for (let n = 1; n <= P.TOP_FLOOR; n++) {
    const base = P.floorY(n);
    closedDoor(b, -2.8, base, 1.0, 2.2);                        // neighbour door, west side of the landing wall
    if (n === 1 || n === 2 || n === 4 || n === 5) closedDoor(b, 1.45, base, 1.0, 2.2);
    if (P.APARTMENT_FLOORS.includes(n)) { const dr = P.APTS[n].doors.find(d => d.name === 'entry').rect; doorFrame(b, (dr[0] + dr[1]) / 2, base, -1.5, dr[1] - dr[0] - .04, 2.2, true); }
    b.card(n === 3 ? 'doorPlate' : 'doorPlateB', .34, .12, 2.3, base + 1.72, -1.42, 0);
  }
  // interior door frames in flats (white architraves around connector openings, purely decorative)
  for (const n of P.APARTMENT_FLOORS) {
    const base = P.floorY(n);
    for (const d of P.APTS[n].doors) {
      if (d.name === 'entry') continue;
      const [u0, u1, v0, v1] = d.rect, horiz = (u1 - u0) > (v1 - v0);
      // draw a slim white frame on the wall line nearest the connector midpoint
      const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
      if (v0 < -6 && v1 > -7) continue; // terrace door frame handled by facade
      if (Math.abs(uc + 1.4) < .3 && d.name === 'bathDoor') doorFrameAt(b, -1.4, vc, base, Math.abs(v1 - v0) - .1, 2.05, 'v');
      else if (Math.abs(uc + 3.6) < .3 && d.name === 'leftBedDoor') doorFrameAt(b, -3.6, vc, base, Math.abs(v1 - v0) - .1, 2.05, 'v');
      else if (Math.abs(uc - 4.6) < .3 && d.name === 'rightBedDoor') doorFrameAt(b, 4.6, vc, base, Math.abs(v1 - v0) - .1, 2.05, 'v');
      else if (Math.abs(uc - 5.2) < .3 && d.name === 'bedDoor') doorFrameAt(b, 5.2, vc, base, Math.abs(v1 - v0) - .1, 2.05, 'v');
      else if (Math.abs(uc - 0.6) < .3 && d.name === 'bathDoor') doorFrameAt(b, 0.6, vc, base, Math.abs(v1 - v0) - .1, 2.05, 'v');
      else if (Math.abs(uc + 3.0) < .3 && d.name === 'bedDoor') doorFrameAt(b, -3.0, vc, base, Math.abs(v1 - v0) - .1, 2.05, 'v');
      else if (Math.abs(uc + 5.2) < .3 && d.name === 'ensuiteDoor') doorFrameAt(b, -5.2, vc, base, Math.abs(v1 - v0) - .1, 2.05, 'v');
    }
  }
}
const TERRACE7_RECTS = [P.TERRACE_7.north, P.TERRACE_7.west, P.TERRACE_7.east];

function closedDoor(b, u, base, w, h) {
  // door mounted proud of the landing-side wall face (v = -1.435) so it never sits inside the wall
  const face = -1.43;
  b.box(.09, h + .1, .05, u - w / 2 - .045, base + (h + .1) / 2, face + .025, FRAME);
  b.box(.09, h + .1, .05, u + w / 2 + .045, base + (h + .1) / 2, face + .025, FRAME);
  b.box(w + .18, .09, .05, u, base + h + .045, face + .025, FRAME);
  b.box(w - .03, h - .04, .045, u, base + (h - .04) / 2, face + .035, DOOR);
  b.box(w - .24, h * .32, .02, u, base + h * .7, face + .067, '#e1dfda');
  b.box(w - .24, h * .32, .02, u, base + h * .3, face + .067, '#e1dfda');
  b.box(.05, .05, .07, u + w / 2 - .17, base + 1.03, face + .085, '#7d7f82');
}
function doorFrame(b, u, base, v, w, h, open) {
  // open door in a wall opening along u at fixed v (visited flats): frame around the gap + white leaf swung into the flat
  b.box(.09, h + .08, .17, u - w / 2 - .04, base + (h + .08) / 2, v, FRAME);
  b.box(.09, h + .08, .17, u + w / 2 + .04, base + (h + .08) / 2, v, FRAME);
  b.box(w + .17, .09, .17, u, base + h + .04, v, FRAME);
  b.box(.05, h - .05, .92, u - w / 2 + .02, base + (h - .05) / 2, v - .47, DOOR);
  b.box(.07, .06, .12, u - w / 2 + .02, base + 1.02, v - .9, '#7d7f82');
}
function doorFrameAt(b, u, vc, base, shade, h, axis) {
  // frame on a wall along v at fixed u
  b.box(.17, h + .06, .09, u, base + (h + .06) / 2, vc - shade / 2 - .04, FRAME);
  b.box(.17, h + .06, .09, u, base + (h + .06) / 2, vc + shade / 2 + .04, FRAME);
  b.box(.17, .09, shade + .17, u, base + h + .03, vc, FRAME);
}

function buildLiftCabin(b) {
  // local coords centred on the cabin footprint (u 1.1, v .7), floor at y=0
  const u = 1.1, v = .7;
  const steel = '#c7c9c8', wallp = '#eeede9';
  b.box(1.5, .08, 1.6, u, -.04, v, '#8c8f90');                       // floor
  b.box(1.46, .02, 1.56, u, .012, v, '#b9b6af');                     // floor finish
  b.box(1.46, 2.35, .06, u, 1.175, v + .78, wallp);                  // rear wall (south)
  b.box(.06, 2.35, 1.6, u - .72, 1.175, v, steel);
  b.box(.06, 2.35, 1.6, u + .72, 1.175, v, steel);
  b.box(1.5, .08, 1.6, u, 2.38, v, '#d7d6d1');                       // ceiling
  b.glow(.7, .02, .7, u, 2.33, v, '#fff3d2');
  b.box(1.3, .04, .04, u, 1.0, v + .74, '#a6a9aa');                  // handrail
  b.box(.22, .55, .03, u + .45, 1.35, v + .745, '#3c4044');          // panel
  for (let k = 0; k < 8; k++) b.box(.07, .03, .015, u + .45, 1.62 - k * .06, v + .728, k === 3 ? '#e0b070' : '#7d8387');
  // open doorway frame (north side, v=-0.1): door panels slid aside
  b.box(.06, 2.25, .08, u - .62, 1.125, v - .8, steel);
  b.box(.06, 2.25, .08, u + .62, 1.125, v - .8, steel);
  b.box(1.3, .08, .08, u, 2.28, v - .8, steel);
}

export function buildCalzolari(ctx, H0) {
  const atlas = makeAtlas();
  const root = new THREE.Group();
  root.position.set(P.CENTRE[0], 0, P.CENTRE[1]);
  root.rotation.y = Math.atan2(P.NORMAL[0], P.AXIS[0]);
  root.name = 'calzolari-34';
  const ext = new THREE.Group(), int = new THREE.Group(), lift = new THREE.Group(), loose = new THREE.Group();
  ext.name = 'calzolari-exterior'; int.name = 'calzolari-interior'; lift.name = 'calzolari-lift'; loose.name = 'calzolari-loose';
  root.add(ext, int, lift, loose); ctx.scene.add(root);

  const eb = builder(atlas), attItems = [], attRaw = builder(atlas), att = trackedBuilder(attRaw, attItems);
  buildExteriorB(eb, atlas, att); buildExteriorA(eb, atlas);
  eb.finish(ext, H0, null);
  const attGroup = new THREE.Group(); attGroup.name = 'calzolari-attached'; ext.add(attGroup);
  att.finish(attGroup, H0, null);
  attGroup.traverse(o => { if (o.isMesh) { o.userData.calzolariAttached = true; if (o.material?.type === 'MeshStandardMaterial') { o.castShadow = true; o.receiveShadow = true; } } });
  ext.traverse(o => { if (o.isMesh && o.material?.type === 'MeshStandardMaterial') { o.castShadow = true; o.receiveShadow = true; } });

  const ib = builder(atlas);
  buildInteriorShell(ib, atlas);
  ib.finish(int, H0, null);
  int.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = false; } });

  const lb = builder(atlas);
  buildLiftCabin(lb);
  lb.finish(lift, H0, null);
  lift.traverse(o => { if (o.isMesh) o.castShadow = false; });

  const attMeshes = [];
  attGroup.traverse(o => { if (o.isMesh) attMeshes.push(o); });
  return { root, ext, int, lift, loose, atlas, H0, attGroup, attMeshes, attItems };
}
