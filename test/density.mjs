// node test/density.mjs — density tables and helpers of lib/density.js, without a browser.
import {
  DENSITY_NAMES, PEOPLE_LIMIT, PEOPLE_MIN, TRAFFIC_MULT, CARS_MIN, LOCAL_CARS,
  STATION_UNDER_WANT, STATION_SURF_WANT, STATION_SHARE,
  densityLevel, peopleLimit, trafficMult, peopleMin, carsMin, localCars, movingPeopleMin,
} from '../lib/density.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nonDecreasing = arr => arr.every((v, i) => i === 0 || v >= arr[i - 1]);

// 1. exact tables, for every quality and density
const EXPECT = {
  people: [[10, 16, 22, 30], [20, 40, 65, 95], [50, 100, 160, 230]],
  min: [[2, 3, 4, 4], [3, 4, 5, 7], [4, 6, 8, 10]],
  cars: [[2, 3, 4, 5], [3, 4, 5, 7], [4, 6, 8, 10]],
  local: [[1, 1, 1, 2], [1, 1, 2, 2], [1, 2, 3, 4]],
  traffic: [.35, .45, .55, .7],
  under: [20, 40, 65, 90],
  surf: [10, 18, 28, 40],
  share: [.35, .65, 1],
};
check('tabella PEOPLE_LIMIT esatta', same(PEOPLE_LIMIT, EXPECT.people));
check('tabella PEOPLE_MIN esatta', same(PEOPLE_MIN, EXPECT.min));
check('tabella TRAFFIC_MULT esatta', same(TRAFFIC_MULT, EXPECT.traffic));
check('tabella CARS_MIN esatta', same(CARS_MIN, EXPECT.cars));
check('tabella LOCAL_CARS esatta', same(LOCAL_CARS, EXPECT.local));
check('tabella STATION_UNDER_WANT esatta', same(STATION_UNDER_WANT, EXPECT.under));
check('tabella STATION_SURF_WANT esatta', same(STATION_SURF_WANT, EXPECT.surf));
check('tabella STATION_SHARE esatta', same(STATION_SHARE, EXPECT.share));
check('nomi dei quattro livelli invariati', same(DENSITY_NAMES, ['Bassa', 'Media', 'Alta', 'Elevata']));

for (let q = 0; q < 3; q++) for (let d = 0; d < 4; d++) {
  const ctx = { quality: q, density: d };
  check(`peopleLimit q${q} d${d} = ${EXPECT.people[q][d]}`, peopleLimit(ctx) === EXPECT.people[q][d], `got ${peopleLimit(ctx)}`);
  check(`peopleMin q${q} d${d} = ${EXPECT.min[q][d]}`, peopleMin(ctx) === EXPECT.min[q][d], `got ${peopleMin(ctx)}`);
  check(`carsMin q${q} d${d} = ${EXPECT.cars[q][d]}`, carsMin(ctx) === EXPECT.cars[q][d], `got ${carsMin(ctx)}`);
  check(`localCars q${q} d${d} = ${EXPECT.local[q][d]}`, localCars(ctx) === EXPECT.local[q][d], `got ${localCars(ctx)}`);
  check(`trafficMult d${d} = ${EXPECT.traffic[d]}`, trafficMult(ctx) === EXPECT.traffic[d], `got ${trafficMult(ctx)}`);
}

// 2. historical equivalence: new density 3 at q2 is the old "Bassa"; same for q0 and q1
check('storico q2 d3 = vecchia Bassa: 230 persone, 0.7 traffico, 10 auto min, 4 locali, stazione 90/40',
  peopleLimit({ quality: 2, density: 3 }) === 230 && trafficMult({ density: 3 }) === .7 &&
  carsMin({ quality: 2, density: 3 }) === 10 && localCars({ quality: 2, density: 3 }) === 4 &&
  STATION_UNDER_WANT[3] === 90 && STATION_SURF_WANT[3] === 40);
check('storico q1 d3 = vecchia Bassa: 95 persone', peopleLimit({ quality: 1, density: 3 }) === 95);
check('storico q0 d3 = vecchia Bassa: 30 persone', peopleLimit({ quality: 0, density: 3 }) === 30);

// 3. monotonicity (density and quality), min <= limit, no value <= 0
for (const [name, table] of [['PEOPLE_LIMIT', PEOPLE_LIMIT], ['PEOPLE_MIN', PEOPLE_MIN], ['CARS_MIN', CARS_MIN], ['LOCAL_CARS', LOCAL_CARS]]) {
  check(`${name}: cresce con la densità in ogni qualità`, table.every(nonDecreasing));
  check(`${name}: cresce con la qualità a ogni densità`, [0, 1, 2, 3].every(d => nonDecreasing(table.map(r => r[d]))));
  check(`${name}: nessun valore <= 0`, table.every(r => r.every(v => v > 0)));
}
check('TRAFFIC_MULT cresce con la densità e nessun valore <= 0', nonDecreasing(TRAFFIC_MULT) && TRAFFIC_MULT.every(v => v > 0));
check('STATION_UNDER_WANT/SURF_WANT/SHARE crescenti e positivi',
  nonDecreasing(STATION_UNDER_WANT) && nonDecreasing(STATION_SURF_WANT) && nonDecreasing(STATION_SHARE) &&
  STATION_UNDER_WANT.every(v => v > 0) && STATION_SURF_WANT.every(v => v > 0) && STATION_SHARE.every(v => v > 0));
check('peopleMin <= peopleLimit per ogni qualità e densità',
  [0, 1, 2].every(q => [0, 1, 2, 3].every(d => peopleMin({ quality: q, density: d }) <= peopleLimit({ quality: q, density: d }))));
check('localCars <= carsMin per ogni qualità e densità',
  [0, 1, 2].every(q => [0, 1, 2, 3].every(d => localCars({ quality: q, density: d }) <= carsMin({ quality: q, density: d }))));

// 4. densityLevel clamping
check('densityLevel: -1 -> 0', densityLevel({ density: -1 }) === 0);
check('densityLevel: 0 -> 0', densityLevel({ density: 0 }) === 0);
check('densityLevel: 3 -> 3', densityLevel({ density: 3 }) === 3);
check('densityLevel: 4 -> 3', densityLevel({ density: 4 }) === 3);
check('densityLevel: stringhe numeriche', densityLevel({ density: '0' }) === 0 && densityLevel({ density: '2' }) === 2 && densityLevel({ density: '9' }) === 3 && densityLevel({ density: '-3' }) === 0);
check('densityLevel: stringa non numerica -> 1', densityLevel({ density: 'tanta' }) === 1);
check('densityLevel: null -> 1', densityLevel({ density: null }) === 1);
check('densityLevel: undefined / ctx vuoto -> 1', densityLevel({}) === 1 && densityLevel(undefined) === 1);

// 5. weatherCrowd and movingPeopleMin
check('peopleLimit con weatherCrowd 0.5: q2 d3 = 115',
  peopleLimit({ quality: 2, density: 3, weatherCrowd: .5 }) === 115);
check('peopleLimit con weatherCrowd 0.8: q0 d3 = 24',
  peopleLimit({ quality: 0, density: 3, weatherCrowd: .8 }) === 24);
for (const q of [0, 1, 2]) for (const d of [0, 1, 2, 3]) {
  const ctx = { quality: q, density: d }, m = peopleMin(ctx);
  const s0 = movingPeopleMin(ctx, 0), s5 = movingPeopleMin(ctx, 5);
  check(`movingPeopleMin q${q} d${d}: speed 0 parte da min (${m})`, s0 === m, `got ${s0}`);
  check(`movingPeopleMin q${q} d${d}: speed 5 arriva a circa +50% (${m} -> ${s5})`,
    s5 === m + Math.round(m * .5) && s5 >= m && s5 <= Math.ceil(m * 1.5));
  check(`movingPeopleMin q${q} d${d}: a passo d'uomo (speed 2) resta il minimo`, movingPeopleMin(ctx, 2) === m);
}
check('movingPeopleMin: cresce tra 2 e 5 e non supera +50%',
  movingPeopleMin({ quality: 2, density: 3 }, 3.5) > movingPeopleMin({ quality: 2, density: 3 }, 2) &&
  movingPeopleMin({ quality: 2, density: 3 }, 3.5) <= movingPeopleMin({ quality: 2, density: 3 }, 5));

// 6. station tables
check('stazione: valori attesi 90/40 e quote 0.35/0.65/1',
  STATION_UNDER_WANT[3] === 90 && STATION_SURF_WANT[3] === 40 &&
  STATION_SHARE[0] === .35 && STATION_SHARE[1] === .65 && STATION_SHARE[2] === 1);
check('stazione: superficie <= sotto per ogni livello', [0, 1, 2, 3].every(d => STATION_SURF_WANT[d] <= STATION_UNDER_WANT[d]));

console.log(failed ? `\n${failed} controlli falliti` : '\nok: tutte le verifiche sulla densità');
process.exit(failed ? 1 : 0);
