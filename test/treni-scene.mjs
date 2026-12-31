// The trains of the station without a browser, for test/treni-*.mjs: the real timetable (lib/train-run.js), bodies and
// driving (lib/train-drive.js) over the real track, with the rest of the game stubbed.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
console.warn = () => {};
// a document and a canvas that take anything
const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k in t && k !== 'name' && k !== 'length' && k !== 'prototype' ? t[k] : (t[k] = k === 'children' ? [any(), any(), any(), any(), any()] : any()), apply: () => any(), construct: () => any() });
globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.document = any(); globalThis.window = globalThis; globalThis.fetch = async () => ({ ok: false, arrayBuffer: async () => new ArrayBuffer(0), json: async () => null });
globalThis.Image = class { }; globalThis.localStorage = { getItem: () => null, setItem() {} };
const THREE = await import(new URL('vendor/three.module.js', root).href);
const { LIVERY } = await import('../lib/trains.js'), { TRAINS } = await import('../layers/treni.js'), { at, local, ROT } = await import('../lib/station-plan.js');
const { trainBodies } = await import('../lib/train-body.js'), { trainRun } = await import('../lib/train-run.js'), { trainDrive } = await import('../lib/train-drive.js');

export async function scene({ rubble } = {}) {
  const events = [], listeners = {};
  const rail = JSON.parse(readFileSync(new URL('data/rail.json', root)));
  const geo = { walls: { near: () => [], add() {}, remove() {} }, posts: { near: () => [] }, addWall: () => ({ a: [0, 0], b: [0, 0] }), moveWall() {}, removeWall() {}, addPost: () => ({}), addSurface() {}, height: () => 0, floor: () => 0, free: () => true, nearestFree: (x, z) => [x, z], inBuilding: () => null, roadFloor: () => 0, addStorey() {} };
  const movers = { list: [], near(x, z, r, out = []) { out.length = 0; for (const m of this.list) if (Math.abs(m.x - x) < r && Math.abs(m.z - z) < r) out.push(m); return out; }, add() {}, update() {}, remove() {} };
  const ctx = {
    geo, movers, station: { local, at }, mode: 'walk', quality: 1, time: 12, actions: [], player: { x: 0, z: 0, yaw: 0, floor: 0 }, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), uniforms: { uNight: { value: 0 } },
    json: async n => n === 'rail' ? rail : null, placePlayer() {}, look() {}, renderer: any(), audio: { play: (n) => events.push(['audio', n]) }, fx: { sparks() {}, smoke() {} },
    bus: { emit: (n, e) => { events.push([n, e]); for (const f of listeners[n] || []) f(e); }, on: (n, f) => (listeners[n] ||= []).push(f) },
    traffic: { driving: {}, knock: (o, vx, vz) => events.push(['knock', o]), wake: o => o }, transit: { derail: (...a) => events.push(['derail-tram', a]) },
  };
  if (rubble) ctx.towers = { fall: { heap: rubble } };
  const AVF = -23 + .05, cars = [];
  for (const t of TRAINS) {
    let u = t.u; const own = []; t.len = t.cars.reduce((s, c) => s + c[1], 0);
    for (const [i, [liv, L, kind, nose]] of t.cars.entries()) {
      const flip = kind === 'cab' || kind === 'power' ? nose < 0 : kind === 'loco' && i > 0, side = (flip ? 1 : -1) * t.p;
      const c = { t, liv, L, kind, nose: Math.abs(nose), side, flip, u: u + L / 2, d: t.d, av: !!t.av, hw: LIVERY[liv].w / 2, walkable: false, floor: .9, base: 0, level: AVF, turn: ROT + (flip ? Math.PI : 0), roll: 0, ends: 0, walls: [], hidden: false };
      [c.x, c.z] = at(c.u, c.d); own.push(c); cars.push(c); u += L;
    }
  }
  const root3 = new THREE.Group(), deep = new THREE.Group(), moved = () => {};
  const bodies = trainBodies(ctx, { TRAINS, cars, deep, root: root3 });
  const runs = await trainRun(ctx, { TRAINS, cars, bodies, moved });
  const deck = { inside: null, board() {} };
  const drive = await trainDrive(ctx, { trains: runs, cars, bodies, deck, root: root3, deep, base: 0, moved });
  ctx.trainDrive = drive;
  return { ctx, events, runs, drive, bodies, cars, TRAINS };
}
