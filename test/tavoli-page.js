// Runs inside the game (test/tavoli.mjs, or from tools/vivo.mjs): every outdoor table, chair and seated person of the city,
// in the evening, place by place, then again after leaving and coming back and after the furniture has been knocked about.
// Measured on what is drawn: the lowest vertex of a chair or table against the paving under it.
const TOL = .06, CELL = 45;
// Làbas' hall has a plank floor drawn 10 cm over geo.floor, and a sofa on it: indoors, not a matter for this check
const KNOWN = [[900.8, 28.8]];
// only: [[x, z]] visits just the places near those points
export default async function (b, only = null) {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), G = b.geo, S = b.sit, H = (x, z) => G.height(x, z);
  const ground = (x, z, rel = 0) => H(x, z) + (G.floor(x, z, rel + .1) || 0);
  // (the station's platforms and trains have floors of their own and are not café furniture: left out)
  const station = (x, z) => z < -1280 && Math.abs(x) < 800;
  const outdoor = (x, z) => !station(x, z) && !G.inBuilding(x, z) && !G.walkIn.some(f => f(x, z));
  const all = () => {
    const found = new Set();
    for (let x = -1500; x <= 1500; x += 5) for (let z = -1500; z <= 1500; z += 5) for (const p of S.providers) p(x, z, 0, s => { if (!/binari/.test(s.venue?.name) && outdoor(s.x, s.z) && Math.abs(S.floorOf(s) - H(s.x, s.z)) < 1.5) found.add(s); });
    return [...found];
  };
  b.setTime(20.5); await sleep(500);
  // the places: every seat of the layers, plus every chair of the street data, in squares of CELL metres
  const cells = new Map(), mark = (x, z) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { x: 0, z: 0, n: 0 }); c.x += x; c.z += z; c.n++; };
  for (const s of all()) mark(s.x, s.z);
  // the street's own café furniture, all of it from the map data: what it stands on (layers/streetlife.js, o.fl) against the
  // paving there. Every place where the paving is raised is visited, and one in eight of the others
  const street = [], squares = new Map();
  for (const k of new Set(b.traffic.graph.exists)) { let d; try { d = await b.json('props/' + k); } catch { continue; } for (const [key, v] of Object.entries(d)) { const [i, j] = key.split(',').map(Number); for (const type of ['chair', 'table']) { const a = v.p?.[type] || []; for (let n = 0; n < a.length; n += 4) { const x = i * 500 + a[n] / 100, z = j * 500 + a[n + 1] / 100; if (!outdoor(x, z)) continue; street.push([type, x, z]); const q = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); (squares.get(q) || squares.set(q, []).get(q)).push([x, z]); } } } }
  let skip = 0; for (const l of squares.values()) if (l.some(([x, z]) => (G.floor(x, z) || 0) > .04) || skip++ % 8 === 0) for (const [x, z] of l) mark(x, z);
  const drawnGap = p => {
    let low = null;
    for (const s of p.parts) if (s.verts) {
      const g = s.mesh.geometry, P = g.attributes.position, a = g.attributes.aGround, m = s.mesh.matrixWorld.elements;
      for (let i = 0; i < s.verts.length; i++) { const k = s.verts[i], x = P.getX(k), y = P.getY(k), z = P.getZ(k), wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
        const level = a && a.getX(k) > 0 ? a.getX(k) - 4096 : H(wx, wz), d = wy + level - ground(wx, wz); if (low === null || d < low) low = d; }
    }
    return low ?? p.floor - ground(p.x, p.z);
  };
  const tableAt = t => b.indoorProps.props.find(p => Math.abs(p.x - t.x) < p.rx + .05 && Math.abs(p.z - t.z) < p.rz + .05 && p.height < 1.45 && p.height > .5 && Math.abs(p.floor - H(p.x, p.z)) < 1.5 && Math.abs(drawnGap(p)) < 1);      // (a sign hung high over a table is not it)
  const seen = { seats: new Set(), chairs: new Set(), tables: new Set(), people: new Set() }, out = [];
  const count = { sedie: [0, 0], tavoli: [0, 0], 'posti a sedere': [0, 0], 'persone sedute': [0, 0] };
  const note = (kind, x, z, gap, when, bad = Math.abs(gap) > TOL) => { if (KNOWN.some(([u, v]) => Math.hypot(x - u, z - v) < .2)) return; count[kind][0]++; if (bad) { count[kind][1]++; out.push({ kind, at: [+x.toFixed(1), +z.toFixed(1)], gap: +gap.toFixed(2), when }); } };
  const once = (set, key, when) => { const k = when + ':' + key; if (set.has(k)) return false; set.add(k); return true; };
  let ids = new Map(); const id = o => ids.get(o) ?? (ids.set(o, ids.size), ids.size - 1);
  async function look(c, when) {
    const near = (x, z) => Math.hypot(x - c.x, z - c.z) < CELL, seats = [];
    for (const p of S.providers) p(c.x, c.z, H(c.x, c.z), s => { if (near(s.x, s.z) && !/binari/.test(s.venue?.name) && outdoor(s.x, s.z)) seats.push(s); });
    for (let x = c.x - CELL; x <= c.x + CELL; x += 4) for (let z = c.z - CELL; z <= c.z + CELL; z += 4) for (const p of S.providers) p(x, z, ground(x, z), s => { if (near(s.x, s.z) && !/binari/.test(s.venue?.name) && outdoor(s.x, s.z) && !seats.includes(s)) seats.push(s); });
    for (const s of seats) {
      const f = S.floorOf(s) - H(s.x, s.z); if (Math.abs(f) > 1.5 || s.gone?.()) continue;
      if (once(seen.seats, id(s), when)) note('posti a sedere', s.x, s.z, H(s.x, s.z) + f - ground(s.x, s.z, f), when);
      const chair = S.propUnder(s); if (chair && chair.height > .2 && !chair.moved && Math.abs(drawnGap(chair)) < 1 && once(seen.chairs, id(chair), when)) note('sedie', chair.x, chair.z, drawnGap(chair), when);
      const table = s.table && tableAt(s.table); if (table && table !== chair && !table.moved && once(seen.tables, id(table), when)) note('tavoli', table.x, table.z, drawnGap(table), when);
    }
    // the street's own café furniture: instances, standing at o.fl over the ground
    for (const o of b.props.near(c.x, c.z, CELL, [])) if ((o.type === 'chair' || o.type === 'table') && o.state === 0 && outdoor(o.x, o.z) && once(seen[o.type === 'chair' ? 'chairs' : 'tables'], id(o), when))
      note(o.type === 'chair' ? 'sedie' : 'tavoli', o.x, o.z, H(o.x, o.z) + (o.fl || 0) - ground(o.x, o.z), when);
    const sit = b.people.POSE.sit, doubt = [];
    const measure = p => {
      const q = p.home || p; if (!p.on || p.hidden || (p.home ? p.home.base : p.base) !== sit || !near(q.x, q.z) || !outdoor(q.x, q.z) || p.state === 'fall' || p.own || p.fl === undefined) return null;      // (no fl: not drawn yet)
      const feet = H(q.x, q.z) + (p.fl || 0) + q.y; if (Math.abs(feet - H(q.x, q.z)) > 1.5) return null;
      let seat = null, d = .6; for (const s of seats) { const k = Math.hypot(s.x - q.x, s.z - q.z); if (k < d) { d = k; seat = s; } }
      const chair = seat && S.propUnder(seat); if (chair?.moved) return null;
      const under = chair && chair.height > .2 ? drawnGap(chair) : 0, gap = seat ? feet - (S.floorOf(seat) + under) : feet - ground(q.x, q.z, feet - H(q.x, q.z));
      return { x: q.x, z: q.z, gap, bad: Math.abs(gap) > TOL + .02 || Math.abs(feet - ground(q.x, q.z)) > .1 };
    };
    for (const p of b.people.list) { const m = measure(p); if (!m || !once(seen.people, p.id + ':' + p.gen, when)) continue; if (m.bad) doubt.push(p); else note('persone sedute', m.x, m.z, m.gap, when, false); }
    // somebody just put down is still settling on their feet: the doubtful ones are looked at again
    if (doubt.length) await sleep(1500);
    for (const p of doubt) { const m = measure(p); if (m) note('persone sedute', m.x, m.z, m.gap, when, m.bad); }
  }
  const go = async (c, far = 0, wait = 2200) => { b.placePlayer(c.x + far, c.z + 6, 0); b.setTime(20.5); await sleep(wait); };
  const places = [...cells.values()].map(c => ({ x: c.x / c.n, z: c.z / c.n }));
  // round the city as a walker would, nearest place next
  if (only) places.splice(0, places.length, ...places.filter(c => only.some(([x, z]) => Math.hypot(c.x - x, c.z - z) < CELL)));
  const tour = [places.shift()]; while (places.length) { const a = tour.at(-1); let k = 0; for (let i = 1; i < places.length; i++) if (Math.hypot(places[i].x - a.x, places[i].z - a.z) < Math.hypot(places[k].x - a.x, places[k].z - a.z)) k = i; tour.push(places.splice(k, 1)[0]); }
  let done = 0; for (const c of tour) { await go(c, 0, 1500); await look(c, 'arrivo'); window.__tavoli = 'arrivo ' + ++done + '/' + tour.length; }
  const raised = { sedie: 0, tavoli: 0 }; for (const [type, x, z] of street) if ((G.floor(x, z) || 0) > .04) raised[type === 'chair' ? 'sedie' : 'tavoli']++;
  // where there is loose furniture: knock it over, walk away until it is put back, come again
  let knocked = 0, restored = 0;
  done = 0; for (const c of tour) {
    window.__tavoli = 'ritorno ' + ++done + '/' + tour.length;
    const mine = b.indoorProps.props.filter(p => Math.hypot(p.x - c.x, p.z - c.z) < CELL && p.height < 1.45 && p.mass < 50 && outdoor(p.x, p.z) && Math.abs(p.floor - ground(p.x, p.z)) < .6);
    if (!mine.length) continue;
    await go(c, 0, 900); b.bus.emit('impact', { x: c.x, z: c.z, r: CELL, vx: 4, vz: 0, mass: 900 }); for (const p of mine) b.indoorProps.impact({ x: p.at.x - .3, z: p.at.z, r: .6, vx: 5, vz: 0, mass: 400 });
    await sleep(900); const hit = mine.filter(p => p.moved); knocked += hit.length;
    await go(c, 320, 6500); restored += hit.filter(p => !p.moved).length;
    await go(c, 0, 2000); await look(c, 'ritorno');
  }
  return { luoghi: tour.length, count, strada: street.length, rialzati: raised, rovesciati: knocked, rimessi: restored, n: out.length, out: out.slice(0, 40) };      // (forty are enough to find the place)
}
