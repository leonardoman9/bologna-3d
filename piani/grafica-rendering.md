# Grafica: blocco 1, «Luce e riflessi» (ramo `grafica-rendering`)

## Contesto
La voce in `TODO.md` chiede una qualità visiva più vicina a GTA V, restando statici su GitHub Pages. Oggi quasi tutto è Lambert con shader propri, la luce è sole + emisferica (`layers/sky.js`), non ci sono environment map né riflessi. Questo blocco dà luce dal cielo e riflessi; ombre di contatto (GTAO) e materiali di muri e strade sono blocchi successivi.

Il primo blocco non me l'hai indicato: ho scelto quello consigliato. Se vuoi un altro, rifiuta il piano.

## Regola sugli fps (la tua)
| Qualità grafica | Effetti nuovi | Obiettivo |
|---|---|---|
| **Elevata** (nuova) | sì | provare 60+ |
| Alta | no | 50-60 |
| Media / Bassa | no | 60+ |

- «Elevata» è una voce nuova in Impostazioni > Qualità grafica (`layers/controls.js`, `setQuality`). Internamente `ctx.quality` resta 0-2, perché molti layer lo usano come indice; aggiungo un flag `ctx.fine`.
- Si parte da Alta; Elevata la scegli tu. Se gli fps calano, il controllo già presente in `main.js` spegne prima `ctx.fine`, poi abbassa la risoluzione come oggi.

## Passi
0. Commit della voce `TODO.md` ora non salvata; piano copiato in `piani/grafica-rendering.md`.
1. **Misura di partenza.** `tools/bench-graphics.mjs` (riusa `open` di `test/chrome.mjs`): 3 inquadrature fisse (Piazza Maggiore, via delle Moline, un viale con auto), di giorno e di notte, con tempo GPU (timer query), draw call e uno screenshot.
2. **Prova breve su `scene.environment`.** La versione di Three in `vendor/` lo applica anche ai Lambert. Verificare che muri e strade non diventino specchi, cosa succede negli interni e quanto dura la ricompilazione degli shader.
3. **Cielo come luce** (nuovo `lib/env-light.js`, usato da `layers/sky.js`): PMREM piccolo (64-128 px) ricavato dalla cupola procedurale esistente più il colore del suolo; aggiornato solo quando sole o meteo cambiano abbastanza, riusando lo stesso render target. Ridurre `hemi.intensity` in Elevata per non illuminare due volte. Di notte e al chiuso il contributo va quasi a zero.
4. **Carrozzerie** (`lib/model-cars.js`): in Elevata la vernice riflette il cielo, con clearcoat (`MeshPhysicalMaterial`) sulle auto vicine e riflesso semplice sulle altre; stessi batch, nessuna draw call in più. Poi bus e tram (`lib/transit-models.js`).
5. **Vetri:** auto, mezzi e finestre/vetrine delle facciate (`lib/facade.js`, solo sui pixel di vetro) riflettono la stessa mappa, di più agli angoli radenti.
6. **Colore.** Confrontare Neutral e ACES sugli screenshot: cambio solo se ACES è chiaramente meglio, e te li mostro entrambi.
7. Changelog, `TODO.md`, PR verso `develop` (senza unirla né pubblicare).

Gli shader del terreno, dei crateri, del meteo e degli interni si agganciano con `onBeforeCompile`: vanno estesi, mai sostituiti.

## Fuori da questo blocco
Lightmap Blender (città generata e distruttibile), GTAO, normal map, SMAA (c'è già MSAA), `CubeCamera` per auto (sei rendering a ogni aggiornamento), WebGPU.

## Verifica
- `node --input-type=module --check` a ogni file; `node test/run.mjs` con in più: Elevata si attiva, si disattiva e non dà errori.
- Benchmark prima/dopo sulle stesse inquadrature: Alta invariata; per Elevata riporto il costo GPU in ms. Nessuno scatto oltre 25 ms quando la mappa del cielo si aggiorna.
- Gli fps del Chrome di prova non valgono per il tuo Mac (in via delle Moline non ha riprodotto il calo): li controlli tu su `http://127.0.0.1:8017/` in Alta ed Elevata.
