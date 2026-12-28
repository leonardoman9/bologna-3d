// The benchmark, run inside the game (main.js loads it for ?perf=PORT on this computer; see tools/perf.mjs). It goes
// through the scenarios as the game really runs, and posts what it measured: frame intervals, CPU time of every layer and
// of the draw submission, GPU time of every render call (where the browser gives a timer), draw calls, memory.
const q = new URLSearchParams(location.search), PORT = q.get('perf'), b = window.bologna;
const only = q.get('only')?.split(','), SECONDS = +(q.get('secs') || 8), WARM = +(q.get('warm') || 9), label = q.get('label') || '';
const sleep = ms => new Promise(r => setTimeout(r, ms)), post = o => fetch(`http://127.0.0.1:${PORT}/`, { method: 'POST', body: JSON.stringify(o) }).catch(() => {});
const R = b.renderer, gl = R.getContext(), EXT = gl.getExtension('EXT_disjoint_timer_query_webgl2');

// GPU time per render call, named after what it draws
const pending = [], gpu = {}; let timing = false;
if (EXT) {
  const render = R.render.bind(R);
  R.render = (scene, camera) => {
    if (!timing) return render(scene, camera);
    const t = R.getRenderTarget(), name = scene === b.scene ? (t ? 'scene-offscreen' : 'scene') : scene.children[0]?.material?.fragmentShader?.includes('showAO') ? 'final' : t ? `pass-${t.width}x${t.height}` : 'pass';
    const query = gl.createQuery(); gl.beginQuery(EXT.TIME_ELAPSED_EXT, query); render(scene, camera); gl.endQuery(EXT.TIME_ELAPSED_EXT); pending.push([name, query]);
  };
}
function collect() {
  while (pending.length && gl.getQueryParameter(pending[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [name, query] = pending.shift(); if (!gl.getParameter(EXT.GPU_DISJOINT_EXT)) gpu[name] = (gpu[name] || 0) + gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(query); }
}

async function measure(each) {      // each(dt): what the scenario does while being measured (drive along, blow things up)
  for (const k in gpu) delete gpu[k];
  const frames = [], prof = {}; b.prof = prof; timing = !!EXT;
  R.info.autoReset = false; R.info.reset();
  let heapLow = 0, collections = 0, heapGrown = 0, heap = performance.memory?.usedJSHeapSize || 0;
  await new Promise(done => {
    let last = 0, t0 = 0;
    const tick = now => {
      if (!t0) { t0 = now; last = now; requestAnimationFrame(tick); return; }
      const dt = now - last; last = now; frames.push(dt); each?.(dt / 1000); if (EXT) collect();
      const h = performance.memory?.usedJSHeapSize || 0; if (h < heap - 2e6) collections++; else if (h > heap) heapGrown += h - heap; heap = h;
      now - t0 < SECONDS * 1000 ? requestAnimationFrame(tick) : done();
    };
    requestAnimationFrame(tick);
  });
  const calls = R.info.render.calls, tris = R.info.render.triangles; R.info.autoReset = true; b.prof = null; timing = false;
  if (EXT) { await sleep(200); collect(); }
  const n = frames.length, sorted = [...frames].sort((a, c) => a - c), sum = frames.reduce((s, v) => s + v, 0), worst = sorted.slice(Math.floor(n * .99));
  const per = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / n).toFixed(3)]).filter(([, v]) => v >= .02).sort((a, c) => c[1] - a[1]));
  return { frames: n, fps: +(1000 * n / sum).toFixed(1), low1: +(1000 * worst.length / worst.reduce((s, v) => s + v, 0)).toFixed(1), median: +sorted[n >> 1].toFixed(2), p95: +sorted[Math.floor(n * .95)].toFixed(2), max: +sorted[n - 1].toFixed(1),
    over22: frames.filter(v => v > 22.3).length, cpu: per(prof), gpu: EXT ? per(gpu) : null, calls: Math.round(calls / n), tris: Math.round(tris / n), geometries: R.info.memory.geometries, textures: R.info.memory.textures, programs: R.info.programs?.length,
    heapMB: heap ? +(heap / 1048576).toFixed(0) : null, allocKBs: heap ? +(heapGrown / 1024 / (sum / 1000)).toFixed(0) : null, collections };
}

// name: where to stand [x, z, yaw], hour, and what happens there
const route = (x0, z0, x1, z1, speed) => { let d = 0; const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(x1 - x0), -(z1 - z0)); return dt => { d = (d + speed * dt) % L; b.placePlayer(x0 + (x1 - x0) * d / L, z0 + (z1 - z0) * d / L, yaw); }; };
const SCENARIOS = {
  maggiore: { at: [10, 40, 0], hour: 11 },
  verdinotte: { at: [590, -262, -1.072], hour: 22 },
  guida: { at: [-300, -250, -1.57], hour: 17, each: () => route(-300, -250, 420, -300, 17) },
  traffico: { at: [-300, -250, 0], hour: 17.5, before: async () => { const P = b.player, v = [...b.traffic.cars].sort((a, c) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(c.x - P.x, c.z - P.z))[0]; if (v) b.placePlayer(v.x + Math.sin(v.yaw + .5) * 5.5, v.z + Math.cos(v.yaw + .5) * 5.5, v.yaw + .5); await sleep(2500); } },
  pioggia: { at: [314, -510.5, -2.186], hour: 21.5, weather: 'rain' },
  disastro: { at: [590, -262, -1.072], hour: 19.5, before: async () => { const [x, z, yaw] = [590, -262, -1.072], at = (D, S) => [x - Math.sin(yaw) * D + Math.cos(yaw) * S, z - Math.cos(yaw) * D - Math.sin(yaw) * S];
    for (const [D, S] of [[10, -2], [16, 4]]) { const [X, Z] = at(D, S); b.fire?.light({ kind: 'fuel', x: X, z: Z, y: .25, r: 1.2, fuel: 60 }); } await sleep(3000); },
    each: () => { let t = 0, k = 0; return dt => { if ((t += dt) > 1.6) { t = 0; k++; const D = 12 + k % 3 * 3, S = k % 2 ? -4 : 3; b.fire?.blast(590 - Math.sin(-1.072) * D + Math.cos(-1.072) * S, -262 - Math.cos(-1.072) * D - Math.sin(-1.072) * S, { power: 1.3 }); } }; } },
  interno: { at: [10, 40, 0], hour: 13, before: async () => { const v = b.moline?.gelateria || b.moline?.bounty; const F = v?.F, p = F?.world?.(0, -2.5) || F?.at?.(0, -2.5); if (p) { b.placePlayer(p[0], p[1], 0); await sleep(3000); } } },
  giardini: { at: [759, 1294, .83], hour: 11 },
  canale: { at: [-665, -490, .79], hour: 16 },
  nettuno: { at: [-22, -46, .71], hour: 11 },
};

const out = { label, agent: navigator.userAgent, size: [innerWidth, innerHeight], dpr: devicePixelRatio, ratio: R.getPixelRatio(), fine: b.fine, quality: b.quality, density: b.density, gpuTimer: !!EXT, scenarios: {} };
while (!b.farReady || !b.bootDone) await sleep(300);
await sleep(4000);
// experiments, to find what the frame rate hangs on: &fine=0 (without «Elevata»), &res=50 (percent of the screen's pixels)
if (q.get('fine') === '0') b.setFine?.(false);
if (q.get('res')) { R.setPixelRatio(devicePixelRatio * q.get('res') / 100); dispatchEvent(new Event('resize')); }
for (const [name, s] of Object.entries(SCENARIOS)) {
  if (only && !only.includes(name)) continue;
  b.weather?.set?.(s.weather || 'clear'); b.setTime(s.hour); b.placePlayer(...s.at); await sleep(WARM * 1000);
  await s.before?.(); b.setTime(s.hour);
  out.ratio = R.getPixelRatio(); out.fine = b.fine;
  const m = await measure(s.each?.()); m.indoor = !!b.indoor; out.scenarios[name] = m;
  await post({ progress: name, m });
}
await post({ done: out });
