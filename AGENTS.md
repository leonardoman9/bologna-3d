# AGENTS.md — istruzioni per gli agenti che lavorano su Bologna in 3D

Questo file vale per qualsiasi agente (Claude, Codex, OpenCode o altri) che lavora su questa repo.

## 1. Prima di tutto: leggi i documenti

All'inizio di **ogni** sessione, prima di modificare qualsiasi cosa, leggi in quest'ordine:

1. **`TODO.md`** — la lista delle richieste aperte, le priorità, le cose già fatte/pubblicate e quelle scartate. È la fonte di verità su *cosa* bisogna fare.
2. **`README.md`** — come lanciare il progetto, comandi, struttura, come sviluppare, test e rigenerare i dati.
3. **`NOTES.md`** — coordinate, formato dei dati, terrain, preferenze del proprietario.
4. **`CONTRACT.md`** — interfacce condivise tra i layer, eventi, budget di prestazioni e stile.
5. **`ROADMAP.md`** — piano delle release future (generato da `piani/release/*.json`): cosa deve entrare in 0.5.0, 0.6.0, 1.0.0 e cosa resta `post-1.0`.

## 2. Come agire con il TODO

- **`TODO.md` è diviso per argomento e va tenuto così, sempre:** un titolo `##` per argomento (Da fare per prima, Gameplay, Meccaniche, Missioni, Audio e radio, Grafica, Luoghi ed edifici, Veicoli e traffico, Personaggi e animali, Interfaccia e telefono, Prestazioni e motore, Infrastruttura e pubblicazione, Storico) e dentro un blocco `###` per richiesta. Ogni voce nuova va sotto il suo argomento, mai in fondo al file; se nessuno va bene, si aggiunge un argomento. Vale anche per chi unisce i branch.
- **Leggi `TODO.md` a ogni nuova sessione e prima di ogni blocco di lavoro.** Non improvvisare richieste che non siano tracciate: se l'utente chiede una cosa nuova, aggiungila a `TODO.md` prima di iniziare.
- La sezione **“Da fare per PRIMA da Claude”** va eseguita per prima dalla sessione principale di Claude (es. *Scaravilli di notte*): gli altri agenti non la toccano salvo richiesta esplicita dell'utente.
- Scegli le voci in base a ciò che chiede l'utente; se non specificato, parti dalle voci più semplici/rapide e procedi a blocchi piccoli e pubblicabili.
- Quando finisci una voce: segnala `[x]` in `TODO.md` (o `[~]` se è in stage ma non ancora pubblicata) e aggiorna la nota con i file toccati. Aggiungi nuove voci emerse durante il lavoro.
- Non segnare `[x]` senza aver testato e pubblicato su `main`.
- Le voci già pubblicate restano in `TODO.md` come storico; non cancellarle senza motivo.
- **Non fare** le voci marcate come scartate o riservate ad altri agenti.

## 3. Workflow di sviluppo e pubblicazione

- **Stage:** lavora in `/private/tmp/bologna-work/stage` e servila con `PORT=8150 python3 tools/serve.py` (http://127.0.0.1:8150/).
- **Main:** la copia pubblicata è `/Users/leonardomannini/bologna-3d` (http://127.0.0.1:8017/).
- **Testa sempre in stage** con Playwright/Chrome headless: caricamento senza errori in console, comportamento atteso, fps ragionevoli. Usa gli helper esistenti in `/private/tmp/bologna-work/test/` quando utili.
- **Pubblica solo dopo che i test passano:** `rsync -a /private/tmp/bologna-work/stage/ /Users/leonardomannini/bologna-3d/` (senza `--delete`, per non cancellare `README.md`/`TODO.md`/`AGENTS.md`/`.git`). Verifica la copia su `:8017`.
- **Allinea sempre lo stage a main** dopo la pubblicazione e aggiorna `TODO.md` in entrambi.
- **GitHub:** la repo è `https://github.com/leonardoman9/bologna-3d`. Si pubblica solo con PR, verso `develop` e da `develop` a `main`: vedi «Branch, PR e changelog» qui sotto. Commit piccoli, messaggio in inglese.
- Non pubblicare mai modifiche non testate né rompere `main`.

### Branch, PR e changelog (obbligatorio per tutti gli agenti)

`main` è il gioco pubblicato; `develop` raccoglie le novità. **Niente push diretti su `main`.**

**Novità e correzioni sono sempre separate (obbligatorio).** Ogni riga va sotto `--feature` (cosa che prima non c’era) oppure `--fix` (cosa che c’era già e non andava). Vale per `CHANGELOG-next.json` (`{"features": [], "fixes": []}`), per `CHANGELOG.json` dalla 0.1.0 in poi, per il menu del gioco e per le release; lo strumento e il controllo rifiutano una lista unica.

**Le novità si scrivono dalla più grossa alla più piccola (obbligatorio).** In `features` viene prima ciò che per chi gioca pesa di più (un luogo o un sistema nuovo), poi il resto a scendere, fino ai dettagli. `--next` aggiunge in fondo: dopo averlo usato si sposta la riga al suo posto in `CHANGELOG-next.json`, e prima di `--release` si ricontrolla l’ordine di tutta la lista.

**Niente spoiler delle missioni nel changelog che si vede nel gioco (obbligatorio).** Il changelog del gioco compare da solo all’apertura dopo un aggiornamento, quindi non deve rivelare niente delle missioni: per una missione nuova o corretta si scrive al massimo «Aggiunta missione <titolo>» oppure «Corretta missione <titolo>», senza trama, obiettivi, personaggi, luoghi, dialoghi, scelte o finali. I dettagli precisi vanno solo nel changelog del sito, dove chi vuole può leggerli.

**1. Ogni lavoro → PR verso `develop`.** Si parte da `develop` in un branch proprio e si aggiungono le righe del changelog (in italiano, per chi gioca):

```sh
git fetch && git switch -c nome-lavoro origin/develop
# ... modifiche e test ...
node tools/changelog.mjs --next --feature "cosa c’è di nuovo" --fix "cosa è stato corretto"    # va in CHANGELOG-next.json
git add -A && git commit -m "..." && git push -u origin nome-lavoro
gh pr create --base develop
```

**2. Ogni PR da `develop` verso `main` → changelog complessivo.** Prima di aprirla si controlla tutto ciò che `develop` porta in `main` (`git log origin/main..origin/develop`, più `CHANGELOG-next.json`) e si scrive la nuova versione, che lo riassume tutto:

```sh
git switch develop && git pull
node tools/changelog.mjs --release                 # nuova versione con tutte le righe di CHANGELOG-next.json, che si svuota
#  oppure, per riscriverle o aggiungere ciò che manca:  node tools/changelog.mjs --release --feature "riga" ... --fix "riga" ...
git add -A && git commit -m "Versione X.Y.Z" && git push
gh pr create --base main --head develop
```

**Titolo obbligatorio.** Ogni release dalla 0.4.3 ha un titolo di 2–4 parole che dice a cosa serve, senza spoiler di missioni: `--release` prende il `title` del piano (`piani/release/<versione>.json`) oppure `--title "…"`, e senza rifiuta. Compare in `CHANGELOG.json`, nel menu del gioco, in `ROADMAP.md` e nella release GitHub; va messo anche nel titolo della PR `develop` → `main`.

Quando la versione arriva in `main`, la GitHub Action `release` crea da sola il tag `vX.Y.Z` e la release con lo stesso testo: non si fanno a mano.

**Numerazione (obbligatoria): [Semantic Versioning](https://semver.org/lang/it/), `MAJOR.MINOR.PATCH`.** Si sceglie guardando tutto ciò che la versione porta in `main`:

- **PATCH** (`0.1.1` → `0.1.2`): correzioni e piccole aggiunte. È il default di `--release`.
- **MINOR** (`0.1.2` → `0.2.0`): un blocco grosso di novità (`--release --minor`).
- **MAJOR** (`0.x` → `1.0.0`): il lancio vero o una svolta incompatibile (`--release --major`); lo decide solo il proprietario.
- **Quarto numero** (`0.4.0` → `0.4.0.1`): solo per una pubblicazione intermedia chiesta dal proprietario (`--release --version 0.4.0.1`); la release successiva torna a tre numeri (`0.4.1`).

Il menu del gioco mostra `CHANGELOG.json`.

**Controlli.** In un clone nuovo: `git config core.hooksPath .githooks`. L'hook e la GitHub Action `changelog` bloccano o segnalano: verso `develop` senza righe nuove; verso `main` senza una versione nuova o con righe ancora in `CHANGELOG-next.json`.

**Ricontrollo di `develop` (obbligatorio).** A ogni push su `develop` (push diretto o merge di una PR) il ramo `develop` va ricontrollato: fare `git fetch`, verificare che il commit/modifica sia effettivamente su `origin/develop`, che `CHANGELOG-next.json` e `TODO.md` siano coerenti e aggiornati, che non siano state sovrascritte modifiche altrui e che non ci siano conflitti o errori di merge. Solo dopo questo controllo il lavoro si considera concluso.

### Misura delle prestazioni (obbligatoria verso `main`, dalla 0.4.4)

Dopo `--release` e il commit, **prima della PR verso `main`**: `node tools/release-perf.mjs measure <versione>` sul Mac dell'autore (circa 13 minuti, Mac fermo: avvisarlo), poi commit di `PRESTAZIONI.md` e `piani/perf/release/`. La PR non passa se manca la misura, se codice, dati, texture, suoni, modelli o script delle scene sono diversi da quelli misurati o se una scena è più lenta di oltre il 10% della versione prima. Documentazione, crediti e testi dei dialoghi sono esclusi dall'impronta; le misure 0.4.4–0.4.6 sono verificate anche tramite il commit originale. L'eccezione la decide solo l'autore: `node tools/release-perf.mjs accept <versione> "motivo"`.

### Piano delle release future (release-plan)

- **File:** `piani/release/*.json` è il piano machine-readable delle release; **`ROADMAP.md`** è generato con `node tools/release-plan.mjs render` e non si modifica a mano. La release **in corso (0.4.3)** ha il suo piano in `piani/release/0.4.3.json` per le voci ancora aperte o aggiunte in corsa (es. Spec Kit); le righe già in `CHANGELOG-next.json` restano lì e `prepare 0.4.3` le unisce. Dettagli e priorità di ogni release restano anche in `TODO.md`.
- **Stato al 29/12 (leggi sempre `ROADMAP.md` e `TODO.md` per l'aggiornato):**
  - **0.4.3, in corso su `develop`**: PR #143/#144/#142 + merge `opt/crowd-lod`, `wip/split-density`, `fix/stability-candidate`; da pubblicare solo dopo verifica dal vivo (distruttibilità e 14 problemi aperti, salto dopo i razzi, crateri, crowd LOD A/B, split-density), test completi e changelog/versione. Nel piano 0.4.3 sono tracciate le voci bloccanti ancora aperte, tra cui `dev-speckit-skills` (Spec Kit per i task più difficili). Dettagli in `TODO.md` in cima.
  - **0.4.4 — Città più fluida** (deciso il 30/12, viene prima della 0.5.0): ottimizzazione per i 60 fps a 1080 e misura delle prestazioni a ogni release; la 0.4.3 è pubblicata.
  - **0.5.0 — Fondamenta visive** (pianificata, tutte bloccanti `todo`): `vehicles-models-lod` (più veicoli e LOD compressi dai modelli veri), `gfx-lighting` (illuminazione dinamica completa), `gfx-reflections-rain` (riflessi, superfici bagnate, pioggia), `gfx-postproduction` (post-produzione cinematografica completa). Ordine consigliato: veicoli/LOD → illuminazione → riflessi/pioggia → post-produzione.
  - **0.5.1 — Meno scatti** (deciso il 30/12, dopo la grafica): stanze generate sui portici, scatti negli interni e le cinque voci di ottimizzazione. Scavalcamento e dislivelli sono passati in 0.6.0.
  - **0.6.0 — Città più ricca**: asset autoriali/procedurali, densità e varietà, auto leggere/LOD, marciapiedi e parcheggi, fori/vetro, audio città, benzinai (viali + via Riva Reno), alcuni musicisti/eventi, vegetazione/vento.
  - **0.7.0 — Esperienza condivisibile**: salvataggi completi e test, caricamento/identità UI, browser/touch, Steam Deck/controller, licenza/nome/presentazione, ambiente develop/avvio, mani e protagonista in prima persona, onboarding.
  - **0.8.0 — Preparazione storia**: Viale Angelo Masini, cartelli del sottopasso, percorsi missioni con mezzi, cast/uffici/oggetti, dialoghi/testi dell'autore, dormire a casa in via Belmeloro.
  - **0.9.0 — Release candidate**: freeze e stabilizzazione, beta pubblica, changelog senza spoiler, test/CI, licenza/crediti/sito HTTPS, glitch visibili, audit finale prestazioni/memoria.
  - **1.0.0 — Traguardo 1.0**: gate finale, Prologo, seconda missione, Pizza Mafia 1–6 e secondaria Silvia; la missione 7 (La polizia ringrazia) e il finale restano in `post-1.0` con polizia e questura, per scelta dell'autore. Si arriva solo dopo le release precedenti.
  - **post-1.0 — con la community** (`blocking: false`): personaggi/animazioni, interni, contributi comunità, missione 7/finale, altre questline, RideBolo, giornali, rosa armi, extra, altri luoghi, launcher Electron, refactoring motore (solo su richiesta). Non sono dipendenze per la 1.0.0.
- **Skill `/release-plan`** (`.claude/skills/release-plan/SKILL.md` + comando `.opencode/commands/release-plan.md`): l'agente, su richiesta dell'autore, aggiunge voci (`add`), le segna finite (`done` con la riga changelog), le sposta alla release dopo (`move`, mai cancellarle), prepara una release (`prepare <versione>`, che unisce `CHANGELOG-next.json` alle righe delle voci `done`, scrive `CHANGELOG.json` e marca il piano `released`) e controlla (`check`). `node tools/release-plan.mjs --help` elenca i comandi; `node test/release-plan.mjs` prova il tool.
- **Skill `/todo`** (`.claude/skills/todo/SKILL.md`): scrive i dettagli tecnici in `TODO.md`; se la richiesta appartiene a una release pianificata, collega la voce al piano con `/release-plan` senza duplicare i dettagli nel JSON. **L'autore non usa il terminale:** parla in italiano con `/todo ...` e `/release-plan ...`; i comandi li esegue l'agente, che aggiorna file e `ROADMAP.md` e riferisce il risultato.
- **Regole:** una voce `done` deve essere già unita in `develop` e verificata e deve avere il campo `changelog` (riga per chi gioca, in italiano, senza spoiler di missioni); i piani già `released` non si modificano; una voce non si cancella mai, si sposta con `move <id> <versione> --reason "..."` (resta visibile nel diff e nella release dopo); le voci `post-1.0` non bloccano le release normali.
- **Controlli automatici:** `.githooks/pre-push` e la GitHub Action `.github/workflows/release-plan.yml` eseguono `node tools/release-plan.mjs --check <base> <head> develop|main`; su GitHub i branch `develop` e `main` hanno protezione con check obbligatori `release-plan`, `check` e `game-tests` (strict). Il nuovo controllo (`.github/workflows/game-tests.yml`) esegue `node tools/test-offline.mjs`: sintassi dei moduli del gioco e suite offline, da eseguire anche in locale. Il bypass dell'amministratore rimane disponibile per scelta dell'autore. In un clone nuovo serve `git config core.hooksPath .githooks`. Su `develop` vengono rifiutati piani rilasciati modificati, voci sparite senza spostamento e `ROADMAP.md` non aggiornato; su `main` una release >= 0.4.3 senza piano `released`, con voci bloccanti aperte, righe changelog mancanti o piani precedenti non rilasciati/annullati. Se un push su `develop` tocca solo piano/TODO/documentazione, il hook del changelog richiede comunque una riga nuova in `CHANGELOG-next.json` (es. `--fix "Aggiornato il piano delle release"`).

### Debug: scatola nera e telemetria (da usare prima di indovinare)

Tre fonti diverse; si sceglie in base al bug:

| Problema | Strumento |
|---|---|
| muri invisibili o attraversabili, fori, oggetti sbagliati, errori visti giocando | scatola nera (tasto **U**) |
| scatti, fps bassi, memoria, draw call | telemetria (`ctx.perf`) |
| file mancanti o non aggiornati, richieste fallite o lente, ricarica che non avviene | log del server (`-v`, `-vv`, `-vvv`) |

#### 1. Scatola nera (`lib/blackbox.js`)

Attiva da sola sul server locale (`127.0.0.1` o `localhost`) e sulle copie di prova online (lì il rapporto viene sempre scaricato); mai nel gioco pubblicato. L’autore è sul posto del bug e preme **U**; compare un avviso con dove è finito il rapporto e il numero di discordanze. Con il server avviato con `-v` va in `reports/<data-ora>/` (`report.json` e `shot.jpg`, ignorati da git); altrimenti viene scaricato come `bug-bologna-<n>.json` (di solito in `~/Downloads`, foto dentro il JSON). Per leggere l’ultimo: `ls -t reports | head -1`.

Campi di `report.json`:

- `quando`, `indirizzo` (percorso e parametri, es. `?zona=`), `ramo`.
- `giocatore`: `x`, `z`, `pavimento`, `salto`, `direzione` (gradi, 0 nord, 90 est), `inclinazione`.
- `modo` (`walk`, `fly`…), `guida` (veicolo o stanza che muove il giocatore), `sotto` (sotto il piano strada), `interno`.
- `attorno`: entro 6 m, 36 direzioni a 0,35, 1,1 e 1,7 m: numero di `muri`, `pali` e `triangoli` guardati e le `discordanze`. Ognuna ha `tipo` («solido ma non disegnato» o «disegnato ma attraversabile»), `direzione`, `altezza`, `solidoA` e `disegnatoA` (metri), `disegnato` (nome della mesh o del materiale) e `solido`: per un muro estremi `a`/`b`, altezze `da`/`a_`, `superficie` (se viene dai fori), `tipo` del muro e `casa`; per un palo posizione, `raggio`, `albero`.
- `fori`: contatori dei fori (`ctx.breach.stats`); `registro`: contatori del registro dei danni (commit riusciti, doppi, scaduti, falliti, invalidati).
- `eventi`: ultimi 200, con i secondi dall’avvio: tutti gli eventi del bus (urti, incidenti, vetri, oggetti spostati, rotti o caduti, appigli persi, persone colpite, clacson…; lo stesso nome al massimo ogni 0,1 s) più `foro-luogo`, `sfondamento-luogo` e `danno-muro` (posizione, superficie, fonte, `applicato`, `motivo` del rifiuto).
- `errori`: ultimi 40 tra `console.error`, `console.warn`, eccezioni e promesse rifiutate (ci finiscono anche avvisi innocui).
- `screenshot` / `shot.jpg`: ciò che vedeva il giocatore, largo al massimo 1280 px.

In console o con `tools/vivo.mjs`: `bologna.blackbox.report()` (scrive il rapporto), `.around()` (solo il confronto solido/disegnato, senza scrivere), `.events`, `.errors`.

**Limiti:** registra solo dal caricamento in poi (non gli errori di avvio); il confronto guarda entro 6 m, non vede pixel scartati dagli shader né veicoli e persone animate. Vetri e ringhiere possono dare falsi allarmi: una discordanza è un indizio, si riproduce nel gioco prima di correggere. Foto e JSON restano sul computer: non vanno nel repo né in servizi esterni.

#### 2. Telemetria delle prestazioni (`lib/perf-recorder.js`)

Si attiva in `/play/debug/` o aggiungendo `?trace`; nel gioco normale non registra nulla. Guida completa: `piani/telemetria.md`.

- **A ogni frame:** tempo e fps, draw call, triangoli, geometrie, texture, programmi shader, heap JS; posizione, direzione, quota; ora, qualità, densità, modalità, veicolo, interno, pioggia/neve/bagnato; persone, veicoli, incendi; ms di CPU di ogni layer. Ultimi 16.384 frame, più gli aggregati per secondo di tutta la sessione.
- **Scatti:** il momento, la via, i layer più costosi e gli eventi nel secondo prima e dopo. Gli errori dei layer con fase, posizione e superficie.
- **Comandi:** `bologna.perf.mark('prima')`, `.live`, `.spikes`, `.summary()`, `.export()`, `.download()`; `start()`, `stop()`, `clear()`.
- **Rapporto:** `node tools/perf-report.mjs <file.json> [--top N] [--slow N] [--json]`: fps medio, p95, p99 e 1% low, frame sopra 22 e 33 ms, classifica dei layer, scatti per causa, via e contesto, frame più lenti.
- **Tempo della scheda grafica:** colonna `gpu` in ms (`lib/gpu-timer.js`), dove il browser lo consente; arriva con qualche frame di ritardo, gli ultimi restano vuoti. Sulle GPU Apple può superare la durata del frame (i lavori si sovrappongono): serve per confrontare scene e impostazioni, non come percentuale di carico.
- **Non misura** pause del GC o compilazione shader: per quelli Chrome DevTools Performance (i `mark` compaiono come `game:*`). Il verdetto resta `tools/perf.mjs`.

#### 3. Log del server (`tools/serve.py`)

Su stderr, con ora e secondi dall’avvio; `2> server.log` per salvarli. Senza opzioni è muto.

- `-v`: cartella, ramo, commit e porta; per richiesta metodo, percorso, stato, byte, durata, con `ERRORE` (≥ 400) e `LENTA` (oltre 500 ms); rapporti di bug salvati; errori del server; riepilogo con Ctrl+C (richieste, byte, errori, lente, stati). `/__dev` e `/__texts` solo quando cambiano.
- `-vv`: anche file sul disco con peso e data, header principali di richiesta e risposta, tutte le `/__dev` e `/__texts`, cambiamenti della copia servita, statistiche ogni 30 secondi.
- `-vvv`: anche tutti gli header, apertura e chiusura delle connessioni col thread, tracce complete degli errori.

Vede solo le richieste, non ciò che succede nel gioco. Se dice «Port is busy» c’è già un server acceso e quello nuovo non parte. Prova: `node test/serve-log.mjs`.

### Provare in fretta (mentre si lavora)

- **Browser sempre aperto:** `node tools/vivo.mjs [--zona stazione] [--shot foto.jpg] 'return bologna.player'` (o un file `.js`, corpo di una funzione async con `b` e `sleep`). Il gioco si carica una volta; i comandi dopo rispondono in mezzo secondo; se il codice cambia si ricarica da sé. Ognuno il suo, per copia del progetto; a fine lavoro `node tools/vivo.mjs stop`.
- **Solo la zona** (`?zona=stazione`, voci in `main.js` → `ZONES`): niente vista lontana né luoghi altrui, giocatore già sul posto. Carica in circa 10 s invece di 24. Per una zona nuova si aggiunge una voce.
- **Senza browser:** `node test/piani.mjs` (10 s): scale percorribili e piani raggiungibili sotto terra. Non vede ciò che è disegnato.
- **Prima di consegnare** restano obbligatori `node test/run.mjs` (gioco intero) e guardare le immagini.

## 4. Regole del progetto

- **Interfaccia:** prima di modificarla, leggi e rispetta [DESIGN.md](DESIGN.md).
- **Skill del progetto:** stanno tutte in `.claude/skills/` (`decora-via`, `ricreare-interni`, `auto-veicoli`, `graffiti`, `crea-arma`, `questline`, `todo`, `release-plan`, `ottimizza`, `speckit-*`): valgono per ogni agente, si leggono prima del lavoro che coprono.
- **Dialoghi delle missioni:** si scrivono nel Markdown della missione (`lib/story/testi/`, blocchi `## Dialogo: <id>`) con la sintassi definita in **`DIALOGHI.md`** nella radice: battute `personaggio: testo` in ordine di file, scelte Markdown con i rami indentati (i rami si ricongiungono togliendo il rientro), `[fine]`/`[stop]`, `[se ...]`/`[set ...]`, `tu: testo` per il giocatore. L’inquadratura cambia da sola quando cambia il personaggio. Le battute le scrive sempre l’autore (skill `questline`); sul server locale il file viene riletto in tempo reale, senza ricaricare la pagina.
- **Ricreare una via:** si segue la skill `.claude/skills/decora-via/SKILL.md`: prima il piano in `piani/`, approvato dall'utente, poi il codice.
- **Tutto come la strada (principio dell'utente):** in ogni interno, esistente o futuro, si corre e si salta come fuori, e props e arredi sono fisici: se ci vai addosso veloce si muovono. Niente finti oggetti statici intoccabili né muri invisibili. Si usa `lib/indoor.js` (vedi `CONTRACT.md`, “Everything is like the street”).
- **Tutto si rompe, ovunque, con la stessa fisica (principio dell'utente):** ogni oggetto di ogni luogo del mondo, esistente o futuro, fuori, dentro e sottoterra, è il più possibile distruttibile, senza bug (niente pezzi sospesi, muri invisibili o cadute nel vuoto). Si usano i sistemi comuni, mai una fisica scritta per un luogo solo: `registerProp` e `carveProps` (`lib/indoor.js`), arredi di strada (`layers/streetlife.js`), vetri (`lib/panes.js`), sfondamenti (`lib/breach.js`). Resta intatto solo ciò che regge altro: non esistono zone protette, anche i memoriali si rompono come il resto.
- **Aggiungere un luogo: si rompe da sé.** Ciò che un layer o un file `lib/places-*.js` disegna si rompe dove è colpito (`lib/breach-curated.js`), senza registrare niente: dietro il foro c'è muro spesso e buio. Non si aggiungono stanze generate dentro un luogo fatto a mano. Da fare solo se: il luogo ha un interno vero che si deve vedere dal foro (`ctx.handMade.push((x, z, y) => ...)`); il layer contiene persone, veicoli o oggetti in mano (voce con il motivo in `EXEMPT`); il layer veste soltanto case della mappa, come insegne e vetrine (`DRESSING`). Geometrie con più materiali trasparenti o `ShaderMaterial` non vengono tagliate; una mesh sotto i 2 m di lato è un oggetto, non un muro. Un luogo nuovo passa `node test/breach-curated.mjs`.
- **Crediti obbligatori:** ogni modello, suono, texture, animazione o libreria che entra nel repo va documentato nello stesso commit, con autore, fonte (URL), licenza e modifiche fatte: in `CREDITS.md` (suoni anche in `sounds/CREDITS.txt`, modelli in `models/CREDITS.txt`), nel pannello Crediti del gioco (`layers/controls.js`) se la licenza chiede l'attribuzione, e il file di licenza in `vendor/` per le librerie. Solo licenze che permettono la redistribuzione (CC0, CC BY, MIT, Apache, pubblico dominio); se la licenza non è chiara, non si usa.
- **Nessuna dipendenza esterna**: solo Three.js in `vendor/`, librerie locali e campioni in `sounds/`; niente CDN o asset remoti a runtime. Unica eccezione, voluta dal proprietario: i meme dell'app «Scroll», che stanno nel suo repo `italypilled-memes` (GitHub Pages) e si caricano solo aprendo l'app; e le radio di `lib/radio-stations.js` (app «Radio» e autoradio: quelle di Bologna più Onda Rossa, Onda d’Urto e Sherwood), ascoltate dai loro server solo mentre suonano; e i loghi di quelle radio, che non stanno nel repo: si caricano dal sito di ciascuna solo aprendo la ruota delle radio, con una targhetta nostra se non arrivano. Il logo di Radio Città Fujiko viene da Wikimedia Commons.
- **Insegne e cartelli** (regola dell'utente, 26/12/2026): mai testo piatto su fondo piatto; ogni insegna ha carattere, colori, fondo, cornice e disegni propri, copiati dallo stile vero (poi nome storpiato). Vedi `.claude/skills/decora-via/SKILL.md` e `lib/quadrilatero-sign.js`.
- **Grafica procedurale** e di qualità: niente modellini rozzi/sbrigativi; l'utente rifiuta i modelli brutti. Per arredi e oggetti si cercano prima modelli pubblici gratuiti con licenza adatta; si fanno da zero solo se non ce n’è di buoni. I monumenti devono stare sui footprint OSM reali e non duplicare edifici generici.
- **Layer opzionali:** ogni layer in `layers/` esporta `async add(ctx)` e può restituire `update(dt, now)`; se un layer “vivo” fallisce, la mappa deve continuare a funzionare. Usa `ctx.x?.y`.
- **Terreno:** i layer lavorano in coordinate piatte (`y` = altezza dal suolo locale); `lib/terrain.js` alza gli shader. Materiali camera-attached/particelle: `material.userData.noTerrain = true`.
- **Coordinate:** metri da Piazza Maggiore (44.4938, 11.3430); `x` est, `z` sud, `y` su; `yaw 0` guarda a nord.
- **Firefox/Zen:** mai usare il pointer lock (blocca il mouse a livello di sistema); `Esc` deve sempre liberare il mouse/chiudere i pannelli.

### Salvataggi e progressi

- **Automatico nel browser:** i progressi delle missioni (stato, obiettivi, scelte, armi, note, messaggi e risposte in attesa) stanno in `localStorage` sotto `bologna-missioni` (più il portafoglio `bologna-portafoglio` e l'inventario del tabacco); le chiavi usano `saveKey` (`lib/game-mode.js`), quindi Storia, Gioco Libero e Debug hanno salvataggi separati. Il salvataggio delle missioni esiste dove ci sono le missioni (Storia, Debug e la modalità `prova` locale).
- **Dopo ogni missione completata si salva in automatico, sempre:** `layers/missions.js` ascolta l'evento `mission` di tipo `done` del motore e chiama `lib/autosave.js`: in alto al centro compare «Salvataggio automatico: in corso...», si scrive il salvataggio (`save.write()` e lo stato del portafoglio/inventario), poi «Salvataggio automatico: completato». La prima volta che salva, `ctx.tutorial.show` apre il riquadro bloccante che spiega come funzionano i salvataggi (come quello della radio, una volta per modalità). Una missione nuova non deve salvarsi per conto suo: passa dal motore (`lib/missions.js`), che emette già l'evento.
- **Salvataggio veloce e salvataggi manuali = file:** dal menu Esc, «Salvataggio veloce» scrive subito i progressi nel browser (`localStorage`) mostrando l’avviso «Salvataggio veloce: in corso...» → «Salvataggio veloce: completato», senza aprire file. «Esporta salvataggio» scarica invece un file JSON (`toFile` in `lib/mission-save.js`, include missioni e portafoglio); «Importa salvataggio» lo rilegge con `fromFile` (controllo campi e versione) e chiede conferma prima di sostituire i progressi; «Azzera» ricomincia da capo. Il gioco non scrive file da solo: i file sono solo quelli esportati a mano.
- **Test utente:** l'utente parla italiano, è sintetico e vuole implementazioni funzionanti, verificate e già sincronizzate su main; indica sempre cosa testare e dove (`http://127.0.0.1:8017/`, Cmd+Shift+R).
- **Crediti obbligatori:** mantieni `© OpenStreetMap contributors` (ODbL) e i crediti DTM (CC BY 4.0) nei Crediti del menu (non sullo schermo di gioco: l'angolo in basso a destra è delle notifiche, `lib/notify.js`) e `sounds/CREDITS.txt`.
- **Prestazioni:** rispetta i budget in `CONTRACT.md` (instancing, geometrie unite, niente allocazioni per frame, nessun ridisegno ombre dell'intera città per frame).
- **Rigenerazione dati:** segui `README.md` (build-city → build-props → build-transit → build-roadgraph → build-crowd → terrain → patch). Dopo ogni rebuild esegui le patch idempotenti (`patch-montagnola`, `patch-scaravilli`, `patch-cuore`, `patch-galliera`, `patch-portici`, `patch-vie`, `patch-lanterns`).

- **Dislivelli (obbligatorio, ogni volta che c'è una scala, una rampa, una trincea, un sottopassaggio, un piano sopra o sotto):** `geo.floor(x, z)` è il pavimento della **strada**; `geo.floor(x, z, y)` è quello di chi sta all'altezza `y` (metri sul suolo locale). Tutto ciò che sta sotto il piano stradale, o lo taglia, si dichiara con `geo.addStorey` (vedi `CONTRACT.md`, «Levels»: stazione in `lib/binari-storey.js`, cinema in `layers/modernissimo.js`). Regole:
  - chi chiede un pavimento, un muro o «cosa colpisco» passa **l'altezza del punto**, mai lo stato della telecamera (`ctx.deep` serve solo a disegnare);
  - un effetto (scoppio, urto, pugno, sangue, fuoco) non passa da un piano all'altro: `otherLevel` in `lib/geo.js`, o il confronto delle altezze;
  - `node test/piani.mjs` prova `geo.floor(x, z, y)`; `node test/run.mjs` prova razzi, scoppi, oggetti, persone e treni sui loro piani: un sotterraneo nuovo si aggiunge a queste prove.
  Si controlla sempre, camminando e non solo caricando:
  - saltare dentro ogni apertura dal lato profondo e dai parapetti: si deve cadere giù (`storey.fall`, come `layers/binari.js`);
  - salire e scendere guardando in su e in giù: niente lastre, buchi neri o pezzi di città che mancano;
  - ogni funzione passata a `geo.addSurface` risponde sempre un numero (0 fuori dalla sua zona);
  - su ogni piano: un razzo deve volare e colpire cose e persone di quel piano, non quelle sopra; la mappa (M) si apre e si richiude;
  - i piedi stanno sul pavimento disegnato (né dentro né sospesi), veicoli compresi;
  - **in spalla:** su ogni scala e piano si prende una persona, si cammina nei due sensi, la si posa e la si lancia: nessuno stato deve lasciare il giocatore fermo o con le mani occupate. Una stanza che muove il giocatore con pavimenti suoi (`driver.kind: 'walk'`) li dichiara in `driver.floors()` (vedi `CONTRACT.md`); le persone non sono veicoli: ogni collisione con `ctx.movers` sotto terra esclude `kind === 'ped'`;
  - **da sotto si vede sopra:** dai piedi di ogni uscita all'aperto (in prima e terza persona) non ci devono essere buchi bianchi o neri né cose che compaiono salendo. Per la stazione la scala va in `P.STAIRS` con `surf` o `street` (`seesUp` in `lib/binari-plan.js` fa il resto); `node test/run.mjs` e `node test/piani.mjs` provano tutte le scale.

### Per non introdurre bug nuovi (dalla distruttibilità, 29/12)

- **Una sola fonte per ciò che si vede e ciò che è solido:** disegno e collisione derivano dagli stessi dati (dettagli in `CONTRACT.md`).
- **Si corregge la regola, non il caso:** di ogni bug ci si chiede dove altro può succedere e si chiude nel punto comune.
- **Le cose nuove funzionano da sole:** un luogo aggiunto domani eredita distruzione e collisioni senza registrazioni a mano; le eccezioni si dichiarano.
- **Ciò che si genera in automatico sa cosa c'è già:** niente stanze o pareti inventate dentro i luoghi fatti a mano o nell'aria dei portici.
- **Niente resta sospeso:** ciò che perde l'appoggio o è troppo sottile cade.
- **Vale da ogni lato e a ogni distanza:** dentro e fuori, vicino e lontano, di sbieco, su ogni piano.
- **Un test verde non basta:** si prova anche nel gioco vero, sui casi difficili (colpi ripetuti, portici, edifici curati).
- **Le prestazioni si contano subito:** ciò che si aggiunge a ogni scoppio si accumula.
- **I lavori grossi si consegnano a pezzi piccoli**, così si capisce quale ha rotto cosa.

### Spec Kit e ruoli degli agenti

- **Flusso Spec Kit** (`/speckit-specify` → `-plan` → `-tasks` → `-implement`): solo per refactor, sistemi nuovi e lavori su più moduli; il resto passa da `TODO.md`. Specifica e piano li approva l'autore prima del codice. Principi in `.specify/memory/constitution.md`.
- **Prima di ogni task, anche piccolo:** valutare quali modelli usare, come dividere il lavoro e quale workflow seguire (diretto o Spec Kit), e dirlo prima di cominciare.
- **Mai roba generata da IA tra gli asset:** niente modelli 3D, veicoli, musica o suoni generati da IA. Si preferisce sempre un autore umano: si cercano modelli, suoni o progetti con licenza che permette il riuso prima di farne di nuovi.
- **Chi fa cosa:** Claude per i lavori complicati, le cose 3D e la creazione di luoghi (con la skill adatta); GPT Astra come revisore e per le analisi profonde; DeepSeek su OpenCode (consigliato) come esecutore di task semplici, o lunghi ma ben definiti, anche divisi tra subagent.

## 5. Cosa non fare

- Non rubare il lavoro riservato alla sessione principale di Claude (in particolare *Scaravilli di notte*).
- Non fare *Scaravilli di notte* da altri agenti salvo richiesta esplicita.
- Non cancellare file di altri agenti/utenti senza averli ispezionati; non usare `rsync --delete` verso main.
- Non lasciare la console con errori/warning nuovi, non lasciare TODO non aggiornato, non lasciare modifiche solo in stage senza dirlo all'utente.

## 6. Stato tecnico da conoscere

- Densità veicoli/persone: `lib/density.js`, menu in `layers/controls.js` (4 livelli, minimi garantiti attorno al giocatore).
- Ciclo giorno/notte: `layers/sky.js`, 10 minuti di giorno + 10 di notte (`DAY_SECONDS = NIGHT_SECONDS = 600`).
- Rompibili: semafori (`lib/signals.js`), lampioni (`layers/effects.js`), fermate/pensiline/totem/pali filobus (`lib/transit-fixed.js`), cartelli con nomi di vie (`layers/signs.js`); collisione auto in `lib/driving.js` (`post.pole`, `post.lamp`, `post.stopHit`, `post.wireHit`, `post.signHit`).
- Niente pop visibile: `lib/vehicles-ai.js` (`seen`, regole di despawn/spawn) e `layers/people.js` (fade invece di drop a vista).
- UI: legenda comandi rapidi in alto a destra (`#quickhelp` in `layers/controls.js`), niente barra strumenti in basso; menu con Esc.

## 7. Quando si aggiunge una funzione o un luogo: cose da ricordare

### Lista rapida per un luogo nuovo

- Fedele alla realtà: verificare com'è davvero prima di inventare dettagli o cambiare colori di una zona.
- Ha la sua voce sulla mappa / nei punti d'interesse, nella categoria giusta.
- Tutto interagibile e fisico, anche dentro (si corre e si salta come in strada), ingressi e gradini secondo `CONTRACT.md`.
- Veicoli nuovi: parti che si aprono e si staccano (skill `.claude/skills/auto-veicoli`).
- `TODO.md`, righe di changelog, crediti degli asset, `node test/run.mjs`.
- Rispettare la lista prestazioni qui sotto e i budget di `CONTRACT.md`.

### Prestazioni (lezioni misurate su MacBook Air M4, «Elevata»)

L'obiettivo è 45–60 fps e **non è ancora raggiunto**: in Piazza Maggiore un frame costa oltre 30 ms. Con la pioggia pesa la scheda grafica (costo di ogni pixel); in Piazza Maggiore e Verdi, tolti i `discard`, il limite è diventato la CPU: **ogni disegno in più conta** (circa 1.700 per frame).

**Disegno**
- Evitare superfici trasparenti grandi e passaggi a schermo intero nuovi.
- **Non usare `frustumCulled = false`** se non è indispensabile (vertici spostati dallo shader fuori dal loro ingombro). Le geometrie a quota fissa usano `aGround`, di cui il controllo di visibilità tiene conto. Con `InstancedMesh`, ricalcolare `boundingSphere` quando le istanze si spostano.
- Istanze e geometrie unite **per zona**, non un blocco unico grande come la città: altrimenti non si può scartare ciò che è fuori vista.
- Gli oggetti opachi si disegnano dal più vicino al più lontano (`main.js`): l'ordine di creazione non decide chi copre chi. Per superfici sovrapposte usare `renderOrder` o un piccolo distacco.
- LOD o niente disegno per i dettagli lontani.

**Luci, ombre, shader**
- Niente nuove luci che proiettano ombre: ogni luce costa su ogni pixel, anche se è nera.
- **`discard` negli shader della città costa molto** sulle GPU Apple: la scheda non può più saltare ciò che è nascosto. I test dei muri sfondati e dei crateri si compilano solo quando ce n'è uno (`lib/breach-switch.js`, fino a un quarto di frame ciascuno). Non aggiungerne altri nei materiali che coprono molto schermo.
- Condividere i materiali; `customProgramCacheKey` per quelli modificati; non accendere e spegnere `defines` durante il gioco (ogni variante è uno shader da compilare, e sono già oltre 200).

**Texture e memoria**
- Quasi tutta la memoria delle texture (circa 750 MB al massimo) viene da **canvas disegnati dal gioco**, non da file.
- Dimensione pari a ciò che si vede: 512 di norma, 2048 solo se serve davvero da vicino. Scritte e insegne piccole in un atlante comune.
- Le texture non usate per una ventina di secondi vengono tolte dalla scheda grafica (`lib/tex-release.js`) e ricaricate da sole: **non svuotare né rimpicciolire il canvas dopo il caricamento**. Per un locale nuovo, meglio disegnarle quando il giocatore si avvicina, non all'avvio.

**CPU**
- Nessuna allocazione per frame: niente `const [a, b] = f()` o funzioni interne che catturano numeri che cambiano, nei cicli caldi.
- Oggetti fermi: `matrixAutoUpdate = false`.

**Come misurare**
- `node tools/perf.mjs <etichetta>`: finestra vera, Mac fermo, nessun altro carico pesante.
- Il Mac non ha ventola e le misure oscillano: confrontare prima e dopo **nella stessa sessione, alternando più volte**.
- Per cambi che non devono vedersi: stessa scena ferma (`ctx.frozen`) prima e dopo, e confronto pixel per pixel.
- Niente strumentazione temporanea nella copia di lavoro servita su `:8017`.
- Le impostazioni grafiche **non cambiano mai da sole**: una risoluzione automatica, se si farà, è una scelta esplicita del giocatore. Unica eccezione, decisa dall'autore il 30/12: «Guida fluida» è accesa di partenza a ogni qualità, agisce solo mentre si guida e si spegne dalle Impostazioni.
