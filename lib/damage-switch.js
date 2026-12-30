// «Distruzione: sì/no» (menu Esc). Off: nothing structural breaks — walls, floors, slabs, the street, towers, hand-made
// places, columns, balconies. Props, glass and signs still do. Whatever takes structure away asks destructionOn() and,
// when it is off, answers as if there were nothing there to take.
const KEY = 'bologna-distruzione';
let on = true;
try { on = globalThis.localStorage?.getItem(KEY) !== '0'; } catch {}

export const destructionOn = () => on;

export function setDestruction(value) {
  on = !!value;
  try { if (on) globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, '0'); } catch {}
}
