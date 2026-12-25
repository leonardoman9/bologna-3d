// Cars drawn from downloaded models (models/cars, see models/CREDITS.txt) instead of the city's own instanced bodies. A
// vehicle with `model` set keeps the physics of its type; its looks come from here: wheels that turn and steer, head,
// brake and indicator lamps, dents. Each file is merged into a handful of meshes, so that a car costs few draw calls.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { MeshoptSimplifier } from '../vendor/meshopt_simplifier.js';

// Beyond FAR metres a whole, shut car is drawn light and in one go with the others of its model: the body simplified (by
// meshoptimizer) with the wheels fixed in it. Close up, broken, burning or driven, it is the full model of its own.
// Parked ones go light sooner; past DISTANT a coarser body still (vertices gathered on a grid), for hundreds at a time.
const FAR = 24, PARKED = 15, DISTANT = 55, MANY = 400;
function coarse(g, cell) {
  const p = g.attributes.position, key = new Map(), to = new Int32Array(p.count), first = [];
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) / cell) + ',' + Math.round(p.getY(i) / cell) + ',' + Math.round(p.getZ(i) / cell); let j = key.get(k); if (j === undefined) { key.set(k, j = first.length); first.push(i); } to[i] = j; }
  const seen = new Set(), idx = [], I = g.index.array;
  for (let t = 0; t < I.length; t += 3) { const a = to[I[t]], b = to[I[t+1]], c = to[I[t+2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (!seen.has(k)) { seen.add(k); idx.push(a, b, c); } }
  const q = new THREE.BufferGeometry(); q.setIndex(idx);
  for (const [n, a] of Object.entries(g.attributes)) { const k = a.itemSize, out = new Float32Array(first.length * k); first.forEach((i, j) => { for (let c = 0; c < k; c++) out[j * k + c] = a.array[i * k + c]; }); q.setAttribute(n, new THREE.BufferAttribute(out, k)); }
  q.computeVertexNormals(); return q;
}

// which model stands at a parking place: any that fits it, the sports cars seldom. r1, r2 = numbers of the place
export function parkedModel(length, r1, r2) {
  const fits = Object.keys(MODELS).filter(k => MODELS[k].length <= length + .45 && (MODELS[k].type === 'ferraresi') === (r2 < .04));
  return fits[Math.floor(r1 * fits.length)] || 'retro-city-car';
}
export const paintOf = r => PAINTS[Math.floor(r * PAINTS.length)];
function lighter(g, ratio) {
  const at = g.attributes.position.array, index = new Uint32Array(g.index.array), target = Math.max(3, Math.floor(index.length * ratio / 3) * 3);
  const [kept] = index.length > 90 ? MeshoptSimplifier.simplify(index, new Float32Array(at), 3, target, .15) : [index];
  const map = new Map(), from = [], idx = Array.from(kept, i => { let j = map.get(i); if (j === undefined) { map.set(i, j = from.length); from.push(i); } return j; });
  const q = new THREE.BufferGeometry(); q.setIndex(idx);
  for (const [n, a] of Object.entries(g.attributes)) { const k = a.itemSize, out = new Float32Array(from.length * k); from.forEach((i, j) => { for (let c = 0; c < k; c++) out[j * k + c] = a.array[i * k + c]; }); q.setAttribute(n, new THREE.BufferAttribute(out, k)); }
  return q;
}
// the lit box on a taxi's roof
const SIGN = new THREE.BoxGeometry(.42, .15, .16), SIGN_MAT = new THREE.MeshLambertMaterial({ color: 0xf4f4ef, emissive: 0xffd27a, emissiveIntensity: .25 }), WHITE = new THREE.Color(0xf4f4ef);
const MAT = new THREE.Matrix4(), TURN = new THREE.Quaternion(), ANGLES = new THREE.Euler(), AT = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

// length, width (mirrors folded in) in metres, as modelled; `type` = whose physics it borrows
const car = (file, label, type, length, width) => ({ file: `models/cars/${file}.glb`, label, type, length, width });
export const MODELS = {
  'hot-hatchback': car('hot-hatchback', 'Compatta sportiva', 'hatch', 4.22, 1.84),
  'retro-city-car': car('retro-city-car', 'Citycar rétro', 'mini', 3.59, 1.66),
  'executive-sedan': car('executive-sedan', 'Berlina di lusso', 'saloon', 5.01, 1.9),
  'sport-sedan': car('sport-sedan', 'Berlina sportiva', 'saloon', 4.81, 1.86),
  'electric-fastback': car('electric-fastback', 'Elettrica', 'saloon', 4.6, 1.86),
  'luxury-limousine': car('luxury-limousine', 'Limousine', 'saloon', 5.48, 1.98),
  'luxury-suv': car('luxury-suv', 'Grande SUV', 'suv', 4.96, 2.0),
  'boxy-off-roader': car('boxy-off-roader', 'Fuoristrada', 'suv', 4.78, 1.96),
  'muscle-coupe': car('muscle-coupe', 'Coupé americana', 'ferraresi', 4.87, 1.9),
  'grand-tourer': car('grand-tourer', 'Gran turismo', 'ferraresi', 4.78, 1.9),
  'rear-engine-sports-coupe': car('rear-engine-sports-coupe', 'Coupé sportiva', 'ferraresi', 4.33, 1.82),
  'mid-engine-supercar': car('mid-engine-supercar', 'Supercar', 'ferraresi', 4.46, 1.94),
};
// materials that light up, by the name they have in the files
const LAMPS = { LED: 'head', Projector: 'head', Bulb: 'head', Lamp_Red: 'tail', LED_Red: 'tail', Lamp_Amber: 'amber' };
const GLOW = { head: 0xfff1d6, tail: 0xff2a1a, amber: 0xff9a18 };

// the colours the same model can be found in: the common ones several times over, as on the street
const PAINTS = ['#e8e8e4', '#e8e8e4', '#e8e8e4', '#8f9498', '#8f9498', '#8f9498', '#4a4f55', '#4a4f55', '#14161a', '#14161a', '#1f3f7a', '#1f3f7a', '#a81e1e', '#a81e1e', '#2f5d46', '#6b2130', '#d9a520', '#d8641e', '#3f7f86', '#a9d6c4', '#cbbd9a'].map(c => new THREE.Color(c));

// The files have the body in one piece: the two front doors are cut out of it here, along straight lines, so that they can
// swing. Returns [what stays, left door, right door], with null for a part this piece has nothing of.
// `regions` = [{ pick(x, y, z): the triangles it may take, planes: [[axis, limit, sign]], keys: which pieces }]
function cutParts(g, regions, glass) {
  const names = Object.keys(g.attributes), data = names.map(n => Array.from(g.attributes[n].array)), size = names.map(n => g.attributes[n].itemSize);
  const P = data[names.indexOf('position')], index = g.index.array, out = [[], ...regions.map(() => [])];
  const at = (i, k) => P[i * 3 + k];
  const mix = (a, b, t) => { const i = P.length / 3; data.forEach((d, n) => { for (let k = 0; k < size[n]; k++) d.push(d[a * size[n] + k] + (d[b * size[n] + k] - d[a * size[n] + k]) * t); }); return i; };
  const fan = (to, poly) => { for (let i = 2; i < poly.length; i++) to.push(poly[0], poly[i - 1], poly[i]); };
  for (let t = 0; t < index.length; t += 3) {
    let poly = [index[t], index[t + 1], index[t + 2]];
    const c = [0, 1, 2].map(k => (at(poly[0], k) + at(poly[1], k) + at(poly[2], k)) / 3), r = regions.findIndex(q => (glass || !q.glass) && q.pick(...c));
    if (r < 0) { fan(out[0], poly); continue; }
    for (const [axis, limit, sign] of regions[r].planes) {
      const inside = [], outside = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], da = (at(a, axis) - limit) * sign, db = (at(b, axis) - limit) * sign;
        (da >= 0 ? inside : outside).push(a);
        if (da >= 0 !== db >= 0) { const m = mix(a, b, da / (da - db)); inside.push(m); outside.push(m); }
      }
      fan(out[0], outside); poly = inside; if (poly.length < 3) break;
    }
    if (poly.length > 2) fan(out[r + 1], poly);
  }
  return out.map(tris => {
    if (!tris.length) return null;
    const map = new Map(), keep = [], idx = tris.map(i => { let j = map.get(i); if (j === undefined) { map.set(i, j = keep.length); keep.push(i); } return j; });
    const part = new THREE.BufferGeometry(); part.setIndex(idx);
    names.forEach((n, m) => { const a = new Float32Array(keep.length * size[m]); keep.forEach((i, j) => { for (let k = 0; k < size[m]; k++) a[j * size[m] + k] = data[m][i * size[m] + k]; }); part.setAttribute(n, new THREE.BufferAttribute(a, size[m])); });
    return part;
  });
}

// what is left after a fire: everything sooty black, the panes gone
const CHAR = new THREE.MeshLambertMaterial({ color: 0x17120f, side: THREE.DoubleSide });

// From the driver's seat the model's own interior is what one sees. It gets little light under the roof (Lambert, no
// bounces), so for the driven car the trim also gives back part of its own colour, less at night, and the glass is clearer.
// And the roof is drawn a little higher (`lift`: from which height, by how much, within what half width), for a wide
// windscreen also in the low cars: from inside nobody can tell, and nothing outside sees it.
const CABIN = { value: new THREE.Vector2(1.2, .034) };
function seenFromInside(m, lift) {
  const c = m.clone(), lit = c.vertexColors && !c.transparent;
  if (c.transparent) c.opacity = Math.min(c.opacity, .1);
  c.onBeforeCompile = sh => {
    sh.uniforms.uCabin = CABIN; sh.uniforms.uRoof = lift;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uRoof;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (transformed.y > uRoof.x && abs(transformed.x) < uRoof.z) transformed.y = uRoof.x + (transformed.y - uRoof.x) * uRoof.y;');
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uCabin;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uCabin.x + uCabin.y;');
  };
  c.customProgramCacheKey = () => lit ? 'cabin-lit' : 'cabin';
  return c;
}

// whoever is at the wheel, as much as shows through the windows
const TORSO = new THREE.CapsuleGeometry(.17, .3, 3, 8), HEAD = new THREE.SphereGeometry(.12, 10, 8), SKIN = new THREE.MeshLambertMaterial({ color: 0xc69276 });
const SHIRTS = [0x2e3a55, 0x6b2f2a, 0x3d4a3a, 0x222226, 0x8a8f96, 0x7a5a38].map(color => new THREE.MeshLambertMaterial({ color }));

export class ModelCars {
  constructor(ctx) {
    ctx.carModels = this;
    this.ctx = ctx; this.scene = ctx.scene; this.files = {}; this.far = {}; this.distant = {}; this.signs = new THREE.InstancedMesh(SIGN, SIGN_MAT, MANY); this.signs.frustumCulled = false; this.signs.count = 0; ctx.scene.add(this.signs); this.shown = new Map(); this.frame = 0; this.now = 0; this.dt = .016;
    // fetched one after the other shortly after the city starts, so that none is waited for when it first appears
    setTimeout(() => { for (const n in MODELS) this.load(n).catch(() => delete this.files[n]); }, 200);
  }
  load(name) {
    return this.files[name] ||= new GLTFLoader().loadAsync(MODELS[name].file).then(async g => { await MeshoptSimplifier.ready; const f = this.prepare(g.scene, MODELS[name]); this.crowd(name, f); (this.ready ||= new Set()).add(name); return f; });
  }
  // the instanced, light version of a model: one mesh for each material, room for MANY cars
  crowd(name, f) {
    const groups = new Map(), add = (p, at) => { const g = p.g.clone(); if (at) g.translate(at.x, at.y, at.z); (groups.get(p.key) || groups.set(p.key, { m: p.m, gs: [] }).get(p.key)).gs.push(g); };
    for (const p of f.intact) add(p); for (const w of [...f.wheels, f.cab.wheel]) for (const p of w.parts) add(p, w.at);
    const set = (key, m, g) => {
      const mat = m.clone(); if (key === 'paint') mat.color.set(0xffffff); if (GLOW[key]) { mat.emissive.setHex(GLOW[key]); mat.emissiveIntensity = 0; }
      const mesh = new THREE.InstancedMesh(g, mat, MANY); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; if (key === 'paint') mesh.setColorAt(0, mat.color); this.scene.add(mesh); return { key, mesh };
    };
    const near = [], distant = [];
    for (const [key, { m, gs }] of groups) { const g = lighter(mergeGeometries(gs), .1); near.push(set(key, m, g)); if (key === 'paint' || key === 'body' || key.startsWith('glass')) distant.push(set(key, m, coarse(g, .16))); }
    for (const list of [near, distant]) { list.n = 0; list.top = f.top; list.mid = f.mid; }      // where a taxi sign goes
    this.far[name] = near; this.distant[name] = distant;
  }
  // turn to the game's axes (nose to -z, the files have it at +z), put the wheels on the ground, merge what looks alike
  prepare(root, spec) {
    root.rotation.y = Math.PI; root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), move = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    // the body colour is the paint that covers most of it; a second colour (a roof, a stripe) stays as it is
    const area = {}; root.traverse(o => { if (o.isMesh && /^Paint_/.test(o.material.name)) area[o.material.name] = (area[o.material.name] || 0) + o.geometry.index.count; });
    const main = Object.keys(area).sort((a, b) => area[b] - area[a])[0];
    const paint = o => {      // one mesh of the file as [what it is merged into, geometry, material]
      const m = o.material, lamp = LAMPS[m.name], clear = m.transparent, map = m.map;
      const g = new THREE.BufferGeometry(), src = o.geometry; g.setIndex(src.index); g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone());
      g.applyMatrix4(o.matrixWorld).applyMatrix4(move);
      if (map) g.setAttribute('uv', src.attributes.uv.clone());
      else if (m.name !== main) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) m.color.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
      return [lamp || (m.name === main ? 'paint' : map ? 'plate' : clear ? 'glass' + m.opacity : 'body'), g, m];
    };
    const merged = list => {
      const groups = new Map(); for (const [key, g, m] of list) (groups.get(key) || groups.set(key, { m, gs: [] }).get(key)).gs.push(g);
      return [...groups].map(([key, { m, gs }]) => {
        const mat = new THREE.MeshLambertMaterial(m.map ? { map: m.map } : key === 'paint' ? { color: m.color } : { vertexColors: true });
        if (key.startsWith('glass')) Object.assign(mat, { transparent: true, opacity: m.opacity, depthWrite: false });
        return { key, g: mergeGeometries(gs), m: mat };
      });
    };
    const body = [], wheels = [], byWheel = new Map(), of = n => { while (n && !/^(Wheel_[FR][LR]|Steering_Wheel)$/.test(n.name)) n = n.parent; return n; };
    // where things are inside: the windscreen's height and the instrument screens, for the driver's eyes and dials
    const glass = new THREE.Box3(), screens = new THREE.Box3();
    root.traverse(o => { if (!o.isMesh) return; const w = of(o); if (w) (byWheel.get(w) || byWheel.set(w, []).get(w)).push(paint(o)); else body.push(paint(o)); const into = o.material.name === 'Glass' ? glass : o.material.name === 'Screens' ? screens : null; if (into) into.union(new THREE.Box3().setFromObject(o).applyMatrix4(move)); });
    const column = root.getObjectByName('Steering_Wheel'), steering = byWheel.get(column); byWheel.delete(column);
    for (const [node, list] of byWheel) {
      const at = node.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), parts = merged(list);
      for (const p of parts) p.g.translate(-at.x, -at.y, -at.z);
      wheels.push({ at, parts, r: Math.max(.2, at.y), front: at.z < 0 });
    }
    // the parts that open or come off, cut out of the body around the driver's seat (found from the steering wheel)
    const hub = column.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), H = box.max.y - box.min.y, W = spec.width / 2, L = spec.length / 2;
    const z0 = hub.z - .42, z1 = hub.z + .78, y0 = H * .22, y1 = H * .9, side = (box.max.x - box.min.x) * .34;
    const door = s => ({ pick: x => x * s > side, planes: [[2, z0, 1], [2, z1, -1], [1, y0, 1], [1, y1, -1]] });
    const mirror = s => ({ pick: (x, y, z) => x * s > W + .015 && y > H * .45 && z > z0 - .45 && z < z0 + .5, planes: [] });
    const names = ['mirrorL', 'mirrorR', 'doorL', 'doorR', 'screen', 'backlight', 'paneL', 'paneR', 'bumperF', 'bumperR', 'hood', 'boot', 'roof'];
    const pane = pick => ({ glass: true, pick, planes: [] });
    const regions = [mirror(-1), mirror(1), door(-1), door(1),
      pane((x, y, z) => Math.abs(x) < W * .72 && z < hub.z - .05), pane((x, y, z) => Math.abs(x) < W * .72 && z > L - 1.3), pane(x => x < -W * .5), pane(x => x > W * .5),
      { pick: (x, y, z) => y < H * .42 && z < -L + .42, planes: [[2, -L + .3, -1], [1, H * .42, -1]] },
      { pick: (x, y, z) => y < H * .45 && z > L - .42, planes: [[2, L - .3, 1], [1, H * .45, -1]] },
      { pick: (x, y, z) => Math.abs(x) < W * .8 && y > H * .42 && y < H * .75 && z < hub.z - .7, planes: [[2, -L + .22, 1], [2, hub.z - .7, -1]] },
      { pick: (x, y, z) => Math.abs(x) < W * .8 && y > H * .45 && z > Math.max(L - .75, z1 + .25), planes: [[2, Math.max(L - .75, z1 + .25), 1]] },
      { pick: (x, y, z) => y > H * .86 && z > z0 && z < hub.z + 1.6, planes: [[1, H * .88, 1]] }];
    const rest = [], cut = names.map(() => []);
    for (const p of merged(body)) {
      cutParts(p.g, regions, p.key.startsWith('glass')).forEach((g, i) => { if (!g) return; if (!i) rest.push({ ...p, g }); else cut[i - 1].push({ key: p.key, g, m: Object.assign(p.m.clone(), { side: THREE.DoubleSide }) }); });
    }
    const hinge = { doorL: [-side - .12, 0, z0], doorR: [side + .12, 0, z0], hood: [0, H * .6, hub.z - .7], boot: [0, H * .8, Math.max(L - .75, z1 + .25)] };
    const movable = Object.fromEntries(names.map((n, i) => { const b = new THREE.Box3(); for (const p of cut[i]) { p.g.computeBoundingBox(); b.union(p.g.boundingBox); } const centre = b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3()); return [n, { parts: cut[i], centre, hinge: hinge[n] ? new THREE.Vector3(...hinge[n]) : centre }]; }));
    // The steering wheel turns about its column (`axis`, towards the driver); its hands and dials are placed from it.
    const rim = new THREE.Box3().setFromObject(column).applyMatrix4(move), axis = new THREE.Vector3(0, 0, -1).applyQuaternion(column.getWorldQuaternion(new THREE.Quaternion()));
    const parts = merged(steering); for (const p of parts) p.g.translate(-hub.x, -hub.y, -hub.z);
    // The driver's eyes: well above the wheel, so that the road shows over the dashboard (the roof makes room), an
    // arm's length behind it
    const [up, back] = spec.eye || [0, 0], view = [hub.x, rim.max.y + .36 + up, hub.z + .6 + back];
    const belt = glass.min.y + .03, cab = { eye: view, lift: { value: new THREE.Vector3(belt, THREE.MathUtils.clamp((view[1] + .3 - belt) / (glass.max.y - belt), 1, 2.3), W * .93) }, wheel: { at: hub, parts, axis, r: (rim.max.x - rim.min.x) / 2 - .018 }, dash: [hub.x, (screens.min.y + screens.max.y) / 2, screens.max.z] };
    return { view, cab, mid: hub.z + .65, top: H, intact: merged(body), body: rest, wheels, movable };
  }
  begin() { this.frame++; this.taxis = 0; for (const k in this.far) this.far[k].n = this.distant[k].n = 0; const t = performance.now() / 1000; this.dt = Math.min(.1, Math.max(.001, t - this.now)); this.now = t; }
  build(v) {
    const s = { group: new THREE.Group(), body: [], wheels: [], parts: {}, loose: [], lamps: {}, hurt: '', frame: 0, x: null, z: 0, speed: 0, brake: 0 };
    this.shown.set(v, s); this.scene.add(s.group);
    this.load(v.model).then(f => {
      v.view = f.view; v.cab = f.cab;
      const mesh = p => {
        // lamps light up car by car, so each has its own material
        const own = GLOW[p.key] || p.key === 'paint', m = own ? p.m.clone() : p.m; if (p.key === 'paint') { m.color.copy(v.paint ??= v.taxi ? WHITE : PAINTS[Math.floor(Math.random() * PAINTS.length)]); s.lamps.paint = m; } if (GLOW[p.key]) { m.emissive.setHex(GLOW[p.key]); m.emissiveIntensity = 0; s.lamps[p.key] = m; }
        const mesh = new THREE.Mesh(p.g, m); mesh.castShadow = p.key === 'body' || p.key === 'paint'; mesh.userData.base = p.g; return mesh;
      };
      s.f = f; s.mesh = mesh;
      if (v.taxi) { const sign = new THREE.Mesh(SIGN, SIGN_MAT); sign.position.set(0, f.top + .04, f.mid); s.group.add(sign); }
      for (const p of f.intact) { const m = mesh(p); s.body.push(m); s.group.add(m); }
      s.steering = new THREE.Group(); s.steering.position.copy(f.cab.wheel.at); for (const p of f.cab.wheel.parts) s.steering.add(mesh(p)); s.group.add(s.steering);
      for (const w of f.wheels) { const g = new THREE.Group(); g.position.copy(w.at); g.rotation.order = 'YXZ'; for (const p of w.parts) g.add(mesh(p)); s.wheels.push({ g, r: w.r, front: w.front, at: w.at }); s.group.add(g); }
    });
    return s;
  }
  // the first time anything has to open or break, the one-piece body is swapped for the cut one
  split(s) {
    if (s.split || !s.f) return; s.split = true; s.hurt = ''; s.burnt = false;
    for (const m of s.body) { if (m.geometry !== m.userData.base) m.geometry.dispose(); s.group.remove(m); } s.body.length = 0;
    for (const p of s.f.body) { const m = s.mesh(p); s.body.push(m); s.group.add(m); }
    // a part turns about its hinge; its meshes keep the car's own coordinates, so that dents reach them like the rest
    for (const [name, d] of Object.entries(s.f.movable)) { if (!d.parts.length) continue; const g = new THREE.Group(); g.position.copy(d.hinge); for (const p of d.parts) { const m = s.mesh(p); m.userData.glass = p.key.startsWith('glass'); m.position.copy(d.hinge).negate(); s.body.push(m); g.add(m); } s.parts[name] = { g, d, name }; s.group.add(g); }
  }
  put(v, x, y, z, yaw) {
    if (this.together(v, x, y, z, yaw)) return;
    const s = this.shown.get(v) || this.build(v);
    s.frame = this.frame; s.group.visible = true; s.group.position.set(x, y, z); s.group.rotation.set((v.pitch || 0) + (v.tip?.p || 0), yaw, (v.rollS || 0) + (v.roll || 0) + (v.tip?.a || 0), 'YXZ');
    // how far it rolled forwards since last drawn: turns the wheels, and tells whether it is braking
    const d = s.x === null || Math.hypot(x - s.x, z - s.z) > 5 ? 0 : (x - s.x) * -Math.sin(yaw) + (z - s.z) * -Math.cos(yaw), speed = d / this.dt;
    s.x = x; s.z = z;
    if ((Math.abs(s.speed) - Math.abs(speed)) / this.dt > 3 && Math.abs(s.speed) > 1) s.brake = this.now + .25;
    s.speed += (speed - s.speed) * Math.min(1, this.dt * 12);
    this.breakage(s, v);
    for (const w of s.wheels) { w.g.rotation.x -= d / w.r; w.g.rotation.y = w.front ? v.steer || 0 : 0; }
    const night = this.ctx.uniforms.uNight.value, mine = this.ctx.traffic?.driving?.v === v, on = !v.burnt && (mine || v.driver !== false), L = s.lamps;
    if (L.head) L.head.emissiveIntensity = on ? night * 1.6 : 0;
    if (L.tail) L.tail.emissiveIntensity = v.burnt ? 0 : this.now < s.brake ? 1.5 : on ? night * .5 : 0;
    if (L.amber) L.amber.emissiveIntensity = on && v.blink && this.now % .8 < .4 ? 1.4 : 0;
    const driven = !v.burnt && (mine ? !this.ctx.traffic.driving.first : v.driver !== false);
    if (driven && !s.driver && s.f) { const [ex, ey, ez] = s.f.view, d = s.driver = new THREE.Group(), body = new THREE.Mesh(TORSO, SHIRTS[v.id % SHIRTS.length || 0]), head = new THREE.Mesh(HEAD, SKIN); body.position.set(ex, ey - .47, ez + .08); body.rotation.x = .15; head.position.set(ex, ey - .03, ez + .05); d.add(body, head); s.group.add(d); }
    if (s.driver) s.driver.visible = driven;
    this.char(s, v);
    if (v.panels) this.dent(s, v);
    if (s.steering) s.steering.quaternion.setFromAxisAngle(s.f.cab.wheel.axis, THREE.MathUtils.clamp((v.steer || 0) * 3.4, -2, 2));
    this.inside(s, mine && this.ctx.traffic.driving.first && !v.burnt);
    if (s.inside) for (const m of s.body) if (m.userData.own?.emissive) m.material.emissiveIntensity = m.userData.own.emissiveIntensity;
    this.fly(s);
  }
  // the materials of the driven car as its driver sees them, and back again (the steering wheel keeps its height)
  inside(s, on) {
    if (on) CABIN.value.set(1.2 - this.ctx.uniforms.uNight.value * .8, .034 - this.ctx.uniforms.uNight.value * .02);
    if (!on && !s.inside) return; s.inside = on;
    s.group.traverse(m => {
      if (!m.isMesh || m.material === CHAR || m.material === SIGN_MAT || m.parent === s.steering || s.wheels.some(w => w.g === m.parent)) return;
      if (!on) { if (m.userData.own) { m.material = m.userData.own; m.userData.own = null; } return; }
      if (m.userData.own) return; const own = m.material; m.userData.own = own; m.material = (m.userData.cabin?.from === own && m.userData.cabin.to) || (m.userData.cabin = { from: own, to: seenFromInside(own, s.f.cab.lift) }).to;
    });
  }
  together(v, x, y, z, yaw) {
    const cam = this.ctx.camera.position, p = v.panels, d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2 + cam.y ** 2, far = (v.slot ? PARKED : FAR) + (v.farAway ? -3 : 3);
    const list = (d2 > DISTANT * DISTANT ? this.distant : this.far)[v.model];
    v.farAway = !!list && list.n < MANY && !v.burnt && !v.tip && !v.door && !v.missing && (!p || p[0] + p[1] + p[2] + p[3] < .01) && this.ctx.traffic?.driving?.v !== v && d2 > far * far;
    if (!v.farAway) return false;
    MAT.compose(AT.set(x, y, z), TURN.setFromEuler(ANGLES.set(v.pitch || 0, yaw, (v.rollS || 0) + (v.roll || 0), 'YXZ')), ONE);
    const i = list.n++; v.paint ??= v.taxi ? WHITE : PAINTS[Math.floor(Math.random() * PAINTS.length)];
    if (v.taxi && this.taxis < MANY) this.signs.setMatrixAt(this.taxis++, MAT.clone().multiply(new THREE.Matrix4().makeTranslation(0, list.top + .04, list.mid)));
    for (const q of list) { q.mesh.setMatrixAt(i, MAT); if (q.key === 'paint') q.mesh.setColorAt(i, v.paint); }
    return true;
  }
  char(s, v) {
    const burnt = !!v.burnt; if (burnt === !!s.burnt || !s.body.length) return; s.burnt = burnt;
    const paint = root => root.traverse(m => { if (!m.isMesh) return; m.userData.paint ||= m.material; m.material = burnt ? CHAR : m.userData.paint; m.visible = !(burnt && m.userData.paint.transparent); });
    paint(s.group); for (const q of s.loose) paint(q.g);
  }
  // Doors swing and hit their stops, lids spring open, and whatever is hit hard enough comes off. Repairing puts it back.
  breakage(s, v) {
    const p = v.panels || [0, 0, 0, 0], open = v.door || 0, over = !!v.tip?.roofed, total = p[0] + p[1] + p[2] + p[3], whole = total < .01 && !over && !v.burnt;
    if (whole && s.loose.length + (s.smashed || 0)) this.mend(s);
    if (whole && !open) return; this.split(s); const P = s.parts;
    const moving = Math.min(1, Math.abs(s.speed) / 8), flap = k => moving * (Math.sin(this.now * 11 + k) * .5 + .5);
    const off = (name, when) => { if (when && P[name] && !P[name].gone) this.drop(s, v, P[name]); };
    off('mirrorL', p[2] > .12 || over || v.burnt); off('mirrorR', p[3] > .12 || over || v.burnt);
    off('doorL', p[2] > .65); off('doorR', p[3] > .65);
    off('bumperF', p[0] > .45); off('bumperR', p[1] > .45);
    off('hood', p[0] > .7 || v.burnt); off('boot', p[1] > .7);
    off('roof', over || total > 2.4);
    // the panes burst: the windscreen and the rear window, and the side ones with the windows of that door
    const burst = (m, when) => { if (when && m.visible && !m.userData.smashed) { m.userData.smashed = true; m.visible = false; s.smashed = (s.smashed || 0) + 1; this.ctx.fx?.shards?.(v.x, 1.1, v.z, v.vx || 0, v.vz || 0, 12); this.ctx.audio?.play?.('glass', .6, v); } };
    for (const [name, hit] of [['screen', p[0] > .3], ['backlight', p[1] > .3], ['paneL', p[2] > .3], ['paneR', p[3] > .3], ['doorL', p[2] > .3], ['doorR', p[3] > .3]]) if (P[name]) for (const m of P[name].g.children) if (m.userData.glass) burst(m, hit || over || v.burnt);
    // a wheel goes when its corner is crushed
    s.wheels.forEach((w, i) => { const side = p[w.at.x < 0 ? 2 : 3], end = p[w.front ? 0 : 1]; if (!w.gone && (side > .8 || side > .45 && end > .6)) { w.gone = true; this.drop(s, v, { g: w.g, d: { centre: new THREE.Vector3() }, name: 'door', at: w.at, wheel: w }); } });
    if (P.doorL && !P.doorL.gone) P.doorL.g.rotation.y = -Math.max(0, open, p[2] > .3 ? .25 + flap(0) * .8 : 0, v.burnt ? .5 : 0);
    if (P.doorR && !P.doorR.gone) P.doorR.g.rotation.y = Math.max(0, -open, p[3] > .3 ? .25 + flap(2) * .8 : 0);
    if (P.hood && !P.hood.gone) P.hood.g.rotation.x = p[0] > .35 ? .3 + flap(1) * .5 : 0;
    if (P.boot && !P.boot.gone) P.boot.g.rotation.x = p[1] > .35 ? -.45 - flap(3) * .5 : 0;
  }
  // a part leaves the car: it flies on with the car's speed, falls, bounces and lies there a while
  drop(s, v, part) {
    part.gone = true; const g = part.g, c = part.d.centre, wheel = part.wheel;
    s.group.updateMatrixWorld(true);
    const from = wheel ? wheel.at : c, at = from.clone().applyMatrix4(s.group.matrixWorld), out = new THREE.Vector3(from.x, 0, from.z).normalize().applyQuaternion(s.group.quaternion);
    if (!wheel) for (const m of g.children) { m.position.copy(c).negate(); const i = s.body.indexOf(m); if (i >= 0) s.body.splice(i, 1); }
    s.group.remove(g); g.position.copy(at); g.quaternion.copy(s.group.quaternion); this.scene.add(g);
    const r = () => Math.random() - .5;
    s.loose.push({ part, g, born: this.now, v: new THREE.Vector3((v.vx || 0) * .8 + out.x * 2.5 + r(), 2 + Math.random() * 2.5, (v.vz || 0) * .8 + out.z * 2.5 + r()), spin: new THREE.Vector3(r() * 8, r() * 5, r() * 8), still: false, lie: part.name.startsWith('door') ? Math.PI / 2 : 0 });
    this.ctx.audio?.play?.('snap', .8, v);
  }
  fly(s) {
    for (const q of s.loose) {
      if (q.still) continue; const g = q.g, floor = (this.ctx.geo.floor?.(g.position.x, g.position.z) || 0) + .08;
      q.v.y -= 9.8 * this.dt; g.position.addScaledVector(q.v, this.dt);
      g.rotation.x += q.spin.x * this.dt; g.rotation.y += q.spin.y * this.dt; g.rotation.z += q.spin.z * this.dt;
      if (g.position.y <= floor) { g.position.y = floor; q.v.y = Math.abs(q.v.y) * .3; q.v.x *= .6; q.v.z *= .6; q.spin.multiplyScalar(.5);
        if (q.v.y < .5) { q.still = true; g.rotation.set(0, g.rotation.y, q.lie); } }
    }
  }
  mend(s) {
    for (const q of s.loose) {
      const { g, d, wheel } = q.part; this.scene.remove(g); g.rotation.set(0, 0, 0); s.group.add(g);
      if (wheel) { g.position.copy(wheel.at); wheel.gone = false; } else { g.position.copy(d.hinge); for (const m of g.children) { m.position.copy(d.hinge).negate(); s.body.push(m); } q.part.gone = false; }
    }
    for (const m of s.body) if (m.userData.smashed) { m.userData.smashed = false; m.visible = true; }
    for (const n in s.parts) s.parts[n].g.rotation.set(0, 0, 0);
    s.loose.length = 0; s.smashed = 0; s.hurt = '';
  }
  // the same four panels the city's own cars have (front, rear, left, right): push the body in where they were hit
  dent(s, v) {
    const p = v.burnt ? Array.from(v.panels, n => Math.max(n, .55)) : v.panels, q = v.dents, key = p.map ? Array.from(p, n => n.toFixed(2)).join() : '';
    if (!s.body.length || key === s.hurt) return; s.hurt = key;
    const hw = MODELS[v.model].width / 2, hl = MODELS[v.model].length / 2, sq = n => n * n, whole = p[0] + p[1] + p[2] + p[3] < .01;
    for (const mesh of s.body) {
      if (mesh.geometry !== mesh.userData.base) mesh.geometry.dispose();
      if (whole) { mesh.geometry = mesh.userData.base; continue; }
      const g = mesh.userData.base.clone(), a = g.attributes.position;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        const end = z < 0 ? 0 : 1, along = Math.max(0, (Math.abs(z) - (hl - .8)) / .8), D = p[end];
        if (D) z -= Math.sign(z) * D * .45 * along * (.25 + .75 * Math.exp(-sq((x - (q?.[end] || 0)) / (.45 + .55 * D)))) * (1 + .25 * Math.sin(x * 9 + y * 7));
        const side = x < 0 ? 2 : 3, across = Math.max(0, (Math.abs(x) - hw * .4) / (hw * .6)), S = p[side];
        if (S) x -= Math.sign(x) * S * .3 * Math.min(1.2, across) * Math.exp(-sq((z - (q?.[side] || 0)) / (.45 + .85 * S))) * (1 + .25 * Math.sin(z * 9 + y * 7));
        a.setXYZ(i, x, y, z);
      }
      g.computeVertexNormals(); mesh.geometry = g;
    }
  }
  // cars that were not drawn this frame are hidden; those gone for good are let go
  end() {
    const night = this.ctx.uniforms.uNight.value;
    this.signs.count = this.taxis || 0; this.signs.visible = !!this.taxis; this.signs.instanceMatrix.needsUpdate = true;
    for (const list of [...Object.values(this.far), ...Object.values(this.distant)]) { const n = list.n; for (const { key, mesh } of list) { mesh.count = n; mesh.visible = n > 0; if (!n) continue; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; if (key === 'head') mesh.material.emissiveIntensity = night * 1.6; if (key === 'tail') mesh.material.emissiveIntensity = night * .5; } }
    for (const [v, s] of this.shown) if (s.frame !== this.frame) {
      s.group.visible = false; s.x = null;
      if (this.frame - s.frame > 600) { for (const q of s.loose) this.scene.remove(q.g); for (const m of s.body) if (m.geometry !== m.userData.base) m.geometry.dispose(); for (const n in s.lamps) s.lamps[n].dispose(); s.group.traverse(m => m.userData.cabin?.to.dispose()); this.scene.remove(s.group); this.shown.delete(v); }
    }
  }
}
