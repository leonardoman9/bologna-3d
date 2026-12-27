// Plain data (no imports), so that tools/patch-quadrilatero.mjs can read it under Node.
// plaster colours seen in Street View, per lane (the same palette is painted into the map by tools/patch-quadrilatero.mjs)
export const PALETTE = {
  pescherie: ['#c9785a', '#d98a64', '#d6a85a', '#b5543e', '#e0b27a'], drapperie: ['#d9a53f', '#d6b36a', '#d99a86', '#c8693f'],
  clavature: ['#c46f4a', '#d8a869', '#d99a86', '#b86a4a', '#e0c08a'], orefici: ['#b86a4a', '#d8a869', '#dcc7a0', '#c46f4a'], ranocchi: ['#e0907a', '#dd9a8a', '#d9b06a'],
};
export const AWNING = { pescherie: ['#7d1f1c', '#8a2a22', '#e8dfc8'], drapperie: ['#1f4a30', '#27553a', '#1f4a30'], clavature: ['#e8dfc8', '#d9ccaa', '#7d1f1c'], orefici: ['#e8dfc8', '#e8dfc8', '#2c3a52'], ranocchi: ['#7d1f1c', '#7d1f1c', '#8a2a22'] };

