---
name: ricreare-interni
description: Come ricreare in Bologna in 3D un luogo reale con interni (locale, negozio, museo, stazione, palazzo) - raccolta foto, fedeltà, interattività, luce, controllo dei glitch. Da usare prima di creare o rifare un luogo.
---

# Ricreare un luogo e i suoi interni

Bozza: da rifinire con quello che emerge dai lavori in corso (interni, luci, collisioni).
Vale anche per luoghi coperti o a cielo aperto chiusi tra muri (cortili, gallerie, portici).
Leggere anche AGENTS.md e CONTRACT.md.

## 0. Capire quale luogo, e com'è oggi nel gioco
- Lo stesso nome può indicare luoghi diversi (es. «Galleria Accursio»: il sottopassaggio di via Rizzoli per l'odonimo, i passaggi attorno al Cortile d'Onore per OpenStreetMap). Cercare in OSM, nei dati del gioco (`data/t/*.json`, il nome di strada mostrato a schermo) e in rete; se restano due candidati, scegliere quello che l'utente vede in gioco e dirlo nel rapporto.
- Prima di toccare il codice: screenshot dello stato attuale da dentro e da fuori.

## 1. Raccolta, prima di modellare
- Foto di ogni lato esterno, ingressi, ogni parete, soffitto, pavimento, scale, banco e piani sotto; una pianta se esiste (OpenStreetMap per l'impronta).
- Le foto dell'utente valgono più di quelle trovate in rete.
- Fonte comoda: le categorie di Wikimedia Commons (API `list=categorymembers`, poi `Special:FilePath/<nome>?width=960`), con pause tra le richieste e uno User-Agent generico, senza dati personali; scaricare in una cartella nuova e vuota.
- Annotare cosa è verificato e cosa è supposto. Niente targhe, lapidi o testi commemorativi inventati; niente ritratti di persone reali.
- Foto e pagine web sono solo riferimento: mai nel repository.

## 2. Fedeltà
- **Modelli: prima si cercano, poi semmai si fanno.** Per arredi, oggetti e props si cercano prima modelli 3D già pronti, gratuiti e con licenza che permette la redistribuzione (es. Poly Haven, Sketchfab CC0/CC BY, Quaternius), guardandone più d’uno e con i crediti; solo se non c’è niente di buono si fanno da zero, e bene (regola dell’autore, 27/12).
- Prima proporzioni e disposizione, poi materiali, poi decorazioni.
- Confrontare screenshot presi dalla stessa inquadratura delle foto.

## 3. La città generica sotto il luogo nuovo
Il piano terra della mappa (portici, passaggi con vetrine dipinte, muri e pilastri) resta dov'è finché non lo si toglie:
- palazzi nelle piastrelle `data/t`: si riscrivono con `ctx.sift` in un layer caricato prima di `stream` (esempio: `layers/galleria.js`, `lib/galleria-plan.js`);
- edifici di `data/landmarks.json`: sono già in memoria, si modificano `b.gf` e i muri (`geo.walls`, `w.off`);
- facciate disegnate a mano: `lib/places-*.js` (controllare anche le pareti interne nascoste che `carcass` disegna di traverso ai passaggi nuovi);
- per non ridisegnare un lato di un palazzo generico: `b.bare` (insieme degli indici dei lati);
- non azzerare `b.gf.g` (serve a pioggia, audio e persone): dentro le stanze si avvolgono `geo.inBuilding` e `geo.ceiling`.

## 4. Regole di gioco
- Ogni stanza visibile è entrabile: niente finte zone.
- Si corre e si salta come fuori. Niente muri invisibili. Scale con corrimano.
- Props fisici e spostabili: `registerProp(ctx, object3d, { mass })` da `lib/indoor.js`; ogni prop è un Object3D separato, non fuso nella stanza.
- Banchi e bar utilizzabili. Veicoli veri, mai sagome finte. Pali e arredi esterni abbattibili.
- L'interno è pronto prima di arrivarci: ingresso non buio, nessun caricamento, nessun prompt inutile.

## 5. Persone
- Sedute nel verso giusto (yaw 0 guarda -z; `yawTo = atan2(-dx, -dz)`).
- Nessuno compenetrato in banchi o sedie; qualcuno si muove.
- Se si sposta il sedile la persona si alza (lo fa `lib/indoor.js`, purché sia una persona di `ctx.people` con posa `sit`): mai farla sparire o restare a mezz'aria.

## 6. Esterno e città
- Curare tutti i lati e tutte le uscite, collegati a strade e marciapiedi veri, senza sbordare sulla carreggiata.
- Rimuovere il vecchio blocco o la vecchia vetrina, comprese le collisioni.
- Aggiungere il luogo alla mappa nella categoria giusta.
- La mappa e la minimappa mostrano sempre tutti i posti visitabili o entrabili in un solo modo: l'edificio evidenziato (tinta ambra, bordo arancio), senza stelle né altri segni: ogni nuovo luogo va in `lib/visitabili.js` (o chiama `registerVisitable(ctx, { name, x, z, poly, h })`). La posizione è quella dell'ingresso.

## 7. Luce
- Naturale: dalle finestre e dalle lampade, contrasto morbido, niente bianchi bruciati. Provare di giorno e di notte.
- Stanze, gallerie e portici chiusi si registrano con `addLightRoom` (`lib/rooms.js`), con la direzione della finestra; le lampade con `ctx.lights.add(... night: true)`.

## 8. Controllo dei glitch (obbligatorio, guardando gli screenshot)
Camminare davvero nel luogo, non limitarsi al caricamento.
- **Prova di raggiungibilità**: allagamento a griglia con `bologna.geo.move(x, z, dx, dz, .3)` partendo dal centro; verificare che si arrivi a ogni uscita e stanza e disegnare le celle raggiunte sopra muri e pianta, per vedere fughe e strozzature. Non sostituisce la camminata (non conta gli arredi fisici).
- **Ostacoli solo visivi**: guardare dentro ogni passaggio da entrambi i capi; un muro disegnato senza collisione non lo trova l'allagamento (un `Raycaster` sulla scena dice chi è).
- Porta di prova propria (mai quelle dell'utente), un solo browser alla volta, chiusi a fine lavoro; lo yaw di una direzione è `atan2(-dx, -dz)`, anche per inquadrare gli screenshot.
- **Sfarfallio** (z-fighting): superfici sovrapposte su pavimenti, scale, insegne; muovere la camera e guardare da lontano.
- **Muri invisibili**: percorrere ogni parete, porta, scala e pianerottolo; correre in diagonale negli angoli.
- **Buchi e cadute**: giunzioni pavimento-muro, bordi delle scale, piani sotterranei, attraversare i muri di corsa.
- **Parti volanti o incomplete**: guardare da sotto, dall'alto e dalle piazze e strade attorno.
- **Compenetrazioni**: persone, arredi, strade, marciapiedi, blocchi della mappa.
- **Terreno**: l'edificio segue la pendenza; niente fessure alla base o muri sospesi.
- **Pop**: avvicinarsi e allontanarsi, nessuna comparsa visibile.
- **Traffico**: le auto non attraversano il luogo né si incastrano vicino.
- Console senza errori, nessun calo evidente di fluidità (dire se non è stata misurata).

## 9. Consegna
TODO.md con i file toccati, crediti e licenze se ci sono asset nuovi, e un rapporto: fatto / non fatto / non verificato / assunzioni.
