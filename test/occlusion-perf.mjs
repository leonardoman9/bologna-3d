// node test/occlusion-perf.mjs — lib/occlusion-query.js with a pretend graphics card: the same objects and the same
// answers, asked as before (ctx.diag.occlusion = false) and the lean way. Counts the queries; checks that the lean way
// never leaves out more than the old one, and that what comes into sight is drawn again just as soon.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, next) => next(s === 'three' ? new URL('../vendor/three.module.js', import.meta.url).href : s, c) });
globalThis.location = { search: '' };
const THREE = await import('three');
const { occlusion } = await import('../lib/occlusion-query.js');

const rng = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

function run(lean, frames, objects, truth, latency = 2) {
  let now = 0, open = null, sent = 0, boxes = 0, lo = null;
  const byLo = new Map();
  const gl = new Proxy({
    createQuery: () => ({}), getParameter: () => null, getUniformLocation: (p, n) => n, getAttribLocation: () => 0,
    QUERY_RESULT: 'result', QUERY_RESULT_AVAILABLE: 'available',
    uniform3f: (at, x, y, z) => { if (at === 'lo') lo = Math.round(x * 100) + ',' + Math.round(z * 100); },
    drawElements: () => { boxes++; open.ids.push(byLo.get(lo)); },
    beginQuery: (t, q) => { sent++; open = q; q.ids = []; q.at = now; }, endQuery: () => { open.value = open.ids.some(i => truth(i, open.at)); },
    getQueryParameter: (q, what) => what === 'available' ? now - q.at >= latency : q.value,
  }, { get: (o, k) => k in o ? o[k] : () => ({}) });
  const any = new Proxy(function () {}, { get: () => any, apply: () => any });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0);
  const renderer = { getContext: () => gl, state: any, renderBufferDirect(c, s, g, m, o) { o.userData.drawnAt = now; } };
  const ctx = { renderer, scene, camera, geo: { height: () => 0 }, diag: { occlusion: lean } };
  const api = occlusion(ctx), sentinel = scene.children.at(-1);
  const meshes = objects.map((p, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    m.position.set(p.x, 1, p.z); m.updateMatrixWorld(); byLo.set(Math.round((p.x - 1.35) * 100) + ',' + Math.round((p.z - 1.35) * 100), i); return m;
  });
  const drawn = [];
  for (now = 0; now < frames; now++) {
    const row = new Uint8Array(meshes.length);
    for (let i = 0; i < meshes.length; i++) {
      renderer.renderBufferDirect(camera, scene, meshes[i].geometry, meshes[i].material, meshes[i]);
      row[i] = meshes[i].userData.drawnAt === now ? 1 : 0;
    }
    sentinel.onAfterRender(renderer, scene, camera);
    drawn.push(row);
  }
  return { drawn, sent, boxes, api };
}

// 400 things, 40 to 200 m off: some in plain sight, some behind walls, some coming and going
const R = rng(7), objects = [];
for (let i = 0; i < 400; i++) { const a = R() * 6.283, d = 40 + R() * 160; objects.push({ x: Math.round(Math.cos(a) * d * 4) / 4, z: Math.round(Math.sin(a) * d * 4) / 4, kind: R(), period: 40 + Math.floor(R() * 300), phase: Math.floor(R() * 300) }); }
for (const [name, share, wander] of [['mostly in sight', .3, .05], ['half behind walls', .55, .08], ['mostly behind walls', .8, .05]]) {
  const truth = (i, t) => { const o = objects[i]; if (o.kind < share) return false; if (o.kind < share + wander) return ((t + o.phase) % o.period) < o.period / 2; return true; };
  const frames = 1200, old = run(false, frames, objects, truth), neu = run(true, frames, objects, truth);
  let more = 0, lateOld = 0, lateNew = 0, skipOld = 0, skipNew = 0;
  for (let t = 0; t < frames; t++) for (let i = 0; i < objects.length; i++) {
    const a = old.drawn[t][i], b = neu.drawn[t][i];
    if (!a) skipOld++; if (!b) skipNew++;
    // left out although it has been in sight for a while: what the latency of the answers costs
    if (truth(i, t) && t >= 6 && [1, 2, 3, 4, 5].every(k => truth(i, t - k))) { if (!a) lateOld++; if (!b) { lateNew++; if (a) more++; } }
  }
  const last = frames - 600;
  console.log(`${name}: queries ${old.sent} -> ${neu.sent} (${((neu.sent / old.sent - 1) * 100).toFixed(0)}%), boxes ${old.boxes} -> ${neu.boxes}, left out ${(skipOld / frames).toFixed(0)} -> ${(skipNew / frames).toFixed(0)} a frame, in sight but left out ${lateOld} -> ${lateNew} (only lean: ${more})`);
  assert.equal(lateNew, 0, 'something in sight for five frames is still left out');
  assert.ok(neu.sent < old.sent);
}
// still scene: in the steady state nothing that was left out before is drawn now, and the other way round
{
  const truth = i => objects[i].kind >= .5;
  const old = run(false, 300, objects, truth), neu = run(true, 300, objects, truth);
  assert.deepEqual(neu.drawn.at(-1), old.drawn.at(-1));
  console.log('still scene: the same set of objects drawn, old and lean — OK');
}
