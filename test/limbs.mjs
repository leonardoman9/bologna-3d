// node test/limbs.mjs — blood and severed limbs without a browser: the setting, the protection of children, the marks, the
// pieces. It does not see what is drawn.
import { scene } from './folla-scene.mjs';
const { setGore, LOOK } = await import('../lib/gore.js'), { pieces, HEAD, ARM_L, ARM_R, LEG_L, LEG_R } = await import('../lib/limbs.js'), { ROW } = await import('../lib/people-shader.js');
let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
let seed = 3; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const S = await scene(), { geo, people, step, ctx } = S, blood = people.blood;
const spawn = (x, z, age = 1) => { const h = people.spawn({ x, z, age }); h.release(); step(.05); return h.person; };      // (released: an ordinary passer-by)
const bloodied = () => blood.count + blood.live + blood.spurting;

{ // the marks: only what changed is sent
  blood.clear(); blood.mark(1, 0, 1, .3); step(.02);
  const r = blood.marks.instanceMatrix.updateRanges, floats = r.reduce((a, q) => a + q.count, 0);
  check('al via una macchia si manda un blocco, non tutto l\'elenco', r.length >= 1 && floats <= 2 * 32 * 16, `${floats} numeri su ${blood.max * 16}`);
  blood.marks.instanceMatrix.updateRanges.length = 0; blood.pool(3, 0, 3, .05); step(.3);
  check('una pozza che cresce manda solo il suo blocco', blood.marks.instanceMatrix.updateRanges.reduce((a, q) => a + q.count, 0) <= 32 * 16);
}
{ // a wall and a floor that open take their marks with them
  blood.clear();
  const surfaces = { w: { a: [0, 0], b: [4, 0], thickness: .4 }, s: { y1: 0 } }, holes = { w: [{ polygon: [[1, .5], [2, .5], [2, 2], [1, 2]] }], s: [{ polygon: [[9, 9], [11, 9], [11, 11], [9, 11]] }] };
  let tell; ctx.breach = { store: { onChange: f => (tell = f, () => {}), get: id => surfaces[id], openings: id => holes[id] } }; step(.05);
  const wall = (x, y) => { blood.splash({ x, y, z: 0, vx: 0, vy: 0, vz: -1, nx: 0, nz: 1, fl: 0 }, .08); };
  wall(1.5, 1.2); wall(3.2, 1.2); blood.mark(10, 0, 10, .3); blood.mark(14, 0, 10, .3); const n = blood.count;
  tell({ type: 'commit', ids: ['w', 's'] }); step(.05);
  const left = blood.list.filter(q => q.on).map(q => q.x.toFixed(1));
  check('muro o pavimento aperto: spariscono solo le macchie lì sopra', n === 4 && blood.count === 2 && left.includes('3.2') && left.includes('14.0'), `restano ${left.join(', ')}`);
  ctx.breach = undefined;
  blood.clear(); blood.mark(20, 0, 20, .3); blood.mark(26, 0, 20, .3); ctx.craters = { list: [{ x: 20, z: 20, r: 1.5, base: 0, impacts: 1 }] }; step(.05);
  check('cratere: le macchie nel buco spariscono', blood.count === 1); ctx.craters = undefined;
}
{ // the setting
  const hit = level => { setGore(level); blood.clear(); seed = 11; const p = spawn(30, 0); people.hurt(p, 60, 1, 0); step(.4); const r = { p, n: bloodied(), stain: p.row[ROW.blood], hp: p.hp }; people.drop(p); return r; };
  const full = hit('full'), light = hit('light'), off = hit('off');
  check('«Leggero» è circa la metà di «Completo»', light.n < full.n * .7 && light.n > full.n * .25 && Math.abs(light.stain / full.stain - .5) < .05, `${full.n} e ${light.n}; vestiti ${full.stain.toFixed(2)} e ${light.stain.toFixed(2)}`);
  check('«No»: niente sangue, ferite uguali', off.n === 0 && off.stain === 0 && off.hp === full.hp);
  setGore('full'); const p = spawn(30, 0); for (let i = 0; i < 20; i++) { p.hurtAt = -9; people.hurt(p, 30, 1, 0); }
  check('i vestiti si fermano al limite', Math.abs(p.row[ROW.blood] - LOOK.clothes) < 1e-6, p.row[ROW.blood].toFixed(2));
  step(1); const before = bloodied(); setGore('off'); step(.1);
  check('spento a metà: ciò che c\'è sparisce', before > 0 && bloodied() === 0 && p.row[ROW.blood] === 0); setGore('full'); people.drop(p);
}
{ // which blow takes what off, and from whom
  blood.clear();
  const many = (amount, how, h = 1, o = {}) => { let none = 0, one = 0, two = 0, heads = 0, legs = 0, wrong = 0; for (let n = 0; n < 200; n++) { const p = spawn(-40, 20, o.age ?? 1); o.before?.(p); p.hurtAt = -9; const alive = () => !p.dead && p.cut; people.hurt(p, amount, 1, 0, h, how); if (alive()) wrong++; const k = pieces(p.cut || 0); if (k === 0) none++; else if (k === 1) one++; else two++; if (p.cut & HEAD) heads++; if (p.cut & (LEG_L | LEG_R)) legs++; if (k > 2) wrong++; people.drop(p); } return { none, one, two, heads, legs, wrong }; };
  const near = many(130, 'explosion'), point = many(160, 'explosion'), far = many(110, 'explosion');
  check('scoppio vicino: un arto; da 150 in su due; lontano niente', near.one === 200 && point.two === 200 && far.none === 200 && near.wrong + point.wrong === 0 && near.heads < 30, `teste ${near.heads}/200`);
  const head = many(110, 'bullet', 1.7), chest = many(110, 'bullet', 1.1);
  check('Magnum: la testa circa una volta su due, al petto niente', head.heads > 70 && head.heads < 130 && chest.none === 200, `${head.heads}/200`);
  const tram = many(300, 'tram'), fast = many(300, 'fast');
  check('tram o oltre 90 km/h: una gamba circa una volta su tre', tram.legs > 40 && tram.legs < 95 && fast.legs > 40 && fast.legs < 95 && tram.two === 0, `${tram.legs} e ${fast.legs}/200`);
  let any = 0; for (const how of ['fist', 'fire', 'glass', undefined]) any += 200 - many(300, how, 1.7).none;
  check('pugni, fuoco, oggetti e urti normali: niente, mai', any === 0);
  check('chi è vivo non perde niente', many(60, 'bullet', 1.7).none === 200);
  check('chi serve alla storia resta intero', many(300, 'explosion', 1, { before: p => p.talkName = 'Nina' }).none === 200);
  for (const level of ['light', 'off']) { setGore(level); check(`«${level}»: nessun pezzo`, many(300, 'explosion').none === 200); } setGore('full');
  const p = spawn(0, -10); for (let i = 0; i < 6; i++) { p.hurtAt = -9; people.hurt(p, 300, 1, 0, 1, 'explosion'); }
  check('anche con sei scoppi, al più due pezzi', pieces(p.cut) === 2); step(3); const after = bloodied();
  check('il moncone dà i suoi fiotti e smette', p.spurts === 0 && after > 0);
  const cut = p.cut; step(12); check('il corpo resta mutilato e fermo, con le braccia al loro posto nel disegno', p.cut === cut && p.row[ROW.stride] === -cut && !p.rag, `stride ${p.row[ROW.stride]}`);
  setGore('light'); step(.1); check('abbassato a «Leggero», tornano interi', !p.cut); setGore('full'); people.drop(p);
  const q = spawn(-40, 28); check('chi riusa il posto torna intero', !q.cut); people.drop(q);
}
{ // spatter round a hard blow
  blood.clear(); const spots = []; ctx.vehiclePunch = { splash: (...a) => spots.push(a) };
  const p = spawn(0, -14), grown = [.8, 1.0, 1.2, 1.3].map((d, i) => spawn(d, -14 + (i - 1.5) * .25)), kid = spawn(.7, -14, 0), back = spawn(-1, -14);
  p.hurtAt = -9; people.hurt(p, 80, 1, 0);
  const red = grown.filter(q => Math.abs(q.row[ROW.blood] - .15) < 1e-6).length;
  check('schizzi: al più tre adulti davanti, mai un bambino né chi sta dietro', red === 3 && kid.row[ROW.blood] === 0 && back.row[ROW.blood] === 0 && spots.length === 1, `${red} macchiati`);
  for (const q of [p, ...grown, kid, back]) people.drop(q); ctx.vehiclePunch = undefined; blood.clear();
}
{ // a maimed body on the shoulder: taken, put down, thrown
  const p = spawn(0, -12); p.hurtAt = -9; people.hurt(p, 170, .3, -1, 1, 'explosion'); step(6); const cut = p.cut, J = new Float32Array(39);
  const lift = () => { const ok = people.hold(p); p.y = 10; people.joints(p, J); p.y = 0; people.posed(p, J); step(.3); return ok; };
  const a = lift(); people.letGo(p, 0, 0, 0); step(6); const b = lift(); people.letGo(p, 0, 2, -4); step(6);
  check('un corpo mutilato si prende, si posa, si lancia e resta com\'era', a && b && !p.held && !p.rag && p.cut === cut && p.row[ROW.stride] === -cut);
  people.drop(p); people.limbs.clear(); blood.clear();
}
// ---- the pieces
const limbs = people.limbs, on = () => limbs.list.filter(q => q.on);
const gap = q => Math.max(q.x[1] - q.r - q.floor[0], q.x[4] - q.r - q.floor[1]), sunk = q => Math.min(q.x[1] - q.r - q.floor[0], q.x[4] - q.r - q.floor[1]);
const tear = (x, z) => { const p = spawn(x, z); p.hurtAt = -9; people.hurt(p, 170, .3, -1, 1, 'explosion'); return p; };
for (const [name, x, z, floor] of [['in piano', 0, -12, () => 0], ['su una scala', 11, -11.5, null], ['sotto terra', -11, -12, () => -3]]) {
  if (name === 'su una scala') geo.addSurface((x, z) => x > 8 && x < 14 ? Math.max(0, Math.min(12, Math.ceil((-10 - z) / .3))) * .16 : 0);
  if (name === 'sotto terra') geo.addStorey({ id: 'giu', has: (x, z) => x > -16 && x < -6 && z < -7 && z > -18, cut: () => false, floor: (x, z, y) => -3 <= y + .75 ? -3 : null });
  limbs.clear(); let worst = 0, hang = 0, awake = 0, other = 0;
  for (let n = 0; n < 5; n++) {
    const h = people.spawn({ x, z, age: 1 }); h.release(); const p = h.person; if (name === 'sotto terra') { p.own = { floor: () => -3 }; p.deep = true; p.fl = -3; } step(.05); p.hurtAt = -9; people.hurt(p, 170, .3, -1, 1, 'explosion');
    step(4.2); for (const q of on()) { if (!q.asleep) awake++; worst = Math.min(worst, sunk(q)); hang = Math.max(hang, Math.min(q.x[1] - q.r - q.floor[0], q.x[4] - q.r - q.floor[1])); if (name === 'sotto terra' && q.x[1] > -2) other++; }
    p.own = null; people.drop(p);
  }
  check(`pezzi ${name}: fermi entro 4 s, sul pavimento, al loro piano`, on().length > 0 && !awake && !other && worst > -.03 && hang < .03, `${on().length} pezzi, ${awake} svegli, dentro ${(worst * -100).toFixed(1)} cm, sospesi ${(hang * 100).toFixed(1)} cm`);
}
{
  limbs.clear(); let low = 0; geo.addSurface((x, z) => Math.hypot(x - 30, z + 30) < 6 ? low : 0); low = 1; const p = tear(30, -30); step(4.2);
  const q = on()[0], before = q.x[1]; low = 0; step(2);
  check('tolto il pavimento, il pezzo cade', before > .9 && q.x[1] < .2, `da ${before.toFixed(2)} a ${q.x[1].toFixed(2)} m`);
  const car = { kind: 'car', x: q.x[0], z: q.x[2] + 3, yaw: 0, hw: .9, hl: 2.1, vx: 0, vz: -6, ref: {} }; ctx.movers.add(car); const x0 = q.x[2];
  for (let t = 0; t < .6; t += 1 / 60) { car.z -= 6 / 60; step(1 / 60); } ctx.movers.remove(car);
  check('un\'auto che passa lo sveglia e lo sposta', Math.abs(q.x[2] - x0) > .5, `${Math.abs(q.x[2] - x0).toFixed(1)} m`); people.drop(p);
}
for (const [quality, cap] of [[0, 4], [1, 8], [2, 12]]) { limbs.clear(); ctx.quality = quality; for (let i = 0; i < 9; i++) people.drop(tear(i * 2 - 9, -8)); check(`qualità ${quality}: al più ${cap} pezzi`, on().length === cap && limbs.n === cap); }
{
  setGore('off'); step(.1); check('«No» li toglie tutti', limbs.n === 0 && !on().length); setGore('full');
  const m = () => { globalThis.gc?.(); return process.memoryUsage().heapUsed; }; const m0 = m();
  for (let i = 0; i < 300; i++) { const p = tear(i % 9 - 4, -9); step(1 / 30); people.drop(p); } step(5); const grown = (m() - m0) / 1e6;
  check('trecento mutilati: pezzi nel tetto, memoria stabile', limbs.n <= 12 && (!globalThis.gc || grown < 12), `${grown.toFixed(1)} MB`); limbs.clear();
}
// ---- children: ten thousand blows of every kind, at every level
{
  blood.clear(); let blows = 0, bad = 0;
  const kids = []; for (let i = 0; i < 6; i++) kids.push(spawn(40 + i * 1.5, 0, 0));
  const P = ctx.player;
  for (const level of ['full', 'light', 'off']) {
    setGore(level);
    for (let n = 0; n < 3400; n++) {
      const p = kids[n % kids.length], a = Math.random() * 6.28, dx = Math.cos(a), dz = Math.sin(a), amount = 5 + Math.random() * 250; p.hurtAt = -9;
      switch (n % 9) {
        case 0: people.hurt(p, amount, dx, dz, Math.random() * 1.8, 'explosion'); break;
        case 1: people.hurt(p, amount, dx, dz, 1.7, 'bullet'); break;
        case 2: people.hurt(p, amount, dx, dz, 1, ['fist', 'fire', 'glass', 'tram', 'train', 'fast'][n % 6]); break;
        case 3: people.knock(p, dx * 9, dz * 9, 0, { h: 1, spread: 1, base: .5, up: 1 }); break;
        case 4: people.hitByVehicle(p, dx * 30, dz * 30); break;
        case 5: people.blow(p, 1.6, dx, dz, amount); break;
        case 6: ctx.bus.emit('runover', { person: p, vx: dx * 30, vz: dz * 30 }); break;
        case 7: P.x = p.x - dx; P.z = p.z - dz; people.punch(Math.atan2(-dx, -dz), 0, n & 1 ? 'highkick' : 'cross'); people.dropkick(dx, dz); break;
        case 8: ctx.bus.emit('impact', { x: p.x, z: p.z, vx: dx * 20, vz: dz * 20, r: 2, by: 'explosion' }); break;
      }
      blows++; if (n % 40 === 0) step(1 / 60);
      for (const q of kids) if (q.hp !== 100 || q.dead || q.rag || q.state === 'fall' || q.row[ROW.blood] !== 0 || q.cut) bad++;
    }
  }
  setGore('full'); step(1);
  check(`bambini: ${blows} colpi di ogni tipo ai tre livelli, niente ferite, cadute, sangue, macchie o pezzi`, blows >= 10000 && bad === 0 && bloodied() === 0, `${bad} violazioni, sangue ${bloodied()}`);
  for (const p of kids) people.drop(p);
}
console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto'); process.exit(failed ? 1 : 0);
