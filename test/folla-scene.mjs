// The city's people (layers/people.js) without a browser, on an empty flat place, for test/cadute-gioco.mjs: the real layer,
// ragdolls and all, with the rest of the game stubbed. Nothing is drawn.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
console.warn = () => {};
// a document and a canvas that take anything
const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k in t && k !== 'name' && k !== 'length' && k !== 'prototype' ? t[k] : (t[k] = k === 'data' ? new Uint8ClampedArray(4) : any()), apply: () => any(), construct: () => any() });
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {}; globalThis.requestAnimationFrame = () => 0;      // (nothing is drawn: the shader warm-up waits for ever)
globalThis.document = any(); globalThis.window = globalThis; globalThis.self = globalThis; globalThis.fetch = async () => ({ ok: false, arrayBuffer: async () => new ArrayBuffer(0), json: async () => null });
globalThis.Image = class { addEventListener() {} removeEventListener() {} }; globalThis.localStorage = { getItem: () => null, setItem() {} }; globalThis.location = { search: '?crowdlod=0', hostname: 'x', pathname: '/' };
const THREE = await import(new URL('vendor/three.module.js', root).href);
const { Geo } = await import('../lib/geo.js'), { floors } = await import('../lib/places.js'), layer = await import('../layers/people.js');

export async function scene() {
  const listeners = {}, events = [], geo = new Geo(); floors(geo); geo.height = () => 0;
  const movers = { all: new Set(), add(m) { this.all.add(m); }, update() {}, remove(m) { this.all.delete(m); }, near(x, z, r, out = []) { out.length = 0; for (const m of this.all) if (Math.abs(m.x - x) < r + 3 && Math.abs(m.z - z) < r + 3) out.push(m); return out; } };
  const camera = new THREE.PerspectiveCamera(); camera.position.set(0, 1.7, 8);
  const ctx = {
    geo, movers, camera, scene: new THREE.Scene(), renderer: any(), uniforms: { uNight: { value: 0 }, uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 } }, lightDir: new THREE.Vector3(0, 1, 0),
    mode: 'walk', quality: 2, time: 12, focus: camera.position, tiles: { ready: () => false, subs: new Map() }, player: { x: 0, z: 8, yaw: 0, floor: 0, speed: 0 }, city: { ring: [[-9, -9], [9, -9], [9, 9], [-9, 9]] },
    json: async n => { try { return JSON.parse(readFileSync(new URL(`data/${n}.json`, root))); } catch { return null; } },
    bus: { emit: (n, e) => { events.push([n, e]); for (const f of listeners[n] || []) f(e); }, on: (n, f) => (listeners[n] ||= []).push(f) },
  };
  const update = await layer.add(ctx);
  let now = 0; const step = (s, each) => { for (let t = 0; t < s; t += 1 / 60) { each?.(1 / 60); now += 1 / 60; update(1 / 60, now); } };
  return { ctx, geo, events, step, people: ctx.people };
}
