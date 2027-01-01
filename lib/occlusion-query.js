// What stands behind a wall is not drawn. After the scene, the box of every object drawn (or left out) this frame is
// drawn invisibly against the finished depth, inside a WebGL2 occlusion query; the answer comes a frame or two later.
// An object whose box gave no pixel several times running is then skipped, until one answer says it shows again.
// Nothing in the scene changes: only the draw call is left out, on the main camera (shadows are not touched).
// On unless switched off: ?occlusione=no in the address, or bologna.occlusion.enabled = false.
import * as THREE from 'three';
import { holes } from './holes.js';

const NEAR = 25;          // metres from the box: closer than this, always drawn
const MISSES = 3;         // hidden answers in a row before an object is left out
const MARGIN = .35, MOVING = 1.5;      // boxes are a little larger than the thing, more so while it moves
const HIGH = 30;          // eye this far above the ground (flying, towers, the map): everything is drawn
const JUMP = 5;           // metres in one frame: a teleport, everything is drawn again
// Fewer queries, the same picture (ctx.diag.occlusion = false asks as before, to compare: temporary).
// An object that keeps showing is asked less often: it is drawn anyway, so a late question can only leave out later.
const CALM = 2, VERY_CALM = 6, SOON = 4, LATE = 8;      // answers "it shows" in a row -> frames between two questions
// Objects that have stood hidden and still for a while share one query per block: all their boxes are drawn inside it,
// so it says "nothing" only if each of them would have. One pixel of any of them and every one is drawn again.
const SETTLED = 30, BLOCK = 50, FULL = 24;      // frames hidden and unmoved, metres of the block, boxes in one query

const VS = '#version 300 es\nin vec3 p; uniform mat4 vp; uniform vec3 lo, size; void main(){ gl_Position = vp * vec4(lo + p * size, 1.); }';
const FS = '#version 300 es\nprecision lowp float; out vec4 c; void main(){ c = vec4(1.); }';

export function occlusion(ctx) {
  const { renderer, scene, camera } = ctx, gl = renderer.getContext(), state = renderer.state;
  const stats = { drawn: 0, skipped: 0, queries: 0, boxes: 0 };
  const diag = ctx.diag ||= {}; diag.occlusion ??= true;
  // the shared queries: one per block of the city, made once and kept
  const blocks = new Map(), groups = []; let serial = 1, known = 0;
  let on = false, sentinel = null;
  // switched on again, nothing remembers what was hidden before
  const api = { stats, get enabled() { return on; }, set enabled(v) { if (!!v === on) return; on = !!v; frame += 2; seenCount = 0; if (sentinel) sentinel.visible = on; } };
  const records = new WeakMap(), box = new THREE.Box3(), view = new THREE.Matrix4(), last = new THREE.Vector3(1e9, 0, 0);
  let seen = [], seenCount = 0, frame = 1, skipped = 0, drawn = 0, gpu = null;

  const worth = o => o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && !o.geometry.isInstancedBufferGeometry && o.frustumCulled;
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (cam, sc, geometry, material, object) {
    if (on && sc !== null && cam === camera && !material.userData.noTerrain && worth(object)) {
      let r = records.get(object);
      if (!r) records.set(object, r = { object, geometry, frame: 0, misses: 0, hidden: false, since: 0, shows: 0, asked: -100, group: null, sent: 0, query: null, pending: false, measured: null, lo: new THREE.Vector3(), size: new THREE.Vector3(), key: NaN, version: -1, instances: -1, changed: -100, empty: true });
      if (r.frame !== frame) {
        // back into view after being out of it: whatever it answered then is stale
        if (r.frame !== frame - 1 || r.geometry !== geometry) { reveal(r); r.geometry = geometry; }
        r.frame = frame; seen[seenCount++] = r;
      }
      if (r.hidden) { skipped++; return; }
      drawn++;
    }
    return draw.apply(this, arguments);
  };

  function setup() {
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(program);
    const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING), buffer = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const corners = []; for (let i = 0; i < 8; i++) corners.push(i & 1, (i >> 1) & 1, (i >> 2) & 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0,2,1,1,2,3, 4,5,6,5,7,6, 0,1,4,1,5,4, 2,6,3,3,6,7, 0,4,2,2,4,6, 1,3,5,3,7,5]), gl.STATIC_DRAW);
    gl.bindVertexArray(before); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    return { program, vao, vp: gl.getUniformLocation(program, 'vp'), lo: gl.getUniformLocation(program, 'lo'), size: gl.getUniformLocation(program, 'size') };
  }

  // the box in the world, as it is drawn: flat coordinates raised onto the ground (lib/terrain.js raises in the shaders)
  function measure(r) {
    const o = r.object, g = o.geometry, e = o.matrixWorld.elements, position = g.attributes.position;
    const key = e[0] + e[2] * 3 + e[5] * 5 + e[12] * 7 + e[13] * 11 + e[14] * 13;
    const version = position ? position.version ?? position.data?.version ?? 0 : 0, instances = o.isInstancedMesh ? o.instanceMatrix.version + o.count * 1e7 : 0;
    if (key === r.key && version === r.version && instances === r.instances && g === r.measured) return;      // (a mesh given another geometry, as the broken glass is at each blow, is somewhere else)
    if (!Number.isNaN(r.key)) r.changed = frame;
    r.key = key; r.version = version; r.measured = g; r.instances = instances;
    // instances that keep moving would need their box worked out every frame: such a mesh is simply always drawn
    r.empty = o.isInstancedMesh && r.changed === frame;
    if (r.empty) return;
    if (o.isInstancedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox); }
    else { if (!g.boundingBox || version) g.computeBoundingBox(); box.copy(g.boundingBox); }
    r.empty = box.isEmpty(); if (r.empty) return;
    box.applyMatrix4(o.matrixWorld);
    let low = Infinity, high = -Infinity;
    const nx = Math.min(8, Math.ceil((box.max.x - box.min.x) / 20) + 1), nz = Math.min(8, Math.ceil((box.max.z - box.min.z) / 20) + 1);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const h = ctx.geo.height?.(box.min.x + (box.max.x - box.min.x) * i / nx, box.min.z + (box.max.z - box.min.z) * j / nz) || 0;
      if (h < low) low = h; if (h > high) high = h;
    }
    const grow = frame - r.changed < 30 ? MOVING : MARGIN;
    r.lo.set(box.min.x - grow, box.min.y + low - grow, box.min.z - grow);
    r.size.set(box.max.x - box.min.x + 2 * grow, box.max.y - box.min.y + high - low + 2 * grow, box.max.z - box.min.z + 2 * grow);
  }

  const reveal = r => { r.misses = 0; r.hidden = false; r.shows = 0; r.sent = 0; };
  function groupOf(r) {
    const key = Math.floor((r.lo.x + r.size.x / 2) / BLOCK) * 100000 + Math.floor((r.lo.z + r.size.z / 2) / BLOCK);
    let g = blocks.get(key);
    if (!g) { blocks.set(key, g = { query: null, pending: false, serial: 0, frame: 0, members: [], count: 0, sent: [], n: 0 }); groups.push(g); }
    if (g.frame !== frame) { g.frame = frame; g.count = 0; }
    return g;
  }
  const box36 = r => {
    const lo = r.lo, size = r.size;
    gl.uniform3f(gpu.lo, lo.x, lo.y, lo.z); gl.uniform3f(gpu.size, size.x, size.y, size.z);
    gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0); stats.boxes++;
  };
  function ask() {
    if (!on) return;
    gpu ||= setup();
    const eye = camera.position, ground = ctx.geo.height?.(eye.x, eye.z) || 0;
    const all = eye.distanceToSquared(last) > JUMP * JUMP || eye.y - ground > HIGH;
    last.copy(eye);
    const vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    state.useProgram(gpu.program);
    state.buffers.color.setMask(false); state.buffers.depth.setMask(false);
    state.buffers.depth.setTest(true); state.buffers.depth.setFunc(THREE.LessEqualDepth);
    state.disable(gl.CULL_FACE);
    gl.bindVertexArray(gpu.vao);
    gl.uniformMatrix4fv(gpu.vp, false, view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements);
    let queries = 0;
    const lean = diag.occlusion !== false;
    stats.boxes = 0;
    // a wall broken open or fallen, the ground opened: what was hidden is drawn until asked again
    const broken = holes.length * 1000 + (ctx.craters?.list.length || 0);
    const changedWorld = lean && broken !== known; known = broken;
    // the answers of the shared queries first: "it shows" puts back every object that was in one
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (!g.pending || !gl.getQueryParameter(g.query, gl.QUERY_RESULT_AVAILABLE)) continue;
      g.pending = false;
      const shows = gl.getQueryParameter(g.query, gl.QUERY_RESULT);
      for (let j = 0; j < g.n; j++) { const m = g.sent[j]; g.sent[j] = null; if (shows && m.sent === g.serial) reveal(m); }
      g.n = 0;
    }
    for (let i = 0; i < seenCount; i++) {
      const r = seen[i];
      if (r.pending && gl.getQueryParameter(r.query, gl.QUERY_RESULT_AVAILABLE)) {
        r.pending = false;
        if (gl.getQueryParameter(r.query, gl.QUERY_RESULT)) { r.misses = 0; r.hidden = false; r.shows++; }
        else { r.shows = 0; if (++r.misses >= MISSES && !r.hidden) { r.hidden = true; r.since = frame; } }
      }
      if (all || changedWorld) { reveal(r); continue; }
      measure(r);
      if (r.empty) { reveal(r); continue; }
      const lo = r.lo, size = r.size;
      const dx = Math.max(lo.x - eye.x, 0, eye.x - lo.x - size.x), dy = Math.max(lo.y - eye.y, 0, eye.y - lo.y - size.y), dz = Math.max(lo.z - eye.z, 0, eye.z - lo.z - size.z);
      if (dx * dx + dy * dy + dz * dz < NEAR * NEAR) { reveal(r); continue; }
      if (lean && r.hidden && frame - r.since >= SETTLED && frame - r.changed > SETTLED) {
        const g = groupOf(r);
        if (g.pending) { if (r.sent === g.serial) continue; }      // already in the question that is out
        else if (g.count < FULL) { g.members[g.count++] = r; continue; }
      }
      if (r.pending) continue;
      if (lean && !r.hidden && !r.misses && r.shows >= CALM && frame - r.asked < (r.shows >= VERY_CALM ? LATE : SOON)) continue;
      r.query ||= gl.createQuery();
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, r.query);
      box36(r);
      gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      r.pending = true; r.asked = frame; r.sent = 0; queries++;
    }
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (g.pending || g.frame !== frame || !g.count) continue;
      g.query ||= gl.createQuery(); g.serial = ++serial;
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, g.query);
      for (let j = 0; j < g.count; j++) { const m = g.members[j]; box36(m); m.sent = g.serial; g.sent[j] = m; g.members[j] = null; }
      gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
      g.n = g.count; g.count = 0; g.pending = true; queries++;
    }
    gl.bindVertexArray(vao);
    state.buffers.color.setMask(true); state.buffers.depth.setMask(true);
    stats.queries = queries; stats.skipped = skipped; stats.drawn = drawn;
    seenCount = 0; skipped = 0; drawn = 0; frame++;
  }

  // a mesh of nothing, drawn after everything else: the moment to ask, with the depth of the scene still in place
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const material = new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, fog: false });
  material.userData.noTerrain = true;
  sentinel = new THREE.Mesh(geometry, material);
  sentinel.name = 'occlusion'; sentinel.renderOrder = 1e9; sentinel.frustumCulled = false; sentinel.matrixAutoUpdate = false;
  sentinel.onAfterRender = (r, s, cam) => { if (cam === camera) ask(); };
  sentinel.visible = false;
  scene.add(sentinel);
  api.enabled = new URLSearchParams(location.search).get('occlusione') !== 'no';
  return api;
}
