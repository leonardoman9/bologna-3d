// Who cannot be harmed, in one place. Children (age 0) and the immortals: no blow, no blood, no fall, never a severed limb —
// at every setting and with no switch. Whoever the story or a place needs is never dismembered either.
import { OUTFITS } from './people-body.js';
export const isChild = p => p?.age === 0;
export const spared = p => !p || p.age === 0 || !!p.immortal;                 // nothing of any kind happens to them
export const whole = p => spared(p) || !!(p.script || p.home || p.talkName || p.actor || p.double || OUTFITS[p.outfit]?.story);      // always in one piece
