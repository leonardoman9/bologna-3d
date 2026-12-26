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

## Blocco 2: distruzione (vale in tutte le qualità)
Prima/dopo in fondo a `piani/grafica-notte/index.html`.

**Fatto**
- Esplosioni: lampo, sfera di fuoco a lobi illuminata dal sole che diventa fumo, polvere radente, onda d'urto, scintille, faville, schegge, luce sul selciato, bruciatura a raggiera, fumo che resta.
- Fuoco: lingue di fiamma, braci che salgono, bagliore tremolante a terra (anche di giorno), fumo residuo dopo lo spegnimento.
- Macerie: quattro forme spezzate con grana e polvere, al posto del cubo unico (brecce, colonne, alberi, arredi).
- Brecce e stanze: grana vera di mattone, intonaco, piastrelle e legno (solo «Elevata»).

**Non fatto**
- Interni: la luce delle stanze (`lib/rooms.js`) è quella di prima; non ho rivisto portoni, pioggia e infiltrazioni di luce.
- Danni su veicoli, persone, colonne e alberi: restano quelli di prima (cambiano solo schegge e fumo).
- Fuliggine intorno alle brecce; ombre delle macerie.

**Non verificato**
- Il razzo del bazooka contro un muro e contro terra: ho provato l'auto che esplode e il colpo diretto al muro.
- Pioggia su fuoco e fumo; telefono.

**Tempi** (`node tools/bench-graphics.mjs cartella alta|elevata`, ora con la vista «disastro»: 2 esplosioni e 2 incendi)
| piazza Verdi | calma | disastro |
|---|---|---|
| Alta 11 / 22 | 23.7 / 20.2 | 30.1 / 27.0 |
| Elevata 11 / 22 | 29.7 / 27.4 | 30.4 / 26.5 |

## Prestazioni in movimento: da controllare
Col gioco che gira, in Chrome senza finestra e con Zen aperto, sono 30-40 ms per fotogramma sia prima sia dopo la notte: non posso garantire i 60 fps. `main.js` spegne «Elevata» da sola sopra i 26 ms di media (codice non toccato). Se sul tuo schermo si spegne, dimmi in quale punto.

## Blocco 3: vegetazione, acqua, liquidi

Fatto:

- **Erba in 3D** nei prati (`layers/grass.js`): ciuffi intorno a chi cammina (24 m in Elevata, 15 in Alta; niente in Media, Bassa e telefoni), vento, controluce. Non cresce su strade, vialetti, edifici, acqua, campi e terra battuta.
- **Alberi**: radici, rami che si biforcano, corteccia a solchi (a chiazze sui platani), muschio al piede, luce tra le foglie, foglie cadute attorno. Specie, collisioni e abbattimento come prima.
- **Vasi, fioriere, cespugli, siepi**: foglie, steli, fiori a cinque petali, terriccio.
- **Fontana del Nettuno** (`layers/fountain.js`): vasca con onde, riflessi, fondo con caustiche; getti dalle Nereidi, dai delfini e dai mascheroni, con schizzi.
- **Canali e laghetti**: corrente, increspature, riflesso di cielo e case, sole; cerchi con la pioggia; onde e schiuma attorno a chi ci cammina o guida dentro; sponda in terra nei parchi, cordolo in pietra in città (sotto i marciapiedi quasi non si vede).

Misure (M4, Chrome senza finestra, DPR 2): sul prato, sul canale e al Nettuno le differenze prima/dopo stanno dentro il rumore (±3 ms; un primo giro sul prato dava +9 ms, non confermato da due ripetizioni). L'erba, quando si ridistribuisce (ogni 2,5 m), costa 1,7 ms di CPU in media, 5,7 la prima volta: un poco sopra il budget di 1,5 ms in quel fotogramma.

Non fatto:

- Edera e rampicanti: non so su quali muri ci siano davvero, non li ho inventati.
- Rifrazione vera e schiuma contro gli ostacoli: i canali sono poligoni piatti senza fondo né muri.
- Spruzzi per oggetti e passanti che cadono in acqua (le onde seguono solo il giocatore; i canali si attraversano ancora a piedi).
- Bevande, sangue, pozzanghere: esistevano già (bicchieri con livello e schiuma, sangue fluido, pozze con anelli) e non li ho toccati.
- Il canale delle Moline / via Piella nel modello è coperto dagli edifici: non ho toccato la mappa.

Non verificato: telefono, Firefox/Zen, guida dentro i parchi. Controllati: Nettuno di notte, e la neve (oltre un terzo di copertura l’erba in 3D sparisce, di colpo).

Trovato per strada, non toccato: al laghetto dei Giardini un edificio generico e un albero stanno sull'acqua (dati della mappa).

La prova «qualità Elevata» di `test/run.mjs` fallisce a volte a macchina carica, perché il gioco spegne da solo Elevata sopra i 26 ms di media.

