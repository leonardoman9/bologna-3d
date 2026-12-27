// The Montagnola and Piazza dell'8 Agosto: surveyed plan and levels. Shared by tools/build-terrain-detail.mjs (ground), tools/patch-montagnola.mjs
// (what the generic city must leave out), layers/montagnola.js (paving, stairs, what one stands on) and lib/places-montagnola.js (architecture).
// Plan: Comune di Bologna, Carta Tecnica Comunale (open data): every flight, wall and path is drawn there; steps counted in OpenStreetMap (ODbL).
// Levels: survey spot heights (metres above the sea) minus 62 (the zero of the map) minus .25 (the municipal survey lies that much above the regional ground model).
// x east, z south of Piazza Maggiore, like everywhere.
export const LV = { court: -15.25, terrace: -8.25, upper: -4.85, roof: -5.15, landing: -15.05, stairhead: -6.25 };
const D = Math.hypot;
export const inRing = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1]) + p[i][0]) c = !c; return c; };
export const lineDist = (x, z, p, close = false) => { let d = 1e9; for (let i = close ? 0 : 1; i < p.length; i++) { const a = p[(i+p.length-1)%p.length], b = p[i], dx = b[0]-a[0], dz = b[1]-a[1], t = Math.max(0, Math.min(1, ((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1))); d = Math.min(d, D(x-a[0]-dx*t, z-a[1]-dz*t)); } return d; };
export const lerpLine = (t, l) => { let i = 1; while (i < l.length-1 && l[i][0] < t) i++; const [a, b] = [l[i-1], l[i]], k = Math.max(0, Math.min(1, (t-a[0])/(b[0]-a[0]))); return a[1]+(b[1]-a[1])*k; };

// ---- Via dell'Indipendenza climbs gently from the station side to the centre
export const street = z => lerpLine(z, [[-1062, -16.05], [-1031, -15.8], [-1002, -15.6], [-975, -15.35], [-950, -15.25], [-925, -15.05], [-915, -14.95]]);
export const portico = z => street(z) + .16;             // floor of the arcade: one step above the street

// The wall that holds the hill, from the south-west corner round to the Pincio: high ground on its park side
export const CURVE = [[180,-915.9],[177.9,-920],[173.4,-929.4],[170.3,-937.3],[167.8,-943.8],[165.9,-950.5],[164.1,-958.4],[162.9,-965.2],[162.2,-973],[161.9,-977.8],[161.9,-984.2],[162.2,-990.5],[162.7,-995.6],[163.3,-1000.8],[163.4,-1003.3]];
export const UPPER = [[174.4,-1030.7],[178.6,-1037.4],[182.5,-1043.2],[186,-1047.5],[183.2,-1050.4],[193.7,-1057.2],[202.2,-1062.8],[217,-1072.5],[225.1,-1077.8],[235.8,-1084.8]];
const LOW1 = [...CURVE, [161.8,-1001.6], [167.8,-1030.8], ...UPPER, [240.8,-1088.4],[244.9,-1100.6],[246.1,-1107.3], [232,-1107],[213,-1108],[198,-1106],[182,-1101],[172,-1092],[165,-1066],[151,-1000],[138,-930],[137,-919],[168,-903],[176,-904]];
// Terrace of the Popolano above Via Irnerio
export const FRONT = [[184.6,-835],[182.5,-827.4],[181,-823.3],[180.3,-823.5],[180,-821.1],[180.4,-818.7],[181.3,-816.8],[183,-814.7],[185.5,-813.2],[201,-808.4],[200.8,-807.8],[220,-801.1],[235.2,-796.2],[235.1,-795.6],[238.2,-795.1],[241.5,-796],[244,-798],[245.5,-800.8],[246.4,-805],[249.9,-812.2]];
const LOW2 = [...FRONT, [257,-812],[263,-800],[258,-790],[240,-787],[200,-800],[172,-808],[169,-832],[180,-836]];
// Car ramp of the underground car park, south end of the square: E end at street level, W end 3.3 m down
export const CARRAMP = [[202.1,-666.4],[179.9,-674.2],[176.8,-665.8],[200.4,-659]];
export const rampY = (x, z) => { const t = Math.max(0, Math.min(1, (201.3-x+(z+662.7)*.33)/22.5)); return square(x, z) - .02 - 3.3*(t*t*(3-2*t)*.35 + t*.65); };
export const SQUARE = [[149,-806],[175,-809],[250,-783],[249,-764],[215,-664],[205,-655],[175,-658],[128,-693],[129,-697],[162,-796]];
export const square = (x, z) => lerpLine(z + (x-190)*.33, [[-800, -12.6], [-770, -12.2], [-745, -11.85], [-700, -11.3], [-680, -11.08], [-650, -11.02]]);
const flat2 = (x, z) => lerpLine(x, [[172, -12.68], [200, -12.6], [235, -12.42], [262, -12.15]]);
// zones: low side, level there, paved area on the high side (drawn at its own level, because the 5 m ground grid cannot stand upright)
export const ZONES = [
  { name: 'pincio', low: LOW1, level: (x, z) => z > -1062 ? street(z) : -16.1, cliff: [...CURVE, [161.8,-1001.6], [167.8,-1030.8], ...UPPER],
    apron: [...CURVE, [161.8,-1001.6],[167.8,-1030.8], ...UPPER, [240.8,-1088.4],[244.9,-1100.6],[245.3,-1102.4],[251.5,-1103.4],[253,-1086],[252,-1066],[238,-1056],[216,-1048],[203,-1038],[195,-1026],[189,-1010],[183,-985],[182,-960],[188,-937],[194,-920],[197,-903],[186,-894],[176.7,-895],[179.7,-904.3],[181.3,-909],[182.1,-911.6],[181.5,-913.4],[179.2,-915]] },
  { name: 'popolano', low: LOW2, level: (x, z) => x < 187.5 && z < -829 || x > 247 && z < -803 ? NaN : flat2(x, z), cliff: FRONT, apron: [...FRONT, [252,-829],[236,-836],[215,-838],[198,-849],[190,-850]] },
  { name: 'carramp', low: CARRAMP, level: () => -15.6, cliff: [...CARRAMP, CARRAMP[0]], apron: [[221,-672],[178,-690],[162,-680],[160,-660],[168,-650],[200,-643],[216,-648]], hole: CARRAMP } ];

// ---- stairs. lower and upper edge as [left, right] seen while climbing, number of steps, levels
export const FLIGHTS = [
  { a: [[197.1,-1099.5],[185.3,-1091.7]], b: [[198.5,-1097.4],[186.7,-1089.6]], n: 7, y0: -16.1, y1: LV.court, c: 'grey' },                       // from the square up to the court
  { a: [[190.8,-1084.3],[186.9,-1089.7]], b: [[186.6,-1081.6],[182.9,-1087]], n: 12, y0: LV.court, y1: -13.42 },
  { a: [[185.6,-1080.8],[179.5,-1082]], b: [[184.3,-1073.2],[177.8,-1074.5]], n: 23, y0: -13.42, y1: -9.92 },
  { a: [[184.7,-1072.3],[179.1,-1068.3]], b: [[186.9,-1068.8],[181.6,-1064.9]], n: 11, y0: -9.92, y1: LV.terrace },
  { a: [[198.5,-1097.4],[201.9,-1091.6]], b: [[202.3,-1100],[205.7,-1094.2]], n: 12, y0: LV.court, y1: -13.42 },
  { a: [[208.5,-1100.9],[207.1,-1094.6]], b: [[216.1,-1099.3],[214.6,-1092.7]], n: 23, y0: -13.42, y1: -9.92 },
  { a: [[221,-1095.6],[215.5,-1091.9]], b: [[223,-1091.9],[217.6,-1088.4]], n: 11, y0: -9.92, y1: LV.terrace },
  { a: [[193.7,-1057.2],[190,-1063.5]], b: [[202.2,-1062.8],[198.5,-1069]], n: 23, y0: LV.terrace, y1: LV.upper },
  { a: [[221.1,-1083.7],[225.1,-1077.8]], b: [[213.2,-1078.6],[217,-1072.5]], n: 23, y0: LV.terrace, y1: LV.upper },
  { a: [[167.8,-1031.5],[174.4,-1030.9]], b: [[166.9,-1025.4],[171.6,-1024.5]], n: 20, y0: LV.terrace, y1: LV.roof },
  { a: [[157.6,-1001.2],[163.3,-1001.2]], b: [[158.7,-1006.6],[164.3,-1007.6]], n: 20, y0: LV.terrace, y1: LV.roof },                             // south end of the raised roof
  { path: [[157.7,-973],[158.2,-967.7],[159,-961.9],[159.7,-957.3],[160.9,-951.7]], other: [[162.2,-973],[162.9,-965.2],[164.1,-958.4],[165.9,-950.5]], n: 46, y0: LV.terrace, y1: LV.landing },   // along the curved wall: down to the gate of the portico...
  { path: [[171.6,-923],[169.3,-927.7],[167.4,-932.2],[165.7,-936.1],[164.4,-940],[162.9,-944.5]], other: [[175.5,-924.9],[173.4,-929.4],[170.3,-937.3],[167.8,-943.8],[167.3,-945.6]], n: 58, y0: LV.stairhead, y1: LV.landing },  // ...and up again
  { a: [[177.9,-919.9],[175.1,-917.2]], b: [[180.6,-916.4],[179.2,-915]], n: 3, y0: LV.stairhead, y1: null },
  { a: [[171.9,-1014.7],[173,-1018.6]], b: [[170.5,-1015.1],[171.6,-1019]], n: 4, y0: null, y1: LV.roof },                                         // from the lawn to the raised roof
  { a: [[178,-834.4],[180.2,-834]], b: [[179.2,-837.6],[181.4,-837.2]], n: 9, y0: null, y1: null, c: 'grey' },                                    // side paths beside the two avenues
  { a: [[256.7,-812.5],[253.6,-812.6]].reverse(), b: [[254.9,-816.7],[257.6,-815.9]], n: 9, y0: null, y1: null, c: 'grey' },
  { a: [[270.8,-805.3],[274.3,-803.9]], b: [[272.6,-810.3],[276,-809.1]], n: 10, y0: null, y1: null, c: 'grey' },
  { a: [[308.7,-871.7],[308.1,-869.9]], b: [[300.8,-874.3],[300.3,-872.6]], n: 16, y0: null, y1: null, c: 'grey' },
  { a: [[200.8,-807.8],[220,-801.1]], b: [[202.1,-812.2],[221.5,-805.4]], n: 12, y0: null, y1: null, c: 'grey' },                                 // the Popolano terrace: centre and the two rounded corners
  { a: [[180.3,-823.5],[180,-821.1],[180.4,-818.7],[181.3,-816.8],[183,-814.7],[184,-813.9],[185.5,-813.2]], b: [[184.2,-822.5],[184,-821],[184.4,-819.5],[185.2,-818.1],[186.1,-817.4],[186.9,-817]], n: 11, y0: null, y1: null, c: 'grey' },
  { a: [[235.1,-795.6],[237.1,-795.2],[239.2,-795.2],[241.5,-796],[243.1,-797.1],[244.8,-799],[245.5,-800.8]], b: [[236.3,-799.9],[237.7,-799.4],[238.8,-799.4],[239.9,-799.8],[241.3,-800.9],[242.2,-802.4]], n: 11, y0: null, y1: null, c: 'grey' },
  { a: [[207.75,-1065],[212.75,-1068.3]], b: [[207.1,-1066],[212.1,-1069.3]], n: 2, y0: null, y1: LV.upper },                                     // from the garden to the head of the great stairs (kept last)
];
// The circular garden: ring avenue, basin, four straight paths
export const GARDEN = { x: 270.3, z: -980, r0: 90.6, r1: 99, basin: [271.3, -980.5, 12.5], rays: [[299,-1065],[182,-1009.5],[240.5,-894],[357.5,-953.8]] };
// ---- what stands where, for the patch tool: the park (surveyed trees), buildings, terraces, stone kerbs nothing may grow in
export const PARK = [[160.5,-842],[170,-833],[182.5,-827.4],[190,-812],[236,-798],[262,-799],[276,-806.5],[301,-873],[325,-890],[330,-888],[352,-888],[367,-903],[371,-935],[386,-955],[388,-1072],[330,-1084],[247,-1102],[237,-1086],[217,-1073],[193.7,-1057.7],[184,-1050.4],[186,-1047.5],[174.4,-1030.7],[163.6,-1003.3],[162.5,-984],[163.4,-965],[166.5,-950.5],[170.8,-937.3],[178.4,-920],[182,-911],[179.7,-904.3],[168.5,-869.6]];
export const SCHOOL = [[214.4,-1022.4],[227.7,-1034.5],[240,-1042.5],[254,-1047.6],[266,-1049.9],[272.8,-1050.2],[272.4,-1028.5],[269,-1026.6],[261,-1028.6],[262,-1024],[251.5,-1021],[243,-1014],[239,-1018.3],[234.5,-1013.2],[234,-1009.5],[219.5,-1017.6]];
// what stops one is the ground floor as drawn: the school's walls, set back under its curved porch, and the porch's posts
export const SCHOOL_WALLS = [[272.9,-1045.3],[267,-1045.3],[262.1,-1044.7],[256.9,-1043.8],[251.7,-1042.6],[247.7,-1041.3],[244.2,-1040],[240.8,-1038.3],[237.2,-1036.1],[233.2,-1033.4],[229.5,-1030.5],[225.8,-1027.1],[222.6,-1023.4],[218.8,-1019.2],[225.9,-1013.7],[229.3,-1017.5],[234.2,-1013.3],[239.3,-1018.1],[243.3,-1014],[245.7,-1016],[248.2,-1018.1],[250.5,-1019.7],[253.1,-1021],[255.9,-1022],[258.5,-1022.8],[261.7,-1023.9],[260.4,-1028.5],[267.7,-1029.6],[267.5,-1035.8],[272.6,-1036]];
export const SCHOOL_PORCH = [[214.4,-1022.4],[219.3,-1028.2],[225.9,-1034.3],[232.8,-1039.3],[239.1,-1042.8],[246.9,-1046.1],[254.7,-1048.3],[262.5,-1049.7],[272.9,-1050.3]];
export const SCHOOL_TOWERS = [[231.6,-1012.6,3.5], [270.1,-1031.2,2.9]];      // the two brick drums of the school: x, z, radius
export const FILLA_IN = .9;      // the glass walls, as a share of the floating roof's outline
export const FILLA = [[265.6,-912.4],[270,-917.4],[276.6,-920.8],[277.3,-923.4],[274.6,-926.6],[271,-928.8],[264.6,-928],[262,-922.8],[261.4,-913.4],[262.6,-911.7],[264.6,-911.7]];
export const FILLA2 = [[316,-917.6],[315,-920.6],[317.9,-931.6],[319.9,-932.6],[322.4,-932],[324.3,-927.4],[324,-923],[320.8,-918.4]];
export const CASA = [[203.4,-876.6],[205.8,-886.8],[208.4,-889.4],[211.5,-889.2],[220.6,-884.6],[219.6,-882.2],[208.6,-875.6]];
export const BUILT = [SCHOOL, FILLA, FILLA2, CASA];
export const TERRACES = [[[163.1,-1031.7],[169.4,-1062.4],[174,-1061.5],[181.6,-1064.9],[186.9,-1068.8],[217.6,-1088.4],[223,-1091.9],[237.2,-1100.4],...UPPER.slice().reverse(),[167.8,-1030.8]], [[157.1,-1002.7],[163.1,-1031.7],[172.6,-1027.3],[171.3,-1014],[164.6,-1003.4]]];
const arcs = (x, z, r, a0, a1, n = 40) => Array.from({ length: n+1 }, (_, i) => { const a = a0+(a1-a0)*i/n; return [x+Math.cos(a)*r, z+Math.sin(a)*r]; });
export const INKERB = [arcs(270.3, -980, 94.8, 0, 6.2832, 90), arcs(270.3, -980, 29.6, 0, 6.2832, 40), [[172,-832],[197.2,-907.9]], [[264.3,-809.2],[290,-880]], ...GARDEN.rays.map(q => { const a = Math.atan2(q[1]-GARDEN.z, q[0]-GARDEN.x); return [[GARDEN.x+Math.cos(a)*17, GARDEN.z+Math.sin(a)*17], [GARDEN.x+Math.cos(a)*92, GARDEN.z+Math.sin(a)*92]]; })];
