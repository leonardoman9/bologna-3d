// Colours of dawn and dusk, as sRGB numbers, by the height of the sun. Evening is warm and dusty, morning cooler, rose
// and clean. They only take over inside the window of the low sun (lib/sky-dusk.js): noon and deep night keep the
// colours of layers/sky.js. No bright purple: test/sky.mjs holds every violet to a low saturation.
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const ramp = l => l.map(([x, ...c]) => [x, ...c.map(hex)]);      // height, orange kind, rose kind
export const PAL = {
  pm: {
    zen: ramp([[-.2, '#0d1a3c', '#0f1a3c'], [-.1, '#20335f', '#27345e'], [-.02, '#38568f', '#46568a'], [.08, '#4a76b0', '#5673ab'], [.25, '#4a85c2', '#4f84c0']]),
    hor: ramp([[-.2, '#2b3050', '#2f3052'], [-.11, '#6e4a55', '#665068'], [-.05, '#b8654c', '#b06070'], [.01, '#e8854c', '#d9777a'], [.08, '#f3ac66', '#eaa48c'], [.2, '#f0d2a8', '#ecd0bc'], [.34, '#d6dfe2', '#d6dde4']]),
    opp: ramp([[-.2, '#252c4c', '#272c4c'], [-.11, '#454466', '#4b4668'], [-.05, '#7a647c', '#86657c'], [.01, '#b0909a', '#bf919c'], [.08, '#d2b0a0', '#d8aeac'], [.2, '#d4d2d0', '#d6d0d4'], [.34, '#d0dde6', '#d0dce6']]),
    sun: ramp([[0, '#ff6a30', '#ff6a52'], [.07, '#ff9048', '#ff9470'], [.16, '#ffb878', '#ffbc94'], [.3, '#ffdcb0', '#ffdcc0']]),
    // clouds: the side that takes the light (gold, rose, mauve, blue grey as the sun goes under) and the belly
    lit: ramp([[-.2, '#2c3654', '#303654'], [-.11, '#6c5a74', '#765c78'], [-.05, '#cf7672', '#d0738c'], [.01, '#ff9458', '#f68a86'], [.08, '#ffc178', '#ffb4a0'], [.25, '#fde8c8', '#fbe4d8']]),
    dark: ramp([[-.2, '#121a34', '#141a34'], [-.11, '#2c3050', '#322f50'], [-.02, '#6a4c5c', '#6c5064'], [.08, '#8a6a70', '#8a6c7c'], [.3, '#aab4c4', '#acb2c4']]),
  },
  am: {
    zen: ramp([[-.2, '#0e1c40', '#101c40'], [-.1, '#22396a', '#283a6a'], [-.02, '#46689f', '#4d679e'], [.08, '#5689c0', '#5c86bc'], [.25, '#4e8ccb', '#508bca']]),
    hor: ramp([[-.2, '#2b3254', '#2e3254'], [-.11, '#5a5470', '#66546c'], [-.05, '#b07a78', '#b47484'], [.01, '#eaa282', '#e99a9c'], [.08, '#f3c3a6', '#f0bcb6'], [.2, '#e9dfd2', '#eadcda'], [.34, '#d2e2ec', '#d2e0ec']]),
    opp: ramp([[-.2, '#262f52', '#282f52'], [-.11, '#44507a', '#4a507a'], [-.05, '#75769a', '#80749a'], [.01, '#a9a0b4', '#b79fb4'], [.08, '#c9c2cc', '#d0bfc8'], [.2, '#d2dae0', '#d4d8e0'], [.34, '#d0e0ea', '#d0dfea']]),
    sun: ramp([[0, '#ff8a58', '#ff8272'], [.07, '#ffab7a', '#ffa690'], [.16, '#ffcca4', '#ffc8b0'], [.3, '#ffe6c8', '#ffe4d2']]),
    lit: ramp([[-.2, '#303c5c', '#343c5c'], [-.11, '#6a6484', '#726484'], [-.05, '#c88a92', '#ca849c'], [.01, '#ffb294', '#fca6ac'], [.08, '#ffd4b4', '#fcccc4'], [.25, '#f6ece4', '#f6eae8']]),
    dark: ramp([[-.2, '#141e3a', '#161e3a'], [-.11, '#303a5c', '#363a5c'], [-.02, '#646078', '#6a5e76'], [.08, '#8a8498', '#8c8296'], [.3, '#b2bece', '#b4bcce']]),
  },
};
// into out = [r, g, b]: the colour of the ramp at height e, on the way from orange to rose by tint, muted or full by q
export function skyColor(half, what, e, look, out) {
  const s = PAL[half][what]; let i = 0; while (i < s.length - 2 && e > s[i + 1][0]) i++;
  const a = s[i], b = s[i + 1], k = Math.min(1, Math.max(0, (e - a[0]) / (b[0] - a[0]))), t = look.tint;
  for (let c = 0; c < 3; c++) out[c] = (a[1][c] * (1 - t) + a[2][c] * t) * (1 - k) + (b[1][c] * (1 - t) + b[2][c] * t) * k;
  const L = .2126 * out[0] + .7152 * out[1] + .0722 * out[2], sat = .42 + .78 * look.q;      // a quiet day is grey, an ordinary one restrained, only a rare one is full
  for (let c = 0; c < 3; c++) out[c] = Math.min(1, Math.max(0, L + (out[c] - L) * sat));
  return out;
}
