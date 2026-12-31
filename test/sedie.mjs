// node test/sedie.mjs — the chairs of a church (a floor at 1.2 m that only geo knows, over a slab of the building at 0):
// how high a chair reaches as it lies, a chair on its side staying on the floor, and vehicles driven through rows of them.
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('vendor/three.module.js', root).href, ctx) : next(spec, ctx) });
console.warn = () => {};
const THREE = await import('three'), { startPhysics } = await import('../lib/physics.js'), { indoorProps, registerProp, extent } = await import('../lib/indoor.js'), { floors } = await import('../lib/places.js');
const say = console.log, FL = 1.2, DT = +process.env.DT || 1 / 60; let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; say(`${ok ? 'ok  ' : 'NO  '} ${name}${more ? ` (${more})` : ''}`); };

// ---- how high it reaches
{ const p = { boxes: [[0, 0, 0, .22, .46, .22]], q: new THREE.Quaternion() }, want = [[0, .46], [30, .51], [60, .42], [90, .22], [120, .42], [180, .46]];
  const got = want.map(([a]) => { p.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), a * Math.PI / 180); extent(p); return [-p.lo, p.hi]; });
  check('ingombro a 0/30/60/90/120/180°', want.every(([, h], i) => Math.abs(got[i][0] - h) < .006 && Math.abs(got[i][1] - h) < .006), got.map(g => g[1].toFixed(2)).join(' ')); }

async function world(cars = []) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera); camera.position.set(0, FL + 1.7, -3);
  const geo = { height: () => 0, inBuilding: () => null, walls: { m: new Map(), near: () => [] }, posts: { m: new Map() }, solid: { near: () => [] } };
  floors(geo); geo.addFloor([0, 0], [1, 0], -40, 40, -40, 40, () => FL);
  const ctx = { scene, camera, geo, quality: 2, mode: 'walk', bus: { on() {}, emit() {} }, player: { x: 0, z: -3, yaw: 0, lift: 0, speed: 0 }, focus: new THREE.Vector3(),
    spaces: { support: () => 0 },      // the building's own ground slab, under the floor of the church
    movers: { near: (x, z, r, out = []) => { out.length = 0; for (const c of cars) out.push(c); return out; } } };
  await startPhysics(ctx); const indoor = indoorProps(ctx); indoor.start(); return { ctx, indoor };
}
function chair(ctx, x, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(.44, .92, .44), new THREE.MeshLambertMaterial()); m.position.set(x, FL + .46, z); ctx.scene.add(m); m.updateMatrixWorld(true);
  return registerProp(ctx, m, { mass: 5, vmax: 5.5 });
}
const bottom = p => p.at.y + extent(p).lo;

// ---- on its side
{ const { indoor, ctx } = await world(), p = chair(ctx, 0, 0); indoor.update(DT); indoor.body(p);
  p.q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2); p.rb.setRotation(p.q, true); p.at.set(0, FL + .25, 0); p.rb.setTranslation(p.at, true); indoor.wake(p);
  for (let t = 0; t < 5; t += DT) indoor.update(DT);
  check('sedia sdraiata: dopo 5 s il fondo è sul pavimento', Math.abs(bottom(p) - FL) < .03, `${bottom(p).toFixed(3)} m`); }

// ---- a punch and a blast among them: down on the floor, none through it
for (const [name, hit] of [['pugni', (indoor, l) => { for (const p of l.slice(0, 3)) indoor.punch({ x: p.at.x, y: p.at.y, z: p.at.z }, 2); }], ['scoppio', indoor => indoor.impact({ x: 0, z: 1.5, r: 3, mass: 400, vx: 8, vz: 0 })]]) {
  const { indoor, ctx } = await world(), chairs = []; for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) chairs.push(chair(ctx, -1.65 + k * .66, r * 1.08));
  for (const p of chairs) p.floor = FL; for (let i = 0; i < 30; i++) indoor.update(DT); hit(indoor, chairs); for (let t = 0; t < 10; t += DT) indoor.update(DT);
  const moved = chairs.filter(p => p.moved), low = moved.filter(p => !chairs.some(o => o !== p && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < .8 && bottom(o) < bottom(p) - .1)).map(p => bottom(p) - FL);
  check(`${name}: le sedie restano sul pavimento`, moved.length > 0 && low.every(g => g > -.03 && g < .05) && moved.every(p => p.at.y > FL), `${moved.length} mosse, scarto ${Math.min(0, ...low).toFixed(2)}/${Math.max(0, ...low).toFixed(2)} m`);
}

// ---- vehicles through the rows: 6 rows of 6, 1.08 m apart and .66 m from each other
for (const [kind, hw, hl, h] of [['car', .87, 2, 1.45], ['bike', .36, .95, 1.1]]) for (const speed of [5, 10, 18]) {
  const car = { x: .1, z: -5, yaw: Math.PI, hw, hl, vx: 0, vz: 0, kind, ref: { t: { h, n: kind }, stepY: FL } }, cars = [car], { indoor, ctx } = await world(cars);
  const chairs = []; for (let r = 0; r < 6; r++) for (let k = 0; k < 6; k++) chairs.push(chair(ctx, -1.65 + k * .66, r * 1.08));
  let high = 0, deep = 0, frames = 0, inside = 0, slept = null; const corner = new THREE.Vector3();
  for (let t = 0; t < 16; t += DT) {
    const going = car.z < 10; car.vz = going ? speed : 0; if (going) car.z += speed * DT; ctx.camera.position.z = ctx.player.z = Math.min(car.z, 4);
    indoor.update(DT);
    let worst = 0;
    for (const p of chairs) { if (!p.moved) continue; extent(p); high = Math.max(high, p.at.y + p.hi - FL);
      // how far a corner of a chair is inside the outline of the vehicle, at the height of its body
      for (const [cx, cy, cz, x, y, z] of p.boxes) for (let k = 0; k < 8; k++) { corner.set(cx + (k & 1 ? x : -x), cy + (k & 2 ? y : -y), cz + (k & 4 ? z : -z)).applyQuaternion(p.q).add(p.at); const up = corner.y - FL; if (up > .25 && up < h) worst = Math.max(worst, Math.min(hw - Math.abs(corner.x - car.x), hl - Math.abs(corner.z - car.z))); } }
    deep = Math.max(deep, worst); frames++; if (worst > .1) inside++;
    if (!going && slept === null && chairs.every(p => !p.rb || p.rb.isFixed() || p.rb.isSleeping())) slept = t;
  }
  // one that has come to rest on top of another is where it should be: the floor is asked only of those with nothing under
  const moved = chairs.filter(p => p.moved), onOther = p => chairs.some(o => o !== p && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < .8 && bottom(o) < bottom(p) - .1);
  const piled = moved.filter(p => bottom(p) - FL > .05 && onOther(p)), gaps = moved.filter(p => !piled.includes(p)).map(p => bottom(p) - FL), lo = Math.min(0, ...gaps), hi = Math.max(0, ...gaps), name = `${kind === 'car' ? 'auto' : 'scooter'} a ${speed} m/s`;
  check(`${name}: sedie travolte, sul pavimento, nessuna a quota piazza`, moved.length > 2 && lo > -.03 && hi < .05 && moved.every(p => p.at.y > FL - .05), `${moved.length} mosse, scarto ${lo.toFixed(2)}/${hi.toFixed(2)} m${piled.length ? `, ${piled.length} appoggiate su un’altra` : ''}`);
  check(`${name}: non volano`, high < 2.5, `cima ${high.toFixed(2)} m`);
  check(`${name}: non attraversate`, inside <= 3, `dentro ${deep.toFixed(2)} m al peggio, oltre 0,1 m in ${inside} fotogrammi su ${frames}`);
  check(`${name}: tutte addormentate entro 12 s`, slept !== null && slept < 12 + 15 / speed, slept === null ? 'no' : `${slept.toFixed(1)} s`);
}
// ---- up and down the steps of an altar: chairs driven into them end on top, never inside
for (const speed of [5, 10, 18]) {
  const car = { x: .1, z: -5, yaw: Math.PI, hw: .87, hl: 2, vx: 0, vz: 0, kind: 'car', ref: { t: { h: 1.45 }, stepY: FL } }, { indoor, ctx } = await world([car]);
  const deck = z => FL + .3 * Math.max(0, Math.min(3, Math.floor((z - 4) / .6) + 1)); ctx.geo.floor = (x, z, y) => deck(z) <= (y ?? 0) + .75 ? deck(z) : FL;
indoor.addStairs({ base: FL, has: (x, z) => z > 4, boxes: [0, 1, 2].map(i => [0, FL + .3 * (i + 1), 4 + .6 * i + 10, 20, 10, 0]) });
  const chairs = []; for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) chairs.push(chair(ctx, -1.65 + k * .66, r * 1.08));
  for (let t = 0; t < 12; t += DT) { const going = car.z < 3; car.vz = going ? speed : 0; if (going) car.z += speed * DT; ctx.camera.position.z = ctx.player.z = Math.min(car.z, 3); indoor.update(DT); }
  const moved = chairs.filter(p => p.moved), onOther = p => chairs.some(o => o !== p && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < .8 && bottom(o) < bottom(p) - .1);
  const gap = moved.map(p => bottom(p) - deck(p.at.z)), sunk = Math.min(0, ...gap), up = moved.filter(p => p.at.z > 4).length, over = moved.filter(p => new THREE.Vector3(0, 1, 0).applyQuaternion(p.q).y < .5).length;
  check(`gradini, auto a ${speed} m/s: nessuna sedia sotto il piano`, sunk > -.32, `${moved.length} mosse, ${up} sui gradini, ${over} rovesciate, scarto peggiore ${sunk.toFixed(2)} m`);
}
// ---- the real steps of San Petronio's presbytery (five of .22 m, lib/sanpetronio-choir.js): chairs driven up them
{ const { deck: alt, STEPS } = await import('../lib/sanpetronio-choir.js'), M = 31.93;
  for (const speed of [3, 5, 10, 18]) {
    const car = { x: .1, z: -5, yaw: Math.PI, hw: .87, hl: 2, vx: 0, vz: 0, kind: 'car', ref: { t: { h: 1.45 }, stepY: FL } }, { indoor, ctx } = await world([car]);
    const deck = (x, z) => FL + alt(M + x, STEPS + z - 4); ctx.geo.floor = (x, z, y) => deck(x, z) <= (y ?? 0) + .75 ? deck(x, z) : FL;
    if (!process.env.SENZA_GRADINI) indoor.addStairs({ base: FL, has: (x, z) => alt(M + x, STEPS + z - 4) > 0, boxes: [0, 1, 2, 3, 4].map(i => i < 4 ? [0, FL + .22 * (i + 1), 4 + .4 * i + .2, 8.7, .2, 0] : [0, FL + 1.1, 15.6, 8.7, 10, 0]) });
    const chairs = []; for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) chairs.push(chair(ctx, -1.65 + k * .66, r * 1.08));
    // the car leaves once through: what is checked is where the chairs lie, not what rests on its bonnet
    for (let t = 0; t < 14; t += DT) { const going = car.z < 4.5; car.vz = going ? speed : 0; if (going) car.z += speed * DT; else car.hw = car.hl = 0; ctx.camera.position.z = ctx.player.z = Math.min(car.z, 3); indoor.update(DT); }
    const awake = chairs.filter(p => p.rb && !p.rb.isFixed() && !p.rb.isSleeping()).length, was = chairs.map(p => p.at.clone()); let dance = 0;
    for (let t = 0; t < 3; t += DT) { indoor.update(DT); chairs.forEach((p, i) => { dance = Math.max(dance, p.at.distanceTo(was[i])); }); }
    check(`gradini veri dell'altare, auto a ${speed} m/s: dopo 14 s tutte ferme`, !awake && dance < .01, `${awake} sveglie, spostamento ${dance.toFixed(3)} m`);
    const moved = chairs.filter(p => p.moved), onOther = p => chairs.some(o => o !== p && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < .8 && bottom(o) < bottom(p) - .1);
    const gap = p => bottom(p) - deck(p.at.x, p.at.z), air = moved.filter(p => gap(p) > .12 && bottom(p) > deck(p.at.x, p.at.z + .46) + .04 && !onOther(p)), sunk = moved.filter(p => { let deep = 0; const c = new THREE.Vector3();      // (corners inside the stone: a chair may lean on a step with its feet on the one below)
      for (const [cx, cy, cz, x, y, z] of p.boxes) for (let k = 0; k < 8; k++) { c.set(cx + (k & 1 ? x : -x), cy + (k & 2 ? y : -y), cz + (k & 4 ? z : -z)).applyQuaternion(p.q).add(p.at); const d = STEPS + c.z - 4, into = alt(M + c.x, d) ? Math.min(FL + alt(M + c.x, d) - c.y, d > STEPS + 1.6 ? d - STEPS - 1.6 : (d - STEPS) % .4) : 0; deep = Math.max(deep, into); } p.deepIn = deep; return deep > .08; });
    check(`gradini veri dell'altare, auto a ${speed} m/s: nessuna sedia dentro gli scalini o a mezz'aria`, moved.length > 2 && !air.length && !sunk.length, `${moved.length} mosse, ${moved.filter(p => p.at.z > 4).length} sui gradini, ${sunk.length} dentro, ${air.length} in aria, al peggio ${Math.max(0, ...moved.map(p => p.deepIn || 0)).toFixed(2)} m`);
  }
}
say(failed ? `${failed} prove non passate` : 'tutto a posto'); process.exit(failed ? 1 : 0);
