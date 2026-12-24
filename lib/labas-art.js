// The painted sheet of Làbas (layers/labas.js). All of it is our own drawing: the murals and the lettering take only the
// spirit of published photos of the place (warm sunset lettering on the alley wall, the white banner of the courtyard);
// the only words are the name of the place, what it calls itself, its market and its bike workshop.
import { paint } from './verdi-kit.js';

export const R = {
  banner: [0, 0, 1024, 150], graffiti: [0, 150, 1024, 224], waves: [0, 374, 1024, 224],
  cat: [0, 598, 420, 300], harvest: [420, 598, 420, 300], chalk: [840, 598, 184, 300],
  brick: [0, 898, 126, 126], bike: [130, 898, 380, 90], market: [512, 898, 380, 90], two: [896, 898, 64, 64], poster: [960, 898, 64, 126],
};

export const sheet = () => paint(1024, 1024, g => {
  const sans = 'Helvetica,Arial,sans-serif', hand = '"Marker Felt","Comic Sans MS",Impact,sans-serif';
  let seed = 733; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const at = (key, bg, draw) => { const [x, y, w, h] = R[key]; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore(); };
  const text = (s, x, y, size, color, font = sans, weight = 700, max) => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.fillText(s, x, y, max); };
  const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };

  at('banner', '#23211f', (w, h) => {
    g.strokeStyle = '#efece2'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16);
    g.save(); g.translate(250, h / 2 + 6); g.rotate(-.02); text('LÀBAS', 0, 0, 112, '#f4f1e8', hand, 900, 430); g.restore();
    disc(532, h / 2, 46, '#f4f1e8'); disc(532, h / 2, 36, '#c22f26'); disc(548, h / 2 - 8, 22, '#f4f1e8');
    ['MUNICIPIO', 'SOCIALE', 'AUTOGESTITO'].forEach((s, i) => text(s, 790, 40 + i * 37, 34, '#f4f1e8', sans, 800, 360));
  });
  // bubble lettering in sunset colours over blue and red clouds
  at('graffiti', null, (w, h) => {
    for (let i = 0; i < 60; i++) disc(rnd() * w, 50 + rnd() * (h - 60), 22 + rnd() * 46, i % 2 ? '#2a63b8' : '#d2342b');
    g.font = `900 178px ${hand}`; g.lineJoin = 'round';
    const gr = g.createLinearGradient(0, 40, 0, 200); gr.addColorStop(0, '#f8dc3a'); gr.addColorStop(.45, '#f08a26'); gr.addColorStop(.62, '#e96f9c'); gr.addColorStop(1, '#f2a7c8');
    [...'LÀBAS'].forEach((ch, i) => { g.save(); g.translate(190 + i * 162, 124 + (i % 2 ? 8 : -4)); g.rotate((i - 2) * .045);
      g.strokeStyle = '#141212'; g.lineWidth = 30; g.strokeText(ch, 6, 7); g.strokeStyle = '#fbf7ee'; g.lineWidth = 17; g.strokeText(ch, 0, 0); g.strokeStyle = '#141212'; g.lineWidth = 7; g.strokeText(ch, 0, 0); g.fillStyle = gr; g.fillText(ch, 0, 0); g.restore(); });
    for (let i = 0; i < 40; i++) disc(rnd() * w, rnd() * h, 1.5 + rnd() * 3.5, '#fbf7ee');
  });
  // long waves of colour with birds, for the other end of the alley
  at('waves', '#1f4f7a', (w, h) => {
    disc(160, 70, 46, '#f3c334');
    ['#2f8f8a', '#7fb35a', '#f0b63a', '#e2662f', '#b92f3b'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, 80 + i * 28 + Math.sin(x / (90 + i * 17) + i * 1.7) * 22); g.lineTo(w, h); g.fill(); });
    g.strokeStyle = '#fbf7ee'; g.lineWidth = 6; for (const [x, y] of [[420, 46], [478, 66], [620, 34], [860, 58]]) { g.beginPath(); g.moveTo(x - 22, y); g.quadraticCurveTo(x - 8, y - 16, x, y); g.quadraticCurveTo(x + 8, y - 16, x + 22, y); g.stroke(); }
  });
  // a great cat curled on rooftops
  at('cat', '#e8d8b0', (w, h) => {
    g.fillStyle = '#c96a3c'; for (let x = 0; x < w; x += 60) { g.beginPath(); g.moveTo(x, h); g.lineTo(x, h - 70 - rnd() * 30); g.lineTo(x + 30, h - 110 - rnd() * 30); g.lineTo(x + 60, h - 70 - rnd() * 30); g.lineTo(x + 60, h); g.fill(); }
    g.fillStyle = '#4d1f3c'; g.beginPath(); g.ellipse(215, 165, 135, 78, -.1, 0, 7); g.fill(); disc(116, 130, 62, '#4d1f3c');
    for (const [a, b, c] of [[62, 108, 74], [124, 74, 168]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c - (c > 100 ? 40 : 4), b - 56); g.lineTo(a + 46, b - 14); g.fill(); }
    g.strokeStyle = '#4d1f3c'; g.lineWidth = 30; g.lineCap = 'round'; g.beginPath(); g.moveTo(330, 170); g.bezierCurveTo(420, 160, 400, 40, 320, 60); g.stroke();
    for (const x of [94, 140]) { disc(x, 124, 13, '#f2c230'); g.fillStyle = '#1a0d16'; g.fillRect(x - 3, 114, 6, 20); }
    g.strokeStyle = '#e8b04a'; g.lineWidth = 3; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(170 + rnd() * 150, 130 + rnd() * 75, 10 + rnd() * 14, rnd() * 3, rnd() * 3 + 3); g.stroke(); }
  });
  // vegetables and a sun, by the market
  at('harvest', '#2d6a4a', (w, h) => {
    disc(w / 2, 120, 88, '#f0c53a'); g.strokeStyle = '#f0c53a'; g.lineWidth = 9; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * 100, 120 + Math.sin(a) * 100); g.lineTo(w / 2 + Math.cos(a) * 135, 120 + Math.sin(a) * 135); g.stroke(); }
    g.fillStyle = '#7a4a28'; g.fillRect(0, 232, w, 68);
    disc(90, 222, 40, '#d03a2a'); disc(160, 232, 30, '#d03a2a'); disc(300, 222, 44, '#e8762a'); g.fillStyle = '#6a3f8a'; g.beginPath(); g.ellipse(230, 228, 24, 46, .5, 0, 7); g.fill();
    g.fillStyle = '#9bc34a'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(20 + rnd() * 380, 180 + rnd() * 40, 7, 22, rnd() * 2 - 1, 0, 7); g.fill(); }
  });
  at('chalk', '#1f2420', (w, h) => { g.strokeStyle = '#8a6236'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12); text('LÀBAS', w / 2, 36, 40, '#f2d27a', hand);
    [['Caffè', '1'], ['Acqua', '1'], ['Spritz', '3,50'], ['Birra artig.', '4'], ['Vino bio', '3'], ['Panino', '3,50'], ['Piadina', '4'], ['Tagliere', '7']].forEach(([n, p], i) => { g.textAlign = 'left'; text(n, 18, 76 + i * 27, 18, '#eceade', sans, 400); g.textAlign = 'right'; text(p, w - 18, 76 + i * 27, 18, '#eceade'); }); });
  at('brick', '#b9886a', (w, h) => { for (let j = 0; j < 9; j++) for (let i = -1; i < 4; i++) { g.fillStyle = ['#b06f4c', '#c08660', '#9e6142', '#c9966e', '#a96a48'][(rnd() * 5) | 0]; g.fillRect(i * 36 + (j % 2) * 18 + 1.5, j * 14 + 1.5, 33, 11); } });
  at('bike', '#f1e6c8', (w, h) => { g.strokeStyle = '#1f3b52'; g.lineWidth = 5; for (const x of [34, 84]) { g.beginPath(); g.arc(x, 52, 22, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(34, 52); g.lineTo(55, 26); g.lineTo(84, 52); g.lineTo(54, 52); g.lineTo(34, 52); g.moveTo(55, 26); g.lineTo(54, 52); g.stroke();
    text('LABIKE', 240, 32, 40, '#1f3b52', sans, 900); text('ciclofficina sociale', 240, 68, 24, '#8a3a24', sans, 700, 250); });
  at('market', '#2f5d38', (w, h) => { g.strokeStyle = '#f3ead0'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); text('MERCATO CONTADINO', w / 2, 36, 32, '#f3ead0', sans, 900, w - 30); text('CampiAperti · biologico e locale', w / 2, 68, 21, '#f2d27a', sans, 700, w - 30); });
  at('two', '#f2eee2', (w, h) => { g.strokeStyle = '#4a453c'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); text('2', w / 2, h / 2 + 3, 44, '#222', 'Georgia,serif'); });
  at('poster', '#e9e2d0', (w, h) => { disc(32, 40, 22, '#d2342b'); g.fillStyle = '#1f4f7a'; g.fillRect(8, 72, 48, 14); g.fillStyle = '#222'; for (let i = 0; i < 4; i++) g.fillRect(10, 94 + i * 7, 30 + rnd() * 16, 3); });
});
