---
name: auto-veicoli
description: Regole per auto e veicoli in Bologna in 3D (modelli, parti che si rompono, portiere, ruote, luci, visuale interna, colori, clacson, traffico). Da leggere prima di aggiungere o modificare un veicolo.
---

# Auto e veicoli: principi (richiesti da Leonardo, valgono per OGNI veicolo)

## Si rompe tutto
Principio base: ogni auto, presente e futura, ha parti fisiche che si ammaccano, si aprono e si staccano urtando:
portiere, cofano, bagagliaio, tettuccio, specchietti, vetri, fari, paraurti, ruote.
Un pezzo staccato cade, rimbalza e resta a terra per un po'. Riparare l'auto rimette tutto a posto.

## Sempre funzionante
- La rotazione è un movimento sempre possibile, non un evento deciso da una soglia: l'auto guidata è un corpo rigido (`lib/rollover.js`, cannon-es). Il ribaltamento viene dalla fisica (quantità di moto, baricentro, inerzia), raro e naturale. Usare librerie esistenti, non formule inventate.
- Un'auto esplosa è tutta rovinata e nera.
- La ruota di scorta non gira.
- Portiere che si aprono salendo, scendendo e saltando fuori; sbattono negli urti.
- Ruote che girano e sterzano; fari, stop e frecce che si accendono.
- Visuale interna: occhi abbastanza alti da vedere cruscotto e strada, non solo il volante, sotto il tetto.
  Controllarla per ogni modello nuovo, con uno screenshot da fermo, in curva e di notte: parabrezza ampio, strada ben
  visibile, cruscotto e volante in basso, niente schienali, tetto o figura del guidatore davanti agli occhi, interno
  leggibile. I modelli scaricati usano il PROPRIO interno (mai sovrapporre l'abitacolo procedurale delle carrozzerie
  vecchie): `prepare()` in `lib/model-cars.js` calcola gli occhi da volante e vetri (`spec.eye = [su, indietro]` li
  corregge), alza il tetto disegnato solo per chi guida, schiarisce le finiture; `modelCockpit` aggiunge mani e strumenti.
- Ogni modello esiste in più colori.
- La stessa auto ha sempre lo stesso clacson.
- Scendendo o venendo sbalzati dentro un edificio si resta dentro.

## Modelli
- Auto belle e divise in parti, senza marchi; solo licenze libere (CC0 / CC BY), crediti in `models/CREDITS.txt` e `CREDITS.md`.
- Niente modelli costruiti a mano: Leonardo li rifiuta.
- Alleggerire prima di aggiungerle con `tools/build-vehicles.mjs` (circa 0,5-1 MB a modello); per il traffico c'è la
  copia leggera disegnata tutta insieme (BatchedMesh). Nodi riconosciuti: `Wheel_*`, `Steering_Wheel`, `Door_FL/FR/RL/RR`
  o `Door_L/R`, `Bonnet`, `Boot`, e sul retro di furgoni e camion `Rear_Door_L/R`, `Door_Left/Right`, `Sliding_Door`,
  `Roller_Door`, `Tail_Lift`, `Tailgate`; dove mancano, portiere e cofani vengono ritagliati. Poi una riga in `MODELS`.
- **Prima persona, criterio**: l'abitacolo ha le sue forme vere, mai deformate; la telecamera sta ferma rispetto
  all'abitacolo (`seated` in `lib/driving.js`), con gli occhi calcolati in `prepare()` e ritoccati con `eye` in `MODELS`
  solo dove serve. Si vedono la strada, il cofano dove esiste, volante, mani e gambe sul sedile. Tachimetro sul cruscotto
  del modello se si vede sopra la corona, altrimenti appoggiato al bordo: mai dentro il volante. Si guarda una foto di
  **ogni** modello, da fermo e in corsa, anche nella metà della città con z > 0.
- **Specchietti**: riflesso finto (`looking` in `lib/model-cars.js`), mai una seconda ripresa della scena. Il vetro è il
  materiale `Mirror`; se manca lo trova `findMirrors`.
- **Due ruote** (`two(...)` in `MODELS`, file in `models/bikes/`, rapporto `0.4,0.25`): nodi `Fork`/`Stem`/`Handlebar`
  (sterzano sul loro asse, con la ruota figlia), `*Wheel*`, `Crank` con `Pedal_L/R`. La posa di chi guida viene dai
  materiali `Saddle`/`Seat` (sella) e `Grip`/`Tape` (manopole) e dall'asse dei pedali; senza pedali la dà `foot`.
  Controlla sempre di fianco e in prima persona che mani, sella e piedi tocchino il modello.
- Il traffico non deve aspettare i caricamenti (precaricare).

## Dove
- `lib/model-cars.js`: modelli scaricati (tabella `MODELS`, taglio delle parti, colori, visuale).
- `lib/vehicles.js`: tipi e auto disegnate dalla città. `lib/driving.js`: guida e camera.
- `layers/spawner.js`: menu Z. `layers/audio.js`: clacson e motori.
