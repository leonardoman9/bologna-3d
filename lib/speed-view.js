// How much the view opens with speed (degrees added to the camera's field of view, lib/driving.js). In a car nothing to
// speak of in town, then it stretches: from 40 km/h, half way at about 90, all of it at 140. Never in reverse.
// With it the picture bows at the edges as through a wide lens: BOW is how much, for lib/fine-pass.js.
export const OPEN = 32, BOW = .7;
const rush = u => { const k = Math.min(1, Math.max(0, (u - 11) / 28)); return k * k * (3 - 2 * k); };
export function speedView(u, two, heavy) {
  if (two || heavy) return Math.min(13, Math.abs(u) * .34);      // saddles, vans and trucks as they have always been
  return Math.min(2, Math.max(0, u) * .16) + (OPEN - 2) * rush(u);
}
export const speedBow = (u, two, heavy) => two || heavy ? 0 : BOW * rush(u);
// From outside the camera comes nearer as the view opens: the car keeps most of its size and it is the city that stretches
export const closer = (u, two, heavy) => two || heavy ? 1 : 1 - .3 * rush(u);
