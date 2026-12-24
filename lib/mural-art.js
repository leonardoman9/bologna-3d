// The big red mural on the corner of Piazza Verdi and Via Zamboni ("Storia partigiana"), repainted from scratch after the
// look of the real wall: an original drawing, no photo and no portrait. Also the two banners that hang above it.
import { letters, writing, hammerSickle } from './graffiti-art.js';
const PX = 100;                                   // pixels per metre
export const HIGH = 3.3;                          // height of the painted base, cornice included

export function muralAtlas() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1400; c.height = 1024;
  let seed = 977; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cells = {};
  const cell = (name, x, y, w, h, draw) => { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(w, h); g.restore();
    cells[name] = { u0: x / c.width, u1: (x + w) / c.width, v0: 1 - (y + h) / c.height, v1: 1 - y / c.height, w: w / PX, h: h / PX }; };
  const box = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  const base = (w, h, colour) => { box(0, 0, w, h, colour); for (let i = 0; i < w * .5; i++) { g.globalAlpha = .08; box(R() * w, R() * h, 2 + R() * 14, 2 + R() * 9, R() < .5 ? '#2a0806' : '#f2b8a0'); } g.globalAlpha = 1;
    box(0, 0, w, 24, '#c9b79c'); box(0, 24, w, 5, '#6e5a48'); };          // stone cornice
  const barred = (x, w) => { const y = 55, h = 190; box(x - 9, y - 9, w + 18, h + 20, '#c2ae92'); box(x, y, w, h, '#2b2a2c'); g.strokeStyle = '#8b8780'; g.lineWidth = 5;
    for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(x + w * i / 6, y); g.lineTo(x + w * i / 6, y + h); g.stroke(); g.beginPath(); g.moveTo(x, y + h * i / 6); g.lineTo(x + w, y + h * i / 6); g.stroke(); } };
  const text = (x, y, w, h, lines, o) => { g.save(); g.translate(x, y); writing(g, w, h, lines.map(([t, c]) => [t.toUpperCase(), c]), R, o); g.restore(); };

  cell('left', 0, 0, 1340, HIGH * PX, (w, h) => {
    base(w, h, '#a3170f');
    for (let k = 0; k < 6; k++) { const y = 34 + k * 50, off = k % 2 ? 22 : 0; box(0, y, 100 - off, 44, '#c4231a'); box(0, y + 40, 100 - off, 5, '#6d0d08'); box(96 - off, y, 5, 44, '#6d0d08'); }   // rusticated corner
    // a raised fist with a red flag
    g.strokeStyle = '#1c1a1a'; g.lineWidth = 9; g.beginPath(); g.moveTo(245, 330); g.lineTo(245, 45); g.stroke();
    g.fillStyle = '#e5382a'; g.beginPath(); g.moveTo(250, 48); g.bezierCurveTo(300, 30, 330, 80, 385, 52); g.lineTo(372, 140); g.bezierCurveTo(330, 165, 295, 115, 250, 140); g.closePath(); g.fill();
    g.save(); g.translate(290, 66); hammerSickle(g, 60, 60, '#ffd34a', R, false); g.restore();
    g.fillStyle = '#171414'; g.beginPath(); g.moveTo(185, 330); g.lineTo(218, 205); g.lineTo(268, 205); g.lineTo(262, 330); g.fill();
    g.fillStyle = '#e9e1d2'; g.beginPath(); g.ellipse(244, 190, 34, 29, 0, 0, 7); g.fill(); g.strokeStyle = '#171414'; g.lineWidth = 6; g.stroke();
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(218 + k * 14, 168); g.lineTo(218 + k * 14, 188); g.stroke(); }
    text(105, 225, 140, 95, [['14.10', '#f6eee0'], ['2014', '#f6eee0']]);
    barred(420, 105);
    text(545, 40, 420, 90, [['nella memoria l\'esempio', '#f5cf6a'], ['nella lotta la pratica', '#f5cf6a']], { weight: .09 });
    for (const [o, colour, wt] of [[7, '#161212', .24], [0, '#fbf5ea', .15]]) { letters(g, 'STORIA', 640 + o, 138 + o, 80, colour, R, { weight: wt, wobble: .12, maxW: 330, halo: false, drip: 0 }); letters(g, 'PARTIGIANA', 550 + o, 232 + o, 80, colour, R, { weight: wt, wobble: .12, maxW: 520, halo: false, drip: 0 }); }
    barred(1075, 95);
    text(1185, 60, 150, 190, [['una storia', '#f6eee0'], ['che', '#f6eee0'], ['continua', '#f6eee0']]);
  });
  cell('right', 0, 350, 950, HIGH * PX, (w, h) => {
    base(w, h, '#a3170f');
    text(20, 80, 300, 180, [['ieri come oggi', '#f7a21c'], ['piazza verdi', '#f7a21c'], ['non si spegne', '#f7a21c']], { weight: .14 });
    // the two flags in a ring
    g.fillStyle = '#f2ede3'; g.beginPath(); g.arc(460, 180, 135, 0, 7); g.fill(); g.lineWidth = 24; g.strokeStyle = '#141112'; g.stroke();
    const flag = (x, y, colour) => { g.strokeStyle = '#141112'; g.lineWidth = 8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 55, y + 130); g.stroke(); g.fillStyle = colour; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 45, y - 30, x + 80, y + 25, x + 140, y - 2); g.lineTo(x + 160, y + 68); g.bezierCurveTo(x + 105, y + 96, x + 70, y + 42, x + 28, y + 68); g.closePath(); g.fill(); };
    flag(385, 100, '#141112'); flag(352, 130, '#d9271b');
    // the rolled shutter of the bookshop
    box(630, 40, 250, 290, '#c2ae92'); box(645, 82, 220, 248, '#b9bcbd'); for (let y = 92; y < 330; y += 13) box(645, y, 220, 3, '#7d8285'); box(645, 52, 220, 28, '#3a3432');
    text(650, 53, 210, 26, [['cooperativa libraria', '#d9cfc0']], { halo: false, drip: 0, weight: .13 });
    text(655, 150, 200, 110, [['CUA', '#c4231a']], { weight: .16 });
    box(890, 60, 60, 270, '#d9d2c4'); for (let i = 0; i < 16; i++) box(892 + R() * 34, 90 + R() * 200, 22, 28, ['#f4f1ea', '#f3d94f', '#e7a3a0', '#bcd3e6'][i % 4]);
  });
  cell('sheet', 0, 700, 280, 140, (w, h) => { box(0, 0, w, h, '#efeae0'); text(8, 8, w - 16, h - 16, [['BOLOGNA SALVA SPAZI!', '#141112'], ['occupare', '#c4231a'], ['è giusto', '#c4231a']], { halo: false }); });
  cell('yellow', 300, 700, 75, 230, (w, h) => { box(0, 0, w, h, '#f6d80f'); g.fillStyle = '#121212'; g.textAlign = 'center';
    g.font = '700 17px "Gill Sans", sans-serif'; ['VERITÀ', 'PER', 'GIULIO', 'REGENI'].forEach((t, i) => g.fillText(t, w / 2, 62 + i * 38, w - 8)); });
  return { canvas: c, cells };
}
