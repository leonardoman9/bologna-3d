// node tools/ombre-tavola.mjs <out.png> [old-lamp-shadows.js] — the shadows of lib/lamp-shadows.js drawn without a
// browser: the real module works out the instances from a lamp and a person or vehicle, and its own outline (CORE,
// turned into JavaScript) is evaluated pixel by pixel on a flat pavement seen from above. With a second argument (the
// module as it was before) the two are put side by side.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
registerHooks({ resolve: (s, c, next) => next(s === 'three' ? new URL('../vendor/three.module.js', import.meta.url).href : s, c) });
const THREE = await import('three');
const NEW = await import('../lib/lamp-shadows.js');
const OLD = process.argv[3] ? await import(pathToFileURL(process.argv[3]).href) : null;

// ---- the outline of the shader, as JavaScript
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const js = NEW.CORE.replace(/^float gT0, gT1;$/m, 'let gT0, gT1;').replace(/^(?:float|void) (\w+)\(([^)]*)\)\{/gm, (m, name, args) => `function ${name}(${args.replace(/float /g, '')}){`).replace(/\bfloat /g, 'let ');
const v4 = () => ({ x: 0, y: 0, z: 0, w: 0 });
const outline = new Function('abs', 'min', 'max', 'sqrt', 'sin', 'cos', 'floor', 'fract', 'clamp', 'mix', 'smoothstep', 'vP', 'vL', 'vQ', 'vT', 'vS', 'vY0', 'vY1', js + '\nreturn shadowAt;');
const G = { vP: v4(), vL: v4(), vQ: v4(), vT: v4(), vS: v4(), vY0: v4(), vY1: v4() };
const shadowAt = outline(Math.abs, Math.min, Math.max, Math.sqrt, Math.sin, Math.cos, Math.floor, x => x - Math.floor(x), clamp, mix, smoothstep, G.vP, G.vL, G.vQ, G.vT, G.vS, G.vY0, G.vY1);
const TAKE = [.80, .87, .94];

// the shader of before (its own instance matrix and one strength)
function before(u, v, alpha) {
  const t = v * .5 + .5, x = Math.abs(u); let m;
  if (alpha > 0) { const w = mix(.5, .92, smoothstep(.34, .55, t)) * (1 - smoothstep(.74, .8, t)); m = Math.max(1 - smoothstep(w * .55, w + .08, x), 1 - smoothstep(.55, 1, Math.hypot(u / .5, (t - .87) / .11))) * smoothstep(0, .05, t); }
  else m = (1 - smoothstep(.62, 1, x)) * (1 - smoothstep(.68, 1, Math.abs(v)));
  return Math.abs(alpha) * m * (1 - .45 * t);
}

// ---- one scene: the module run on a lamp and one mover until it has settled
function instances(module, scene3, sc) {
  const lamps = { n: sc.lamps.length, x: sc.lamps.map(l => l[0]), y: sc.lamps.map(l => l[1]), z: sc.lamps.map(l => l[2]), R: sc.lamps.map(() => 28), alive: () => true };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 3);
  const ctx = { scene: scene3, camera, uniforms: { uNight: { value: 1 } }, quality: 2, player: { x: 0, z: 0 }, mode: 'fly', geo: { floor: () => 0, inBuilding: () => null, roadFloor: () => 0 }, physics: null,
    traffic: null, movers: { near: (x, z, r, out) => { out.length = 0; out.push(...sc.movers); return out; } } };
  const api = module.lampShadows(ctx, lamps);
  for (let i = 0; i < 200; i++) api.update(.05);
  return api.mesh;
}

// absorption of each colour at ground point (x, z), from all the instances of a mesh
function sample(mesh, x, z, old, col) {
  const m = mesh.instanceMatrix.array, at = mesh.geometry.attributes;
  for (let i = 0; i < mesh.count; i++) {
    const o = i * 16, ax = m[o], az = m[o+2], bx = m[o+8], bz = m[o+10], dx = x - m[o+12], dz = z - m[o+14];
    if (old) {
      const det = ax * bz - az * bx, u = (dx * bz - dz * bx) / det, v = (dz * ax - dx * az) / det;
      // the quad was widened towards the tip
      const uu = u / (1 + .3 * (v * .5 + .5)); if (Math.abs(uu) > 1 || Math.abs(v) > 1) continue;
      const a = before(uu, v, at.iA.array[i]), ink = [13, 16, 26];
      for (let c = 0; c < 3; c++) col[c] = col[c] * (1 - a) + ink[c] * a;
      continue;
    }
    const e = i * 4, E = at.iE.array, px = dx * ax + dz * az, pz = dx * bx + dz * bz;
    if (Math.abs(px - E[e+2]) > E[e] || Math.abs(pz - E[e+3]) > E[e+1]) continue;
    G.vP.x = px; G.vP.y = pz;
    for (const [name, key] of [['iL', 'vL'], ['iQ', 'vQ'], ['iT', 'vT'], ['iS', 'vS'], ['iY0', 'vY0'], ['iY1', 'vY1']]) { const a = at[name].array, g = G[key]; g.x = a[e]; g.y = a[e+1]; g.z = a[e+2]; g.w = a[e+3]; }
    const a = shadowAt(); if (a < .004) continue;
    for (let c = 0; c < 3; c++) col[c] *= 1 - TAKE[c] * a;
  }
}

// ---- the scenes. A person or vehicle stands at the origin (moved a little down in the panel); north (-z) is up.
const person = (more = {}) => ({ kind: 'ped', x: 0, z: 0, yaw: 0, hw: .24, hl: .2, fl: 0, scale: 1, walkA: 0, phase: 0, C: 1.35, run: 0, ref: null, ...more });
const carT = { two: false, kind: 'car', h: 1.47, side: { sill: .24, belt: .95, roof: 1.47, cab: [1.1, .28, -1.25, -1.86] } };
const vanT = { two: false, kind: 'car', h: 2.28, side: { sill: .3, belt: 1.18, roof: 2.12, cab: [2.0, 1.3, .55, .55], load: [-2.64, .72, .95, 2.28] } };
const car = (t, hl, yaw) => ({ kind: 'car', x: 0, z: 0, yaw, hw: .9, hl, ref: { t } });
const two = (kind, wb, wr, yaw) => ({ kind, x: 0, z: 0, yaw, hw: .3, hl: .9, ref: { t: { two: true, kind, wb, wr }, flags: 1 } });
// the lamp `d` metres away in the direction `bearing` (degrees from north, clockwise), 7 m high
const lamp = (d, bearing, h = 7) => [Math.sin(bearing * Math.PI / 180) * d, h, -Math.cos(bearing * Math.PI / 180) * d];
const SCENES = [
  { name: 'PERSONA QUASI SOTTO 0.6M', movers: [person()], lamps: [lamp(.6, 200)], span: 4 },
  { name: 'PERSONA A 3M', movers: [person()], lamps: [lamp(3, 180)], span: 5 },
  { name: 'PERSONA A 6M', movers: [person()], lamps: [lamp(6, 160)], span: 5 },
  { name: 'PERSONA A 10M', movers: [person()], lamps: [lamp(10, 180)], span: 7 },
  { name: 'CAMMINA LUCE DI LATO', movers: [person({ walkA: 1, phase: 0, yaw: Math.PI / 2 })], lamps: [lamp(6, 180)], span: 5 },
  { name: 'CAMMINA MEZZO PASSO DOPO', movers: [person({ walkA: 1, phase: .2, yaw: Math.PI / 2 })], lamps: [lamp(6, 180)], span: 5 },
  { name: 'CAMMINA LUCE DI FRONTE', movers: [person({ walkA: 1, phase: 0, yaw: Math.PI })], lamps: [lamp(5, 180)], span: 5 },
  { name: 'DUE LAMPIONI', movers: [person({ walkA: 1, phase: .1, yaw: Math.PI / 2 })], lamps: [lamp(5, 130), lamp(6, 240)], span: 6 },
  { name: 'AUTO LUCE DI LATO', movers: [car(carT, 2.0, Math.PI / 2)], lamps: [lamp(7, 180, 6)], span: 8 },
  { name: 'AUTO LUCE DI SBIECO', movers: [car(carT, 2.0, Math.PI / 2)], lamps: [lamp(6, 135, 6)], span: 8 },
  { name: 'FURGONE', movers: [car(vanT, 2.63, Math.PI / 2)], lamps: [lamp(8, 170, 7)], span: 10 },
  { name: 'BICI LUCE DI LATO', movers: [two('bike', 1.06, .335, Math.PI / 2)], lamps: [lamp(5, 180)], span: 5 },
  { name: 'MOTO LUCE DI SBIECO', movers: [two('moto', 1.35, .31, Math.PI / 2)], lamps: [lamp(6, 145)], span: 6 },
  { name: 'BUS', movers: [{ kind: 'bus', x: 0, z: 0, yaw: Math.PI / 2, hw: 1.27, hl: 6, ref: { sec: [] } }], lamps: [lamp(9, 165, 8)], span: 23 },
];

// ---- a small picture maker
const W = 360, H = 360, GAP = 8, LABEL = 22, cols = 4, sides = OLD ? 2 : 1;
const pairs = Math.ceil(SCENES.length / 2), width = cols * W + (cols + 1) * GAP, height = pairs * (H + LABEL + GAP) + GAP;
const sheet = OLD ? [width, height] : [width, height];
const img = Buffer.alloc(sheet[0] * sheet[1] * 3, 24);
const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < sheet[0] && y < sheet[1]) { const o = (y * sheet[0] + x) * 3; img[o] = c[0]; img[o+1] = c[1]; img[o+2] = c[2]; } };
const FONT = { A: '01110100011000111111100011000110001', B: '11110100011111010001100011000111110', C: '01111100001000010000100001000001111', D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000', G: '01111100001000010011100011000101111', H: '10001100011000111111100011000110001', I: '11111001000010000100001000010011111', L: '10000100001000010000100001000011111', M: '10001110111010110001100011000110001', N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110', P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001', S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110', V: '10001100011000110001100010101000100', Z: '11111000010001000100010001000011111', ' ': '00000000000000000000000000000000000', ':': '00000001000000000000001000000000000', '.': '00000000000000000000000000000000100', '-': '00000000000000011111000000000000000',
  0: '01110100011001110101110011000101110', 1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11110000010000101110000010000111110', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110', 7: '11111000010001000100010000100001000' };
const text = (s, x, y, c = [235, 225, 205]) => { for (const ch of s) { const g = FONT[ch] || FONT[' ']; for (let i = 0; i < 35; i++) if (g[i] === '1') for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) put(x + (i % 5) * 2 + a, y + Math.floor(i / 5) * 2 + b, c); x += 12; } };

const old = OLD ? SCENES.map(sc => instances(OLD, new THREE.Scene(), sc)) : null;
const neu = SCENES.map(sc => instances(NEW, new THREE.Scene(), sc));
SCENES.forEach((sc, n) => {
  const row = n >> 1, col = (n % 2) * 2, span = sc.span, m = span / W;
  // the object stands towards the side the lamp is on, so that its shadow has room
  const L0 = sc.lamps[0], len = Math.hypot(L0[0], L0[2]), cx = sc.lamps.length > 1 ? 0 : -L0[0] / len * span * .24, cz = -L0[2] / len * span * .24;
  for (let side = 0; side < sides; side++) {
    const px = GAP + (col + side) * (W + GAP), py = GAP + row * (H + LABEL + GAP), isOld = OLD && side === 0, mesh = isOld ? old[n] : neu[n];
    text((isOld ? 'PRIMA ' : 'ORA ') + sc.name, px + 2, py + 4);
    const mover = sc.movers[0];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = cx + (i + .5) * m - span / 2, z = cz + (j + .5) * m - span / 2;
      // pavement lit by the sodium lamps, with faint joints every metre
      let light = .25; for (const l of sc.lamps) { const r2 = (x - l[0]) ** 2 + (z - l[2]) ** 2, q = (l[1] * 1.3) ** 2; light += .85 * (q / (r2 + q)) ** 1.5; }
      light = Math.min(1.15, light);
      const joint = Math.abs(x - Math.round(x)) < m * .7 || Math.abs(z - Math.round(z)) < m * .7 ? .9 : 1;
      const c = [178 * light * joint, 134 * light * joint, 90 * light * joint].map(v => Math.min(255, v));
      sample(mesh, x, z, isOld, c);
      // where the thing itself stands: a thin outline (vehicles) or a small ring (the person's feet)
      const yaw = mover.yaw, rx = x - mover.x, rz = z - mover.z, a = rx * Math.cos(yaw) - rz * Math.sin(yaw), b = rx * Math.sin(yaw) + rz * Math.cos(yaw);
      const edge = mover.kind === 'ped' ? Math.abs(Math.hypot(a, b) - .24) < m * .9
        : (Math.abs(Math.abs(a) - mover.hw) < m && Math.abs(b) <= mover.hl) || (Math.abs(Math.abs(b) - mover.hl) < m && Math.abs(a) <= mover.hw);
      if (edge) { c[0] = 120; c[1] = 190; c[2] = 215; }
      // the front of the thing
      if (Math.hypot(a, b + (mover.kind === 'ped' ? .24 : mover.hl)) < m * 3) { c[0] = 80; c[1] = 230; c[2] = 255; }
      put(px + i, py + LABEL + j, c);
    }
  }
});
// ---- PNG
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const out = Buffer.alloc(12 + data.length); out.writeUInt32BE(data.length, 0); out.write(type, 4); data.copy(out, 8); out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length); return out; };
const head = Buffer.alloc(13); head.writeUInt32BE(sheet[0], 0); head.writeUInt32BE(sheet[1], 4); head[8] = 8; head[9] = 2;
const rows = Buffer.alloc((sheet[0] * 3 + 1) * sheet[1]); for (let y = 0; y < sheet[1]; y++) img.copy(rows, y * (sheet[0] * 3 + 1) + 1, y * sheet[0] * 3, (y + 1) * sheet[0] * 3);
writeFileSync(process.argv[2] || 'ombre-tavola.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
console.log('instances per scene:', neu.map(m => m.count).join(' '));
