import './lib/canvas-safe.js';
import { devTag } from './lib/dev-tag.js';
import { blackbox } from './lib/blackbox.js';
import { createCurated } from './lib/breach-curated.js';
import { MODE } from './lib/game-mode.js';
import * as THREE from 'three';
import { Geo } from './lib/geo.js';
import { Tiles } from './lib/tiles.js';
import { loadTerrain } from './lib/terrain.js';
import { Movers, Bus } from './lib/shared.js';
import { cacheUniforms } from './lib/gl-cache.js';
import { sleepHidden } from './lib/matrix-sleep.js';
import { farCull } from './lib/far-cull.js';
import { occlusion } from './lib/occlusion-query.js';
import { frameBudget } from './lib/frame-budget.js';
import { breachSwitch } from './lib/breach-switch.js';
import { onAirCard } from './lib/on-air.js';
import { texRelease } from './lib/tex-release.js';
import { createPerfRecorder } from './lib/perf-recorder.js';
import { createLayerGuard } from './lib/layer-guard.js';

const $ = id => document.getElementById(id);
const progress = (f, msg) => { $('bar').style.width = `${f * 100}%`; $('loadmsg').textContent = msg; };
const paint = () => new Promise(r => setTimeout(r, 0));

// Order matters: later layers use what earlier ones registered on ctx.
const LAYERS = [
  ['sky', 'Raising the sun'], ['streets', 'Paving the streets'], ['buildings', 'Raising the buildings'],
  ['landmarks', 'Leaning the towers'], ['terrain', 'Raising the hills', 1], ['bridge', 'Crossing the rails', 1], ['shoah', 'Remembering', 1], ['stazione', 'Opening the station', 1], ['stazione-plessi', 'Raising the signal towers', 1], ['piazzale', 'Paving the station square', 1], ['stazione-passaggio', 'Opening the court behind the square', 1], ['autostazione', 'Opening the coach station', 1], ['galleria', 'Opening Galleria Accursio', 1], ['labas', 'Opening Làbas', 1], ['binari', 'Laying the platforms', 1], ['stalingrado', 'Raising the Stalingrado bridge', 1], ['galliera', 'Laying the floor of Porta Galliera', 1], ['treni', 'Calling the trains in', 1], ['montagnola', 'Climbing the Montagnola', 1], ['trees', 'Planting the trees'], ['grass', 'Sowing the lawns', 1], ['fountain', 'Turning on the fountain', 1], ['signs', 'Hanging the street signs'], ['vie', 'Painting the shop signs', 1], ['brenta', 'Opening the city', 1],
  ['calzolari', '', 1],
  ['controls', 'Opening the city'], ['stream', 'Opening the city'], ['carry', 'Rolling up the sleeves', 1],
  // living city: each of these may be missing; a failure here never stops the map
  ['mend', 'Tidying up', 1], ['physics', 'Giving things weight', 1], ['streetlife', 'Setting out the benches', 1], ['caffe', 'Laying the café tables', 1], ['buskers', 'Tuning the instruments', 1], ['people', 'Waking people up', 1], ['traffic', 'Starting the engines', 1], ['transit', 'Calling the buses', 1], ['spawner', 'Opening the garage', 1], ['loose', 'Leaving things where they fall', 1], ['effects', 'Lighting the lamps', 1], ['navigation', 'Finding the way', 1], ['tobacco', 'Opening the tobacconists', 1], ['food', 'Setting the tables', 1], ['nightlife', 'Waking up the night', 1], ['scuderia', 'Opening La Scuderia', 1], ['graffiti', 'Painting the university walls', 1], ['freud', 'Opening Bar Freud', 1], ['giannino', 'Churning the gelato', 1], ['unibostore', 'Opening the university store', 1], ['unione', 'Opening the study rooms', 1], ['paleotti', 'Opening Palazzo Paleotti', 1], ['bigiavi', 'Opening the Bigiavi library', 1], ['maurizio', 'Opening Bar Maurizio', 1], ['moline', 'Painting Via delle Moline', 1], ['quadrilatero', 'Painting the Quadrilatero', 1], ['quadrilatero-locali', 'Opening the doors of the Quadrilatero', 1], ['quadrilatero-locali2', 'Opening more doors (Ranocchi, Pescherie)', 1], ['quadrilatero-locali3', 'Opening more doors (Orefici, Clavature)', 1], ['quadrilatero-vita', 'Filling the Quadrilatero with life', 1], ['moline-locali', 'Opening the doors of Via delle Moline', 1], ['potatato', 'Frying the potatoes', 1], ['pizzamafia', 'Firing the pizza oven', 1], ['missions', 'Handing out the errands', 1], ['studentlife', 'Filling the university streets', 1], ['rave', 'Plugging in the speakers', 1], ['natale', 'Setting up the Christmas market', 1], ['sanpetronio', 'Opening San Petronio', 1], ['modernissimo', 'Raising the curtain', 1], ['portaeuropa', 'Raising Porta Europa', 1], ['destruction', 'Preparing physical damage', 1], ['breach', 'Checking the masonry', 1], ['felling', 'Rooting the trees', 1], ['colonne', 'Propping up the porticoes', 1], ['fire', 'Checking the extinguishers', 1], ['audio', 'Listening to the city', 1], ['church-bells', 'Winding the church clocks', 1], ['bikeshare', 'Setting out the RideBolo bikes', 1], ['phone', 'Switching on the phone', 1], ['poimenu', 'Marking the points of interest', 1], ['maplabels', 'Labelling the map', 1], ['streetnow', 'Reading the street sign', 1], ['minimap', 'Drawing the minimap', 1], ['weather', 'Watching the sky', 1], ['salaborsa', 'Opening the library', 1], ['sit', 'Pulling up a chair', 1], ['asinelli', 'Climbing the Asinelli', 1], ['towers', 'Testing the foundations', 1], ['weapons', 'Loading the bazooka', 1], ['firstperson', 'Looking down at oneself', 1], ['pigeons', 'Releasing the pigeons', 1],
];

// ?zona=stazione (for whoever works on one place): only what that place needs, no far city, the player put there. Loads
// faster. The whole game is what is tested before publishing
const ZONES = {
  stazione: { at: [28.3, -1321.8, -.184], reach: 220, layers: 'sky streets buildings landmarks terrain bridge shoah stazione stazione-plessi piazzale stazione-passaggio autostazione binari stalingrado galliera treni trees signs controls stream carry mend physics streetlife people traffic transit spawner loose effects navigation destruction breach felling colonne fire audio phone poimenu maplabels streetnow minimap weather sit weapons firstperson' },
};

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, stencil: true, powerPreference: 'high-performance' });
  const touch = matchMedia('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));
  cacheUniforms(renderer.getContext());
  // asking the driver for each new program's log stalls the frame that first draws it: only when looking for a fault
  renderer.debug.checkShaderErrors = location.search.includes('debug');
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  // Near things first, so that what they hide is never shaded (three's own order goes by material: most of a street was
  // painted two or three times over). Same picture; renderOrder still comes first for whatever has to be drawn in turn.
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);

  const scene = new THREE.Scene();
  sleepHidden(scene);      // switched-off things do not recompute their matrices every frame
  const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 20000);

  progress(0.05, 'Loading the map…');
  let ctx = null;                            // ctx.sift lets a layer take out map buildings it draws better itself
  const json = async n => { const r = await fetch(`data/${n}.json`); if (!r.ok) throw new Error(`data/${n}.json: ${r.status}`); const d = await r.json(); return ctx?.sift ? ctx.sift(n, d) : d; };
  const [city, land, roads, landmarks] = await Promise.all(['city', 'land', 'roads', 'landmarks'].map(json));

  ctx = {
    THREE, scene, camera, renderer, json, touch, city, data: { land, roads, buildings: landmarks }, geo: new Geo(),
    uniforms: { uNight: { value: 0 }, uHour: { value: 9.5 } },     // 0 = day, 1 = night; shared by the facade shader
    detail: [],                              // layer builders that fill a 500 m tile with full detail
    far: [],                                 // layer builders for the simplified version of a tile
    focus: new THREE.Vector3(), mode: 'walk',
    movers: new Movers(), bus: new Bus(), quality: touch ? 0 : 2,       // 0 phone, 1 slow computer, 2 normal
    density: 3,                              // people density: 0 bassa, 1 media, 2 alta, 3 elevata (Impostazioni); starts at the highest
    trafficDensity: 3,                       // traffic density (separate menu setting); starts at the highest
    player: { x: 0, z: 0, yaw: 0, lift: 0, speed: 0 }, driver: null, actions: [],
    zone: MODE.tools ? ZONES[new URLSearchParams(location.search).get('zona')] || null : null,
  };
  ctx.perf = createPerfRecorder(ctx);      // flight recorder: on by itself in debug or with ?trace
  let frameNo = 0;
  const errorLog = new Map();
  // Structured, aggregated fault report shared by the guard and by layers that isolate one work item.
  // Nothing is allocated unless an error is actually caught; with the recorder off only the console line remains.
  function reportLayerError(layer, phase, err, info) {
    const e = err && typeof err === 'object' ? err : null;
    const meta = typeof info === 'function' ? info() : (info || null);
    if (ctx.perf?.recordLayerError) {
      const P = ctx.player || {};
      const store = ctx.breach?.store || ctx.damageStore;
      let pending = meta?.pending;
      if (pending === undefined && typeof store?.pending === 'function') { try { pending = store.pending(); } catch { /* optional */ } }
      try {
        ctx.perf.recordLayerError({
          layer: meta?.layer || layer, phase: meta?.phase || phase || 'update',
          error: e || { message: String(err) }, message: meta?.message, stack: meta?.stack,
          x: meta?.x ?? P.x, y: meta?.y ?? P.lift ?? P.floor ?? 0, z: meta?.z ?? P.z,
          surfaceId: meta?.surfaceId ?? e?.surfaceId, revision: meta?.revision ?? e?.revision, pending,
        });
      } catch { /* the recorder must never break the frame */ }
    }
    const message = e?.message != null ? e.message : String(err);
    const key = `${meta?.layer || layer}|${meta?.phase || phase || ''}|${message}|${meta?.surfaceId ?? e?.surfaceId ?? ''}`;
    const n = (errorLog.get(key) || 0) + 1;
    errorLog.set(key, n);
    if (n === 1 || n === 2 || (n & (n - 1)) === 0) {
      try { console.error('layer', meta?.layer || layer, meta?.phase || phase || '', err); } catch { /* console may be missing */ }
    }
  }
  ctx.reportLayerError = reportLayerError;
  ctx.geo.add(landmarks);
  // Must come before the layers: it teaches every shader the height of the ground. Without it the city is simply flat.
  await loadTerrain(ctx).catch(e => console.warn('terrain skipped:', e.message));
  ctx.tiles = new Tiles(ctx);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 75 : 62;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  const updates = [], layerGuards = ctx.layerGuards = Object.create(null);
  const guard = (name, f) => {
    let prof = null, t0 = 0;
    const g = createLayerGuard(name, f, {
      maxConsecutive: 6,
      frame: () => frameNo,
      begin: () => { prof = ctx.perf?.prof || ctx.prof || null; t0 = prof ? performance.now() : 0; },
      end: () => { if (prof && t0) { prof[name] = (prof[name] || 0) + performance.now() - t0; } prof = null; },
      onError: (e, state) => {
        if (state.disabled && state.consecutiveErrors === 6) {
          try { console.error('layer', name, 'disabled after', state.consecutiveErrors, 'consecutive errors'); } catch { /* optional */ }
        }
        reportLayerError(name, 'update', e, null);
      },
    });
    layerGuards[name] = g.state;
    return g;
  };
  // The big map is a paused city: what lives or can be moved stands still and is out of sight while it is open
  const LIVE = new Set(['streetlife', 'caffe', 'buskers', 'people', 'traffic', 'transit', 'loose', 'physics', 'effects', 'nightlife', 'studentlife', 'rave', 'fire', 'bikeshare', 'audio', 'carry', 'firstperson', 'pigeons', 'felling', 'colonne', 'breach', 'destruction']);
  const live = new Set(), hidden = new Set();
  let sky = null;      // the one thing that still answers while the game is paused: the menu's time slider
  const note = from => { for (let k = from; k < scene.children.length; k++) live.add(scene.children[k]); };      // what a live layer adds to the scene
  const wanted = ctx.zone ? LAYERS.filter(l => ctx.zone.layers.split(' ').includes(l[0])) : LAYERS;
  // Boot in two phases. Before the curtain: only what gives a valid first view at the start and what builds the detailed
  // and far tiles (streets, buildings, trees, signs). The rest is added after the first frame, one layer at a time in
  // the original order (later layers use what earlier ones registered on ctx), in small slices so the city keeps moving.
  const FIRST = new Set(['sky', 'streets', 'buildings', 'landmarks', 'terrain', 'trees', 'signs', 'controls', 'stream']);
  const BOOT_SLICE = 7;      // ms of late layers per frame
  const done = new Set(), queue = [];
  let resolveBoot, bootPhase = 'loading', bootBusy = false;
  ctx.bootDone = false; ctx.bootPending = 0; ctx.boot = new Promise(r => { resolveBoot = r; });
  // Deferred warm-ups (timers in layers and lib/prewarm.js) register here: boot is not done until the queue is empty
  // and every tracked promise has settled, so their work does not leak into play and benchmarks.
  const maybeFinishBoot = () => {
    if (ctx.bootDone || bootPhase === 'loading' || bootBusy || queue.length || ctx.bootPending > 0 || (typeof ctx.shadersPending === 'function' && ctx.shadersPending() > 0)) return;
    ctx.bootDone = true; resolveBoot?.(ctx);
  };
  ctx.trackBoot = promise => {
    ctx.bootPending++;
    const p = Promise.resolve(promise);
    const end = () => { ctx.bootPending = Math.max(0, ctx.bootPending - 1); maybeFinishBoot(); };
    p.then(end, end);
    return p;
  };
  ctx.defer = (ms, fn) => ctx.trackBoot(new Promise(resolve => {
    setTimeout(() => {
      try { resolve(typeof fn === 'function' ? fn() : undefined); }
      catch (e) { console.warn('deferred task skipped:', e?.message || e); resolve(); }
    }, Math.max(0, ms || 0));
  }));
  ctx.streamBudget = frameBudget();
  ctx.curated = createCurated(ctx);      // what hand-made layers draw breaks by rule (lib/breach-curated.js)
  const addLayer = async (name, optional, late = false) => {
    if (done.has(name)) return;
    done.add(name);
    const began = performance.now();
    try {
      const mod = await import(`./layers/${name}.js`), before = scene.children.length, update = await mod.add(ctx), alive = LIVE.has(name);
      if (alive) note(before);
      ctx.curated.note(name, scene.children.slice(before));
      if (name === 'sky') sky = update;
      if (name === 'controls' && ctx.zone) ctx.placePlayer(...ctx.zone.at);
      // what a layer adds later (places built as one comes near) breaks by the same rule
      const noted = (dt, t) => { const n = scene.children.length; update(dt, t); if (scene.children.length > n) ctx.curated.note(name, scene.children.slice(n)); };
      if (update) updates.push(guard(name, alive ? (dt, t) => { if (ctx.mode === 'fly') return; const n = scene.children.length; noted(dt, t); note(n); }
        : name === 'sky' ? (dt, t) => update(ctx.mode === 'fly' ? 0 : dt, t) : noted));      // the clock stops too
    }
    catch (e) {
      if (optional) console.warn(`layer ${name} skipped:`, e.message);
      else if (late) console.error('layer', name, e);
      else throw e;
    }
    (ctx.loadTimes ||= {})[name] = Math.round(performance.now() - began);
  };
  if (ctx.zone) {
    // ?zona=: only what that place needs, all before the curtain (as before)
    for (let i = 0; i < wanted.length; i++) {
      const [name, msg, optional] = wanted[i];
      if (msg) progress(0.2 + 0.75 * i / wanted.length, msg + '…'); else $('bar').style.width = `${(0.2 + 0.75 * i / wanted.length) * 100}%`; await paint();
      await addLayer(name, optional);
    }
    bootPhase = 'ready';
    maybeFinishBoot();
  } else {
    const first = wanted.filter(l => FIRST.has(l[0]));
    for (let i = 0; i < first.length; i++) {
      const [name, msg, optional] = first[i];
      progress(0.15 + 0.4 * i / first.length, (msg || 'Loading the map') + '…'); await paint();
      await addLayer(name, optional);
    }
    for (const l of wanted) if (!done.has(l[0])) queue.push(l);
    bootPhase = 'ready';
  }
  progress(1, 'Ready');
  const bootOne = async t0 => {
    bootBusy = true;
    try {
      while (queue.length && performance.now() - t0 < BOOT_SLICE) {
        const [name, , optional] = queue.shift();
        await addLayer(name, optional, true);
      }
    } finally { bootBusy = false; maybeFinishBoot(); }
  };
  const pump = () => {
    if (bootBusy) return;
    if (!queue.length) { maybeFinishBoot(); return; }
    bootOne(performance.now());
  };
  maybeFinishBoot();
  const cull = guard('far-cull', farCull(ctx)), release = guard('tex-release', texRelease(ctx));
  ctx.occlusion = occlusion(ctx);      // ?occlusione=no to switch off
  const holeTest = breachSwitch(ctx), breaches = guard('breach-switch', holeTest); ctx.shadersPending = holeTest.pending;

  const perf = ctx.perf;
  let last = performance.now(), fpsAcc = 0, fpsFrames = 0; ctx.fps = 0;      // measured every half second (shown in debug)
  renderer.setAnimationLoop(now => {
    frameNo++;
    const step = (now - last) / 1000, dt = Math.min(step, 0.1); last = now;
    if (step > 0 && step < .25) { fpsAcc += step; fpsFrames++; if (fpsAcc >= .5) { ctx.fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; } }
    else if (step >= .25) { fpsAcc = 0; fpsFrames = 0; }
    perf.beginFrame();
    if (ctx.mode !== 'fly' && hidden.size) { for (const o of hidden) o.visible = true; hidden.clear(); }
    // stopped with the menu (paused) or with the wheel of radios (frozen): the picture stays as it is
    if (!ctx.frozen && !ctx.paused) {
      ctx.streamBudget.frame();
      for (const u of updates) {
        u(dt, now / 1000);
        if (ctx.paused) break;      // a tutorial can open from inside a layer update
      }
      ctx.near?.update?.(dt);      // the moving lights, once everything has moved
    } else if (ctx.paused) sky?.(0, now / 1000);
    if (ctx.mode === 'fly') { for (const o of live) if (o.visible) { o.visible = false; hidden.add(o); } }
    // Layers think in flat coordinates; only while drawing are the camera and the sun raised to the real ground
    ctx.shot?.before();      // the close-up of a conversation replaces the player's view (lib/talk.js)
    if (perf.active) {
      let t0 = performance.now(); cull(); perf.prof._cull = performance.now() - t0;
      t0 = performance.now(); release(dt); perf.prof._texRelease = performance.now() - t0;
      t0 = performance.now(); breaches(dt); perf.prof._breach = performance.now() - t0;
    } else { cull(); release(dt); breaches(dt); }
    const dp = ctx.perf?.prof || ctx.prof;
    const drawing = dp ? performance.now() : 0;
    ctx.terrain?.before(ctx);
    try { ctx.render ? ctx.render() : ctx.drawScene ? ctx.drawScene() : renderer.render(scene, camera); }
    finally { ctx.terrain?.after(ctx); ctx.shot?.after(); }
    if (drawing) { const p = ctx.perf?.prof || ctx.prof; if (p) p._render = (p._render || 0) + performance.now() - drawing; }      // CPU side of the draw calls
    perf.endFrame(step * 1000, { now });
    pump();      // late layers, after the frame is drawn: never before the first view
  });
  $('loading').classList.add('done');
  ctx.loaded?.();
  devTag(ctx);
  blackbox(ctx);
  import('./lib/gamepad.js').then(m => m.initPad(ctx)).catch(e => console.error('gamepad', e));      // optional: the game goes on without it
  setTimeout(() => $('loading').remove(), 700);
  onAirCard(ctx);
  window.bologna = ctx;                      // handy for testing in the console
  // ?perf=PORT: the benchmark of tools/perf.mjs, in whatever browser opens the address
  if (location.hostname === '127.0.0.1' && /[?&]perf=\d/.test(location.search)) import('./tools/perf-page.js').catch(e => console.error(e));
}

start().catch(err => {
  console.error(err);
  $('loading').classList.add('failed');
  $('loadmsg').textContent = location.protocol === 'file:'
    ? 'This page must be opened through a local server. Double-click start.command in the project folder.'
    : `The map could not be loaded (${err.message}). Reload the page to try again; it needs a browser with WebGL.`;
});
