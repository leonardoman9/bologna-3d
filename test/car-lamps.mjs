// node test/car-lamps.mjs — the lamps of real cars at every distance (lib/car-lamps.js), without a browser.
import { registerHooks } from 'node:module';
const at = f => new URL('../' + f, import.meta.url).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: at('vendor/three.module.js'), shortCircuit: true } : next(name, context) });
const { TYPES, ON } = await import(at('lib/vehicles.js')), { carLamps, handOver, NEAR, FAR } = await import(at('lib/car-lamps.js'));

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const halos = [], dots = [];
const fleet = { last: null, halo: (x, y, z, r, cr, cg, cb, a) => halos.push({ x, y, z, cr, cg, a }), lamp: (p, ahead, out) => { out[0] = p[0]; out[1] = p[1]; out[2] = p[2] + ahead; return out; } };
const points = { push: (x, y, z, s, r, g) => dots.push({ x, y, z, r, g }) };
const t = TYPES.find(q => q.n === 'hatch');
const car = extra => ({ t, hw: .9, hl: 2.1, flags: ON.DRIVER | ON.LIGHTS, missing: 0, ...extra });
// the car at the origin heading north (yaw 0 looks to -z); the camera d metres ahead of it (north) or behind it
const look = (v, d, side = 'front', mist = 0, pts = points) => { halos.length = dots.length = 0; carLamps(fleet, pts, v, 0, 0, 0, 0, d, 0, side === 'front' ? -d : d, 1, mist); };

let jump = 0;
for (let d = 1; d < 700; d++) jump = Math.max(jump, Math.abs(handOver(d) - handOver(d - 1)));
check('il passaggio è graduale', handOver(NEAR) === 0 && handOver(FAR) === 1 && jump < .02, `salto massimo ${jump.toFixed(3)} al metro`);
look(car(), 40); check('vicino: due aloni bianchi, nessun punto', halos.length === 2 && dots.length === 0 && halos.every(h => h.cg > .5));
check('modello scaricato: fari sul muso, ai due lati', halos.every(h => Math.abs(h.z + 2.13) < 1e-9 && h.y > .4 && h.y < 1) && halos[0].x === -halos[1].x && Math.abs(halos[1].x - .648) < 1e-9);
look(car(), 40, 'back'); check('da dietro: due rossi in coda', halos.length === 2 && halos.every(h => h.cg < .1 && h.z > 2));
look(car(), 260); check('a 260 m: aloni e punti insieme', halos.length === 2 && dots.length === 2 && halos[0].a > 0 && dots[0].r > 0);
for (const d of [300, 460, 600]) { look(car(), d); check(`a ${d} m: solo punti`, halos.length === 0 && dots.length === 2); }
look(car(), 500, 'back'); check('a 500 m da dietro: punti rossi', dots.length === 2 && dots.every(p => p.g < .1 * p.r + 1e-9));
look(car({ burnt: 1 }), 100); const burnt = halos.length + dots.length; look(car({ burnt: 1 }), 500); check('bruciata: spenta', burnt === 0 && dots.length === 0);
look(car({ tip: { a: 1.4 } }), 500); check('modello sul fianco: niente', dots.length === 0);
look(car({ missing: 256 }), 500); check('un faro staccato: ne resta uno', dots.length === 1);
look(car(), 150, 'front', 1); const thick = halos[0].a; look(car(), 150); check('nella nebbia l’alone si spegne come i lampioni', thick < halos[0].a * .2);
look(car(), 500, 'front', 0, null); check('senza punti (layer effetti fallito) nessun errore', halos.length === 0 && dots.length === 0);
const bike = TYPES.find(q => q.n === 'scooter'); look(car({ t: bike, hw: .36, hl: .9 }), 500); check('due ruote: un faro al centro', dots.length === 1 && dots[0].x === 0);
fleet.last = []; look(car(), 500); check('sagoma leggera: i suoi punti lampada', dots.length === t.head.length && dots[0].x === t.head[0][0]); fleet.last = null;

console.log(failed ? `${failed} falliti` : 'tutto a posto');
process.exit(failed ? 1 : 0);
