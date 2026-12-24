// Painted textures of the Autostazione: the big letters, shop boards, road signs, departure boards and posters.
// Everything is drawn here; the real operators' logos and adverts are replaced by plain wording.
import * as THREE from 'three';

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const F = 'Futura, "Century Gothic", Helvetica, Arial, sans-serif';
const fit = (g, text, x, y, max, size, weight = 700) => { g.font = `${weight} ${size}px ${F}`; g.fillText(text, x, y, max); };

// Separate raised letters (transparent around them), as on both fronts
export function letters(text, color, w, h, spacing = .2) {
  return canvas(w, h, g => {
    g.textBaseline = 'middle'; g.textAlign = 'center';
    let size = h*.92; g.font = `800 ${size}px ${F}`;
    const step = () => [...text].reduce((s, c) => s + g.measureText(c).width + size*spacing, -size*spacing);
    if (step() > w - 8) { size *= (w - 8)/step(); g.font = `800 ${size}px ${F}`; }
    let x = (w - step())/2;
    for (const c of text) { const cw = g.measureText(c).width; g.fillStyle = '#4a3b16'; g.fillText(c, x + cw/2 + 3, h/2 + 4); g.fillStyle = color; g.fillText(c, x + cw/2, h/2); x += cw + size*spacing; }
  });
}
export function board(lines, { w = 512, h = 128, bg = '#24406e', fg = '#f4efe2', size = 0, border = true } = {}) {
  return canvas(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = fg; g.lineWidth = Math.max(3, h/32); g.strokeRect(g.lineWidth, g.lineWidth, w - 2*g.lineWidth, h - 2*g.lineWidth); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const step = h/(lines.length + .25);
    lines.forEach((l, i) => fit(g, l, w/2, step*(i + .65), w - 28, size || step*.72));
  });
}
// The entrance road sign at the garage end of the yard
export function entranceSign() {
  return canvas(768, 544, (g, w, h) => {
    g.fillStyle = '#1f5fae'; g.fillRect(0, 0, w, h); g.fillStyle = '#ece5c8'; g.fillRect(0, h*.74, w, h*.26);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f1ead0';
    fit(g, 'AUTOSTAZIONE', w/2, 72, w - 40, 104, 800); fit(g, 'INGRESSO  AUTOLINEE', w/2, 184, w - 40, 70); fit(g, 'nazionali · internazionali', w/2, 296, w - 40, 64);
    g.fillStyle = '#1b4f95'; fit(g, 'CAP.25  BUS TURISTICI', w/2, h*.87, w - 40, 72, 800);
  });
}
// Departure board: repainted when the shown minute changes. Times follow the city clock.
const TOWNS = [['FIRENZE', 'A'], ['ANCONA', 'B'], ['FERRARA', 'C'], ['MILANO', 'D'], ['ROMA', 'E'], ['TORINO', 'F'], ['VENEZIA', 'G'], ['BARI', 'H'], ['NAPOLI', 'I'], ['CENTO', 'L'], ['IMOLA', 'M'], ['PORRETTA', 'N'], ['SIENA', 'O'], ['PERUGIA', 'P'], ['MÜNCHEN', 'Q'], ['LJUBLJANA', 'R'], ['GENOVA', 'S'], ['PESCARA', 'T']];
export function departures(title, seed = 0) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 400; const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.paint = minute => {
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, 640, 400); g.textBaseline = 'middle';
    g.fillStyle = '#f2c230'; g.textAlign = 'left'; g.font = `700 30px ${F}`; g.fillText(title, 16, 28);
    g.textAlign = 'right'; g.fillText(`${String(Math.floor(minute/60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`, 624, 28);
    g.fillStyle = '#8d939c'; g.font = `600 17px ${F}`; g.textAlign = 'left'; g.fillText('ORA', 16, 66); g.fillText('DESTINAZIONE', 120, 66); g.textAlign = 'right'; g.fillText('STALLO', 624, 66);
    for (let i = 0, t = Math.floor(minute/7)*7 + 7; i < 9; i++, t += 7 + (t*13 + seed) % 9) {
      const [town] = TOWNS[(Math.floor(t/7) + seed*5 + i) % TOWNS.length], m = t % 1440, y = 98 + i*34;
      g.fillStyle = i % 2 ? '#15181d' : '#101318'; g.fillRect(8, y - 16, 624, 32);
      g.fillStyle = '#ffd25a'; g.font = `700 24px ui-monospace, Menlo, monospace`; g.textAlign = 'left';
      g.fillText(`${String(Math.floor(m/60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, 16, y); g.fillText(town, 120, y); g.textAlign = 'right'; g.fillText(String(1 + (t*7 + seed) % 23), 624, y);
    }
    tex.needsUpdate = true;
  };
  tex.paint(720);
  return tex;
}
// A shop window seen through glass: white frames, a door, the lit room behind, a few notices
export function windowDisplay(tint, seed) {
  return canvas(512, 256, (g, w, h) => {
    let s = seed*97 + 5; const R = () => (s = s*16807 % 2147483647)/2147483647;
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#2b383f'); sky.addColorStop(.55, '#46555a'); sky.addColorStop(1, '#2a3032'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(255,236,196,${.12 + R()*.2})`; g.fillRect(12 + i*72 + R()*20, 22 + R()*14, 34 + R()*20, 7); }
    g.fillStyle = '#6d6a62'; g.fillRect(40 + R()*200, h*.64, 130, h*.2);                       // a counter inside
    for (let i = 0; i < 3; i++) { const x = 24 + i*170 + R()*50, y = 78 + R()*40, pw = 34 + R()*22; g.fillStyle = '#e8e4d6'; g.fillRect(x, y, pw, pw*1.3); g.fillStyle = tint; g.fillRect(x + 3, y + 3, pw - 6, pw*.45); g.fillStyle = '#55504a'; for (let k = 0; k < 3; k++) g.fillRect(x + 6, y + pw*.7 + k*7, pw*(.4 + R()*.4), 2); }
    g.fillStyle = 'rgba(190,215,225,.10)'; g.beginPath(); g.moveTo(w*.15, h); g.lineTo(w*.42, 0); g.lineTo(w*.58, 0); g.lineTo(w*.31, h); g.fill();
    g.fillStyle = '#d5d6d2'; for (let i = 0; i <= 5; i++) g.fillRect(i*(w - 7)/5, 0, 7, h); g.fillRect(0, 0, w, 8); g.fillRect(0, h*.2, w, 5); g.fillRect(0, h - 12, w, 12);
    g.fillRect((w - 7)/5*2.5, h*.2, 5, h); g.fillStyle = '#9da0a2'; g.fillRect((w - 7)/5*2.5 - 18, h*.56, 8, 30); g.fillRect((w - 7)/5*2.5 + 16, h*.56, 8, 30);
  });
}
export function shutter() {
  return canvas(128, 256, (g, w, h) => { g.fillStyle = '#8f8d88'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 9) { g.fillStyle = '#b4b2ac'; g.fillRect(0, y, w, 3); g.fillStyle = '#65635f'; g.fillRect(0, y + 7, w, 2); } });
}
