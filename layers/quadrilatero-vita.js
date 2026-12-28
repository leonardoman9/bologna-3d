// The life of the Quadrilatero by the hours, as in reality: the market opens at 6.30 (vans, traders at their stalls), is full from 9 to 14,
// thins out for lunch and the afternoon, and from 19 the aperitivo fills the tables of the bars until the small hours.
// Only people and vehicles of the ordinary APIs (ctx.people, ctx.traffic): nothing is drawn here. Everything degrades if an API is missing.
import { load, buffers } from '../lib/sound-bank.js';
import { T } from '../lib/vehicles.js';

const CAP = 60, NEAR = 150, MIN_D = 14, ENTRANCE = [142, 63];
const MULT = [.55, .85, 1.1, 1.3];                       // by the density menu level (Bassa .. Elevata)
const hourOf = ctx => (((ctx.time ?? 12) % 24) + 24) % 24;

// what the lanes hold at each hour: walkers, groups at stalls/entrance, sellers (0..1 of the stalls), seated people (0..1 of the seats), vans
function profile(h) {
  if (h >= 6.5 && h < 9) return { walk: 8, groups: 2, sell: .8, sit: 0, vans: 1, bag: .3 };
  if (h >= 9 && h < 14) return { walk: 26, groups: 6, sell: 1, sit: .1, vans: h < 10.5 ? 1 : 0, bag: .55 };
  if (h >= 14 && h < 16) return { walk: 12, groups: 5, sell: .45, sit: .35, vans: 0, bag: .3 };      // lunch at the Mercato di Mezzo and the bars
  if (h >= 16 && h < 19) return { walk: 14, groups: 3, sell: .25, sit: .3, vans: 0, bag: .45 };
  if (h >= 19 && h < 24) return { walk: 14, groups: 5, sell: 0, sit: 1, vans: 0, bag: 0 };           // aperitivo
  if (h < 1) return { walk: 6, groups: 3, sell: 0, sit: .6, vans: 0, bag: 0 };
  if (h < 6) return { walk: 2, groups: 0, sell: 0, sit: 0, vans: 0, bag: 0 };
  return { walk: 3, groups: 0, sell: 0, sit: 0, vans: 0, bag: 0 };
}

export async function add(ctx) {
  let Q = null, warned = false, tick = 1e9, seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const dist = (x, z, c) => Math.hypot(x - c.x, z - c.z);

  let faces = null, centre = { x: ENTRANCE[0], z: ENTRANCE[1] }, sellers = null, seats = null, spots = null, vanSpots = null;
  const walkers = [], groups = [], seated = [];       // walkers: handles; groups: {x,z,list}; seated: {seat, h}
  const vanSlots = [];
  const alive = h => !!h && h.alive !== false && ctx.people?.list?.includes(h.person ?? h);

  // ---- set up from what layers/quadrilatero.js exposes (it may build after us: retry on the first ticks)
  function prepare() {
    Q = ctx.quadrilatero; if (!Q?.list?.length || !Q.stalls) return false;
    faces = Q.list; let sx = 0, sz = 0; for (const f of faces) { sx += (f.a[0] + f.b[0]) / 2; sz += (f.a[1] + f.b[1]) / 2; } centre = { x: sx / faces.length, z: sz / faces.length };
    const nearFace = (x, z) => { let best = null, bd = 1e9; for (const f of faces) { const ex = f.b[0] - f.a[0], ez = f.b[1] - f.a[1], t = Math.max(0, Math.min(1, ((x - f.a[0]) * ex + (z - f.a[1]) * ez) / (f.L * f.L))), d = Math.hypot(x - f.a[0] - ex * t, z - f.a[1] - ez * t); if (d < bd) { bd = d; best = f; } } return best; };
    // traders stand behind the stall, towards the wall, looking out at the lane
    sellers = []; const S = Q.stalls;
    for (const [x, z] of [...S.fruit.flat(), ...S.fish]) { const f = nearFace(x, z); if (!f) continue; sellers.push({ x: x - f.n[0] * .9, z: z - f.n[1] * .9, yaw: Math.atan2(-f.n[0], -f.n[1]), h: null, k: rnd() }); }
    // seats at the bars' tables: facing the nearest table
    const tables = [...S.tableH, ...S.tableL]; seats = [];
    for (const [x, z] of [...S.stool, ...S.chair]) { let b = null, bd = 1e9; for (const t of tables) { const d = Math.hypot(t[0] - x, t[1] - z); if (d < bd) { bd = d; b = t; } } if (b && bd < 2.2) seats.push({ x, z, yaw: Math.atan2(-(b[0] - x), -(b[1] - z)), h: null, k: rnd() }); }
    // standing places: at the Mercato di Mezzo entrance, at some stalls and next to the tables
    spots = [{ x: ENTRANCE[0], z: ENTRANCE[1], g: null, lunch: true }, { x: ENTRANCE[0] + 3, z: ENTRANCE[1] - 2, g: null, lunch: true }];
    for (const [x, z] of [...S.fruit.flat(), ...S.fish]) { const f = nearFace(x, z); if (f && rnd() < .55) spots.push({ x: x + f.n[0] * 1.6, z: z + f.n[1] * 1.6, g: null, lunch: false }); }
    for (let i = 0; i < tables.length; i += 3) spots.push({ x: tables[i][0], z: tables[i][1], g: null, bar: true });
    // vans at the mouths of the Drapperie and Orefici (a little way in front of the first face of each)
    vanSpots = []; for (const st of ['drapperie', 'orefici']) { const f = faces.find(q => q.street === st); if (f) { const [x, z] = f.F.at(f.at(Math.min(5, f.L * .3)), 1.9); vanSpots.push({ x, z, yaw: Math.atan2(f.b[0] - f.a[0], f.b[1] - f.a[1]), v: null }); } }
    return true;
  }

  const lanePoint = out => {                          // a point of a lane, on the walking network if it can be found
    const f = faces[Math.floor(rnd() * faces.length)], [x, z] = f.F.at(f.at(rnd() * f.L), 1.2 + rnd() * 1.5), n = ctx.people?.nav?.nearest?.(x, z, 6);
    out.x = n ? n.x : x; out.z = n ? n.z : z; return out;
  };
  const P = { x: 0, z: 0 };

  // ---- vans: ordinary parked vehicles (as layers/moline.js), only while nobody is looking at them
  function park(s, want, cx, cz) {
    const t = ctx.traffic; if (!t?.make) return;
    const far = dist(s.x, s.z, { x: cx, z: cz }) > 40 || !t.seen?.(s.x, s.z);
    if (s.v && s.v !== 'taken' && (!t.dropped?.includes(s.v) || Math.hypot(s.v.x - s.x, s.v.z - s.z) > 3)) s.v = 'taken';
    if (s.v === 'taken' && Math.hypot(s.x - cx, s.z - cz) > 120) s.v = null;
    if (want) { if (!s.v && far && Math.hypot(s.x - cx, s.z - cz) < NEAR) { const v = t.make(T.van, s.x, s.z, s.yaw); if (!v) return; v.mode = 3; v.driver = false; v.flags = 0; t.reg(v, true); t.drop(v, true); s.v = v; } }
    else if (s.v && far) { if (s.v !== 'taken') { t.reg(s.v, false); t.drop(s.v, false); } s.v = null; }
  }

  // ---- people
  function prune(list) { for (let i = list.length - 1; i >= 0; i--) if (!alive(list[i])) list.splice(i, 1); }
  const letGo = h => { try { h.remove?.(); } catch { /* gone already */ } };
  function bagged(h, share) { try { const PART = ctx.people?.PART; if (PART && ctx.people.flag && rnd() < share) ctx.people.flag(h.person, PART.shopping, 1); } catch { /* look not supported */ } }

  function people(hour, cx, cz) {
    const pr = profile(hour), api = ctx.people; if (!api?.spawn) return;
    const m = MULT[Math.max(0, Math.min(3, Math.round(ctx.density ?? 1)))] * Math.min(1, ctx.weatherCrowd ?? 1);
    const here = dist(centre.x, centre.z, { x: cx, z: cz }) < NEAR + 60;
    prune(walkers); for (const g of groups) prune(g.list);
    for (let i = groups.length - 1; i >= 0; i--) if (!groups[i].list.length) { groups[i].spot.g = null; groups.splice(i, 1); }
    let total = walkers.length + seated.length; for (const g of groups) total += g.list.length; for (const s of sellers) if (alive(s.h)) total++;
    const cap = Math.min(CAP, Math.round(CAP * m));

    // far away or too many: let people go (they fade out, never pop in view)
    if (!here) { for (const h of walkers.splice(0)) letGo(h); for (const g of groups.splice(0)) { g.spot.g = null; g.list.forEach(letGo); } for (const s of seated.splice(0)) letGo(s.h); for (const s of sellers) { if (s.h) letGo(s.h); s.h = null; } for (const s of seats) s.h = null; return; }
    const wantWalk = Math.round(pr.walk * m);
    while (walkers.length > wantWalk) { const k = walkers.findIndex(h => Math.hypot(h.x - cx, h.z - cz) > 30); if (k < 0) break; letGo(walkers.splice(k, 1)[0]); }
    if (total > cap) return;
    for (let n = 0; n < 4 && walkers.length < wantWalk && total < cap; n++) {
      lanePoint(P); if (Math.hypot(P.x - cx, P.z - cz) < MIN_D) continue;
      const h = api.spawn({ x: P.x, z: P.z, yaw: rnd() * 6.28, crowd: true }); if (h) { walkers.push(h); total++; bagged(h, pr.bag); }
    }

    // traders at their stalls
    if (api.spawn) for (const s of sellers) {
      const want = s.k < pr.sell;
      if (s.h && !alive(s.h)) s.h = null;
      if (s.h && !want && Math.hypot(s.x - cx, s.z - cz) > 25) { letGo(s.h); s.h = null; }
      else if (!s.h && want && total < cap && Math.hypot(s.x - cx, s.z - cz) > MIN_D && Math.hypot(s.x - cx, s.z - cz) < NEAR) {
        const h = api.spawn({ x: s.x, z: s.z, yaw: s.yaw, why: 0, age: 1 }); if (h) { s.h = h; total++; h.set?.(s.x, s.z, s.yaw); h.setPose?.('stand'); }
      }
    }

    // groups: at the stalls and the Mercato di Mezzo entrance by day, at the tables in the evening
    if (api.spawnGroup) {
      const lunch = hour >= 12 && hour < 16, eve = hour >= 18.5 || hour < 1;
      for (const sp of spots) {
        if (sp.g) continue;
        const ok = sp.bar ? eve || lunch : sp.lunch ? hour >= 9 && hour < 23 : hour >= 7 && hour < 14.5 && !lunch;
        const d = Math.hypot(sp.x - cx, sp.z - cz); if (!ok || d < MIN_D || d > NEAR || groups.length >= pr.groups * m || total + 3 > cap) continue;
        if (rnd() > .5) continue;
        const list = api.spawnGroup({ x: sp.x, z: sp.z, size: 2 + Math.floor(rnd() * 3), student: sp.bar && eve && rnd() < .5, age: 1 });
        if (list?.length) { sp.g = list; groups.push({ spot: sp, list }); total += list.length; list.forEach(h => bagged(h, sp.bar ? 0 : pr.bag)); }
      }
      for (const g of groups) if (!g.spot.bar && hour >= 14.5 && !g.spot.lunch && g.list.length && dist(g.spot.x, g.spot.z, { x: cx, z: cz }) > 30) { g.list.forEach(letGo); g.spot.g = null; g.list = []; }
    }

    // aperitivo and lunch: people sitting at the bars' tables
    for (const s of seats) {
      const want = s.k < pr.sit && !(ctx.weather?.rain > .15), d = Math.hypot(s.x - cx, s.z - cz);
      if (s.h && !alive(s.h)) { const i = seated.findIndex(q => q.seat === s); if (i >= 0) seated.splice(i, 1); s.h = null; }
      if (s.h && !want && d > 25) { letGo(s.h); const i = seated.findIndex(q => q.seat === s); if (i >= 0) seated.splice(i, 1); s.h = null; }
      else if (!s.h && want && total < cap && d > MIN_D && d < NEAR && rnd() < .35) {
        const h = api.spawn({ x: s.x, z: s.z, yaw: s.yaw, why: hour > 17.5 ? 1 : 3, age: 1, student: false }); if (h) { s.h = h; seated.push({ seat: s, h }); total++; h.set?.(s.x, s.z, s.yaw); h.setPose?.('sit'); }
      }
    }
  }

  // ---- the murmur of the market: a looped recording already in the sound bank (sounds/crowd-3: a chatting square), by day near the lanes
  let murmur = null, murmurLoading = false;
  function sound(hour, cx, cz, dt) {
    const audio = ctx.audio, ac = audio?.context; if (!ac || !audio.output) return;
    const d = dist(centre.x, centre.z, { x: cx, z: cz }), want = audio.enabled && !document.hidden && d < 120 ? Math.max(0, 1 - d / 120) * (hour >= 8 && hour < 20 ? (hour >= 9 && hour < 14 ? 1 : .6) : hour >= 20 ? .4 : 0) * .22 : 0;
    if (!murmur) { if (want > 0 && !murmurLoading) { murmurLoading = true; load(ac, 'crowd-3').then(b => { if (!b) return; const src = ac.createBufferSource(), gain = ac.createGain(); src.buffer = b; src.loop = true; gain.gain.value = 0; src.connect(gain).connect(audio.bus?.('sfx') || audio.output); src.start(); murmur = { src, gain }; }).catch(() => {}); } return; }
    murmur.gain.gain.setTargetAtTime(want, ac.currentTime, .6);
  }

  let sndT = 0;
  return (dt) => {
    try {
      tick += dt; sndT += dt; const cam = ctx.camera?.position; if (!cam) return;
      if (sndT > .4) { const t = sndT; sndT = 0; if (Q) sound(hourOf(ctx), cam.x, cam.z, t); }
      if (tick < 1.5) return; tick = 0;
      if (!Q && !prepare()) return;
      const hour = hourOf(ctx), pr = profile(hour);
      if (vanSpots) vanSpots.forEach((s, i) => park(s, i < pr.vans, cam.x, cam.z));
      people(hour, cam.x, cam.z);
    } catch (e) { if (!warned) { warned = true; console.warn('quadrilatero-vita', e); } }
  };
}
