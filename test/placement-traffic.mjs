// node test/placement-traffic.mjs — vehicle placement audit in headless Chrome. Exit code 1 if anything fails.
// Loads the game once in prova mode, then for three places (centre/Piazza Maggiore, Stazione, periphery) and all four
// traffic density levels (menu #menu-traffic + localStorage bologna-traffic, with settle) checks ctx.traffic.audit(): reasonable counts for the separated traffic scale,
// no vehicles in buildings, few or none off the carriageway, limited close pairs, plausible parked vehicles, share on
// main roads, no pop-in in view (spawnedInView ~ 0), no cars inside pedestrian Piazza Maggiore, and (centre) stable
// counts (±15%) with traffic actually moving after 5 s more.
//   node test/placement-traffic.mjs
//   URL=http://127.0.0.1:8017/ node test/placement-traffic.mjs
// Optional env: SETTLE=4500 (ms after place/density change), HOLD=5000 (ms for the stability interval).
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const SETTLE = +(process.env.SETTLE || 4500);
const HOLD = +(process.env.HOLD || 5000);
const IGNORE = [/tobacconists placed/];
// Thresholds (loose enough for traffic randomness, strict enough to catch regressions of the lighter scale):
const ELEVATA_MIN = 50, ELEVATA_MAX = 130;     // richer separated traffic scale at Elevata (t3 ~ old Media)
const OFF_ROAD_SHARE = .08;                   // at most 8% of active vehicles off the carriageway
const PARKED_BAD_SHARE = .05;                 // at most 5% (min 2) of parked vehicles implausible
const CLOSE_SHARE = .10;                      // at most 10% (min 2) close pairs
const MAIN_ROAD_MIN = .30;                    // main roads (tertiary and above) carry at least 30% of active vehicles

let server = null, url = process.env.URL;
if (!url) {
  const port = await new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  server = spawn('python3', ['tools/serve.py'], { cwd: root, env: { ...process.env, PORT: port }, stdio: 'ignore' });
  process.on('exit', () => server.kill());
  url = `http://127.0.0.1:${port}/`;
  await new Promise(r => setTimeout(r, 800));
}

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const fmt = (n, d = 1) => (typeof n === 'number' && isFinite(n) ? n.toFixed(d) : '-');
const g = await open(url + 'play/?modo=prova', { args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
try {
  await g.until('window.bologna && bologna.farReady && bologna.bootDone', 180000);
  const data = await g.evaluate(`(async () => {
    const b = window.bologna, T = b.traffic, sleep = ms => new Promise(r => setTimeout(r, ms));
    b.weather?.set?.('clear'); b.setTime(11);
    const setDens = async d => {
      document.querySelector('#quickhelp [data-help=menu]')?.click(); await sleep(120);
      document.querySelector('#menu-settings-btn')?.click(); await sleep(100);
      document.querySelector('#menu-traffic [data-td="' + d + '"]')?.click(); await sleep(80);
      document.querySelector('#menu-x')?.click(); await sleep(150);
      return b.trafficDensity === d && localStorage.getItem('bologna-traffic') === String(d);
    };
    const places = [{ name: 'centro', x: 10, z: 40 }, { name: 'stazione', x: 28.3, z: -1321.8, road: true }, { name: 'periferia', x: 1500, z: -500, road: true }];
    const out = [];
    for (const pl of places) for (let d = 0; d < 4; d++) {
      const menuOk = await setDens(d);
      let x = pl.x, z = pl.z, yaw = 0;
      if (pl.road) { const q = T.graph.nearest(pl.x, pl.z, 180); if (q) { x = q.x; z = q.z; yaw = q.yaw; } }
      b.placePlayer(x, z, yaw); b.look?.(yaw, 0);
      await sleep(${SETTLE});
      const a = T.audit();
      let piazza = 0; for (const v of T.cars) if (Math.hypot(v.x - 8, v.z) < 25) piazza++;
      out.push({ place: pl.name, d, menuOk, saved: localStorage.getItem('bologna-traffic'), a, piazza });
    }
    await setDens(3); b.placePlayer(10, 40, 0); b.look?.(0, 0); await sleep(${SETTLE});
    const s1 = T.audit(); await sleep(${HOLD}); const s2 = T.audit();
    return { out, stable: { a: s1, b: s2 } };
  })()`);
  const byPlace = {};
  for (const r of data.out) {
    const a = r.a, tag = `${r.place} d${r.d}`;
    (byPlace[r.place] ||= [])[r.d] = a;
    if (!a) { check(`${tag}: audit disponibile`, false); continue; }
    const fields = ['count', 'moving', 'parked', 'onRoad', 'inBuilding', 'offRoad', 'motorOffRoad', 'motorMinSpacing', 'minSpacing', 'parkedOnEdge', 'parkedBad', 'mainRoadShare', 'motorMainShare', 'inView', 'spawnedInView', 'despawnedInView'];
    console.log(`--  ${tag}: auto ${a.count} (motore ${a.motor}, bici ${a.bikes}, anello ${a.riders}) in moto ${a.moving}; parcheggiate ${a.parked} (bordo ${a.parkedOnEdge}, cattive ${a.parkedBad}); fuori strada ${a.offRoad}, in edificio ${a.inBuilding}; principale ${fmt(a.mainRoadShare * 100)}%; min distanza ${fmt(a.minSpacing)} m, vicine ${a.closePairs}, sovrapposte ${a.overlaps}; in vista ${a.inView}/${a.parkedInView}; comparse in vista ${a.spawnedInView}, sparite in vista ${a.despawnedInView}`);
    check(`${tag}: menu e localStorage impostano la densità`, r.menuOk && r.saved === String(r.d), `densità ${r.saved}`);
    check(`${tag}: campi audit presenti`, fields.every(k => k in a), fields.filter(k => !(k in a)).join(','));
    check(`${tag}: auto attive coerenti con la scala veicoli`, r.d === 3 ? a.count >= ELEVATA_MIN && a.count <= ELEVATA_MAX : a.count <= 100, r.d === 3 ? `${a.count} tra ${ELEVATA_MIN} e ${ELEVATA_MAX}` : `${a.count}, limite 100`);
    check(`${tag}: nessuna auto dentro edifici`, a.inBuilding === 0, `${a.inBuilding}${a.inside ? ': ' + a.inside.join(' | ') : ''}`);
    check(`${tag}: auto a motore fuori strada quasi zero`, a.motorOffRoad <= Math.max(1, Math.ceil(a.motor * OFF_ROAD_SHARE)), `${a.motorOffRoad}/${a.motor}`);
    check(`${tag}: parcheggiate plausibili`, a.parked > 0 && a.parkedBad <= Math.max(2, Math.ceil(a.parked * PARKED_BAD_SHARE)), `cattive ${a.parkedBad}/${a.parked}`);
    check(`${tag}: parcheggiate lungo i bordi`, a.parked > 0 && a.parkedOnEdge >= Math.max(1, Math.floor(a.parked * .2)), `bordo ${a.parkedOnEdge}/${a.parked}`);
    check(`${tag}: coppie vicine e sovrapposizioni limitate`, a.motorClosePairs <= Math.max(2, Math.ceil(a.motor * CLOSE_SHARE)) && a.overlaps <= 1, `motore vicine ${a.motorClosePairs}, sovrapposte ${a.overlaps}`);
    check(`${tag}: distanza minima tra auto a motore`, a.motor < 2 || a.motorMinSpacing > 1.2, `${fmt(a.motorMinSpacing)} m`);
    check(`${tag}: auto a motore su strade principali`, a.motor < 5 || a.motorMainShare >= MAIN_ROAD_MIN, `${fmt(a.motorMainShare * 100)}% >= ${MAIN_ROAD_MIN * 100}%`);
    check(`${tag}: niente comparse a schermo`, a.spawnedInView <= 1, `${a.spawnedInView}`);
    check(`${tag}: niente auto in Piazza Maggiore`, r.piazza === 0, `${r.piazza}`);
  }
  for (const place of Object.keys(byPlace)) {
    const list = byPlace[place], elev = list[3], bassa = list[0];
    if (elev && bassa) check(`${place}: Bassa ha meno auto di Elevata`, bassa.count <= Math.max(25, Math.round(elev.count * .85)), `Bassa ${bassa.count}, Elevata ${elev.count}`);
  }
  const s1 = data.stable.a, s2 = data.stable.b, tol = Math.max(2, Math.round(s1.count * .15));
  check('centro: conteggio stabile dopo 5 s (±15%)', Math.abs(s2.count - s1.count) <= tol, `${s1.count} -> ${s2.count}, tolleranza ±${tol}`);
  check('centro: auto in movimento', s1.moving > 0 && s2.moving > 0, `${s1.moving} -> ${s2.moving}`);
  check('centro: ancora nessuna auto in edifici', s2.inBuilding === 0, `${s2.inBuilding}`);
  check('centro: nessuna nuova comparsa in vista', s2.spawnedInView <= 1, `${s2.spawnedInView}`);
  const errors = g.errors.filter(e => !IGNORE.some(r => r.test(e)));
  check('console senza errori né avvisi', !errors.length, errors.slice(0, 5).join(' | '));
} catch (e) {
  check('il gioco si carica e l\'audit gira', false, e.message + ' ' + g.errors.slice(0, 3).join(' | '));
}
await g.close();
server?.kill();
console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto');
process.exit(failed ? 1 : 0);
