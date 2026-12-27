// Sala studio di Palazzo Paleotti, via Zamboni 25. After published photos of the front (brick over a sand-coloured base
// with a string course, barred windows below, grey shutters above, deep eaves, the arched portal towards the west end) and
// of one of the reading rooms (painted beam ceiling, cream walls with fragments of fresco, long counters with screens and
// jointed lamps against red partitions, plywood chairs, orange floor), and the university's plan (brochure): a porter's
// desk at the entrance, a square courtyard with porticoes, stairs, the study rooms on the first floor. Where exactly the
// stair and the passage run is ours; the courtyard is the one in the map.
// Local frame: origin in the middle of the front, +x towards the west (right seen from via Zamboni).
import { venue, sheet, frameAt } from '../lib/luoghi-kit.js';
import { addRoom } from '../lib/openings.js';

const A = [639.1, -281.1], B = [667.4, -298.3], HALF = 16.5;
const SAND = '#c9aa7c', BRICK = '#9c6449', STONE = '#bfae90', WOOD = '#4a2f1f', SHUTTER = '#b3aea3', IRON = '#22201e', RED = '#a3161c';
// X1 stays inside the slanting west wall (towards Piazza Verdi): past it the room showed through the front
const X0 = -16, X1 = 14, ZB = -11, UP = 4.4, H = 8.4, EDGE = 5, STAIR = [-3.4, 4.6], STEPS = 26, SW = 2.2, ZS = ZB - SW, TOPS = UP + 3.2;
// behind the room: the passage, the stair up to the landing, and the courtyard of the map (its corners, from the front left)
const PASS = [5.4, 8.6], UPDOOR = [-5.8, -3.6], YARD = [[-6, -15.5], [5.9, -17.7], [3, -29.9], [-7.9, -27.7]];
const DOOR = { x: 8.6, w: 2.1, h: 3.1 };
const HIGH = [-13.4, -9.8, -6.2, -2.6, 2.4, 6.2, 10, 12.9];      // the windows of the first floor

const yardFront = u => YARD[0][1] + (YARD[1][1] - YARD[0][1]) * (u - YARD[0][0]) / (YARD[1][0] - YARD[0][0]);
const inYard = (u, w) => YARD.every((p, i) => { const q = YARD[(i + 1) % 4], m = YARD[(i + 2) % 4], side = (a, b) => (q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0]); return side(u, w) * side(m[0], m[1]) >= 0; });

export async function add(ctx) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]), U = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
  const F = frameAt([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], U[1], -U[0]);
  const atlas = sheet({
    plate: [384, 132, '#e8e2d2', (g, w, h, text) => { g.strokeStyle = '#8f8a7a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12); text('PALAZZO PALEOTTI', w / 2, 42, 34, '#3a3428', 'Georgia,serif'); text('sala studio · primo piano', w / 2, 86, 23, '#3a3428', 'Georgia,serif', 400); text('via Zamboni 25', w / 2, 112, 18, '#6a6456', 'Georgia,serif', 400); }],
    info: [384, 96, '#a3161c', (g, w, h, text) => { text('INFORMAZIONI', w / 2, 38, 40, '#fff'); text('postazioni 200 – 307 · primo piano ↑', w / 2, 76, 20, '#f4d8d8', undefined, 500); }],
    rules: [220, 260, '#fbfaf6', (g, w, h, text) => { text('SALA STUDIO', w / 2, 30, 24, RED); ['lun – ven  8 – 24', 'sab – dom  8 – 22', 'si entra con il badge', 'silenzio', 'niente cibo', 'telefoni spenti'].forEach((s, i) => text(s, w / 2, 74 + i * 30, 18, '#222', undefined, 500)); }],
    screen: [160, 120, '#2a62b8', (g, w, h, text) => { g.fillStyle = '#dfe8f6'; g.fillRect(24, 26, w - 48, h - 58); g.fillStyle = '#8ba2c8'; for (let i = 0; i < 4; i++) g.fillRect(34, 36 + i * 11, w - 76 - i * 11, 4); text('unibo · accedi', w / 2, h - 16, 14, '#fff', undefined, 500); }],
    // the fresco that survives on the end wall: reeds, a painted frieze and patches of plaster, redrawn by us
    lodge: [320, 64, '#3a2a1e', (g, w, h, text) => { text('PORTINERIA', w / 2, h / 2 + 2, 38, '#f4ecd8'); }],
    way: [300, 80, '#fbfaf6', (g, w, h, text) => { text('SALE STUDIO', w / 2, 30, 28, RED); text('in fondo, poi la scala ↑', w / 2, 60, 18, '#222', undefined, 500); }],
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
  const step = x => Math.min(STEPS, Math.max(0, Math.ceil((STAIR[1] - x) / (STAIR[1] - STAIR[0]) * STEPS))) * UP / STEPS;
  const windows = HIGH.map(x => [x - .65, x + .65, UP + .95, UP + 2.95]);
  const v = venue(ctx, { id: 'paleotti', F, name: 'Sala studio Palazzo Paleotti', sub: 'Via Zamboni 25', cat: 'studio', x0: X0, x1: X1, zb: ZB, H, doors: [DOOR], windows, atlas,
    light: 'hall', lightMore: { gap: 4, lampH: UP + 3.4 }, lamp: .38, walls: '#eadfc8', floor: ['#b76b40', '#b3673d', '#ba6f43'], tile: 1.6, reveal: '#d8cbb0', ceiling: '#5a3a24', doorColour: WOOD,
    levels: [{ x0: X0, x1: EDGE, z0: ZB, z1: -.3, y: () => UP }], open: h => h >= 8 || h < .02,
    back: [[PASS[0], PASS[1], 0, 3.2], [UPDOOR[0], UPDOOR[1], UP, UP + 2.6]], alsoGround: [...YARD, [8.6, ZS]], also: (u, w) => u > -10 && u < 10 && w < 0 && w > -32 });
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

  // ================================================================ the ground floor: the porter's lodge by the door
  b.box(.16, H, -.3 - ZB, EDGE - .08, H / 2, (ZB - .3) / 2, '#e3d6bd'); v.wall(EDGE, ZB, EDGE, -.3);
  { const bx = 12.1, bz = -4.6, w = 2.6, d = 2.6;
    b.box(w, 1.05, .1, bx, .53, bz + d / 2, WOOD); b.box(w, 1.05, .1, bx, .53, bz - d / 2, WOOD); for (const s of [-1, 1]) b.box(.1, 1.05, d, bx + s * w / 2, .53, bz, WOOD);
    b.glass(w, 1.3, .012, bx, 1.72, bz + d / 2); b.glass(.012, 1.3, d, bx - w / 2, 1.72, bz); b.glass(.012, 1.3, d, bx + w / 2, 1.72, bz);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(.07, 1.4, .07, bx + x * w / 2, 1.75, bz + z * d / 2, WOOD);
    b.box(w + .2, .12, d + .2, bx, 2.46, bz, WOOD); b.box(.55, .06, d - .2, bx - w / 2 - .2, 1.08, bz, '#d9d2c2');
    b.box(.7, .05, 1.5, bx - .75, .98, bz, '#d9d2c2'); b.box(.03, .3, .44, bx - .7, 1.3, bz - .35, '#101113'); b.box(.02, .24, .38, bx - .68, 1.3, bz - .35, '#2a62b8');
    b.card('lodge', 1.7, .34, bx - w / 2 - .07, 2.22, bz, -Math.PI / 2);
    v.block(bx, bz, w, d, 2.5);
    v.person(bx - .05, bz + .1, -Math.PI / 2, { sit: true, role: 'clerk' }); b.box(.45, .5, .45, bx - .05, .25, bz + .1, IRON); }
  // two benches against the walls: nothing stands between the street door and the way through to the yard
  { const z = ZB + .35; b.box(2, .08, .45, 11.2, .46, z, '#8a5a34'); for (const s of [-.9, .9]) b.box(.08, .42, .4, 11.2 + s, .22, z, IRON); v.prop(11.2, z, 1.01, .24, .008, .51, 22); }
  { const x = EDGE + .35; b.box(.45, .08, 2, x, .46, -5.4, '#8a5a34'); for (const s of [-.9, .9]) b.box(.4, .42, .08, x, .22, -5.4 + s, IRON); v.prop(x, -5.4, .24, 1.01, .008, .51, 22); }
  // lockers on the west wall
  for (let z = -7; z > -10.4; z -= .5) for (let y = 0; y < 4; y++) { b.box(.42, .46, .48, X1 - .22, .25 + y * .48, z, y % 2 ? '#8d9296' : '#9aa0a4'); b.box(.02, .04, .1, X1 - .44, .25 + y * .48, z - .12, IRON); }
  v.block(X1 - .22, -8.75, .44, 4, 1.95);
  b.card('info', 2.4, .6, EDGE + .02, 2.7, -4.2, Math.PI / 2); b.card('way', 1.5, .4, 10.3, 2.6, ZB + .02);
  v.person(10.4, -7.8, Math.PI / 2, { role: 'student' }); v.person(6.6, -2.4, -Math.PI / 2, { role: 'student' });

  // ================================================================ behind: passage, stair and the porticoed courtyard
  // (drawn with what stands outside: it is seen from the yard and from the tower)
  const PLASTERED = '#e3d6bd', PAVE = '#a4937e';
  // floors: brick paving in the courtyard, the orange floor in the passage and walk
  o.box(12, .03, 2.6, 0, .0, -14.4, '#b3673d'); o.box(4, .03, SW, 6.6, .002, ZB - SW / 2, '#b3673d');
  { let n = 5; for (let z = -16; z > -30; z -= 1) for (let x = -8; x < 6; x += 1) {
      const cx = x + .5, cz = z - .5; if (!inYard(cx, cz)) continue; n = (n * 29 + 11) % 97; o.box(.98, .03, .98, cx, .004, cz, n % 3 ? PAVE : '#9a8a76'); } }
  // the passage and the stair hall
  o.box(.14, TOPS, SW, PASS[1] + .07, TOPS / 2, ZB - SW / 2, PLASTERED);
  o.box(.14, TOPS, SW, -6.07, TOPS / 2, ZB - SW / 2, PLASTERED);
  o.box(PASS[1] + 6, TOPS - UP, .14, (PASS[1] - 6) / 2, (TOPS + UP) / 2, ZS - .07, PLASTERED);
  o.box(PASS[1] + 6, .12, SW, (PASS[1] - 6) / 2, TOPS + .06, ZB - SW / 2, '#d9ccb2');
  o.box(14.6, .12, 2.6, 1.3, UP + .06, ZS - 1.3, '#d9ccb2');
  o.box(PASS[1] - 5.9, UP, .14, (PASS[1] + 5.9) / 2, UP / 2, ZS - .07, PLASTERED);
  o.box(.14, UP, 4.6, 5.97, UP / 2, ZS - 2.3, PLASTERED); o.box(.14, UP, 2.4, -6.07, UP / 2, ZS - 1.2, PLASTERED);
  // the stair: stone steps, a landing on a wall, handrails
  const run = STAIR[1] - STAIR[0], slope = Math.atan2(UP, run);
  for (let i = 0; i < STEPS; i++) { const x = STAIR[1] - (i + .5) * run / STEPS, y = (i + 1) * UP / STEPS; o.box(run / STEPS, y, SW, x, y / 2, ZB - SW / 2, '#c9bfae'); o.box(run / STEPS + .03, .04, SW, x, y - .012, ZB - SW / 2, '#a89e8e'); }
  o.box(STAIR[0] + 6, UP, SW, (STAIR[0] - 6) / 2, UP / 2 - .02, ZB - SW / 2, '#c9bfae');
  for (const z of [ZS + .06, ZB - .16]) o.box(Math.hypot(run, UP) - .1, .07, .07, (STAIR[0] + STAIR[1]) / 2, UP / 2 + .98, z, WOOD, 0, -slope);
  for (let i = 1; i < STEPS; i += 2) { const x = STAIR[1] - (i + .5) * run / STEPS, y = (i + 1) * UP / STEPS; o.box(.035, .95, .035, x, y + .47, ZS + .06, IRON); }
  for (const x of [3, -.6, -4.6]) { o.box(.5, .03, .3, x, TOPS - .02, ZB - SW / 2, '#fff1cf'); }
  o.card('way', 1.5, .4, 7, 2.5, ZS + .02);

  // an arcade from p to q: stone columns, brick arches and the wall over them up to the first floor
  const arcade = (p, q, bays) => {
    const dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), a = Math.atan2(-dz, dx), w = L / bays, r = w / 2 - .17, rise = Math.min(r, 1.25), spring = UP - .45 - rise;
    o.at(p[0], p[1], a, () => {
      for (let i = 0; i <= bays; i++) { const x = i * w; o.box(.42, .16, .42, x, .08, 0, STONE); o.cyl(.13, .16, spring - .3, x, spring / 2 + .02, 0, '#d3c6a8', 12); o.box(.4, .16, .4, x, spring - .06, 0, STONE); }
      for (let i = 0; i < bays; i++) { const mid = (i + .5) * w, n = 14;
        for (let k = 0; k < n; k++) { const t = Math.PI * (k + .5) / n, x = mid - Math.cos(t) * r, y = spring + Math.sin(t) * rise, tx = Math.sin(t) * r, ty = Math.cos(t) * rise; o.box(Math.hypot(tx, ty) * Math.PI / n + .03, .2, .3, x, y, 0, BRICK, 0, Math.atan2(ty, tx));
          o.box(2 * r / n + .02, Math.max(.01, UP - y - .06), .24, mid - r + (k + .5) * 2 * r / n, (UP + spring + Math.sin(Math.acos(Math.min(1, Math.abs((k + .5) * 2 / n - 1)))) * rise) / 2 + .03, 0, SAND); } }
      for (let i = 0; i <= bays; i++) o.box(.36, UP - spring, .26, i * w, (UP + spring) / 2, 0, SAND);
      o.box(L + .3, .14, .42, L / 2, UP + .02, 0, STONE);
    });
    for (let i = 0; i <= bays; i++) { const t = i / bays, x = p[0] + dx * t, z = p[1] + dz * t; v.block(x, z, .34, .34, spring); }
  };
  arcade(YARD[0], YARD[1], 4);
  { const [p, q] = [YARD[0], YARD[1]], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz);      // over it, the inner front of the palace
    o.at(p[0], p[1], Math.atan2(-dz, dx), () => {      // local +z looks into the yard's opposite side, towards the front
      o.box(L, 6.6, .16, L / 2, UP + 3.35, .02, '#a4553a'); o.box(L, .2, .3, L / 2, UP + 6.7, -.02, STONE);
      for (const y of [UP + 1.6, UP + 4.4]) for (let x = 1.4; x < L - .8; x += 2.4) { o.box(1.0, 1.6, .03, x, y, -.08, '#2b2f36'); o.box(1.2, .09, .12, x, y + .84, -.1, STONE); o.box(1.2, .1, .18, x, y - .85, -.12, STONE); for (const s of [-1, 1]) o.box(.46, 1.62, .04, x + s * .78, y, -.1, '#2f5b41'); }
      o.box(L, .1, 2.2, L / 2, UP + .05, 1.0, '#d9ccb2');
    });
  }
  // plain walls of the palace over the map's shop fronts, with its green shutters upstairs
  for (const i of [1, 2, 3]) { const p = YARD[i], q = YARD[(i + 1) % 4], dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz), inX = (YARD[0][0] + YARD[2][0]) / 2 - p[0], inZ = (YARD[0][1] + YARD[2][1]) / 2 - p[1];
    o.at(p[0], p[1], Math.atan2(-dz, dx), () => { const s = -dz * inX + dx * inZ > 0 ? 1 : -1, face = s * -.14;      // towards the middle of the yard
      const turn = Math.sign((dz * inX - dx * inZ) || 1) * -1, out = Math.abs(face) * (turn > 0 ? 1 : -1);
      o.box(L, UP + .2, .12, L / 2, (UP + .2) / 2, out, '#d8b98a'); o.box(L, .5, .14, L / 2, .25, out, STONE);
      for (let x = 1.6; x < L - 1; x += 2.8) { o.box(.95, 1.5, .02, x, 2.1, out * 1.55, '#3a3026'); o.box(1.15, .09, .1, x, 2.9, out * 1.6, STONE); o.box(1.15, .1, .16, x, 1.3, out * 1.6, STONE); for (let k = -3; k <= 3; k++) o.box(.022, 1.5, .022, x + k * .14, 2.1, out * 1.9, IRON); } });
  }
  // the other three sides: a loggia in front of the walls of the map, with its lean-to tiles
  const middle = [(YARD[0][0] + YARD[2][0]) / 2, (YARD[0][1] + YARD[2][1]) / 2];
  const inset = i => { const p = YARD[i], dx = middle[0] - p[0], dz = middle[1] - p[1], l = Math.hypot(dx, dz); return [p[0] + dx / l * 2.3, p[1] + dz / l * 2.3]; };
  for (const i of [1, 2, 3]) {
    const j = (i + 1) % 4, p = i === 1 ? inset(1) : inset(i), q = inset(j === 0 ? 0 : j);
    arcade(p, q, 4);
    const out = [(YARD[i][0] + YARD[j][0]) / 2, (YARD[i][1] + YARD[j][1]) / 2], inn = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], deep = Math.hypot(out[0] - inn[0], out[1] - inn[1]), L = Math.hypot(YARD[j][0] - YARD[i][0], YARD[j][1] - YARD[i][1]);
    const dx = q[0] - p[0], dz = q[1] - p[1];
    o.box(L - .3, .1, deep + .5, (out[0] + inn[0]) / 2, UP + .16, (out[1] + inn[1]) / 2, '#a4553a', Math.atan2(-dz, dx));
  }
  // benches, two pots of laurel and the students
  for (const [x, z] of [[-3.4, -19.6], [.8, -25.2]]) { b.box(1.8, .08, .45, x, .46, z, STONE); for (const s of [-.8, .8]) b.box(.1, .42, .4, x + s, .22, z, STONE); v.prop(x, z, .91, .24, .008, .51, 60); }
  for (const [x, z] of [[-4.6, -17.6], [3.9, -19.6]]) { o.cyl(.34, .26, .55, x, .28, z, '#a4553a', 14); o.cyl(.02, .42, .9, x, 1.0, z, '#3f5a2e', 10); o.cyl(.3, .36, .5, x, .95, z, '#4a6a34', 10); v.block(x, z, .6, .6, 1.3); }
  v.person(-1.6, -22.4, .9, { role: 'student' }); v.person(-.5, -21.8, -2.2, { role: 'student' }); v.person(2.2, -18.6, 2.4, { role: 'student' }); v.person(-4.9, -14.4, Math.PI / 2, { role: 'student' });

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
  counter(-10.3, ZB + .85, 4, Math.PI); counter(.2, ZB + .85, 3, Math.PI);
  counter(1.4, -1.3, 3, 0); counter(1.4, -5.25, 3, Math.PI); counter(1.4, -5.95, 3, 0);
  v.person(-14.6, -3, -Math.PI / 2, { role: 'student', y: UP });

  // ---- the walls behind the room: the map's own wall along the front of the courtyard makes way for the arcade
  const wall = (p, q) => ctx.geo.addWall(F.at(...p), F.at(...q));
  wall([PASS[1], ZB], [PASS[1], ZS]); wall([PASS[1], ZS], [5.9, ZS]); wall([5.9, ZS], YARD[1]);
  wall([-6, ZS], [STAIR[1] - .05, ZS]); wall([-6, ZB], [-6, ZS]); wall([-6, ZS], YARD[0]);
  for (const [i, j] of [[1, 2], [2, 3], [3, 0]]) wall(YARD[i], YARD[j]);
  ctx.geo.walkIn.push((x, z) => { const [u, w] = F.to(x, z); return u > -6 && u < PASS[1] && w < ZB + .1 && w > ZS - .1 || u > -6 && u < 5.9 && w <= ZS && w > yardFront(u) - .1 || inYard(u, w); });
  { const dirX = F.at(1, 0), H0 = (u, w) => ctx.geo.height?.(...F.at(u, w)) ?? 0, lift = (u, w, y) => { const h = v.base + y - H0(u, w); return h > .02 ? h : 0; };
    ctx.geo.addFloor?.([F.x, F.z], dirX, -6, PASS[1], ZS, ZB, (w, u) => lift(u, w, u < STAIR[1] ? step(u) : 0));
    ctx.geo.addFloor?.([F.x, F.z], dirX, -8, 6, -30, ZS, (w, u) => u > -6 && w > yardFront(u) || inYard(u, w) ? lift(u, w, 0) : 0); }
  // the generic house front that stood between the walk and the courtyard goes, up to the first floor
  { const cx = 0, at = F.at(cx, 0); addRoom({ x: at[0], z: at[1], yaw: F.yaw, out: 1, W: 16, D: 30, far: 80, base: v.base, w0: -18.3, w1: ZB - .15, holes: [[-6, 5.85, -.3, UP - .06]], set() {} }); }

  const api = v.done();
  ctx.paleotti = api;
  let opened = false;
  const open = () => {
    const near = [...ctx.geo.walls.near(...F.at(0, -15), 26)].filter(w => w.building && !w.off);
    for (const w of near) { const a = F.to(...w.a), c = F.to(...w.b);
      for (let k = 0; k <= 80; k++) { const u = a[0] + (c[0] - a[0]) * k / 80, z = a[1] + (c[1] - a[1]) * k / 80;
        if (u > -5.8 && u < 5.6 && z < ZB - .2 && z > yardFront(u) - .6) { w.off = true; const keep = a[0] < c[0] ? a : c; if (keep[0] < -6.2) ctx.geo.addWall(F.at(...keep), F.at(...YARD[0]), w.kind, w.building); break; } } }
    return near.length > 0;
  };
  return (dt, now) => { api.update(dt, now); if (!opened && Math.hypot(ctx.camera.position.x - F.x, ctx.camera.position.z - F.z) < 220) opened = open(); };
}
