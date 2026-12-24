// Cars drawn from downloaded models (models/cars, see models/CREDITS.txt) instead of the city's own instanced bodies. A
// vehicle with `model` set keeps the physics of its type; its looks come from here: wheels that turn and steer, head,
// brake and indicator lamps, dents. Each file is merged into a handful of meshes, so that a car costs few draw calls.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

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

export class ModelCars {
  constructor(ctx) {
    this.ctx = ctx; this.scene = ctx.scene; this.files = {}; this.shown = new Map(); this.frame = 0; this.now = 0; this.dt = .016;
    // fetched one after the other shortly after the city starts, so that none is waited for when it first appears
    setTimeout(async () => { for (const n in MODELS) await this.load(n).catch(() => delete this.files[n]); }, 4000);
  }
  load(name) {
    return this.files[name] ||= new GLTFLoader().loadAsync(MODELS[name].file).then(g => this.prepare(g.scene));
  }
  // turn to the game's axes (nose to -z, the files have it at +z), put the wheels on the ground, merge what looks alike
  prepare(root) {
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
    const body = [], wheels = [], byWheel = new Map(), of = n => { while (n && !/^Wheel_/.test(n.name)) n = n.parent; return n; };
    root.traverse(o => { if (!o.isMesh) return; const w = of(o); if (w) (byWheel.get(w) || byWheel.set(w, []).get(w)).push(paint(o)); else body.push(paint(o)); });
    for (const [node, list] of byWheel) {
      const at = node.getWorldPosition(new THREE.Vector3()).applyMatrix4(move), parts = merged(list);
      for (const p of parts) p.g.translate(-at.x, -at.y, -at.z);
      wheels.push({ at, parts, r: Math.max(.2, at.y), front: at.z < 0 });
    }
    return { body: merged(body), wheels };
  }
  begin() { this.frame++; const t = performance.now() / 1000; this.dt = Math.min(.1, Math.max(.001, t - this.now)); this.now = t; }
  build(v) {
    const s = { group: new THREE.Group(), body: [], wheels: [], lamps: {}, hurt: '', frame: 0, x: null, z: 0, speed: 0, brake: 0 };
    this.shown.set(v, s); this.scene.add(s.group);
    this.load(v.model).then(f => {
      const mesh = p => {
        // lamps light up car by car, so each has its own material
        const own = GLOW[p.key] || p.key === 'paint', m = own ? p.m.clone() : p.m; if (p.key === 'paint') { m.color.copy(v.paint ??= PAINTS[Math.floor(Math.random() * PAINTS.length)]); s.lamps.paint = m; } if (GLOW[p.key]) { m.emissive.setHex(GLOW[p.key]); m.emissiveIntensity = 0; s.lamps[p.key] = m; }
        const mesh = new THREE.Mesh(p.g, m); mesh.castShadow = p.key === 'body' || p.key === 'paint'; mesh.userData.base = p.g; return mesh;
      };
      for (const p of f.body) { const m = mesh(p); s.body.push(m); s.group.add(m); }
      for (const w of f.wheels) { const g = new THREE.Group(); g.position.copy(w.at); g.rotation.order = 'YXZ'; for (const p of w.parts) g.add(mesh(p)); s.wheels.push({ g, r: w.r, front: w.front }); s.group.add(g); }
    });
    return s;
  }
  put(v, x, y, z, yaw) {
    const s = this.shown.get(v) || this.build(v);
    s.frame = this.frame; s.group.visible = true; s.group.position.set(x, y, z); s.group.rotation.set(v.pitch || 0, yaw, (v.rollS || 0) + (v.roll || 0), 'YXZ');
    // how far it rolled forwards since last drawn: turns the wheels, and tells whether it is braking
    const d = s.x === null || Math.hypot(x - s.x, z - s.z) > 5 ? 0 : (x - s.x) * -Math.sin(yaw) + (z - s.z) * -Math.cos(yaw), speed = d / this.dt;
    s.x = x; s.z = z;
    if ((Math.abs(s.speed) - Math.abs(speed)) / this.dt > 3 && Math.abs(s.speed) > 1) s.brake = this.now + .25;
    s.speed += (speed - s.speed) * Math.min(1, this.dt * 12);
    for (const w of s.wheels) { w.g.rotation.x -= d / w.r; w.g.rotation.y = w.front ? v.steer || 0 : 0; }
    const night = this.ctx.uniforms.uNight.value, mine = this.ctx.traffic?.driving?.v === v, on = !v.burnt && (mine || v.driver !== false), L = s.lamps;
    if (L.head) L.head.emissiveIntensity = on ? night * 1.6 : 0;
    if (L.tail) L.tail.emissiveIntensity = v.burnt ? 0 : this.now < s.brake ? 1.5 : on ? night * .5 : 0;
    if (L.amber) L.amber.emissiveIntensity = on && v.blink && this.now % .8 < .4 ? 1.4 : 0;
    if (v.panels) this.dent(s, v);
  }
  // the same four panels the city's own cars have (front, rear, left, right): push the body in where they were hit
  dent(s, v) {
    const p = v.panels, q = v.dents, key = Array.from(p, n => n.toFixed(2)).join();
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
    for (const [v, s] of this.shown) if (s.frame !== this.frame) {
      s.group.visible = false; s.x = null;
      if (this.frame - s.frame > 600) { for (const m of s.body) if (m.geometry !== m.userData.base) m.geometry.dispose(); for (const n in s.lamps) s.lamps[n].dispose(); this.scene.remove(s.group); this.shown.delete(v); }
    }
  }
}
