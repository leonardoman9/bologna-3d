// Severed limbs: who loses what, and to which blow. Five cuts — the head, an arm above the elbow, a leg above the knee —
// as bits of p.cut, which the people's shader reads (lib/people-shader.js: written negative into the stride). Only an adult
// who is dead, or dies of that very blow, at «Sangue: Completo» (lib/gore.js), and never whoever the story or a place needs
// (lib/protection.js). Fists, kicks, fire, things thrown and ordinary crashes take nothing off, ever.
import { limbsAllowed } from './gore.js';
import { whole } from './protection.js';

export const HEAD = 1, ARM_L = 2, ARM_R = 4, LEG_L = 8, LEG_R = 16;
// where each cut is on the rest-pose body, in body units: height of the cut, length of what comes off (the shader agrees)
export const CUT = { [HEAD]: { y: 1.50, len: .25 }, [ARM_L]: { y: 1.22, len: .47 }, [ARM_R]: { y: 1.22, len: .47 }, [LEG_L]: { y: .62, len: .62 }, [LEG_R]: { y: .62, len: .62 } };
const MOST = 2;
export const pieces = bits => (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1) + (bits >> 3 & 1) + (bits >> 4 & 1);

// What this blow takes off p, added to p.cut; returns the new bits. blow: the damage of the whole blow; (dx, dz): the way it
// goes; h: height of the blow above the feet; how: 'explosion', 'bullet', 'tram', 'train', 'fast' (over 90 km/h), or anything else.
export function sever(p, blow, dx, dz, h, how, R = Math.random) {
  if (!p.dead || !limbsAllowed() || whole(p) || p.own?.frame) return 0;
  const had = p.cut || 0; let room = MOST - pieces(had); if (room <= 0) return 0;
  let cut = 0;
  const take = bit => { if (room > 0 && !((had | cut) & bit)) { cut |= bit; room--; } };
  // the side the blow comes from, as the person sees it
  const right = -(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) > 0, limb = () => R() < .5 ? (right ? ARM_R : ARM_L) : right ? LEG_R : LEG_L;
  if (how === 'explosion') {
    if (blow < 120) return 0;
    take(R() < .08 ? HEAD : limb());
    if (blow >= 150) { take(limb()); if (pieces(cut) < 2) take(right ? (cut & ARM_R ? LEG_R : ARM_R) : cut & ARM_L ? LEG_L : ARM_L); }
  } else if (how === 'bullet') { if (h / (p.scale || 1) > 1.5 && R() < .5) take(HEAD); }
  else if (how === 'tram' || how === 'train' || how === 'fast') { if (R() < 1 / 3) take(right ? LEG_R : LEG_L); }
  p.cut = had | cut; return cut;
}
