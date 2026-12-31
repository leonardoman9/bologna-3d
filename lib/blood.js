// Blood, as a liquid: spurts that leave the blow as ropes of fluid which neck and break into drops, under gravity and drag;
// crowns and splats on the ground and on walls, runs down walls, pools that spread and run together under whoever lies there.
// Each flying piece is a screen-facing capsule reaching to the one thrown before it, with a rounded normal and depth of its
// own, so that neighbours melt into one body; splats and pools take their raised edge from a height map. Both are lit by the
// scene and mirror the sky. Two instanced meshes (marks and flying fluid), everything a ring buffer, so there is a hard ceiling on all of it, and marks left far behind are wiped.
// Coordinates are the layers' flat ones (y = height above the local ground): the terrain layer lifts the vertices like any
// other mesh.
import * as THREE from 'three';
import { prewarm, deferBoot } from './prewarm.js';
import { goreShare, onGore, LOOK } from './gore.js';
import { inPoly } from './geo.js';

const MARKS = [1500, 3500, 7000], POOLS = [48, 96, 160], DROPS = [1200, 2400, 4200], JETS = 64, FAR = 450, OLD = 420, G = 9.8, LIFT = .028;
const BLOCK = 32;      // marks sent to the card together: only the blocks that changed go
const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const vx_ = new THREE.Vector3(), vy_ = new THREE.Vector3(), vz_ = new THREE.Vector3(), basis = new THREE.Matrix4();

// eight shapes in one texture, 4 x 2: two round splats, two thrown one way (+v of the canvas), two pools, a smear, drips
const CELLS = [[0, 1], [2, 3], [4, 5], [6], [7]];      // by kind
function atlas() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(2, 2); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round';
  const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const blob = (cx, cy, r, wob, n = 18) => {
    const p = Array.from({ length: n }, (_, i) => { const a = i / n * 6.2832, k = r * (1 + (R() - .5) * wob); return [cx + Math.cos(a) * k, cy + Math.sin(a) * k]; });
    const mid = i => [(p[i % n][0] + p[(i + 1) % n][0]) / 2, (p[i % n][1] + p[(i + 1) % n][1]) / 2];
    g.beginPath(); g.moveTo(...mid(0)); for (let i = 1; i <= n; i++) g.quadraticCurveTo(...p[i % n], ...mid(i)); g.fill();
  };
  const finger = (x, y, a, from, to, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from); g.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to); g.stroke(); dot(x + Math.cos(a) * to, y + Math.sin(a) * to, w * .8); };
  // splats: a ragged body, thin fingers of different lengths, drops flung clear of it
  for (let v = 0; v < 2; v++) {
    const x = 64 + v * 128, y = 64, r = v ? 17 : 23;
    blob(x, y, r, .55, 22);
    for (let i = 0, n = v ? 9 : 17; i < n; i++) { const a = R() * 6.28; finger(x, y, a, r * .6, r + 2 + R() * R() * 27, .8 + R() * R() * 4); }
    for (let i = 0, n = v ? 60 : 34; i < n; i++) { const a = R() * 6.28, d = r + 6 + R() * (56 - r); dot(x + Math.cos(a) * d, y + Math.sin(a) * d, .5 + R() * R() * (v ? 4.5 : 3)); }
  }
  // thrown: elongated drops, each pointing away from where it came
  for (let v = 0; v < 2; v++) {
    const x = 320 + v * 128, y = 34;
    blob(x, y, v ? 12 : 19, .5);
    for (let i = 0; i < 9; i++) finger(x, y, 1.5708 + (R() - .5) * .9, 10, 22 + R() * 40, .8 + R() * (v ? 2.4 : 4));
    for (let i = 0; i < 46; i++) { const a = 1.5708 + (R() - .5) * .85, d = 24 + R() * 66, r = .5 + R() * R() * 3.2; finger(x, y, a, d, d + r * (1 + R() * 3), r * 1.4); }
  }
  // pools: lobes run further one way than another, as on a floor that is never level
  for (let v = 0; v < 2; v++) {
    const x = 64 + v * 128, y = 192, way = R() * 6.28;
    blob(x, y, 36, .3, 14);
    for (let i = 0; i < 9; i++) { const a = way + (R() - .5) * 2.6, d = 14 + R() * 24; blob(x + Math.cos(a) * d, y + Math.sin(a) * d, 8 + R() * 11, .35, 9); }
    for (let i = 0; i < 6; i++) { const a = R() * 6.28, d = 24 + R() * 14; blob(x + Math.cos(a) * d, y + Math.sin(a) * d, 7 + R() * 8, .3, 9); }
  }
  // a smear: broken streaks side by side
  for (let i = 0; i < 26; i++) { const x = 320 + (R() - .5) * 46, y = 140 + R() * 40, l = 20 + R() * 66; g.lineWidth = 1 + R() * R() * 8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - .5) * 8, y + l / 2, x + (R() - .5) * 6, Math.min(244, y + l)); g.stroke(); }
  // runs down a wall
  for (let i = 0; i < 4; i++) { const x = 434 + i * 8 + R() * 4, l = 50 + R() * 54; let px = x, py = 138; for (let k = 1; k <= 6; k++) { const qx = x + (R() - .5) * 5, qy = 138 + l * k / 6; g.lineWidth = 5.5 - k * .5 + R(); g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); g.stroke(); px = qx; py = qy; } dot(px, py, 3 + R() * 1.5); }
  blob(448, 140, 15, .5, 12);
  // green: how thick the liquid lies, the mask blurred, so that it falls off in a rounded lip towards the edge (alpha)
  const img = g.getImageData(0, 0, W, H), D = img.data, N = W * H, a = new Float32Array(N), b = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = D[i * 4 + 3] / 255;
  const blur = (from, to, step, r) => { for (let i = 0; i < N; i++) { let v = 0; for (let k = -r; k <= r; k++) { const j = i + k * step; if (j >= 0 && j < N) v += from[j]; } to[i] = v / (2 * r + 1); } };
  for (let pass = 0; pass < 2; pass++) { blur(a, b, 1, 4); blur(b, a, W, 4); }
  for (let i = 0; i < N; i++) { D[i * 4 + 1] = Math.round(a[i] * D[i * 4 + 3]); D[i * 4] = D[i * 4 + 2] = 255; }
  // uploaded as it is: a canvas would multiply the colour by alpha and lose the thickness at the edge
  const t = new THREE.DataTexture(new Uint8Array(D.buffer), W, H); t.flipY = false; t.anisotropy = 4; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

// ---- the wet look, put into a Phong material (which brings the sun, the fog, the terrain and the ways through walls)
// the sky mirrored in the surface, and a hard glint: uSky is the colour of the horizon, so it follows day and weather
const WET = `
{ vec3 V = normalize(vViewPosition), Rv = reflect(-V, normal), Rw = (vec4(Rv, 0.) * viewMatrix).xyz;
  float fres = .04 + .95 * pow(1. - clamp(dot(normal, V), 0., 1.), 4.);
  vec3 env = mix(uSky * .12, uSky * 1.25, smoothstep(-.05, .3, Rw.y));
  env *= .55 + 1.1 * smoothstep(.15, .85, sin(Rw.x * 8. + Rw.y * 3.) * sin(Rw.z * 7. - Rw.y * 5.));      // house fronts and gaps, roughly
  float lum = dot(uSky, vec3(.33));
  outgoingLight -= reflectedLight.directSpecular * (1. - bWet);
  outgoingLight += bWet * (env * vec3(.34, .03, .025) * (fres * .8 + .035) + vec3(1., .72, .7) * (lum * .8 * pow(max(dot(Rv, normalize(vec3(-.35, .65, .68))), 0.), 140.)));      // red in the reflection too: a pale sky on it read as oil
}
#include <opaque_fragment>`;
function wet(ctx, params, key, patch, uniforms) {
  const m = new THREE.MeshPhongMaterial({ color: '#ffffff', emissive: '#070000', specular: '#3a2424', shininess: 160, transparent: true, ...params });
  const base = m.onBeforeCompile, cache = m.customProgramCacheKey;      // the terrain's hook stays, or nothing is lifted with the ground
  m.onBeforeCompile = function (s, r) {
    base.call(this, s, r); s.uniforms.uSky = { value: ctx.scene.fog?.color || new THREE.Color('#aab8c8') };
    Object.assign(s.uniforms, uniforms); patch(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSky;\nfloat bWet = 1.;').replace('#include <opaque_fragment>', WET);
  };
  m.customProgramCacheKey = function () { return key + cache.call(this); };
  return m;
}
// splats and pools: thickness from the atlas gives the slope of the lip; dark where deep, red where thin. With age it dries,
// the thin parts first: browner, darker, no longer shiny
const markPatch = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCell;\nuniform float uNow;\nvarying vec3 bT, bB;\nvarying float bAge;')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2(uv.x, 1. - uv.y) * vec2(.25, .5) + aCell.xy;\nbAge = uNow - aCell.z;\nbT = normalize(mat3(viewMatrix) * instanceMatrix[0].xyz + vec3(1e-6)); bB = normalize(mat3(viewMatrix) * instanceMatrix[2].xyz + vec3(1e-6));');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 bT, bB;\nvarying float bAge;')
    .replace('#include <map_fragment>', `
vec4 bX = texture2D(map, vMapUv);
if (bX.a < .12) discard;
vec3 bW = (vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition;
float bDeep = smoothstep(.3, .92, bX.g);
float bClot = .5 + .5 * sin(bW.x * 13. + sin(bW.z * 9.) * 2.3 + bW.y * 11.) * sin(bW.z * 11. + sin(bW.x * 7.) * 2.1);
float bDry = smoothstep(20., 150., bAge - bDeep * 50.);
bWet = 1. - bDry * .93;
diffuseColor.rgb = mix(mix(vec3(.135, .003, .002), vec3(.05, .0004, .0003), bDeep), mix(vec3(.075, .011, .005), vec3(.027, .003, .002), bDeep), bDry) * (.82 + .36 * bClot);
diffuseColor.a = smoothstep(.12, .6, bX.a) * mix(.7, .96, smoothstep(.15, .75, bX.g)) * (1. - .12 * bDry);`)
    .replace('#include <normal_fragment_maps>', `
{ const vec2 e = vec2(4. / 1024., 4. / 512.);
  float gu = texture2D(map, vMapUv + vec2(e.x, 0.)).g - texture2D(map, vMapUv - vec2(e.x, 0.)).g;
  float gv = texture2D(map, vMapUv + vec2(0., e.y)).g - texture2D(map, vMapUv - vec2(0., e.y)).g;
  vec2 rip = vec2(sin(bW.x * 31. + sin(bW.z * 17.) * 2.), sin(bW.z * 27. + sin(bW.x * 23.) * 2.)) * .05;      // never perfectly flat
  normal = normalize(normal - (bT * (gu * 2.2 + rip.x) + bB * (gv * 2.2 + rip.y)) * (1. - .7 * bDry));
}`);
};
// flying fluid: a tapered capsule in the plane of the screen from a piece to the one before it, thinning in the middle as it is
// drawn out; its own rounded normal and depth, so that overlapping ones merge
const flyPatch = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA, iB;\nattribute float iNeck;\nvarying vec2 bP, bDir;\nvarying vec4 bCap;')
    .replace('#include <begin_vertex>', 'vec3 transformed = vec3(0.);')
    .replace('#include <project_vertex>', `#include <project_vertex>
{ vec3 tail = mat3(viewMatrix) * (iB.xyz - iA.xyz);
  float len = length(tail.xy), r = max(iA.w, iB.w); bDir = len > 1e-5 ? tail.xy / len : vec2(1., 0.);
  bP = vec2(position.x < 0. ? -r : len + r, position.y * r); bCap = vec4(len, iA.w, iB.w, iNeck);
  mvPosition.xy += bDir * bP.x + vec2(-bDir.y, bDir.x) * bP.y;
  mvPosition.z += tail.z * clamp(bP.x / max(len, 1e-4), 0., 1.);
  gl_Position = projectionMatrix * mvPosition; }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform mat4 projectionMatrix;\nvarying vec2 bP, bDir;\nvarying vec4 bCap;')
    .replace('#include <color_fragment>', `#include <color_fragment>
float bAt = bCap.x > 1e-5 ? clamp(bP.x / bCap.x, 0., 1.) : 0.;
float bR = mix(bCap.y, bCap.z, bAt) * (1. - bCap.w * 2.6 * bAt * (1. - bAt));
vec2 bQ = (bP - vec2(bAt * bCap.x, 0.)) / max(bR, 1e-5);
float bD = dot(bQ, bQ);
if (bD > 1.) discard;
float bNz = sqrt(1. - bD);
{ float z = -vViewPosition.z + bNz * bR; gl_FragDepth = .5 + .5 * (projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z; }
diffuseColor.rgb = mix(vec3(.06, .0, .0), vec3(.18, .003, .002), smoothstep(.3, 1., bD));
diffuseColor.a = mix(.97, .62, smoothstep(.55, 1., bD));`)
    .replace('#include <normal_fragment_maps>', 'normal = normalize(vec3(bDir * bQ.x + vec2(-bDir.y, bDir.x) * bQ.y, bNz + .05));');
};

export class Blood {
  constructor(ctx) {
    this.ctx = ctx; this.max = MARKS[2];
    const quad = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2);
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3); this.cell.setUsage(THREE.DynamicDrawUsage); quad.setAttribute('aCell', this.cell); this.uNow = { value: 0 }; this.ahead = new THREE.Vector3();
    const m = wet(ctx, { map: atlas(), depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }, 'bloodMark', markPatch, { uNow: this.uNow });
    this.marks = new THREE.InstancedMesh(quad, m, this.max); this.marks.renderOrder = 1;
    const card = new THREE.PlaneGeometry(2, 2), attr = size => { const a = new THREE.InstancedBufferAttribute(new Float32Array(DROPS[2] * size), size); a.setUsage(THREE.DynamicDrawUsage); return a; };
    card.setAttribute('iA', this.iA = attr(4)); card.setAttribute('iB', this.iB = attr(4)); card.setAttribute('iNeck', this.iNeck = attr(1));
    this.drops = new THREE.InstancedMesh(card, wet(ctx, { side: THREE.DoubleSide }, 'bloodFly', flyPatch), DROPS[2]); this.drops.renderOrder = 2;
    for (let i = 0; i < DROPS[2]; i++) this.drops.setMatrixAt(i, new THREE.Matrix4());
    for (const o of [this.marks, this.drops]) { o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.visible = false; o.castShadow = false; o.userData.noPunch = true; o.layers.enable(2); ctx.scene.add(o); }
    this.list = Array.from({ length: this.max }, () => ({ on: false, x: 0, y: 0, z: 0, yaw: 0, sx: 0, sz: 0, w: 0, l: 0, grow: 0, t: 0, wall: false, drip: false, pool: false, top: 0, born: 0, q: new THREE.Quaternion() }));
    this.fly = Array.from({ length: DROPS[2] }, () => ({ on: false, id: 0, prev: -1, pid: 0, age: 0, crown: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fl: 0, r: 0, drag: 1, mark: .3, wall: false, nx: 0, nz: 0, ax: 0, az: 0, ux: 0, uz: 0, len: 0 }));
    this.serial = 0; this.jets = Array.from({ length: JETS }, () => ({ on: false, last: -1, lastId: 0, phase: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, v: 0, t: 0, dur: 0, rate: 0, acc: 0, fl: 0, vx: 0, vz: 0, wall: false, nx: 0, nz: 0, ax: 0, az: 0, ux: 0, uz: 0, len: 0 }));
    this.o = new THREE.Object3D(); this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < this.max; i++) this.marks.setMatrixAt(i, this.o.matrix);
    this.dirty = new Uint8Array(Math.ceil(this.max / BLOCK)); this.sent = this.dirty.slice(); this.ranges = Array.from({ length: this.dirty.length }, () => ({ start: 0, count: 0 }));
    this.rangesCell = this.ranges.map(() => ({ start: 0, count: 0 })); this.holed = []; this.dug = 0; this.changed = ev => { if (ev?.type !== 'restore') for (const id of ev.ids) this.holed.push(id); };
    this.drops.count = 0; this.next = this.nextPool = this.nextDrop = this.nextJet = 0; this.count = 0; this.live = 0; this.spurting = 0; this.sweep = 0;
    // neither is seen until somebody is hurt: compiled beforehand, so that the first blow does not stall
    deferBoot(ctx, 4000, () => Promise.allSettled([prewarm(ctx, this.marks), prewarm(ctx, this.drops)]));
    onGore(level => { if (level === 'off') this.clear(); });
  }
  // everything goes: «Sangue: No»
  clear() {
    for (let i = 0; i < this.max; i++) { const q = this.list[i]; if (q.on) { q.on = false; q.grow = 0; this.write(i); } }
    for (const d of this.fly) d.on = false;
    for (const j of this.jets) j.on = false;
    this.count = this.live = this.spurting = 0; this.growing = false; this.drops.count = 0; this.marks.visible = this.drops.visible = false;
  }
  quality(table) { return table[this.ctx.quality] ?? table[2]; }
  write(i) {
    const q = this.list[i], o = this.o; o.position.set(q.x, q.drip ? q.top - q.sz / 2 : q.y, q.z);
    if (q.wall) o.quaternion.copy(q.q); else o.rotation.set(0, q.yaw, 0);
    o.scale.set(q.on ? q.sx : 0, 1, q.on ? q.sz : 0); o.updateMatrix(); this.marks.setMatrixAt(i, o.matrix); this.dirty[i / BLOCK | 0] = 1;
  }
  // the changed blocks of marks, as ranges to upload (preallocated). What has not gone yet (a hidden mesh is not uploaded)
  // stays listed; three empties the list once it has.
  flush() {
    const m = this.marks.instanceMatrix, c = this.cell, dirty = this.dirty, sent = this.sent;
    if (!m.updateRanges.length) sent.fill(0);
    let fresh = false; for (let b = 0; b < dirty.length; b++) if (dirty[b]) { sent[b] = 1; dirty[b] = 0; fresh = true; }
    if (!fresh) return;
    m.updateRanges.length = c.updateRanges.length = 0;
    for (let b = 0, n = 0; b < sent.length; b++) {
      if (!sent[b]) continue; let e = b; while (e + 1 < sent.length && sent[e + 1]) e++;
      const count = Math.min(this.max, (e + 1) * BLOCK) - b * BLOCK, r = this.ranges[n], q = this.rangesCell[n++];
      r.start = b * BLOCK * 16; r.count = count * 16; q.start = b * BLOCK * 3; q.count = count * 3; m.updateRanges.push(r); c.updateRanges.push(q); b = e;
    }
    m.needsUpdate = c.needsUpdate = true;
  }
  wipe(i) { const q = this.list[i]; q.on = false; q.grow = 0; this.count--; this.write(i); }
  // A wall or a floor has opened (lib/breach-store.js): the marks on what is gone go with it
  unholed() {
    const store = this.ctx.breach?.store;
    for (const id of this.holed) {
      const S = store?.get?.(id), holes = S && store.openings(id); if (!holes?.length) continue;
      const wall = !!(S.a && S.b), dx = wall ? S.b[0] - S.a[0] : 0, dz = wall ? S.b[1] - S.a[1] : 0, len = Math.hypot(dx, dz) || 1;
      for (let i = 0; i < this.max; i++) {
        const q = this.list[i]; if (!q.on || q.wall !== wall) continue;
        let u = q.x, v = q.z;
        if (wall) {
          u = ((q.x - S.a[0]) * dx + (q.z - S.a[1]) * dz) / len; v = q.drip ? q.top - q.sz / 2 : q.y;
          if (u < -.2 || u > len + .2 || Math.abs((q.x - S.a[0]) * dz - (q.z - S.a[1]) * dx) / len > (S.thickness || .4) + .3) continue;
        } else if (Math.abs(q.y - (S.y1 ?? S.y0)) > .3) continue;
        // the middle of the mark, or a good part of it, over the hole
        const h = q.w * .3, up = wall ? q.sz * .35 : h;
        for (const o of holes) if (inPoly(u, v, [o.polygon]) || inPoly(u - h, v, [o.polygon]) || inPoly(u + h, v, [o.polygon]) || inPoly(u, v - up, [o.polygon]) || inPoly(u, v + up, [o.polygon])) { this.wipe(i); break; }
      }
    }
    this.holed.length = 0;
  }
  // a crater digs the ground away: the marks on it go
  uncratered() {
    const list = this.ctx.craters?.list; if (!list) return;
    let n = 0; for (let k = 0; k < list.length; k++) n += list[k].impacts || 1;
    if (n === this.dug) return; const more = n > this.dug; this.dug = n; if (!more) return;
    for (let k = 0; k < list.length; k++) {
      const c = list[k], r = c.r * 1.2;
      for (let i = 0; i < this.max; i++) { const q = this.list[i]; if (q.on && !q.wall && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < r * r && Math.abs(q.y - (c.base || 0)) < .5) this.wipe(i); }
    }
  }
  // a free place in the ring: pools have their own, so that a shower of splats never wipes them
  take(pool) {
    const P = this.quality(POOLS), i = pool ? (this.nextPool = (this.nextPool + 1) % P) : POOLS[2] + (this.next = (this.next + 1) % (this.quality(MARKS) - POOLS[2])), q = this.list[i];
    if (!q.on) this.count++;
    q.on = true; q.pool = pool; q.wall = q.drip = false; q.grow = 0; q.born = this.uNow.value; return i;
  }
  set(i, w, l, kind, grow) {
    const q = this.list[i]; q.w = w; q.l = l; q.grow = grow; q.sx = grow ? w * .25 : w; q.sz = grow ? l * .25 : l;
    const cells = CELLS[kind], cell = cells[R() * cells.length | 0]; this.cell.setXYZ(i, (cell & 3) * .25, cell < 4 ? 0 : .5, q.born); this.write(i); this.marks.visible = true; if (grow) this.growing = true; return q;
  }
  // kind: 0 splat, 1 splat thrown towards yaw, 2 pool, 3 smear (long side along yaw), 4 runs down a wall. grow: seconds to reach the full size
  mark(x, floor, z, w, l = w, yaw = R() * 6.28, kind = 0, grow = 0) {
    const share = goreShare(); if (!share) return; if (share < 1) { w *= Math.SQRT1_2; l *= Math.SQRT1_2; }
    if (kind === 1 || kind === 3) l = Math.max(w, l * LOOK.streak);      // streaks and smears kept short
    const i = this.take(false), q = this.list[i]; q.x = x; q.z = z; q.y = floor + LIFT + (i % 24) * .0003; q.yaw = yaw; return this.set(i, w, l, kind, grow);
  }
  // blood welling up at a spot: the pool there spreads by this much (square metres); a new one is begun if none is near
  pool(x, floor, z, area) {
    area *= goreShare(); if (!area) return;
    for (let i = 0, P = this.quality(POOLS); i < P; i++) {
      const q = this.list[i]; if (!q.on || Math.abs(q.y - floor) > .2) continue;
      if (Math.hypot(q.x - x, q.z - z) > q.w * .4 + .25) continue;
      q.w = q.l = Math.min(1.9, Math.sqrt(q.w * q.w + area)); q.born = this.uNow.value; this.cell.setZ(i, q.born); this.dirty[i / BLOCK | 0] = 1; if (!q.grow) { q.grow = 2.5; this.growing = true; } return;
    }
    const i = this.take(true), q = this.list[i]; q.x = x; q.z = z; q.y = floor + LIFT - .006 + (i % 16) * .0003; q.yaw = R() * 6.28;
    const w = Math.max(.22, Math.sqrt(area) * 2); this.set(i, w, w, 2, 2.5);
  }
  // against a wall: the splat lies on it, stretched the way the drop was going; a big one runs down
  splash(d, size) {
    if (!goreShare()) return;
    const sp = Math.hypot(d.vx, d.vy, d.vz) || 1, vn = d.vx * d.nx + d.vz * d.nz;
    vy_.set(d.nx, 0, d.nz); vz_.set(d.vx - d.nx * vn, d.vy, d.vz - d.nz * vn); const t = vz_.length();
    if (t < .05) vz_.set(0, -1, 0); else vz_.divideScalar(t);
    vx_.crossVectors(vy_, vz_);
    let i = this.take(false), q = this.list[i]; const off = .03 + (i % 24) * .0003; q.wall = true; q.x = d.x + d.nx * off; q.y = d.y; q.z = d.z + d.nz * off;
    q.q.setFromRotationMatrix(basis.makeBasis(vx_, vy_, vz_)); this.set(i, size, size * (1 + Math.min(1.2, t / sp) * LOOK.streak), 1, 0);
    if (size < .09 || R() > .4) return;
    i = this.take(false); q = this.list[i]; q.wall = q.drip = true; q.x = d.x + d.nx * (off + .002); q.z = d.z + d.nz * (off + .002); q.top = d.y; q.y = d.y;
    vz_.set(0, -1, 0); vx_.crossVectors(vy_, vz_); q.q.setFromRotationMatrix(basis.makeBasis(vx_, vy_, vz_));
    this.set(i, size * .55, Math.min(d.y - d.fl, (.25 + R() * .6) * LOOK.streak), 4, 6);
  }
  // one drop in flight; `from` (a jet) hands on the wall it is heading for
  drop(x, y, z, vx, vy, vz, fl, r = .014, mark = .5, from = null) {
    if (!goreShare()) return;
    const n = this.quality(DROPS), d = this.fly[this.nextDrop = (this.nextDrop + 1) % n]; if (!d.on) this.live++;
    d.on = true; d.id = ++this.serial; d.prev = -1; d.age = 0; d.crown = false; d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.fl = fl; d.r = r; d.mark = mark; d.drag = r > .013 ? .7 : 1.9;
    d.wall = !!from?.wall; if (d.wall) { d.nx = from.nx; d.nz = from.nz; d.ax = from.ax; d.az = from.az; d.ux = from.ux; d.uz = from.uz; d.len = from.len; }
    this.drops.visible = true;
  }
  // the nearest wall the spurt is heading for, within a few metres (the map's own wall segments)
  aim(j) {
    j.wall = false; const near = this.ctx.geo?.walls?.near(j.x, j.z, 3.5), h = Math.hypot(j.dx, j.dz); if (!near || h < .1) return;
    const dx = j.dx / h, dz = j.dz / h; let best = 3.5;
    for (const w of near) {
      if (w.off || (w.y0 === undefined ? j.y < -1.5 : j.y < w.y0 || j.y > w.y1)) continue;
      const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], det = dx * -ez + dz * ex; if (Math.abs(det) < 1e-7) continue;
      const rx = w.a[0] - j.x, rz = w.a[1] - j.z, t = (rx * -ez + rz * ex) / det, s = (dx * rz - dz * rx) / det;
      if (t <= 0 || t >= best || s < -.05 || s > 1.05) continue;
      const len = Math.hypot(ex, ez) || 1, side = -ez * dx + ex * dz > 0 ? -1 : 1;
      best = t; j.wall = true; j.ax = w.a[0]; j.az = w.a[1]; j.ux = ex / len; j.uz = ez / len; j.len = len; j.nx = -ez / len * side; j.nz = ex / len * side;
    }
  }
  // a blow at (x, y, z) going towards (dx, dz); power 0..1.6; (bx, bz): how the body struck is moving
  spray(x, y, z, dx, dz, power, floor, bx = 0, bz = 0, linked = true) {
    const share = goreShare(); if (!share) return;
    const k = (this.ctx.quality === 0 ? .45 : this.ctx.quality === 1 ? .7 : 1) * share * LOOK.amount, total = (130 + 360 * power) * k;
    if (!dx && !dz) { const a = R() * 6.28; dx = Math.cos(a); dz = Math.sin(a); }
    const sp = Math.hypot(bx, bz), s = sp > 6 ? 6 / sp : 1; bx *= s * .8; bz *= s * .8;
    const streams = 2 + Math.round(power * 2);      // few and dense: ropes of fluid, not a cloud of dots
    let j = null;
    for (let n = 0; n < streams; n++) {
      j = this.jets[this.nextJet = (this.nextJet + 1) % JETS]; if (!j.on) this.spurting++;
      const side = (R() - .5) * (n ? .8 : .25), c = Math.cos(side), q = Math.sin(side);
      j.on = true; j.linked = linked; j.x = x + (R() - .5) * .08; j.y = y + (R() - .5) * .1; j.z = z + (R() - .5) * .08;
      j.dx = dx * c - dz * q; j.dz = dx * q + dz * c; j.dy = .15 + R() * (n ? .7 : .4); j.v = (1.5 + 2.4 * Math.min(1.3, power)) * (.65 + R() * .6);
      j.t = 0; j.dur = .16 + R() * .16 + .2 * power; j.last = -1; j.phase = R() * 6.28; j.rate = total * .9 / streams / j.dur; j.acc = 1; j.fl = floor; j.vx = bx; j.vz = bz;
      this.aim(j);
    }
    // the fine spray thrown off at the instant of the blow
    for (let i = 0, n = total * .12; i < n; i++) { const v = .6 + R() * (2 + 2 * power), big = i < 6 + 8 * power; this.drop(x, y, z, dx * v + bx + (R() - .5) * (big ? 1.2 : 2.6), (R() - .25) * (big ? 1.4 : 2.8), dz * v + bz + (R() - .5) * (big ? 1.2 : 2.6), floor, big ? .024 + R() * .016 : .006 + R() * .01, big ? .9 : .12, j); }
    for (let i = 0; i < 1 + power * 2; i++) { const far = .3 + R() * (.6 + power), w = .14 + R() * .18 + .18 * power; this.mark(x + dx * far + (R() - .5) * .4, floor, z + dz * far + (R() - .5) * .4, w, w * 1.6, Math.atan2(dx, dz), i & 1 ? 0 : 1, .25); }
  }
  update(dt) {
    this.uNow.value += dt; dt = Math.min(dt, .05);
    if (!this.hooked && this.ctx.breach?.store?.onChange) { this.hooked = true; this.ctx.breach.store.onChange(this.changed); }
    if (this.holed.length) this.unholed();
    this.uncratered();
    if (this.spurting) for (const j of this.jets) {
      if (!j.on) continue;
      j.t += dt; const k = j.t / j.dur; if (k >= 1) { j.on = false; this.spurting--; continue; }
      const carry = Math.exp(-4 * dt); j.x += j.vx * dt; j.z += j.vz * dt; j.y = Math.max(j.fl + .08, j.y - dt * Math.hypot(j.vx, j.vz) * .5);
      for (j.acc += j.rate * dt; j.acc >= 1; j.acc--) {
        const back = Math.min(dt, (j.acc - 1) / j.rate), beat = Math.sin(j.phase + (j.t - back) * 55), sway = Math.sin(j.phase * 3 + (j.t - back) * 23);
        const v = j.v * (1 - .55 * k) * (1 + .07 * beat);
        this.drop(j.x, j.y, j.z, j.dx * v + j.vx - j.dz * sway * .25 + (R() - .5) * .07, j.dy * v + beat * .12 + (R() - .5) * .07, j.dz * v + j.vz + j.dx * sway * .25 + (R() - .5) * .07,
          j.fl, (.013 + .009 * Math.max(0, beat) + R() * .003) * (1 - .35 * k), .16, j);
        const i = this.nextDrop, d = this.fly[i]; d.x += d.vx * back; d.y += d.vy * back; d.z += d.vz * back;      // spread along the frame, not in clumps
        const before = this.fly[j.last]; if (j.linked && before && before.id === j.lastId) { d.prev = j.last; d.pid = j.lastId; }
        j.last = i; j.lastId = d.id;
      }
      j.vx *= carry; j.vz *= carry;
    }
    if (this.live) {
      for (const d of this.fly) {
        if (!d.on) continue;
        const slow = Math.exp(-d.drag * dt); d.vx *= slow; d.vz *= slow; d.vy = d.vy * slow - G * dt; d.age += dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.wall) {
          const depth = (d.x - d.ax) * d.nx + (d.z - d.az) * d.nz;
          if (depth < .02) {
            const along = (d.x - d.ax) * d.ux + (d.z - d.az) * d.uz;
            if (along >= 0 && along <= d.len && d.y < d.fl + 3.2) { d.x -= d.nx * depth; d.z -= d.nz * depth; d.on = false; this.live--; if (R() < d.mark * 1.6) this.splash(d, d.r * (5 + R() * 8)); continue; }
            d.wall = false;
          }
        }
        if (d.y <= d.fl + .015) {
          const marks = R() < d.mark;
          // a step, a stair or the edge of a hole: the floor where it comes down, not under whoever bled
          if (marks && this.ctx.geo?.floor) { const f = this.ctx.geo.floor(d.x, d.z, d.fl + .1); if (f < d.fl - .06) { d.fl = f; continue; } d.fl = f; d.y = f; }
          d.on = false; this.live--;
          if (marks) { const h = Math.hypot(d.vx, d.vz), long = 1 + Math.min(1.8, h / (Math.abs(d.vy) + .6)), w = d.r * (5 + R() * 8); this.mark(d.x, d.fl, d.z, w, w * long, Math.atan2(d.vx, d.vz), long > 1.35 ? 1 : 0, .12); }
          // a heavy one throws up a crown of little ones
          if (!d.crown && d.r > .012 && d.vy < -1.4 && R() < .22) for (let c = 2 + R() * 4 | 0; c > 0; c--) { const a = R() * 6.28, out = .3 + R() * .8; this.drop(d.x, d.fl + .03, d.z, d.vx * .25 + Math.cos(a) * out, .5 + R() * 1.1, d.vz * .25 + Math.sin(a) * out, d.fl, d.r * (.3 + R() * .25), .3); this.fly[this.nextDrop].crown = true; }
        }
      }
      // drawn once all have moved: from each to the one thrown before it while they hang together, else a drop with a tail
      let n = 0; const A = this.iA.array, B = this.iB.array, K = this.iNeck.array, P = this.drops.instanceMatrix.array;
      for (const d of this.fly) {
        if (!d.on) continue;
        let tx, ty, tz, tr, neck = 0;
        const q = d.prev >= 0 ? this.fly[d.prev] : null, hold = .03 + .2 * Math.exp(-d.age * 2.4);
        const gap = q?.on && q.id === d.pid ? Math.hypot(q.x - d.x, q.y - d.y, q.z - d.z) : Infinity;
        if (gap < hold) { tx = q.x; ty = q.y; tz = q.z; tr = q.r; neck = Math.min(1, gap / hold); }
        else { const s = Math.min(.014, .07 / (Math.hypot(d.vx, d.vy, d.vz) || 1)); tx = d.x - d.vx * s; ty = d.y - d.vy * s; tz = d.z - d.vz * s; tr = d.r * .4; }
        const o = n * 4; A[o] = d.x; A[o + 1] = d.y; A[o + 2] = d.z; A[o + 3] = d.r; B[o] = tx; B[o + 1] = ty; B[o + 2] = tz; B[o + 3] = tr; K[n] = neck;
        P[n * 16 + 12] = d.x; P[n * 16 + 13] = d.y; P[n * 16 + 14] = d.z; n++;
      }
      this.drops.count = n; this.drops.instanceMatrix.needsUpdate = this.iA.needsUpdate = this.iB.needsUpdate = this.iNeck.needsUpdate = true; this.drops.visible = n > 0;
    }
    if (this.growing) {
      let still = false;
      for (let i = 0; i < this.max; i++) {
        const q = this.list[i]; if (!q.on || !q.grow) continue;
        const a = Math.min(1, dt * 3 / q.grow); q.sx += (q.w - q.sx) * a; q.sz += (q.l - q.sz) * a;
        if (Math.abs(q.w - q.sx) < .004 && Math.abs(q.l - q.sz) < .01) { q.sx = q.w; q.sz = q.l; q.grow = 0; } else still = true;
        this.write(i);
      }
      this.growing = still;
    }
    // left far behind, or old and out of sight: wiped, so that coming back finds a clean street
    if ((this.sweep -= dt) <= 0 && this.count) {
      this.sweep = 1; const f = this.ctx.focus, cam = this.ctx.camera, eye = cam.position, ahead = cam.getWorldDirection(this.ahead), now = this.uNow.value;
      for (let i = 0; i < this.max; i++) {
        const q = this.list[i]; if (!q.on) continue;
        const far = (q.x - f.x) ** 2 + (q.z - f.z) ** 2, unseen = (q.x - eye.x) * ahead.x + (q.z - eye.z) * ahead.z < -3 || far > 80 * 80;
        if (far > FAR * FAR || unseen && now - q.born > OLD) this.wipe(i);
      }
      if (!this.count) this.marks.visible = false;
    }
    this.flush();
  }
}
