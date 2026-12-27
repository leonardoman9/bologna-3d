// How bunched up the crowd is in the busy places of an evening: node tools/vivo.mjs tools/check-folla.js  (a knot = people
// standing or walking within 1.4 m of one another, chained; the owner wants none over 5-6). About three minutes.
const places = [['Moline', 345, -487, -2.11], ['Verdi', 575, -270, 0], ['Pratello', -730, -200, 1.5], ['Stazione', 10, -1300, 0], ['Maggiore', 20, 20, 0]];
const out = [];
for (const [name, x, z, yaw] of places) {
  b.setTime(20.5); b.placePlayer(x, z, yaw); await sleep(22000);
  const samples = [];
  for (let s = 0; s < 4; s++) {
    await sleep(3000);
    const seated = new Set([b.scuderia, b.freud].flatMap(v => [...(v?.npcs?.values() || [])].map(h => h.person)));      // students at a bar's tables and door are a bar, not a knot
    const P = b.people.list.filter(p => !seated.has(p) && p.state !== 'sit' && !p.hidden && p.fade > 0 && p.state !== 'fall' && !p.own && Math.hypot(p.x - x, p.z - z) < 70);
    const up = P.map((_, i) => i), find = i => up[i] === i ? i : (up[i] = find(up[i]));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z) < 1.4) up[find(i)] = find(j);
    const size = new Map(); P.forEach((_, i) => size.set(find(i), (size.get(find(i)) || 0) + 1));
    const sizes = [...size.values()], big = sizes.filter(n => n > 6);
    let near = 0; for (const p of P) near = Math.max(near, P.filter(q => Math.hypot(p.x - q.x, p.z - q.z) < 3).length);
    samples.push({ n: P.length, max: Math.max(0, ...sizes), big: big.length, inBig: big.reduce((a, c) => a + c, 0), in3m: near });
  }
  const mean = k => +(samples.reduce((a, s) => a + s[k], 0) / samples.length).toFixed(1);
  out.push(`${name}: persone ${mean('n')}, gruppo max ${Math.max(...samples.map(s => s.max))} (media ${mean('max')}), gruppi >6: ${mean('big')} (${mean('inBig')} persone), max entro 3 m ${mean('in3m')}; totale ${b.people.list.length}/${Math.round(b.people.want)} stato ${b.people.list.filter(p=>p.state==='chat').length} chat`);
}
return out.join('\n');
