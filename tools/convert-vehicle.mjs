// Turns a downloaded car that was made for another engine (one picture for many colours, its own names and axes, real
// badges) into the form lib/model-cars.js reads: nose at +z, metres, wheels on the ground, the parts and materials under
// the names of .claude/skills/auto-veicoli, flat colours, an invented plate. Then tools/build-vehicles.mjs makes it light.
//   NODE_PATH=<scratch>/node_modules node tools/convert-vehicle.mjs <folder of originals> <out folder> [name ...]
import { createRequire } from 'node:module';
import path from 'node:path';
const need = createRequire(path.resolve(process.env.NODE_PATH || 'node_modules', 'x.js'));
const { NodeIO, Document } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const F = need('@gltf-transform/functions');
const sharp = need('sharp');

// --- the recipes. `is(node, material, at)` says what a triangle is; at = its middle, in the finished car's axes:
// `ahead`, `up` = the front plate moved by so much, where a bumper hides it
//   [part of the car, material, true = whatever its colour, not paint] · null = left out · material '*' = the colour of the picture there, few tints per part
// `paint` = in this material of the original, which colours of the picture (0-255) are the body's paint; the rest is trim
// `piece` = the box of the loose piece the triangle belongs to ([lowest corner, highest corner]), `clear` = how much of it one sees through
// `shut` = { a door left open in the original: the part whose axes it takes when shut }; it then turns about its own origin. The door of
//   the other side, when it is part of the body, is found as its mirror image and called by the same name with a * after it
// `fine` = the materials whose triangles are cut smaller where their picture changes colour inside them (lamps, borders)
const lamp = 'lamp', TRIM = '*';
const ucb = (file, length, plate, more) => ({ file, length, plate, nose: 'x', ...more, is(n, m) {      // Daniel Zhabotinsky's cars: one way of naming for all
  if (/Badges|Numberplates|_NP_|Suspension|Engine/i.test(n) || /Carbadges|Numberplates/.test(m)) return /Numberplates|_NP_/i.test(n) ? ['Plate'] : null;
  const wheel = n.match(/Wheel\w*?_(FL|FR|RL|RR)/); if (wheel) return ['Wheel_' + wheel[1], TRIM];
  const part = /Steering/.test(n) ? 'Steering_Wheel' : /Hood/.test(n) ? 'Bonnet' : /Trunk/.test(n) ? 'Boot' : 'Body';
  if (/Transperent/.test(m)) return [/Glass_Rear/.test(n) && this.tailgate ? 'Boot' : part, /light/i.test(n.replace(/UCB_Lights.*/, '')) ? 'Lens' : 'Glass'];
  if (/Headlights|Brakelights|Taillights|Blinkers|Reverse|Foglights/.test(n)) return [part, lamp];
  return [part, /body(mat)?_0|_Body(mat)?\b|bodymat/i.test(m) ? 'Paint_Body' : TRIM];
} });
const RECIPES = {
  'everyday-hatchback': ucb('ace_11_-_low_poly_model.glb', 3.85, 'ACE 11'),
  'tiny-two-seater': ucb('compact_07_-_low_poly_model.glb', 2.7, 'MINI 07'),
  'compact-crossover': ucb('urban_10_-_low_poly_model.glb', 4.3, 'URB 10'),
  'compact-sedan': ucb('kiri_10_-_low_poly_model.glb', 4.45, 'KIRI 10'),
  'sixties-estate': ucb('sialia_sw_68_-_low_poly_model.glb', 4.25, 'SW 68'),
  'eighties-estate': ucb('fairheaven_sw_84_-_low_poly_model.glb', 4.95, 'SW 84'),
  'woodside-estate': ucb('fairheaven_sw_80_-_low_poly_model.glb', 4.95, 'SW 80', { ahead: .07, up: .06 }),
  'nineties-estate': { file: 'audi_a4_b5.5_avant.glb', length: 4.54, plate: 'SW 95', nose: 'z', paint: { 'hull.001': ([r, , b]) => b - r > 14 && b < 90 }, fine: ['hull.001'],
    is(n, m, [x, y, z], rgb) {
      if (/^(rear )?(left|right)_/.test(n)) return ['Wheel_' + (n.startsWith('rear') ? 'R' : 'F') + (/left/.test(n) ? 'L' : 'R'), TRIM];
      if (n.startsWith('steering')) return ['Steering_Wheel', TRIM];
      if (/Glass/.test(m)) return ['Body', 'Glass'];
      const mid = Math.abs(x) < .245;
      if (/extra/.test(m) && mid && (z > 2.26 && y > .38 && y < .5 || z < -2.187 && y > .72 && y < .83)) return ['Plate'];
      if (/extra/.test(m) && mid && rgb[0] > 200 && (z > 2.15 && y > .59 && y < .7 || z < -2.16 && y > .9 && y < .97)) return null;      // the maker's rings
      if (/extra/.test(m) && y < .36 && z < -2.05) return ['Body', 'Steel'];      // tail pipes
      if (/hull/.test(m) && z > 1.7 && y > .5 && y < .78 && Math.abs(x) > .33) return ['Body', Math.abs(x) > .72 ? 'Lamp_Amber' : 'Lamp_LED'];
      if (/hull/.test(m) && z < -1.7 && y > .5 && y < 1 && Math.abs(x) > .4) return ['Body', lamp];
      return ['Body', TRIM];
    } },
  // one picture for everything, glass included; one door is part of the cab, the other one stood open; the back of the bed drops
  'kei-truck': { file: 'kei_truck.glb', length: 3.35, plate: 'KEI 660', nose: 'z', shut: { 'Cabin.001': 'Cabin' }, plates: [[.605, 1.658], [.585, -1.7]], paint: { TruckMaterial: ([r, g, b]) => r > 125 && b - r > 3 && b - r < 25 && b - g > 2 }, fine: ['TruckMaterial'], cuts: 6, fineTo: 2e-5,
    is(n, m, [x, y, z], [r, g, b], piece, clear) {
      const [a, c] = piece, size = c.map((v, k) => v - a[k]), part = n === 'Cabin.001' ? 'Door_R' : n === 'Cabin.001*' ? 'Door_L' : n === 'Cabin.002' && z < -1.585 && y > .63 && Math.abs(x) < .735 ? 'Tail_Lift' : 'Body';
      if (a[1] < .02 && size[1] < .65) return ['Wheel_' + (z > 0 ? 'F' : 'R') + (x > 0 ? 'L' : 'R'), TRIM, true];
      if (a[0] > .1 && size[0] < .4 && a[1] > .95 && c[1] < 1.2 && z > 1.1 && z < 1.45) return ['Steering_Wheel', TRIM, true];
      if (r > 200 && b < 60) return [part, lamp];
      if (z > 1.4 && Math.hypot(Math.abs(x) - .462, y - .815) < .08) return [part, 'Lamp_LED', true];
      if (z > 1.5 && y < .75 && clear > .1 || z > 1.62 && y < .69) return [part, 'Paint_Body'];      // behind the indicators, and the painted plate
      if (clear > .15) return [part, 'Glass', true];
      return [part, TRIM];
    } },
};

const linear = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const apply = (m, p, w) => [0, 1, 2].map(k => m[k] * p[0] + m[4 + k] * p[1] + m[8 + k] * p[2] + (w ? m[12 + k] : 0));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const POINTS = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 5 - i; j++) POINTS.push([(i + .33) / 5, (j + .33) / 5]);      // where a triangle's colour is looked up

// few tints for many triangles: k-means on their colours, weighted by area
function tints(list, k) {
  const c = []; for (const t of [...list].sort((a, b) => b.area - a.area)) { if (c.length < k && c.every(q => dist(q, t.rgb) > 22)) c.push([...t.rgb]); }
  for (let r = 0; r < 8; r++) {
    const s = c.map(() => [0, 0, 0, 1e-9]);
    for (const t of list) { let b = 0; for (let i = 1; i < c.length; i++) if (dist(c[i], t.rgb) < dist(c[b], t.rgb)) b = i; t.tint = b; for (let q = 0; q < 3; q++) s[b][q] += t.rgb[q] * t.area; s[b][3] += t.area; }
    s.forEach((v, i) => { if (v[3] > 1e-8) c[i] = v.slice(0, 3).map(x => x / v[3]); });
  }
  return c;
}
// the axis a flat round thing turns about: across which its points lie closest to a plane
function axle(pts) {
  const m = [0, 1, 2].map(k => pts.reduce((a, p) => a + p[k], 0) / pts.length); let best = [Infinity];
  for (let a = 0; a < 90; a++) { const d = [0, -Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)]; let v = 0; for (const p of pts) v += ((p[1] - m[1]) * d[1] + (p[2] - m[2]) * d[2]) ** 2; if (v < best[0]) best = [v, a * Math.PI / 180]; }
  return best[1];
}

// the colours of a triangle, looked up at a few points of its picture
function look({ data, info }, uv) {
  const wrap = (x, s) => Math.min(s - 1, Math.floor((x - Math.floor(x)) * s));
  return POINTS.map(([a, b]) => { const at = k => uv[0][k] * (1 - a - b) + uv[1][k] * a + uv[2][k] * b, o = (wrap(at(1), info.height) * info.width + wrap(at(0), info.width)) * 4; return [data[o], data[o + 1], data[o + 2], data[o + 3]]; });
}
function quarter(t) {
  const mid = (a, b) => a.map((x, k) => (x + b[k]) / 2), six = l => [...l, mid(l[0], l[1]), mid(l[1], l[2]), mid(l[2], l[0])], P = six(t.pos), N = six(t.nor).map(unit), U = six(t.uvs);
  return [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]].map(q => { const pos = q.map(i => P[i]), uvs = q.map(i => U[i]); return { ...t, pos, nor: q.map(i => N[i]), uvs, rgbs: look(t.pic, uvs), area: t.area / 4, at: [0, 1, 2].map(k => (pos[0][k] + pos[1][k] + pos[2][k]) / 3) }; });
}
// the loose pieces the car is made of: each triangle gets the box its own piece fills
function loose(tris) {
  const up = new Map(), find = k => { while (up.get(k) !== k) k = up.get(k); return k; }, keys = tris.map(t => t.pos.map(p => p.map(x => Math.round(x * 2e3)).join())), box = new Map();
  for (const k of keys) { for (const q of k) if (!up.has(q)) up.set(q, q); up.set(find(k[1]), find(k[0])); up.set(find(k[2]), find(k[0])); }
  tris.forEach((t, i) => { const k = find(keys[i][0]), b = t.piece = box.get(k) || box.set(k, [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]).get(k); for (const p of t.pos) for (let q = 0; q < 3; q++) { b[0][q] = Math.min(b[0][q], p[q]); b[1][q] = Math.max(b[1][q], p[q]); } });
}
// PIECES=1: lists the small loose pieces at the two ends of the car, where badges are, with the box each one fills
function pieces(tris) {
  const up = new Map(), find = k => { while (up.get(k) !== k) k = up.get(k); return k; }, key = p => p.map(x => Math.round(x * 5e3)).join();
  for (const t of tris) { const k = t.pos.map(key); for (const q of k) if (!up.has(q)) up.set(q, q); up.set(find(k[1]), find(k[0])); up.set(find(k[2]), find(k[0])); }
  const all = new Map(); for (const t of tris) { const k = find(key(t.pos[0])); (all.get(k) || all.set(k, []).get(k)).push(t); }
  for (const l of all.values()) { const p = l.flatMap(t => t.pos), a = [0, 1, 2].map(k => Math.min(...p.map(q => q[k]))), b = [0, 1, 2].map(k => Math.max(...p.map(q => q[k])));
    if ((a[2] > 1.5 || b[2] < -1.5) && b[0] - a[0] < .7 && b[1] - a[1] < .2) console.log(l.length, l[0].mat, a.map(x => x.toFixed(3)).join(' '), '→', b.map(x => x.toFixed(3)).join(' '), l[0].rgbs[0].join()); }
}

const [from, out, ...only] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [name, R] of Object.entries(RECIPES)) {
  if (only.length && !only.includes(name)) continue;
  const src = await io.read(path.join(from, R.file)), pictures = new Map();
  for (const t of src.getRoot().listTextures()) pictures.set(t, await sharp(Buffer.from(t.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
  // every triangle, in the car's axes
  const tris = [], hinges = new Map(), turn = p => R.nose === 'x' ? [-p[2], p[1], p[0]] : R.nose === '-z' ? [-p[0], p[1], -p[2]] : R.nose === '-x' ? [p[2], p[1], -p[0]] : p;
  for (const node of src.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh || R.skip?.(node.getName())) continue;
    const own = node.getName() === 'defaultMaterial' ? node.getParentNode() : node, name = own.getName(), like = R.shut?.[name];      // some exporters name the group, not the mesh
    let W = node.getWorldMatrix(); if (like) { const at = W.slice(12); W = [...src.getRoot().listNodes().find(q => q.getName() === like).listChildren()[0].getWorldMatrix().slice(0, 12), ...at]; hinges.set(name, turn(at.slice(0, 3))); }
    const X = [0, 4, 8].map(i => [W[i], W[i + 1], W[i + 2]]), flip = cross(X[0], X[1]).reduce((a, v, k) => a + v * X[2][k], 0) < 0;
    const co = [cross(X[1], X[2]), cross(X[2], X[0]), cross(X[0], X[1])], normal = n => { const v = [0, 1, 2].map(k => co[0][k] * n[0] + co[1][k] * n[1] + co[2][k] * n[2]); return unit(turn(flip ? v.map(x => -x) : v)); };
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), mat = p.getMaterial(), pic = U && pictures.get(mat.getBaseColorTexture()), f = mat.getBaseColorFactor(), e = [];
      const n = I ? I.getCount() : P.getCount();
      for (let i = 0; i < n; i += 3) {
        const v = [0, 1, 2].map(k => I ? I.getScalar(i + k) : i + k); if (flip) v.reverse();
        const pos = v.map(k => turn(apply(W, P.getElement(k, []), true))), nor = v.map(k => N ? normal(N.getElement(k, e)) : null), rgbs = [];
        if (!nor[0]) nor.fill(unit(cross(pos[1].map((x, k) => x - pos[0][k]), pos[2].map((x, k) => x - pos[0][k]))));
        if (pic) rgbs.push(...look(pic, v.map(k => U.getElement(k, []))));
        const uvs = pic && v.map(k => U.getElement(k, []));
        const own = f.slice(0, 3).map(x => 255 * (x <= .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055));
        tris.push({ pos, nor, node: name, mat: mat.getName(), rgbs: rgbs.length ? rgbs : [own], pic, uvs, area: Math.hypot(...cross(pos[1].map((x, k) => x - pos[0][k]), pos[2].map((x, k) => x - pos[0][k]))) / 2 });
      }
    }
  }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of tris) for (const p of t.pos) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const s = R.length / (hi[2] - lo[2]), off = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2];
  for (const t of tris) { t.pos = t.pos.map(p => p.map((x, k) => (x - off[k]) * s)); t.at = [0, 1, 2].map(k => (t.pos[0][k] + t.pos[1][k] + t.pos[2][k]) / 3); t.area *= s * s; }
  for (const [n, at] of hinges) hinges.set(n, at.map((x, k) => (x - off[k]) * s));
  for (const [door, body] of Object.entries(R.shut || {})) {
    const same = tris.filter(t => t.node === door).map(t => t.at), near = (a, b) => Math.abs(a[0] + b[0]) < .004 && Math.abs(a[1] - b[1]) < .004 && Math.abs(a[2] - b[2]) < .004, [x, y, z] = hinges.get(door); hinges.set(door + '*', [-x, y, z]);
    for (const t of tris) if (t.node === body && same.some(q => near(t.at, q))) t.node = door + '*';
  }
  if (R.is.length > 4) loose(tris);
  if (process.env.SHOW) console.log(name, 'size', hi.map((h, k) => ((h - lo[k]) * s).toFixed(2)).join(' × '));
  if (process.env.PIECES) pieces(tris);
  const painted = t => { const is = R.paint?.[t.mat]; return is ? t.rgbs.filter(is).length / t.rgbs.length : 0; };
  for (let r = 0; r < (R.cuts || 2); r++) for (let i = tris.length; i--;) {      // cut in four, so that the edge between two colours stays clean
    const t = tris[i]; if (!t.uvs || !R.fine?.includes(t.mat) || t.area < (R.fineTo || 6e-5)) continue; const f = painted(t), wide = t.at[2] < -1.7 && t.rgbs.some(c => dist(c, t.rgbs[0]) > 70);
    if (f > (R.cuts ? 0 : .1) && f < (R.cuts ? 1 : .9) || wide) tris.splice(i, 1, ...quarter(t));
  }
  // what each one is
  const parts = new Map(), plates = [[], []];
  for (const t of tris) {
    t.rgb = [0, 1, 2].map(k => t.rgbs.reduce((a, c) => a + c[k], 0) / t.rgbs.length);
    const paint = painted(t) > .5, clear = 1 - t.rgbs.reduce((a, c) => a + (c[3] ?? 255), 0) / t.rgbs.length / 255, w = R.is(t.node, t.mat, t.at, t.rgb, t.piece, clear); if (!w) continue;
    if (w[0] === 'Plate') { plates[t.at[2] > 0 ? 0 : 1].push(t); continue; }
    let [part, mat] = w; if (paint && !w[2]) mat = 'Paint_Body';
    if (mat === lamp) { const [r, g, b] = t.rgb; mat = r > 60 && g < r * .42 ? t.at[2] > 0 ? 'Lamp_Amber' : 'Lamp_Red' : r > 60 && b < r * .45 ? 'Lamp_Amber' : r + g + b > 210 ? 'Lamp_LED' : TRIM; }
    const p = parts.get(part) || parts.set(part, new Map()).get(part); (p.get(mat) || p.set(mat, []).get(mat)).push(t);
  }
  // the new file
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(name), mats = new Map(), white = [1, 1, 1];
  const FLAT = { Paint_Body: [.5, .5, .5], Glass: [.006, .009, .011, .42], Lens: [.85, .9, .95, .16], Lamp_Red: [.55, .01, .01], Lamp_Amber: [.7, .2, .01], Lamp_LED: [.75, .77, .8], Steel: [.3, .3, .32] };
  const material = (key, c) => mats.get(key) || mats.set(key, doc.createMaterial(key).setBaseColorFactor([c[0], c[1], c[2], c[3] ?? 1]).setAlphaMode(c[3] ? 'BLEND' : 'OPAQUE').setMetallicFactor(0)).get(key);
  const add = (mesh, list, mat, at, back, uv) => {
    const P = [], N = [], c = Math.cos(back), z = Math.sin(back), un = v => [v[0], v[1] * c + v[2] * z, -v[1] * z + v[2] * c];      // the part's own axes: tilted by `back` about x
    for (const t of list) for (let k = 0; k < 3; k++) { P.push(...un(t.pos[k].map((x, q) => x - at[q]))); N.push(...un(t.nor[k])); }
    const prim = doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buffer)).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from({ length: P.length / 3 }, (_, i) => i)).setBuffer(buffer));
    if (uv) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buffer)); mesh.addPrimitive(prim);
  };
  const body = doc.createNode('Body'); scene.addChild(body);
  for (const [part, groups] of parts) {
    const all = [...groups.values()].flat(), a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const t of all) for (const p of t.pos) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[k]); b[k] = Math.max(b[k], p[k]); }
    const mid = a.map((x, k) => (x + b[k]) / 2), at = part === 'Body' ? [0, 0, 0] : part === 'Bonnet' ? [0, b[1], a[2]] : part === 'Boot' ? [0, b[1], b[2]] : part === 'Tail_Lift' ? [0, a[1], a[2]] : hinges.get(all[0].node) || mid;
    const back = part === 'Steering_Wheel' ? axle(all.flatMap(t => t.pos)) : 0, mesh = doc.createMesh(part);
    for (const [mat, list] of groups) {
      if (FLAT[mat]) { add(mesh, list, material(mat, FLAT[mat]), at, back); continue; }
      const c = tints(list, part.startsWith('Wheel') ? 6 : 14); c.forEach((rgb, i) => { const l = list.filter(t => t.tint === i); if (l.length) add(mesh, l, material('Trim_' + rgb.map(x => Math.round(x)).join('_'), rgb.map(linear)), at, back); });
    }
    const node = part === 'Body' ? body : doc.createNode(part).setTranslation(at).setRotation([Math.sin(back / 2), 0, 0, Math.cos(back / 2)]); node.setMesh(mesh); if (node !== body) body.addChild(node);
  }
  // an invented plate where the real one was, or where the recipe says: [y, z, tilt] at the front and at the back
  const picture = doc.createTexture('Plate').setMimeType('image/png').setImage(await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="56"><rect width="256" height="56" rx="6" fill="#f2f2ee"/><rect width="24" height="56" fill="#1d4fa3"/><rect x="232" width="24" height="56" fill="#1d4fa3"/><text x="128" y="43" font-family="Helvetica" font-weight="bold" font-size="42" text-anchor="middle" fill="#15171a">${R.plate}</text></svg>`)).png().toBuffer());
  const pm = doc.createMaterial('Plate').setBaseColorTexture(picture).setMetallicFactor(0), mesh = doc.createMesh('Plate');
  for (const i of [0, 1]) {
    let [y, z, tilt = 0] = R.plates?.[i] || []; const sign = i ? -1 : 1;
    if (y === undefined) { const l = plates[i].flatMap(t => t.pos); if (!l.length) continue; y = (Math.min(...l.map(p => p[1])) + Math.max(...l.map(p => p[1]))) / 2; z = sign * Math.max(...l.map(p => p[2] * sign)); if (!i) { y += R.up || 0; z += R.ahead || 0; } }
    const w = .23, h = .05, dz = Math.sin(tilt) * h * sign, p = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, u]) => [x * sign, y + u * Math.cos(tilt), z + sign * .006 - (u / h) * dz]), n = [0, Math.sin(tilt), sign * Math.cos(tilt)];
    add(mesh, [[0, 1, 2], [0, 2, 3]].map(q => ({ pos: q.map(k => p[k]), nor: [n, n, n] })), pm, [0, 0, 0], 0, [0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0]);
  }
  if (mesh.listPrimitives().length) body.addChild(doc.createNode('Plate').setMesh(mesh));
  await doc.transform(F.weld(), F.prune({ keepLeaves: true }));
  await io.write(path.join(out, name + '.glb'), doc);
  console.log(name, [...parts].map(([k, g]) => `${k} ${[...g.values()].flat().length}`).join(', '), '· plates', plates.map(l => l.length).join('+'));
}
