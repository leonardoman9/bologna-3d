// The two rooms open to the public off the galleries (both on OpenStreetMap at these spots): the Farmacia Comunale behind the
// portico on Piazza Maggiore and the URP, the city's public information desk. Their interiors are our own, the products
// invented. Also the loose furniture of the court: every piece is its own object, so it can be run into and moved.
import * as THREE from 'three';
import { paint, frameAt, builder } from './verdi-kit.js';
import { registerProp } from './indoor.js';
import * as P from './galleria-plan.js';

const R = { farm: [0, 0, 640, 128], urp: [0, 128, 640, 128], via: [0, 256, 640, 128], board: [640, 0, 384, 640], boxes: [0, 384, 640, 256], poster: [0, 640, 256, 340], poster2: [256, 640, 256, 340], screen: [512, 640, 256, 160], hours: [768, 640, 256, 200], cross: [512, 800, 128, 128], clock: [640, 800, 128, 128] };
function sheet() {
  return paint(1024, 1024, g => {
    const sans = 'Helvetica,Arial,sans-serif', serif = 'Georgia,"Times New Roman",serif';
    const at = (key, bg, draw) => { const [x, y, w, h] = R[key]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore(); };
    const text = (s, x, y, size, color, font = sans, weight = 700, max) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.fillText(s, x, y, max); };
    const cross = (x, y, r, c) => { g.fillStyle = c; g.fillRect(x - r, y - r/3, r*2, r*2/3); g.fillRect(x - r/3, y - r, r*2/3, r*2); };
    at('farm', '#f4f1e8', (w, h) => { g.strokeStyle = '#1f6b42'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16); cross(62, h/2, 34, '#1f8a4c'); cross(w - 62, h/2, 34, '#1f8a4c'); text('FARMACIA COMUNALE', w/2, h/2 - 12, 42, '#1f5a3a', serif, 700, w - 220); text('Piazza Maggiore', w/2, h/2 + 32, 24, '#3d6a50', serif, 400); });
    at('urp', '#8d1f2a', (w, h) => { text('URP', 92, h/2, 70, '#fff', sans, 800); g.fillStyle = '#fff'; g.fillRect(176, 22, 3, h - 44); text('Ufficio Relazioni con il Pubblico', 405, h/2 - 18, 32, '#fff', sans, 600, 420); text('Comune di Bologna · informazioni', 405, h/2 + 26, 23, '#f0d9d9', sans, 400, 420); });
    at('via', '#e9e3d4', (w, h) => { g.strokeStyle = '#6d6455'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20); text('GALLERIA ACCURSIO', w/2, h/2 + 3, 52, '#3a342b', serif, 700, w - 40); });
    at('board', '#6c1f24', (w, h) => { text('PALAZZO COMUNALE', w/2, 40, 30, '#fff', sans, 800, w - 20); g.fillStyle = '#efe9dc'; g.fillRect(34, 74, w - 68, 270); g.strokeStyle = '#6c1f24'; g.lineWidth = 8; g.strokeRect(70, 110, 244, 200); g.lineWidth = 4; g.strokeRect(132, 158, 118, 104);
      text('Cortile d’Onore', w/2, 210, 15, '#6c1f24'); g.fillStyle = '#c9a13b'; g.beginPath(); g.arc(150, 290, 9, 0, 7); g.fill(); text('voi siete qui', 226, 291, 15, '#333');
      ['URP — informazioni', 'Farmacia Comunale', 'Collezioni d’Arte · 2° piano', 'Sala Borsa · da Piazza Nettuno', 'Piazza Maggiore', 'Cortile del Pozzo', 'Uffici comunali'].forEach((s, i) => { g.textAlign = 'left'; text(s, 40, 386 + i*34, 20, '#fff', sans, 500, w - 100); text('→', w - 52, 386 + i*34, 22, '#fff'); }); });
    at('boxes', '#f6f5f0', (w, h) => { const names = ['TACHIPIRONA', 'MOMENTE', 'ENTEROGERMANA', 'VIVIN Z', 'OKI DOKY', 'BENAGOLE', 'ASPIRINETTA', 'MAALOCCHE'], cols = ['#d8382f', '#2a5ea8', '#1f8a4c', '#e08a1e', '#7a3f8f', '#c2244d', '#2b8f9e', '#3f4b57'];
      for (let r = 0; r < 4; r++) { g.fillStyle = '#b79a6d'; g.fillRect(0, r*64 + 58, w, 6); for (let i = 0, x = 4; x < w - 20; i++) { const bw = 30 + (i*17 + r*11) % 34, bh = 34 + (i*7 + r*5) % 22, k = (i + r*3) % 8; g.fillStyle = i % 3 ? '#fff' : cols[k]; g.fillRect(x, r*64 + 58 - bh, bw, bh); g.fillStyle = i % 3 ? cols[k] : '#fff'; g.fillRect(x, r*64 + 58 - bh + 6, bw, 8); g.textAlign = 'center'; text(names[k], x + bw/2, r*64 + 58 - bh/2 + 4, 8, i % 3 ? '#222' : '#fff', sans, 700, bw - 3); x += bw + 3; } } });
    at('poster', '#eaf2ee', (w, h) => { cross(w/2, 70, 36, '#1f8a4c'); text('MISURA LA', w/2, 160, 32, '#1f5a3a', sans, 800); text('PRESSIONE', w/2, 198, 32, '#1f5a3a', sans, 800); text('al banco, tutti i giorni', w/2, 250, 18, '#444', sans, 500); });
    at('poster2', '#24445c', (w) => { text('BOLOGNA', w/2, 70, 42, '#f3e6c4', serif); text('CHE CAMMINA', w/2, 116, 27, '#f3e6c4', serif); g.strokeStyle = '#e0a458'; g.lineWidth = 5; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(30 + i*49, 215, 24, Math.PI, 0); g.lineTo(54 + i*49, 290); g.stroke(); } text('42 km di portici', w/2, 318, 18, '#fff', sans, 500); });
    at('screen', '#0f1b2a', (w, h) => { text('SPORTELLO 2', w/2, 40, 26, '#8fc7ff'); text('A 047', w/2, 105, 66, '#fff', sans, 800); });
    at('hours', '#fbfaf6', w => { text('SPORTELLI', w/2, 32, 26, '#8d1f2a', sans, 800); ['lun – ven  8.30 – 18.30', 'sabato  8.30 – 13.00', 'prendere il numero'].forEach((s, i) => text(s, w/2, 82 + i*36, 19, '#222', sans, 600, w - 10)); });
    at('cross', null, (w, h) => cross(w/2, h/2, 62, '#3dff8a'));
  });
}

// a standing piece of its own: fn draws it around the origin, facing +z
function prop(ctx, root, atlas, x, z, yaw, mass, fn, opt = {}) {
  const g = new THREE.Group(), b = builder(atlas); fn(b); b.finish(g, 0, null); g.position.set(x, opt.y ?? 0, z); g.rotation.y = yaw; root.add(g); g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  registerProp(ctx, g, { mass, yaw, ...opt }); return g;
}
const WOOD = '#6b4427', DARK = '#2b2521', METAL = '#6f7378', STONE = '#b7a78c';
const chair = (c = WOOD) => b => { b.box(.44, .05, .42, 0, .45, 0, c); b.box(.44, .46, .045, 0, .72, -.2, c); for (const [x, z] of [[-.19, -.18], [.19, -.18], [-.19, .18], [.19, .18]]) b.box(.035, .44, .035, x, .22, z, DARK); };
const stanchion = b => { b.cyl(.17, .17, .035, 0, .02, 0, '#3b3d40', 14); b.cyl(.025, .025, .98, 0, .5, 0, '#c9ccd0', 10); b.ball(.04, 0, 1.01, 0, '#c9ccd0'); b.box(.3, .06, .02, .17, .95, 0, '#8d1f2a'); };

// ---- the loose things of the courtyard and of the galleries (plan coordinates)
export function courtProps(ctx, root) {
  const atlas = { texture: sheet(), size: 1024, regions: R };
  const put = (u, v, turn, mass, fn) => { const [x, z] = P.at(u, v), [x1, z1] = P.at(u + Math.sin(turn), v + Math.cos(turn)); return prop(ctx, root, atlas, x, z, Math.atan2(x1 - x, z1 - z), mass, fn); };
  // the stone "sofas" that sit in the court: seat, back and two arms carved from grey blocks; only a runner shifts them
  const sofa = (w = 1.7) => b => { b.box(w, .3, .7, 0, .17, 0, '#a89d86'); b.box(w - .3, .12, .55, 0, .37, .05, '#b6ab93'); b.box(w - .1, .55, .2, 0, .66, -.25, '#a39882'); for (const s of [-1, 1]) { b.box(.2, .36, .7, s*(w/2 - .1), .49, 0, '#aea38c'); b.cyl(.11, .11, .7, s*(w/2 - .1), .68, 0, '#b3a890', 10, 0, Math.PI/2); } };
  put(-4.6, 7.6, 0, 320, sofa()); put(-4.6, 10.2, Math.PI, 320, sofa()); put(-6.7, 8.9, Math.PI/2, 260, sofa(1.3));
  put(-4.6, 8.9, 0, 90, b => { b.box(.8, .1, .5, 0, .4, 0, '#b3a890'); b.box(.3, .36, .3, 0, .18, 0, '#9c917c'); });
  // potted evergreens by the south doors and in the corners
  const pot = h => b => { b.cyl(.22, .3, .48, 0, .24, 0, '#a8623f', 14); b.cyl(.32, .32, .06, 0, .49, 0, '#b56d47', 14); b.cyl(.04, .04, .3, 0, .62, 0, WOOD, 8); for (let i = 0; i < 5; i++) b.cyl(.34 - i*.06, .12 - i*.02, h/4.2, 0, .72 + i*h/6, 0, i % 2 ? '#2f5a38' : '#36663f', 10); };
  for (const [u, v] of [[-3.1, 11.55], [3.1, 11.55], [-9.2, -11.4], [9.2, -11.4]]) put(u, v, 0, 45, pot(1.5));
  // the directory of the palace, near the way in
  put(8.2, 7.4, -Math.PI/2, 40, b => { for (const s of [-.5, .5]) { b.box(.06, 2, .06, s, 1, 0, '#4a4d52'); b.box(.1, .04, .4, s, .03, 0, '#4a4d52'); } b.box(.94, 1.56, .05, 0, 1.18, 0, '#54575c'); b.card('board', .9, 1.5, 0, 1.18, .03); b.card('board', .9, 1.5, 0, 1.18, -.03, Math.PI); });
  // benches, bins and a bicycle-height post box in the galleries
  const bench = b => { for (let i = 0; i < 3; i++) b.box(1.9, .045, .13, 0, .46, -.15 + i*.15, WOOD); for (const y of [.72, .9]) b.box(1.9, .1, .035, 0, y, -.24, WOOD); for (const s of [-.82, .82]) { b.box(.06, .46, .46, s, .23, 0, DARK); b.box(.06, .5, .05, s, .7, -.24, DARK); } };
  put(P.UW + .45, -3.4, Math.PI/2, 55, bench); put(P.UW + .45, 5.6, Math.PI/2, 55, bench); put(-4, P.VN + .45, 0, 55, bench); put(4.4, P.VN + .45, 0, 55, bench);
  const bin = b => { b.cyl(.19, .22, .78, 0, .4, 0, '#2f4a3c', 14); b.cyl(.23, .23, .06, 0, .82, 0, '#26231f', 14); };
  put(P.UE - .4, -6, 0, 14, bin); put(P.UW + .4, 11, 0, 14, bin); put(8.5, P.VS - .4, 0, 14, bin);
  put(P.UE - .5, 2.4, -Math.PI/2, 30, b => { b.cyl(.2, .2, .03, 0, .02, 0, '#3b3d40', 12); b.box(.07, 1.1, .07, 0, .56, 0, '#3b3d40'); b.box(.72, 1, .05, 0, 1.55, 0, '#d8d2c3'); b.card('poster2', .66, .9, 0, 1.55, .032); });
  return atlas;
}

// the signs hanging on the walls of the galleries and over the two doors
export function signs(ctx, root, atlas) {
  const b = builder(atlas);
  const on = (u, v, nu, nv, fn) => { const [x, z] = P.at(u, v), [x1, z1] = P.at(u + nu, v + nv); b.at(x, z, Math.atan2(x1 - x, z1 - z), fn); };
  on(P.porticoBack(P.FARM.v) + .02, P.FARM.v, 1, 0, () => { b.box(2.3, .5, .05, 0, 3.4, .01, '#1f5a3a'); b.card('farm', 2.2, .44, 0, 3.4, .045);
    // the green cross projecting over the door
    b.box(.05, .05, .6, 1.35, 3.95, .3, METAL); for (const s of [-1, 1]) b.card('cross', .55, .55, 1.35 + s*.012, 3.55, .48, s*Math.PI/2, 0, 'screen'); });
  on(P.URP.u, P.VS - .02, 0, -1, () => { b.box(2.3, .48, .03, 0, 3.4, .01, '#8d1f2a'); b.card('urp', 2.24, .45, 0, 3.4, .032); });
  // the street's name by each way in
  on(P.UE - .02, 6.1, -1, 0, () => b.card('via', 1.5, .3, 0, 3.05, 0));
  on(P.front(12.3) + .03, 12.3, 1, 0, () => b.card('via', 1.6, .32, 0, 3.6, 0));
  on(P.UW + .02, 10.6, 1, 0, () => b.card('via', 1.5, .3, 0, 3.05, 0));
  b.finish(root, 0, null);
}

// ---- a room off the galleries: shell, front wall with its door, ceiling lamps, and the walls that stop you
function shell(ctx, b, F, S, wall, floor, window) {
  const { w, d, h } = S, front = -.37, back = -.37 - d;
  let n = 0; for (let x = -w; x < w - .01; x += .6) for (let z = back; z < front - .01; z += .6) b.box(Math.min(.592, w - x), .02, Math.min(.592, front - z), x + Math.min(.6, w - x)/2, .015, z + Math.min(.6, front - z)/2, floor[(n++*7 + Math.round(z*3)) & 1]);
  b.box(2*w, h, .08, 0, h/2, back - .04, wall); for (const s of [-1, 1]) b.box(.08, h, d, s*(w + .04), h/2, (front + back)/2, wall);
  // front wall: door in the middle, the window where the city's wall has one
  const holes = [[-.82, .82, 0, 3.02], ...(window ? [window] : [])].sort((a, c) => a[0] - c[0]); let x = -w;
  for (const [x0, x1, y0, y1] of holes) { b.box(x0 - x, h, .05, (x + x0)/2, h/2, front, wall); if (y0 > 0) b.box(x1 - x0, y0, .05, (x0 + x1)/2, y0/2, front, wall); b.box(x1 - x0, h - y1, .05, (x0 + x1)/2, (h + y1)/2, front, wall); x = x1; }
  b.box(w - x, h, .05, (x + w)/2, h/2, front, wall);
  b.box(2*w, .08, d, 0, h + .04, (front + back)/2, '#e9e5da');
  for (const lx of [-w/2, w/2]) for (const z of [front - d*.3, front - d*.72]) b.glow(1.1, .03, .22, lx, h - .02, z, '#fff6dc');
  // the threshold and jambs
  b.box(1.6, .02, .42, 0, .012, -.19, '#8f8579'); for (const s of [-1, 1]) b.box(.06, 3, .37, s*.83, 1.5, -.19, '#cbbb9f');
  // glass leaves, standing open inwards
  for (const s of [-1, 1]) { b.box(.04, 2.9, .05, s*.79, 1.45, -.42, DARK); b.glass(.02, 2.7, .7, s*.79, 1.45, -.8); b.box(.04, .06, .74, s*.79, 2.84, -.8, DARK); b.box(.04, .09, .74, s*.79, .06, -.8, DARK); }
  const seg = (ax, az, bx, bz) => ctx.geo.addWall(F.at(ax, az), F.at(bx, bz));
  seg(-w, front, -w, back); seg(-w, back, w, back); seg(w, back, w, front); seg(-w, front, -.82, front); seg(.82, front, w, front); for (const s of [-1, 1]) seg(s*.82, front, s*.82, 0);
}
const solidBox = (ctx, F, x, z, hx, hz, h) => { const seg = (ax, az, bx, bz) => ctx.geo.addWall(F.at(ax, az), F.at(bx, bz)); seg(x - hx, z - hz, x + hx, z - hz); seg(x + hx, z - hz, x + hx, z + hz); seg(x + hx, z + hz, x - hx, z + hz); seg(x - hx, z + hz, x - hx, z - hz); };

export function shopFrames() {
  const make = (u, v, nu, nv) => { const [x, z] = P.at(u, v), [x1, z1] = P.at(u + nu, v + nv); return frameAt([x, z], x1 - x, z1 - z); };
  return { farm: make(P.porticoBack(P.FARM.v), P.FARM.v, 1, 0), urp: make(P.URP.u, P.VS, 0, -1) };
}

export function farmacia(ctx, root, atlas) {
  const F = shopFrames().farm, S = P.FARM, back = -.37 - S.d, b = builder(atlas), g = new THREE.Group(); g.position.set(F.x, 0, F.z); g.rotation.y = F.yaw; root.add(g);
  shell(ctx, b, F, S, '#e8e4d8', ['#b9ab97', '#a99a86'], [-2.8, -1.3, .9, 2.7]);
  // the old wooden cabinets along the back wall: drawers below, jars and boxes above
  for (let i = -3; i < 3; i++) { const x = i*1 + .5; b.box(.96, .9, .42, x, .45, back + .22, WOOD); for (let r = 0; r < 3; r++) for (const s of [-.23, .23]) { b.box(.42, .24, .02, x + s, .18 + r*.27, back + .44, '#7d5232'); b.ball(.022, x + s, .18 + r*.27, back + .46, '#c9a55a'); }
    b.box(.05, 2.1, .34, x - .48, 1.95, back + .18, WOOD); for (const y of [1.32, 1.82, 2.32]) { b.box(.96, .04, .32, x, y, back + .18, WOOD); for (let k = 0; k < 4; k++) { const jx = x - .33 + k*.22; if ((i + k + Math.round(y*2)) % 2) { b.cyl(.075, .075, .2, jx, y + .12, back + .2, '#eee9dc', 12); b.cyl(.08, .08, .035, jx, y + .24, back + .2, '#3a5a8c', 12); } else { b.cyl(.06, .06, .18, jx, y + .11, back + .2, '#7a4a22', 10); b.cyl(.03, .03, .06, jx, y + .23, back + .2, '#c9a55a', 8); } } }
    b.box(.98, .14, .4, x, 2.96, back + .2, '#5a3820'); }
  b.box(.05, 2.1, .34, 2.98, 1.95, back + .18, WOOD);
  // the counter, with two tills and screens
  const cz = back + 1.45;
  b.box(4.1, 1, .6, 0, .5, cz, '#e9e6dc'); b.box(4.2, .06, .7, 0, 1.03, cz, '#8c8579'); b.box(4.1, .16, .02, 0, .7, cz + .31, '#1f8a4c');
  for (const x of [-1.2, 1.2]) { b.box(.4, .28, .03, x, 1.36, cz - .1, DARK); b.box(.36, .24, .004, x, 1.36, cz - .083, '#4f7aa8'); b.box(.05, .16, .05, x, 1.14, cz - .1, DARK); b.box(.26, .1, .2, x + .42, 1.11, cz, '#d8d5ce'); }
  b.box(.5, .2, .2, 0, 1.16, cz + .05, '#f4f1e8'); b.card('boxes', .5, .2, 0, 1.16, cz + .16);
  solidBox(ctx, F, 0, cz, 2.1, .33, 1.05);
  // shelves of packets on the side walls (built in), posters
  for (const s of [-1, 1]) { b.box(.3, 2.2, 2.2, s*(S.w - .15), 1.1, -3.1, '#f2efe6'); for (let r = 0; r < 2; r++) b.card('boxes', 2.1, .9, s*(S.w - .31), .66 + r*.95, -3.1, -s*Math.PI/2); solidBox(ctx, F, s*(S.w - .15), -3.1, .15, 1.1, 2.2); }
  b.card('poster', .7, .93, -S.w + .02, 1.8, -1.3, Math.PI/2); b.card('poster2', .7, .93, S.w - .02, 1.8, -1.3, -Math.PI/2);
  b.card('farm', 2.4, .48, 0, 3.4, back + .03);
  b.finish(g, 0, null);
  // loose: gondolas of creams and toothpaste, chairs, the scales, baskets
  const P2 = (x, z, turn, mass, fn) => { const [wx, wz] = F.at(x, z); return prop(ctx, root, atlas, wx, wz, F.yaw + turn, mass, fn); };
  const gondola = b => { b.box(.9, .12, .42, 0, .1, 0, '#d9d5cc'); b.box(.06, 1.35, .06, 0, .72, 0, METAL); for (const y of [.4, .78, 1.16]) { b.box(.9, .03, .42, 0, y, 0, '#f2efe6'); for (let i = 0; i < 6; i++) for (const s of [-.11, .11]) b.box(.1, .15 + (i % 3)*.04, .11, -.36 + i*.145, y + .1 + (i % 3)*.02, s, ['#e9e2d0', '#7fb6c9', '#d98f8f', '#9fc29a', '#f2f2f2', '#c9a8d8'][(i + Math.round(y*3)) % 6]); } };
  P2(-1.75, -2.1, 0, 22, gondola); P2(1.75, -2.1, 0, 22, gondola);
  P2(2.55, -.95, -Math.PI/2, 6, chair('#d9d5cc')); P2(2.55, -1.65, -Math.PI/2, 6, chair('#d9d5cc'));
  P2(-2.6, -.9, 0, 15, b => { b.box(.45, .09, .55, 0, .06, 0, '#d8d5ce'); b.box(.08, 1.1, .08, 0, .66, -.2, METAL); b.box(.34, .24, .09, 0, 1.3, -.2, '#f2efe6'); b.box(.22, .09, .005, 0, 1.33, -.15, '#1f8a4c'); });
  P2(1.15, -.95, 0, 4, b => { for (let i = 0; i < 3; i++) { b.box(.42, .05, .3, 0, .06 + i*.11, 0, '#1f8a4c'); b.box(.42, .09, .02, 0, .1 + i*.11, .14, '#2a9a5a'); b.box(.42, .09, .02, 0, .1 + i*.11, -.14, '#2a9a5a'); } });
  return { F, group: g, counter: [0, cz] };
}

export function urp(ctx, root, atlas) {
  const F = shopFrames().urp, S = P.URP, back = -.37 - S.d, b = builder(atlas), g = new THREE.Group(); g.position.set(F.x, 0, F.z); g.rotation.y = F.yaw; root.add(g);
  shell(ctx, b, F, S, '#efebe0', ['#9c9891', '#8f8b84'], null);
  const cz = back + 1.5;
  b.box(6, 1.04, .62, 0, .52, cz, '#c99f6c'); b.box(6.1, .05, .72, 0, 1.06, cz, '#e7e3da'); b.box(6, .2, .02, 0, .8, cz + .32, '#8d1f2a');
  for (const x of [-3, -1, 1, 3]) b.box(.06, 1.7, .7, x, .85, cz, '#d6d2c8'); for (const x of [-2, 0, 2]) { b.glass(1.6, .42, .015, x, 1.36, cz + .2); b.box(.44, .3, .03, x, 1.38, cz - .18, DARK); b.box(.4, .26, .004, x, 1.38, cz - .163, '#5a7fa5'); b.box(.05, .14, .05, x, 1.15, cz - .18, DARK); b.box(.2, .13, .012, x + .55, 2.05, back + .02, '#fff'); }
  solidBox(ctx, F, 0, cz, 3.05, .36, 1.1);
  b.card('urp', 3.2, .64, 0, 3.05, back + .03); b.card('screen', .9, .56, -2.6, 2.3, back + .06); b.card('hours', .9, .7, 2.6, 2.3, back + .06);
  b.card('poster2', .75, 1, -S.w + .02, 1.8, -2.2, Math.PI/2); b.card('poster', .75, 1, S.w - .02, 1.8, -2.2, -Math.PI/2);
  for (let i = 0; i < 8; i++) b.box(.02, .34, .26, -S.w + .05, 1.6, -3.4 - i*.29, ['#8d1f2a', '#24445c', '#c9a13b', '#1f6b42'][i % 4]);
  b.finish(g, 0, null);
  const P2 = (x, z, turn, mass, fn) => { const [wx, wz] = F.at(x, z); return prop(ctx, root, atlas, wx, wz, F.yaw + turn, mass, fn); };
  for (let i = 0; i < 4; i++) P2(S.w - .45, -1.3 - i*.62, -Math.PI/2, 6, chair('#8d1f2a'));
  for (let i = 0; i < 3; i++) P2(-.7 + i*.95, -3.1, 0, 7, stanchion);
  P2(-S.w + .6, -1.2, Math.PI/2, 20, b => { b.box(.1, 1.1, .1, 0, .55, 0, '#54575c'); b.cyl(.22, .22, .03, 0, .02, 0, '#54575c', 14); b.box(.3, .34, .22, 0, 1.25, 0, '#8d1f2a'); b.box(.2, .1, .005, 0, 1.3, .113, '#fff'); });
  P2(-S.w + .45, -3.9, Math.PI/2, 18, b => { for (const s of [-.3, .3]) b.box(.03, 1.3, .3, s, .65, 0, METAL); for (let r = 0; r < 4; r++) { b.box(.66, .02, .2, 0, .3 + r*.3, 0, METAL); for (let i = 0; i < 4; i++) b.box(.12, .19, .02, -.23 + i*.155, .41 + r*.3, .04, ['#8d1f2a', '#24445c', '#c9a13b', '#1f6b42'][(i + r) % 4], 0, 0, -.2); } });
  return { F, group: g, counter: [0, cz] };
}
