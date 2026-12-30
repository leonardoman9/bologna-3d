// Memoriale della Shoah (SET Architects, 2016) and its square at the north end of the Matteotti bridge. Measured from the architects' own plan and sections:
// two blocks of weathering steel 10 m high and long, five by seven cells each, with a path between them that narrows from 1.60 to 0.80 m; two stone walls, two flights of steps.
import * as THREE from 'three';
import { merge } from '../lib/openings.js';
import { Kit, placeMaterial, STONE, METAL, CONCRETE, ROUGH } from '../lib/places-kit.js';
import { at, square, SQUARE as S } from '../lib/shoah-plan.js';
export async function add(ctx) {
  const { geo, scene } = ctx; if (!geo.height) return; const K = new Kit(false); K.at(...at(190, -37));
  const granite = '#a59c8d', step = '#989082', sand = '#d9c39c', steel = ['#5b4337', '#624a3d', '#533d33', '#685042'], P = S.top; let seed = 5; const R = () => (seed = seed*16807 % 2147483647)/2147483647;
  // ---- paving: a grid that follows the measured levels, finer where there are steps
  const us = [], ws = []; for (let u = 166.8; u < 202.3; u += 2.96) us.push(u); for (let i = 0; i <= 7; i++) us.push(202.4 + i*S.tread); us.push(206.2, 207.76); for (let i = 1; i <= 12; i++) us.push(207.76 + i*S.tread2); us.push(214.5, 217);
  for (let w = -59; w < -25; w += 2.86) ws.push(w); for (let i = 0; i <= 7; i++) ws.push(-24.7 + i*S.tread); ws.push(-20, -17.5, -14.6);
  const Q = (a, b, c, d, k, col, o) => K.quad(a, b, c, d, k, col, o), G = (u, w, y) => { const [x, z] = at(u, w); return [x - K.o0[0], y, z - K.o0[1]]; }; K.world(); K.o0 = [0, 0];
  for (let i = 1; i < us.length; i++) for (let j = 1; j < ws.length; j++) { const u0 = us[i-1], u1 = us[i], w0 = ws[j-1], w1 = ws[j], e = .01, c = [[u0, w0], [u0, w1], [u1, w1], [u1, w0]].map(([u, w]) => square(u + (u === u0 ? e : -e), w + (w === w0 ? e : -e))), stepU = u0 > 202.39 && u1 < 212.9, dark = (Math.round(u0*3) + Math.round(w0*7)) % 5 === 0 ? .97 : 1;
    Q(G(u0, w0, c[0]), G(u0, w1, c[1]), G(u1, w1, c[2]), G(u1, w0, c[3]), CONCRETE, stepU ? step : dark < 1 ? '#a0978a' : granite);
    if (i < us.length-1) { const n0 = square(u1+e, w0+e), n1 = square(u1+e, w1-e); if (c[3]-n0 > .02 || c[2]-n1 > .02) Q(G(u1, w1, n1), G(u1, w0, n0), G(u1, w0, c[3]), G(u1, w1, c[2]), CONCRETE, '#7d7467'); }
    if (j < ws.length-1) { const n0 = square(u0+e, w1+e), n1 = square(u1-e, w1+e); if (c[1]-n0 > .02 || c[2]-n1 > .02) Q(G(u0, w1, n0), G(u1, w1, n1), G(u1, w1, c[2]), G(u0, w1, c[1]), CONCRETE, '#7d7467'); } }
  // edges down to the station side
  for (const [a, b] of [[[166.8, -59], [166.8, -14.6]], [[217, -59], [166.8, -59]]]) { const n = 8; for (let i = 0; i < n; i++) { const f = t => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t], p = f(i/n), q = f((i+1)/n); const y0 = square(p[0]+.01, p[1]+.01), y1 = square(q[0]+.01, q[1]+.01); Q(G(...p, -21), G(...q, -21), G(...q, y1), G(...p, y0), STONE, '#b5a994'); } }
  // the thin edge of the paving over the pavement of via de' Carracci
  for (let w = -14.6; w > -59; w -= 2.96) { const v = Math.max(-59, w - 2.96), y0 = square(216.99, w), y1 = square(216.99, v); Q(G(217, w, y0 - .6), G(217, v, y1 - .6), G(217, v, y1), G(217, w, y0), STONE, '#8f8779'); }
  // ---- helpers in the frame of a straight piece from p to q, seen from its right-hand side
  const on = (p, q) => K.edge(at(...p), at(...q));
  // the two long walls of pale stone, laid in alternating courses, with a coping
  for (const [p, q] of S.walls) { const L = on(p, q), y0 = -21, y1 = P + 5.4; for (let y = P - 2.7, r = 0; y < y1 - .05; y += .675, r++) { const h = Math.min(y1, y+.675); for (let u = r % 2 ? -.6 : 0; u < L; u += 1.2) { const a = Math.max(0, u), b = Math.min(L, u+1.2); if (b-a < .05) continue; const k = .94 + R()*.1, c = new THREE.Color(sand).multiplyScalar(k), col = '#' + c.getHexString(); K.box(a+.006, b-.006, y+.006, h-.006, -S.thick, 0, STONE, col, { back: true }); } K.box(.03, L-.03, y-.02, h+.02, -S.thick+.03, -.03, CONCRETE, '#a08c6a', { back: true }); }
    K.box(0, L, y0, P-2.7, -S.thick, 0, STONE, sand, { back: true }); K.box(-.06, L+.06, y1, y1+.14, -S.thick-.06, .06, STONE, '#e6d9bd', { back: true, bottom: true });
    for (const [a, b] of [[[0, 0], [L, 0]], [[0, -S.thick], [L, -S.thick]], [[0, 0], [0, -S.thick]], [[L, 0], [L, -S.thick]]]) geo.addWall(S.wp(p, q, ...a), S.wp(p, q, ...b)); }
  // ---- the screen round the west and south sides: tall brown panels between slim posts
  for (const [p, q] of S.screens) { const L = on(p, q), n = Math.round(L/1.35); for (let i = 0; i < n; i++) { const a = L*i/n, b = L*(i+1)/n; K.box(a+.05, b-.05, P+.08, P+2.95, -.03, .03, CONCRETE, i % 3 ? '#6a4a43' : '#72514a', { back: true }); K.box(a-.045, a+.045, P, P+3.02, -.06, .06, METAL, '#3f2d2a', { back: true }); } geo.addWall(at(...p), at(...q)); }
  // past the screen the west edge still stands well above the ground below: a low stone parapet closes it
  { const U1 = 212, L = on([203.4, -59], [U1, -59]), n = 6; for (let i = 0; i < n; i++) { const a = L*i/n, b = L*(i+1)/n, u = 203.4 + (U1 - 203.4)*(i+.5)/n, y = square(u, -58.9); K.box(a, b, y - .5, y + .9, -.3, 0, STONE, '#b5a994', { back: true }); K.box(a, b, y + .9, y + 1.02, -.36, .06, STONE, '#e6d9bd', { back: true, bottom: true }); } geo.addWall(at(203.4, -59), at(U1, -59)); }
  // ---- the memorial. Local axes: l along the path from its narrow end, s across; every plate of steel is a thin box
  const ax = S.axis, W = (l, s) => S.mem(l, s), t = .025, base = .48, row = (10-base)/7, plate = (a, b, y0, y1, c) => { const L = K.edge(W(...a), W(...b)); K.box(0, L, y0, y1, -t/2, t/2, CONCRETE, c, { back: true, bottom: true }); };
  for (const side of [-1, 1]) { const inner = l => side*(.4 + .4*l/10), outer = side*2.06, tone = () => steel[Math.floor(R()*4)];
    const front = side < 0 ? [[0, outer], [10, outer]] : [[10, outer], [0, outer]];
    for (let c = 0; c < 5; c++) for (let r = -1; r < 7; r++) { const y0 = P + (r < 0 ? 0 : base + r*row), y1 = P + base + (r+1)*row, a = c*2, b = a+2; plate(side < 0 ? [a+.006, outer] : [b-.006, outer], side < 0 ? [b-.006, outer] : [a+.006, outer], y0+.006, y1-.006, tone()); }
    for (let c = 0; c <= 5; c++) for (let r = -1; r < 7; r++) { const l = c*2, y0 = P + (r < 0 ? 0 : base + r*row), y1 = P + base + (r+1)*row, ends = c === 0 || c === 5; plate([l, outer], [l, inner(l)], y0+.004, y1-.004, ends ? tone() : '#4c382f'); }
    plate([0, inner(0)], [10, inner(10)], P, P + base, '#4c382f');
    // shelves: floor of every cell, standing out a little beyond the edge outside and inside
    for (let r = 0; r <= 7; r++) { const y = P + base + r*row, o = outer + side*.05, A = W(-.04, o), B = W(10.04, o), C = W(10.04, inner(10)-side*.05), D = W(-.04, inner(0)-side*.05); K.world(); const v = (p, h) => [p[0], y+h, p[1]], ring = side < 0 ? [A, D, C, B] : [A, B, C, D]; 
      K.quad(...[...ring].reverse().map(p => v(p, .025)), CONCRETE, '#5d4234'); K.quad(...ring.map(p => v(p, -.025)), CONCRETE, '#453127'); ring.forEach((p, i) => { const q = ring[(i+1)%4]; K.quad(v(p, -.025), v(q, -.025), v(q, .025), v(p, .025), CONCRETE, '#8a5b3c'); K.quad(v(q, -.025), v(p, -.025), v(p, .025), v(q, .025), CONCRETE, '#8a5b3c'); }); }
    geo.addWall(W(...front[0]), W(...front[1])); geo.addWall(W(0, inner(0)), W(10, inner(10))); geo.addWall(W(0, inner(0)), W(0, outer)); geo.addWall(W(10, inner(10)), W(10, outer)); }
  // basalt ballast on the path, as on a railway bed, with the lamps set in it
  K.world(); { const n = 34; for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { const l0 = 10*i/n, l1 = 10*(i+1)/n, g = (l, k) => -(.4+.4*l/10) + 2*(.4+.4*l/10)*k/6, h = (l, k) => P + .025 + .03*Math.abs(Math.sin(l*37.1 + k*12.7)), v = (l, k) => { const p = W(l, g(l, k)); return [p[0], h(l, k), p[1]]; }, c = ['#3a3936', '#45433f', '#33322f', '#4e4b46'][Math.floor(R()*4)]; K.quad(v(l0, j+1), v(l1, j+1), v(l1, j), v(l0, j), ROUGH, c); K.quad(v(l0, j), v(l1, j), v(l1, j+1), v(l0, j+1), ROUGH, c); } }
  const g = K.geometry(); g.deleteAttribute('aAnchor'); g.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096), 1));
  const m = placeMaterial(ctx.uniforms, {}), o = new THREE.Mesh(g, m); o.name = 'Memoriale della Shoah'; o.castShadow = o.receiveShadow = true; o.position.set(...[K.O?.x || 0, 0, K.O?.z || 0]); scene.add(o);
  const strips = new THREE.Group(); for (const s of [-1, 1]) for (let l = 1; l < 10; l += 2) { const q = W(l, s*(.28 + .4*l/10)), b = new THREE.BoxGeometry(.05, .02, .42); b.rotateY(Math.atan2(ax[0], ax[1])); b.translate(q[0], P + .07, q[1]); b.setAttribute('aGround', new THREE.Float32BufferAttribute(new Float32Array(b.attributes.position.count).fill(4096), 1)); strips.add(new THREE.Mesh(b, strips.m ||= new THREE.MeshBasicMaterial({ color: '#8a8478' }))); }
  scene.add(strips); merge(strips);      // the ten strips as one
  let lights = null; const light = () => [1.2, 3.6, 6.2, 8.8].map(l => { const q = W(l, 0); return ctx.lights.add({ x: q[0], y: P - geo.height(...q) + .6, z: q[1], color: '#ffb060', intensity: 3.2, radius: 8, night: true, glow: 0 }); });
  geo.addSurface?.((x, z) => { const [u, w] = S.local(x, z); return u > 166.8 && u < 217 && w > -59 && w < -14.6 ? square(u, w) - geo.height(x, z) : 0; });
  return () => { if (!lights && ctx.lights?.add) lights = light(); o.visible = Math.hypot(ctx.focus.x - 214, ctx.focus.z + 1421) < 1500; const n = ctx.uniforms?.uNight?.value ?? 0; strips.m.color.setRGB(.5 + n*2.2, .47 + n*1.4, .42 + n*.5); };
}
