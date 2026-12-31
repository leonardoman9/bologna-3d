// The benchmark, run inside the game (main.js loads it for ?perf=PORT on this computer; see tools/perf.mjs). It goes
// through the scenarios as the game really runs, and posts what it measured: frame intervals (including every long
// block, counted explicitly in over22/over33/over50/over250), CPU time of every layer and of the draw submission, GPU
// time of the frame, draw calls, memory.
//
// GPU timer: only ONE EXT_disjoint_timer_query_webgl2 query per animation frame, started on the first renderer.render
// of the task and closed in a microtask after the last pass of that task. Asking one query per pass (or seconds apart
// without flushing) makes Chrome/ANGLE batch them in one command buffer and report cumulative times, which added up to
// far more than the frame itself; gl.flush isolates the query. A limited pending queue and a disjoint check keep the
// timer honest; when the timer is absent or reports a disjoint event the measurement says null instead of guessing.
//
// If the flight recorder (ctx.perf, active with ?trace or /play/debug/) is running, it is stopped for the measurement
// and started again afterwards: its beginFrame/endFrame owned renderer.info.autoReset and reset draw counters every
// frame, and main.js sends layer times to its prof instead of ctx.prof. Stopping it also removes its own overhead, so
// a run with &trace measures the same as a normal run.
const q = new URLSearchParams(location.search), PORT = q.get('perf'), b = window.bologna;
const only = q.get('only')?.split(','), SECONDS = +(q.get('secs') || 8), WARM = +(q.get('warm') || 9), label = q.get('label') || '';
const sleep = ms => new Promise(r => setTimeout(r, ms)), post = o => fetch(`http://127.0.0.1:${PORT}/`, { method: 'POST', body: JSON.stringify(o) }).catch(() => {});
const R = b.renderer, gl = R.getContext(), EXT = gl.getExtension('EXT_disjoint_timer_query_webgl2');

// One GPU query per frame (all render calls of the frame together), bounded queue, disjoint values discarded.
const pending = []; let timing = false, openQuery = null, gpuMs = 0, gpuFrames = 0, gpuDropped = 0, gpuInvalid = false;
const MAX_PENDING = 8;
const dropQuery = query => { try { gl.deleteQuery(query); } catch {} };
function clearGpu() {
  for (const query of pending.splice(0)) dropQuery(query);
  if (openQuery) { gl.endQuery(EXT.TIME_ELAPSED_EXT); dropQuery(openQuery); openQuery = null; }
  gpuMs = gpuFrames = gpuDropped = 0; gpuInvalid = false;
}
if (EXT) {
  const render = R.render.bind(R);
  R.render = (scene, camera) => {
    if (!timing) return render(scene, camera);
    if (!openQuery) {
      const query = openQuery = gl.createQuery();
      gl.flush();                                         // start the elapsed time at this frame, not with batched older work
      gl.beginQuery(EXT.TIME_ELAPSED_EXT, query);
      queueMicrotask(() => {
        if (openQuery !== query) return;
        openQuery = null;
        gl.endQuery(EXT.TIME_ELAPSED_EXT);
        gl.flush();                                       // submit it now: without this, queries in one buffer add up
        pending.push(query);
        while (pending.length > MAX_PENDING) { dropQuery(pending.shift()); gpuDropped++; }
      });
    }
    return render(scene, camera);
  };
}
function collect() {
  if (!EXT || !pending.length) return;
  if (gl.getParameter(EXT.GPU_DISJOINT_EXT)) {            // timer values cannot be trusted for this measurement
    gpuInvalid = true;
    for (const query of pending.splice(0)) dropQuery(query);
    return;
  }
  while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
    const query = pending.shift();
    const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
    dropQuery(query);
    if (!(ns >= 0) || ns > 2e9) { gpuDropped++; continue; }
    gpuMs += ns / 1e6; gpuFrames++;
  }
}

async function measure(each) {      // each(dt): what the scenario does while being measured (drive along, blow things up)
  const rec = b.perf, recWas = !!rec?.active;
  if (recWas) rec.stop();                               // own autoReset and ctx.perf.prof otherwise win over our profile
  const prevProf = b.prof, prevAuto = R.info.autoReset;
  const frames = [], prof = b.prof = {};
  clearGpu(); timing = false;
  R.info.autoReset = false; R.info.reset();
  let collections = 0, heapGrown = 0, heap = performance.memory?.usedJSHeapSize || 0;
  let over22 = 0, over33 = 0, over50 = 0, over250 = 0, calls = 0, tris = 0;
  try {
    await new Promise(done => {
      let last = 0, t0 = 0;
      const tick = now => {
        if (!t0) { t0 = now; last = now; for (const k in prof) delete prof[k]; R.info.reset(); timing = !!EXT; requestAnimationFrame(tick); return; }
        const dt = now - last; last = now; frames.push(dt);
        if (dt > 22.3) over22++; if (dt > 33.4) over33++; if (dt > 50) over50++; if (dt > 250) over250++;
        each?.(dt / 1000); if (EXT) collect();
        const h = performance.memory?.usedJSHeapSize || 0; if (h < heap - 2e6) collections++; else if (h > heap) heapGrown += h - heap; heap = h;
        now - t0 < SECONDS * 1000 ? requestAnimationFrame(tick) : done();
      };
      requestAnimationFrame(tick);
    });
  } finally {
    calls = R.info.render.calls; tris = R.info.render.triangles;
    timing = false;
    R.info.autoReset = prevAuto; R.info.reset(); b.prof = prevProf;
    if (recWas) rec.start();
    if (EXT) { await sleep(250); collect(); for (const query of pending.splice(0)) { dropQuery(query); gpuDropped++; } }
  }
  const n = frames.length;
  const sorted = [...frames].sort((a, c) => a - c), sum = frames.reduce((s, v) => s + v, 0);
  const at = p => n ? sorted[Math.min(n - 1, Math.floor(n * p))] : 0;
  const worst = sorted.slice(Math.max(0, Math.floor(n * .99)));
  const per = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / Math.max(1, n)).toFixed(3)]).filter(([, v]) => v >= .02).sort((a, c) => c[1] - a[1]));
  const gpu = EXT ? (gpuInvalid || !gpuFrames ? null : { frame: +(gpuMs / gpuFrames).toFixed(2) }) : null;
  return { frames: n, seconds: +(sum / 1000).toFixed(2), fps: +(1000 * n / Math.max(1e-9, sum)).toFixed(1),
    low1: +(1000 * worst.length / Math.max(1e-9, worst.reduce((s, v) => s + v, 0))).toFixed(1),
    median: +at(.5).toFixed(2), p95: +at(.95).toFixed(2), p99: +at(.99).toFixed(2), max: +(n ? sorted[n - 1] : 0).toFixed(1),
    over22, over33, over50, over250, cpu: per(prof), gpu, gpuSamples: gpuFrames, gpuDropped, gpuReliable: !!(gpu && !gpuInvalid),
    calls: Math.round(calls / Math.max(1, n)), tris: Math.round(tris / Math.max(1, n)), geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs?.length,
    heapMB: heap ? +(heap / 1048576).toFixed(0) : null, allocKBs: heap ? +(heapGrown / 1024 / Math.max(1e-9, sum / 1000)).toFixed(0) : null, collections };
}

// name: where to stand [x, z, yaw], hour, and what happens there
const route = (x0, z0, x1, z1, speed) => { let d = 0; const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(x1 - x0), -(z1 - z0)); return dt => { d = (d + speed * dt) % L; b.placePlayer(x0 + (x1 - x0) * d / L, z0 + (z1 - z0) * d / L, yaw); }; };
// At the wheel of a car taken from the traffic, with the keys a player presses: it follows the line between two points at
// `speed` m/s, and is put back on it when it ends up stuck or off the road (`resets`, reported: a lot of them spoil a run).
function drive(x0, z0, x1, z1, speed, blasts) {
  const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, way = Math.atan2(-ux, -uz), held = new Set();
  const press = (code, on) => { if (held.has(code) === on) return; on ? held.add(code) : held.delete(code); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, key: code === 'Space' ? ' ' : code.slice(3).toLowerCase(), bubbles: true })); };
  const place = (v, d) => { v.x = x0 + ux * d; v.z = z0 + uz * d; v.yaw = way; v.vx = v.vz = v.r = v.u = 0; };
  let v = null, resets = 0, metres = 0;
  return {
    before: async () => {
      const D = b.traffic.driving, P = b.player; resets = metres = 0;
      v = [...b.traffic.cars].filter(c => !c.t.two && !c.burnt && c.hl < 2.6).sort((a, c) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(c.x - P.x, c.z - P.z))[0];
      if (!v) throw new Error('perf: nessuna auto da guidare');
      place(v, 8); D.enter(v);
      for (let i = 0; i < 100 && D.board.active; i++) { D.board.skip(); await sleep(100); }
      place(v, 8); await sleep(1500);
    },
    each: () => { let slow = 0, t = 0; return dt => {
      const D = b.traffic.driving; if (D.v !== v) return;
      metres += Math.hypot(v.vx, v.vz) * dt;
      const d = (v.x - x0) * ux + (v.z - z0) * uz, side = (v.x - x0) * -uz + (v.z - z0) * ux, sp = Math.hypot(v.vx, v.vz);
      slow = sp < 1.5 ? slow + dt : 0;
      if (slow > 2 || Math.abs(side) > 7 || d > L - 30) { resets++; slow = 0; place(v, d > L - 30 ? 8 : Math.max(8, d + 6)); }
      // aim at a point of the line 14 m ahead
      const k = Math.min(L, d + 14), turn = Math.atan2(Math.sin(Math.atan2(-(x0 + ux * k - v.x), -(z0 + uz * k - v.z)) - v.yaw), Math.cos(Math.atan2(-(x0 + ux * k - v.x), -(z0 + uz * k - v.z)) - v.yaw));
      press('KeyA', turn > .06); press('KeyD', turn < -.06); press('KeyW', sp < speed);
      if (blasts && (t += dt) > 1.5) { t = 0; b.fire?.blast(v.x - Math.sin(v.yaw) * 30, v.z - Math.cos(v.yaw) * 30, { power: 1.3 }); }
    }; },
    after: () => { for (const c of [...held]) press(c, false); b.traffic.driving.leave(); return { resets, metres: Math.round(metres) }; },
  };
}
const SCENARIOS = {
  maggiore: { at: [10, 40, 0], hour: 11 },
  // a real drive up via Indipendenza while things blow up ahead: the hardest moment of a real session
  guidasparo: { at: [-37, -120, -.21], hour: 11, ...drive(-37, -120, 139, -950, 12, true) },
  verdinotte: { at: [590, -262, -1.072], hour: 22 },
  molinesera: { at: [345,-487,-2.11], hour:22 },
  mira: {at:[10,40,0],hour:11,before:async()=>{b.weapons.select('magnum'); await sleep(900); R.domElement.dispatchEvent(new MouseEvent('mousedown',{button:2,buttons:2,bubbles:true}));}},
  spari: {at:[10,40,0],hour:11,before:async()=>{b.weapons.select('magnum'); await sleep(900);},each:()=>{let t=0;return dt=>{if((t+=dt)>.65){t=0;if(!b.weapons.fire())b.weapons.reload();}};}},
  razzi: {at:[10,40,0],hour:11,before:async()=>{b.weapons.select('bazooka'); await sleep(900);},each:()=>{let t=0;return dt=>{if((t+=dt)>1.5){t=0;b.weapons.fire();}};}},
  guida: { at: [-300, -250, -1.57], hour: 17, each: () => route(-300, -250, 420, -300, 17) },
  // the places of the author's own session of 30/12: the corner of Ugo Bassi on foot, the drive up via Indipendenza, the station
  indipendenza: { at: [-52, -143, -1.57], hour: 11 },
  indiguida: { at: [-37, -120, -.21], hour: 11, ...drive(-37, -120, 139, -950, 12) },
  // the same drive at night, dry and in the rain, and explosions at night: what the moving lights cost
  guidanotte: { at: [-37, -120, -.21], hour: 22, ...drive(-37, -120, 139, -950, 12) },
  guidapioggia: { at: [-37, -120, -.21], hour: 22, weather: 'rain', ...drive(-37, -120, 139, -950, 12) },
  scoppinotte: {at:[10,40,0],hour:22,each:()=>{let t=0,k=0;return dt=>{if((t+=dt)>1.3){t=0;const z=-40-(k++%3)*8;b.fire?.blast(10,z,{power:1.3});}};}},
  stazione: { at: [-12, -1364, 0], hour: 11 },
  traffico: { at: [-300, -250, 0], hour: 17.5, before: async () => { const P = b.player, v = [...b.traffic.cars].sort((a, c) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(c.x - P.x, c.z - P.z))[0]; if (v) b.placePlayer(v.x + Math.sin(v.yaw + .5) * 5.5, v.z + Math.cos(v.yaw + .5) * 5.5, v.yaw + .5); await sleep(2500); } },
  pioggia: { at: [314, -510.5, -2.186], hour: 21.5, weather: 'rain' },
  follascoppio: {at:[10,40,0],hour:11,each:()=>{let t=0,k=0;return dt=>{if((t+=dt)>1.3){t=0;const z=-40-(k++%3)*8;b.fire?.blast(10,z,{power:1.3});}};}},
  disastro: { at: [590, -262, -1.072], hour: 19.5, before: async () => { const [x, z, yaw] = [590, -262, -1.072], at = (D, S) => [x - Math.sin(yaw) * D + Math.cos(yaw) * S, z - Math.cos(yaw) * D - Math.sin(yaw) * S];
    for (const [D, S] of [[10, -2], [16, 4]]) { const [X, Z] = at(D, S); b.fire?.light({ kind: 'fuel', x: X, z: Z, y: .25, r: 1.2, fuel: 60 }); } await sleep(3000); },
    each: () => { let t = 0, k = 0; return dt => { if ((t += dt) > 1.6) { t = 0; k++; const D = 12 + k % 3 * 3, S = k % 2 ? -4 : 3; b.fire?.blast(590 - Math.sin(-1.072) * D + Math.cos(-1.072) * S, -262 - Math.cos(-1.072) * D - Math.sin(-1.072) * S, { power: 1.3 }); } }; } },
  interno: { at: [10, 40, 0], hour: 13, before: async () => { const v = b.moline?.gelateria || b.moline?.bounty; const F = v?.F, p = F?.world?.(0, -2.5) || F?.at?.(0, -2.5); if (p) { b.placePlayer(p[0], p[1], 0); await sleep(3000); } } },
  giardini: { at: [759, 1294, .83], hour: 11 },
  canale: { at: [-665, -490, .79], hour: 16 },
  nettuno: { at: [-22, -46, .71], hour: 11 },
};

const out = { label, agent: navigator.userAgent, size: [innerWidth, innerHeight], dpr: devicePixelRatio, ratio: R.getPixelRatio(), fine: b.fine, quality: b.quality, density: b.density, trafficDensity: b.trafficDensity, gpuTimer: !!EXT, scenarios: {} };
while (!b.farReady || b.bootDone === false) await sleep(300);      // (old builds have no bootDone)
await sleep(4000);
// experiments, to find what the frame rate hangs on: &fine=0 (without «Elevata»), &res=50 (percent of the screen's pixels)
if (q.get('fine') === '0') b.setFine?.(false);
if (q.get('rows')) { R.setPixelRatio((+q.get('rows') + .5) / innerHeight); dispatchEvent(new Event('resize')); R.setPixelRatio((+q.get('rows') + .5) / innerHeight); }
if (q.get('res')) { R.setPixelRatio(devicePixelRatio * q.get('res') / 100); dispatchEvent(new Event('resize')); }
if (q.get('density') !== null) { const d = Math.max(0, Math.min(3, Math.round(+q.get('density')))); if (Number.isFinite(d)) { b.density = d; try { localStorage.setItem('bologna-density', String(d)); } catch {} } }
if (q.get('traffic') !== null) { const d = Math.max(0, Math.min(3, Math.round(+q.get('traffic')))); if (Number.isFinite(d)) { b.trafficDensity = d; try { localStorage.setItem('bologna-traffic', String(d)); } catch {} } }
for (const [name, s] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(name)) continue;
  b.weather?.set?.(s.weather || 'clear'); b.setTime(s.hour); b.placePlayer(...s.at); await sleep(WARM * 1000);
  await s.before?.(); b.setTime(s.hour);
  out.ratio = R.getPixelRatio(); out.fine = b.fine; out.density = b.density; out.trafficDensity = b.trafficDensity; out.quality = b.quality;
  const m = await measure(s.each?.()); m.light = b.people?.lightStats ? {...b.people.lightStats} : null; m.indoor = !!b.indoor; m.dyn = b.dynRes ? +b.dynRes.scale.toFixed(3) : null; Object.assign(m, s.after?.()); out.scenarios[name] = m;
  await post({ progress: name, m });
  if (name === "mira" || name === "spari" || name === "razzi") { dispatchEvent(new MouseEvent("mouseup",{button:2})); b.weapons.select("hands"); }
}
await post({ done: out });
