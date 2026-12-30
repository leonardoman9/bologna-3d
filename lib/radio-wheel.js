// A wheel to choose from: eight slices round a middle that stands for none (radio off; bare hands). Opened by holding a
// key (N in a car for the radios, Tab on foot for the weapons); the game stands still while it is up (ctx.frozen, main.js).
// The mouse points at a slice, letting the key go takes it, Esc leaves things as they were.
const SLICES = 8, C = 200, R0 = 66, R1 = 192;
const REST = 300;      // ms a stick has to stay centred before the middle is taken
const at = (r, a) => [C + Math.sin(a) * r, C - Math.cos(a) * r].map(v => v.toFixed(1)).join(' ');
const slice = i => { const a = (i - .5) / SLICES * 2 * Math.PI + .012, b = (i + .5) / SLICES * 2 * Math.PI - .012; return `M${at(R0 + 8, a)}L${at(R1, a)}A${R1} ${R1} 0 0 1 ${at(R1, b)}L${at(R0 + 8, b)}A${R0 + 8} ${R0 + 8} 0 0 0 ${at(R0 + 8, a)}Z`; };
const words = (name, x, y) => name.replace(/^(Radio \S+|\S+) /, '$1\n').split('\n').map((w, k, all) => `<text x="${x}" y="${y + (k - (all.length - 1) / 2) * 17 + 5}">${w}</text>`).join('');

// A radio (an entry with `badge`) shows its logo with the name under it. The logo is never in the repo: it is asked of a
// site that serves it when the wheel opens, and until it is here (or if it does not come) a badge of ours stands in its
// place: initials on the station's colour. The logo stands on the wheel with no plate of its own, cut out by an outer
// shadow: a light one round dark logos (`glow: 'light'`), a dark one round light ones.
const PW = 68, PH = 40;      // our own badge
const LW = 80, LH = 50;      // the room a logo may take, inside a slice whichever way the slice points
const GLOW = { light: 'drop-shadow(0 0 1px #fff) drop-shadow(0 0 2px #fff) drop-shadow(0 0 6px #ffffffb0)', dark: 'drop-shadow(0 0 2px #000) drop-shadow(0 2px 5px #000)' };
const initials = name => name.replace(/^Radio /, '').replace(/ Radio$/, '').replace(/d’/, '').split(' ').map(w => w[0]).join('').toUpperCase();
function card({ name, badge }, x, y) {
  const lines = name.replace(/^(Radio \S+|\S+) /, '$1\n').split('\n'), top = y - (LH + 2 + lines.length * 13) / 2;
  return `<g class="logo" data-x="${x}" data-y="${top + LH / 2}"><rect x="${x - PW / 2}" y="${top + (LH - PH) / 2}" width="${PW}" height="${PH}" rx="7" fill="${badge.color}"/><text class="initials" x="${x}" y="${top + LH / 2 + 6}">${initials(name)}</text>${
    lines.map((w, k) => `<text x="${x}" y="${top + LH + 13 + k * 13}">${w}</text>`).join('')}</g>`;
}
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
function fetchLogo(g, { url, glow = 'dark', cut, keep }) {
  if (g.dataset.logo || !navigator.onLine) return;
  g.dataset.logo = 'asked';
  const img = new Image(); if (cut === 'ground') img.crossOrigin = 'anonymous';
  img.onload = () => {
    const NS = 'http://www.w3.org/2000/svg', pic = document.createElementNS(NS, 'image'), shade = document.createElementNS(NS, 'g');
    // a round logo on a square picture keeps its disc only
    const w = cut === 'circle' ? LH : LW, x = +g.dataset.x, y = +g.dataset.y;
    let href = url; if (cut === 'ground') { try { href = cutOut(img, keep); } catch { return; } }
    pic.setAttribute('href', href); pic.setAttribute('x', x - w / 2); pic.setAttribute('y', y - LH / 2); pic.setAttribute('width', w); pic.setAttribute('height', LH);
    if (cut === 'circle') pic.style.clipPath = 'circle(49%)';
    shade.style.filter = GLOW[glow]; shade.append(pic);
    g.querySelector('rect').replaceWith(shade); g.querySelector('.initials').remove();
  };
  img.onerror = () => { delete g.dataset.logo; };      // asked again the next time the wheel opens
  img.src = url;
}

export function radioWheel(ctx, stations, done, { id = 'radio-wheel', title = 'Ruota delle radio', off = 'Radio off' } = {}) {
  let box = null, tip = null, sel = -1, start = -1, px = 0, py = 0;
  let rest = null;      // null: no stick to watch; 0: pushed out; else since when it has been back in the middle
  // a pointer of its own: a captured mouse has no cursor to show
  const size = () => Math.min(440, .92 * Math.min(innerWidth, innerHeight)) / (C * 2), point = () => { tip.setAttribute('cx', C + px / size()); tip.setAttribute('cy', C + py / size()); tip.style.opacity = Math.hypot(px, py) < R0 * size() * .6 ? 0 : 1; };
  const mark = () => box.querySelectorAll('[data-i]').forEach(g => g.classList.toggle('on', +g.dataset.i === sel));
  function build() {
    const css = document.createElement('style'); css.textContent = `#${id} { position: fixed; inset: 0; z-index: 8; display: grid; place-items: center; background: #05060899; cursor: none; }
#${id}[hidden] { display: none; } #${id} svg { width: min(440px, 92vmin); height: min(440px, 92vmin); font: 600 15px system-ui, sans-serif; text-anchor: middle; fill: #fff; }
#${id} path, #${id} circle { fill: #141518e6; stroke: #ffffff2e; } #${id} .logo text { font-size: 12px; } #${id} .logo .initials { font-size: 17px; font-weight: 700; } #${id} .logo text { paint-order: stroke; stroke: #000a; stroke-width: 2.5px; } #${id} .empty path { fill: #14151873; stroke: #ffffff17; } #${id} .on path, #${id} .on circle { fill: #a8432a; stroke: #fff; stroke-width: 2; }`;
    document.head.append(css); box = document.createElement('div'); box.id = id; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title); document.body.append(box);
    let out = `<svg viewBox="0 0 ${C * 2} ${C * 2}">`;
    for (let i = 0; i < SLICES; i++) { const a = i / SLICES * 2 * Math.PI, s = stations[i], [x, y] = at((R0 + 8 + R1) / 2, a).split(' ').map(Number); out += `<g data-i="${i}"${s ? '' : ' class="empty"'}><path d="${slice(i)}"/>${s ? (s.badge ? card : (q, a, b) => words(q.name, a, b))(s, x, y) : ''}</g>`; }
    box.innerHTML = out + `<g data-i="-1"><circle cx="${C}" cy="${C}" r="${R0}"/>${words(off, C, C)}</g><circle class="tip" r="7" style="fill:#fff;stroke:#000;stroke-width:2;pointer-events:none"/></svg>`;
    tip = box.querySelector('.tip');
  }
  // while it is up the mouse belongs to the wheel: nothing turns the view, punches or kicks behind it
  const move = e => {
    if (!api.open) return; e.stopImmediatePropagation();
    if (e.type !== 'pointermove') return;
    // counted from the middle, wherever the real mouse happens to be: the wheel always opens on the hands (or radio off)
    px += e.movementX; py += e.movementY; const l = Math.hypot(px, py); if (l > 160) { px *= 160 / l; py *= 160 / l; }
    point(); rest = null;
    const a = Math.atan2(px, -py), i = Math.hypot(px, py) < (R0 + 6) * size() ? -1 : (Math.round(a / (2 * Math.PI) * SLICES) + SLICES) % SLICES;
    sel = i < stations.length ? i : start; mark();      // an empty slice leaves what there was
  };
  for (const n of ['pointermove', 'mousemove', 'pointerdown', 'mousedown', 'click', 'wheel']) addEventListener(n, move, { capture: true, passive: true });
  const api = {
    open: false,
    // A controller points with a stick (called every frame): pushed out, its direction is the slice; brought back to the
    // centre and kept there for REST ms, it is the middle. Sooner than that the slice stays, so the stick may spring back
    // while the button is let go. A stick never touched leaves the choice the wheel opened on
    aim(x, y) {
      if (!api.open) return;
      const m = Math.hypot(x, y);
      if (m >= .5) {
        rest = 0; px = x * 130; py = y * 130; point();
        const i = (Math.round(Math.atan2(x, -y) / (2 * Math.PI) * SLICES) + SLICES) % SLICES;
        sel = i < stations.length ? i : start; mark();
      } else if (rest != null) {
        if (m > .2) rest = 0;      // still on its way
        else if (!rest) rest = performance.now();
        else if (performance.now() - rest >= REST) { rest = null; sel = -1; px = py = 0; point(); mark(); }
      }
    },
    set(list) { if (list.map(q => q.name).join() === stations.map(q => q.name).join()) return; stations = list; box?.remove(); box = null; },      // what is on offer has changed
    show(current) { if (!box) build(); stations.forEach((s, i) => { if (s.badge?.url) fetchLogo(box.querySelector(`[data-i="${i}"] .logo`), s.badge); }); start = sel = current ?? -1; px = py = 0; rest = null; point(); api.open = ctx.frozen = true; box.hidden = false; mark(); },
    close(take) {
      if (!api.open) return; api.open = ctx.frozen = false; box.hidden = true;
      ctx.renderer?.domElement.dispatchEvent(new PointerEvent('pointerleave'));      // the view does not jump to where the mouse went
      if (take) done(sel < 0 ? null : sel);
    },
  };
  (ctx.wheels ||= []).push(api);
  return api;
}
