// Before and after of the finish drawn here, with no browser: the game's own prepared geometry, a plain Lambert with a sun
// and a sky light, and lib/finish-shader.js ported by hand to JavaScript (keep them alike). A rough idea only, not the game.
//   node test/materiali-tavola.mjs <out folder> [model ...]      one PNG a model: front before/after, back before/after
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { GLTFLoader } = await import('../vendor/GLTFLoader.js');
const { MeshoptDecoder } = await import('../vendor/meshopt_decoder.module.js');
const { MeshoptSimplifier } = await import('../vendor/meshopt_simplifier.js');
const { bindSample, SAMPLED } = await import('../lib/material-sample.js');
const { readFile } = await import('../tools/bake-materials.mjs');
const { dustOn } = await import('../lib/finish-shader.js');
const { ModelCars, MODELS } = await import('../lib/model-cars.js');
const { GEO } = await import('../lib/props-geo.js');
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const sampleOf = name => { const f = readFileSync(new URL(`models/materiali/${name}.bin`, root)); return readFile(f); };
async function load(path) {      // the game's loader, on the file without its pictures
  const glb = readFileSync(new URL(path, root)), n = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + n)), rest = glb.subarray(20 + n);
  delete j.images; delete j.textures; const picture = e => e !== 'EXT_texture_webp' && e !== 'KHR_texture_basisu'; j.extensionsUsed = j.extensionsUsed?.filter(picture); j.extensionsRequired = j.extensionsRequired?.filter(picture);
  const strip = o => { for (const k in o) if (/Texture$/.test(k)) delete o[k]; else if (o[k] && typeof o[k] === 'object') strip(o[k]); }; strip(j.materials);
  let text = JSON.stringify(j); text += ' '.repeat((4 - Buffer.byteLength(text) % 4) % 4);
  const head = Buffer.alloc(20); [0x46546c67, 2, 20 + Buffer.byteLength(text) + rest.length, Buffer.byteLength(text), 0x4e4f534a].forEach((v, i) => head.writeUInt32LE(v, i * 4));
  const all = Buffer.concat([head, Buffer.from(text), rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

// ---- the finish shader, by hand
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const step = (e, x) => x < e ? 0 : 1, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fract = x => x - Math.floor(x), sin = Math.sin;
const finN = ([x, y, z]) => .5 + .62 * sin(x + 1.9 * sin(z * .63 + 1)) * sin(y * 1.13 + 1.7 * sin(x * .71)) * sin(z * .97 + 1.6 * sin(y * .83 + 2)) + .12 * sin(x * 2.3 - y * 1.7 + z * 2.9);
function finish(c0, fin, car, w, seen) {
  const kind = Math.floor(fin[0] + .5), wheel = (kind > 2.5 && kind < 5.5) || kind === 12, p = wheel ? [0, fin[1], fin[2]] : [fin[3], fin[1], fin[2]], s = [p[0] + car[0], p[1], p[2] + car[1]], dirt = car[2];
  const at = (k, o = 0) => finN([s[0] * k + o, s[1] * k + o, s[2] * k + o]), n1 = at(9), n2 = at(31, 4), n3 = at(95, 9), road = [.21, .18, .135];
  let c = c0, gloss = 0, mirror = .05; const R = w[2], tall = car[3]; if (kind === 13) c = c.map(v => v * mix(.42, 1, smooth(4, 10, seen))); const mul = k => c = c.map(v => v * k);
  if (kind === 1) { const bumper = step(w[3] - .27, Math.abs(p[2])) * step(p[1], .6 * tall), hood = step(p[2], w[0] + .42) * step(.6 * tall, p[1]), door = step(w[0] + .42, p[2]) * step(p[2], w[1] - .42) * step(p[1], 1.05 * tall);
    mul((1 - .24 * bumper) * (1 + .09 * door - .08 * hood) * (1 + (at(2.6) - .5) * .1 + (n3 - .5) * .05)); gloss = 1 - .7 * bumper; }
  else if (kind === 2) { mul(1 + (.56 * n3 - .28 + (n2 - .5) * .3) * (1 - .85 * smooth(.04, .2, (c[0] + c[1] + c[2]) / 3))); gloss = .06; }
  else if (kind === 3) { const turn = Math.atan2(p[1], p[2]) * R * 17, groove = smooth(.3, .42, Math.abs(fract(turn + .35 * sin(R * 40)) - .5)); mul((1 - .75 * groove) * (.75 + .5 * n2)); c = mix3(c, road.map(v => v * .8), .3 * dirt * n1); }
  else if (kind === 4) { const r = Math.hypot(p[1], p[2]) / R; mul(1 + 2.2 * (1 - smooth(.012, .03, Math.abs(r - .82)))); c = mix3(c, road.map(v => v * .55), clamp(dirt * .55 * smooth(.55, .8, n1) * smooth(.72, .95, r))); gloss = .08; }
  else if (kind === 12) { mul(.8 + .4 * n3); c = mix3(c, road.map(v => v * .55), clamp(dirt * .55 * smooth(.55, .8, n1) * smooth(.6, .95, Math.hypot(p[1], p[2]) / R))); gloss = .08; }
  else if (kind === 5) { const r = Math.hypot(p[1], p[2]) / R, pads = smooth(.16, .3, r) * (1 - smooth(.56, .66, r)), d = dirt * smooth(.2, .75, pads * .75 + (n2 - .5) * .7 + (n1 - .5) * .5); c = mix3(c, [.075, .048, .03], d * .85); gloss = .8 * (1 - d); mirror = .12; }
  else if (kind === 6) { const heat = smooth(.35, .75, at(6.5) + (n2 - .5) * .3); c = mix3(c, [c[0] * 1.05 + .012, c[1] * .68 + .005, c[2] * .42], heat).map(v => v * (.82 + .36 * n3)); gloss = .55 * (1 - .6 * heat); }
  else if (kind === 7) { const t = fract(p[2] * 1.7 + (n1 - .5) * .5), tint = t < .33 ? [.2, .125, .045] : t < .66 ? [.13, .06, .035] : [.05, .065, .13]; c = mix3(c, tint, .8).map(v => v * (.85 + .3 * n3)); gloss = .8; mirror = .1; }
  else if (kind === 8) { mul(.93 + .14 * n2); gloss = 1; mirror = .2; }
  else if (kind === 9) { c = mix3(c.map(v => v * .35), [.11, .045, .018], smooth(.55, .85, n2)); gloss = .25; }
  else if (kind === 10) mul(.65 + .7 * n3);
  if (!wheel && kind > 0 && kind < 11) {
    const low = smooth(.66 * tall, .2 * tall, p[1]), spray = Math.max(1 - smooth(.1, .42, Math.abs(p[2] - w[0] - w[2] - .12)), 1 - smooth(.1, .5, Math.abs(p[2] - w[1] - w[2] - .15))) * smooth(.9 * tall, .35 * tall, p[1]);
    const h = Math.max(low, spray * .85) * (.08 + 1.05 * dirt); let d = smooth(.12, 1.05, h + (n1 - .5) * .35 + (n2 - .5) * .22); const spots = smooth(.74, .9, at(130)) * smooth(.1, .6, h);
    d = clamp(d * .74 + spots * .22) * (kind === 2 ? .65 : 1) * car[4]; c = mix3(c, road.map(v => v * (.88 + .24 * n3)), d); gloss *= 1 - d;
  }
  return { c: kind > 0 ? c : c0, gloss, mirror };
}

function steel(c0, fin, [out, pit]) {      // gunShader
  const grip = smooth(.4, .6, fin[0]), edge = 1 - smooth(.0005, .0019, out), groove = 1 - smooth(.0006, .0022, pit), lum = (c0[0] + c0[1] + c0[2]) * .333, x = fin[2], y = fin[3], s = [y, x, y * .7 + x * .4], at = (k, o = 0) => finN(s.map(v => v * k + o));
  const worn = edge * smooth(.3, .8, at(120, 3));
  let metal = mix3([.012, .015, .022], [.07, .072, .082], smooth(.05, .75, lum)).map(v => v * (1 - .65 * groove) * (.8 + .4 * at(230))); metal = mix3(metal, [.42, .4, .37], worn * .85);
  const line = sin(y * 780 + x * 210 + 4 * sin(x * 130 + y * 45) + 5 * at(38)), wood = mix3([.045, .016, .006], [.22, .095, .03], .55 + .28 * line).map((v, i) => v * (.75 + .5 * at(75)) * clamp(lum * 2.4, .55, 1.2) * (1 - .5 * groove) + edge * [.06, .03, .012][i]);
  return { c: mix3(metal, wood, grip), gloss: mix(.9 + .3 * worn, .3, grip), mirror: mix(.14, .05, grip) };
}
const { markGun } = await import('../lib/finish-shader.js'), { sampleColours } = await import('../lib/material-sample.js');
async function revolver() {
  const g = await load('models/weapons/magnum.glb'); bindSample(g, 'magnum', sample); g.scene.updateMatrixWorld(true);
  const meshes = []; g.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  const box = new THREE.Box3().setFromObject(g.scene), mid = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length();
  for (const o of meshes) o.geometry = markGun(o.geometry, o.matrixWorld, THREE.BufferAttribute);
  for (const after of [false, true]) {
    const out = [], grey = new THREE.Color(.16, .16, .16);      // its own picture is not read here: a flat grey stands for it
    for (const o of meshes) {
      triangles(out, o.geometry, after, { own: grey, matrix: o.matrixWorld });
    }
    for (const t of out) t.gun = true;
    draw(after, out, [mid.x + r * 1.25, mid.y + r * .25, mid.z + r * .1], mid.toArray(), 38);
  }
}
// ---- drawing
const W = 640, H = 420, SUN = new THREE.Vector3(.35, .72, .6).normalize(), shots = [];
function draw(after, tris, eye, at, fov) {      // tris: { p: 3 Vector3, n: 3 Vector3, c: 3 colours, fin: 3 of 4 | null, car, w }
  const image = new Uint8Array(W * H * 3), cam = new THREE.PerspectiveCamera(fov, W / H, .02, 50); cam.position.fromArray(eye); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const depth = new Float32Array(W * H).fill(1e9), put = (o, rgb) => { for (let k = 0; k < 3; k++) { const x = rgb[k] * .95, a = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); image[o * 3 + k] = Math.round(255 * Math.pow(clamp(a), 1 / 2.2)); } };
  for (let i = 0; i < W * H; i++) put(i, [.3, .27, .23]);
  for (const t of tris) {
    const s = t.p.map(p => { const v = p.clone().project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2, v.z]; });
    const area = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(s[0][0], s[1][0], s[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(s[0][0], s[1][0], s[2][0]))), y0 = Math.max(0, Math.floor(Math.min(s[0][1], s[1][1], s[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(s[0][1], s[1][1], s[2][1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const b = [0, 1, 2].map(i => { const a = s[(i + 1) % 3], c = s[(i + 2) % 3]; return ((a[0] - x - .5) * (c[1] - y - .5) - (c[0] - x - .5) * (a[1] - y - .5)) / area; });
      if (b[0] < 0 || b[1] < 0 || b[2] < 0) continue;
      const z = b[0] * s[0][2] + b[1] * s[1][2] + b[2] * s[2][2], o = y * W + x; if (z >= depth[o]) continue; depth[o] = z;
      const N = new THREE.Vector3(); for (let i = 0; i < 3; i++) N.addScaledVector(t.n[i], b[i]); N.normalize();
      const P = new THREE.Vector3(); for (let i = 0; i < 3; i++) P.addScaledVector(t.p[i], b[i]);
      const V = cam.position.clone().sub(P).normalize(); if (N.dot(V) < 0) N.negate();
      let c = [0, 1, 2].map(k => b[0] * t.c[0][k] + b[1] * t.c[1][k] + b[2] * t.c[2][k]), gloss = 0, mirror = .05;
      if (after && t.fin) {
        const at = k => b[0] * t.fin[0][k] + b[1] * t.fin[1][k] + b[2] * t.fin[2][k], rgb3 = [0, 1, 2].map(at);
        const made = t.own ? rgb3.map((v, k) => t.own[k] * v / 192) : rgb3.map(v => (v / 255) ** 2), q = [0, 1, 2].map(k => b[0] * t.q[0][k] + b[1] * t.q[1][k] + b[2] * t.q[2][k]);
        ({ c, gloss, mirror } = finish(made, [t.fin[0][3], q[1], q[2], q[0]], t.car, t.w, cam.position.distanceTo(P)));
      }
      const sunlit = Math.max(0, N.dot(SUN)), sky = .5 + .22 * N.y;
      let rgb = c.map(v => v * (1.35 * sunlit + sky));
      if (gloss > .01) {
        const nh = clamp(N.dot(SUN.clone().add(V).normalize())), R = V.clone().negate().reflect(N), spot = (nh ** 90 * .24 + nh ** 12 * .025) * gloss * clamp(sunlit * 2);
        let env = R.y > 0 ? mix3([.72, .76, .8], [.22, .4, .72], Math.sqrt(R.y)) : mix3([.2, .16, .12], [.09, .08, .07], -R.y); env = env.map(v => v * (1 - .65 * Math.exp(-90 * (R.y - .03) ** 2)) * .85);
        const m = (mirror * .55 + .24 * (1 - clamp(N.dot(V))) ** 3) * gloss; rgb = mix3(rgb.map(v => v + spot * 3), env, m);
      }
      put(o, rgb);
    }
  }
  shots.push(image);
}
function triangles(out, g, after, { own, at, car, w, shift }) {
  const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, F = g.attributes.aFin, I = g.index.array, move = at || new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) {
    const v = [I[t], I[t + 1], I[t + 2]], kind = F ? F.getW(v[0]) : 0; if (!after && kind === 13) continue;
    const turns = (kind > 2 && kind < 6) || kind === 12, grey = new THREE.Vector3(.5, .5, .5);
    out.push({ p: v.map(i => new THREE.Vector3().fromBufferAttribute(P, i).add(move)), n: v.map(i => new THREE.Vector3().fromBufferAttribute(N, i)),
      q: v.map(i => { const p = new THREE.Vector3().fromBufferAttribute(P, i); if (!turns && shift) p.add(shift); return p.toArray(); }),
      c: v.map(i => own ? [own.r, own.g, own.b] : C ? [C.getX(i), C.getY(i), C.getZ(i)] : grey.toArray()), own: own ? [own.r, own.g, own.b] : null,
      fin: F ? v.map(i => [F.getX(i), F.getY(i), F.getZ(i), F.getW(i)]) : null, car, w });
  }
}
const COLOURS = ['#a81e1e', '#1f3f7a', '#e8e8e4', '#2f5d46', '#8f9498', '#d9a520', '#14161a'];
async function vehicle(name, n, seed) {
  const g = await load(MODELS[name].file); bindSample(g, name, sampleOf(name));
  const mc = Object.create(ModelCars.prototype); mc.ctx = { reflect: m => m }; const f = mc.prepare(g.scene, MODELS[name]), w = f.finW.value.toArray(), paint = new THREE.Color(COLOURS[n % COLOURS.length]), car = [3 + n, 7, seed, f.finH, MODELS[name].fixed ? 1 : dustOn(paint)];
  const offset = p => { if (!p.c0) return null; p.g.computeBoundingBox(); return p.c0.clone().sub(p.g.boundingBox.getCenter(new THREE.Vector3())); };
  const list = f.two ? f.lod.flatMap(([parts, at]) => parts.map(p => [p, at])) : [...f.intact.map(p => [p]), ...f.wheels.flatMap(x => x.parts.map(p => [p, x.at])), ...f.cab.wheel.parts.map(p => [p, f.cab.wheel.at])];
  const L = MODELS[name].length / 3.6, mid = [0, .62 * f.finH, 0];
  for (const eye of f.two ? [[-2.0, 1.1, -.55], [1.9, 1.1, .9]] : [[2.9 * L, 1.6 * f.finH, -2.7 * L], [-2.6 * L, 1.6 * f.finH, 3.0 * L]]) for (const after of [false, true]) {
    const out = [];
    for (const [p, at] of list) if (!p.key.startsWith('glass') && p.g.index.count) triangles(out, p.g, after, { own: p.key === 'paint' ? paint : null, at, car, w, shift: offset(p) });
    draw(after, out, eye, mid, 40);
  }
}
const [to = '.', ...names] = process.argv.slice(2);
for (const name of names.length ? names : SAMPLED.filter(n => n !== 'magnum')) {
  shots.length = 0; await vehicle(name, SAMPLED.indexOf(name), .55);
  const all = Buffer.alloc((W * 12 + 1) * H);
  shots.forEach((img, i) => { for (let y = 0; y < H; y++) all.set(img.subarray(y * W * 3, (y + 1) * W * 3), y * (W * 12 + 1) + 1 + i * W * 3); });
  save(`${to}/${name}.png`, W * 4, H, all);
}
function save(path, width, height, all) {
  const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)) >>> 0, 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 2, 0, 0, 0], 8);
  writeFileSync(path, Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(all)), chunk('IEND', Buffer.alloc(0))])); console.log(path);
}
