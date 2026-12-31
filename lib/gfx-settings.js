// Central graphics settings: the preset matrix, the manual options and the adaptive view distance.
// Saved in localStorage under 'bologna-gfx' (migrating the old 'bologna-quality' and 'bologna-cinematic' keys).
// The pure parts (matrix, migration, adaptive factor, fog, radii) have no DOM or three.js and can be tried with node.
export const STORAGE_KEY = 'bologna-gfx', SCHEMA = 1;
export const PRESET_IDS = ['bassa', 'media', 'alta', 'elevata'];
export const PRESET_LABELS = { bassa: 'Bassa', media: 'Media', alta: 'Alta', elevata: 'Elevata', custom: 'Personalizzato' };
export const DEFAULT_PRESET = 'elevata', DEFAULT_PRESET_TOUCH = 'bassa';

// One row per preset; see README.md («Impostazioni → Grafica») for the same matrix in words.
//   quality     layers' own LOD/count tables (0 phone .. 2 normal)
//   ao          post pass: half-res ambient occlusion, soft glow, contrast/vignette (also needed by FSR upscale)
//   reflections sky cubemap on window glass, car paint and chrome
//   cinematic   ACES tone mapping + lib/grade.js colour grade (only works with ao)
//   pbr         photographic surfaces on walls, roofs and streets (textures/pbr)
//   detail      close facade cells: sills, shutters, rafters
//   shadows     0 off, 1 city map, 2 city map + 48 m near map
//   lights      moving lights that light walls and people (lib/near-lights.js): 0 none, 1 eight, 2 sixteen, 3 twenty-eight; from 2 with shadows
//   vegetation  0 little (20 m leaves, no grass), 1 medium (80 m, 14 m grass), 2 full (130 m, 24 m grass)
//   particles   rain/snow/splash density: 0 40%, 1 70%, 2 100%
//   wet         wet surfaces: 0 darker and mirroring the sky, 12 lamp streaks; 1 puddles, 32 streaks; 2 also rings, 96 streaks
//   clouds      0 512 px every 4th frame, 1 512 px every 3rd, 2 1024 px every 2nd
//   viewDistance maximum detail radius in open/high view, metres (200/330/450/600)
//   fog         0 light, 1 normal (covers the tile cut), 2 dense
export const PRESETS = {
  bassa:   { quality: 0, ao: false, reflections: false, cinematic: false, pbr: false, detail: false, shadows: 0, lights: 0, vegetation: 0, particles: 0, wet: 0, clouds: 0, viewDistance: 200, fog: 1 },
  media:   { quality: 1, ao: false, reflections: false, cinematic: false, pbr: false, detail: false, shadows: 1, lights: 1, vegetation: 1, particles: 1, wet: 1, clouds: 1, viewDistance: 330, fog: 1 },
  alta:    { quality: 2, ao: true,  reflections: false, cinematic: false, pbr: true,  detail: true,  shadows: 1, lights: 2, vegetation: 2, particles: 1, wet: 2, clouds: 2, viewDistance: 450, fog: 1 },
  elevata: { quality: 2, ao: true,  reflections: true,  cinematic: true,  pbr: true,  detail: true,  shadows: 2, lights: 3, vegetation: 2, particles: 2, wet: 2, clouds: 2, viewDistance: 600, fog: 1 },
};
export const VIEW_DISTANCES = [200, 330, 450, 600];

// The manual options shown in Impostazioni → Grafica (quality and the rest of the presets stay in the matrix).
export const OPTIONS = [
  { key: 'ao', label: 'Occlusione ambientale e glow', title: 'Ombre di contatto morbide, alone luminoso e finitura dell’immagine; serve anche per Nitida veloce e Bologna Cinematic', type: 'bool', values: [{ v: true, label: 'On' }, { v: false, label: 'Off' }] },
  { key: 'reflections', label: 'Riflessi', title: 'Riflessi del cielo su vetri, carrozzerie e metalli (mappa cubica dello sky)', type: 'bool', values: [{ v: true, label: 'On' }, { v: false, label: 'Off' }] },
  { key: 'cinematic', label: 'Bologna Cinematic', title: 'Colore da film: ACES e graduazione; accende da solo l’occlusione ambientale se spenta', type: 'bool', values: [{ v: true, label: 'On' }, { v: false, label: 'Off' }] },
  { key: 'pbr', label: 'Superfici PBR', title: 'Grana e rilievo fotografici su intonaci, mattoni, tetti e strade (textures/pbr)', type: 'bool', values: [{ v: true, label: 'On' }, { v: false, label: 'Off' }] },
  { key: 'detail', label: 'Dettagli facciate', title: 'Davanzali, persiane e travi delle facciate più vicine', type: 'bool', values: [{ v: true, label: 'On' }, { v: false, label: 'Off' }] },
  { key: 'shadows', label: 'Ombre', title: 'Spente: nessuna ombra; Normali: mappa della città; Dettagliate: anche la mappa ravvicinata di 48 m', type: 'int', values: [{ v: 0, label: 'Spente' }, { v: 1, label: 'Normali' }, { v: 2, label: 'Dettagliate' }] },
  { key: 'lights', label: 'Luci dinamiche', title: 'Fari, freni, esplosioni e incendi che illuminano muri, strada e persone; da Normali in su i fari fanno ombra', type: 'int', values: [{ v: 0, label: 'Spente' }, { v: 1, label: 'Poche' }, { v: 2, label: 'Normali' }, { v: 3, label: 'Tutte' }] },
  { key: 'vegetation', label: 'Vegetazione ed erba', title: 'Alberi con foglie vicine e prato: Poca (20 m, niente erba), Media (80 m, erba 14 m), Piena (130 m, erba 24 m)', type: 'int', values: [{ v: 0, label: 'Poca' }, { v: 1, label: 'Media' }, { v: 2, label: 'Piena' }] },
  { key: 'particles', label: 'Pioggia e neve', title: 'Densità di gocce, fiocchi e schizzi', type: 'int', values: [{ v: 0, label: 'Poche' }, { v: 1, label: 'Medie' }, { v: 2, label: 'Molte' }] },
  { key: 'wet', label: 'Superfici bagnate', title: 'Con la pioggia: Semplici (pietra scura che specchia il cielo), Normali (anche pozzanghere e più scie di luci), Piene (anche i cerchi delle gocce e tutte le scie)', type: 'int', values: [{ v: 0, label: 'Semplici' }, { v: 1, label: 'Normali' }, { v: 2, label: 'Piene' }] },
  { key: 'clouds', label: 'Nuvole', title: 'Dimensione e frequenza della mappa delle nuvole: Leggere 512 px ogni 4 frame, Medie 512 px ogni 3, Dettagliate 1024 px ogni 2', type: 'int', values: [{ v: 0, label: 'Leggere' }, { v: 1, label: 'Medie' }, { v: 2, label: 'Dettagliate' }] },
  { key: 'viewDistance', label: 'Distanza visuale', title: 'Raggio massimo dei dettagli in vista aperta o in alto; in strada si accorcia da solo (circa il 62%) e la nebbia copre il taglio', type: 'int', values: VIEW_DISTANCES.map(v => ({ v, label: `${v} m` })) },
  { key: 'fog', label: 'Nebbia', title: 'Foschia legata alla distanza effettiva: Leggera lascia vedere più lontano, Normale copre il taglio dei tile, Densa chiude prima', type: 'int', values: [{ v: 0, label: 'Leggera' }, { v: 1, label: 'Normale' }, { v: 2, label: 'Densa' }] },
];
export const OPTION_BY_KEY = Object.fromEntries(OPTIONS.map(o => [o.key, o]));
const VALUES_KEYS = Object.keys(PRESETS.elevata);

const clampInt = (v, a, b) => { const n = Math.round(Number.isFinite(+v) ? +v : a); return Math.max(a, Math.min(b, n)); };
const smooth01 = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function coerceValue(key, raw) {
  if (key === 'quality') return clampInt(raw, 0, 2);
  if (key === 'shadows' || key === 'vegetation' || key === 'particles' || key === 'wet' || key === 'clouds' || key === 'fog') return clampInt(raw, 0, 2);
  if (key === 'lights') return clampInt(raw, 0, 3);
  if (key === 'viewDistance') { const n = Number(raw); return VIEW_DISTANCES.reduce((a, c) => Math.abs(c - n) < Math.abs(a - n) ? c : a, VIEW_DISTANCES[0]); }
  const opt = OPTION_BY_KEY[key];
  if (opt?.type === 'bool') return raw === true || raw === 1 || raw === '1' || raw === 'true' || raw === 'on';
  return raw;
}

export function encodeGfxValue(v) { return typeof v === 'boolean' ? (v ? '1' : '0') : String(v); }
export function parseGfxValue(key, raw) {
  const opt = OPTION_BY_KEY[key];
  if (opt?.type === 'bool') return raw === '1' || raw === true;
  return +raw;
}

export function presetValues(id) { return { ...(PRESETS[id] || PRESETS[DEFAULT_PRESET]) }; }
export function defaultState(touch = false) { const id = touch ? DEFAULT_PRESET_TOUCH : DEFAULT_PRESET; return { preset: id, values: presetValues(id) }; }

export function matchPreset(values) {
  for (const id of PRESET_IDS) { const p = PRESETS[id]; if (VALUES_KEYS.every(k => values[k] === p[k])) return id; }
  return 'custom';
}

function sanitize(values, base) {
  const out = { ...base };
  for (const key of VALUES_KEYS) if (values && values[key] !== undefined) out[key] = coerceValue(key, values[key]);
  if (out.cinematic && !out.ao) out.ao = true;      // the film grade lives in the post pass
  return out;
}

export function normalize(raw, { touch = false } = {}) {
  if (!raw || typeof raw !== 'object' || !raw.values) return defaultState(touch);
  const named = PRESETS[raw.preset] ? raw.preset : raw.preset === 'custom' ? (touch ? DEFAULT_PRESET_TOUCH : DEFAULT_PRESET) : (touch ? DEFAULT_PRESET_TOUCH : DEFAULT_PRESET);
  const values = sanitize(raw.values, presetValues(named));
  return { preset: matchPreset(values), values };
}

// Old menu stored bologna-quality 0..3 (3 = Elevata = fine pass + reflections + cinematic) and bologna-cinematic 0/1.
export function migrateLegacy(quality, cinematic, { touch = false } = {}) {
  const q = quality === null || quality === undefined || quality === '' ? (touch ? 0 : 3) : Math.max(0, Math.min(3, Math.round(+quality)));
  const id = q === 3 ? 'elevata' : q === 2 ? 'alta' : q === 1 ? 'media' : 'bassa';
  const values = presetValues(id);
  if (q === 3 && (cinematic === '0' || cinematic === 0 || cinematic === false)) values.cinematic = false;      // Elevata without the film grade
  return { preset: matchPreset(values), values };
}

export function loadGfx({ storage = null, touch = false } = {}) {
  let raw = null, oldQ = null, oldC = null;
  if (storage) try {
    const s = storage.getItem(STORAGE_KEY);
    if (s) raw = JSON.parse(s);
    oldQ = storage.getItem('bologna-quality');
    oldC = storage.getItem('bologna-cinematic');
  } catch {}
  if (raw && typeof raw === 'object' && raw.values) return normalize(raw, { touch });
  if (oldQ !== null && oldQ !== '' && Number.isFinite(+oldQ)) return migrateLegacy(+oldQ, oldC, { touch });
  if (!touch && oldC === '0') return migrateLegacy(3, oldC, { touch });      // old Elevata with Cinematic off, quality key never saved
  return defaultState(touch);
}

export function saveGfx(state, storage) {
  if (!storage) return;
  try { storage.setItem(STORAGE_KEY, JSON.stringify({ v: SCHEMA, preset: state.preset, values: state.values })); } catch {}
}

export function setOption(state, key, raw) {
  if (key !== 'quality' && !OPTION_BY_KEY[key]) return state;
  const values = { ...state.values, [key]: coerceValue(key, raw) };
  if (key === 'cinematic' && values.cinematic && !values.ao) values.ao = true;
  return { preset: matchPreset(values), values };
}

export function setPreset(state, id) {
  if (!PRESETS[id]) return state;
  return { preset: id, values: presetValues(id) };
}

// ---- adaptive detail: lower on foot among the houses, higher high up or in the air (never past the preset's viewDistance)
export const ADAPTIVE_GROUND = .62, ADAPTIVE_HIGH = 1, OPEN_HEIGHT = 12, BASE_DETAIL = 600 * ADAPTIVE_GROUND, FOG_CUT = 260;
export function adaptiveFactor({ mode = 'walk', viewHigh = 0, elevation = 0, cameraY = 0 } = {}) {
  if (mode === 'fly') return ADAPTIVE_GROUND + (ADAPTIVE_HIGH - ADAPTIVE_GROUND) * smooth01(Math.max(0, cameraY), 8, 140);
  const alt = Math.max(0, viewHigh || 0, elevation || 0);
  if (alt <= OPEN_HEIGHT) return ADAPTIVE_GROUND;
  return ADAPTIVE_GROUND + (ADAPTIVE_HIGH - ADAPTIVE_GROUND) * smooth01(alt, OPEN_HEIGHT, 70);
}

// Fog multipliers per level: near = share of detail radius, far = share of (detail + FOG_CUT), vista = high/fly scale.
export const FOG_LEVELS = [
  { near: .65, far: 1.15, vista: 1.25 },
  { near: .5,  far: 1,    vista: 1 },
  { near: .32, far: .78,  vista: .75 },
];
export function fogRangeValues(mode, detail, setting, alt, cameraY, dusk, out = {}) {
  const f = FOG_LEVELS[clampInt(setting, 0, 2)];
  const open = mode === 'fly' || alt > OPEN_HEIGHT;
  if (open) {
    const h = Math.max(0, mode === 'fly' ? cameraY : alt);
    const base = 5000 - 1500 * dusk + h * (mode === 'fly' ? 5 : 6);
    const far = Math.min(18500, Math.max(300, base * f.vista));
    out.near = Math.min(200 + h * 1.5, far * .3); out.far = far; return out;
  }
  const scale = Math.max(.25, 1 - .3 * Math.max(0, Math.min(1, dusk)));
  const far = Math.max(120, (detail + FOG_CUT) * f.far * scale);
  out.near = Math.min(detail * f.near, far * .8); out.far = far; return out;
}
export function fogRangeFor({ mode = 'walk', detail = 372, setting = 1, alt = 0, cameraY = 0, dusk = 0 } = {}) {
  return fogRangeValues(mode, detail, setting, alt, cameraY, dusk);
}

// Vegetation radii (metres) and capacities from the vegetation level and the effective detail radius.
export const VEG = [{ radius: 40, cap: 60, grass: 0 }, { radius: 80, cap: 150, grass: 14 }, { radius: 130, cap: 280, grass: 24 }];
const vegScale = detail => Math.max(.45, Math.min(1.35, detail / BASE_DETAIL));
export function vegRadius(level, detail) { const v = VEG[clampInt(level, 0, 2)]; return Math.max(12, Math.round(v.radius * vegScale(detail) / 2) * 2); }
export function vegCap(level, detail) { const v = VEG[clampInt(level, 0, 2)]; return Math.min(280, Math.max(20, Math.round(v.cap * Math.min(1, vegScale(detail) + .1) / 10) * 10)); }
export function grassRadius(level, detail) { const v = VEG[clampInt(level, 0, 2)]; return v.grass ? Math.round(v.grass * Math.min(1.15, vegScale(detail)) * 10) / 10 : 0; }
export function particleScale(level) { return [.4, .7, 1][clampInt(level, 0, 2)]; }
export const CLOUDS = [{ size: 512, every: 4 }, { size: 512, every: 3 }, { size: 1024, every: 2 }];
export function cloudConfig(level) { return CLOUDS[clampInt(level, 0, 2)]; }
export function facadeRange(detail, touch = false) { return Math.min(touch ? 70 : 150, Math.max(50, detail * .42)); }
export function detailRange(detail) { return Math.min(45, Math.max(22, detail * .12)); }
export function rangeFactor(detail) { return Math.max(.35, Math.min(1.6, detail / BASE_DETAIL)); }

const browserStorage = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };

// Installs the shared runtime on ctx (called at the start of layers/sky.js, before any layer reads ctx.quality).
export function installGfx(ctx, { storage = browserStorage(), touch = !!ctx.touch } = {}) {
  if (ctx.gfx) return ctx.gfx;
  let state = loadGfx({ storage, touch });
  // for tests and benchmarks only: an explicit preset in the address (?gfx=alta) for this run, never saved
  try { const q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('gfx'); if (q && PRESETS[q]) state = setPreset(state, q); } catch {}
  const listeners = new Set();
  let factor = null, lastNow = null;
  const persist = () => saveGfx(state, storage);
  const cinfo = { mode: 'walk', viewHigh: 0, elevation: 0, cameraY: 0, indoor: false }, fogOut = { near: 200, far: 5000 };
  const readInfo = () => {
    const cam = ctx.camera?.position;
    cinfo.mode = ctx.mode || 'walk'; cinfo.viewHigh = ctx.viewHigh || 0; cinfo.elevation = ctx.geo?.height?.(cam?.x ?? 0, cam?.z ?? 0) ?? 0;
    cinfo.cameraY = cam?.y ?? 0; cinfo.indoor = !!ctx.indoor; return cinfo;
  };
  const targetFactor = () => adaptiveFactor(readInfo()) * (ctx.fluidDrive?.active ? .8 : 1);
  function apply() {
    const v = state.values;
    ctx.quality = v.quality;
    ctx.fine = !!v.ao;
    ctx.cinematic = !!v.cinematic;
    for (const fn of listeners) { try { fn(api); } catch (e) { console.warn('gfx:', e.message); } }
  }
  const api = {
    get values() { return state.values; },
    get preset() { return state.preset; },
    get touch() { return touch; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setPreset(id, { persist: save = true } = {}) {
      if (!PRESETS[id]) return; state = setPreset(state, id); factor = null; if (save) persist(); apply();
    },
    set(key, value, { persist: save = true } = {}) {
      const next = setOption(state, key, value); if (next === state) return; state = next; if (save) persist(); apply();
    },
    patch(partial, { persist: save = true } = {}) {
      let next = state; for (const [k, v] of Object.entries(partial || {})) next = setOption(next, k, v);
      if (next === state) return; state = next; if (save) persist(); apply();
    },
    reset({ persist: save = true } = {}) { state = defaultState(touch); factor = null; if (save) persist(); apply(); },
    // moves the adaptive factor towards its target; returns the factor in use
    update(dt, now) {
      // the map (fly) calls sky.js with dt = 0 so the clock stops: take the real step from `now` anyway
      if (Number.isFinite(now)) { if (!(dt > 0) && lastNow !== null && now > lastNow) dt = Math.min(.25, now - lastNow); lastNow = now; }
      const target = targetFactor();
      if (factor === null) factor = target;
      else if (dt > 0) { const d = target - factor, step = Math.min(dt, .25) * .4; factor = Math.abs(d) <= step ? target : factor + Math.sign(d) * step; }
      return factor;
    },
    factor() { if (factor === null) factor = targetFactor(); return factor; },
    maxViewDistance() { return state.values.viewDistance; },
    viewDistance() { return state.values.viewDistance * api.factor(); },
    effectiveDetail() { return api.viewDistance(); },
    rangeFactor() { return rangeFactor(api.viewDistance()); },
    openHeight() { const c = readInfo(); return c.mode === 'fly' ? c.cameraY : Math.max(c.viewHigh, c.elevation); },
    isOpen() { const c = readInfo(); return c.mode === 'fly' || Math.max(c.viewHigh, c.elevation) > OPEN_HEIGHT; },
    facadeRange() { return facadeRange(api.viewDistance(), touch); },
    detailRange() { return detailRange(api.viewDistance()); },
    vegRadius() { return vegRadius(state.values.vegetation, api.viewDistance()); },
    vegCap() { return vegCap(state.values.vegetation, api.viewDistance()); },
    grassRadius() { return grassRadius(state.values.vegetation, api.viewDistance()); },
    particleScale() { return particleScale(state.values.particles); },
    cloudSize() { return cloudConfig(state.values.clouds).size; },
    cloudEvery() { return cloudConfig(state.values.clouds).every; },
    // same object each call: read near/far right away (sky.js does)
    fogRange(dusk = 0) {
      const c = readInfo(), alt = c.mode === 'walk' ? Math.max(c.viewHigh, c.elevation) : c.cameraY;
      return fogRangeValues(c.mode, api.viewDistance(), state.values.fog, alt, c.cameraY, dusk, fogOut);
    },
  };
  ctx.gfx = api;
  apply();
  return api;
}
