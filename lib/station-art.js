// Painted textures of the station: the memorial plaques, clock faces, signs and train boards. No logos, no photographs.
import * as THREE from 'three';

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// The inscription of the memorial plaque, as it reads on the real one (waiting room and facade): 85 names, two columns
const LEFT = `Francesco Cesare Diomede Fresa|14,Errica Frigerio in Diomede Fresa|57,Vito Diomede Fresa|62,Luca Mauri|6,Anna Maria Bosio in Mauri|28,Carlo Mauri|32,Manuela Gallon|11,Natalia Agostini in Gallon|40,Marina Trolese|16,Anna Maria Salvagnini in Trolese|51,Roberto De Marchi|21,Elisabetta Manea in De Marchi|60,Vittorio Vaccaro|24,Eleonora Geraci in Vaccaro|46,Kai Mader|8,Eckeardt Mader|14,Margherete Rohrs Mader|39,Sonia Burri|7,Patrizia Messineo|18,Paolo Zecchi|23,Viviana Bugamelli in Zecchi|23,John Andrew Kolpinski|22,Catherine Helen Mitchell|22,Angela Fresu|3,Maria Fresu|24,Flavia Casadei|18,Giuseppe Patruno|18,Rossella Marceddu|19,Antonella Ceci|19,Franca Dall'Olio|20,Davide Caprioli|20,Vito Ales|20,Sekiguchi Iwao|20,Brigitte Drouhard|21,Roberto Procelli|21,Mauro Alganon|22,Maria Angela Marangon|22,Verdiana Bivona|22,Francisco Gomez Martinez|23,Rita Verde|23,Mauro Di Vittorio|24,Sergio Secci|24,Roberto Gaiola|25`;
const RIGHT = `Silvana Serravalli in Barbera|34,Angelina Marino|23,Leo Luca Marino|24,Domenica Marino|26,Salvatore Lauro|57,Velia Carli in Lauro|50,Nilla Natali|25,Onofrio Salvatore Zappalà|27,Pio Carmine Remollino|31,Gaetano Roda|31,Antonino Di Paola|32,Mirco Castellaro|33,Nazzareno Basso|33,Vincenzo Petteni|34,Katia Bertasi in Biagetti|34,Salvatore Seminara|34,Carla Gozzi|36,Mirella Fornasari in Lambertini|36,Umberto Lugli|38,Fausto Venturi|38,Argeo Bonora|42,Francesco Betti|44,Loredana Molina|44,Mario Sica|44,Pier Francesco Laurenti|44,Euridia Bergianti|49,Paolino Bianchi|50,Vincenzina Sala|50,Berta Ebner Schneider|50,Vincenzo Lanconelli|51,Lina Ferretti in Mannocci|53,Romeo Ruozi|54,Amorveno Marzagalli|54,Francesco Antonio Lascala|56,Rosina Barbaro in Montani|58,Irene Breton in Boudouban|61,Pietro Galassi|66,Lidia Olla in Cardillo|67,Angelica Tarsi|72,Maria Idria Avati|80,Antonio Montanari|86,Angelo Priore|26`;

export function plaque(glass = false) {
  return canvas(1024, 1100, (g, w, h) => {
    g.fillStyle = glass ? '#c9d3cf' : '#ded6c2'; g.fillRect(0, 0, w, h);
    if (!glass) { let s = 5; const R = () => (s = s*16807 % 2147483647)/2147483647; g.lineWidth = 2; for (let i = 0; i < 40; i++) { g.strokeStyle = i % 2 ? '#8d806a22' : '#fffdf433'; g.beginPath(); let x = R()*w, y = R()*h; g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x += R()*70 - 25, y += R()*90); g.stroke(); } }
    g.fillStyle = glass ? '#26332f' : '#3a3024'; g.textAlign = 'center';
    g.font = '700 52px Georgia, serif'; g.fillText('2 AGOSTO 1980', w/2, 78);
    g.font = '700 34px Georgia, serif'; g.fillText('VITTIME DEL TERRORISMO FASCISTA', w/2, 134);
    g.font = '600 17px Georgia, serif';
    [[LEFT, 34, 476], [RIGHT, 536, 990]].forEach(([list, x, ax]) => list.split(',').forEach((e, i) => {
      const [n, a] = e.split('|'); g.textAlign = 'left'; g.fillText(n.toUpperCase() + (i ? '' : '  ANNI'), x, 190 + i*20.8, ax - x - 36); g.textAlign = 'right'; g.fillText(a, ax, 190 + i*20.8);
    }));
  });
}
export function clockFace() {
  return canvas(256, 256, g => {
    g.fillStyle = '#eceae2'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.strokeStyle = '#1b1f27'; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#20242c'; g.font = '700 27px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i/12*Math.PI*2; g.fillText(String(i), 128 + Math.sin(a)*91, 128 - Math.cos(a)*91); }
    for (let i = 0; i < 60; i++) { const a = i/60*Math.PI*2, r = i % 5 ? 115 : 110; g.lineWidth = i % 5 ? 2 : 4; g.beginPath(); g.moveTo(128 + Math.sin(a)*r, 128 - Math.cos(a)*r); g.lineTo(128 + Math.sin(a)*121, 128 - Math.cos(a)*121); g.stroke(); }
  });
}
export function sign(text, { bg = '#173a63', fg = '#f4f1e8', w = 512, h = 96, font = 54 } = {}) {
  return canvas(w, h, g => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `700 ${font}px Helvetica, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w/2, h/2 + 2, w - 24); });
}

// Departure and arrival boards, and the small digital clock on the canopy: repainted when the minute changes
const TRAINS = ['MILANO CENTRALE', 'ROMA TERMINI', 'VENEZIA S. LUCIA', 'FIRENZE S.M.N.', 'ANCONA', 'RIMINI', 'MODENA', 'FERRARA', 'VERONA P. NUOVA', 'PORRETTA TERME', 'IMOLA', 'PIACENZA', 'RAVENNA', 'NAPOLI CENTRALE', 'PADOVA', 'BRENNERO'];
const hm = m => `${String(Math.floor(m/60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;
export function board(title) {
  const t = canvas(512, 256, () => {}), g = t.image.getContext('2d'), seed = title.length*3;
  t.paint = (minute, live) => {
    const rows = live?.(title.startsWith('ARRIVI'));
    g.fillStyle = '#0d0e10'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#e8e6df'; g.font = '700 26px Helvetica, Arial, sans-serif'; g.textAlign = 'left'; g.fillText(title, 12, 30); g.textAlign = 'right'; g.fillText(hm(minute), 500, 30);
    g.fillStyle = '#ffb12a'; g.font = '600 21px Menlo, Consolas, monospace';
    let m = Math.floor(minute/7)*7;
    if (rows) for (let i = 0; i < Math.min(9, rows.length); i++) { const q = rows[i]; g.textAlign = 'left'; g.fillText(q.time, 12, 62 + i*23); g.fillText(q.to.toUpperCase(), 92, 62 + i*23, 300); g.textAlign = 'right'; g.fillText(q.platform, 500, 62 + i*23, 100); }
    else for (let i = 0; i < 9; i++) { m += 7; const k = Math.floor(m/7) + seed; g.textAlign = 'left'; g.fillText(hm(m), 12, 62 + i*23); g.fillText(TRAINS[k*5 % TRAINS.length], 92, 62 + i*23, 340); g.textAlign = 'right'; g.fillText(String(1 + k*7 % 11), 500, 62 + i*23); }
    t.needsUpdate = true;
  };
  t.paint(720); return t;
}
export function digital() {
  const t = canvas(256, 96, () => {}), g = t.image.getContext('2d');
  t.paint = m => { g.fillStyle = '#17181a'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ff7a22'; g.font = '700 64px Menlo, Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(hm(m), 128, 50); t.needsUpdate = true; };
  t.paint(720); return t;
}

// Twelve shop fronts in one picture (4 x 3): the name on its board over a lit window with shelves. Invented names.
export const SHOPS_P1 = [['Panfì', '#7a2f23'], ['Autogrillo', '#b8232c'], ['KFG', '#a30f16'], ['Farmacia Stazionale', '#1c7a46'],
  ['Desparr', '#14703a'], ['Frecciarosa Club', '#7d0f2c'], ['Vecchia Bologna', '#4a2f1d'], ['Rossopomodorino', '#c23b22'],
  ['ODStorie', '#1f2430'], ['Giunti al Punticino', '#23406b'], ['Kibags · depositi', '#2a5d7c'], ['Camomillo', '#6f5a86']];
export function shopAtlas() {
  return canvas(1024, 1024, g => {
    let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
    SHOPS_P1.forEach(([name, tint], i) => {
      const x = (i % 4) * 256, y = Math.floor(i / 4) * 341;
      g.fillStyle = '#2a2723'; g.fillRect(x, y, 256, 341);
      g.fillStyle = tint; g.fillRect(x + 4, y + 4, 248, 56); g.fillStyle = '#f7f3e8'; g.font = '700 30px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x + 128, y + 34, 232);
      const light = g.createLinearGradient(0, y + 68, 0, y + 330); light.addColorStop(0, '#fff0c8'); light.addColorStop(1, '#b98d55'); g.fillStyle = light; g.fillRect(x + 12, y + 68, 232, 262);
      for (let row = 0; row < 3; row++) { const base = y + 140 + row * 58; g.fillStyle = '#6b4a2c'; g.fillRect(x + 16, base, 224, 6);
        for (let k = x + 20; k < x + 232;) { const w = 9 + R() * 20, h = 14 + R() * 34; g.fillStyle = `hsl(${Math.floor(R() * 360)} ${35 + R() * 40}% ${32 + R() * 36}%)`; g.fillRect(k, base - h, w, h); k += w + 3 + R() * 6; } }
      g.fillStyle = tint; g.fillRect(x + 12, y + 290, 232, 40);
      g.strokeStyle = '#2b2b2b'; g.lineWidth = 6; g.strokeRect(x + 12, y + 68, 232, 262); g.beginPath(); g.moveTo(x + 128, y + 68); g.lineTo(x + 128, y + 330); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.moveTo(x + 30, y + 68); g.lineTo(x + 100, y + 68); g.lineTo(x + 40, y + 330); g.lineTo(x + 12, y + 330); g.lineTo(x + 12, y + 180); g.fill();
    });
  });
}

// The signs of the entrance hall and the shop signs under the wing's canopy, all on one sheet. uv: [left, bottom, right, top]
export function hallAtlas() {
  const uv = {}, W = 2048, H = 1024;
  const texture = canvas(W, H, g => {
    const F = 'Helvetica, Arial, sans-serif';
    const area = (name, x, y, w, h, bg, draw) => { uv[name] = [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H]; g.save(); g.translate(x, y); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(w, h); g.restore(); };
    const text = (t, x, y, size, fg, align = 'center', max, weight = 700) => { g.fillStyle = fg; g.font = `${weight} ${size}px ${F}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y, max); };
    const plain = (name, x, y, w, h, bg, fg, t, size) => area(name, x, y, w, h, bg, () => text(t, w / 2, h / 2 + 2, size, fg, 'center', w - 20));
    area('office', 0, 0, 2048, 80, '#b51a1f', () => { text('Biglietteria · Ticket Office', 90, 42, 44, '#fff', 'left'); g.fillStyle = '#fff'; g.beginPath(); g.arc(850, 40, 28, 0, 7); g.fill(); text('i', 850, 42, 42, '#b51a1f'); text('Assistenza Clienti · Customer Service', 900, 42, 44, '#fff', 'left'); g.fillStyle = '#fff'; g.fillRect(1760, 12, 260, 56); text('TRENITAGLIA', 1890, 42, 36, '#1f6b50', 'center', 240); });
    plain('binari', 0, 90, 512, 80, '#f3f1ea', '#b51a1f', '↓  Binari 16 – 19', 50);
    area('directions', 512, 90, 512, 142, '#f0c419', (w, h) => { [['↘  Binari · Platforms  3–19', 24], ["↘  Uscita · Exit  via de' Carracci", 70], ['↘  Parcheggi · Parking', 116]].forEach(([t, y]) => text(t, 14, y, 30, '#17181a', 'left', w - 24)); g.fillStyle = '#17181a'; g.fillRect(0, 46, w, 2); g.fillRect(0, 93, w, 2); });
    area('screen', 1024, 90, 512, 256, '#1431b8', () => { ['Si è verificato un problema e il tabellone', 'è stato arrestato per evitare danni.', '', 'Se è la prima volta che vedi questa', 'schermata, riavvia il computer.', 'Altrimenti, attendi il prossimo treno.', '', '*** STOP: 0x000000RIT (RITARDO 90 MIN)'].forEach((t, i) => { g.fillStyle = '#e8ecff'; g.font = '500 21px Menlo, Consolas, monospace'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, 20, 34 + i * 27, 474); }); });
    area('banner', 1536, 90, 512, 164, '#f4f2ec', (w, h) => { g.fillStyle = '#8fbf3f'; g.fillRect(w * .62, 0, w * .38, h); g.fillStyle = '#c8342c'; g.beginPath(); g.arc(90, 82, 52, 0, 7); g.fill(); g.fillStyle = '#3f8a3a'; g.beginPath(); g.ellipse(125, 40, 34, 16, -.6, 0, 7); g.fill(); text('Sapori', 230, 66, 40, '#2c4a2a'); text('& salute', 230, 108, 30, '#5a6b4a'); text('B', w * .81, 70, 78, '#fff'); text('Benessere', w * .81, 134, 26, '#fff'); });
    area('servizi', 0, 180, 250, 104, '#1c3f99', (w) => { g.fillStyle = '#f0c419'; g.fillRect(0, 0, w, 44); text('↓  Uscita', 14, 23, 32, '#17181a', 'left'); text('↓  WC  Servizi', 14, 76, 34, '#fff', 'left', w - 20); });
    plain('lift', 260, 180, 240, 56, '#1c3f99', '#fff', 'Ascensore', 36);
    plain('gate', 0, 356, 512, 66, '#f4f3ee', '#1f6b50', 'TRENITAGLIA', 46);
    plain('italo', 512, 356, 640, 98, '#a3102f', '#fff', 'Itallo  BIGLIETTI · TICKETS', 52);
    plain('tabacchi', 1152, 356, 640, 98, '#f4cf1f', '#17181a', 'TABACCHI · GIOCHI · REGALI', 46);
    area('tsign', 1800, 356, 128, 128, '#1c3f99', () => { text('T', 64, 58, 100, '#fff'); text('LOTTO', 64, 112, 24, '#fff'); });
    area('estintore', 1930, 356, 110, 134, '#c4201a', (w) => { g.fillStyle = '#f4f1e8'; g.fillRect(40, 34, 30, 58); g.fillRect(48, 20, 14, 14); g.fillRect(28, 18, 22, 7); g.fillRect(0, 104, w, 30); text('ESTINTORE', w / 2, 120, 18, '#17181a'); });
    area('notice', 0, 430, 128, 88, '#3f6fb5', () => { for (let y = 14; y < 80; y += 11) { g.fillStyle = '#e8eefa'; g.fillRect(10, y, 108 - (y % 3) * 14, 4); } });
    area('rules', 134, 430, 100, 132, '#f4f1e8', (w, h) => { g.fillStyle = '#b3242c'; g.fillRect(6, 6, w - 12, h - 12); text('UFFICIO', w / 2, 24, 17, '#fff'); text('GRUPPI', w / 2, 44, 17, '#fff'); for (let y = 62; y < 118; y += 10) { g.fillStyle = '#f4d9d9'; g.fillRect(14, y, w - 28 - (y % 4) * 6, 3); } });
    area('totem', 244, 430, 216, 512, '#1c4fa8', (w) => { [['↗', 'Biglietti', 'Tickets'], ['↖', 'Biglietti', 'Itallo'], ['↑', 'Binari', 'Platforms'], ['←', 'Sottopassi', 'Underpass'], ['→', 'Biglietteria', 'Ticket office'], ['↓', 'Taxi · Bus', 'Uscita'], ['←', 'Deposito', 'bagagli']].forEach(([a, t, s], i) => { const y = 14 + i * 71; g.fillStyle = '#fff'; g.fillRect(12, y, 46, 46); text(a, 35, y + 25, 34, '#1c4fa8'); text(t, 68, y + 14, 26, '#fff', 'left', w - 76); text(s, 68, y + 40, 20, '#bcd0ff', 'left', w - 76); }); });
    area('promo', 470, 470, 236, 512, '#3c4148', (w) => { text('Viaggia a', w / 2, 60, 30, '#fff'); text('METÀ PREZZO', w / 2, 98, 30, '#fff'); text('con la CartaFrecciarosa', w / 2, 140, 20, '#d8d8d8', 'center', w - 16); text('-50%', w / 2, 260, 104, '#c6d93a'); g.fillStyle = '#b51a1f'; g.fillRect(0, 350, w, 70); text('MARTEDÌ · MERCOLEDÌ', w / 2, 386, 22, '#fff', 'center', w - 14); text('trenitaglia', w / 2, 470, 30, '#fff'); });
    plain('ovest', 712, 462, 640, 86, '#143c8c', '#fff', 'Piazzale Ovest   ←', 56);
    plain('est', 1356, 500, 640, 86, '#143c8c', '#fff', 'Piazzale Est   →', 56);
    plain('kika', 712, 556, 320, 80, '#111214', '#f4f1e8', 'KIKA', 58);
    plain('cafe', 1040, 556, 320, 80, '#8a1d1a', '#fff', 'B·café', 54);
  });
  return { texture, uv };
}
