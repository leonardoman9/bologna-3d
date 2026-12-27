// The old photograph of the pizzeria: drawn, with nobody real in it. The same picture hangs on the office wall
// (layers/pizzamafia.js) and is looked at on screen.
export function oldPhoto(g, w, h) {
  g.save(); g.scale(w / 640, h / 440);
  g.fillStyle = '#cbb48c'; g.fillRect(0, 0, 640, 440);
  g.fillStyle = '#a98f68'; g.fillRect(0, 330, 640, 110);
  g.fillStyle = '#8d6a48'; g.fillRect(70, 60, 500, 280);                                   // the front of the shop
  g.fillStyle = '#4f3a2a'; g.fillRect(110, 140, 150, 200); g.fillRect(330, 140, 200, 130);
  g.fillStyle = '#e8dcc0'; g.fillRect(150, 80, 340, 44);
  g.fillStyle = '#5a3a28'; g.font = '700 32px Georgia'; g.textAlign = 'center'; g.fillText('PIZZA MAFIA', 320, 113);
  for (const [x, tall, coat, apron, hair] of [[175, 1.02, '#6e5844', true, '#3a2a1e'], [270, .96, '#54483a', true, '#6a4a30'], [365, 1.06, '#efe6d2', false, '#2e241c'], [455, .99, '#7d664c', true, '#4a3424']]) {
    g.save(); g.translate(x, 400); g.scale(tall, tall);
    g.fillStyle = '#3f3428'; g.fillRect(-20, -82, 17, 82); g.fillRect(3, -82, 17, 82);
    g.fillStyle = coat; g.beginPath(); g.moveTo(-34, -80); g.lineTo(-28, -168); g.quadraticCurveTo(0, -184, 28, -168); g.lineTo(34, -80); g.fill();
    if (apron) { g.fillStyle = '#e8dcc0'; g.fillRect(-19, -140, 38, 76); }
    g.fillStyle = '#c99d78'; g.beginPath(); g.arc(0, -198, 21, 0, 7); g.fill();
    g.fillStyle = hair; g.beginPath(); g.arc(0, -204, 22, Math.PI, 0); g.fill();
    g.restore();
  }
  g.fillStyle = '#e08a2a'; g.font = '600 24px monospace'; g.textAlign = 'right'; g.fillText('’04', 620, 424);      // the camera's date
  g.fillStyle = '#7a5a2a2e'; g.fillRect(0, 0, 640, 440);
  g.restore();
}
