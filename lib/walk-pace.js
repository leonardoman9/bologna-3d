// The pace on foot. Slow walk is a switch on one letter key: Ctrl, Cmd and Alt stay with the browser, where they close or
// reload the page together with W (they cannot be stopped by the game).
export const SLOW_KEY = 'KeyY';          // the only place that says which key: another one is a change of these two lines
export const SLOW_LABEL = 'Y';

// in a vehicle or sitting down: not on one's feet
export const riding = driver => !!driver && (driver.kind !== 'walk' || !!driver.seated);

// slow walk after one press. `s`: { mode, driver, repeat, typing, menu, photo, paused, wheel, panel }
export function slowAfterKey(slow, code, s) {
  if (s.repeat || s.typing || s.menu || s.photo || s.paused) return slow;
  if (code === 'ShiftLeft' || code === 'ShiftRight') return false;           // running switches it off
  if (code !== SLOW_KEY || s.mode !== 'walk' || riding(s.driver) || s.wheel || s.panel) return slow;
  return !slow;
}

// metres a second asked for by the keys, before what one carries or has taken
export const walkSpeed = (crouched, air, slow, running) => crouched && !air ? 2.2 : slow ? 1.8 : running ? 9.5 : 5.2;
