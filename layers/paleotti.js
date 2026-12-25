// Sala studio di Palazzo Paleotti, via Zamboni 25. After published photos of the front (brick over a sand-coloured base
// with a string course, barred windows below, grey shutters above, deep eaves, the arched portal towards the west end) and
// of one of the reading rooms (painted beam ceiling, cream walls with fragments of fresco, long counters with screens and
// jointed lamps against red partitions, plywood chairs, orange floor), and the university's plan: the rooms are on the
// first floor. The stair and the split of the plan are ours; the real palace has many more rooms round a courtyard.
// Local frame: origin in the middle of the front, +x towards the west (right seen from via Zamboni).
import { venue, sheet, frameAt } from '../lib/luoghi-kit.js';

const A = [639.1, -281.1], B = [667.4, -298.3], HALF = 16.5;
const SAND = '#c9aa7c', BRICK = '#9c6449', STONE = '#bfae90', WOOD = '#4a2f1f', SHUTTER = '#b3aea3', IRON = '#22201e', RED = '#a3161c';
const X0 = -16, X1 = 15.8, ZB = -11, UP = 4.4, H = 8.4, EDGE = -.5, STAIR = [EDGE, 8], STEPS = 26, SW = 2.3;
const DOOR = { x: 8.6, w: 2.1, h: 3.1 };
const HIGH = [-13.4, -9.8, -6.2, -2.6, 2.4, 6.2, 10, 13.8];      // the windows of the first floor

export async function add(ctx) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]), U = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
  const F = frameAt([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], U[1], -U[0]);
  const atlas = sheet({
    plate: [384, 132, '#e8e2d2', (g, w, h, text) => { g.strokeStyle = '#8f8a7a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); text('PALAZZO PALEOTTI', w / 2, 42, 34, '#3a3428', 'Georgia,serif'); text('sala studio · primo piano', w / 2, 86, 23, '#3a3428', 'Georgia,serif', 400); text('via Zamboni 25', w / 2, 112, 18, '#6a6456', 'Georgia,serif', 400); }],
    info: [384, 96, '#a3161c', (g, w, h, text) => { text('INFORMAZIONI', w / 2, 38, 40, '#fff'); text('postazioni 200 – 307 · primo piano ↑', w / 2, 76, 20, '#f4d8d8', undefined, 500); }],
    rules: [220, 260, '#fbfaf6', (g, w, h, text) => { text('SALA STUDIO', w / 2, 30, 24, RED); ['lun – ven  8 – 24', 'sab – dom  8 – 22', 'si entra con il badge', 'silenzio', 'niente cibo', 'telefoni spenti'].forEach((s, i) => text(s, w / 2, 74 + i * 30, 18, '#222', undefined, 500)); }],
    screen: [160, 120, '#2a62b8', (g, w, h, text) => { g.fillStyle = '#dfe8f6'; g.fillRect(24, 26, w - 48, h - 58); g.fillStyle = '#8ba2c8'; for (let i = 0; i < 4; i++) g.fillRect(34, 36 + i * 11, w - 76 - i * 11, 4); text('unibo · accedi', w / 2, h - 16, 14, '#fff', undefined, 500); }],
    // the fresco that survives on the end wall: reeds, a painted frieze and patches of plaster, redrawn by us
    fresco: [1024, 384, '#e7dcc4', (g, w, h) => { let n = 3; const r = () => (n = (n * 75 + 74) % 65537) / 65537;
      for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(150,120,80,${.03 + r() * .06})`; g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * 24, 0, 7); g.fill(); }
      const frieze = (x, y, fw) => { g.fillStyle = '#9a4a32'; g.fillRect(x, y, fw, 16); g.fillStyle = '#c79a5a'; g.fillRect(x, y + 16, fw, 8); g.fillStyle = '#7a3826'; for (let k = x + 8; k < x + fw - 8; k += 22) g.fillRect(k, y + 4, 10, 8); };
      frieze(250, 120, 300); frieze(700, 270, 240); frieze(40, 40, 160);
      g.strokeStyle = '#6a6a3c'; g.lineWidth = 3;
      for (const [cx, cy, k] of [[160, 300, 16], [420, 340, 22], [640, 310, 14], [870, 260, 18]]) for (let i = 0; i < k; i++) { const x = cx + (r() - .5) * 150, top = cy - 70 - r() * 120; g.beginPath(); g.moveTo(cx + (r() - .5) * 40, cy); g.quadraticCurveTo(cx + (x - cx) * .3, cy - 80, x, top); g.stroke(); for (let j = 1; j < 4; j++) { const t = j / 4; g.beginPath(); g.ellipse(cx + (x - cx) * t, cy + (top - cy) * t, 16, 3, -1 + r() * 2, 0, 7); g.fillStyle = '#7b7a42'; g.fill(); } }
      g.fillStyle = '#8a4a34'; g.beginPath(); g.moveTo(330, 116); g.quadraticCurveTo(420, 40, 520, 96); g.lineTo(500, 116); g.fill(); }],
    // one coffer of the painted ceiling
    coffer: [256, 256, '#6b4527', (g, w, h) => { g.strokeStyle = '#c9a15c'; g.lineWidth = 8; g.strokeRect(20, 20, w - 40, h - 40); g.fillStyle = '#8a3a26'; g.fillRect(34, 34, w - 68, h - 68); g.strokeStyle = '#d8bd82'; g.lineWidth = 4; for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(w / 2 + Math.cos(i * .785) * 40, h / 2 + Math.sin(i * .785) * 40, 30, 12, i * .785, 0, 7); g.stroke(); } g.fillStyle = '#3f5a48'; g.beginPath(); g.arc(w / 2, h / 2, 26, 0, 7); g.fill(); g.fillStyle = '#c9a15c'; g.beginPath(); g.arc(w / 2, h / 2, 12, 0, 7); g.fill(); }],
  });
  const step = x => Math.min(STEPS, Math.max(1, Math.ceil((STAIR[1] - x) / (STAIR[1] - STAIR[0]) * STEPS))) * UP / STEPS;
  const windows = HIGH.map(x => [x - .65, x + .65, UP + .95, UP + 2.95]);
  const v = venue(ctx, { id: 'paleotti', F, name: 'Sala studio Palazzo Paleotti', sub: 'Via Zamboni 25', cat: 'studio', x0: X0, x1: X1, zb: ZB, H, doors: [DOOR], windows, atlas,
    light: 'hall', lightMore: { gap: 4, lampH: UP + 3.4 }, lamp: .38, walls: '#eadfc8', floor: ['#b76b40', '#b3673d', '#ba6f43'], tile: 1.6, reveal: '#d8cbb0', ceiling: '#5a3a24', doorColour: WOOD,
    levels: [{ x0: X0, x1: EDGE, z0: ZB, z1: -.3, y: () => UP }, { x0: EDGE, x1: STAIR[1], z0: ZB, z1: ZB + SW, y: (x) => step(x) }], open: h => h >= 8 || h < .02 });
  const { b, o } = v;

  // ================================================================ the front on via Zamboni
  { const cuts = [[DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2, 0, DOOR.h], ...windows];
    const xs = [...new Set([-HALF, HALF, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    // the wall in two bands, each cut around its openings
    for (const [lo, hi, colour] of [[-.5, 3.5, SAND], [3.5, 12.2, BRICK]]) for (let i = 1; i < xs.length; i++) {
      const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; let y = lo;
      for (const q of cuts.filter(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2)) { const y0 = Math.max(lo, q[2]), y1 = Math.min(hi, q[3]); if (y1 <= y0) continue; if (y0 > y + .01) o.box(c - a, y0 - y, .05, (a + c) / 2, (y + y0) / 2, .03, colour); y = Math.max(y, y1); }
      if (hi > y + .01) o.box(c - a, hi - y, .05, (a + c) / 2, (y + hi) / 2, .03, colour);
    }
    for (let y = 3.75; y < 11; y += .14) for (const [a, c] of [[-HALF, HALF]]) if (y < UP + .8 || y > UP + 3.1) o.box(c - a, .012, .004, (a + c) / 2, y, .057, '#86533c');
    o.box(HALF * 2, .2, .14, 0, 3.5, .08, STONE);
    // the upper band, the attic lights, the beams under the eaves and the gutter pipes
    o.box(HALF * 2, 1.0, .06, 0, 11.55, .05, '#d2b98e'); o.box(HALF * 2, .12, .12, 0, 11, .08, STONE);
    for (let x = -13.4; x < 15; x += 3.6) o.box(.8, .48, .02, x, 11.55, .085, '#2b2a28');
    for (let x = -16.2; x < 16.4; x += .75) o.box(.14, .2, .85, x, 12.2, .45, WOOD);
    o.box(HALF * 2 + .6, .09, 1.15, 0, 12.34, .5, WOOD); o.box(HALF * 2 + .7, .14, 1.3, 0, 12.45, .55, '#8d4a36');
    for (const x of [-15.4, 12.3]) o.box(.08, 11.8, .08, x, 5.9, .12, '#4a3326');
    // rusticated corner at Largo Trombetti (the east end)
    for (let y = .1, i = 0; y < 3.4; y += .42, i++) o.box(i % 2 ? .55 : .8, .38, .1, -HALF + (i % 2 ? .28 : .4), y + .19, .07, '#cbb288');
    // ground floor: barred windows (shut shutters behind the bars)
    for (const x of [-12.6, -8.4, -4.2, 0, 4.6, 14.2]) {
      o.box(1.3, 1.9, .03, x, 2.0, .065, '#3a3026'); for (const s of [-1, 1]) o.box(.1, 2.1, .1, x + s * .72, 2.0, .1, STONE); o.box(1.54, .1, .1, x, 3.06, .1, STONE); o.box(1.54, .12, .18, x, .95, .13, STONE);
      for (let k = -4; k <= 4; k++) o.box(.022, 1.95, .022, x + k * .145, 2.0, .17, IRON); for (let k = -3; k <= 3; k++) o.box(1.34, .022, .022, x, 2.0 + k * .28, .17, IRON);
    }
    // first floor: stone surrounds and louvred shutters open against the wall
    for (const x of HIGH) { for (const s of [-1, 1]) { o.box(.12, 2.2, .08, x + s * .72, UP + 1.95, .08, STONE); o.box(.62, 2.05, .05, x + s * 1.14, UP + 1.95, .1, SHUTTER); for (let y = -.9; y < .95; y += .16) o.box(.52, .035, .012, x + s * 1.14, UP + 1.95 + y, .13, '#8f8a80'); }
      o.box(1.56, .14, .1, x, UP + 3.02, .09, STONE); o.box(1.6, .1, .2, x, UP + .9, .12, STONE); }
    // the portal: stone jambs and a round arch over the door
    for (const s of [-1, 1]) o.box(.3, DOOR.h, .2, DOOR.x + s * (DOOR.w / 2 + .15), DOOR.h / 2, .12, STONE);
    for (let i = 0; i <= 16; i++) { const t = Math.PI * i / 16, r = DOOR.w / 2 + .15; o.box(.32, .28, .2, DOOR.x + Math.cos(t) * r, DOOR.h + Math.sin(t) * r * .62, .12, i === 8 ? '#cbbb9c' : STONE, 0, t - Math.PI / 2); }
    o.box(DOOR.w - .05, .6, .04, DOOR.x, DOOR.h + .28, .07, WOOD);
    o.card('plate', 1.2, .41, DOOR.x - 2.1, 2.25, .07); o.card('rules', .4, .47, DOOR.x + 1.62, 1.6, .07);
    o.box(.5, .7, .08, -HALF + 2.3, 4.2, .08, '#e6e0d0');
  }

  // ================================================================ the ceiling and its beams, over the whole room
  for (let x = X0 + .9; x < X1; x += 1.8) for (let z = -.3 - .9; z > ZB; z -= 1.8) b.card('coffer', 1.6, 1.6, x, H - .02, z, 0, Math.PI / 2);
  for (let x = X0 + 1.8; x < X1; x += 3.6) b.box(.3, .34, -ZB - .3, x, H - .18, (ZB - .3) / 2, '#4d331f');
  for (const z of [-3, -7.6]) b.box(X1 - X0, .2, .2, (X0 + X1) / 2, H - .36, z, '#553a24');
  for (let x = X0 + 2; x < X1 - 1; x += 3.6) for (const z of [-2.2, -5.6, -9]) { b.box(.012, .9, .012, x, H - .85, z, '#77736a'); b.cyl(.09, .09, .12, x, H - 1.33, z, '#3a3a3c', 10); b.glow(.11, .025, .11, x, H - 1.4, z, '#ffe7bd'); }

  // ================================================================ the stair, its balustrades and the edge of the floor above
  const run = STAIR[1] - STAIR[0];
  for (let i = 0; i < STEPS; i++) { const x = STAIR[1] - (i + .5) * run / STEPS, y = (i + 1) * UP / STEPS; b.box(run / STEPS, y, SW, x, y / 2, ZB + SW / 2, '#c9bfae'); b.box(run / STEPS + .03, .04, SW, x, y - .012, ZB + SW / 2, '#a89e8e'); }
  // handrails: posts on the open side, a rail following the slope on both
  const slope = Math.atan2(UP, run);
  for (const z of [ZB + SW - .06, ZB + .1]) b.box(Math.hypot(run, UP) - .1, .07, .07, (STAIR[0] + STAIR[1]) / 2, UP / 2 + .98, z, WOOD, 0, -slope);
  for (let i = 1; i < STEPS; i += 2) { const x = STAIR[1] - (i + .5) * run / STEPS, y = (i + 1) * UP / STEPS; b.box(.035, .95, .035, x, y + .47, ZB + SW - .06, IRON); }
  v.wall(STAIR[0], ZB + SW, STAIR[1] + .05, ZB + SW);
  // the wall under the upper floor, and the glass parapet along its edge
  b.box(.14, UP - .05, -.3 - ZB - SW, EDGE - .07, UP / 2 - .03, (ZB + SW - .3) / 2, '#e3d6bd');
  b.box(.18, .14, -.3 - ZB - SW, EDGE - .09, UP, (ZB + SW - .3) / 2, STONE);
  b.glass(.02, .95, -.3 - ZB - SW, EDGE - .1, UP + .55, (ZB + SW - .3) / 2);
  b.box(.08, .06, -.3 - ZB - SW, EDGE - .1, UP + 1.06, (ZB + SW - .3) / 2, WOOD);
  for (let z = -.35; z > ZB + SW; z -= 1.2) b.box(.05, 1.0, .05, EDGE - .1, UP + .55, z, IRON);
  v.wall(EDGE, ZB + SW, EDGE, -.3);
  // the ground under the upper floor is never seen: the stair side is closed by the wall above
  b.card('info', 2.4, .6, EDGE + .02, 2.7, -4.2, Math.PI / 2);

  // ================================================================ the entrance hall
  b.box(2.6, 1.05, .65, 3.4, .53, -5.2, '#8a5a34'); b.box(2.7, .05, .72, 3.4, 1.08, -5.2, '#d9d2c2'); b.box(.4, .27, .03, 3, 1.36, -5.32, '#101113'); b.box(.05, .15, .05, 3, 1.17, -5.32, '#101113');
  v.block(3.4, -5.2, 2.6, .65, 1.08);
  v.chair(3.5, -6, 0, { colour: '#c8914f', legs: '#c4c7ca' }); v.person(3.5, -6, 0, { sit: true, role: 'clerk' });
  for (const x of [1.4, 3.8, 6.2]) { b.box(2, .08, .45, x, .46, -.75, '#8a5a34'); for (const s of [-.9, .9]) b.box(.08, .42, .4, x + s, .22, -.75, IRON); v.prop(x, -.75, 1.01, .24, .008, .51, 22); }
  // lockers on the west wall
  for (let z = -3; z > -8; z -= .5) for (let y = 0; y < 4; y++) { b.box(.42, .46, .48, X1 - .22, .25 + y * .48, z, y % 2 ? '#8d9296' : '#9aa0a4'); b.box(.02, .04, .1, X1 - .44, .25 + y * .48, z - .12, IRON); }
  v.block(X1 - .22, -5.25, .44, 5, 1.95);
  v.person(13.9, -5, Math.PI / 2, { role: 'student' }); v.person(5.6, -3.1, -Math.PI / 2, { role: 'student' });

  // ================================================================ upstairs: the reading room
  const study = ctx.sit?.venue({ name: 'Palazzo Paleotti', paper: true }) ?? null;
  b.card('fresco', 9, 3.38, X0 + .02, UP + 2.25, -5.6, Math.PI / 2);
  let n = 5;
  // one counter of places: desk, screens, jointed lamps and the chairs; a: the way the readers look
  const counter = (cx, z, count, a) => {
    const s = Math.cos(a), W = count * 1.15, dz = s * .34;                 // s: +1 readers look to the front, -1 to the back
    b.box(W, .045, .6, cx, UP + .74, z, '#c89a5c');
    for (let x = cx - W / 2 + .06; x <= cx + W / 2; x += 1.15) b.box(.05, .72, .5, x, UP + .37, z + s * .02, '#8d9296');
    b.box(W - .1, .42, .03, cx, UP + .48, z + s * .24, '#9aa0a5');
    b.box(W + .1, .62, .05, cx, UP + 1.06, z + dz, RED);
    for (let i = 0; i < count; i++) {
      const x = cx - W / 2 + .575 + i * 1.15;
      b.box(.5, .34, .035, x, UP + 1.02, z + s * .14, '#cfd2d4'); b.card('screen', .44, .29, x, UP + 1.02, z + s * .119, s > 0 ? Math.PI : 0, 0, 'screen');
      b.box(.05, .1, .05, x, UP + .81, z + s * .15, '#9aa0a5'); b.box(.42, .02, .15, x, UP + .775, z - s * .09, '#d9dbdd');
      b.box(.025, .5, .025, x + .42, UP + 1.0, z + s * .2, '#e8e8e6', 0, 0, -s * .25); b.box(.025, .34, .025, x + .42, UP + 1.28, z + s * .02, '#e8e8e6', 0, 0, s * 1.25); b.cyl(.075, .04, .09, x + .42, UP + 1.3, z - s * .15, '#e8e8e6', 10); b.glow(.07, .008, .07, x + .42, UP + 1.252, z - s * .15, '#fff0c8');
      n = (n * 31 + 17) % 101;
      v.chair(x, z - s * .62, a, { y: UP, colour: '#c8914f', legs: '#c4c7ca', seatVenue: study, table: { x, z: z - s * .12 }, person: n % 3 === 0 ? 'student' : null });
    }
    const spec = v.prop(cx, z + s * .06, W / 2 + .06, .34, UP + .008, UP + 1.42, 45);
    spec.y[1] = UP + 1.45;
  };
  counter(-10.3, -1.3, 4, 0); counter(-4.6, -1.3, 4, 0);
  counter(-10.3, -5.25, 4, Math.PI); counter(-10.3, -5.95, 4, 0); counter(-4.6, -5.25, 3, Math.PI); counter(-4.6, -5.95, 3, 0);
  counter(-10.3, ZB + .85, 4, Math.PI); counter(-4.9, ZB + .85, 3, Math.PI);
  v.person(-14.6, -3, -Math.PI / 2, { role: 'student', y: UP });

  const api = v.done();
  ctx.paleotti = api;
  return api.update;
}
