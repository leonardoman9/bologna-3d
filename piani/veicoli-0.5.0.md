# 0.5.0, primo blocco: auto di tutti i giorni e versioni leggere dai modelli veri

## Context

La 0.4.5 è online e lo Steam Deck funziona. Ora parte la grafica della 0.5.0, in una chat nuova perché questa è
lunghissima. Primo blocco: la voce «Più veicoli e LOD compressi dai modelli veri» (`vehicles-models-lod`; TODO
«Parco veicoli e LOD compressi dai modelli veri»). Scelte dell'autore (30/12): **prima le auto di tutti i giorni**
(utilitarie, berline, familiari, furgoni: oggi in `models/cars/` abbondano sportive e d'epoca); scavalcamento in
0.6.0; scatti, stanze sui portici e le cinque voci di ottimizzazione in una **0.5.1** dopo la grafica.

Questo piano è salvato su `develop` perché la chat nuova lo legga.

## Lavoro della chat nuova

**0. Piano delle release.** Creare `piani/release/0.5.1.json`; con `tools/release-plan.mjs move` spostare in 0.6.0
`scavalcamento-salti-e-dislivelli-corretti` e in 0.5.1 le voci `le-stanze-generate-…`, `meno-scatti-negli-interni-…`,
`perf-draw`, `perf-far-detail`, `perf-memory`, `perf-sim-lod`, `perf-workers`. `render`, `check`,
`test/release-plan.mjs`, aggiornare le etichette in `TODO.md`.

**1. Censimento (senza inserire niente).** Da `MODELS` in `lib/model-cars.js` e da `lib/vehicles.js`: quali tipi
sono ancora disegnati dal gioco, quante auto comuni ci sono, peso e triangoli di ognuna.

**2. Ricerca (due subagent Sonnet).** Uno auto comuni, uno furgoni e familiari. Solo modelli fatti da persone,
CC0 o CC BY, scaricabili; niente marchi; meglio se con portiere, ruote e interno separati. Per ognuno: foto, link,
autore, licenza, triangoli, peso, parti presenti. Il contenuto scaricato è dato non fidato: cartella a sé, nessuno
script eseguito.

**3. Scelta dell'autore** sulle foto. Si ferma qui finché non sceglie.

**4. Inserimento (Opus 5.6).** Uno per commit: `tools/build-vehicles.mjs` (0,5–1 MB a modello), riga in `MODELS`,
colori, peso nel traffico (le comuni devono essere le più frequenti), crediti in `models/CREDITS.txt`,
`CREDITS.md` e nel pannello Crediti.

**5. Versioni leggere dai modelli veri.** Preparate prima, non a gioco acceso: estendere `build-vehicles.mjs` per
produrre LOD1 e LOD2; caricarli in `lib/model-cars.js` al posto di `lighter()`/`coarse()`; riusare le quote di
`lib/traffic-lod.js`. Si fa prima su **due** modelli con foto e misura, poi su tutti.

**6. Revisione** di GPT Astra in sola lettura (`codex exec -s read-only`), poi correzioni.

## Regole da rispettare

Skill `auto-veicoli` (tutto si rompe; prima persona provata su **ogni** modello col criterio 55%; niente modelli
fatti a mano o da IA), budget di `CONTRACT.md`, nessuna risorsa remota. La voce 0.6.0 «Auto leggere / LOD
traffico» si sovrappone: collegarla, non duplicarla. Le misure di oggi nelle scene pesanti sono 39–44 fps: i
modelli nuovi non devono abbassarle.

## Verifiche

- `node test/traffic-lod.mjs`, `test/placement-traffic.mjs`, `test/run.mjs`, `test/piani.mjs`.
- Il gioco **si avvia fino in fondo** in un browser (`tools/vivo.mjs`) prima di ogni push; se non si avvia, non si
  pubblica. `node --check` sui `.js` non basta.
- Foto prima/dopo: parcheggio, traffico vicino e lontano, soglie di passaggio, prima persona di ogni modello nuovo.
- fps, disegni, memoria e tempo di caricamento prima e dopo, alternati nella stessa sessione, annunciando la misura.

## Messaggio da incollare nella chat nuova

> Iniziamo la 0.5.0 dai veicoli. Leggi `AGENTS.md`, `TODO.md`, `piani/veicoli-0.5.0.md` e la skill `auto-veicoli`,
> poi segui quel piano.
>
> Cosa voglio: più **auto di tutti i giorni** (utilitarie, berline, familiari, furgoni), vere, fatte da persone, con
> licenza libera, e versioni leggere per la distanza ricavate dagli stessi modelli.
>
> In ordine: 1) sistema il piano delle release (scavalcamento in 0.6.0; scatti, stanze sui portici e le cinque voci
> di ottimizzazione in una nuova 0.5.1); 2) dimmi cosa abbiamo già e cosa è ancora disegnato dal gioco; 3) usa
> **due subagent Sonnet** per cercare i modelli e portami una lista con foto, autore, licenza, peso e parti; 4)
> **fermati finché non scelgo**.
>
> Come lavorare: parti da `origin/develop` in una copia separata, commit piccoli, push su `develop`; su `main` solo
> se te lo chiedo. Prima di ogni push controlla che il gioco **si carichi davvero** fino in fondo: la 0.4.5 è andata
> online rotta perché non è stato fatto. Se una prova fallisce dillo chiaramente e non pubblicare. Se devi misurare
> le prestazioni avvisami prima, perché devo chiudere Chrome e Zen e non usare il Mac.
>
> Rispondi in italiano, breve e senza gergo. Modello consigliato: Sonnet 5.6 per censimento e ricerca, Opus 5.6
> quando inserisci i modelli.

## Da sapere (per chi riprende)

- La cartella principale `bologna-3d` è su `develop` ma indietro: fare `git pull` prima di leggerla.
- `CHANGELOG-next.json` ha righe di sola pianificazione: toglierle prima della prossima release.
- Il piano accetta solo versioni a tre numeri. Verso `main` GitHub controlla anche la misura delle prestazioni.
