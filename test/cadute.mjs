// node test/cadute.mjs — the bodies that fall (lib/ragdoll.js), without a browser: a hand-made world, a fixed seed, many falls
// per case. It does not see what is drawn: that is the pictures' job.
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url), at = f => new URL(f, root).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const { Ragdolls } = await import(at('lib/ragdoll.js')), { POSE } = await import(at('lib/people-pose.js')), { Geo } = await import(at('lib/geo.js')), { Solids } = await import(at('lib/people-phys.js'));
let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
let seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

const person = (o = {}) => ({ x: 0, z: 0, y: 0, yaw: Math.random() * 6.28, scale: 1, seed: Math.random(), fl: 0, pose: Float32Array.from(o.pose || POSE.stand), row: new Float32Array(64), ...o, ...o.pose && { pose: Float32Array.from(o.pose) } });
const world = (geo = new Geo(), more = {}) => ({ geo, quality: 2, bus: { emit() {} }, ...more });
const q = (a, k) => a.slice().sort((u, v) => u - v)[Math.min(a.length - 1, Math.floor(a.length * k))];
// steps the body until it comes to rest; returns the seconds it took
function settle(d, p, each) { let t = 0; while (t < 25) { each?.(); t += 1 / 60; if (d.step(p, 1 / 60)) break; } return t; }
const nan = x => x.some(v => !Number.isFinite(v));
const BLAST = { h: 1.1, spread: 1.4, base: .7, up: 1 };

// ---- C1: each on its own level
{
  const fall = (y0, y1, fl = 0, far = 1) => {
    const geo = new Geo(); if (y0 !== null) geo.addWall([-30, -.8 * far], [30, -.8 * far], 0, null, y0, y1);
    const D = []; let bad = 0; seed = 7;
    for (let n = 0; n < 200; n++) { const d = new Ragdolls(world(geo), []), p = person({ fl }); d.start(p, 0, -5, BLAST); settle(d, p); const x = p.rag.x; if (nan(x)) bad++; let far = 0; for (let i = 2; i < 39; i += 3) far = Math.min(far, x[i]); D.push({ mid: -p.z, far: -far }); }
    return { mid: q(D.map(v => v.mid), .5), far: q(D.map(v => v.far), .99), bad };
  };
  const free = fall(null), under = fall(-9, -5), over = fall(5, 9), own = fall(undefined, undefined), below = fall(-9, -5, -8);
  check('un muro di sotto non ferma chi cade in strada', Math.abs(under.mid - free.mid) < .3, `${under.mid.toFixed(2)} m, senza muro ${free.mid.toFixed(2)} m`);
  check('un muro di sopra non ferma chi cade in strada', Math.abs(over.mid - free.mid) < .3, `${over.mid.toFixed(2)} m`);
  check('un muro del proprio piano ferma tutto il corpo, anche i due capi', own.far < .82, `il punto più in là è a ${own.far.toFixed(2)} m, muro a 0,80`);
  check('chi è sotto trova i muri di sotto', below.far < .82, `${below.far.toFixed(2)} m`);
  check('nessun NaN', !(free.bad + under.bad + over.bad + own.bad + below.bad));
}

// the same for whoever is posed and not simulated (lib/people-phys.js)
{
  const geo = new Geo(); geo.addWall([-30, -1], [30, -1], 0, null, -9, -5); const S = new Solids(world(geo), []);
  const p = person(); p.vx = 0; p.vz = -4; S.move(p, 0, -2);
  const u = person({ fl: -8 }); u.vx = 0; u.vz = -4; S.move(u, 0, -2);
  check('chi è in posa fissa trova solo i muri del suo piano', Math.abs(p.z + 2) < .01 && u.z > -.75, `in strada ${p.z.toFixed(2)}, sotto ${u.z.toFixed(2)}`);
}

console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto'); process.exit(failed ? 1 : 0);
