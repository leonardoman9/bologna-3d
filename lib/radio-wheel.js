// A wheel to choose from: eight slices round a middle that stands for none (radio off; bare hands). Opened by holding a
// key (N in a car for the radios, Tab on foot for the weapons); the game stands still while it is up (ctx.frozen, main.js).
// The mouse points at a slice, letting the key go takes it, Esc leaves things as they were.
const SLICES = 8, C = 200, R0 = 66, R1 = 192;
const REST = 300;      // ms a stick has to stay centred before the middle is taken
const at = (r, a) => [C + Math.sin(a) * r, C - Math.cos(a) * r].map(v => v.toFixed(1)).join(' ');
const slice = i => { const a = (i - .5) / SLICES * 2 * Math.PI + .012, b = (i + .5) / SLICES * 2 * Math.PI - .012; return `M${at(R0 + 8, a)}L${at(R1, a)}A${R1} ${R1} 0 0 1 ${at(R1, b)}L${at(R0 + 8, b)}A${R0 + 8} ${R0 + 8} 0 0 0 ${at(R0 + 8, a)}Z`; };
const words = (name, x, y) => name.replace(/^(Radio \S+|\S+) /, '$1\n').split('\n').map((w, k, all) => `<text x="${x}" y="${y + (k - (all.length - 1) / 2) * 17 + 5}">${w}</text>`).join('');

export function radioWheel(ctx, stations, done, { id = 'radio-wheel', title = 'Ruota delle radio', off = 'Radio off' } = {}) {
  let box = null, tip = null, sel = -1, start = -1, px = 0, py = 0;
  let rest = null;      // null: no stick to watch; 0: pushed out; else since when it has been back in the middle
  // a pointer of its own: a captured mouse has no cursor to show
  const size = () => Math.min(440, .92 * Math.min(innerWidth, innerHeight)) / (C * 2), point = () => { tip.setAttribute('cx', C + px / size()); tip.setAttribute('cy', C + py / size()); };
  const mark = () => box.querySelectorAll('[data-i]').forEach(g => g.classList.toggle('on', +g.dataset.i === sel));
  function build() {
    const css = document.createElement('style'); css.textContent = `#${id} { position: fixed; inset: 0; z-index: 8; display: grid; place-items: center; background: #05060899; cursor: none; }
#${id}[hidden] { display: none; } #${id} svg { width: min(440px, 92vmin); height: min(440px, 92vmin); font: 600 15px system-ui, sans-serif; text-anchor: middle; fill: #fff; }
#${id} path, #${id} circle { fill: #141518e6; stroke: #ffffff2e; } #${id} .empty path { fill: #14151873; stroke: #ffffff17; } #${id} .on path, #${id} .on circle { fill: #a8432a; stroke: #fff; stroke-width: 2; }`;
    document.head.append(css); box = document.createElement('div'); box.id = id; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', title); document.body.append(box);
    let out = `<svg viewBox="0 0 ${C * 2} ${C * 2}">`;
    for (let i = 0; i < SLICES; i++) { const a = i / SLICES * 2 * Math.PI, s = stations[i], [x, y] = at((R0 + 8 + R1) / 2, a).split(' ').map(Number); out += `<g data-i="${i}"${s ? '' : ' class="empty"'}><path d="${slice(i)}"/>${s ? words(s.name, x, y) : ''}</g>`; }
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
    show(current) { if (!box) build(); start = sel = current ?? -1; px = py = 0; rest = null; point(); api.open = ctx.frozen = true; box.hidden = false; mark(); },
    close(take) {
      if (!api.open) return; api.open = ctx.frozen = false; box.hidden = true;
      ctx.renderer?.domElement.dispatchEvent(new PointerEvent('pointerleave'));      // the view does not jump to where the mouse went
      if (take) done(sel < 0 ? null : sel);
    },
  };
  (ctx.wheels ||= []).push(api);
  return api;
}
