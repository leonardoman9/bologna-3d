---
name: ottimizza
description: "Ottimizza le prestazioni di Bologna in 3D (fps, stutter, draw call, GPU, memoria, GC, streaming, shader, caricamento) misurando prima e dopo. Uso: /ottimizza <testo>. Da usare per ogni lavoro su fps, stutter, memoria, draw call, streaming, GPU, caricamento, benchmark o telemetria di Bologna in 3D."
---

# Ottimizza

Argomento: una richiesta libera sulle prestazioni di Bologna in 3D (es. «Maggiore fa 30 fps», «riduci le draw call in Verdi», «l'avvio è lento», «misura il GC in guida»). Si scrive e si risponde in italiano.

Prima di toccare il codice leggi `AGENTS.md`, `CONTRACT.md` (budget), `TODO.md` (blocco `### Ottimizzazioni: rendering di prossimità, draw call, GPU, memoria e GC` sotto «Prestazioni e motore»; in questo branch può avere ancora il titolo vecchio `### Prestazioni: 45–60 fps`) e le due schede `references/checklist.md` (dove guardare) e `references/benchmark.md` (comandi e formati).

Le regole vengono da `AGENTS.md`/`CONTRACT.md`, dalle skill globali (`~/.claude/skills/threejs-performance`, `optimize-threejs-games`, `threejs-debug-profiler`) e dalla skill `threejs-open-world-streaming` di `nicksonthc/ghibli-threejs` (https://github.com/nicksonthc/ghibli-threejs/blob/main/skills/threejs-open-world-streaming/SKILL.md), adattate a questo progetto.

## Regole d'oro

- **Misura prima, poi cambia una cosa sola per commit.** Niente ottimizzazioni «a naso».
- **Stesse condizioni prima e dopo:** stessa scena, ora, meteo, preset, densità, viewport, pixel ratio, Mac fermo. Le misure sono rumorose: ripeti e alterna PRIMA/DOPO nella stessa sessione; non fidarti di una singola ripresa; usa mediane.
- **Niente cambi automatici di qualità o risoluzione** (`AGENTS.md`): preset e voci sono scelte esplicite; la risoluzione dinamica si accende solo dal menu (`lib/dynamic-res.js`). La distanza adattiva dei dettagli e la nebbia di `lib/gfx-settings.js` sono già volute: non estenderle di nascosto.
- **Niente nuovi `discard`, `frustumCulled = false` o luci che proiettano ombre** nei materiali/oggetti che coprono schermo (su GPU Apple il `discard` costa molto; le ombre sono già congelate, `renderer.shadowMap.autoUpdate = false`).
- **Nessuna dipendenza esterna né CDN:** solo Three.js in `vendor/`, moduli locali, asset in `sounds/`, `models/`, `textures/`. Niente strumentazione temporanea su `:8017`.
- **Si ottimizza senza rompere il gioco:** tutto come la strada, tutto si rompe con i sistemi comuni (`registerProp`/`carveProps`, `lib/breach.js`, `lib/panes.js`), livelli con `geo.floor(x,z,y)`, layer opzionali che se falliscono non fermano la mappa, console pulita. `quest/` e i dialoghi sono dell'autore: non si toccano.
- **Modifiche invisibili = confronto pixel per pixel** (stessa inquadratura, `bologna.frozen = true`), non solo numeri.
- **`node test/run.mjs` è pesante: si lancia prima di pubblicare** (gioco intero); in sviluppo usa `tools/vivo.mjs`, `?zona=…` e i test mirati.
- Aggiorna `TODO.md` solo nella voce giusta e ricorda il flusso PR di `AGENTS.md`: branch → PR verso `develop`; changelog `--feature`/`--fix` separati e in ordine di importanza; mai push diretti su `main`.

## 1. Capire il problema

- Leggi la richiesta, `TODO.md` (voce e voci collegate), `piani/` se esiste un piano, i file toccati.
- Classifica il collo di bottiglia:

| Sospetto | Indizi | Dove guardare |
|---|---|---|
| CPU / loop | `cpu._render` alto (a Maggiore/Verdi 15–21 ms), fps bassi anche a risoluzione minima | `update()` dei layer, `ctx.prof`, allocazioni, draw call |
| Draw call / CPU submission | 700–800+ draw call, ~6.400 materiali in scena, molte mesh singole | `renderer.info.render.calls`, `lib/mat-cache.js`, unioni, instancing, `lib/far-cull.js`, `layers/stream.js` |
| GPU / fill rate | fps che migliora molto con `EXTRA='&res=50'`, pioggia/trasparenze/ombre/AO | pixel ratio, overdraw, trasparenti, passaggi a schermo intero, timer GPU |
| GC / memoria | scatti periodici, `allocKBs` alto, `collections` frequenti, heap che sale | allocazioni per frame, `performance.memory`, `test/prestazioni.mjs`, `lib/tex-release.js`, `lib/sound-bank.js` |
| Streaming / LOD | scatti muovendosi o cambiando zona, pop, caricamento lento | `layers/stream.js`, `ctx.gfx.effectiveDetail()`, `zoneCull` di `lib/far-cull.js`, LOD |
| Shader / caricamento | blocco al primo uso di un materiale/effetto, shader compilati tardi | `lib/prewarm.js`, `compileAsync`, `ctx.loadTimes`, `?debug` |
| Worker / dati | lavoro pesante in costruzione o parsing | prima misuralo: un worker va misurato, non assunto |

- Se il testo è vago (es. «va lento»), scegli lo scenario più vicino tra quelli di `tools/perf.mjs` e dillo.

## 2. Misurare PRIMA

Comandi e formati in `references/benchmark.md`. In breve:

1. **Telemetria (flight recorder) in debug**: `lib/perf-recorder.js`, `ctx.perf` (`active`, `mark()`, `export()`, `download()`, `summary()`, `spikes`, `live`), `lib/perf-panel.js`, `tools/perf-report.mjs`, `piani/telemetria.md`. Attiva da sola in `/play/debug/` o con `?trace`; se i file mancano in una build vecchia, salta questo passo e usa i punti 2–3. Registra una sessione vera sul problema segnalato e guarda `summary()`/`spikes`.
2. **Benchmark reale in finestra vera:** `node tools/perf.mjs <etichetta>` (Mac fermo, nessun altro carico). Scenari: `maggiore`, `verdinotte`, `guida`, `traffico`, `pioggia`, `disastro`, `interno`, `giardini`, `canale`, `nettuno`. Filtra con il terzo argomento o `EXTRA='&only=maggiore,verdinotte'`; `EXTRA='&secs=12'`, `UNCAPPED=1`, `EXTRA='&fine=0'`, `EXTRA='&res=50'` servono a capire se è CPU o GPU. Se serve la misura sul PC fisso dell'autore (`archleo`, voce in `~/.ssh/config`), usala solo con il gioco fermo e senza altri agenti al lavoro.
3. **Guardrail headless:** `node test/prestazioni.mjs` (draw call, triangoli, heap, allocazioni KB/s, GC, console; accetta `SECS=`, `WARM=`, `URL=`). Non è un obiettivo ma una rete anti-regressione.
4. **Se la modifica deve essere invisibile:** uno screenshot prima e uno dopo nella stessa inquadratura congelata (`bologna.frozen = true`), poi confronto pixel per pixel.

Annota i numeri PRIMA in una tabella per scenario: fps, 1% low, p95, CPU totale e layer principali, draw call, triangoli, heap, alloc KB/s, GC.

## 3. Scegliere 1–3 interventi

- Prendi il collo di bottiglia misurato, non quello che sembra. Un intervento per commit.
- Ordine tipico di guadagno: eliminare allocazioni/GC nel loop → condividere materiali (`lib/mat-cache.js`) → unire/istanziare per zona (`layers/stream.js`, blocchi di 9 riquadri) → cullare gruppi fuori vista o lontani (`zoneCull`) → aggiornare meno spesso ciò che è lontano (`layers/people.js`, `lib/vehicles-ai.js`, `layers/traffic.js`, `layers/pigeons.js`) → togliere dettagli lontani/LOD → `prewarm` per ciò che compare dopo → texture 512 di norma e 2048 solo da vicino (`lib/tex-release.js`; KTX2/Basis solo se serve davvero) → suoni decodificati in LRU (`lib/sound-bank.js`) → risoluzione dinamica solo esplicita (`lib/dynamic-res.js`).
- **Cosa non fare:** niente preset/qualità/risoluzione che cambiano da soli; niente `matrixAutoUpdate` di massa senza misura (già provato: il confronto su ~9.400 oggetti costa quanto il ricalcolo); niente nuovi `discard`/`frustumCulled = false`/luci con ombra; niente unioni giganti per tutta la città (perdono il frustum culling); niente materiali condivisi se hanno stato per mesh (vedi intestazione di `lib/mat-cache.js`); non spostare lavoro in un worker senza misurarlo; non cambiare preset, densità o viewport per «far tornare i conti».
- Scrivi in due righe la proposta (cosa, file, guadagno atteso, rischio) prima di implementare; se sono più di 3 interventi, fanne prima 1–3 e annota il resto in `TODO.md`.

## 4. Implementare in un worktree isolato

- Segui `AGENTS.md`: branch da `develop` (es. `opt/<lavoro>`), commit piccoli in inglese, un cambiamento misurato per commit. Non modificare `:8017` né il worktree principale; non fare push/PR se il compito lo vieta.
- Rispetta i budget di `CONTRACT.md`: ≤ 1,5 ms CPU per layer, ≤ 60 draw call, ≤ 250k triangoli, zero allocazioni per frame, nessun ridisegno ombre dell'intera città; scatti > 25 ms sono bug; qualità 0/1 scalano i conteggi.
- Codice coerente: commenti in inglese, niente allocazioni nei cicli caldi (vettori/matrici fuori), oggetti fermi con `matrixAutoUpdate = false`, materiali condivisi con `customProgramCacheKey` dove serve, layer opzionali che non rompono la mappa se falliscono, strumentazione solo dietro `?debug`/`ctx.prof`.
- Per lo streaming, lezione di `threejs-open-world-streaming`: una definizione unica (qui `ctx.focus`, `ctx.gfx.effectiveDetail()`, nebbia) decide cosa disegnare; si costruisce a fette per frame, prima il vicino; il culling si controlla ogni ~0,25 s, non ogni frame; scatter deterministico per seme; oggetti preziosi in pool riposizionati vicino alla camera e sagome semplici in lontananza.

## 5. Verificare

- `node --check <file>` per ogni file toccato; `node test/gfx.mjs` e `node test/dynres.mjs` se tocchi impostazioni o risoluzione; `node test/prestazioni.mjs`; `node tools/vivo.mjs` per il comportamento nel gioco (e `--shot` per le immagini).
- Confronto pixel per pixel se la modifica non deve vedersi; guarda le immagini se cambia qualcosa di visibile.
- `node test/run.mjs` prima di pubblicare, o quando tocchi sistemi condivisi (fisica, livelli, distruzione, veicoli, persone, streaming).
- **Misurare DOPO nelle stesse condizioni**, alternando PRIMA/DOPO nella stessa sessione (es. `prima`, `dopo`, `prima2`, `dopo2`), poi `node tools/perf-confronta.mjs piani/perf/prima.json piani/perf/dopo.json`. Ripeti anche `test/prestazioni.mjs`. Se il guadagno non c'è o è nel rumore, dillo e scarta o riduci l'intervento.
- Controlla che non siano comparsi errori/avvisi in console e che draw call e triangoli non siano cresciuti per sbaglio: il +7% di draw call a Maggiore del primo blocco grafico è ancora da chiarire.

## 6. Chiudere

- Aggiorna la voce in `TODO.md` (blocco `### Ottimizzazioni…` sotto «Prestazioni e motore», `[~]` finché non è su `main`), con file toccati e numeri PRIMA/DOPO per scenario. Aggiungi le voci emerse.
- Changelog secondo `AGENTS.md`: `node tools/changelog.mjs --next --fix "…"` e/o `--feature "…"` (separati, novità dalla più grossa alla più piccola, in italiano per chi gioca). Crediti se entra un asset; solo licenze che permettono la redistribuzione.
- PR verso `develop` come da `AGENTS.md` (non `main`). In PR: causa misurata, file cambiati, tabella PRIMA/DOPO con comandi e condizioni, prove fatte, rischi residui.
- Rispondi in italiano con l'essenziale: cosa hai misurato, cosa hai cambiato, prima → dopo, cosa resta.

## Lezioni imparate (Bologna in 3D)

- **A Maggiore e Verdi il collo di bottiglia è la CPU:** `_render` costa 15–21 ms (invio dei disegni), 700–800 draw call, ~6.400 materiali in scena. Ridurre disegni e materiali prima di ritoccare la risoluzione.
- **Materiali condivisi e culling di gruppi aiutano molto** (`lib/mat-cache.js`, `zoneCull`); in via delle Moline le draw call sono passate da ~1.070 a ~700 cullando le cose piccole lontane.
- **Allocazioni per frame e GC sono metà del problema dello stutter:** prima si tolgono quelle, poi si guarda il resto.
- **I suoni decodificati vanno in LRU** (`lib/sound-bank.js`: max 420 buffer, 120 s inattivi), altrimenti la memoria audio cresce senza fine.
- **Le misure sono rumorose:** Mac fermo, nessun altro carico; ripeti e alterna PRIMA/DOPO nella stessa sessione; non fidarti di una singola ripresa.
- **Il +7% di draw call a Maggiore del primo blocco grafico non è ancora spiegato:** non darlo per giustificato né per colpa di un layer senza misurarlo.
- **I worker vanno misurati** (tempo di costruzione, messaggi, trasferimento): non sono gratis.
- **Le modifiche che non devono vedersi si confrontano pixel per pixel**, non a occhio.
- **`node test/run.mjs` è pesante:** lancialo prima di pubblicare; in sviluppo usa `tools/vivo.mjs`, `?zona=…` e i test mirati.
- **Niente strumentazione temporanea su `:8017`** (la copia pubblicata resta pulita); la strumentazione vive solo in debug.
- **`quest/` e i dialoghi sono dell'autore:** non si toccano.
- **Matrici degli oggetti fermi (`matrixAutoUpdate = false`):** provato, il confronto su ~9.400 oggetti costa quasi quanto il ricalcolo; per ora scartato (`piani/perf/matrici-ferme.js`), non riprovarci senza una misura nuova.
- **Texture disegnate su canvas:** non svuotare né rimpicciolire il canvas dopo il caricamento; si tolgono dalla GPU da sole se inutilizzate (`lib/tex-release.js`; dopo un giro 575 → 273 MB) e quasi tutta la memoria texture viene da qui.
- **`discard` e `if` nei materiali che coprono lo schermo:** su GPU Apple costano; i test di muri sfondati e crateri si compilano solo quando servono (`lib/breach-switch.js`).
- **Ombre:** già congelate (`renderer.shadowMap.autoUpdate = false`); gli oggetti in movimento usano blob shadows; mai aggiungere luci con ombra.

## File utili

- Budget e regole: `CONTRACT.md`, `AGENTS.md`, `TODO.md`.
- Misure: `tools/perf.mjs`, `tools/bench-ab.mjs`, `tools/perf-confronta.mjs`, `test/prestazioni.mjs`, `tools/bench-graphics.mjs`, `test/gfx.mjs`, `test/dynres.mjs`, `tools/vivo.mjs`.
- Telemetria: `lib/perf-recorder.js`, `lib/perf-panel.js`, `tools/perf-report.mjs`, `piani/telemetria.md`.
- Impostazioni/risoluzione: `lib/gfx-settings.js`, `lib/dynamic-res.js`.
- Rendering e memoria: `lib/mat-cache.js`, `lib/far-cull.js`, `layers/stream.js`, `lib/prewarm.js`, `lib/tex-release.js`, `lib/sound-bank.js`, `lib/breach-switch.js`.
- Dettaglio: `references/checklist.md`, `references/benchmark.md`.

## Riferimenti

- `nicksonthc/ghibli-threejs`, skill `threejs-open-world-streaming`: https://github.com/nicksonthc/ghibli-threejs/blob/main/skills/threejs-open-world-streaming/SKILL.md (chunk, distanza di disegno, pool, culling periodico, seme deterministico).
- `~/.claude/skills/threejs-performance/SKILL.md` (cloudai-x/threejs-skills), `optimize-threejs-games`, `threejs-debug-profiler`: misure, draw call, fill rate, memoria GPU, allocazioni, shader compile stalls.
