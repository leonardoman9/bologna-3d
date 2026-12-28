// node test/gfx.mjs — pure checks for lib/gfx-settings.js (presets, manual options, migration, adaptive distance, fog).
import assert from 'node:assert/strict';
import * as G from '../lib/gfx-settings.js';

const memory = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };

// defaults: Elevata on desktop, Bassa on touch; every preset matches itself
assert.equal(G.defaultState(false).preset, 'elevata');
assert.equal(G.defaultState(true).preset, 'bassa');
for (const id of G.PRESET_IDS) {
  const s = G.setPreset(G.defaultState(false), id);
  assert.equal(s.preset, id); assert.equal(G.matchPreset(s.values), id);
}

// Alta is the balanced middle: post pass + PBR + detail, but no cubemap reflections and no film grade
const alta = G.presetValues('alta'), elevata = G.presetValues('elevata'), bassa = G.presetValues('bassa');
assert.equal(alta.ao, true); assert.equal(alta.pbr, true); assert.equal(alta.detail, true);
assert.equal(alta.reflections, false); assert.equal(alta.cinematic, false);
assert.equal(elevata.reflections, true); assert.equal(elevata.cinematic, true);
assert.ok(alta.quality === 2 && bassa.quality === 0 && alta.shadows === 1 && elevata.shadows === 2);

// a single manual change makes it Personalizzato; setting it back returns to the preset; cinematic turns ao on
let s = G.setOption(G.defaultState(false), 'reflections', false);
assert.equal(s.preset, 'custom'); assert.equal(G.PRESET_LABELS[s.preset], 'Personalizzato');
assert.equal(G.setOption(s, 'reflections', true).preset, 'elevata');
s = G.setOption(G.defaultState(true), 'cinematic', true);
assert.equal(s.values.ao, true);
assert.equal(G.matchPreset(G.setOption(G.defaultState(false), 'fog', 2).values), 'custom');
assert.equal(G.coerceValue('viewDistance', 500), 450);
assert.equal(G.parseGfxValue('ao', '1'), true); assert.equal(G.parseGfxValue('fog', '2'), 2);

// save and load round trip, corrupt storage falls back to defaults
const mem = memory();
G.saveGfx(s, mem); mem.setItem(G.STORAGE_KEY, JSON.stringify({ v: 1, preset: 'custom', values: { ...elevata, fog: 2, quality: 9 } }));
const loaded = G.loadGfx({ storage: mem, touch: false });
assert.equal(loaded.preset, 'custom'); assert.equal(loaded.values.fog, 2); assert.equal(loaded.values.quality, 2);
mem.setItem(G.STORAGE_KEY, '{bad'); mem.setItem('bologna-quality', '');
assert.equal(G.loadGfx({ storage: mem, touch: false }).preset, 'elevata');

// migration from the old quality and cinematic keys
assert.equal(G.loadGfx({ storage: (() => { const m = memory(); m.setItem('bologna-quality', '2'); return m; })(), touch: false }).preset, 'alta');
assert.equal(G.loadGfx({ storage: (() => { const m = memory(); m.setItem('bologna-quality', '1'); return m; })(), touch: false }).preset, 'media');
assert.equal(G.loadGfx({ storage: (() => { const m = memory(); m.setItem('bologna-quality', '0'); return m; })(), touch: false }).preset, 'bassa');
const oldOff = G.loadGfx({ storage: (() => { const m = memory(); m.setItem('bologna-quality', '3'); m.setItem('bologna-cinematic', '0'); return m; })(), touch: false });
assert.equal(oldOff.preset, 'custom'); assert.equal(oldOff.values.reflections, true); assert.equal(oldOff.values.cinematic, false);
const onlyCine = G.loadGfx({ storage: (() => { const m = memory(); m.setItem('bologna-cinematic', '0'); return m; })(), touch: false });
assert.equal(onlyCine.preset, 'custom'); assert.equal(onlyCine.values.cinematic, false);

// adaptive distance: ground 62% of the chosen maximum, tower/near-high more, never past the maximum; fly grows with height
assert.ok(Math.abs(G.adaptiveFactor({ mode: 'walk', viewHigh: 0 }) - .62) < 1e-9);
assert.ok(G.adaptiveFactor({ mode: 'walk', viewHigh: 54 }) > .9 && G.adaptiveFactor({ mode: 'walk', viewHigh: 54 }) <= 1);
assert.equal(G.adaptiveFactor({ mode: 'walk', viewHigh: 120 }), 1);
assert.equal(G.adaptiveFactor({ mode: 'fly', cameraY: 500 }), 1);
assert.ok(G.adaptiveFactor({ mode: 'fly', cameraY: 70 }) > .62);

// fog hides the tile cut on the ground (normal reaches full fog at detail + FOG_CUT); lighter goes farther, dense closes earlier
const dGround = 600 * G.adaptiveFactor({ mode: 'walk' });
const fNorm = G.fogRangeFor({ mode: 'walk', detail: dGround, setting: 1, alt: 0 });
assert.ok(Math.abs(fNorm.far - (dGround + G.FOG_CUT)) < 1e-9);
assert.ok(G.fogRangeFor({ mode: 'walk', detail: dGround, setting: 0, alt: 0 }).far > fNorm.far);
assert.ok(G.fogRangeFor({ mode: 'walk', detail: dGround, setting: 2, alt: 0 }).far < fNorm.far);
assert.ok(G.fogRangeFor({ mode: 'walk', detail: dGround, setting: 1, alt: 60 }).far > 3000);      // open view: far horizon
assert.ok(G.fogRangeFor({ mode: 'fly', detail: 600, setting: 1, cameraY: 1500 }).far > 5000);    // map/fly: whole city

// manual view distance really scales the load radii
const short = G.vegRadius(2, 600 * G.adaptiveFactor({ mode: 'walk' })) * (200 / 600);
assert.ok(G.vegRadius(2, 200 * .62) < short + 20);
assert.ok(G.facadeRange(200 * .62) < G.facadeRange(dGround));
assert.ok(G.rangeFactor(200 * .62) < 1);
assert.equal(G.grassRadius(0, dGround), 0);
assert.equal(G.particleScale(0), .4); assert.equal(G.cloudConfig(2).size, 1024);
console.log('gfx: tutti i controlli passati');
