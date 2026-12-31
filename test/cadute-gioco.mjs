// node test/cadute-gioco.mjs — falling, lying, getting up and being carried, with the real layer of the city's people
// (layers/people.js, through test/folla-scene.mjs), without a browser. It does not see what is drawn.
import { scene } from './folla-scene.mjs';
const { K } = await import('../lib/people-pose.js');
let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
let seed = 1; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const errors = []; console.error = (...a) => errors.push(a.join(' '));

const S = await scene(), { geo, people, step, ctx } = S, joints = new Float32Array(39);
const spawn = (x, z, o = {}) => { const h = people.spawn({ x, z, age: 1, ...o }); step(.1); return h.person; };
// height of the hips over the ground, as drawn: from the ragdoll while there is one, else from the pose
const hips = p => { if (p.rag) return p.fl + p.rag.x[1]; people.joints(p, joints); return p.fl + joints[1]; };
const standing = p => p.state !== 'fall' && p.pose[K.drop] < .2;
function until(p, what, s = 30, each) { for (let t = 0; t < s; t += 1 / 60) { step(1 / 60); each?.(); if (what(p)) return true; } return false; }

{ // flat road: down, lying, up again
  const p = spawn(0, 0); people.knock(p, 0, -3);
  const down = p.state === 'fall' && !!p.rag, rest = until(p, p => !p.rag), flat = Math.abs(p.fl) < .02;
  check('a terra in piano, fermo, e di nuovo in piedi', down && rest && flat && until(p, standing), `pavimento ${p.fl.toFixed(2)}`);
  people.drop(p);
}
// a flight of steps 16 cm high and 30 deep, going up towards -z, between z = -10 and -13
const stair = (x, z) => x > 8 && x < 14 ? Math.max(0, Math.min(12, Math.ceil((-10 - z) / .3))) * .16 : 0; geo.addSurface(stair);
for (const [name, vz, z] of [['in su', -2, -10.6], ['in giù', 2, -12]]) {
  let worst = 0, off = 0, stood = 0, seam = 0;      // (getting up on the flat moves the hips by up to 9 cm a frame)
  for (let n = 0; n < 8; n++) {
    const p = spawn(11, z); people.knock(p, 0, vz, 0, { h: 1.4, spread: .5, base: .2, up: .3 });
    let last = hips(p), big = 0, was = !!p.rag, after = 0; if (until(p, standing, 40, () => { const h = hips(p); if (!p.rag && was) seam = Math.max(seam, Math.abs(h - last)); if (!p.rag && !was) big = Math.max(big, Math.abs(h - last)); was = !!p.rag; last = h; })) stood++;
    step(.6); off = Math.max(off, Math.abs(p.fl - stair(p.x, p.z))); worst = Math.max(worst, big); people.drop(p);
  }
  check(`scala ${name}: ci si rialza, senza scatti di quota, sul gradino sotto i piedi`, stood === 8 && worst < .1 && seam < .05 && off < .2, `${stood}/8 in piedi, bacino: ${(seam * 100).toFixed(0)} cm quando smette il ragdoll, poi al più ${(worst * 100).toFixed(1)} cm a fotogramma, scarto dal gradino ${(off * 100).toFixed(0)} cm`);
}
{ // children are never knocked down
  const p = spawn(2, 0, { age: 0 }); people.knock(p, 0, -5); people.hitByVehicle(p, 0, -15); step(1);
  check('un bambino non cade e non si fa male', p.state !== 'fall' && !p.rag && p.hp === 100 && !p.dead);
  people.drop(p);
}
{ // on the carrier's shoulder: taken, moved about, put down and thrown, on the flat and on the stair
  for (const [name, z, fl] of [['in piano', 0, 0], ['sulla scala', -11.5, stair(11, -11.5)]]) {
    const p = spawn(fl ? 11 : 0, z); people.knock(p, 0, -1); until(p, p => !p.rag);
    const taken = people.hold(p); p.fl = fl; const pts = new Float32Array(39); p.y = 10; people.joints(p, pts); p.y = 0; people.posed(p, pts); step(.5);
    const held = p.held && !!p.rag;
    people.letGo(p, 0, 0, 0); const put = until(p, p => !p.rag) && until(p, standing);
    check(`in spalla ${name}: preso, posato, si rialza`, taken && held && put && Math.abs(p.fl - (fl ? stair(p.x, p.z) : 0)) < .2, `pavimento ${p.fl.toFixed(2)}`);
    people.knock(p, 0, -1); until(p, p => !p.rag); people.hold(p); p.y = 10; people.joints(p, pts); p.y = 0; people.posed(p, pts); step(.2);
    people.letGo(p, 0, 2, 4); const thrown = until(p, p => !p.rag);
    check(`in spalla ${name}: lanciato, atterra sul pavimento`, thrown && !p.held && Math.abs(p.fl - (fl ? stair(p.x, p.z) : 0)) < .2 && p.rag === null, `z ${p.z.toFixed(1)}, pavimento ${p.fl.toFixed(2)}`);
    people.drop(p);
  }
}
{ // down a stairwell: stays on the floor below, does not pop back up to the street
  const open = (x, z) => x > -14 && x < -8 && z < -.6 && z > -6;
  geo.addStorey({ id: 'buca', has: open, cut: open, floor: (x, z, y) => -3 <= y + .75 ? -3 : null });
  const p = spawn(-11, 0); people.knock(p, 0, -4, 0, { h: 1.1, spread: 1.4, base: .7, up: .8 }); until(p, p => !p.rag);
  const fell = Math.abs(p.fl + 3) < .1 && p.deep; step(15);
  check('giù da un\'apertura si resta al piano di sotto, anche rialzandosi', fell && Math.abs(p.fl + 3) < .1, `pavimento ${p.fl.toFixed(2)}`);
  people.drop(p);
}
{ // far off, the fixed pose is enough
  const p = spawn(0, -60); people.knock(p, 0, -3);
  check('oltre 45 m basta la posa fissa', p.state === 'fall' && !p.rag && until(p, standing)); people.drop(p);
}
{ // more down at once than there are bodies for: the stillest are left as they lie
  const P = []; for (let i = 0; i < 24; i++) P.push(spawn(-30 + i * 1.6, 3));
  for (let i = 0; i < 18; i++) people.knock(P[i], 0, -1); step(1.2);
  const before = P.filter(p => p.rag).length; for (let i = 18; i < 24; i++) people.knock(P[i], 0, -3);
  const late = P.slice(18).filter(p => p.rag).length;
  check('quando cadono in tanti nessuno resta senza posa', P.every(p => p.state === 'fall' && (p.rag || p.up || p.still)) && P.filter(p => p.rag).length <= 18, `${before} corpi in moto, poi ${late} dei 6 nuovi col ragdoll`);
  for (const p of P) people.drop(p);
}
// A car backing slowly into somebody standing behind it, as lib/vehicle-hit.js reports it frame by frame (nudge).
{
  const real = performance.now.bind(performance); let clock = 1000; performance.now = () => clock;
  for (const [name, age] of [['un adulto', 1], ['un bambino', 0]]) {
    const p = spawn(20, 0, { age }), car = { kind: 'car', x: 20, z: -3, yaw: 0, hw: .9, hl: 2.1, vx: 0, vz: .9, ref: 'player' }; ctx.movers.add(car);
    let inside = 0, held = 0, gone = false;
    for (let t = 0; t < 4; t += 1 / 60) {
      clock += 1000 / 60; const z0 = car.z; car.z += car.vz / 60;
      const nose = car.z + car.hl + p.hw, d = nose - p.z;
      if (!gone && p.state !== 'fall' && Math.abs(p.x - car.x) < car.hw + p.hw && d > 0) { if (!people.nudge(p, 0, 1, d, car)) { car.z = z0; held++; } }
      step(1 / 60); if (p.state !== 'fall') inside = Math.max(inside, Math.abs(p.x - car.x) < car.hw ? car.z + car.hl - p.z : 0); else gone = true;
    }
    if (age) check(`retromarcia contro ${name}: si sposta o cade, l'auto non la attraversa`, (p.state === 'fall' || p.z > car.z + car.hl - .1 || Math.abs(p.x - 20) > car.hw) && inside < .25, `stato ${p.state}, dentro al più ${inside.toFixed(2)} m`);
    else check(`retromarcia contro ${name}: non cade mai`, p.state !== 'fall' && !p.rag && !p.dead && inside < .25, `stato ${p.state}, auto trattenuta ${held} volte`);
    ctx.movers.remove(car); people.drop(p);
  }
  performance.now = real;
}
check('nessun errore in console', !errors.length, errors.slice(0, 2).join(' | '));
console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto'); process.exit(failed ? 1 : 0);
