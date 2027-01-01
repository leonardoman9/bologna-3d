// What glass is and how it goes, one rule for every pane (lib/panes.js finds the pane and keeps its state). Three kinds:
// tempered (doors: one crack, then all to small dice), laminated (shop windows, station glazing: two spider webs that
// grow, then it gives way and leaves teeth), common (house windows: at once, teeth and big pieces).
// Cracks, teeth and the dark hollow behind a painted window are one mesh, drawn once for the whole city: a few triangles
// a pane, rebuilt only when a pane changes.
import * as THREE from 'three';

// hits: blows of a fist it takes to give way; teeth: whether any are left round the frame
export const KINDS = { tempered: { hits: 2, teeth: false }, laminated: { hits: 3, teeth: true }, common: { hits: 1, teeth: true } };
// painted: a painted shop window or one of the station's; w, h: metres
export function kindOf({ painted = false, upper = false, w = 1, h = 1 }) {
  if (upper) return 'common';
  if (painted) return 'laminated';
  if (h >= 1.7 && w <= 1.15) return 'tempered';      // a glazed door leaf
  return h > 1.2 || w > 1.2 ? 'laminated' : 'common';
}

// ---- the picture: four squares. Web (first blow), web (second), the dark hollow, plain glass for the teeth
const SIZE = 1024, H = SIZE / 2;
export function atlas() {
  const c = document.createElement('canvas'); c.width = c.height = SIZE; const g = c.getContext('2d'); let n = 7;
  const R = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const web = (ox, oy, spokes, reach, rings) => {
    g.save(); g.beginPath(); g.rect(ox, oy, H, H); g.clip(); g.translate(ox + H / 2, oy + H / 2); g.strokeStyle = 'rgba(232,244,248,.9)'; g.lineCap = 'round';
    const ways = Array.from({ length: spokes }, (_, i) => (i + R() * .7) / spokes * Math.PI * 2), far = ways.map(() => reach * (.6 + R() * .55)), at = ways.map(() => [[0, 0]]);
    for (let i = 0; i < spokes; i++) { let a = ways[i], px = 0, py = 0;
      // a crack is a hair, a little wider and brighter near the blow, and it strays as it goes
      for (let k = 1; k <= 7; k++) { a += (R() - .5) * .16; const x = Math.cos(a) * far[i] * k / 7, y = Math.sin(a) * far[i] * k / 7; g.lineWidth = 1.5 - k * .13; g.globalAlpha = 1 - k * .07; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y; at[i].push([x, y]); if (k === 4 && R() < .5) { const f = a + (R() < .5 ? -1 : 1) * (.35 + R() * .4), l = far[i] * (.12 + R() * .2); g.lineWidth = .7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(f) * l, y + Math.sin(f) * l); g.stroke(); } } }
    g.lineWidth = .75; g.globalAlpha = .75;      // the rings are close together round the blow and thin out
    const on = (i, t) => { const k = Math.floor(t), f = t - k, p = at[i][k], q = at[i][Math.min(7, k + 1)]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]; };      // a point of a crack, so a ring always ends on it
    for (let k = 1; k <= rings; k++) for (let i = 0; i < spokes; i++) { if (R() < .1 + .55 * k / rings) continue; const t = 5.2 * (k / rings) ** 1.5, p = on(i, Math.max(.2, t + R() * .3)), q = on((i + 1) % spokes, Math.max(.2, t + R() * .3));
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = 'rgba(225,240,245,.7)'; g.beginPath(); for (let i = 0; i < 18; i++) { const f = i / 18 * 6.283, l = (i % 2 ? 4 : 8) + R() * 4 + spokes * .12; g.lineTo(Math.cos(f) * l, Math.sin(f) * l); } g.fill(); g.restore();
  };
  web(0, 0, 15, H * .26, 5); web(H, 0, 27, H * .5, 9);
  // the hollow: a shop in the half dark, seen through the hole. Floor, ceiling and sides run back to a wall with shelves
  const face = (pts, near, far, x0, y0, x1, y1) => { const l = g.createLinearGradient(x0, H + y0, x1, H + y1); l.addColorStop(0, near); l.addColorStop(1, far); g.fillStyle = l; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], H + p[1])); g.closePath(); g.fill(); };
  const a = H * .2, b = H * .8, u = H * .16, w = H * .74;
  face([[0, 0], [H, 0], [b, u], [a, u]], '#4b443d', '#241f1a', 0, 0, 0, u);
  face([[0, H], [H, H], [b, w], [a, w]], '#b9a68f', '#3f362d', 0, H, 0, w);
  face([[0, 0], [a, u], [a, w], [0, H]], '#817365', '#322b24', 0, 0, a, 0);
  face([[H, 0], [b, u], [b, w], [H, H]], '#675b50', '#2d2621', H, 0, b, 0);
  face([[a, u], [b, u], [b, w], [a, w]], '#3b322b', '#4b4036', 0, u, 0, w);
  for (let k = 1; k <= 3; k++) {      // what is left on the shelves, and what fell
    const y = u + (w - u) * k / 4; g.fillStyle = '#655546'; g.fillRect(a + 12, H + y, b - a - 24, 4);
    for (let x = a + 16; x < b - 26; x += 9 + R() * 16) { if (R() < .4) continue; const h = 12 + R() * 22; g.fillStyle = ['#6a5246', '#50655e', '#77694d', '#595465'][R() * 4 | 0]; g.fillRect(x, H + y - h, 7 + R() * 9, h); }
  }
  for (let k = 0; k < 26; k++) { const y = w + (H - w) * R(), x = H * (.12 + R() * .76), l = 4 + 14 * (y - w) / (H - w); g.fillStyle = R() < .5 ? '#daf1f5' : '#83705b'; g.fillRect(x, H + y - l * .4, l, l * .4); }
  g.fillStyle = 'rgba(176,205,214,.6)'; g.fillRect(H, H, H, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// the middle of a square, as texture coordinates (a canvas is read upside down)
const AT = { web1: [.25, .75], web2: [.75, .75], dark: [.25, .25], tooth: [.75, .25] };

export function glassMaterial() {
  return new THREE.MeshLambertMaterial({ map: atlas(), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
}

// A pane in the mesh: { four: corners [bottom left, bottom right, top right, top left] as Vector3, n: towards who struck,
// hit: Vector3, stage: cracks so far, broken, dark: paint the hollow, teeth, ground: aGround or null, mask: layers, seed }
const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
export function triangles(r, out) {
  const [p0, p1, p2, p3] = r.four, w = p0.distanceTo(p1) || .1, h = p0.distanceTo(p3) || .1;
  const ux = (p1.x - p0.x) / w, uy = (p1.y - p0.y) / w, uz = (p1.z - p0.z) / w, vx = (p3.x - p0.x) / h, vy = (p3.y - p0.y) / h, vz = (p3.z - p0.z) / h;
  const put = (q, lift, u, t) => out.push(q.x + r.n.x * lift, q.y + r.n.y * lift, q.z + r.n.z * lift, u, t, r.n.x, r.n.y, r.n.z, r.ground ?? 0);
  const at = (s, t, to) => to.set(p0.x + ux * s + vx * t, p0.y + uy * s + vy * t, p0.z + uz * s + vz * t);
  const whole = (lift, uv) => { for (const k of [0, 1, 2, 0, 2, 3]) { const [s, t] = uv(k); put(r.four[k], lift, s, t); } };
  if (!r.broken) {
    // the web is centred on the blow and cut to the pane; R metres of it fill the square, so it never runs out of it
    const R = Math.max(w, h), hx = (r.hit.x - p0.x) * ux + (r.hit.y - p0.y) * uy + (r.hit.z - p0.z) * uz, hy = (r.hit.x - p0.x) * vx + (r.hit.y - p0.y) * vy + (r.hit.z - p0.z) * vz, mid = AT[r.stage > 1 ? 'web2' : 'web1'];
    whole(.012, k => [mid[0] + ((k === 1 || k === 2 ? w : 0) - hx) / R * .25, mid[1] + ((k > 1 ? h : 0) - hy) / R * .25]);
    return;
  }
  if (r.dark) { const [mu, mt] = AT.dark; whole(.008, k => [mu + (k === 1 || k === 2 ? .249 : -.249), mt + (k > 1 ? .249 : -.249)]); }
  if (!r.teeth) return;
  let seed = r.seed || 1; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, [tu, tt] = AT.tooth;
  // round the frame: 10 to 24 ragged teeth, shared among the four sides by their length
  const all = Math.max(10, Math.min(24, Math.round((w + h) * 5)));
  for (let side = 0; side < 4; side++) {
    const long = side % 2 ? h : w, count = Math.max(3, Math.floor(all * long / (2 * (w + h)))), deep = Math.min(.22, Math.min(w, h) * .2);
    for (let i = 0; i < count; i++) {
      const from = long * i / count, to = long * (i + .55 + R() * .45) / count, tip = from + (to - from) * R(), d = deep * (.25 + R() * R());
      const P = (l, in_, o) => side === 0 ? at(l, in_, o) : side === 1 ? at(w - in_, l, o) : side === 2 ? at(w - l, h - in_, o) : at(in_, h - l, o);
      put(P(from, 0, a), .014, tu, tt); put(P(Math.min(to, long), 0, b), .014, tu, tt); put(P(tip, d, c), .014, tu, tt);
    }
  }
}

// The mesh (one for each set of layers in use: the street, and the places under ground)
export class Overlay {
  constructor(ctx) { this.ctx = ctx; this.list = new Set(); this.meshes = new Map(); this.material = null; this.dirty = false; }
  add(rec) { this.list.add(rec); this.dirty = true; return rec; }
  remove(rec) { if (this.list.delete(rec)) this.dirty = true; }
  mesh(mask) {
    let m = this.meshes.get(mask); if (m) return m;
    this.material ||= glassMaterial();
    m = new THREE.Mesh(new THREE.BufferGeometry(), this.material); m.userData.noPunch = true; m.userData.loose = true; m.layers.mask = mask; m.renderOrder = .1; m.matrixAutoUpdate = false;
    this.meshes.set(mask, m); this.ctx.scene.add(m); return m;
  }
  flush() {
    if (!this.dirty) return; this.dirty = false;
    const by = new Map(); for (const r of this.list) { let q = by.get(r.mask); if (!q) by.set(r.mask, q = []); triangles(r, q); }
    for (const [mask, m] of this.meshes) if (!by.has(mask)) { m.visible = false; m.geometry.setDrawRange(0, 0); }
    for (const [mask, q] of by) {
      const m = this.mesh(mask), count = q.length / 9, g = new THREE.BufferGeometry(), data = new THREE.InterleavedBuffer(new Float32Array(q), 9);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 0)); g.setAttribute('uv', new THREE.InterleavedBufferAttribute(data, 2, 3));
      g.setAttribute('normal', new THREE.InterleavedBufferAttribute(data, 3, 5)); g.setAttribute('aGround', new THREE.InterleavedBufferAttribute(data, 1, 8));
      g.computeBoundingSphere(); m.geometry.dispose(); m.geometry = g; m.visible = count > 0;
    }
  }
}

// ---- how the real panes look. Recognised by their material (clear, plain, no picture), with nothing to register: the fake
// reflection of the sky (ctx.reflect, lib/env-light.js), more solid seen aslant, a little uneven grime. Never a mirror.
export const isClearGlass = m => !!m && m.isMeshLambertMaterial && m.transparent && m.opacity >= .06 && m.opacity < .35 && !m.map && !m.vertexColors && !m.alphaMap && !m.userData.decal && !m.userData.kitGlass && m.blending === THREE.NormalBlending;
export function dress(ctx, m) {
  const before = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null, key = before.toString();
  m.onBeforeCompile = function (s, r) {
    before.call(this, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = transformed;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPane;').replace('#include <opaque_fragment>', `{ float aslant = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.);
  float grime = sin(vPane.x * 7.1 + sin(vPane.y * 3.3)) * sin(vPane.y * 5.7 + sin(vPane.z * 4.1) + vPane.z * 6.3);
  diffuseColor.a = mix(diffuseColor.a, min(.72, diffuseColor.a * 2.4 + .1), aslant) + .025 * smoothstep(.3, 1., grime); }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${own ? own.call(m) : key}|pane`;
  ctx.reflect?.(m, { base: .07, rim: .65, rough: .05, diffuse: false });
  m.needsUpdate = true;
}
// Looks through the scene a little at a time (a few hundred objects a frame) and dresses what it has not seen. Not on the
// lowest quality. No allocation once the list has grown.
export function dresser(ctx) {
  const stack = [], seen = new WeakSet(); let wait = 4, done = 0;
  return {
    get count() { return done; },
    update(dt) {
      if (ctx.quality === 0) return;
      if (!stack.length) { if ((wait -= dt) > 0) return; wait = 3; stack.push(ctx.scene); }
      for (let i = 0; i < 250 && stack.length; i++) {
        const o = stack.pop(), m = o.material;
        if (m && !seen.has(m)) { seen.add(m); if (isClearGlass(m)) { dress(ctx, m); done++; } }
        const c = o.children; for (let k = 0; k < c.length; k++) stack.push(c[k]);
      }
    },
  };
}
