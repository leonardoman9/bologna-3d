// What a crater (lib/craters.js) has to know about the ground that other layers draw: which materials paint it, so that
// they are cut open over a hole, and which places have a paving of their own colour. No Three.js, so anyone can use it.
export const GROUND = new Map();      // material -> the highest local height (metres) it is cut at: walls above stay whole
export const ZONES = [];              // { has(x, z), kind }: pavings the map data do not know about
export function craterable(material, top = .16) { GROUND.set(material, top); return material; }
