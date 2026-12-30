// How much the view opens with speed (degrees added to the camera's field of view, lib/driving.js). In a car nothing to
// speak of in town, then it stretches. From outside (`out`) it starts sooner and goes further than from the seat, where the
// cabin already frames the road: all of it at 120 km/h, against 140. Never in reverse.
// With it the picture bows at the edges as through a wide lens (lib/fine-pass.js).
const SEAT = { open: 32, bow: .7, from: 11, to: 39 }, OUT = { open: 50, bow: 1.15, from: 8, to: 33 };
const rush = (u, w) => { const k = Math.min(1, Math.max(0, (u - w.from) / (w.to - w.from))); return k * k * (3 - 2 * k); };
export function speedView(u, two, heavy, out) {
  if (two || heavy) return Math.min(13, Math.abs(u) * .34);      // saddles, vans and trucks as they have always been
  const w = out ? OUT : SEAT; return Math.min(2, Math.max(0, u) * .16) + (w.open - 2) * rush(u, w);
}
export const speedBow = (u, two, heavy, out) => two || heavy ? 0 : (out ? OUT : SEAT).bow * rush(u, out ? OUT : SEAT);
// From outside the camera comes nearer as the view opens: the car keeps its size and it is the city that stretches
export const closer = (u, two, heavy) => two || heavy ? 1 : 1 - .45 * rush(u, OUT);
