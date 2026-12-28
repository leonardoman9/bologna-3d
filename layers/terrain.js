import * as THREE from 'three';
import { drape } from '../lib/terrain.js';
import { packGeometry } from '../lib/drape-core.js';
import { worldPool } from '../lib/worker-pool.js';
import { sanLuca } from '../lib/terrain-sanluca.js';
// The ground itself, and the hills on the horizon. The elevation of everything else happens in lib/terrain.js.
//
// All ground layers are painted one over the other without writing depth, so that they cannot flicker. On hills this is
// not enough: a slope must hide what lies behind it. So the ground is drawn twice: first an invisible copy, sunk a little,
// that only writes depth, then the visible one. Paint lying on the surface always passes in front of the sunk copy, however
// flat the view, while everything behind a hill is hidden by it.
const KEEP = -14;                            // renderOrder of the endless base plane made by the streets layer
export async function add(ctx) {
  const { scene, terrain: T, camera } = ctx; if (!T) return;
  const plane = scene.children.find(o => o.renderOrder === KEEP), layers = scene.children.filter(o => o.isMesh && o.renderOrder < 0 && o.renderOrder > KEEP && !o.isInstancedMesh);

  // Ground mesh: squares inside squares around the viewer, 25 m cells near, twice as wide in each ring outwards
  const HALF = ctx.touch ? 32 : 48, N = HALF * 2, RINGS = ctx.touch ? 6 : 5, u = [], v = [], step = [], ix = [];
  for (let k = 0; k < RINGS; k++) {
    const s = 25 * 2 ** k, first = u.length, id = (i, j) => {  // odd points on the outer border do not exist in the next ring: use their neighbour, no gaps
      if (k < RINGS - 1) { if ((i === 0 || i === N) && j % 2) j--; if ((j === 0 || j === N) && i % 2) i--; } return first + j * (N + 1) + i; };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { u.push((i - HALF) * s); v.push((j - HALF) * s); step.push(s); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { if (k && i >= HALF/2 && i < HALF*1.5 && j >= HALF/2 && j < HALF*1.5) continue; const a = id(i, j), b = id(i+1, j), c = id(i, j+1), d = id(i+1, j+1); if (a !== b && a !== c && b !== c) ix.push(a, c, b); if (b !== c && b !== d && c !== d) ix.push(b, c, d); }
  }
  const n = u.length, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), kind = new Float32Array(n), nor = new Int8Array(n * 4); for (let i = 1; i < n * 4; i += 4) nor[i] = 127;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aStep', new THREE.Float32BufferAttribute(step, 1)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1)); g.setIndex(ix);
  if (plane) for (const [name, a] of Object.entries(plane.geometry.attributes)) if (!g.attributes[name]) { const w = a.itemSize, o = new a.array.constructor(n * w); for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) o[i*w+j] = a.array[j]; g.setAttribute(name, new THREE.BufferAttribute(o, w, a.normalized)); }
  let cx = 1e9, cz = 1e9; const GRID = 400;
  function center(x, z) {
    if (Math.abs(x - cx) < 260 && Math.abs(z - cz) < 260) return; cx = Math.round(x / GRID) * GRID; cz = Math.round(z / GRID) * GRID;
    for (let i = 0; i < n; i++) { const X = cx + u[i], Z = cz + v[i], s = Math.max(50, step[i]); pos[i*3] = X; pos[i*3+2] = Z;
      const sl = Math.hypot(T.height(X + s, Z) - T.height(X - s, Z), T.height(X, Z + s) - T.height(X, Z - s)) / (2 * s); kind[i] = 7 + Math.max(0, Math.min(1, (sl - .12) / .16)); }      // 7 fields, 8 woods: steep land is wooded
    g.attributes.position.needsUpdate = g.attributes.aKind.needsUpdate = true;
  }
  center(camera.position.x, camera.position.z);
  const deep = new THREE.MeshBasicMaterial({ colorWrite: false });
  deep.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aStep;').replace('#include <project_vertex>', `
    vec2 p = position.xz; float h = terrainHeight(p), e = aStep;
    // how far this mesh may differ from the exact ground (hardly at all in the innermost ring), plus what the depth buffer cannot tell apart at this distance
    float bend = abs(terrainHeight(p+vec2(e,0.)) + terrainHeight(p-vec2(e,0.)) - 2.*h) + abs(terrainHeight(p+vec2(0.,e)) + terrainHeight(p-vec2(0.,e)) - 2.*h);
    float near = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.), d = distance(p, cameraPosition.xz);
    vec4 mvPosition = viewMatrix * vec4(p.x, h - ((terrainDetail(p) && e > 5.1) ? 18. : .07) - (e < 26. ? .05 : .32)*bend - min(30., d*d/(near*5.6e6)) - clamp((length(vec2(d, cameraPosition.y - h)) - 1500.)*.01, 0., 2.8), p.y, 1.); gl_Position = projectionMatrix * mvPosition;`); };
  ctx.terrainDepth = deep;      // craters leave holes in it too (lib/craters.js)
  const sunk = new THREE.Mesh(g, deep); sunk.renderOrder = KEEP - 1; sunk.frustumCulled = false; scene.add(sunk);
  if (plane) { plane.geometry.dispose(); plane.geometry = g; plane.frustumCulled = false; } T.ground = g;
  if (T.L && plane) {
    // The local DTM patch needs its own 5m mesh, or the 25m horizon mesh cuts across the terraces.
    const L = T.L, local = new THREE.PlaneGeometry((L.w - 1) * L.s, (L.h - 1) * L.s, L.w - 1, L.h - 1);
    local.rotateX(-Math.PI / 2); local.translate(L.x0 + (L.w - 1) * L.s / 2, 0, L.z0 + (L.h - 1) * L.s / 2);
    const n = local.attributes.position.count;
    local.setAttribute('aStep', new THREE.Float32BufferAttribute(new Float32Array(n).fill(L.s), 1));
    local.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(n).fill(7), 1));
    local.setAttribute('aUv', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const groundLocal = new THREE.Mesh(local, plane.material); groundLocal.renderOrder = KEEP + .1; groundLocal.receiveShadow = true;
    const depthLocal = new THREE.Mesh(local, deep); depthLocal.renderOrder = KEEP - .5;
    scene.add(groundLocal, depthLocal);
  }


  // City-wide land cover and roads: laid on the slopes and cut into blocks, so that only what is in view is drawn. Each block
  // has a second version for far away, up to 2 m off the ground but with far fewer triangles.
  const blocks = [], SWITCH = 1800; let t = performance.now();
  const paint = () => new Promise(f => setTimeout(f, 0));
  const lay = async (g, tol, small) => { const it = drape(T, g, 3000, tol, small); let r; while (!(r = it.next()).done) if (performance.now() - t > 60) { await paint(); t = performance.now(); } return r.value; };
  // The city-wide layers are draped in the world worker: near and far version of every layer are separate jobs, all
  // sent at once so the pool spreads them over the cores in parallel (longest first) while the loading screen animates.
  // The main thread only wraps the transferred buffers into BufferGeometry, in the original layer order. Without
  // Workers, or if a job fails, the same generator runs on the main thread in slices, exactly as before.
  const lt = (ctx.loadTimes ||= {}); let nearJobs = null, farJobs = null, tw = 0;
  try {
    const pool = worldPool(new URL('../lib/world-worker.js', import.meta.url));
    if (pool.ok && layers.length) {
      tw = performance.now(); ctx.perf?.mark?.('terrain-drape-start', { layers: layers.length, worker: true });
      const sampler = { F: T.F, C: T.C, L: T.L }, send = (o, tol, small) => pool.run('drape', { sampler, geo: packGeometry(o.geometry), size: 3000, tol, small }).then(r => r.blocks, () => null);
      nearJobs = layers.map(o => send(o, .03, 0)); farJobs = layers.map(o => send(o, 2, o.renderOrder === -12 ? 220 : 0));
      lt.terrainDispatch = Math.round(performance.now() - tw);
    }
  } catch (e) { nearJobs = farJobs = null; }
  let usedWorker = false, waited = 0, tm = 0, wrapped = 0;
  const wrap = list => { const out = []; for (const b of list) { const g = new THREE.BufferGeometry(); for (const a of b.attrs) g.setAttribute(a.name, new THREE.BufferAttribute(a.array, a.itemSize, a.normalized)); g.setIndex(new THREE.BufferAttribute(b.index, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); out.push(g); } return out; };
  for (let li = 0; li < layers.length; li++) {
    const o = layers[li]; let near, far;
    let a = nearJobs ? performance.now() : 0, rawN = nearJobs ? await nearJobs[li] : null; if (rawN) { waited += performance.now() - a; near = wrap(rawN); }
    a = farJobs ? performance.now() : 0; let rawF = farJobs ? await farJobs[li] : null; if (rawF) { waited += performance.now() - a; far = wrap(rawF); }
    if (!near) { near = await lay(o.geometry, .03); far = await lay(o.geometry, 2, o.renderOrder === -12 ? 220 : 0); } else usedWorker = true;
    tm = lt.terrainDispatch ? Math.round(performance.now() - tw - waited) : Math.round(performance.now() - tw);
    scene.remove(o); o.geometry.dispose(); wrapped++;
    for (const [list, isFar] of [[near, false], [far, true]]) for (const q of list) { const m = new THREE.Mesh(q, o.material); m.renderOrder = o.renderOrder; m.receiveShadow = q.receiveShadow; m.castShadow = q.castShadow; m.matrixAutoUpdate = false; m.visible = !isFar; scene.add(m); blocks.push({ m, isFar, b: q.boundingBox }); }
    if (wrapped < layers.length) await paint();
  }
  if (nearJobs) {
    if (usedWorker) { lt.terrainWorker = Math.round(waited); lt.terrainMain = Math.round(tm); ctx.perf?.mark?.('terrain-drape-end', { worker: true, ms: Math.round(waited), main: Math.round(tm) }); }
    else { lt.terrainWorker = 0; lt.terrainMain = Math.round(performance.now() - tw); ctx.perf?.mark?.('terrain-drape-end', { worker: false, ms: lt.terrainMain }); }
  }
  const choose = () => { const p = camera.position; for (const { m, isFar, b } of blocks) { const d = Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), p.y, Math.max(b.min.z - p.z, 0, p.z - b.max.z)); m.visible = d > SWITCH === isFar; } }; choose();
  for (const o of [...scene.children]) T.settle(o, 0, 0, true);        // monuments that say where they stand (attribute aAnchor)

  // Doors and shop windows make no sense where the ground is well above or below the floor of a house on a slope: plain wall
  // there, and a stone plinth below the floor level.
  const F = ctx.facade; if (F) { const old = F.onBeforeCompile; F.onBeforeCompile = (s, r) => { old.call(F, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor;').replace('#include <project_vertex>', '#include <project_vertex>\nvFloor = vec2(position.y, aGround > 0. ? terrainHeight((modelMatrix*vec4(transformed,1.)).xz) - aGround + 4096. : 0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor; float gPlain = 0.;')
      .replace('#include <specularmap_fragment>', `#include <specularmap_fragment>
{ float house = step(abs(vI.y - 1.), .5) + step(abs(vI.y - 12.), .5); gPlain = house * step(vFloor.x, 3.1) * step(.6, abs(vFloor.y));
  if (gPlain > .5) { vec3 c = vColor.rgb*(.84 + .16*smoothstep(-.6, 1.4, vFloor.x)); float cx = (fract(vF.x) - .5)*vI.w, w = fwidth(vF.x)*vI.w + .001;
    if (vFloor.y < 0. && vI.w > 1.9) { vec2 q = abs(vec2(cx, vFloor.x - 1.7)), a = vec2(w, fwidth(vFloor.x) + .001); vec2 o = 1. - smoothstep(vec2(.56,.86) - a, vec2(.56,.86) + a, q), g = 1. - smoothstep(vec2(.42,.72) - a, vec2(.42,.72) + a, q);
      c = mix(c, mix(c*1.25, vec3(.74,.68,.58), .55), o.x*o.y); c = mix(c, vec3(.07,.08,.10) + .3*step(q.x, .03)*step(w, .05), g.x*g.y); }        // downhill side: windows instead of doors hanging in the air
    diffuseColor.rgb = c; }
  float base = step(vFloor.x, -.02) * step(.5, vI.y); gPlain = max(gPlain, base); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vColor.rgb, vec3(.42,.38,.33), .6)*.8, base); }`)
      .replace('#include <lights_lambert_fragment>', 'totalEmissiveRadiance *= 1. - gPlain;\n#include <lights_lambert_fragment>'); };
    F.customProgramCacheKey = () => 'terrain ' + old.toString(); }

  sanLuca(ctx, T);

  let wait = 0, first = true;
  return dt => {
    if (first) { first = false; ctx.renderer.compile(scene, camera); }      // now, behind the curtain: San Luca is out of view at first, and preparing its shaders later would freeze a frame
    center(camera.position.x, camera.position.z); if ((wait += dt) > .2) { wait = 0; choose(); }
    // The hills must show on the horizon: thin out the haze, unless the weather has made it thick on purpose,
    // but keep it closed before the ground mesh and the camera's range end
    if (scene.fog && scene.fog.far > 4500 && !(scene.fog.userFar === scene.fog.far)) { scene.fog.far = Math.min(scene.fog.far * 1.9, 18500); scene.fog.userFar = scene.fog.far; }
  };
}
