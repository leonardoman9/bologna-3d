// The short shown on the Modernissimo's screen: an original cartoon drawn live on a canvas. A cat on the roofs of
// Bologna catches the moon, floats past the Two Towers and brings it home. With a music-box tune of its own.
import * as THREE from 'three';
import { lettering } from './modernissimo-art.js';

const W = 768, H = 432, LEN = 40;
const clamp = v => Math.max(0, Math.min(1, v)), ease = v => (v = clamp(v)) * v * (3 - 2 * v), mix = (a, b, k) => a + (b - a) * k;

export function makeFilm() {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.generateMipmaps = false; texture.minFilter = THREE.LinearFilter;
  const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const shape = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); };
  function sky(t, lift) {
    const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#0d1a44'); s.addColorStop(1, '#4a3f7c'); g.fillStyle = s; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) { const x = (i * 137.5) % W, y = ((i * 71.3) % 300 + lift * .15) % 320; g.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 2 + i)); disc(x, y, i % 9 ? 1.2 : 2.4, '#fff6d0'); } g.globalAlpha = 1;
  }
  function city(lift) {
    g.save(); g.translate(0, lift);
    // the Asinelli and the leaning Garisenda
    shape([[506, 400], [514, 60], [538, 60], [546, 400]], '#7a3f3a'); shape([[510, 62], [510, 44], [516, 44], [516, 52], [523, 52], [523, 44], [529, 44], [529, 52], [536, 52], [536, 44], [542, 44], [542, 62]], '#7a3f3a'); shape([[523, 44], [526, 26], [529, 44]], '#7a3f3a');
    shape([[566, 400], [590, 196], [616, 200], [604, 400]], '#663333');
    for (let y = 100; y < 380; y += 46) { g.fillStyle = '#ffd87a'; g.fillRect(522, y, 6, 12); }
    for (let i = 0; i < 9; i++) { const x = i * 92 - 20, h = 92 + (i * 53) % 46, y = H - h, c = ['#8a4636', '#a4603c', '#73382f', '#9a5434'][i % 4];
      g.fillStyle = c; g.fillRect(x, y, 90, h + 4); shape([[x - 4, y], [x + 45, y - 30], [x + 94, y]], '#b5563a');
      for (let k = 0; k < 3; k++) { g.fillStyle = (i + k) % 3 ? '#ffd87a' : '#3a2430'; g.fillRect(x + 12 + k * 27, y + 16, 13, 20); }
      g.fillStyle = '#2b1a24'; for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(x + 8 + k * 42, H + 2); g.lineTo(x + 8 + k * 42, H - 26); g.arc(x + 25 + k * 42, H - 26, 17, Math.PI, 0); g.lineTo(x + 42 + k * 42, H + 2); g.fill(); } }
    g.restore();
  }
  function moon(x, y, r, happy) {
    g.globalAlpha = .18; disc(x, y, r * 1.6, '#fff1b0'); g.globalAlpha = 1; disc(x, y, r, '#ffe58a'); disc(x - r * .4, y - r * .35, r * .16, '#f2cf66'); disc(x + r * .45, y + r * .3, r * .11, '#f2cf66');
    g.strokeStyle = '#8a6420'; g.lineWidth = 2.5; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * .3, y - r * .05, r * .09, Math.PI, 0); g.stroke(); }
    g.beginPath(); g.arc(x, y + r * .2, r * .24, happy ? .2 : Math.PI + .5, happy ? Math.PI - .2 : -.5); g.stroke();
  }
  function cat(x, y, t, walk, face = 1) {
    g.save(); g.translate(x, y); g.scale(face, 1); const ink = '#15101c', step = walk ? Math.sin(t * 11) * 9 : 0;
    g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(-28, -30); g.bezierCurveTo(-56, -34, -44 + Math.sin(t * 3) * 10, -66, -58 + Math.sin(t * 3) * 14, -78); g.stroke();
    for (const [lx, s] of [[-20, 1], [-8, -1], [14, -1], [26, 1]]) { g.beginPath(); g.moveTo(lx, -22); g.lineTo(lx + step * s, 0); g.stroke(); }
    g.fillStyle = ink; g.beginPath(); g.ellipse(0, -31, 33, 18, 0, 0, 7); g.fill(); disc(32, -50, 18, ink); shape([[18, -58], [18, -80], [32, -66]], ink); shape([[34, -66], [48, -80], [48, -56]], ink);
    for (const ex of [30, 41]) { disc(ex, -52, 4.5, '#ffe36a'); g.fillStyle = ink; g.fillRect(ex - 1, -56, 2, 8); }
    g.strokeStyle = '#d8d0e8'; g.lineWidth = 1.2; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(42, -44); g.lineTo(62, -44 + k * 6); g.stroke(); }
    g.restore();
  }
  function card(lines, sizes) {
    g.fillStyle = '#14100c'; g.fillRect(0, 0, W, H); g.strokeStyle = '#d9b267'; g.lineWidth = 3; g.strokeRect(24, 24, W - 48, H - 48); g.lineWidth = 1; g.strokeRect(34, 34, W - 68, H - 68);
    lines.forEach((s, i) => { g.textAlign = 'center'; g.fillStyle = '#f2e2b8'; g.font = `${sizes[i]}px "Futura", "Trebuchet MS", sans-serif`; g.fillText(s, W / 2, H / 2 + (i - (lines.length - 1) / 2) * 64 + 12); });
  }
  function draw(time) {
    const t = time % LEN;
    if (t < 4.5) { card(['', 'Il gatto e la luna'], [10, 54]); lettering(g, 'MODERNISSIMO', W / 2, H / 2 - 62, 40, W - 160, '#d9b267', 5); }
    else if (t < 13) {                                      // the cat walks over the roofs, looking up
      const k = t - 4.5; sky(t, 0); moon(610 - k * 16, 92, 38, false); city(0);
      const x = 30 + k * 40; cat(x, H - 138 - Math.abs(Math.sin(k * 2.2)) * 10, t, true);
    } else if (t < 18) {                                    // crouch and jump
      const k = (t - 13) / 5, j = ease((k - .35) / .55); sky(t, 0); moon(474, 92, 38, false); city(0);
      cat(mix(370, 455, j), mix(H - 138, 170, j) - Math.sin(j * Math.PI) * 70 + (k < .35 ? Math.sin(k * 40) * 2 : 0), t, false);
    } else if (t < 29) {                                    // carried up past the towers
      const k = (t - 18) / 11, lift = Math.sin(k * Math.PI) * 190; sky(t, lift); city(lift);
      const x = mix(474, 200, ease(k)) + Math.sin(k * 9) * 30, y = 92 + Math.sin(k * 14) * 14; moon(x, y, 38, true);
      g.strokeStyle = '#fff1b0'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 38); g.quadraticCurveTo(x - 24, y + 70, x - 2, y + 96); g.stroke(); cat(x - 30, y + 164, t, false);
      for (let i = 0; i < 5; i++) { const bx = (t * 90 + i * 170) % (W + 100) - 50, by = 230 + i * 24 + lift * .3; g.strokeStyle = '#cfc6ee'; g.beginPath(); g.moveTo(bx - 10, by); g.quadraticCurveTo(bx - 5, by - 7 - Math.sin(t * 8 + i) * 4, bx, by); g.quadraticCurveTo(bx + 5, by - 7 - Math.sin(t * 8 + i) * 4, bx + 10, by); g.stroke(); }
    } else if (t < 36) {                                    // home: a bowl of tortellini by moonlight
      const k = (t - 29) / 7; sky(t, 0); city(0); moon(300, mix(120, H - 190, ease(k * 1.6)), 38, true); cat(215, H - 122, t * .4, false);
      shape([[330, H - 148], [430, H - 148], [412, H - 116], [348, H - 116]], '#e9e2d4'); for (let i = 0; i < 9; i++) { const x = 340 + i * 10, y = H - 154 - (i % 3) * 5; disc(x, y, 8, '#f0c24e'); disc(x, y - 1, 3, '#c8902c'); }
      g.strokeStyle = '#ffffff70'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); for (let q = 0; q < 50; q += 5) g[q ? 'lineTo' : 'moveTo'](354 + i * 26 + Math.sin(q / 8 + t * 3 + i) * 6, H - 172 - q); g.stroke(); }
    } else card(['FINE'], [86]);
    // iris between the scenes, and the flicker of an old print
    for (const c of [0, 4.5, 13, 18, 29, 36, LEN]) { const d = Math.abs(t - c); if (d < .45) { g.fillStyle = '#000'; g.beginPath(); g.rect(0, 0, W, H); g.arc(W / 2, H / 2, Math.max(.1, d / .45 * 450), 0, 7, true); g.fill(); } }
    g.fillStyle = `rgba(255,240,200,${(Math.sin(time * 47) * Math.sin(time * 13) + 1) * .018})`; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff5'; const sx = (Math.floor(time * 6) * 197) % W; g.fillRect(sx, (sx * 3) % H, 2, 14);
    texture.needsUpdate = true;
  }
  // music box: a little waltz written for this film, scheduled a few notes ahead
  let ac = null, out = null, next = 0, step = 0;
  const TUNE = [76, 79, 84, 83, 79, 76, 77, 81, 86, 84, 81, 77, 76, 79, 84, 88, 86, 83, 84, 79, 76, 72, 0, 0];
  function sound(on) {
    if (!on) { if (out) out.gain.setTargetAtTime(0, ac.currentTime, .1); return; }
    try {
      if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; ac = new AC(); out = ac.createGain(); out.gain.value = 0; out.connect(ac.destination); }
      if (ac.state !== 'running') return void ac.resume().catch(() => {});
      out.gain.setTargetAtTime(.09, ac.currentTime, .2); if (next < ac.currentTime) next = ac.currentTime + .05;
      while (next < ac.currentTime + .4) {
        const n = TUNE[step % TUNE.length]; for (const [midi, v] of [[n, 1], [step % 3 ? 0 : [48, 53, 55, 48][(step / 6 | 0) % 4], .7]]) if (midi) { const o = ac.createOscillator(), a = ac.createGain(); o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((midi - 69) / 12); a.gain.setValueAtTime(0, next); a.gain.linearRampToValueAtTime(v, next + .01); a.gain.exponentialRampToValueAtTime(.001, next + .9); o.connect(a); a.connect(out); o.start(next); o.stop(next + 1); }
        next += .34; step++;
      }
    } catch {}
  }
  draw(0); return { texture, draw, sound, get audio() { return ac?.state || 'off'; } };
}
