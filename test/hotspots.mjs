// node test/hotspots.mjs — pure Node checks for lib/hotspots.js (place/time weights, no density or quality).
import { hotspotWeight, hotspotNorm, hotspotZones, clampHour, HOTSPOT_MAX } from '../lib/hotspots.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const moline = [345, -487];          // middle of Via delle Moline (layers/moline-plan.js, tools/check-folla.js)
const borgo = [400, -460];           // Via del Borgo di San Pietro
const verdi = [595, -285];           // Piazza Verdi / university quarter
const zamboni = [653, -296];         // Via Zamboni
const maggiore = [10, 15];           // Piazza Maggiore
const quad = [135, 30];              // Quadrilatero
const erbe = [-405, -85];            // Mercato delle Erbe
const stazione = [10, -1300];        // Stazione Centrale
const giardini = [759, 1294];        // Giardini Margherita
const montagnola = [270.3, -980];    // Montagnola (lib/montagnola-plan.js)
const sanluca = [-3590, 1630];       // San Luca
const portico = [-3076, 742];        // a bay of the portico (data/terrain.json portico line)
const residenziale = [-994, -960];   // Via Lodovico Berti, quiet residential control

const w = (p, h) => hotspotWeight(p[0], p[1], h);

// 1. zones themselves are well formed
let zonesOk = hotspotZones.length >= 8;
for (const z of hotspotZones) {
  zonesOk &&= Number.isFinite(z.amp) && z.amp > 0 && Array.isArray(z.hours) && z.hours.length >= 2;
  zonesOk &&= z.hours[0][0] === 0 && z.hours.at(-1)[0] === 24 && near(z.hours[0][1], z.hours.at(-1)[1]);
  zonesOk &&= z.hours.every(([h, v]) => h >= 0 && h <= 24 && v >= 0 && v <= 1 && Number.isFinite(v));
  if (z.shape.kind === 'disc') zonesOk &&= [z.shape.x, z.shape.z, z.shape.r0, z.shape.r1].every(Number.isFinite) && z.shape.r0 < z.shape.r1;
  else zonesOk &&= z.shape.kind === 'line' && z.shape.pts.length >= 2 && z.shape.pts.every(q => q.length === 2 && q.every(Number.isFinite)) && z.shape.r0 < z.shape.r1;
}
check('zone valide (ampiezza, forma, curva 0..24 con estremi uguali)', zonesOk, `${hotspotZones.length} zone`);

// 2. the required ordering: Moline at night > Moline in the morning > a quiet residential street
const m22 = w(moline, 22), m11 = w(moline, 11), r22 = w(residenziale, 22);
check('Moline 22 > Moline 11 > via residenziale 22', m22 > m11 && m11 > r22, `${m22.toFixed(2)} > ${m11.toFixed(2)} > ${r22.toFixed(2)}`);
check('via residenziale di controllo senza bonus', near(r22, 1) && near(w(residenziale, 11), 1));
check('Borgo e Zamboni sono hotspot (sera)', w(borgo, 22) > r22 && w(zamboni, 22) > r22, `Borgo ${w(borgo, 22).toFixed(2)}, Zamboni ${w(zamboni, 22).toFixed(2)}`);
check('Piazza Verdi: sera alta, mattina minore', w(verdi, 22) > w(verdi, 11) && w(verdi, 22) > 2, `22: ${w(verdi, 22).toFixed(2)}, 11: ${w(verdi, 11).toFixed(2)}`);
check('Mercato delle Erbe: mattina/ora di mercato alta', w(erbe, 11) > 2 && w(erbe, 11) > w(erbe, 2), `11: ${w(erbe, 11).toFixed(2)}, 2: ${w(erbe, 2).toFixed(2)}`);

// 3. Piazza Maggiore, Quadrilatero, parks, station, San Luca
check('Piazza Maggiore: giorno alto, notte bassa', w(maggiore, 11) > 2.5 && w(maggiore, 11) > w(maggiore, 2) * 1.8, `11: ${w(maggiore, 11).toFixed(2)}, 2: ${w(maggiore, 2).toFixed(2)}`);
check('Quadrilatero: giorno alto', w(quad, 11) > 2.5 && w(quad, 11) > w(quad, 2) * 2, `11: ${w(quad, 11).toFixed(2)}, 2: ${w(quad, 2).toFixed(2)}`);
check('Giardini Margherita: giorno alto, notte bassa', w(giardini, 11) > 2 && w(giardini, 23) < 1.15, `11: ${w(giardini, 11).toFixed(2)}, 23: ${w(giardini, 23).toFixed(2)}`);
check('Montagnola: giorno alto, notte bassa', w(montagnola, 11) > 2 && w(montagnola, 23) < 1.15, `11: ${w(montagnola, 11).toFixed(2)}, 23: ${w(montagnola, 23).toFixed(2)}`);
check('San Luca e portico: giorno alti, notte bassi', w(sanluca, 11) > 2 && w(sanluca, 23) < 1.2 && w(portico, 11) > 1.5 && w(portico, 23) < 1.1, `San Luca ${w(sanluca, 11).toFixed(2)}/${w(sanluca, 23).toFixed(2)}, portico ${w(portico, 11).toFixed(2)}/${w(portico, 23).toFixed(2)}`);
let stabMin = Infinity, stabMax = 0;
for (let h = 0; h <= 24; h += .5) { const v = w(stazione, h); stabMin = Math.min(stabMin, v); stabMax = Math.max(stabMax, v); }
check('Stazione: stabile in tutte le ore (max/min contenuto)', stabMin >= 1.5 && stabMax / stabMin <= 1.7, `min ${stabMin.toFixed(2)}, max ${stabMax.toFixed(2)}, rapporto ${(stabMax / stabMin).toFixed(2)}`);

// 4. clamped hours and periodic midnight
check('clampHour: -5 -> 0, 30 -> 24, NaN -> 12, stringa numerica', clampHour(-5) === 0 && clampHour(30) === 24 && clampHour(NaN) === 12 && clampHour('22') === 22);
for (const [name, p] of [['Moline', moline], ['Verdi', verdi], ['Maggiore', maggiore], ['Giardini', giardini], ['Stazione', stazione]]) {
  check(`${name}: ora -5 = ora 0, ora 30 = ora 24 = ora 0`, near(w(p, -5), w(p, 0)) && near(w(p, 30), w(p, 24)) && near(w(p, 24), w(p, 0)));
}

// 5. independent of density and quality (only x, z, hour matter; any extra argument is ignored)
let indep = true;
for (const [p, h] of [[moline, 22], [verdi, 22], [maggiore, 11], [stazione, 8], [residenziale, 22]]) {
  const base = hotspotWeight(p[0], p[1], h);
  for (const density of [0, 1, 2, 3]) for (const quality of [0, 1, 2]) {
    indep &&= hotspotWeight(p[0], p[1], h, { density, quality }) === base;
  }
  indep &&= hotspotWeight(p[0], p[1], h, 0, 0) === base && hotspotWeight(p[0], p[1], h, 3, 2) === base;
}
check('pesi indipendenti da densità e qualità', indep);

// 6. range, normalisation and no NaN anywhere
check('HOTSPOT_MAX coerente e hotspotNorm in [0, 1]', HOTSPOT_MAX > 0 && near(hotspotNorm(moline[0], moline[1], 22), (m22 - 1) / HOTSPOT_MAX) && hotspotNorm(moline[0], moline[1], 22) > 0 && hotspotNorm(giardini[0], giardini[1], 22) >= 0 && hotspotNorm(giardini[0], giardini[1], 22) <= 1);
let rangeOk = true, nanOk = true, minW = Infinity, maxW = 0;
for (let x = -4000; x <= 2500; x += 137) for (let z = -3500; z <= 2500; z += 149) for (const h of [-10, 0, 3.5, 11, 18, 22, 24, 40, NaN, Infinity]) {
  const v = hotspotWeight(x, z, h), n = hotspotNorm(x, z, h);
  if (!Number.isFinite(v) || !Number.isFinite(n)) nanOk = false;
  if (v < 1 || v > 1 + HOTSPOT_MAX + 1e-9 || n < 0 || n > 1) rangeOk = false;
  minW = Math.min(minW, v); maxW = Math.max(maxW, v);
}
for (const [x, z, h] of [[NaN, 0, 12], [0, Infinity, 12], [undefined, undefined, undefined], ['a', 'b', 'c'], [moline[0], moline[1], 'tanta']]) {
  const v = hotspotWeight(x, z, h);
  if (!Number.isFinite(v) || v < 1 || v > 1 + HOTSPOT_MAX) nanOk = false;
}
check('nessun NaN/Infinity su griglia e input strani', nanOk);
check('peso sempre in [1, 1 + HOTSPOT_MAX]', rangeOk, `min ${minW.toFixed(2)}, max ${maxW.toFixed(2)}, tetto ${(1 + HOTSPOT_MAX).toFixed(2)}`);

console.log(failed ? `\n${failed} controlli falliti` : '\nok: tutte le verifiche sugli hotspot');
process.exit(failed ? 1 : 0);
