// The logo of a station (lib/radio-stations.js, `badge`) wherever its name is shown: asked of a site that serves it, never
// kept in the repo, with no plate of its own and cut out by an outer shadow (a light one round dark logos, a dark one
// round light ones). The wheel (lib/radio-wheel.js) draws it in SVG; everything else calls stationLogo.
export const GLOW = { light: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 2px #fff) drop-shadow(0 0 6px #ffffffb0)', dark: 'drop-shadow(0 0 2px #000) drop-shadow(0 2px 5px #000)' };

// a logo drawn on a plain ground: what of that colour reaches the edges is made clear (needs a server that allows it, CORS)
export function cutOut(img, keep = 1) {
  const c = document.createElement('canvas'), w = c.width = img.naturalWidth, h = c.height = Math.round(img.naturalHeight * keep), x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const data = x.getImageData(0, 0, w, h), p = data.data, ground = [p[0], p[1], p[2]], seen = new Uint8Array(w * h), todo = [];
  const visit = i => { if (!seen[i]) { seen[i] = 1; const d = Math.abs(p[i * 4] - ground[0]) + Math.abs(p[i * 4 + 1] - ground[1]) + Math.abs(p[i * 4 + 2] - ground[2]); if (d < 90) { p[i * 4 + 3] = d < 45 ? 0 : (d - 45) * 5.6; todo.push(i); } } };
  for (let i = 0; i < w; i++) { visit(i); visit((h - 1) * w + i); }
  for (let i = 0; i < h; i++) { visit(i * w); visit(i * w + w - 1); }
  while (todo.length) { const i = todo.pop(), col = i % w; if (col) visit(i - 1); if (col < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < w * (h - 1)) visit(i + w); }
  x.putImageData(data, 0, 0);
  return c.toDataURL();
}
const ready = new Map();      // address -> what to draw, once it has come
// Puts the station's logo in `slot`, w by h pixels; until it is here (or if it does not come) it stays empty. `light`:
// the ground is light, so the one white logo is drawn dark and the shadows are soft.
export function stationLogo(slot, station, { w, h, light = false }) {
  const { url, cut, keep, glow } = station?.badge || {};
  if (slot.dataset.logo === (url || '')) return;
  slot.dataset.logo = url || ''; slot.replaceChildren();
  if (!url) return;
  const show = src => {
    if (slot.dataset.logo !== url) return;      // another station by now
    const pic = new Image(), shade = document.createElement('span');
    pic.src = src; pic.alt = ''; pic.style.cssText = `display:block;max-width:${w}px;max-height:${h}px;object-fit:contain` + (cut === 'circle' ? ';clip-path:circle(49%)' : '');
    shade.style.cssText = 'display:block;filter:' + (light ? (glow || cut ? '' : 'brightness(.2) ') + 'drop-shadow(0 1px 3px #0007)' : GLOW[glow || 'dark']);
    shade.append(pic); slot.replaceChildren(shade);
  };
  if (ready.has(url)) return show(ready.get(url));
  if (!navigator.onLine) { slot.dataset.logo = ''; return; }
  const img = new Image(); if (cut === 'ground') img.crossOrigin = 'anonymous';
  img.onload = () => { let src = url; try { if (cut === 'ground') src = cutOut(img, keep); } catch { return; } ready.set(url, src); show(src); };
  img.onerror = () => { if (slot.dataset.logo === url) slot.dataset.logo = ''; };
  img.src = url;
}
