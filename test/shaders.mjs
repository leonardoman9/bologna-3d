// Offline checks for the shader warm-up switches (lib/breach-switch.js, lib/model-cars.js, layers/graffiti.js).
// Real production modules; renderer is a small stub that copies Three's program cache keys.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root), ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { breachSwitch } = await import('../lib/breach-switch.js');
const H = await import('../lib/holes.js');
const { ModelCars } = await import('../lib/model-cars.js');

const nowMs = () => performance.now();
const sleep = ms => { const t = nowMs(); while (nowMs() - t < ms) {} };
const keyOfDefines = d => d ? Object.keys(d).sort().map(k => k + '=' + d[k]).join(';') : '';
class StubRenderer {
  constructor() { this.programs = new Set(); this.matPrograms = new WeakMap(); this.created = []; this.calls = []; this.inRender = false; this.rt = null; this.delayMs = 0; }
  getRenderTarget() { return this.rt; } setRenderTarget(t) { this.rt = t; }
  key(m, o) {
    let ck = ''; try { ck = m.customProgramCacheKey ? m.customProgramCacheKey() : ''; } catch {}
    return [m.type, ck, keyOfDefines(m.defines), m.map ? 1 : 0, m.vertexColors ? 1 : 0, o?.isInstancedMesh ? 'I' : 'M', m.side, m.transparent ? 1 : 0].join('|');
  }
  compileOne(m, o) {
    if (!m) return; const key = this.key(m, o); this.calls.push({ m, o, key, where: this.inRender ? "render" : "compile" });
    if (this.delayMs) sleep(this.delayMs);
    let map = this.matPrograms.get(m); if (!map) this.matPrograms.set(m, map = new Map());
    if (!map.has(key)) { map.set(key, true); if (!this.programs.has(key)) { this.programs.add(key); this.created.push({ key, material: m, o, where: this.inRender ? 'render' : 'compile' }); } }
  }
  compile(o) { o.traverse(D => { if (!(D.isMesh || D.isPoints || D.isLine || D.isSprite)) return; for (const m of Array.isArray(D.material) ? D.material : [D.material]) if (m) this.compileOne(m, D); }); }
  render(scene) { this.inRender = true; const walk = o => { if (o.visible === false) return; if (o.isMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) this.compileOne(m, o); for (const c of o.children) walk(c); }; walk(scene); this.inRender = false; }
  async compileAsync(o) { this.compile(o); }
}
const mesh = (mat, name = '') => { const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); o.name = name; return o; };
const newMat = name => { const m = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.name = name; return m; };
function bootWarm(scene, renderer, extra = {}) {
  const ctx = { renderer, scene, camera: new THREE.PerspectiveCamera(), bootDone: false, sceneTarget: () => null, ...extra };
  const sw = breachSwitch(ctx); let frames = 0;
  while (sw.pending() > 0 && frames < 500) { sw(0.1); renderer.render(scene); frames++; }
  ctx.bootDone = true; sw(0.05); return { ctx, sw, frames };
}

const results = [];
const check = async (name, fn) => { try { const r = await fn(); results.push({ name, ok: true }); console.log('ok  ', name, r ?? ''); } catch (e) { results.push({ name, ok: false }); console.log('NO  ', name, e.message); } };

await check('S1 NO_BREACH materials are never queued, compiled or mutated', () => {
  H.holes.length = 0;
  const scene = new THREE.Scene(), renderer = new StubRenderer();
  const mA = newMat('mA'), mSafe = newMat('mSafe'); mSafe.defines = { NO_BREACH: '' };
  const obj = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [mA, mSafe]);
  scene.add(obj); renderer.compile(scene);
  const { ctx, sw } = bootWarm(scene, renderer);
  for (let i = 0; i < 20 && sw.pending() > 0; i++) { sw(0.1); renderer.render(scene); }
  assert.equal(mSafe.defines?.NO_HOLES, undefined, 'NO_BREACH material got NO_HOLES');
  assert.equal(mSafe.version === undefined ? 0 : mSafe.version, 0, 'NO_BREACH material was invalidated');
  assert.equal(renderer.created.filter(c => c.material === mSafe && c.key.includes('NO_HOLES=')).length, 0, 'NO_BREACH material got a NO_HOLES variant');
  assert.equal(sw.pending(), 0);
  return `safe version=${mSafe.version}`;
});

await check('S2 multi-material object is compiled once per variant per drain (dedupe by object)', () => {
  H.holes.length = 0;
  const scene = new THREE.Scene(), renderer = new StubRenderer();
  scene.add(mesh(newMat('A'), 'a'));
  const { ctx, sw } = bootWarm(scene, renderer);
  const mA = newMat('mA'), mB = newMat('mB'), mSafe = newMat('mSafe'); mSafe.defines = { NO_BREACH: '' };
  const obj = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [mA, mB, mSafe]);
  renderer.calls.length = 0; renderer.created.length = 0; scene.add(obj);
  sw(0.016);
  for (let i = 0; i < 30 && sw.pending() > 0; i++) { sw(0.1); renderer.render(scene); }
  const calls = renderer.calls.filter(c => c.where === 'compile' && (c.m === mA || c.m === mB || c.m === mSafe));
  assert.equal(calls.length, 4, `expected 2 compiles x 2 eligible materials = 4, got ${calls.length}`);
  for (const m of [mA, mB]) { assert.equal(calls.filter(c => c.m === m && c.key.includes('NO_HOLES=')).length, 1, 'whole variant'); assert.equal(calls.filter(c => c.m === m && !c.key.includes('NO_HOLES=')).length, 1, 'hole variant'); }
  assert.equal(calls.filter(c => c.m === mSafe).length, 0, 'NO_BREACH material was passed to compile');
  assert.equal(mSafe.version === undefined ? 0 : mSafe.version, 0, 'NO_BREACH material mutated');
  assert.equal(mSafe.defines?.NO_HOLES, undefined, 'NO_BREACH material got NO_HOLES');
  assert.equal(renderer.matPrograms.get(mA)?.size, 2, 'mA variants');
  assert.equal(renderer.matPrograms.get(mB)?.size, 2, 'mB variants');
  assert.equal([...renderer.matPrograms.get(mSafe).keys()].filter(k => k.includes('NO_HOLES=')).length, 0, 'NO_BREACH mate got a NO_HOLES variant');
  return `calls=${calls.length}`;
});

await check('S3 slow compile does not run the second variant past the budget in the same call', () => {
  H.holes.length = 0;
  const scene = new THREE.Scene(), renderer = new StubRenderer();
  scene.add(mesh(newMat('A'), 'a'));
  const { ctx, sw } = bootWarm(scene, renderer);
  H.holes.length = 0;
  const D = newMat('D'), obj = mesh(D, 'slow'); scene.add(obj);
  sw(0.016);
  renderer.calls.length = 0; renderer.delayMs = 4;
  sw(0.1);
  assert.equal(renderer.calls.filter(c => c.m === D).length, 1, 'first call must stop after one compile');
  assert.ok(D.defines?.NO_HOLES !== undefined, 'material restored to whole after the first variant');
  assert.ok(sw.pending() > 0, 'entry must remain pending for the second variant');
  sw(0.1);
  renderer.delayMs = 0;
  assert.equal(renderer.calls.filter(c => c.m === D).length, 2, 'second variant compiled on a later update');
  assert.ok(D.defines?.NO_HOLES !== undefined, 'material restored to whole after the second variant');
  assert.equal(sw.pending(), 0);
  return '2 compiles over 2 frames';
});

await check('S4 disposed queued materials are pruned from the queue and pending()', () => {
  H.holes.length = 0;
  const scene = new THREE.Scene(), renderer = new StubRenderer();
  scene.add(mesh(newMat('A'), 'a'));
  const { ctx, sw } = bootWarm(scene, renderer);
  const m1 = newMat('m1'), m2 = newMat('m2'); const x1 = mesh(m1, 'x'); scene.add(x1); scene.add(mesh(m2, 'y'));
  sw(0.016);
  assert.ok(sw.pending() >= 2, 'queued');
  const before = sw.pending();
  m1.dispatchEvent({ type: 'dispose' });
  const after = sw.pending();
  assert.equal(after, before - 1, 'disposed material entry still counted');
  scene.remove(x1); renderer.calls.length = 0;
  for (let i = 0; i < 30 && sw.pending() > 0; i++) { sw(0.1); renderer.render(scene); }
  assert.equal(renderer.calls.filter(c => c.m === m1).length, 0, 'disposed material still compiled');
  return `pending ${before}->${after}`;
});

await check('S5 ModelCars.warm keeps its cabin material clones (no dispose, programs survive)', async () => {
  const mc = Object.create(ModelCars.prototype);
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: false });
  const st = { f: { two: false, cab: { lift: { x: 0, y: 0, z: 0, w: 1 }, sight: { x: 0, y: 0, z: 0, w: 1 } } }, group: new THREE.Group() };
  st.group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m));
  mc.pool = { car: [st] }; mc.batches = {}; mc.ctx = { renderer: {}, camera: new THREE.PerspectiveCamera(), scene: new THREE.Scene() };
  let disposed = 0; const orig = THREE.Material.prototype.dispose;
  THREE.Material.prototype.dispose = function () { disposed++; return orig.call(this); };
  try { await mc.warm(); } finally { THREE.Material.prototype.dispose = orig; }
  assert.equal(disposed, 0, `warm disposed ${disposed} cabin clones`);
  assert.ok((mc._warmCabins?.length || 0) > 0, 'cabin clones were not retained');
  const c = mc._warmCabins[0]; assert.ok(c.isMaterial && c.customProgramCacheKey().startsWith('cabin'), 'retained object is a cabin material');
  return `retained=${mc._warmCabins.length}`;
});

await check('S6 graffiti creates/prewarms its 3 materials at add() (lazy geometry only)', async () => {
  const noop = () => {};
  const ctx2d = () => new Proxy({}, { get(t, k) { if (k === 'canvas') return null; if (k === 'measureText') return () => ({ width: 10 }); if (k === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }); if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop: noop }); if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }); return noop; }, set() { return true; } });
  globalThis.document = { createElement() { return { width: 0, height: 0, style: {}, getContext() { return ctx2d(); } }; } };
  globalThis.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 0);
  const g = await import('../layers/graffiti.js');
  const compiled = [], defer = [];
  const renderer = { capabilities: { getMaxAnisotropy: () => 4 }, initTexture: noop, compileAsync: async (grp) => { compiled.push(grp.children.map(c => c.material)); } };
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const ctx = { scene, camera, renderer, uniforms: { uNight: { value: 0 } }, terrain: { floors: new Map() }, tiles: { subs: new Map() }, data: { buildings: [] }, defer: (ms, fn) => { defer.push({ ms, fn }); return Promise.resolve(); }, trackBoot: p => p };
  await g.add(ctx);
  assert.ok(defer.length > 0, 'no boot prewarm scheduled by graffiti.add');
  for (const d of defer) d.fn();
  await new Promise(r => setTimeout(r, 60));
  assert.ok(compiled.length > 0, 'prewarm did not compile the graffiti stand-ins');
  const mats = compiled.flat(); assert.ok(mats.length >= 3, `expected 3 materials, got ${mats.length}`);
  const hasOpen = mats.some(m => (m.customProgramCacheKey?.() || '').startsWith('open')); assert.ok(hasOpen, 'mural material (openable) missing');
  return `materials=${mats.length} openable=${hasOpen}`;
});

const bad = results.filter(r => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} checks passed`);
process.exit(bad.length ? 1 : 0);
