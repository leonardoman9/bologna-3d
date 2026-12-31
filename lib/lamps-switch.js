// The headlamps of what the player drives: by themselves (on from dusk), forced on, or off. L, or Y held on a pad.
// Off means no beam, nothing on the wet road and dark lenses; the brake lights go on working.
import { notify } from './notify.js';
export const LAMPS = { AUTO: 0, ON: 1, OFF: 2 };
const NAMES = ['Fari: automatici', 'Fari: accesi', 'Fari: spenti'];
export function cycleLamps(v) { v.lamps = ((v.lamps || 0) + 1) % 3; notify({ app: 'Veicolo', icon: '💡', color: '#6b5a2e', title: NAMES[v.lamps] }); }
export const lampsOn = (v, auto) => v.lamps === LAMPS.ON || v.lamps !== LAMPS.OFF && auto;
