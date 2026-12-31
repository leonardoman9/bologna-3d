// node test/derail.mjs — a tram off its rails behaves to the last decimal as it did before lib/derail.js was split out
// of layers/transit.js (test/data/tram-derail.json is a photograph of the old code, in the scene of derail-scene.mjs).
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
console.warn = () => {};
const { derailer } = await import('../lib/derail.js'), { scene, blow, record } = await import('./derail-scene.mjs');
const { geo, ctx, v, events, random } = scene(); Math.random = random;
let clock = 1;
const sec = v.r.type.sec, D = derailer({ ctx, geo, now: () => clock, lengthOf: (v, i) => sec[i].b - sec[i].a, widthOf: () => v.r.type.w, gapOf: (v, i) => Math.max(0, sec[i + 1].a - sec[i].b), dent: (q, x, z) => events.push(['dent', Math.round(x * 1e6), Math.round(z * 1e6)]) });
// (the old code stubbed damageVehicle to an event: here it is the real one, so those events are not compared)
v.off = v.sec.map(e => ({ x: e.x, z: e.z, yaw: e.yaw, vx: e.dx * v.v, vz: e.dz * v.v, w: 0 })); ctx.audio.play('rubble');
D.blow(v, ...blow);
const frames = [];
for (let i = 0; i < 240; i++) { clock += 1 / 60; D.simulate(v, 1 / 60); if (i % 30 === 29) frames.push(record(v, []).wagons); }
const was = JSON.parse(readFileSync(new URL('test/data/tram-derail.json', root))), now = JSON.parse(JSON.stringify({ frames, end: record(v, events.filter(e => e[0] !== 'damage')) }));
was.end.events = was.end.events.filter(e => e[0] !== 'damage');
const same = JSON.stringify(was.frames) === JSON.stringify(now.frames), ev = JSON.stringify(was.end.events) === JSON.stringify(now.end.events);
console.log(same ? 'ok  ' : 'NO  ', 'posizioni, angoli e velocità delle tre carrozze in otto istanti identiche'); console.log(ev ? 'ok  ' : 'NO  ', `stessi urti, nello stesso ordine (${now.end.events.length})`);
process.exit(same && ev ? 0 : 1);
