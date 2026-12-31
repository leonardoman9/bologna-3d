// «Sangue: Completo / Leggero / No» (menu Esc): the one gate for everything that is blood — drops, stains on the ground and on
// walls, pools, stains on clothes and on seats, severed limbs. Remembered in the browser. Every amount is here.
// Children and whoever the story needs are protected apart, at every level and with no switch (lib/protection.js).
const KEY = 'bologna-sangue';
export const LEVELS = ['full', 'light', 'off'];
const SHARE = { full: 1, light: .5, off: 0 };
// how «Completo» looks, about a third soberer than it used to: drops thrown, length of the streaks and smears, and how far a
// person's clothes can redden (0..1)
export const LOOK = { amount: .67, streak: .67, clothes: .7 };
let level = 'full';
try { const v = globalThis.localStorage?.getItem(KEY); if (LEVELS.includes(v)) level = v; } catch {}
const listeners = new Set();
export const goreLevel = () => level;
export const goreShare = () => SHARE[level];        // 1, .5 or 0: what every amount of blood is multiplied by
export const limbsAllowed = () => level === 'full';
export function setGore(v) {
  if (!LEVELS.includes(v) || v === level) return;
  level = v;
  try { if (v === 'full') globalThis.localStorage?.removeItem(KEY); else globalThis.localStorage?.setItem(KEY, v); } catch {}
  for (const f of listeners) f(v);
}
export const onGore = f => (listeners.add(f), () => listeners.delete(f));
