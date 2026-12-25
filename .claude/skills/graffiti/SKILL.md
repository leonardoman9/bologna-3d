---
name: graffiti
description: Come mettere graffiti credibili sui muri e sulle serrande di Bologna in 3D, ritagliandoli da foto vere a licenza libera con un po' di post-produzione. Da usare ogni volta che si aggiungono o rifanno graffiti, tag, scritte, adesivi o manifesti.
---

# Graffiti

Regola dell'utente (2026-12-25): i graffiti si **copiano da foto vere** con un po' di post-produzione; disegnati a mano
risultano banali.

## 1. Guardare i muri veri
Della via in questione: che tipi ci sono (tag, throw-up, stencil, scritte politiche, adesivi, manifesti), colori, quanto
fitti, a che altezza, su quali superfici. Street View e Google Maps si guardano soltanto, non si scarica nulla.

## 2. Foto da cui ritagliare
- Solo licenze che permettono la redistribuzione (CC0, CC BY, pubblico dominio) o foto dell'utente. Il repository è
  pubblico: **mai** ritagli da Google Maps, Street View, social o siti senza licenza chiara.
- Fonte principale Wikimedia Commons. La ricerca è spesso sovraccarica: usare le categorie (`list=categorymembers`), con
  qualche secondo di pausa tra le richieste (risponde 429). Categorie utili: `Graffiti in Bologna`,
  `Political graffiti in Bologna`, `Graffiti on roller shutters`, `Throw-ups`, `Graffiti in Italy`, `Graffiti in Padua`.
  Licenza, autore e peso: `prop=imageinfo&iiprop=url|size|extmetadata`.
- **Prima di scaricare** dire all'utente nome, fonte e peso di ogni file e aspettare il sì.
- Scartare foto con volti, nomi di persone vere, messaggi d'odio o murales che sono opere d'autore riconoscibili.

## 3. Post-produzione
Originali in una cartella temporanea fuori dal repository. Per ogni ritaglio: raddrizzare la prospettiva; togliere il muro e tenere solo la
vernice, con l'alfa; uniformare colori e contrasto alla luce del gioco, con un po' di usura; ridimensionare (bastano 512 px
di lato) e unire in un solo atlante nel repository. Controllare nel gioco da vicino, di giorno e di notte, sopra intonaco,
mattone e serranda: niente bordi rettangolari o aloni del muro di origine.

Come è fatto in via delle Moline (da riusare): ogni pezzo è un poligono tracciato sulla foto; l'intonaco o le piastrelle si
tolgono riempiendo dal bordo i pixel poco saturi e chiari; per la vernice su serranda si tiene solo il colore (chiave per
tinta) e si richiudono le fessure delle stecche; il tutto in un webp con trasparenza (`textures/graffiti.webp`, rettangoli in
`PIECES` di `layers/moline.js`), ridisegnando sopra le stecche della serranda del gioco. Una parete già tutta dipinta,
ritagliata a pezzo, sembra un collage: non usarla.

## 4. Metterli nel gioco
Stratificati, di misure diverse, più fitti su serrande e zoccoli; non su portoni di chiese, monumenti, lapidi e luoghi della
memoria. `lib/graffiti-styles.js` (disegnato: tag, throw-up, stencil, adesivi) serve per riempire i vuoti.

## 5. Crediti
Nello stesso commit: ogni foto in `CREDITS.md` (autore, URL, licenza, modifiche) e nel pannello Crediti
(`layers/controls.js`) se la licenza chiede l'attribuzione.
