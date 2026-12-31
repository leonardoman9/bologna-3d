// Are the far lamps of cars seen? The size and brightness a lamp gets from the shader of glowPoints (lib/lights-models.js),
// worked out with its own uniforms, and how many of the pretend ones are in line of sight past the buildings.
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
const at = f => new URL('../' + f, import.meta.url).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const models = await import(at('lib/lights-models.js')), { read } = await import(at('lib/far-data.js')), { FarTraffic } = await import(at('lib/far-traffic.js'));
let failed = 0; const check = (name, ok, more = '') => { console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${more ? ` (${more})` : ''}`); if (!ok) failed++; };

// ---- one lamp on a screen 1000 px high (fov 62), clear night. As the two shaders do it
const u = (look, k) => models.glowPoints(1, { value: 1 }, undefined, undefined, undefined, look).mesh.material.uniforms[k]?.value;
const K = 1000 / 2 / Math.tan(31 * Math.PI / 180);
function lamp(look, size, rgb, d) {
  const v = (k, was) => u(look, k) ?? was, raw = size * 3.4 * K / d, px = Math.max(v('uMin', 2.6), Math.min(170, raw)), big = Math.max(0, Math.min(1, (px - 10) / 50));
  const c = rgb.map(q => q * v('uGain', 1) * Math.min(1, (raw / px) ** v('uFall', .55)) * Math.exp(-d / 7000)), core = v('uCore', 9) * (1 - big) + 170 * big;
  const solid = v('uSolid', 0), lum = .45 * (c[0] + c[1] + c[2]);
  return { px, core: px * Math.sqrt(Math.LN2 / core), red: c[0] * .38 + ((c[0] * .45 + .55) * lum) * (1 - solid) + c[0] * solid };      // core: width at half height, px; red: at the centre
}
const HEAD = [1, .9, .7], TAIL = [.6, .042, .024], STREET = [1, .73, .44];
for (const d of [300, 600, 1000]) {
  const h = lamp(models.CAR_LOOK, .45, HEAD, d), t = lamp(models.CAR_LOOK, .36, TAIL, d), s = lamp(undefined, 1, STREET, d);
  console.log(`     ${d} m: faro ${h.px.toFixed(1)} px, nucleo ${h.core.toFixed(1)} px, ${h.red.toFixed(2)}; stop ${t.red.toFixed(2)}; lampione ${s.px.toFixed(1)} px, nucleo ${s.core.toFixed(1)} px, ${s.red.toFixed(2)}`);
  check(`a ${d} m il nucleo di un faro è largo almeno 2 px`, h.core >= 2 && t.core >= 2, h.core.toFixed(2));
  check(`a ${d} m fari e stop si vedono, più deboli di un lampione`, h.red >= .4 && t.red >= .25 && h.red < s.red, `${h.red.toFixed(2)} / ${t.red.toFixed(2)} contro ${s.red.toFixed(2)}`);
}
check('i lampioni restano come prima', u(undefined, 'uMin') === 2.6 && u(undefined, 'uCore') === 9 && u(undefined, 'uFall') === .55 && u(undefined, 'uGain') === 1 && u(undefined, 'uSolid') === 0);
check('gli effetti usano l’aspetto delle auto', /carPoints = ctx\.carPoints = .*CAR_LOOK/.test(readFileSync(new URL('../layers/effects.js', import.meta.url), 'utf8')));

// ---- line of sight past the buildings of the city (flat ground)
const C = 60, grid = new Map();
for (const n of readdirSync(new URL('../data/t/', import.meta.url))) for (const s of Object.values(JSON.parse(readFileSync(new URL('../data/t/' + n, import.meta.url))))) for (const b of s.b || []) {
  if (b.k === 'roof') continue;
  for (const r of b.p) r.forEach((a, i) => { const c = r[(i + 1) % r.length], e = [a[0], a[1], c[0], c[1], b.h || 10];
    for (let x = Math.floor(Math.min(a[0], c[0]) / C); x <= Math.floor(Math.max(a[0], c[0]) / C); x++) for (let z = Math.floor(Math.min(a[1], c[1]) / C); z <= Math.floor(Math.max(a[1], c[1]) / C); z++) { const k = x * 8192 + z, q = grid.get(k); q ? q.push(e) : grid.set(k, [e]); } });
}
function sees(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dz = bz - az, steps = Math.ceil(Math.hypot(dx, dz) / 20), done = new Set();
  for (let s = 0; s <= steps; s++) {
    const cx = Math.floor((ax + dx * s / steps) / C), cz = Math.floor((az + dz * s / steps) / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const k = (cx + i) * 8192 + cz + j; if (done.has(k)) continue; done.add(k);
      for (const [x0, z0, x1, z1, h] of grid.get(k) || []) { const ex = x1 - x0, ez = z1 - z0, den = dx * ez - dz * ex; if (!den) continue; const t = ((x0 - ax) * ez - (z0 - az) * ex) / den, w = ((x0 - ax) * dz - (z0 - az) * dx) / den; if (t > .002 && t < .998 && w >= 0 && w <= 1 && ay + (by - ay) * t < h) return false; }
    }
  }
  return true;
}
const f = readFileSync(new URL('../data/traffic-far.bin', import.meta.url)), D = read(f.buffer.slice(f.byteOffset, f.byteOffset + f.length));
function view(x, z, yaw, eye, fov, pitch) {
  let seed = 7; const far = new FarTraffic(D, null, () => (seed = seed * 16807 % 2147483647) / 2147483647), s = { x, z, cx: x, cz: z, cy: eye, night: 1, quality: 2, hour: 21.5, density: 1, radius: 290, open: eye > 12, mode: 'walk', beyond: 0 };
  let points = []; const sink = { push: (px, py, pz) => points.push([px, py, pz]) };
  for (let i = 0; i < 1800; i++) { points = []; far.update(1 / 60, s, sink); }
  const k = 1000 / 2 / Math.tan(fov * Math.PI / 360), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let n = 0; for (const [px, py, pz] of points) {
    const ahead = (px - x) * fx + (pz - z) * fz, side = -(px - x) * fz + (pz - z) * fx, up = py - eye, zc = ahead * Math.cos(pitch) + up * Math.sin(pitch), yc = up * Math.cos(pitch) - ahead * Math.sin(pitch);
    if (zc > 1 && Math.abs(side / zc * k) < 890 && Math.abs(yc / zc * k) < 500 && sees(x, eye, z, px, py, pz)) n++;
  }
  return { seen: n, cars: far.count, target: far.target };
}
const avenue = view(-272, 831, -1.73, 1.65, 62, .01);
check('dal viale dritto si vedono almeno 50 luci lontane', avenue.seen >= 50, `${avenue.seen}`);
let seen = 0; for (const yaw of [.8, 2.4, 4]) seen += view(0, 0, yaw, 98, 50, -.22).seen;
check('dalla torre almeno 250 luci in tre direzioni', seen >= 250, `${seen}`);
check('le auto non si ammassano oltre il numero voluto', avenue.cars <= avenue.target + 30, `${avenue.cars} su ${avenue.target}`);

console.log(failed ? `${failed} falliti` : 'tutto a posto'); process.exit(failed ? 1 : 0);
