// The headlamps of what the player drives: by themselves (on from dusk), forced on, or off. L, or Y held on a pad.
// Off means no beam, nothing on the wet road and dark lenses; the brake lights go on working.
import { notify } from './notify.js';
export const LAMPS = { AUTO: 0, ON: 1, OFF: 2 };
const NAMES = ['Fari: automatici', 'Fari: accesi', 'Fari: spenti'];
// The first press always changes what one sees: auto, then the opposite of what auto shows now, then the other, then auto
// again. `lit`: whether the lamps are on at this moment (asked only while they are on auto).
export function cycleLamps(v, lit) {
  const step = v.lampStep = ((v.lampStep || 0) + 1) % 3;
  v.lamps = !step ? LAMPS.AUTO : step === 1 ? (lit ? LAMPS.OFF : LAMPS.ON) : (v.lamps === LAMPS.OFF ? LAMPS.ON : LAMPS.OFF);
  notify({ app: 'Veicolo', icon: '💡', color: '#6b5a2e', title: NAMES[v.lamps] });
}
export const lampsOn = (v, auto) => v.lamps === LAMPS.ON || v.lamps !== LAMPS.OFF && auto;
