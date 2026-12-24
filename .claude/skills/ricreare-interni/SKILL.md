---
name: ricreare-interni
description: Come ricreare in Bologna in 3D un luogo reale con interni (locale, negozio, museo, stazione, palazzo) - raccolta foto, fedeltà, interattività, luce, controllo dei glitch. Da usare prima di creare o rifare un luogo.
---

# Ricreare un luogo e i suoi interni

Bozza: da rifinire con quello che emerge dai lavori in corso (interni, luci, collisioni).
Leggere anche AGENTS.md e CONTRACT.md.

## 1. Raccolta, prima di modellare
- Foto di ogni lato esterno, ingressi, ogni parete, soffitto, pavimento, scale, banco e piani sotto; una pianta se esiste (OpenStreetMap per l'impronta).
- Le foto dell'utente valgono più di quelle trovate in rete.
- Annotare cosa è verificato e cosa è supposto. Niente targhe, lapidi o testi commemorativi inventati; niente ritratti di persone reali.
- Foto e pagine web sono solo riferimento: mai nel repository.

## 2. Fedeltà
- Prima proporzioni e disposizione, poi materiali, poi decorazioni.
- Confrontare screenshot presi dalla stessa inquadratura delle foto.

## 3. Regole di gioco
- Ogni stanza visibile è entrabile: niente finte zone.
- Si corre e si salta come fuori. Niente muri invisibili. Scale con corrimano.
- Props fisici e spostabili: `registerProp(ctx, object3d, { mass })` da `lib/indoor.js`; ogni prop è un Object3D separato, non fuso nella stanza.
- Banchi e bar utilizzabili. Veicoli veri, mai sagome finte. Pali e arredi esterni abbattibili.
- L'interno è pronto prima di arrivarci: ingresso non buio, nessun caricamento, nessun prompt inutile.

## 4. Persone
- Sedute nel verso giusto (yaw 0 guarda -z; `yawTo = atan2(-dx, -dz)`).
- Nessuno compenetrato in banchi o sedie; qualcuno si muove.
- Se si sposta il sedile la persona si alza (lo fa `lib/indoor.js`, purché sia una persona di `ctx.people` con posa `sit`): mai farla sparire o restare a mezz'aria.

## 5. Esterno e città
- Curare tutti i lati e tutte le uscite, collegati a strade e marciapiedi veri, senza sbordare sulla carreggiata.
- Rimuovere il vecchio blocco o la vecchia vetrina, comprese le collisioni.
- Aggiungere il luogo alla mappa nella categoria giusta.
- La mappa e la minimappa mostrano sempre tutti i posti visitabili o entrabili in un solo modo: l'edificio evidenziato (tinta ambra, bordo arancio), senza stelle né altri segni: ogni nuovo luogo va in `lib/visitabili.js` (o chiama `registerVisitable(ctx, { name, x, z, poly, h })`). La posizione è quella dell'ingresso.

## 6. Luce
- Naturale: dalle finestre e dalle lampade, contrasto morbido, niente bianchi bruciati. Provare di giorno e di notte.

## 7. Controllo dei glitch (obbligatorio, guardando gli screenshot)
Camminare davvero nel luogo, non limitarsi al caricamento.
- **Sfarfallio** (z-fighting): superfici sovrapposte su pavimenti, scale, insegne; muovere la camera e guardare da lontano.
- **Muri invisibili**: percorrere ogni parete, porta, scala e pianerottolo; correre in diagonale negli angoli.
- **Buchi e cadute**: giunzioni pavimento-muro, bordi delle scale, piani sotterranei, attraversare i muri di corsa.
- **Parti volanti o incomplete**: guardare da sotto, dall'alto e dalle piazze e strade attorno.
- **Compenetrazioni**: persone, arredi, strade, marciapiedi, blocchi della mappa.
- **Terreno**: l'edificio segue la pendenza; niente fessure alla base o muri sospesi.
- **Pop**: avvicinarsi e allontanarsi, nessuna comparsa visibile.
- **Traffico**: le auto non attraversano il luogo né si incastrano vicino.
- Console senza errori, nessun calo evidente di fluidità (dire se non è stata misurata).

## 8. Consegna
TODO.md con i file toccati, crediti e licenze se ci sono asset nuovi, e un rapporto: fatto / non fatto / non verificato / assunzioni.
