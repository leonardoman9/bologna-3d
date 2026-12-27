// Runs inside the game. Traffic is stepped by hand (no drawing in between), with a fixed random sequence.
export default async function (b) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), T = b.traffic, G = T.graph, { boxes } = await import('../lib/vehicle-hit.js'), { T: TY } = await import('../lib/vehicles.js'), { CAR, HIDDEN } = await import('../lib/roadgraph.js');
  const random = Math.random; let seed = 1; const reseed = n => { seed = n; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; };
  const lines = [], hit = { d: 0, nx: 0, nz: 0, x: 0, z: 0 }, o = {}; let ok = true;
  b.setTime(11);
  const streets = async two => {
    await G.ensure(0, 0, 1200);
    const l = G.near(0, 0, 1200, []).filter(e => e.flags & CAR && !(e.flags & HIDDEN) && e.L > 75 && e.L < 220 && e.lf === 1 && e.lb === (two ? 1 : 0) && !e.sig.length).sort((a, c) => a.id - c.id);
    return l.filter(e => { const p = G.lane(e, 1, 0); for (let s = 5; s < p.L; s += 8) { p.at(s, o); if (!b.geo.free(o.x, o.z, 1.2)) return false; } return p.L > 70; });
  };
  const vehicles = () => [...T.cars.filter(v => !v.hid), ...T.dropped];
  const overlaps = f => { const l = vehicles().filter(v => Math.hypot(v.x - f.x, v.z - f.z) < 90); let n = 0; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if ((l[i].x - l[j].x) ** 2 + (l[i].z - l[j].z) ** 2 < (l[i].hl + l[j].hl) ** 2 && boxes(l[i].m, l[j].m, hit) && hit.d > .15) n++; return n; };
  const scene = async e => {
    T.paused = true; const p = G.lane(e, 1, 0); p.at(p.L - 14, o); const x = o.x, z = o.z, yaw = Math.atan2(o.dx, o.dz);
    b.placePlayer(x, z, yaw); await sleep(2500);
    for (const v of [...T.cars]) T.kill(v); for (const v of [...T.dropped]) { T.reg(v, false); T.drop(v, false); }
    const mine = [];
    for (let k = 0; k < 6; k++) { const s = p.L - 24 - k * 9; if (s < 3) break; const v = T.make(k % 3 === 2 ? TY.suv : TY.hatch, 0, 0, 0, (k + 1) / 8); T.follow(v, p, s); v.v = 4; T.cars.push(v); T.reg(v, true); T.sync(v); mine.push(v); }
    return { p, x, z, mine };
  };
  const stand = async (two, n) => {
    reseed(11 + n); const list = await streets(two), e = list[n % list.length]; if (!e) { lines.push('no street'); ok = false; return; }
    const { x, z, mine } = await scene(e), turned = T.stats.turned || 0, gotOut = T.stats.left || 0, still = new Map(); let behind = 0, waiting = 0, queue = 0, ov = 0, longest = 0, last = 0, horns = 0; const on = () => horns++; b.bus.on('horn', on);
    for (let i = 0; i < 75 * 30; i++) {
      T.simulate(1 / 30);
      if (i % 30) continue;
      let q = 0; for (const v of T.cars) { if (v.hid || Math.hypot(v.x - x, v.z - z) > 90) continue; const stopped = Math.hypot(v.vx, v.vz) < .35 && v.why !== 1; const t = stopped ? (still.get(v) || 0) + 1 : 0; still.set(v, t); if (t >= 3) q++; longest = Math.max(longest, t); }
      let h = 0; for (const [v, t] of still) { if (t < 3 || v.dead || !T.cars.includes(v)) continue; let r = v.by?.ref, g = 0; while (r?.q && g++ < 40) r = r.by?.ref; if (r === 'player') h++; }
      behind = Math.max(behind, h); waiting = h; queue = Math.max(queue, q); last = q; ov = Math.max(ov, overlaps({ x, z }));
      if (i % 450 === 0) await sleep(0);
    }
    const left = mine.filter(v => !v.dead && T.cars.includes(v) && Math.hypot(v.vx, v.vz) < .35 && Math.hypot(v.x - x, v.z - z) < 60).length;
    const name = `${two ? 'two-way' : 'one-way'} ${e.id} (${e.w.toFixed(1)} m)`;
    lines.push(`block ${name}: behind me max ${behind}, at 75 s ${waiting}; stopped within 90 m max ${queue}, at 75 s ${last}; own cars still sitting ${left}/${mine.length}; longest wait ${longest} s; overlaps max ${ov}; turned ${(T.stats.turned || 0) - turned}, got out ${(T.stats.left || 0) - gotOut}; horns ${horns}`);
    if (ov > 1 || waiting > 3) ok = false;
  };
  const fire = async (two, n) => {
    reseed(91 + n); const list = await streets(two), e = list[n % list.length]; const { p, mine } = await scene(e);
    for (let i = 0; i < 30; i++) T.simulate(1 / 30);
    p.at(p.L - 30, o); const x = o.x - o.dz * 5, z = o.z + o.dx * 5; const d0 = new Map(T.cars.map(v => [v, Math.hypot(v.x - x, v.z - z)])), v0 = new Map(T.cars.map(v => [v, Math.hypot(v.vx, v.vz)])), seen = new Set(); const near = T.cars.filter(v => d0.get(v) < 40 && !v.hid);
    const left0 = T.stats.left || 0; let ov = 0; b.bus.emit('bang', { x, z, r: 45, kind: 'shot' });
    for (let i = 0; i < 8 * 30; i++) { T.simulate(1 / 30); for (const v of near) if (Math.hypot(v.vx, v.vz) > Math.max(9, v0.get(v) + 3) || v.man || !v.driver && v.driver !== undefined) seen.add(v); if (i % 30 === 0) ov = Math.max(ov, overlaps({ x, z })); }
    lines.push(`fire ${two ? 'two-way' : 'one-way'} ${e.id}: ${seen.size}/${near.length} drivers reacted, ${(T.stats.left || 0) - left0} left the car; overlaps max ${ov}`);
    if (ov > 1 || near.length && seen.size < near.length * .5) ok = false;
  };
  for (let n = 0; n < 3; n++) { await stand(true, n); await stand(false, n); }
  for (let n = 0; n < 3; n++) { await fire(true, n); await fire(false, n); }
  Math.random = random; T.paused = false;
  return { ok, lines };
}
