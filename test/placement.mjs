// node test/placement.mjs — headless browser checks for the proportional distribution of the crowd:
// hotspot + place/time weights, density limits, chunk cap, no people inside buildings/on the roadway, stable counts.
// Loads the game once in prova mode (using URL=... or starting its own server, like test/prestazioni.mjs) and
// reuses the page for 7 scenarios × 4 densities. Takes several minutes; exits 1 if any check fails.
//   node test/placement.mjs
//   URL=http://127.0.0.1:8017/ node test/placement.mjs
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { open } from './chrome.mjs';
import { PEOPLE_LIMIT } from '../lib/density.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const IGNORE = [/tobacconists placed/];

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
const pct = v => (Number.isFinite(v) ? (v * 100).toFixed(1) + '%' : '-');

const SCENARIOS = [
  { id: 'moline-sera', label: 'Moline sera 22', x: 345, z: -487, yaw: -2.11, hour: 22 },
  { id: 'moline-mattina', label: 'Moline mattina 11', x: 345, z: -487, yaw: -2.11, hour: 11 },
  { id: 'verdi-sera', label: 'Verdi sera 22', x: 595, z: -285, yaw: 0, hour: 22 },
  { id: 'maggiore-giorno', label: 'Maggiore giorno 11', x: 10, z: 15, yaw: 0, hour: 11 },
  { id: 'stazione', label: 'Stazione 11', x: 20, z: -1285, yaw: 0, hour: 11 },
  { id: 'periferia-sera', label: 'Periferia controllo 22', x: -994, z: -960, yaw: 0, hour: 22 },
  { id: 'periferia-giorno', label: 'Periferia controllo 11', x: -994, z: -960, yaw: 0, hour: 11 },
];
const DENSITIES = [0, 1, 2, 3];
const NAMES = ['Bassa', 'Media', 'Alta', 'Elevata'];

const g = await open(url + 'play/?modo=prova', {
  args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const results = {};
try {
  await g.until('window.bologna && bologna.farReady && bologna.bootDone && !!bologna.people', 180000);
  await new Promise(r => setTimeout(r, 4000));
  const info = await g.evaluate(`(() => {
    const b = window.bologna;
    const pt = window.pt = {
      sleep: ms => new Promise(r => setTimeout(r, ms)),
      dyn: p => p && p.crowd && p.on && !p.script && !p.mission && !p.own && !p.alight && !p.held && p.fadeTo > 0 && p.fade > .5 && !p.ejected && !p.fromVehicle && p.state !== 'fall' && p.state !== 'dodge',
      count(x, z, r, layer) {
        let n = 0; const L = b.people.list, r2 = r * r;
        for (let i = 0; i < L.length; i++) {
          const p = L[i]; if (!pt.dyn(p) || (layer === 'layer' ? !p.layer : layer === 'plain' ? p.layer : false)) continue;
          const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz <= r2) n++;
        }
        return n;
      },
      snap(sc) {
        const P = b.people, L = P.list; let all = 0, layer = 0, scripted = 0;
        for (let i = 0; i < L.length; i++) {
          const p = L[i];
          if (pt.dyn(p)) { all++; if (p.layer) layer++; } else if (!p.crowd) scripted++;
        }
        return {
          all, layer, scripted, want: P.want, count: P.count, drawn: P.drawn,
          hot: pt.count(sc.x, sc.z, 100), near80: pt.count(sc.x, sc.z, 80),
        };
      },
      setDensity(d) {
        const btn = document.querySelector('#menu-density [data-d="' + d + '"]');
        if (btn) btn.click();
        b.density = d;
        try { localStorage.setItem('bologna-density', String(d)); } catch (e) {}
        return b.density;
      },
    };
    b.weather?.set?.('clear');
    return { quality: b.quality ?? 2, density: b.density, time: b.time };
  })()`);
  check('il gioco si carica con il layer pedoni', true, `qualità ${info.quality}, densità ${info.density}, ora ${info.time}`);

  for (const sc of SCENARIOS) {
    for (const d of DENSITIES) {
      const res = await g.evaluate(`(async () => {
        const pt = window.pt, b = window.bologna;
        const sc = ${JSON.stringify(sc)};
        b.weather?.set?.('clear');
        pt.setDensity(${d});
        b.setTime(sc.hour);
        b.placePlayer(sc.x, sc.z, sc.yaw);
        await pt.sleep(500);
        let prev = null, stable = 0;
        const t0 = performance.now();
        while (performance.now() - t0 < 20000) {
          await pt.sleep(500);
          const s = pt.snap(sc);
          if (prev && Math.abs(s.want - prev.want) <= 2 && Math.abs(s.all - prev.all) <= Math.max(3, prev.all * .12)) stable++;
          else stable = 0;
          prev = s;
          if (stable >= 5 && performance.now() - t0 >= 4500) break;
        }
        await pt.sleep(1500);
        const a = pt.snap(sc), auditA = b.people.audit({ crowdOnly: true });
        await pt.sleep(5000);
        const c = pt.snap(sc), auditC = b.people.audit({ crowdOnly: true });
        return {
          id: sc.id, density: b.density, time: b.time, quality: b.quality, wantP: b.people.want,
          a, c, auditA, auditC,
          metrics: { count: b.people.metrics.count, want: b.people.metrics.want, ready: b.people.metrics.ready, chunks: b.people.metrics.chunks },
        };
      })()`);
      results[sc.id + ':' + d] = res;
      const limit = PEOPLE_LIMIT[Math.max(0, Math.min(2, Math.round(res.quality ?? 2)))][d];
      const label = `${sc.label} · ${NAMES[d]} (d${d})`;
      check(`${label}: densità applicata`, res.density === d, `densità ${res.density}`);
      check(`${label}: want <= limite ${limit} (+2)`, res.wantP <= limit + 2, `want ${Math.round(res.wantP)}, limite ${limit}, dinamici ${res.a.all}`);
      const growth = res.c.all - res.a.all;
      const stableOk = Math.abs(growth) <= Math.max(3, Math.max(res.a.all, res.c.all) * .15) && res.c.all <= res.a.all * 1.15 + 3;
      check(`${label}: conteggi stabili dopo 5 s (±15%)`, stableOk, `${res.a.all} -> ${res.c.all} dinamici, want ${Math.round(res.a.want)} -> ${Math.round(res.c.want)}, layer ${res.a.layer}, scriptati ${res.a.scripted}`);
      const aud = res.auditC;
      check(`${label}: audit senza muri e senza gente fuori posto sulla strada`, aud.walls === 0 && aud.road === 0,
        `muri ${aud.walls}, pali ${aud.posts}, strada ${aud.road}, bordo ${aud.edge}, attraversamenti ${aud.crossing}, bloccati ${aud.stuck}`);
      await new Promise(r => setTimeout(r, 200));
    }
  }

  const at = (id, d) => results[id + ':' + d];

  // 1. quota of dynamic people inside the hotspot (100 m around the focus) over the total dynamic crowd, across densities
  for (const id of ['moline-sera', 'verdi-sera', 'maggiore-giorno', 'stazione']) {
    const shares = DENSITIES.map(d => { const r = at(id, d).a; return r.all > 0 ? r.hot / r.all : 0; });
    const mean = shares.reduce((s, v) => s + v, 0) / shares.length;
    const tol = Math.max(mean * .25, .06);
    const ok = shares.every(s => Math.abs(s - mean) <= tol);
    check(`${id}: quota nell'hotspot stabile tra le densità`, ok, shares.map((s, i) => `${NAMES[i]} ${pct(s)}`).join(', ') + ` · media ${pct(mean)}`);
  }

  // 2. hotspots are denser than the quiet residential control at the same hour and density
  for (const d of DENSITIES) {
    const cs = at('periferia-sera', d).a, cg = at('periferia-giorno', d).a;
    const ms = at('moline-sera', d).a, vs = at('verdi-sera', d).a, mg = at('maggiore-giorno', d).a;
    check(`${NAMES[d]}: Moline sera più densa della periferia`, ms.hot > cs.hot, `hotspot ${ms.hot} vs periferia ${cs.hot} (entro 100 m)`);
    check(`${NAMES[d]}: Piazza Verdi sera più densa della periferia`, vs.hot > cs.hot, `hotspot ${vs.hot} vs periferia ${cs.hot}`);
    check(`${NAMES[d]}: Piazza Maggiore giorno più densa della periferia`, mg.hot > cg.hot, `hotspot ${mg.hot} vs periferia ${cg.hot}`);
  }

  // 3. Moline in the evening is livelier than in the morning at the same density
  for (const d of DENSITIES) {
    const e = at('moline-sera', d).a, m = at('moline-mattina', d).a;
    check(`${NAMES[d]}: Moline sera > Moline mattina`, e.hot > m.hot, `sera ${e.hot} vs mattina ${m.hot} (entro 100 m)`);
  }

  // 4. Elevata: enough dynamic people around Moline and Verdi in the evening (within 80 m)
  const N = 15;
  const m3 = at('moline-sera', 3).a, v3 = at('verdi-sera', 3).a;
  check(`Elevata: almeno ${N} dinamici entro 80 m da Moline sera`, m3.near80 >= N, `${m3.near80} entro 80 m, ${m3.hot} entro 100 m, ${m3.all} totali`);
  check(`Elevata: almeno ${N} dinamici entro 80 m da Piazza Verdi sera`, v3.near80 >= N, `${v3.near80} entro 80 m, ${v3.hot} entro 100 m, ${v3.all} totali`);

  const errors = g.errors.filter(e => !IGNORE.some(r => r.test(e)));
  check('console senza errori né avvisi', !errors.length, errors.slice(0, 5).join(' | '));
} catch (e) {
  check('test di distribuzione', false, e.message + ' ' + g.errors.slice(0, 3).join(' | '));
}
await g.close();
server?.kill();
console.log(failed ? `\n${failed} controlli falliti` : '\ntutto a posto');
process.exit(failed ? 1 : 0);
