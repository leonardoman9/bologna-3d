# Grafica: la notte del 26/12/2026

Ramo `grafica-rendering`, PR verso `develop`: https://github.com/leonardoman9/bologna-3d/pull/77 (non unita).
Prima e dopo: `piani/grafica-notte/index.html` (cursore) e le immagini accanto.

## Come provarlo
http://127.0.0.1:8017/ → Cmd+Shift+R → menu (Esc) → Qualità grafica **Elevata**. «Bologna Cinematic» è il pulsante sotto.
Da guardare: via delle Moline, via del Pratello, piazza Verdi, un portico qualsiasi; da vicino muri, finestre e selciato; poi al tramonto e di notte.

## Fatto (tutto solo in «Elevata»)
- Superfici fotografiche CC0 su muri, tetti, strade, piazze e pavimenti dei portici, con rilievo, lucido al sole e sporco leggero. I colori delle case non cambiano.
- Occlusione di contatto riscritta: le righe di prima non ci sono più.
- Seconda mappa d'ombra (48 m intorno a chi cammina, 2 cm per punto).
- Davanzali, architravi, persiane aperte, marcapiano, travetti di gronda, allineati alle finestre dipinte.
- Finestre, porte e vetrine arretrate, con profondità che cambia camminando.
- Alberi con le foglie fino a 130 m.
- «Bologna Cinematic»: ACES e correzione colore per giorno, tramonto, notte, nuvolo e pioggia (numeri in `lib/grade.js`).

## Non fatto
- Acqua, erba in 3D, specie di alberi, esplosioni, fuoco, brecce, interni: sono i blocchi 2 e 3 in `TODO.md`.
- Riflessi sul bagnato: resta quello che c'era.
- I negozi disegnati a mano (per esempio in via delle Moline) non hanno la profondità delle vetrine.

## Non verificato
- Fps veri sul tuo schermo: le misure sono in Chrome senza finestra.
- Telefono e schermi touch.
- Firefox/Zen e Safari.

## Tempi per fotogramma (`tools/bench-graphics.mjs`, Chrome senza finestra, M4, pixel ratio 2)
| vista | Alta prima | Alta dopo | Elevata prima | Elevata dopo |
|---|---|---|---|---|
| Piazza Maggiore 11 / 22 | 25.6 / 25.2 | 27.6 / 28.0 | 33.3 / 41.2 | 35.1 / 30.4 |
| Moline 11 / 22 | 21.8 / 22.6 | 24.6 / 27.6 | 39.1 / 26.2 | 28.5 / 23.5 |
| Auto 11 / 22 | 21.8 / 22.8 | 23.4 / 22.5 | 24.1 / 24.0 | 20.1 / 23.7 |

Le misure oscillano di parecchi ms. «Alta» sembra salita di circa 2 ms: da ricontrollare. In gioco «Elevata» disegna a 1,75× invece di 2×, quindi va meglio di così.

## Scorecard (10 voci, 0-3; mio giudizio sulle schermate, non misurato)
| voce | prima | dopo | perché |
|---|---|---|---|
| Direzione artistica | 1 | 2 | materiali e luce hanno un carattere; restano le figure dipinte nelle vetrine |
| Giocatore | n.v. | n.v. | in prima persona, non valutato |
| Ostacoli e traffico | 2 | 2 | non toccati |
| Oggetti interattivi | 1 | 1 | non toccati |
| Mondo | 1 | 2 | davanzali, persiane, gronde; poco verde in centro |
| Materiali | 1 | 2 | grana e rilievo veri; arredi e veicoli come prima |
| Luce e resa | 1 | 2 | ombre di contatto, ombre nitide, colore |
| Effetti | 1 | 1 | blocco 2 |
| Interfaccia | 2 | 2 | non toccata |
| Prove di prestazioni | 2 | 2 | tempi prima e dopo, niente misura sul tuo schermo |
