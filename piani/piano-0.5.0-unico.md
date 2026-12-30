# Piano unico 0.5.0: ribaltamento, interni, illuminazione, mezzi rimasti, controllo, pioggia

## Context

Provando i mezzi nuovi l'autore ha trovato: ribaltamento finto (lo vuole realistico come GTA 5), interni storti in prima persona senza vedere il cofano, tachimetro in mezzo al volante, Camioncino coi piedi fuori, Camper d'epoca sballato, specchietti brutti. In più vuole l'illuminazione dinamica, i 19 mezzi mancanti, il controllo di **ogni** mezzo e, se resta tempo, riflessi e pioggia. Ordine deciso da lui il 30/12.

**Regole che valgono per tutto**
- Prove pesanti e browser **solo dopo il «vai»**, con Chrome e Zen chiusi e Mac fermo in carica. Prima solo codice e prove senza browser, fuori da `veicoli050` (è la copia aperta dall'autore, si ricaricherebbe).
- Un ramo per lavoro, commit piccoli. Un pezzo che non passa non blocca gli altri.
- Su `develop` solo ciò che carica fino in fondo e passa le prove. **La fisica aspetta che l'autore la provi.** `main` non si tocca.
- Massimo due aiutanti insieme; mai mentre si misura.

**Già fatto:** 28 mezzi inseriti; analisi di Astra sul ribaltamento (`piani/ribaltamento-astra.md`, ramo `veicoli-ribalta`); guida di oggi registrata in numeri per 7 tipi (`test/vehicle-handling.mjs`, `test/data/handling.json`); ricerche di Claude e di Astra sulla luce finite.

## 1. Ribaltamento: una fisica unica (ramo `veicoli-ribalta`)

Un solo corpo rigido comanda sempre l'auto guidata e quelle colpite. Il traffico normale resta sulle corsie e diventa un corpo vero **prima** dell'urto.

1. `lib/vehicle-spec.js` (nuovo): per tipo, massa, baricentro, inerzia sui tre assi, molle, attriti. Valori di partenza dalla tabella di Astra.
2. `lib/vehicle-world.js` (nuovo): un mondo Rapier per i soli veicoli (`vendor/rapier.mjs`, già nel gioco), 120 passi al secondo, avanzato una volta sola per fotogramma. Carrozzeria a forme smussate prese dalle misure del modello, quattro molle, gomme con aderenza limitata dal peso che portano, cordoli e gradini sentiti dalla singola ruota.
3. `lib/driving.js`: `sub()` conserva acceleratore, sterzo, freni e derapata, ma il risultato diventa **spinta sulle gomme**. Ruote in aria = nessuna spinta.
4. Muri, pali, gradini e altri livelli raccolti con le griglie già usate da `lib/physics.js` e `lib/treads.js`. Pali, vetri, brecce, persone e danni continuano a ricevere gli stessi eventi (`report`, `snapPost`, `damageVehicle`, `impact`).
5. `lib/vehicle-hit.js`, `lib/vehicles-ai.js`, `lib/blow.js`, `layers/fire.js`, `lib/weapon-bazooka.js`: per le auto un solo responsabile dell'urto. Via `TURNS`, il cordolo inventato e lo scatto a 26°.
6. `lib/rollover.js` resta come adattatore: `v.tip` non cambia per disegno, occupanti, telecamera e uscita. Moto, bici e autobus tengono la regola attuale.
7. Piccola correzione in aria e auto capovolta che si raddrizza **dondolando** destra e sinistra.

**Si accetta se:** guida entro circa il 5% (`test/vehicle-handling.mjs`; tolleranze più larghe solo per sterzata improvvisa e freno a mano); `test/rollover.mjs` riscritto con i casi di Astra: colpo basso, centrale e alto diversi, muro che non regala energia, furgone che cede prima della sportiva, nessun ribaltamento sterzando né sotto i 40 km/h, strisciata e arresto giusti, stesso esito a 30/60/120 fps, niente tremolii. Poi costo CPU con 1, 6 e 12 auto coinvolte.
**Se la guida non torna:** non si pubblica, resta il ribaltamento attuale e lo si dice.

## 2 e 3. Interni dritti e occhi all'altezza giusta

- `lib/model-cars.js`: da `seenFromInside` si toglie ogni spostamento dei vertici (tetto e fascia davanti agli occhi). Restano luce dell'abitacolo e vetri chiari.
- Occhi calcolati in `prepare()` da sedile, volante, bordo del cruscotto e tetto; correzione a mano (`eye`) solo dove non basta. Il cofano si deve vedere dove esiste. Si nasconde solo un pezzo che copre davvero la strada.
- `dashPanels`: stesse forme vere; tachimetro sul cruscotto sopra la corona del volante, mai dentro. Corregge tutti i furgoni insieme.
- `within` in `lib/riders.js`: i piedi si fermano dove finisce la cabina (Camioncino e musi corti).
- Camper d'epoca rivisto da capo.
- La regola del 55% di strada libera nella skill `auto-veicoli` va aggiornata: conta l'abitacolo vero col cofano in vista.

## 4. Illuminazione dinamica

1. **Misura prima.** Le scene della misura di release sono tutte alle 11 del mattino: aggiungere `guidanotte`, `guidapioggia` e `scoppinotte` a `tools/perf-page.js`, poi misurare con `tools/bench-ab.mjs`.
2. **Sunto** delle due ricerche (Claude 5.6 e Astra 6.3, entrambe arrivate), rimandato in revisione a tutti e due, poi versione finale in `piani/illuminazione.md`.
3. **Base su cui le due ricerche concordano:** `lib/lights.js` resta per la città lontana e le luci ferme; nuovo `lib/near-lights.js` con una griglia di 24–32 luci vicine al massimo, nessun disegno in più, ombre dei fari calcolate dai muri del gioco. La revisione decide i punti diversi: griglia piatta o a più altezze, spegnimento a costo zero.
4. **A pezzi:**
   - correggere due difetti trovati: di giorno le esplosioni non illuminano i muri; le luci ferme dei negozi vengono ridipinte a ogni fotogramma (toglierlo può far guadagnare fps);
   - fari del giocatore con ombre, su una scena piccola: auto davanti a un muro di via delle Moline, con un pedone e una vetrina;
   - fari e freni del traffico, **anche sui modelli importati**, che oggi non li hanno a terra;
   - esplosioni e incendi, vetrine e semafori, lampeggianti della polizia, contrasto della notte.
   Opzione «Luci dinamiche» nelle impostazioni, spenta in Bassa.
5. **Misura dopo**, identica. Obiettivo +2% di tempo per fotogramma, limite +5% di notte (p95 +8%), giorno invariato. Altrimenti si toglie il pezzo che pesa. In guida siamo già a 43 fps (misura della 0.4.5): qui non c'è margine da sprecare.

## 5. I 19 mezzi rimasti

- **Prima 7:** due e-bike e triciclo nel traffico, dividendo la quota delle consegne; robot e tre carrelli come oggetti fisici (`registerProp`). Strumenti già usati: `tools/convert-vehicle.mjs`, `tools/build-vehicles.mjs`.
- **Poi 12 autobus e pulmini:** cambia la carrozzeria, restano linee, fermate e orari di `layers/transit.js`. Da adattare porte, sedili, snodo, aste del filobus e danni (`lib/transit-models.js`, `lib/bus-damage.js`, `lib/transit-people.js`). Ordine: urbano, snodato, filobus, elettrico, minibus; poi i rari.
- Crediti e changelog nello stesso commit. Mezzi rari caricati quando servono, se la misura del caricamento lo richiede.

## 6. Controllo di tutti i mezzi, vecchi e nuovi

Uno script (`test/veicoli-foto.mjs`) fa le stesse foto a ognuno; **le guardo una per una**:
- aspetto fuori, vicino e lontano;
- portiere, cofano, bagagliaio: aprire, chiudere, rompere, ammaccare, riparare;
- fianco e tetto, con e senza ruote: nessuna parte del corpo fuori;
- posto di guida da fermo e a 140 km/h: niente storto, cofano in vista, tachimetro e navigatore appoggiati;
- specchietti esterni e interno: forma, attacco, riflesso **finto** (niente specchio vero), seguono la portiera, si staccano e tornano.

I difetti si correggono nella regola comune quando valgono per più mezzi. Esito in una tabella, `piani/controllo-veicoli.md`, compresi quelli non risolti.

## 7. Riflessi, superfici bagnate e pioggia (se resta tempo)

Stesso metodo del punto 4: misura, due ricerche, sunto, revisione, lavoro a pezzi, misura. Riusa le luci del punto 4 per le scie sull'asfalto bagnato (`lib/weather-surface.js`, `lib/env-light.js`).

## Tempi

Stima mia, larga: fisica 2–3 ore, interni meno di 1, illuminazione 2–3, mezzi rimasti 2–3, controllo 1–2. **Totale 8–12 ore: probabilmente non basta una notte.** Se il tempo stringe slittano, nell'ordine: riflessi e pioggia, autobus rari, tutti gli autobus. Il controllo si fa comunque sui mezzi già inseriti.

## Verifica finale

- Senza browser: `test/vehicle-handling.mjs`, `test/rollover.mjs`, `test/piani.mjs`, `test/traffic-lod.mjs`.
- Nel gioco vero: caricamento completo e console pulita con `tools/vivo.mjs`; `test/run.mjs`, `test/gfx.mjs`, `test/dynres.mjs`, `test/placement-traffic.mjs` (oggi già instabile: si confronta con la versione di prima).
- Dopo ogni push: ricontrollo di `origin/develop`, dei controlli di GitHub e aggiornamento della cartella principale.
- **Domattina all'autore:** cosa è pubblicato, cosa no e perché, tabella dei mezzi, prestazioni prima e dopo, e il gioco aperto per provare la fisica: cambio di corsia a 90, cordolo di traverso con tre mezzi, botta su portiera e parafango, strisciata sul tetto, salto e raddrizzamento.
