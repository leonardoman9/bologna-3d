// Building edges whose ground floor a walk-in place draws itself (layers/unione.js and the like): lib/portico-trim.js
// hangs no awnings and no generic shop boards on them. Ends as in data/t.
import { FACES } from './quadrilatero-faces.js';
export const FRONTS = [
  [[-484.1, -805.3], [-453.6, -782.8]],          // UNIone, via Azzo Gardino
  [[639.1, -281.1], [667.4, -298.3]],            // Palazzo Paleotti, via Zamboni 25
  [[694, -437], [705.1, -437.2]], [[705.1, -436.1], [711.3, -436.2]], [[688.1, -439.2], [693.9, -438.9]],   // Biblioteca Bigiavi
  [[635.8, 351.5], [639.7, 342.3]],                // Bar Maurizio, under the portico of via Guerrazzi
  [[827.0, -39.04], [833.4, -38.53]],                // POTATATO, under the portico of via San Vitale
  [[775.3, -28.51], [782.9, -28.09]],                // PIZZA MAFIA, under the portico of via San Vitale
  // Via delle Moline (lib/moline-plan.js): layers/moline.js draws every ground floor along it
  [[270.6, -518.8], [283.1, -517.1]],
  [[283.1, -517.1], [299.1, -512.4]],
  [[300.4, -511.6], [314.6, -502.7]],
  [[314.6, -502.7], [331.8, -491.1]],
  [[331.8, -491.1], [351.7, -477.9]],
  [[351.7, -477.9], [367.8, -467.6]],
  [[372.4, -464.3], [391, -451.1]],
  [[391, -451.1], [421.7, -427.4]],
  [[421.7, -427.4], [426.7, -420.4]],
  [[276.7, -536.2], [290.2, -529.7]],
  [[290.2, -529.7], [297.1, -526.6]],
  [[297.5, -527.6], [312.3, -519.1]],
  [[321.9, -506.5], [330.9, -499.3]],
  [[330.9, -499.3], [335.12, -496.58]],
  [[336.74, -499.1], [371.82, -476.7]],
  [[389.1, -493.2], [377.4, -469.3]],
  [[377.4, -469.3], [389.6, -460.6]],
  [[389.6, -460.6], [403.7, -450.6]],
  [[403.7, -450.6], [415.4, -441.9]],
  [[415.4, -441.9], [423.2, -433.9]],
  [[423.2, -433.9], [431.4, -424.8]],
  [[268.7, -503.2], [270.6, -518.8]],
  // the Quadrilatero (lib/quadrilatero-plan.js): layers/quadrilatero.js draws every ground floor
  ...FACES.map(f => [[f[2], f[3]], [f[4], f[5]]]),
];
