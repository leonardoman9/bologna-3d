# TODO — Bologna in 3D

Lista delle richieste aperte. Le voci `[x]` sono già pubblicate su `main` (`~/bologna-3d`), quelle `[~]` sono in stage e vanno testate/pubblicate.

È diviso per argomento (`##`); ogni richiesta è un blocco `###` dentro il suo argomento (regola in `AGENTS.md`).

Argomenti: Da fare per prima · Gameplay · Meccaniche (fisica, distruzione, combattimento, armi) · Missioni · Audio e radio · Grafica · Luoghi ed edifici · Veicoli e traffico · Personaggi e animali · Interfaccia e telefono · Prestazioni e motore · Infrastruttura e pubblicazione · Storico e voci miste.

Piano delle release future e changelog target: `ROADMAP.md` e `piani/release/*.json` (0.4.3, 0.5.0, 0.6.0, 1.0.0, post-1.0), gestiti dalla skill `/release-plan`. Per la 0.4.3 il piano traccia le voci ancora aperte; le righe già in `CHANGELOG-next.json` restano lì e `prepare 0.4.3` le unisce.

## Prossima versione 0.4.3 (in preparazione su `develop`)

### Interruttore della distruzione nelle impostazioni (richiesta del 29/12, per la 0.4.3)

**PROSSIMA COSA DA FARE, subito, prima delle priorità top qui sotto.**

- [~] **Poter spegnere la distruttibilità**: una voce «Distruzione: sì/no» nel menu Esc. Spenta, i razzi esplodono lo stesso (fuoco, fumo, spinta, feriti), ma muri, pavimenti, solai, strada, torri ed edifici curati restano interi e non si creano interni.
  - **Proposta, da confermare:** restano accesi gli oggetti piccoli (arredi di strada, vetri, cartelli), che pesano poco.
  - **Cosa fare:** un solo controllo nel punto in cui il danno entra (scoppi, razzi, urti dei veicoli), non sparso nei singoli sistemi; la scelta si ricorda nel browser; vale per i colpi successivi, i buchi già fatti restano fino al ripristino.
  - **File da guardare:** `layers/controls.js` (menu), `layers/breach.js`, `layers/destruction.js`, `lib/craters.js`, `layers/towers.js`.
  - **Criteri di accettazione:** spenta, nessun foro, cratere o crollo e nessun blocco da creazione di interni; persone e veicoli reagiscono come prima; riaccesa, tutto si rompe senza ricaricare; default acceso.

  - **Fatto il 29/12** (specifica in `specs/001-interruttore-distruzione/`): `lib/damage-switch.js`, voce in `layers/controls.js`, controlli in `layers/breach.js`, `towers.js`, `destruction.js`, `colonne.js`, `buildings.js`, `lib/breach-hit.js`, `craters.js`, `breach-curated.js`, `shatter.js`, `binari-damage.js`, `weapon-bazooka.js`, Spenta restano interi anche colonne e balconi; arredi, vetri, cartelli, tende e tubi si rompono. Provato dal proprietario. Restano le misure di prestazioni a Mac libero.

### PRIORITÀ TOP della 0.4.3: cose rimaste dal collaudo della sera del 29/12

- [~] **Si vedeva la strada attraverso un muro intero** (via de' Buttieri): le facciate hanno ora anche la faccia interna, di intonaco scuro, mentre c'è un muro danneggiato (`lib/breach-switch.js`, `lib/facade.js`). Riprodotto e verificato nel browser di prova.
- [ ] **Parete bucata da un lato e intera dall'altro** (via de' Buttieri, secondo caso del 29/12): da una stanza si vede il foro con un muro subito dietro; dall'altra parte la parete è intera. Da riprodurre e da chiarire se ci si passa.
- [~] **Muro disegnato ma attraversabile dentro le case** (29/12): riprodotto con la registrazione di Leonardo (via de' Buttieri) e corretto lì. Un lato disegnato intero e diviso in due tratti di danno ora viene tagliato anche dai fori del tratto accanto (`lib/breach-geometry.js`, `nextStretches`). Da collaudare.
- [~] **In certi palazzi il muro resta disegnato dentro il foro** (29/12): tre cause corrette: una scheda nuova con lo stesso nome ne sovrascriveva un’altra (`lib/breach-store.js`); muri storti di pochi centimetri rispetto alla scheda venivano scartati al taglio; una scheggia non triangolabile annullava tutto il taglio (`lib/breach-geometry.js`). 7 palazzi su 7 puliti con `piani/collaudo/muri-altri-palazzi.js` (nell’ultimo restano 2 punti su 111 sul bordo). Da collaudare.
- [~] **Scoppio a mezz'aria nel portico di Santa Maria dei Servi**: sparando fra le arcate il razzo esplode in aria, dove non c'è niente. **Corretto il 30/12**: dove la collisione non è muratura certa, il colpo si ferma solo su ciò che è disegnato (`lib/breach-hit.js`, `lib/breach-curated.js`, `lib/geo.js`, `test/breach-phantom.mjs`). Da collaudare.
- [~] **Il pavimento dentro i palazzi non si buca**: sparando al pavimento di un interno non si apre il foro che si apre nel resto della mappa. **Corretto il 30/12**: stanze e locali si scavano come la strada (`lib/craters.js`, `lib/weapon-bazooka.js`, `layers/fire.js`, `test/craters.mjs`). Restano fuori gli interni con piani propri (stazione sotterranea, cinema, Salaborsa). Da collaudare.
- [~] **Elettrodomestico sospeso in aria** (via Guerrazzi): dopo aver sparato a un muro, dal lato opposto compare un apparecchio bianco (tipo caldaia o lavatrice) a mezz'aria. **Corretto il 30/12**: era una lavatrice delle stanze generate, rimessa al suo posto sopra il buco (`lib/indoor.js`, `test/breach-float.mjs`). Da collaudare.
- [~] **Gradino di 33 cm sui muri rientrati**: il foro lascia un bordo che a piedi si supera solo saltando (`test/breach-car.mjs` A3). **Corretto il 30/12**: il bordo basso di un foro attraversabile crolla fino a terra (`lib/breach-crumble.js`, `lib/breach-store.js`, `test/breach-step.mjs`). Da collaudare.
- [~] **Prove rosse e prova completa**: `test/breach-portanova.mjs` P1 e P3, riallineate il 01/01. P1 faceva partire un raggio dentro lo spessore del muro (x=0,187, faccia interna x=0,30) e il ripristino parziale tralasciava i fori da onda d'urto; ora 13 raggi obliqui validi e ripristino complessivo. P3 pretendeva una parete intatta dopo l'onda d'urto e misurava stipiti dentro lo spessore dei muri; ora isola il taglio diretto e misura gli stipiti visibili. 5/5 Portanova, 11/11 onda d'urto, 206.206 campioni disegno/solido in `test/breach-ghost.mjs` verdi. Nessuna modifica alla geometria del gioco. Il collaudo completo del 01/01 sulla PR #168 è verde, incluse tutte le 29 scale.
- [~] **Stanze generate dentro le porte delle mura** (30/12, Porta San Felice, ma vale per tutte le porte e i monumenti simili): sfondandole compaiono appartamenti con mobili. Devono restare muratura: si rompono, senza stanze dentro. **Corretto il 30/12**: porte, mura, chiese, torri e tettoie restano muratura (`lib/breach-spaces.js`, `lib/breach-curated.js`, `test/breach-inside.mjs`). Da collaudare.
  - Deciso il 30/12: niente stanze in porte, mura, chiese, torri e tettoie (regola per tipo, nella 0.4.3).
- [ ] **Trovare gli altri monumenti che non devono avere stanze** (deciso il 30/12, subito dopo la regola per tipo): conservare nei dati le etichette OpenStreetMap (monumenti, luoghi di culto, castelli, oratori e simili, `tools/build-city.mjs`), produrre l'elenco degli edifici sospetti con nome, via e tipo e farlo approvare all'autore prima di escluderli. Ciò che sfugge si segnala con il tasto U.
- [~] **Stanze che escono dal palazzo** (30/12, visto a Porta San Felice): pavimenti, pareti e arredi generati sporgono fuori dai muri dell'edificio che dovrebbe contenerli. Niente di generato deve stare fuori dal volume disegnato. **Corretto il 30/12**: le piante con cortili e rientranze si dividono in pezzi distinti (`lib/breach-spaces.js`, `lib/breach-room.js`). Da collaudare.
- [ ] **Corona a punte semitrasparente intorno ad alcuni fori** (30/12): sembra vetro rotto con il centro nero; c'era già prima.
- [~] **Nei locali un razzo toglieva lastre di pavimento lontano dal colpo** (30/12): le facce piatte che proseguono oltre il muro ora restano (`lib/breach-curated.js`, `test/breach-curated.mjs`). Da collaudare.
- [ ] **Testa nel muro** (30/12): il foro di un urto d'auto è alto circa 1,1 m ma si attraversa in piedi, con la visuale che passa dentro il muro. Da decidere: fori più alti o giocatore che si china.
- [ ] **Limiti delle correzioni del 30/12**: il supporto di un arredo è solo il suo centro (un tavolo può restare mezzo sul vuoto); un arredo caduto in un cratere può affondare di circa 24 cm; l'esplosione di un'auto non apre più porte, mura e chiese; nella scansione restano 7 campioni di parete fuori pianta (massimo 31 cm), su contorni degeneri nei dati; sui pendii le stanze seguono il terreno mentre la facciata è in piano (non misurato).
- [ ] **Teletrasporto sul tetto** (da confermare): salendo su qualcosa di rotto a volte si finisce al piano più alto.

Confermati dal proprietario: portico dei Servi, filini sospesi, colonne rotte attraversabili (a suo parere), Palazzo Re Enzo, Sacro Cuore, chiesa dei Servi; muri trapassabili non più visti.

- [ ] **PRIORITÀ ASSOLUTA — Distruttibilità unificata (per Claude o Astra)**: rifare il processo di distruzione con un modello unico (vedi report `unify-arch.md`, `unify-geometry.md`, `unify-runtime.md`, `diag-*.md` sul host `archleo` in `/home/leonardo/bologna-candidate.nk3xC3Gs/reports/`). **Stato:** i fix tattici del branch `fix/stability-candidate` sono stati **uniti in `develop` il 29/12** (merge `89441de`; tip `d550af6`) ma **non sono ancora verificati dal vivo** e restano i problemi aperti elencati sotto. Bug aperti dopo l’unione: (1) il soffitto/pavimento di piastrelle fra piani non si apre sparando da sotto a sopra; (2) i muri ai piani superiori a volte non si rompono, soprattutto sopra varchi già aperti; (3) i muri condivisi tra palazzi normali adiacenti non si rompono ancora in modo affidabile; (4) i palazzi custom (Via Brenta 3, Via Calzolari, ecc.) hanno ancora regressioni/strati esterni visibili e pannelli-lastra; (5) alcuni muri distrutti vengono sostituiti da “segnaposto”/lastre mezze invisibili; (6) restano bordi finestra/serrande sospese e l’interno dei palazzi appare trasparente (visto il cielo) attraverso i fori grandi (es. Via Goito); (7) una sezione rotta blocca le altre; (8) il razzo trapassa il muro esterno ai piani alti; (9) dopo vari razzi il salto smette di funzionare; (10) i crateri a terra compaiono istantaneamente. File principali: `layers/breach.js`, `lib/breach-wall.js`, `lib/breach-room.js`, `lib/weapon-bazooka.js`, `lib/shatter.js`, `lib/geo.js`, `lib/facade.js`, `layers/buildings.js`. Serve una correzione strutturale — dettagli completi, tentativi e lista problemi in «Distruttibilità unificata — stato completo al 29/12» sotto Meccaniche, non altri patch locali; test Node offline e verifica visiva in browser.
- [~] **Stato release e merge del 29/12**: `0.4.2` è pubblicata su `main` (`42b931d`, tag `v0.4.2`). `develop` (dopo i merge del 29/12, HEAD prima di questo commit TODO `10678dd`) contiene **tutto il lavoro di oggi non ancora pubblicato**:
  - PR #143 (`opt/integration`, `7d4e180`) e PR #144 (`fix/shader-freeze`, `5e95829`): prestazioni, densità, shader, telemetria;
  - PR #142 (`quest/taxi-bulgaro`, merge `c7a70d4`): quest del tassista bulgaro;
  - merge `opt/crowd-lod` (`65008f1`, 16 commit): folla leggera/LOD pedoni — **da verificare**;
  - merge `wip/split-density` (`d4c9f68`, commit `b190011`): densità pedoni e traffico separate — **WIP da verificare/decidere**; conflitto in `lib/breach-switch.js` risolto tenendo la versione più recente di `fix/shader-freeze`;
  - merge `fix/stability-candidate` (`89441de`, 43 commit): LOD stabile pedoni/auto, streaming tile, batching `c.far`, minimappa, danno bazooka, detriti/finestre e fix distruzione — **da verificare dal vivo**, molti bug ancora aperti;
  - chiusi come superati (contenuto già presente in forma più recente in develop, merge `-s ours`): `guida-scooter-molotov`, `menu-principale`, `risoluzioni-vere`.
  **Target 0.4.3**: pubblicare tutto questo su `main` dopo verifica browser (una sola sessione/Chrome per volta), test completi (`node test/run.mjs` + offline), aggiornamento `CHANGELOG-next.json`/versione e merge `develop` → `main`. **Non ancora pronto:** i punti aperti della distruttibilità, la verifica della folla LOD, `split-density`, test browser/missioni. Le voci delle versioni vecchie già pubblicate sono `[x]` (0.4.2, 0.4.1, 0.4.0.x); le vecchie richieste non completate sono state marcate `[ ] — Rimandato` nel triage del 29/12.
- [ ] **Prossime cose da fare in ordine di priorità (per domani)**:
  1. **Verifica dal vivo una sessione browser alla volta** dei fix appena uniti in develop: Via Brenta 3 / Via Calzolari / Via Goito per la distruttibilità (i 14 punti aperti sotto), salto che si rompe dopo i razzi, crateri istantanei; poi folla LOD (promozione/demozione, pop, 200–400 attori leggeri, Mac 720p/Basso) e split-density (menu, densità separate, salvataggi).
  2. **Chiudere i bug aperti della distruttibilità** (dettaglio in «Distruttibilità unificata — stato completo al 29/12»): soffitto/pavimento, muri alti, muri condivisi con offset, palazzi custom, segnaposto, infissi sospesi/cielo, sezione rotta che blocca le altre, razzo che trapassa, salto rotto dopo razzi, animazione crateri. Aggiungere test `breach-vertical`, `breach-shared`, `breach-cut` e regressione salto. Se i rattoppi non bastano, partire dal refactor unificato (`plan-data.md`, `plan-geometry.md`, `plan-collision.md`, `plan-runtime.md`).
  3. **Crowd LOD**: decidere se tenere dopo A/B; recuperare/valutare i file di benchmark non tracciati rimasti nel worktree Mac `/private/tmp/bologna-work/crowd-lod`; verificare `test/placement.mjs`, `test/prestazioni.mjs`, `tools/perf.mjs`, `tools/bench-ab.mjs`.
  4. **Split-density**: completare/decidere (`wip/split-density`, commit `b190011`); verificare menu/UX e salvataggi (`layers/controls.js`, `layers/traffic.js`, `lib/density.js`, `main.js`), `test/density.mjs`, `test/placement-traffic.mjs`, `tools/perf-page.js`; tenere o rimuovere.
  5. **Release 0.4.3**: test completi, `CHANGELOG-next.json`/versione, merge `develop` → `main`, push/tag; verificare che `main` abbia solo `42b931d` + release.
  6. **Backlog**: ordine storia/Prologo, licenza/donazioni, salvataggi, Steam Deck/controller, migliorie grafiche, auto LOD, test automatici.

La 0.4.2 è pubblicata su `main` (menu Impostazioni, Missioni e Comandi; changelog breve con link a GitHub; Molotov caricabile; tutorial scooter; volumi in pausa). Priorità per le prossime versioni:
- [ ] **Ordine della storia dall'inizio** (richiesta del 27/12): prima **sistemare viale Angelo Masini** (da lì probabilmente si prende il mezzo per arrivare in via Belmeloro) → **1. Prologo** (prima missione: arrivo in treno a Bologna, discesa al binario 1 est, casa nuova in via Belmeloro, dialogo con i coinquilini che danno l'incarico di andare in pizzeria) → **2. Seconda missione** (da scrivere: la prima lezione in università, la mattina) → **pomeriggio: missione della pizzeria** (le tre consegne). Dettagli sotto «Viale Angelo Masini», «Prologo» e «Seconda missione».
- [ ] **Licenza e donazioni**: `LICENSE`, campagna Kickstarter e donazioni continue su Ko-fi (scelti il 29/12) e decisione su AGPL-3.0 / nome. Dettagli nella sezione qui sotto. Vedi anche «Open source, singleplayer gratis, crowdfunding e multiplayer a pagamento (richiesta del 29/12)» sotto `## Infrastruttura e pubblicazione`.
- [ ] **Salvataggi rimasti**: capire cosa salvare di preciso (posizione, ora, meteo, ecc.) e salvare tutte le scelte; dettagli nella sezione «Salvataggi».
  - **Difetto riprodotto il 01/01:** `createSave.write()` e il portafoglio assorbono gli errori di scrittura di localStorage; l'autosalvataggio mostra «completato» anche se la scrittura è fallita. In 0.7.0 rendere esplicito il risultato della scrittura, mostrare l'errore e provare quota esaurita / storage indisponibile senza perdere il salvataggio precedente (`lib/mission-save.js`, `lib/autosave.js`, `lib/wallet.js`, `layers/tobacco.js`, `test/missioni.mjs`).
- [~] **Test automatici**: riallineare `test/missioni.mjs` al tutorial radio bloccante e rilanciare `test/run.mjs` (allineamento parziale in develop; restano verifiche).

### Correzioni rapide prima della release (richiesta del 27/12, pubblicate nella 0.4.2)

- [~] **Mani e corpo del giocatore in ogni scena** (0.5.0, punto 27, richiesta del 31/12: «nelle foto della pioggia son bruttine»): un materiale comune per pelle e maniche (`lib/fp-material.js`) in tutte le prime persone (a piedi, mezzi, pugni, armi, carichi, telefono, cibo, sigaretta, seduti): solo luce della scena (via le emissive), bordo chiaro .32 → .035, grana delle braccia armate 6,5 → 5,2 (limiti .78–1.35), lucido morbido, lampioni e stanze misurati dal suolo locale; sigaretta con test di profondità; jeans dei passanti meno rumorosi (`lib/people-shader.js`). **Da fare:** foto prima/dopo (`prove050/citta/m27-foto.mjs`), poi forma e posa (dita, polsi, bordi) viste nelle foto; approvazione dell'autore.
- [ ] **Mani quando fuma e modelli del personaggio principale** (richiesta del 27/12): sistemare le mani mentre si fuma (sigaretta, canna) e rivedere in generale tutti i modelli del personaggio principale, in prima e terza persona (braccia, mani, corpo, oggetti in mano). File principali: `lib/fp-kit.js`, `lib/fp-fight.js`, `lib/fp-rig.js`, `lib/held-consumable.js`, `layers/firstperson.js`, `layers/tobacco.js`.
  - **Ampliata il 30/12 (nella 0.7.0): rifare tutte le mani in prima persona, in ogni caso:** a mani vuote, pugni, ogni arma e ricarica, sigaretta e canna, cibo e bevande, telefono, oggetti e persone presi, volante, manubrio e comandi dei mezzi, appigli. Si parte da un elenco dei casi con una foto ciascuno; una sola mano (modello, pelle, maniche) per tutti; niente dita che attraversano gli oggetti; il modello si cerca prima tra quelli pubblici con licenza adatta, mai generato da IA. Accettazione: foto prima e dopo di tutti i casi approvate dall’autore, `node test/run.mjs` verde, console pulita. Vedi anche «Prima persona in ogni veicolo, con uno standard».
- [x] Nei titoli delle missioni di film compare l’anno: «Il posto (1961)» (diario, avvisi, mappa, HUD, pannello debug). `lib/missions.js` (`titleOf`), `lib/story/studenti.js` (`filmYear`), `layers/missions.js`, `lib/debug-panel.js`. Pubblicato nella 0.4.2.
- [x] Tolta «Foto» dai comandi rapidi e la modalità foto non si apre più con K (resta l’app Foto sul telefono). `layers/controls.js`. Pubblicato nella 0.4.2.
- [x] Le risposte ai messaggi arrivano dopo 3–5 secondi, non all’istante, con «sta scrivendo…» nella chat e nella lista; l’avviso non resta in coda dietro altre notifiche. `lib/messages.js`, `lib/missions.js`, `lib/mission-save.js`, `lib/phone-messages.js`, `lib/notify.js`. Pubblicato nella 0.4.2.
- [x] Sullo scooter della missione il bauletto con la scritta «mafia» non cade più: resta sempre attaccato al veicolo. `lib/model-cars.js` (`keepParts`), `layers/missions.js`. Pubblicato nella 0.4.2.
- [x] In Modalità Storia non compare più «R ripara» (né l’avviso «Premi R per riparare il veicolo») quando un veicolo si rompe. `lib/driving.js`. Pubblicato nella 0.4.2.

### Fix di prestazioni del 28/12 (PR #143, unito in develop — in attesa 0.4.3)

- [~] **Fix di prestazioni e densità del 28/12** (unito in `develop` con `5e95829`, ora nella 0.4.3 in preparazione): recupero della regressione di boot (`main.js`, `lib/prewarm.js`, timer differiti tracciati), stutter al cambio modello auto (`lib/model-cars.js` preload/pool/prewarm), nuovo `breach-switch` senza contesa durante il gioco, nuova scala di densità con «Elevata» = vecchio «Bassa» (`lib/density.js`, `lib/station-crowd.js`), hotspot proporzionali per i pedoni (`lib/hotspots.js`, `layers/people.js`), distribuzione e audit dei veicoli (`lib/vehicles-ai.js`, `layers/traffic.js`, `lib/roadgraph.js`), correzioni minori telemetria/dynres/shatter dai fix Codex. Vanno pubblicati nella 0.4.3; la folla LOD è ora unita in develop ma da verificare; le migliorie grafiche restano da definire. Dettagli e misure su PR #143; piano completo in `/Users/leonardomannini/.opencode/plan`.
  - **Esito verifiche 28/12 (`archleo`)**: a parità di popolazione (230 pedoni/52 auto) base 39,8 fps vs candidata 39,5 fps (−0,6%, in pari), CPU 23,8 vs 23,9 ms, `_render` −1,4%, GPU 15,2→14,4 ms, draw call 691→655, scatti >33 ms 114→80, allocazioni −36%, GC −39%: regressione chiusa. Confronto prodotto (700→230 pedoni) a Piazza Maggiore: 29,7→34,9 fps (+17,5%), CPU −12,4%, scatti >50 ms 21→2. Boot: primo frame 6,6 s (base 31 s), `farReady` 11,3 s (base 50 s), `bootDone` 52,9 s. Test verdi: `run.mjs`, `density`, `hotspots`, `gfx`, `dynres`, `perf-recorder`, `tower-recut`, `prestazioni`, `placement`, `placement-traffic`. Restano da verificare in gioco: guida (differenza in una singola ripetizione), stutter auto sul Mac di lavoro, e i task futuri sotto.

### Folla leggera / LOD pedoni (unito in develop il 29/12, nella 0.4.3 — **verificato dal proprietario il 29/12**)

- Collaudo del 29/12: densità di auto e persone e folla in lontananza vanno bene.

- [~] **Avere più folla visibile a costo basso senza manichini intoccabili**: come i tripla A, tenere pedoni completi vicino al giocatore e attori leggeri/LOD oltre il raggio o fuori vista. Il leggero è solo visivo (dati minimi, animazione semplice, aggiornamento 2–5 Hz), ma **si attiva** diventando un pedone completo appena il giocatore si avvicina, mira, spara, arriva un veicolo o un’esplosione; gli NPC scriptati restano come ora. Obiettivo: poter abbassare ancora i pedoni completi e riempire il resto della città con folla visibile, senza perdere “tutto come la strada”.

  - **Obiettivi:**
    - Pedone completo entro ~50–60 m (AI, navigazione, collisioni, fisica, interazioni, missioni) e attore leggero oltre/fuori vista, con promozione istantanea a completo nello stesso punto e demozione con fade.
    - Tutti colpibili: il leggero ha raycast/AABB per fucili, esplosioni e veicoli; se promosso risolve il colpo come un pedone vero, niente manichini intoccabili né colpi “assorbiti”.
    - Pool, prewarm e coda a budget per evitare pop-in e stutter alla promozione/demozione (stessa lezione di `car-lod`).
    - La scala densità 50/100/160/230 + scriptati e gli hotspot Moline/Verdi/Maggiore restano la base; il LOD aggiunge presenza oltre il raggio completo, non cambia i conteggi veri né i salvataggi.
  - **Cosa fare:** nuovo `lib/crowd-lod.js` (o modulo equivalente) con attori leggeri istanziati/animati, aggiornamento a bassa frequenza; integrazione in `layers/people.js` e `lib/people-view.js`; promozione/demozione con pool e coda budget; raycast/colpi/veicoli/esplosioni; telemetria e conteggi (leggeri/promossi/demossi); non toccare densità/traffico/auto.
  - **Criticità e cose da non rompere:** principio “tutto come la strada” (tutto colpibile, fisico, distruttibile), niente pop in frustum, niente regressione fps/p95/scatti già chiusa con PR #143, nessuna allocazione per frame, niente nuovi `discard`/`frustumCulled=false`/luci con ombre, test su Storia/Libero/Debug e touch, Firefox/Zen (niente pointer lock), `Esc` sempre funzionante, salvataggi/missioni intatti.
  - **File da guardare:** `lib/crowd-lod.js` (nuovo), `layers/people.js`, `lib/people-view.js`, `test/crowd-lod.mjs` (nuovo), `test/placement.mjs`, `tools/perf.mjs`, `tools/bench-ab.mjs`.
  - **Criteri di accettazione:**
    - Promozione a pedone completo verificata per avvicinamento, mira/colpo, auto in arrivo, esplosione; demozione con fade quando si allontana; nessun doppione né stato bloccato.
    - Nessun pop visibile in vista (test automatico e prova manuale); conteggi “veri” entro i limiti della densità scelta.
    - Costo marginale misurato ≤0,5–1 ms CPU per 200–400 attori leggeri; nessuna regressione fps, p95, scatti >50/>250 ms a parità di densità (A/B su `archleo`).
    - `node test/crowd-lod.mjs`, `test/placement.mjs`, `test/run.mjs`, `test/piani.mjs` verdi; console pulita; prova qualitativa sul Mac 720p/Basso senza stutter.
    - Tenere solo se i numeri confermano il beneficio; altrimenti scartare e lasciare la scala attuale.
  - **Prove:** `node test/crowd-lod.mjs`, `node test/placement.mjs`, `node test/run.mjs`, `tools/vivo.mjs`, `tools/perf.mjs`, `tools/bench-ab.mjs` su `archleo` (subagent `crowd-lod` + `bench-crowd-lod`), prova a mano a Via delle Moline/Piazza Verdi/Maggiore.
  - **Dipendenze / decisioni aperte:** parte **dopo** la chiusura di PR #143; i numeri finali di pedoni completi vs leggeri vanno decisi dopo la prima misura; dettagli in `/Users/leonardomannini/.opencode/plan` §14.

  - **Stage `opt/crowd-lod` (28/12):** pool leggero da 300 (parametro di prova `crowdlod=0..400`), indice spaziale dedicato, integrazione con `PeopleView`, trasferimenti, mira e collisioni; `test/density.mjs`, `test/hotspots.mjs`, `test/placement.mjs`, `test/piani.mjs` e `test/prestazioni.mjs` superati. Guardrail headless: 56,3 fps, p95 33,3 ms, 654 draw call, 4,83 M triangoli, 2004 MB heap, 83935 KB/s allocazioni, 20 GC stimati, console pulita. Baseline Media in `piani/perf/crowd-before.json`; confronto A/B locale e verifiche finali in corso.
  - **Unione 29/12 (develop):** `opt/crowd-lod` unito in `develop` (`65008f1`, 16 commit) con `lib/crowd-lod.js` + `layers/people.js`; conflitto con `fix/stability-candidate` risolto integrando `PeopleLod`/`canTrim` (`lib/people-lod.js`) e `CrowdLOD`; test offline `crowd-lod`, `people-lod`, `density`, `placement-traffic`, `piani` verdi. **Rimasto a metà:** verifica dal vivo promozione/demozione/pop e A/B su Mac 720p/Basso; file di benchmark/screenshot non tracciati ancora solo nel worktree Mac `/private/tmp/bologna-work/crowd-lod` (`piani/perf/.crowd-baseline-6346720/`, `piani/perf/.crowd-bench-run.sh`, `piani/perf/ab-crowd-*.json`, `piani/perf/crowd-debug.png`); decidere se tenere dopo i numeri.

### Prossimo task: auto leggere / LOD traffico (richiesta del 28/12, **nella prossima release**)

- [ ] **Più traffico visibile a costo basso mantenendo tutte le auto interattive**: come per la folla e per i tripla A, tenere veicoli completi vicino al giocatore (AI, fisica, incidenti, danni, incendi, guida) e veicoli leggeri/LOD oltre il raggio o fuori vista. Il veicolo leggero segue le corsie/grafo con movimento semplice e aggiornamenti ridotti, senza fisica completa; **si attiva** diventando veicolo vero appena il giocatore si avvicina, mira, spara, arriva un’esplosione o lo guida. Parcheggiati, mezzi di missione e treni restano come ora.

  - **Obiettivi:**
    - Veicolo completo entro il raggio utile (guida, incidenti, danni, interazioni) e attore leggero oltre/fuori vista; promozione istantanea a veicolo completo nello stesso punto e demozione con fade quando si allontana.
    - Tutti colpibili e interattivi: il leggero ha raycast/AABB per proiettili, esplosioni e urti; se colpito viene promosso e si comporta come un veicolo vero (niente auto fantasma che assorbono colpi).
    - Pool, prewarm e coda a budget per evitare pop-in e stutter alla promozione/demozione, riusando l’esperienza di `car-lod`.
    - La scala densità attuale (34–54 veicoli attivi, 7 auto a motore in centro, ecc.) e i test placement restano la base; il LOD aggiunge presenza oltre il raggio completo, non cambia i salvataggi né i mezzi speciali/missione.
  - **Cosa fare:** nuovo modulo (es. `lib/traffic-lod.js` o estensione mirata di `lib/vehicles-ai.js`) per attori leggeri su corsie/grafo con aggiornamento a bassa frequenza; integrazione in `layers/traffic.js` e riuso di `lib/roadgraph.js`/`lib/model-cars.js`; promozione/demozione poolata/prewarmata; raycast/colpi/veicoli; conteggi e telemetria; non toccare `lib/density.js` né `layers/people.js`.
  - **Criticità e cose da non rompere:** coerenza con il LOD visivo di `model-cars` (24/55 m) e con la guida del giocatore; niente pop in vista, niente allocazioni per frame, niente nuovi `discard`/`frustumCulled=false`/luci con ombre; incidenti, incendi, distruzione, missioni, autobus/treni e parcheggiati intatti; Storia/Libero/Debug, touch, Firefox/Zen (niente pointer lock), Esc sempre funzionante.
  - **File da guardare:** `lib/traffic-lod.js` (nuovo se serve), `lib/vehicles-ai.js`, `layers/traffic.js`, `lib/roadgraph.js`, `lib/model-cars.js`, `test/traffic-lod.mjs` (nuovo), `test/placement-traffic.mjs`, `tools/perf.mjs`, `tools/bench-ab.mjs`.
  - **Criteri di accettazione:**
    - Promozione a veicolo completo verificata per avvicinamento, mira/colpo, esplosione, ingresso/guida; demozione con fade; nessun doppione né stato bloccato.
    - Nessun pop visibile in vista e nessuna auto leggera “fantasma” nei test di collisione; conteggi veri entro i limiti della densità scelta.
    - Costo marginale misurato ≤0,5–1 ms CPU per 50–100 veicoli leggeri; nessuna regressione fps, p95, scatti >50/>250 ms a parità di densità (A/B su `archleo`).
    - `node test/traffic-lod.mjs`, `test/placement-traffic.mjs`, `test/run.mjs`, `test/piani.mjs` verdi; console pulita; prova qualitativa su Mac 720p/Basso senza stutter.
    - Tenere solo se i numeri confermano il beneficio; altrimenti scartare e restare sulla scala attuale.
  - **Prove:** `node test/traffic-lod.mjs`, `node test/placement-traffic.mjs`, `node test/run.mjs`, `tools/vivo.mjs`, `tools/perf.mjs`, `tools/bench-ab.mjs` su `archleo` (subagent dedicato + verifica), prova manuale in centro/stazione/periferia.
  - **Dipendenze / decisioni aperte:** parte dopo la chiusura di PR #143; condividere principi e test con `crowd-lod` ma su file disgiunti; i numeri di veicoli completi vs leggeri vanno decisi dopo la prima misura; dettagli in `/Users/leonardomannini/.opencode/plan` §14 (stessa impostazione della folla LOD).

### Prossimo task: supporto Steam Deck e controller (richiesta del 28/12, **nella prossima release**)

- [x] **30/12: comandi e suggerimenti, pubblicati** (specifica in `specs/002-controller-steam-deck/`; `lib/gamepad.js`, `lib/pad-ui.js`, `lib/pad-glyphs.js`, `layers/controls.js`, `lib/commands-menu.js`). L’autore ha provato su Steam Deck (modalità desktop, Steam chiuso): funziona; test del progetto saltati per sua scelta. Da verificare la modalità gioco. Fps fuori ambito.
- [x] **Giocare bene su Steam Deck e con un controller**: l’autore ha uno Steam Deck e vuole il supporto nella prossima release. Oggi il gioco è pensato soprattutto per mouse+tastiera; deve diventare completamente giocabile con un gamepad (Steam Deck in modalità gioco/Steam Input o controller Xbox/PlayStation collegato), senza rompere mouse/tastiera e Firefox/Zen.

  - **Obiettivi:**
    - Mappatura completa da controller: movimento e camera (stick sinistro/destro, sensibilità e zona morta), corsa, salto, interazione (`E`), armi e mirino, guida/freno/retro/cambio mezzo, mappa, telefono, missioni/diario, menu e pausa. `Esc`/Start deve sempre chiudere menu o liberare il mouse; mai pointer lock su Firefox/Zen.
    - Prompt a schermo contestuali (glyph/lettere del gamepad) che compaiono quando si usa il controller e tornano mouse/tastiera quando si muove il mouse; menu, telefono, mappa e diario navigabili con D-pad/stick e conferma/annulla.
    - Steam Deck: avvio leggibile e giocabile a 1280×800/16:10, UI scalabile e testi non tagliati, touch per i menu dove utile; preset grafico Bassa/Media consigliato senza cambi automatici di qualità, fps e frame pacing verificati sul dispositivo (obiettivo minimo 30 fps stabili a Bassa, 40–60 a Media se possibile).
    - Rilevamento automatico del controller via Gamepad API (connessione/disconnessione, deadzone, pulsanti tenuti/ripetuti), nessun conflitto tra giocatore e menu/veicoli.
  - **Cosa fare:** nuovo `lib/gamepad.js` (lettura Gamepad API, polling nel loop senza allocazioni per frame, deadzone, mappatura pulsanti → azioni); integrazione in `layers/controls.js` (input giocatore, menu, prompt), `layers/weapons.js`, `layers/firstperson.js`, `lib/driving.js` (guida), `layers/phone.js`/menu missioni/mappa; CSS/HTML per i glyph/prompt; test automatico con Gamepad API simulata; prova reale su Steam Deck via Chrome/Chromium/Steam Input; documentare la mappatura nel menu Comandi.
  - **Criticità e cose da non rompere:** mouse+tastiera devono restare identici; niente pointer lock su Firefox/Zen; `Esc` sempre funzionante; niente cambi automatici di qualità/risoluzione; salvataggi/missioni/fisica/densità intatti; nessuna allocazione per frame nel polling; supporto touch/Steam Deck senza rompere desktop; crediti se si usano icone/asset controller (licenza ridistribuibile).
  - **File da guardare:** `lib/gamepad.js` (nuovo), `layers/controls.js`, `layers/weapons.js`, `layers/firstperson.js`, `lib/driving.js`, `layers/phone.js`, `lib/commands-menu.js`, `style.css`/`play/index.html`, `test/gamepad.mjs` (nuovo), `test/run.mjs`.
  - **Criteri di accettazione:**
    - Con solo controller si gioca: movimento/camera, interazione, armi, guida, mappa, telefono, missioni, menu, pausa e chiusura con Start/Esc; nessun punto morto (es. non si può uscire da un menu o da una schermata).
    - I prompt passano da tastiera a controller automaticamente e tornano indietro muovendo il mouse; la mappatura è visibile nel menu Comandi.
    - Su Steam Deck: schermo 1280×800 leggibile, nessun testo tagliato, gioco avviabile e giocabile; fps misurati su dispositivo a Bassa/Media (obiettivo 30 fps stabili minimo, 40–60 se possibile), nessun pointer lock; console pulita.
    - Su Chrome desktop, Firefox/Zen (anche mouse+tastiera) nessuna regressione; `node test/gamepad.mjs`, `test/run.mjs`, `test/piani.mjs`, `test/prestazioni.mjs` verdi; console pulita.
  - **Prove:** `node test/gamepad.mjs` con controller simulato (eventi connessione, deadzone, pulsanti, cambio input), `node test/run.mjs`, `tools/vivo.mjs`, prova manuale su Steam Deck (Chrome/Steam Input, Bassa/Media a 1280×800), screenshot dei menu/telefono/mappa su schermo 16:10.
  - **Dipendenze / decisioni aperte:** nella prossima release insieme ai fix di oggi, folla/auto LOD e migliorie grafiche; da decidere con l’autore la mappatura predefinita dei tasti e il browser da usare su Steam Deck; target fps sul dispositivo da confermare dopo la prima prova; eventuale supporto touch dedicato valutato a parte.
### Migliorie grafiche per la prossima release (richiesta del 28/12, **da definire con l’autore**)

- [ ] **Migliorie grafiche della prossima release, insieme ai fix di oggi e alla folla LOD**: il contenuto preciso è ancora da definire con Leonardo; il task è raccogliere le scelte, misurare e implementarle senza regressioni di prestazioni. Non partire con interventi a caso prima dell’approvazione dell’autore.

  - **Obiettivi:** concordare 2–4 migliorie visive concrete (candidati esistenti in `## Grafica`: strada e marciapiedi, auto parcheggiate, fori/danni proiettili, vetri e rotture, sangue, facciate/negozi/materiali/illuminazione, pipeline di rendering) e portarle nella stessa release; ognuna con screenshot prima/dopo e costo misurato.
  - **Cosa fare:** prima decidere con l’autore quali voci e in che ordine; poi un intervento per commit, screenshot prima/dopo a confronto, misure su `archleo`/Mac, eventuali asset solo con licenza ridistribuibile e crediti.
  - **Criticità e cose da non rompere:** niente CDN, niente cambi automatici di qualità/risoluzione/densità, budget prestazioni (nessun nuovo `discard`, `frustumCulled=false` o luci con ombre), pixel/screenshot coerenti, salvataggi/missioni/test intatti; rispettare `AGENTS.md`/`CONTRACT.md`.
  - **File da guardare:** dipendono dalle voci scelte (candidati: `layers/…`, `lib/surfaces.js`, `lib/fine-pass.js`, `lib/grade.js`, `lib/indoor.js`, `CREDITS.md`); da definire con l’autore.
  - **Criteri di accettazione:** lista approvata dall’autore; per ogni voce screenshot prima/dopo e nessuna regressione >3% fps / >5% p95 a parità di densità; `test/run.mjs` e test grafici verdi; console pulita; crediti aggiornati se entrano asset.
  - **Prove:** confronto visivo e `tools/perf.mjs`/`bench-ab` su `archleo`, `tools/vivo.mjs`, `node test/run.mjs`, `node test/gfx.mjs`.
  - **Decisioni aperte:** quali migliorie esattamente, quanto ambiziose (obiettivo qualità visiva GTA V 2013 o più), se vanno tutte nella stessa release o spostare la versione; serve la scelta dell’autore prima di implementare.

### Nebbia, frequenze del meteo e neve (richiesta del 30/12)

- [ ] **Una nebbia bella e atmosferica, e più frequente**: più fitta e più vicina, con aloni e fasci attorno a lampioni, insegne, fari e vetrine. Oggi il preset è in `lib/weather-state.js` (`far: 150`) e nel ciclo automatico la nebbia capita di rado.
  - **Meteo:** rivedere quanto spesso e quanto a lungo capita ogni condizione (`NEXT`, `DURATION`); oggi la neve non esce mai da sola, solo dal menu.
  - **Criticità:** niente luci vere in più né passaggi pesanti a schermo intero (budget 0.4.4); deve funzionare di giorno e di notte, su tutte le qualità, non entrare negli interni né sotto terra, e non nascondere gli oggetti di gioco vicini.
  - **File da guardare:** `lib/weather-state.js`, `lib/weather.js`, `layers/sky.js`, `lib/lights.js`, `lib/fine-pass.js`.
  - **Criteri di accettazione:** foto prima/dopo di giorno e di notte approvate dall'autore; aloni visibili attorno alle luci; nuove percentuali del meteo approvate; fps non peggiori nella stessa scena; console pulita.
  - **Indicazione dell'autore (30/12):** a Bologna c'è molta più nebbia, quindi deve capitare molto più spesso.
  - **Decisioni aperte:** quanto fitta; le percentuali esatte (proposta: nebbia 15–20%, soprattutto mattina, sera e notte); neve anche nel ciclo automatico o solo dal menu.
  - [~] (31/12, piano B 17.1) Meteo automatico: nebbia 16,5% del tempo (simulata, `test/weather.mjs`), soprattutto prima delle 9:30 e dopo le 19, e dura di più; la neve resta solo dal menu (`lib/weather-state.js`).
  - [~] (31/12, piano B 17.2) Nebbia più fitta (chiude a 70 m, di giorno e di notte; si nota da circa 15 m), grigio caldo di giorno e blu scuro di notte, selciato umido senza pozzanghere; non entra in stanze, negozi, chiese e sotterranei, né dentro autobus e tram (`layers/weather.js`, `layers/sky.js`).
  - [~] (31/12, piano B 17.3) Aloni attorno ai lampioni e alle luci che già ci sono, con nebbia e un po' con la pioggia; più piccoli in qualità bassa (`lib/lights-models.js`, `layers/effects.js`). I coni (17.4) non sono fatti.
  - [~] (31/12, dalle due foto di riferimento, `prove050/piani/N3-nebbia-notte.md`) Di notte aloni larghi alcuni metri attorno alle 6–14 luci più vicine (lampioni, fari che vengono incontro, stop, fuochi, insegne), visibili fino a circa 120 m (`lib/mist-halos.js`, un solo disegno, spento di giorno e senza nebbia). Da misurare sul Mac.
  - [~] (31/12, piano B 17.5) Con nebbia fitta o temporale ciò che sta oltre il muro di nebbia non si disegna (`lib/far-cull.js`). Da misurare.
- [ ] **Rifare l'aspetto della neve** (30/12: non c'è un difetto singolo, va rivista e in parte rifatta): fiocchi che cadono, manto a terra, sui tetti e sugli oggetti, bordi, luce e colore.
  - **File da guardare:** `lib/weather-fall.js`, `lib/weather-surface.js`, `lib/weather-state.js`.
  - [~] (31/12, piano B 18.1) Manto in tre tempi (spolverata, macchie che si uniscono, coltre), fughe coperte, ombre azzurrine; prende tetti e piani, sui muri solo un velo in basso; due tracce di ruote per corsia sull'asfalto; sulle persone solo una spolverata; niente nei sotterranei (`lib/weather-surface.js`, `layers/streets.js`, `lib/people-shader.js`, `layers/weather.js`). Il brillio non è stato fatto. La neve resta solo dal menu.
  - [~] (31/12, piano B 18.2) Fiocchi in tre taglie (tanti piccoli lontani, alcuni medi, pochi grandi e sfocati vicino), più leggeri e illuminati sotto i lampioni (`lib/weather-fall.js`).
  - **Criteri di accettazione:** foto prima/dopo di giorno e di notte approvate dall'autore; niente neve negli interni o sotto i portici; fps non peggiori; console pulita.
  - **Deciso il 30/12:** la nebbia passa al 15–20% del tempo (oggi 4%).

## Da fare per prima

### Viale Angelo Masini (richiesta del 27/12, prima del prologo)

- [ ] **Sistemare viale Angelo Masini** prima del prologo: da lì probabilmente si prenderà il mezzo pubblico per arrivare in via Belmeloro, la via della nuova casa. Da controllare e correggere strada, marciapiedi, fermate, mezzi, attraversamenti, arredi, collisioni e resa; verificare a piedi e con i mezzi che dal punto di presa si arrivi in via Belmeloro. Dettagli specifici del problema da confermare con l’utente.

### Cartelli del sottopasso della stazione (richiesta del 27/12, importantissimo, prima del prologo)

- [ ] **Cartelli sbagliati nel sottopasso della stazione.** Il cartello di **Piazza delle Medaglie d’Oro** è vicino all’uscita per **via de’ Carracci**, e quello di **via de’ Carracci** è vicino all’uscita per **Piazza delle Medaglie d’Oro**: vanno invertiti/messi ciascuno alla propria uscita. Inoltre i cartelli **Kiss & Ride** devono vedersi camminando **verso nord** nel sottopasso e **non** camminando verso sud; il cartello di **Piazza delle Medaglie d’Oro** invece deve vedersi camminando **verso sud**. Da controllare a piedi nei due sensi, anche la faccia/il verso dei pannelli. File da guardare: `lib/station-av-fit.js`, `lib/binari-under.js`, `lib/binari-plan.js`, `lib/station-carracci.js`, `layers/binari.js`.

### Da fare per PRIMA da Claude (sessione principale, al riavvio 18:10)

- [x] **Scaravilli di notte** (23:00–05:00, angolo nord-ovest del cortile): DJ e console, 5 casse, LED wall e fasci di luce, traccia techno CC0 “Going Deep” posizionale, folla che balla, banchetto drink (E) che mette le bevande nello zaino. File: `layers/rave.js`, `lib/merge.js`, `main.js`, `sounds/rave-going-deep.ogg`; corretto `ctx.audio.music` (`layers/audio.js`) e aggiunto `age` a `ctx.people.spawn`.
- [x] **Più canzoni al set di Scaravilli**: 13 tracce CC0 in ordine casuale, una dopo l’altra, in streaming; il set prosegue anche quando ci si allontana. Da ascoltare. File: `layers/rave.js`, `layers/audio.js`, `sounds/rave-*`, `sounds/CREDITS.txt`.

## Gameplay

### Menu impostazioni (richiesta del 27/12, nella 0.4.2)

- [x] Un menu impostazioni fatto per bene: ordinato per sezioni (Grafica, Audio, Comandi, Gioco), chiaro, usabile con mouse, tastiera e telefono, con le scelte salvate e il ritorno ai valori iniziali. Pubblicato nella 0.4.2: sezioni ordinate, volumi separati per effetti/ambiente, veicoli, musica e radio (`lib/audio-settings.js`, bus in `layers/audio.js`, `lib/phone-music.js`, `lib/car-radio.js`), «Ripristina predefiniti» con conferma, meteo e ora nella sezione Gioco. File: `layers/controls.js`, `style.css`, `lib/audio-settings.js`, `layers/audio.js`, `lib/commands-menu.js`, `test/run.mjs`.

### Dormire a casa (richiesta del 27/12)

- [ ] Andare a letto a casa (la nuova casa in via Belmeloro) permette di **passare il tempo** con una **ruota del passaggio del tempo** che indica quanto tempo dormire (selettore a ghiera, da definire le durate possibili) e di **salvare** la partita. Il tempo del gioco avanza di conseguenza aggiornando ora, ciclo giorno/notte, meteo e ritmi della città; al risveglio la partita è salvata. Da integrare con la casa del prologo, il salvataggio automatico/veloce e il ciclo giorno/notte. File da guardare: `lib/autosave.js`, `lib/mission-save.js`, `layers/controls.js`, `layers/sky.js`, casa in via Belmeloro (da costruire).

### Fix e miglioramenti gameplay

- [x] **NPC reattivi in tutte le piazze**: tutti i personaggi scriptati (`ctx.people.spawn`, quindi bar, dehors, bancarelle, artisti di strada, piazze, chiese, stazioni, interni, ecc.) ora sono reattivi di default: scappano/panico, schivano e guardano come la folla normale quando succede qualcosa; poi tornano al loro posto. Anche chi è fuori dalla rete pedonale (interni/cortili) fugge libero con `geo.move` e rientra. `reactive: false` resta come opt-out esplicito. File: `layers/people.js`, `CONTRACT.md`.



- [x] **Interni come la strada**: corsa e salto anche negli interni che muovono loro il giocatore (Salaborsa, Modernissimo, sottopassi/AV); arredi fisici e spostabili in Scuderia (sedie, sgabelli, tavoli, piante, totem, griglie, pila di sedie, pouf), Salaborsa (sedie, scrivanie, tavolini, panche, carrelli), Modernissimo (bar e sedie del foyer), Stazione (panche, sedute della sala d’attesa, tavolini e sedie dei bar, banchi libri), panche di sottopassi e binari. Principio scritto in `CONTRACT.md` e `AGENTS.md`. Restano: persone “scolpite” sedute su panche/sedie di stazione e sottopassi che non si alzano quando il sedile si sposta; Palazzo Re Enzo, Autostazione e San Petronio curati da altri blocchi. File: `lib/indoor.js`, `lib/indoor-places.js`, `lib/physics.js`, `layers/loose.js`, `layers/controls.js`, `layers/scuderia.js`, `layers/salaborsa.js`, `lib/salaborsa-model.js`, `layers/modernissimo.js`, `layers/binari.js`, `layers/stazione.js`.
- [x] **Meteo / condizioni atmosferiche**: sereno, nuvoloso, pioggia, nebbia, ecc. (selezionabili o ciclo), integrati con cielo, luci, suolo bagnato e suoni. Fatto (menu Esc → Meteo, ciclo automatico, neve, temporale con lampi e tuoni, portici asciutti, ombrelli, aderenza ridotta): `layers/weather.js`, `lib/weather-*.js`; pubblicato.
- [x] **A volte non si riesce a picchiare nessuno**: sistemare la selezione/raycast del pugno. *In stage (da provare): nuova selezione (persone in piedi, sedute, a terra, che si rialzano; solo le facciate fermano il pugno), pugni anche dentro le stanze. File: `layers/people.js`, `layers/controls.js`.*
- [x] **Braccia in prima persona**: nuovo braccio con manica per il pugno (pugno chiuso, dal basso dello schermo) e mano del fumo con manica che esce dallo schermo; con mano destra occupata (sigaretta/joint/cibo/bevanda) il pugno usa solo il braccio sinistro.
- [x] **POI sulla minimappa**: punti colorati delle categorie attive, aggiornati col menu Punti di interesse (Seleziona/Deseleziona tutto).
- [x] **Telefono a destra senza pausa**: pannello sul lato destro (desktop/mobile), il gioco non si ferma, si cammina/guida col telefono aperto, non fa uscire dai veicoli; chiusura con P/Esc/× (`layers/phone.js`, `layers/controls.js`, `lib/driving.js`, `lib/transit-driving.js`).
- [x] **Droghe cumulative, mix e guida alterata**: fumare la stessa sostanza più volte aumenta gli effetti; erba+hashish+alcol si sommano; guidare sotto sostanze altera sterzo, accelerazione, frenata, deriva e rollio in proporzione, e torna normale da sobri (`lib/high.js`, `lib/driving.js`, `layers/tobacco.js`).
- [x] **Effetto visivo dell'alcol**: visione doppia/soft-focus, tinta calda, zoom/ondeggiamento che si somma ai visuali di erba e hashish (`lib/high.js`).
- [x] **Prima persona dentro i veicoli**: fatta nel clone r2-persona, vedi «Sistemare la prima persona». Chiusi i buchi («da dentro i veicoli ci vedo attraverso»): la carrozzeria viene disegnata anche dall'interno (`lib/fp-lining.js`), per auto, furgone, camion, pullman, bus e tram si vede fuori solo dai vetri (o dal vano di una portiera persa). Corretti anche: bus articolato e filobus non disegnati guidando in prima persona, fessure ai giunti e in cima alle porte, montanti e tetto del pullman, posizione degli occhi in pendenza. File: `lib/fp-lining.js`, `lib/fp-cockpit.js`, `lib/driving.js`, `lib/transit-driving.js`, `layers/transit.js`, `layers/firstperson.js`, `lib/transit-models.js`, `lib/autostazione-coach.js`.
- [x] **Bici incastrate nei muri** a caso: posa di bici e auto controllata quando compaiono, quando vengono lasciate o si fermano dopo un urto e quando si riprendono (`lib/unstick.js`, `layers/traffic.js`, `layers/streetlife.js`, `lib/driving.js`). Le bici di arredo che i dati mettono dentro un muro non vengono mostrate.
- [x] **Fisica ragionevole** per umani, veicoli e props: Rapier 3D (`vendor/`, `lib/physics.js`; di riserva `lib/props-physics.js`) per oggetti, pali e detriti, scambio di quantità di moto (`lib/impact.js`), ragdoll per le persone (`lib/ragdoll.js`, `lib/people-shader.js`), rialzata da motion capture (`lib/getup*.js`, `tools/bake-getup.mjs`), corpi a terra trascinati, oggetti a terra sempre solidi (`lib/lying.js`, `layers/loose.js`), pugni a chi è in bici/moto (`lib/rider-punch.js`), salto dal mezzo con inerzia. Restano fuori: persone e veicoli non si impigliano nei cavi a terra; bus e tram non si danneggiano per oggetti che cadono.
- [x] **Distruzione degli edifici** (brecce vere con deformazione del modello): vedi la voce sotto.
- [x] **Bici incastrate nei muri** a caso: posa di bici e auto controllata quando compaiono, quando vengono lasciate o si fermano dopo un urto e quando si riprendono (`lib/unstick.js`, `layers/traffic.js`, `layers/streetlife.js`, `lib/driving.js`). Le bici di arredo che i dati mettono dentro un muro non vengono mostrate.
- [ ] **Fisica ragionevole** per umani, veicoli e props.
- [x] **Distruzione degli edifici**: sbattendo con auto/mezzi il tratto di facciata viene tolto dalla geometria della città e sostituito da un muro deformabile: ammaccature, intonaco che cade, crepe, vetri e mattoni che saltano, buco vero con spessore, stanza arredata dietro (arredi fisici), attraversabile a piedi e in auto se abbastanza grande, danni cumulativi e persistenti nella sessione; tende da sole che cadono; monumenti, palazzi, luoghi e muri con scritte esclusi. Crollo di interi palazzi fuori portata. File: `layers/breach.js`, `lib/breach-wall.js`, `lib/breach-room.js`, `lib/geo.js` (`holes`), `lib/openings.js` (`nearRoom`), `layers/buildings.js` (`ctx.boardMaterial`), `layers/graffiti.js` (export `WALLS`), `NOTES.md`.
- [x] **Colonne dei portici distruttibili** (clone r2-portici, da vedere dall’utente): scheggiatura (intonaco via, mattone a vista), crepe, crollo con danni cumulativi; soglie in quantità di moto, più alte del resto. Quando cade: ceppo, rocchi, capitello, conci e mattoni fisici; cedono arco e volta della SOLA campata colpita (i piani restano). Integri identici a prima. Porte, torri, mura e monumenti si scheggiano soltanto (le Scuderie ora crollano); Galleria Accursio, Re Enzo e Sala Borsa (disegnati a mano) non si toccano. Soglie da tarare guidando.
  File: `layers/colonne.js`, `lib/breakable.js`, `lib/portico.js` (registra i vertici di campate e sostegni), `layers/buildings.js` (`ctx.onFine`), `lib/geo.js`, `lib/driving.js`, `lib/vehicle-hit.js`, `lib/transit-driving.js`, `main.js`.
- [x] **Alberi distruttibili** (clone r2-portici, da vedere dall’utente): foglie e corteccia scorticata; rami strappati; tronco spezzato con ceppo; sradicamento, secondo quantità di moto e spessore del tronco, con danni cumulativi. Rami e tronchi caduti sono corpi solidi e pesanti. Restano interi gli alberi sulle terrazze (Montagnola e simili, quota propria). Passando a piedi le chiome non collidono.
  File: `layers/felling.js`, `layers/trees.js` (`ctx.trees`), `lib/breakable.js`, `lib/geo.js`, `lib/driving.js`, `lib/vehicle-hit.js`, `lib/transit-driving.js`, `main.js`.
- [x] **Cumuli di macerie delle brecce solidi** (clone r2-portici): a piedi e in auto ci si sale sopra, frenano, scuotono e a velocità danneggiano (`layers/breach.js`, `lib/breach-wall.js`, `lib/physics.js`).
- [x] **Cartelli con i nomi di vie e piazze distruggibili**: come semafori, lampioni e fermate; se investiti si piegano/cadono e non ostacolano più.
- [x] **Pali del filobus e fili**: un palo rotto lascia cedere la campata; con due pali consecutivi rotti (o niente a cui restare appesi) i fili si spezzano e cadono a terra/sui mezzi e restano lì; i filobus (e i tram) che arrivano sul tratto caduto perdono la linea, scarrellano e si fermano; guidati a mano vanno a batteria (`lib/wires-fall.js`, `lib/transit-fixed.js`, `layers/transit.js`, `lib/terrain.js`). Dopo il feedback: cavi a tratti di 80 cm con lasco, frustata e spire, due fili indipendenti; fili integri agganciati a pali, mensole, tiranti, morsetti e facciate (corretto il sollevamento sul terreno delle barre inclinate). Restano fuori: persone e veicoli non urtano/impigliano i fili a terra; il tram guidato a mano continua a muoversi.
- [ ] **Ragionare su quali altre app aggiungere** al telefono. (L’app Meteo è stata proposta ed è stata scartata dall’utente: inutile.)
- [x] ~~**Volantinaggi di Lotta Comunista**: banchetti/volantinaggio in centro e zone universitarie con militanti, giornali e volantini~~ — **scartato su richiesta utente (24 dic)**.
- [ ] **Musicisti di strada**: più artisti/musicisti in giro per la città (chitarra, fisarmonica, violino, bongos, sax, ecc.) con musica vera posizionale, mance e pubblico; ampliare/migliorare i 4 artisti già presenti in `layers/studentlife.js`. **Ambito 0.6.0 (deciso il 29/12):** solo alcuni musicisti, non tutti.
- [ ] **Offrire canne e bevande alla gente**: poter offrire ai personaggi/NPC una canna (erba/hashish) o qualcosa da bere preso dall'inventario, con reazioni sensate (accettano/rifiutano, si siedono/chiacchierano, effetti su di loro, ecc.).

- [ ] **Muri invisibili e colonne sospese in tutta la città** (da vedere dall’utente): `node test/muri.mjs` ora guarda dal pavimento su cui si sta, con più raggi (ringhiere sottili) e dice a che distanza è il primo disegno (`why`). Segnalazioni 519 → circa 275 (sostegni sospesi o non disegnati 68 → 8). Corretti i giardini di Santo Stefano (muro solo dove c’è la cancellata), la scuola della Montagnola (muro 5 m davanti alle vetrate, colonnine sollevate) e la Filla. **Aperto:** le segnalazioni rimaste vanno guardate una a una; quelle provate a schermo erano quasi tutte falsi positivi (muri visibili che il controllo non vede), da capire soprattutto al Fossato di Porta Galliera, Pincio e Montagnola. File: `test/muri-page.js`, `lib/places-stefano.js`, `lib/places-montagnola.js`, `lib/montagnola-plan.js`, `layers/montagnola.js`. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).
- [x] **Semafori e simili in mezzo alla strada** (da vedere dall’utente): controllo su tutta la città (`node test/strada.mjs`). In carreggiata prima → dopo: semafori 123 → 5, pedonali 218 → 0, fermate bus 126 → 1, lampioni 61 → 18, panchine 4 → 0, cestini 6 → 1. I semafori si piazzano al caricamento (`lib/signals.js`), il resto nei dati (`tools/patch-kerbs.mjs`, da rilanciare dopo build-transit e build-lamps). Le banchine del tram in mezzo alla strada sono vere e restano. **Aperto:** tavolini, sedie, fioriere e ombrelloni che il controllo dà in carreggiata (circa 330 pezzi, dehors sulle vie strette).

### Impennata e salto (clone r2-acrobazie, da testare)

- [x] **«Movimenti in bici (non elettrica): impennata (anche in moto), salto»**: `Q` (tenuto) impennata in bici e in moto (in moto serve `W`), con indicatore di equilibrio sotto il tachimetro; tenuto troppo ci si ribalta, `Space`/`S` rimettono giù la ruota, sterzando forte o quasi fermi si cade. `C` salto in bici (si carica fino a 0,3 s); atterrando col manubrio girato, di muso o dall’alto si cade; urti in volo fanno cadere; oggetti bassi e persone a terra si scavalcano. Le due ruote ora salgono sui gradini del pavimento (Crescentone compreso, aggiunto a `geo.floor`) e se ne scendono in volo; un gradino alto preso di petto senza saltare fa cadere. Corpo del pilota e mani in prima persona seguono. Touch: pulsanti Impenna e Salta.
  I marciapiedi in mappa sono piatti (solo disegnati), non ci sono dossi nei dati: nessuna geometria nuova.
  Da provare a mano: sensazione dell’equilibrio a frame rate normale, pulsanti touch, gradinata di San Petronio e del Nettuno.
  File: `lib/stunts.js` (nuovo), `lib/driving.js`, `lib/riders.js`, `lib/fp-cockpit.js`, `layers/firstperson.js`, `layers/traffic.js`, `layers/controls.js`, `layers/streetlife.js`, `lib/lying.js`, `lib/ragdoll.js`, `lib/places-maggiore.js`, `layers/fire.js`, `README.md`.

### Consumabili sui veicoli

- [x] **Consumare mentre si guida o si viaggia** (auto, moto, scooter, bici, bus, tram; conducente e passeggero): cibo, bevande, sigarette e canne restano in mano (B/X/I, nessun conflitto coi tasti di guida), in prima persona con la mano destra e l’altra sul volante; nella vista esterna li tiene il personaggio; stessi effetti che a piedi (lo sterzo alterato resta di auto/moto/bici, non di bus e tram). File: `lib/held-consumable.js`, `layers/food.js`, `layers/tobacco.js`, `layers/firstperson.js`, `layers/controls.js`, `layers/traffic.js`, `layers/transit.js`, `lib/riders.js`, `lib/food-view.js`.

### Sedersi nei bar, consumare, leggere il giornale (clone r2-sedersi, da testare)
- [x] **Tavoli sospesi e gente seduta male** (27/12, via delle Moline): nei locali ricavati nei muri (`lib/luoghi-kit.js`, `venue()`) tavolini e sedie fuori erano disegnati alla quota del pavimento interno (il punto più alto del terreno sotto la sala), non a quella del marciapiede lì sotto: fino a 42 cm per aria, con la gente seduta alla quota giusta. Ora ogni pezzo esterno poggia sul suo terreno (anche i pali degli ombrelloni dell’Orso); l’arredo di strada dei caffè sul Crescentone sta sopra i 10 cm di rialzo (`layers/streetlife.js`, `lib/props-physics.js`, `layers/sit.js`). Controllo di tutta la città: `node test/tavoli.mjs`.

- [x] **Un solo sistema per sedersi** (`lib/sit.js`): si guarda una sedia, uno sgabello o una panca libera, E per sedersi (prima persona, braccia e gambe visibili), E / Spazio / movimento per alzarsi; posto occupato rifiutato; se la sedia viene urtata ci si alza. Si ordina al tavolo o al banco (O), l'oggetto compare sul tavolo, B per consumare; giornale di fantasia «La Gazzetta del Portico» (G, 4 pagine), telefono (P), chiacchiera (C). Vale per i quattro bar di Piazza Maggiore, Bar Freud, Scuderia, Stazione (Caffetteria, Caffè del Piazzale, Burger Kong, atrio, attesa, panche dei binari), treni, Autostazione, Salaborsa, Modernissimo, sedie e panchine di strada.
  Non collegati: sedie e panche di San Petronio (chiesa). Le tabaccherie non hanno posti.
  File nuovi: `lib/sit.js`, `lib/sit-body.js`, `lib/sit-paper.js`, `layers/sit.js`. Modificati: `main.js`, `lib/indoor.js` (sedersi/alzarsi non spinge più le sedie), `lib/station-furnish.js`, `layers/stazione.js`, `layers/binari.js`, `layers/treni.js`, `layers/autostazione.js`, `layers/caffe.js`, `layers/freud.js`, `layers/scuderia.js`, `layers/salaborsa.js`, `layers/modernissimo.js`, `layers/people.js`, `layers/controls.js`, `layers/food.js`.

### Vita in città (nuove richieste 24 dic)

- [ ] **People Mover / Marconi Express** (chiamato scherzosamente “people pleaser”): monorotaia sopraelevata dalla Stazione Centrale all’Aeroporto con fermata intermedia Lazzaretto, tracciato e stazioni realistici, navette che vanno e vengono, orari, biglietti/ingresso e possibilità di salire a bordo; integrazione con la mappa e i POI.

- [x] **Piccioni (in stage, da testare)**: modello Vinish “Pigeon” CC BY 4.0 (`models/pigeon.glb`, crediti in `CREDITS.md`, menu Esc, README), `layers/pigeons.js`: 13 zone + stormi locali, volo/appollaiamento su tetti/cornicioni/Nettuno/Stazione, beccheggio/camminata/volo, fuga da giocatore/veicoli, colpibili da pugni/veicoli con piume, LOD (max 4 riggati vicini + sagome instanced), audio leggero. **Piccioni**: girano per la città, si appollaiano su tetti/muri/statue/pavimento, volano in gruppo o da soli, reagiscono a rumori/auto/persone e possono essere colpiti (pugni, veicoli, ecc.); curare stormi, atterraggio/decollo e varietà.
- [ ] **Eventi casuali nelle piazze e nei luoghi principali** (**ambito 0.6.0: solo alcuni eventi, non tutti — deciso il 29/12**): in Piazza Maggiore, piazzale davanti alla Stazione Centrale, Scaravilli, Via Zamboni, Piazza San Francesco, Via del Pratello, Via Mascarella e altri luoghi, in certe condizioni (giorno/notte, meteo, orario, stagione) possono svolgersi eventi casuali. Esempi: **proteste** (studenti contro polizia), **artisti di strada**, **cinema in piazza** (a Piazza Maggiore come nella realtà), **concerti** in venue tipo Labas (coda, ingresso, folla), **musica in giro** (artisti di strada o artisti più famosi con piccolo palco, tipo l'evento attuale a Scaravilli), più altri eventi che verranno proposti all'utente.

### Notte del 26/12 (ramo notte-26-12)

`[x]` sotto = pubblicato fino alla 0.2.0; `[~]` = fatto ma non ancora pubblicato.

- [x] Fps in via delle Moline la sera: le cose piccole lontane (Porta Europa, treni, stazione) non si disegnano più (`lib/far-cull.js`); paletti e lampioni della via istanziati (`layers/moline.js`). Da via delle Moline le draw call passano da circa 1070 a 700. Il calo a 47-50 fps non si riproduce nel Chrome senza schermo: da confermare sul Mac di Leonardo.
- [x] Niente più cose «immortali» (accorpa «bus immortali» e «personaggi investibili»; da provare anche ciò che si colpisce guidando un mezzo pubblico): bus e tram si ammaccano sotto pugni e calci (razzi, auto e crolli già li colpivano); passeggeri alle fermate tutti veri (tolte le sagome intoccabili); le comparse di sotterranei, cinema e stazione cadono anche per razzi e colpi forti. Restano fermi per scelta: bambini, luoghi della memoria, treni in sosta, statue.
- [x] Calci (specie caricati): props, corpi a terra, arredi, oggetti caduti e tutto ciò che ha fisica volano via (`ctx.carry.boot`).
- [x] Dropkick caricato: tieni premuto il destro a terra, salta e rilascia in aria: va più lontano, colpisce più persone e più forte.
- [x] Fruscio di sintonia quando si cambia stazione in auto (`lib/car-radio.js`).
- [x] Oggetti rotti coerenti dopo lo scaricamento della zona: balconi, tende e insegne staccati restano staccati (`layers/buildings.js`); arredi spostati tornano a posto solo lontano e fuori vista (`layers/streetlife.js`, `lib/indoor.js`, `layers/mend.js`).
- [x] Prove automatiche: `node test/run.mjs` (`test/`, documentate in `README.md`).
- [x] Ruota delle armi: tieni premuto `Tab` (`lib/radio-wheel.js`, `layers/weapons.js`).
- [x] Cicalino della retromarcia per furgoni e camion (`lib/reverse-beep.js`).

### Correzioni del 25/12 (pomeriggio)
- [x] **Muri trasparenti dopo un razzo** (via San Vitale): una tenda o un tubo colpito faceva cadere l'intero blocco di portici (`lib/falling.js`, `layers/signs.js`).
- [x] **Arco del torresotto bazookato**: compare un muro bianco che si attraversa (`lib/breach-wall.js`).
- [x] **Corsa con l'arma**: correndo col bazooka, posa classica con l'arma di traverso (`lib/weapon-bazooka.js`).
- [x] **Vetrine rompibili a pugni** (`lib/panes.js`): nei negozi e locali con vetro, anche da chiusi; dentro non c'è nessuno che serve.
- [x] **Scavalcare muretti e recinzioni** (`lib/parkour.js`): la scavalcata vale anche per muretti e recinzioni (es. in autostazione).
- [x] **Navigatore** (`lib/navigation-data.js`, `layers/navigation.js`, `layers/minimap.js`): a piedi la rotta migliore, a piedi o con i mezzi; in auto, se il punto non si raggiunge, auto fin vicino e poi a piedi (tempo totale minimo); in bici breve e sulle ciclabili.
- [x] **Locali chiusi**: non ci si siede e non si prende niente attraverso porte e muri (`lib/reach.js`, `lib/sit.js`, `layers/carry.js`).
- [x] **Musica sul telefono, tasti**: `4` precedente, `5` play/pausa, `6` successivo, `-` e `+` volume (`lib/phone-music-ui.js`).

### Varie droghe e collasso (richiesta del 30/12, nella 0.8.0)

- [ ] **Ketamina, cocaina e LSD**, oltre a canne e alcol, ognuna con effetti visibili e conseguenze nel gioco, raccontate come in un videogioco di satira.

  - **Obiettivi:** ognuna si riconosce da ciò che si vede, si sente e da come rispondono i comandi (proposte del 27/12: cocaina veloci e nervosi poi un calo, costa molto; ketamina mondo lontano e comandi in ritardo, si può cadere; LSD colori, forme e città che cambiano); si sommano tra loro e con ciò che c’è già; passano col tempo.
  - **Cosa fare:** estendere `lib/high.js` e l’inventario di `layers/tobacco.js`; guida alterata come in `lib/driving.js`; si parte da `/speckit-specify`, approvato dall’autore.
  - **Criticità:** **nessuna istruzione che valga nella realtà** (niente dosi, preparazione, acquisto vero); mai con personaggi di età 0; effetti senza lampi fastidiosi, con un’opzione per attenuarli; avviso sui contenuti per la pubblicazione (negozi e siti lo chiedono); effetti grafici senza far calare i fotogrammi.
  - **Criteri di accettazione:** ciascuna ha il suo effetto, finisce e tutto torna normale; si salva e si ricarica senza restare alterati per errore; console pulita.
  - **Decisioni aperte:** come si ottengono (27/12: nella questline dei coinquilini) e quanto costano; dialoghi `[DA SCRIVERE: dall’autore]`.

- [ ] **Collasso se si esagera**: troppa roba, anche mescolata, e il protagonista crolla.

  - **Obiettivi:** segnali prima (vista, respiro, comandi); poi si cade, schermo nero, ci si risveglia altrove con un costo.
  - **Cosa fare:** un solo «livello» che tiene conto di quantità e miscugli in `lib/high.js`; coerente con «Perdere e recuperare» (non si muore, si paga).
  - **Criticità:** crollo mentre si guida, in volo, in acqua, sotto terra, con una persona in spalla o durante una missione: non deve bloccare il gioco né far perdere progressi.
  - **Criteri di accettazione:** esagerando si collassa sempre, con preavviso; al risveglio si è sobri, in un posto sicuro, con i soldi tolti; nessuna missione rimane bloccata.
  - **Decisioni aperte:** dove ci si risveglia (casa o Sant’Orsola), quanto costa, soglie.

### Casa tua: stanze, letto e guardaroba (richiesta del 30/12, nella 0.8.0)

**Aggiornamento del 02/01:** in 0.8.0 restano la prova dei vestiti e il guardaroba come meccaniche generiche per il personaggio. La casa specifica in via Belmeloro, i coinquilini e l’eventuale abitazione narrativa sono `post-1.0`. La futura abitazione online si progetta con una specifica dedicata.

- [ ] **Prima di tutto: provare se i vestiti si possono cambiare davvero.** Da una prima lettura del codice (non ancora provata) **si può**: il disegno dei personaggi sa già dare un altro colore a maglia e pantaloni (`lib/people-shader.js`) e le braccia in prima persona hanno il colore della manica a parte (`lib/fp-kit.js`).
  - **Cosa fare:** una prova piccola sul protagonista: felpa e maglietta dell’UniBo Store indossate, viste in prima persona (maniche, corpo guardando in basso) e in foto.
  - **Cosa è facile, cosa no:** colori facili; **scritte e stemmi** sul petto da costruire (lavoro medio); **forme diverse** (cappuccio, maniche corte) solo cambiando tutto il modello, col rischio che cambi anche la faccia.
  - **Criteri di accettazione:** foto prima e dopo approvate dall’autore; i vestiti restano uguali in prima persona, in foto, in auto e sui mezzi; fotogrammi invariati. Se non convince, il guardaroba si ripensa.

- [ ] **Casa tua in via Belmeloro**: la tua stanza, la zona comune e le stanze dei coinquilini, un interno vero in cui si entra.

  - **Obiettivi:** nella tua stanza il **letto** (vedi «Dormire a casa») e il **guardaroba**; zona comune vissuta; stanze dei coinquilini riconoscibili, una per persona.
  - **Cosa fare:** piano in `piani/` approvato prima del codice (skill `ricreare-interni`); si usa `lib/indoor.js` (si corre, si salta, gli arredi si muovono e si rompono).
  - **Criticità:** un interno solo, leggero e caricato quando serve; niente stanze generate sopra quelle vere; le porte e le scale secondo `CONTRACT.md`; i coinquilini e le loro battute li scrive l’autore `[DA SCRIVERE: dall’autore]`.
  - **File da guardare:** `lib/indoor.js`, `layers/unibostore.js` (`MERCH`), `layers/tobacco.js` (zaino), `layers/firstperson.js`, `lib/mission-save.js`.
  - **Criteri di accettazione:** si entra dalla strada, ci sono le tre zone; `node test/run.mjs` e `node test/piani.mjs` verdi; console pulita.
  - **Decisioni aperte:** il civico e il piano; quanti coinquilini e com’è ogni stanza.

- [ ] **Guardaroba: indossare i vestiti comprati** (per esempio le felpe e le magliette dell’UniBo Store), dopo la prova qui sopra.
  - **Criteri di accettazione:** si vede l’elenco di ciò che si possiede, si indossa e si toglie, la scelta resta salvata (anche nel file di salvataggio); senza acquisti il guardaroba lo dice.
  - Vedi anche «Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini».

## Meccaniche (fisica, distruzione, combattimento, armi)

### 0.5.0: sedie sui gradini dell’altare
- [~] Le cose sciolte salgono e scendono i gradini dei pavimenti dichiarati (`lib/indoor.js`, prova in `test/sedie.mjs`).

### Stanze generate, interni e razzi dopo la prova del 30/12 (nella 0.5.1)

- [ ] **Una stanza generata non invade il portico**: sparando al muro in fondo a un portico compaiono pareti, pavimento e mobili sotto gli archi, anche davanti alle colonne. Uguale nella 0.4.3. Si rifà da -395,42 -476,23 (via Guglielmo Marconi), bazooka verso nord-ovest sul muro a -402,7 -480,2.
- [ ] **Dentro le stanze generate niente fessure nere, bordi staccati o pezzi sospesi**: viste in zona 112 -150 (fessure fra una parete e l'altra, un bordo scuro ondulato staccato dal foro, fili e travetti in aria). Rapporti `20261230-1934*` e `-193502` sulla macchina dell'autore.
- [ ] **Meno scatti negli interni e con molti razzi insieme**: a fine 0.4.4 i razzi sono più stabili ma con tanto caos si scende ancora; negli interni i fotogrammi oltre 100 ms sono quasi quelli di prima. Si misura con `node tools/stutter.mjs razzi,interni`. Da guardare i casi 4–7 dell'analisi di Astra del 30/12 (fronti, solai tagliati a ogni faccia nuova, superfici ricostruite tre volte al ricarico, `store.near` nel disegno delle stanze).
  - **Criteri di accettazione:** nessuna stanza fuori dal muro nel caso sopra; nessuna fessura o pezzo sospeso; in `tools/stutter.mjs` meno fotogrammi oltre 100 ms negli interni, confrontati nella stessa sessione.


### Refactoring dei moduli di distruttibilità (richiesta del 01/01)

- [ ] **Semplificare e separare le responsabilità della distruttibilità** dopo la stabilizzazione, nel piano post-1.0. Il registro unico dei danni ha già risolto molti problemi architetturali; rimangono moduli molto grandi e dipendenze fra calcolo dei danni, aperture, mesh, collisioni, stanze e ripristino.
  - **Cosa fare:** partire da `/speckit-specify`, con specifica, piano e task approvati dall'autore prima del codice. Censire le dipendenze e i punti di ingresso; separare calcolo e registrazione del danno, geometria e collisioni derivate dagli stessi dati, generazione degli interni, detriti ed effetti e ripristino. Conservare il registro transazionale e i contratti già usati. Procedere per piccoli interventi verificabili con commit distinti.
  - **File da guardare:** `layers/breach.js`, `lib/breach-store.js`, `lib/breach-geometry.js`, `lib/breach-spaces.js`, `lib/breach-space-rooms.js`, `lib/breach-wall.js`, `lib/breach-hit.js`, `lib/breach-rim.js`, `lib/craters.js`, `lib/geo.js`; rispettare `CONTRACT.md`.
  - **Criteri di accettazione:** stessa distruzione e collisione su muri, piani, portici, luoghi curati e vetri, anche dopo colpi ripetuti e ripristini; nessun pezzo sospeso, muro invisibile o stanza fuori volume. Tutti i test esistenti, inclusi Portanova, onda d'urto, muri condivisi, crateri, `node tools/test-offline.mjs` e `node test/run.mjs`, verdi; collaudo visivo, scatola nera e benchmark A/B senza regressioni. I moduli hanno responsabilità chiare e le modifiche a una regola comune non richiedono interventi duplicati.
  - **Vedi anche:** «Distruttibilità unificata — stato completo al 29/12» e «Refactoring del motore». Le correzioni dei bug attuali continuano nelle release già assegnate.

### Distruttibilità unificata — stato completo al 29/12 (prossimo task per Claude/Astra)
- [~] **Seconda revisione della candidata** (29/12, base `ae10986`, `verify-destruction-fixes`). Sei contributi separati per geometria e collisioni, auto, onda e crateri, bordi delle brecce, interni, detriti e stabilità. Vedi `piani/report-problemi-distruttibilita-astra.md` e `piani/distr-v2.md`. Integrati i sei contributi in stage, commit 8131f44 (layers/breach.js, lib/breach-geometry.js, test/breach-car.mjs e moduli nei commit precedenti). Superate 33 suite offline. Da verificare in gioco con Leonardo, poi test/run.mjs prima della pubblicazione.
  - **Via Portanova, 29/12 ore 14.36.30**. A volte dopo spari negli interni si vedono cielo e facciate attraverso più piani. Incarico 5 prioritario, verificare continuità delle stanze sopra e sotto le aperture e pareti perimetrali integre (vedi piano V2).
- [ ] **Terza revisione (V3)** — collegata a `verify-destruction-fixes` della 0.4.3; Codex cura revisione, integrazione e changelog. **Fase 1** (base `639c9024dda9d27d1768d50dc6824e68e7511d29`, ramo `fix/distr-v3`, copia coordinatore `quality-v3`, worktree `quality-v3-1` e `quality-v3-2`): stabilità della sessione, code, teletrasporti e filtro bianco; appoggi fisici, detriti scavalcabili, props e costo di `loose`. Esiti in `piani/risultati-v3-fase1.md`. **Fase 2** (base `7c111e40a78ad55ac0e46c703bcd62f2ec8e1173`, branch `fix/distr-v3-phase1`, worktree `quality-v3-3`, `quality-v3-4` e `quality-v3-5`): incarichi 3–5; dettagli in `/private/tmp/bologna-work/quality-v2/piani/prompt-opencode-v3.md`, esiti in `piani/risultati-v3-fase2.md`.
  - **Nuovo requisito di Leonardo (crateri sul terreno esterno, fase 2):** il bazooka deve poter scavare il terreno esterno anche fuori dalla carreggiata (asfalto, piazze anche pedonali, marciapiedi, parcheggi a raso, prati, sterrati), con distruzione progressiva a colpi ripetuti, coerenza tra buca visibile e fisica e senza dipendere dalla presenza o larghezza della strada; restano esclusi portici e passaggi coperti, impronte di edifici, interni, ponti, impalcati, tetti, balconi, piani rialzati, scale sospese, vuoti e sotterranei. Dettagli in `piani/prompt-opencode-v3-crateri.md`; branch dedicato `fix/distr-v3-crateri` (`quality-v3-crateri`).
- [~] **V3 fase 2 e integrazione** — ramo `fix/distr-v3-final` (worktree `quality-v3-final`, base `7c111e4`): incarichi 3, 4, 5 e crateri esterni con le tre patch, più la ripubblicazione dei segni leggeri dopo ricarica cella e LOD (`lib/breach-geometry.js`). Provato solo offline: manca il collaudo visivo (estetica, flickering, fps) su :8151. Non pubblicato. Report: `quality-v3/piani/risultati-v3-fase2-integrazione.md`.
- [ ] **Rifare la distruttibilità con un modello unico** (non altri patch locali). **Stato**: branch `fix/stability-candidate` (tip `d550af6`) **unito in `develop` il 29/12** (merge `89441de`, 43 commit); i fix sono in develop ma **non verificati dal vivo** e restano i 14 problemi sotto. `origin/quest/taxi-bulgaro` è stato unito in develop con PR #142 (`c7a70d4`). Patch: `/home/leonardo/bologna-candidate.nk3xC3Gs/candidate.patch`. **Tutti i report, screenshot e script**: `/home/leonardo/bologna-candidate.nk3xC3Gs/reports/` e `/home/leonardo/bologna-candidate.nk3xC3Gs/tmp/` (solo sul host `archleo`, non versionati).

#### 1. Conclusione architetturale
Il problema non è un singolo bug: geometria visiva, collisioni (`geo.walls`), aperture, stanze/solai, detriti e `mend` sono gestiti da pipeline separate (`layers/breach.js` + `lib/breach-wall.js`, `lib/shatter.js`/`breakthrough`, `lib/holes.js`, `lib/craters.js`, `layers/fire.js`, `Wall.cut` per-breach) che si desincronizzano; ogni patch locale risolve un caso e ne apre un altro. Serve un **modello unico** (vedi `reports/plan-data.md`, `plan-geometry.md`, `plan-collision.md`, `plan-runtime.md`, `unify-arch.md`, `unify-geometry.md`, `unify-runtime.md`):
- `Surface`/`WallPanel` (piano reale, spessore, `y0/y1`, più edifici/condivisi, facce registrate, griglia danno, `Opening`, stanze) + `Slab` (solai/pavimenti/tetti con fori) + `Space`/`SpaceIndex` (stanze per piano dal footprint reale) + `DamageStore/Journal` (unica verità per rebuild mesh, `sync` collisioni, `mend`/restore).
- Collisioni e mesh **derivate** da `sync()`/`rebuild()`; niente `geo.walls` scritti a mano, niente `scene.traverse` per breach (registro facce con hash spaziale), taglio triangoli con journal `hideTri/unhide` per-triangolo (byte-identico al restore), pannello/patch costruiti dal piano reale della faccia.
- Un solo runtime: hit-test unico (razzi/proiettili/esplosioni, con quota e spessore) → `DamageEvent` deduplicato → `commit(opening)` transazionale → pannello+collisione+solaio+stanza+detriti+suono+persone.
- Stanze generate dal **footprint reale** dell’edificio per ogni piano (minimo 1 m per lato; niente stanze 10 cm; niente vuoti/trasparenze), dimensioni/disposizione/arredi variabili ma deterministiche per edificio, porte collegate, stanze minime ≥50 cm–1 m.

#### 2. Report disponibili (leggere questi per ripartire)
- **Diagnosi** (`reports/`): `01.md`–`06.md`, `SUMMARY.md`; `diag-shared.md` (muri condivisi: shell `aAnchor`), `diag-visual.md` (cut/balconi/layer/pannello), `diag-collision.md` (segs/thin/offset/nearest probe), `diag-windows.md` (infissi/serrande), `diag-screens.md` (Via Goito: bordi sospesi e cielo; riproduzione visiva incompleta), `diag2-ceiling.md`, `diag2-upperwalls.md`, `diag2-shared.md`, `diag2-custom.md`, `diag2-placeholder.md`.
- **Piani di unificazione**: `unify-arch.md`, `unify-geometry.md`, `unify-runtime.md`, `plan-data.md`, `plan-geometry.md`, `plan-collision.md`, `plan-runtime.md`.
- **Screenshot**: `tmp/shot-01-goito-before.png`, `shot-02-goito-rocket1.png`, `shot-03-goito-after1.png`, `shot-10-goito-before.png`…`shot-15-goito-final.png`, `shot-test.png` (altri screenshot validi/contestati in `tmp/`).
- **Script di prova/riproduzione**: `tmp/cdp.mjs` (helper CDP), `tmp/brentacheck.js`, `brentadbg.js`, `brentafire.js`, `breacheck.js`, `uppercheck.js`, `uppervisual.js`, `breachcheck.js`, e fixture dei subagenti in `tmp/` (`diag-shared-fixture.mjs`, `diag2-real*.mjs`, `diag-visual.mjs`, `repro*.mjs`, ecc.). Per il browser: una sola finestra Chrome per volta (avvio con `PORT=8150 python3 tools/serve.py`, profilo dedicato; CDP `--remote-debugging-port=9223`).

#### 3. Problemi aperti, causa nota e prossima azione
1. **Soffitto/pavimento di piastrelle fra piani non si apre** (`diag2-ceiling.md`): `r.ups[0]` esiste già (creato dal colpo in facciata); `breakVertical('ceiling')` creava un nuovo `r.ups[1]` invece di bucare il pavimento dell’upper esistente; `verticalHit` non saltava fori già aperti. **Tentativo `6e059c0`**: propaga il foro alle stanze superiori esistenti, salta fori in `verticalHit`, limita i fori terra al soffitto. **Da verificare dal vivo**; aggiungere `test/breach-vertical.mjs` (stanza terra + upper, 1 sola `ups`, 0 triangoli/travi nel foro, secondo colpo non crea stanze).
2. **Muri ai piani superiori a volte non si rompono** (`diag2-upperwalls.md`): `h2` non importato in `layers/breach.js` causava `ReferenceError` in `strike` (finestra strappata) interrompendo `collide`/detriti/audio/stats; shell `aAnchor` scartata da `cut` (facciate palazzi senza `gf`); `punch` creava fori orfani. **Tentativi `c8ce66d`, `d6ee408`, `f02617f`**; **da verificare dal vivo** terra + sopra varco + 2° piano.
3. **Muri condivisi tra palazzi normali** (`diag-shared.md`, `diag2-shared.md`): muro kind 2/facciate senza `gf` solo nella shell `aAnchor` → `cut()` la scartava (`c8ce66d` la include ora); fixture reale apre A→B e B→A. Restano: copie con offset `.02–.55 m` (solo taglio a piano esatto `|oa|<.02`, `Wall.cut`), `collect` oltre `.55 m`, copie kind 0, blocchi `mine` nel varco da split non allineato/pareti `thin`. **Prossimo**: proiezione punto-retta nel collect ~.65 prima di `cut`, secondo taglio per ogni copia su `r.covered`, gap in coordinate mondo, niente pareti laterali per `thin` di partito; test `diag2-real.mjs`.
4. **Palazzi custom** (`diag2-custom.md`, `diag-visual.md`): `1562738` (accettare piani `|oa|<.45` e pannello a w=0) ha causato regressione (faccia esterna+interna in `src`, scalini, z-fighting) → **rollback in `aa821e0`**. Restano: overlay `map` tagliato senza `outside/src` (card finestre spariscono), pannello con materiale `damaged` invece del `MeshStandardMaterial` vertexColors del layer → lastra monocolore; `drop()` su non-indexed (guardia in `aa821e0`). Serve cut a **piano dominante `o0`** + pannello costruito sul piano reale (`w-o0`) e materiale del layer sorgente, oppure stop al taglio custom finché non c’è il modello unico.
5. **Muri distrutti sostituiti da “segnaposto”/lastre mezze invisibili** (`diag2-placeholder.md`): causa principale `frames()` usava `nr`/`nc` non dichiarati → `ReferenceError` in `coreSteps` (restava solo `panel` piatto DoubleSide senza core/spessore/infissi) → **fix `c8ce66d`**; `aa821e0` elimina il pannello traslato su offset >2 cm. Restano: pannello custom monocolore (punto 4), `thin` con `mesh:true` ma nessuna mesh (`layers/breach.js:146-148`; quando `plan()` è null il foro apre sul vuoto → creare recesso minimo o `mesh:null`), `punch` sopra 3.2 m senza stanza (guardia tetto in `d6ee408`), faccia `INNER` limitata a `ceil` (estesa in `d6ee408`).
6. **Bordi finestre/serrande sospese (Via Goito)** (`diag-windows.md`, `diag-screens.md`): le finestre `tear()`/`frames()` non sparivano del tutto; box di dettaglio (davanzali/architravi/scuri a `.09–.13 m`) e balconi non vengono tagliati da `cut` a piano esatto. **Tentativi `03d924c`** (finestra `felled`, `frames` salta intorni aperti, `settle` esclude `OPENING`, detriti persiane/telaio) e **`713fb0e`**. Restano i box sporgenti/balconi: trattarli come `hang` da far cadere col muro o tagliarli sul piano dominante; screenshot `tmp/shot-*.png`.
7. **Interno trasparente / cielo visibile attraverso il foro grande** (`diag-screens.md`): la stanza copre solo `u0..u1` e `H≤3.15`; `punch()`/`inUpper`/`crown` possono aprire celle GONE oltre quei limiti dove non esiste mesh. **Tentativo `6e059c0`** (clamp ceiling terra); da completare: limitare i GONE upper alla stanza (`upperRect`) o estendere stanza/parete interna all’estensione reale del foro; non saltare la nicchia `slab` quando `this.upper`.
8. **Una sezione rotta blocca le altre** (anche ad angolo): `hit()` riusa la breccia esistente sullo stesso piano e `strike()` limita i mattoni a `[m.u0,m.u1]`; `widen()` solo se `depthAt>=.8`; se il nuovo punto è fuori range o dopo `thin` non si apre nulla. **Da fare**: riusare `r` solo se il punto è apribile/espandibile; altrimenti nuova breccia adiacente o fallback `thin`.
9. **Razzo che trapassa il muro esterno ai piani superiori** (`d4bb48a` lintello collisione sopra i varchi): da verificare dal vivo dopo gli ultimi fix.
10. **Muri tra palazzi vicini/kind 2**: vedere punti 3 e 8; `covers` ora permette kind 2 con blast e `collect` accetta muri paralleli offset ≤.55 (`2a16e2c`), `openSide` accetta muri di edifici vicini, `partyWall`/`partyHit` aprono il muro trovato e la porta nella stanza (`2a16e2c`).
11. **Detriti**: caduta fisica dal punto del colpo e mucchio a terra solo per danno terreno (`ef13b40`, `03d924c`); feedback utente positivo.
12. **Danno bazooka**: potenziato ×1,8, raggio/fori/crateri più grandi (`66b8a45`); feedback utente positivo.
13. **Buchi per terra creati dal nulla**: i crateri (`lib/craters.js`, `make()`) compaiono istantaneamente già scavati, senza effetto di formazione; sarebbe bello vedere una breve animazione procedurale (affossamento della buca in 0,25–0,4 s, polvere/fumo, detriti/lastre che saltano, suono) mantenendo le stesse regole di `geo.floor`/collisioni e senza costi per frame dopo l’animazione.
14. **Dopo aver rotto vari muri coi razzi a volte non si riesce più a saltare**: dopo una serie di breach/razzi il salto (Space) smette di funzionare senza motivo evidente; da diagnosticare (stato `falling`/`perched`/`lift`/`driver`, `parkour`, `surface`/`ledge` o reset in `controls.js`/`breach.js`) e aggiungere un test di regressione.

#### 4. Tentativi e commit del branch (cronologia)
- `9b32daa`: LOD pedoni/auto, `tex-release`, streaming, `cell-batch` `c.far`, minimappa, shader, `shatter` indice, torri/breach differiti.
- `5c9821f`, `4c7766f`: mend ripristinato; esclusione breach rooms da `seen`/`breakthrough`.
- `c2f49f1`, `5e61b38`: bazooka procedurale senza cap fisso, muri kind 2, niente eccezioni KEEP/stazione/landmark, tunnel tra edifici, pareti laterali.
- `03ecfbd`, `15aca6d`: crepe visibili entrambi i lati; allargamento brecce; aperture ovali casuali.
- `dc334db`: taglio entrambe le facce dei muri condivisi.
- `e8c8650`, `e444392`, `954b9de`, `ef13b40`, `6e059c0`: fori verticali soffitto/pavimento, `segs` H/y0, finestre nei fori, travi tagliate, heap solo terreno, propagazione foro a upper esistente, clamp soffitto.
- `470a103`, `de5913a`, `1562738` (rollback `aa821e0`), `42d37fb`: mesh custom non indicizzate, overlay cutOnly, adozione edificio venue, min lato stanza 0,6 m.
- `da81d52`, `99a37a5`, `0ae8cba`, `713fb0e`, `0ae462d`: più porte sui muri di fondo, `deeper` su tutti i segmenti, 10% stanza con persona impanicata, facciate curate via breach, aperture strappate, facciate superiori con rimozione mattoni, muri interni spessi/anneriti.
- `8881631`, `66b8a45`, `061dd1e`, `d4bb48a`, `2a16e2c`, `c8ce66d`, `d6ee408`, `f02617f`: ultimo muro inclinato/lontano, danno ×1,8, lintelli, fix `segs`/`thin`/collect offset/probe nearest/covers kind2, cut shell `aAnchor`, fix `frames nc/nr`, import `h2`, parete interna fino in cima, guardia `punch` tetto.
- `a3780bd`, `4faf8bc` e questo aggiornamento: TODO.

#### 5. Test
- **Offline verdi** (Node, senza browser; verificati dopo i merge del 29/12): `people-lod`, `crowd-lod`, `density`, `placement-traffic`, `breach-defer` 4/4, `explosion-trace` 4/4, `towers-prep` 4/4, `shatter-index` 5/5, `shaders`, `minimap-key`, `stream-life`, `cell-batch`, `tex-release`, `traffic-lod`, `tower-recut`, `perf-recorder`, `gfx`, `dynres`, `audio`, `hotspots`, `piani`, `portici-ciechi`.
- **Da aggiungere**: `test/breach-vertical.mjs`, `test/breach-shared.mjs` (fixture reale coppia offset/kind 0), `test/breach-cut.mjs` (piano dominante, layer, restore bit-esatto), test `plan-*` (registry/panels/slabs/stream-mend) quando si parte col refactor.
- **Verifica browser da fare, una sessione alla volta** (mai più Chrome/subagenti in parallelo su `archleo`): Via Brenta 3, Via Calzolari (balcone), Via Goito (bordi finestra/serrande + cielo), coppia palazzi adiacenti A/B, piani alti sopra varco, soffitto da sotto e pavimento da sopra, stanza con persona impanicata, detriti, danno bazooka. Benchmark `tools/perf.mjs`/`bench-ab` solo dopo, stessa macchina e impostazioni.

#### 6. Idee guida per chi riparte
- Partire dal **modello unico** (`plan-data`/`plan-geometry`/`plan-collision`/`plan-runtime`), non da altri fix tattici: registro superfici/faces/slab/spaces + `DamageStore/Journal`, `sync` collisioni come cache derivata (con `y0/y1` finiti e aperture per lato), cut con journal per triangolo e piano dominante, un solo hit-test/damage/commit, stanze dal footprint reale per piano.
- In ogni caso, prima di toccare codice: riprodurre dal vivo O una fixture Node con i moduli veri, aggiungere un test che fallisce, poi fix, poi test negativo; niente `scene.traverse` per breach, niente scan concorrenti, una sola sessione browser.
- Non fidarsi dei fix non verificati in browser: i punti 1–9 sono stati corretti solo offline o solo in parte.

### Distruttibilità — secondo collaudo del 29/12 (richiesta del 29/12)

Parte di `verify-destruction-fixes`. Il terreno (crateri, Crescentone) è approvato. Screenshot sul Desktop delle 19.03–19.06.

- [ ] **Muri ancora a chiazze che sfarfallano**: Piazza di Porta Ravegnana, piano terra e interni.
- [ ] **Portici senza breccia**: il portico è aria; un razzo ci passa e rompe il muro di fondo, le colonne si rompono una per una.
- [ ] **Monumenti ed edifici su misura**: rotta la facciata non deve restare lo strato dell'edificio generico, visibile e attraversabile.
- [~] **Torri**: tornare agli effetti di rottura a ogni colpo, come gli altri edifici, senza toccare il crollo che ora funziona.
- [ ] **Colonne che non si rompono**: via Indipendenza, da controllare in tutte le vie.
- [ ] **Sagome sospese** (molto migliorate, restano alcuni fili sottili: collaudo del 29/12): rompendo un pavimento interno il bordo spezzato continua in aria. Un bordo (solai, muri, ovunque) esiste solo dove c'è materiale rotto, non fuori dall'edificio né dentro un altro foro.
- [~] **Torri con le stesse brecce dei palazzi** (verificato dal proprietario): stesso aspetto (bordo, mattoni, spessore), stesse meccaniche di danno e crollo.
- [ ] **Colonne rimaste fuori**: Fontana Vecchia, San Domenico, Re Enzo, Servi, Castello di Galliera, Il Popolano, Piazza dell'8 Agosto, Porta Galliera, pilastri di stazione, Brenta, Galleria, Sala Borsa e Làbas.
- [ ] **Pavimenti e soffitti rotti dalle esplosioni vicine**: come i muri interni (approvati dal proprietario il 29/12), anche solai, pavimenti e soffitti si forano se lo scoppio è vicino.
- [ ] **Muri che restano disegnati ma si attraversano** (via Altabella, 29/12; **ancora presenti dopo la prima correzione**, via Valle d'Aosta): un muro distrutto deve sparire; ciò che si vede coincide sempre con ciò che è solido.
- [ ] **Muro invisibile nei portici dopo gli spari** (29/12): attorno alle colonne rotte non si passa più, mentre prima sì. Stessa regola: si sbatte solo contro ciò che si vede.
- [ ] **Sala Borsa dal lato di via Ugo Bassi** (29/12): dal foro si vede il retro vuoto, compaiono stanze generiche e fasce di mattoni nel vano della porta, l'uscita da dentro è nera.
- [~] **Fori delle torri durante il crollo** (verificato dal proprietario) (29/12): spariscono quando parte l'animazione; devono restare sui pezzi che cadono e sul moncone.
- [ ] **Niente stanze inventate nei luoghi fatti a mano** (29/12, portico dei Servi in via Guerrazzi e Sala Borsa): dopo i razzi compaiono pareti finte e attraversabili dentro portico e sala. Dietro un foro si vede il luogo vero o muro spesso e buio, mai nell'aria di un portico.
- [~] **Scheletro delle finestre di Sala Borsa** (29/12): il telaio va via col muro attorno (`layers/salaborsa.js`, `frames`). Il proprietario conferma che Palazzo Re Enzo, Sacro Cuore e la chiesa dei Servi si rompono. Se restano telai o sbarre sospesi altrove, segnalare il luogo.
- [ ] **Edifici curati distruttibili per regola, non uno per uno** (richiesta del 29/12): oggi il rivestimento si rompe solo dove coincide (entro 65 cm) con il perimetro della mappa. Misurato senza browser: Re Enzo 51%, San Petronio 35%, San Francesco 25%, Sacro Cuore 0%, Santa Maria dei Servi esclusa; molti altri sotto il 50%.
  - **Deciso il 29/12:** i muri si ricavano da ciò che è disegnato (piani verticali), così valgono anche per i luoghi futuri; dietro il foro di un guscio vuoto si vede muro spesso e buio, gli interni veri eventualmente più avanti.
  - **Fix alla radice:** il foro è un volume che taglia tutto ciò che è disegnato e solido lì, di qualunque luogo, senza registrazione a mano; chi vuole escludere qualcosa lo dichiara.
  - **Per i luoghi futuri:** un test che fallisce se un edificio curato ha parti non rompibili, e la regola scritta in `AGENTS.md` e `CONTRACT.md` con come si aggiunge un luogo.
  - **Criteri di accettazione:** ogni edificio curato si rompe sulle superfici esterne che si vedono; niente pezzi sospesi o attraversabili; il test lo dimostra per tutti, compresi i futuri.
- [ ] **Sala Borsa aperta, scena che cambia**: dal foro si vedono retri e bordi di finestre; avvicinandosi cambia tutto. Ciò che si vede da un foro deve essere l'interno vero, uguale da lontano e da vicino (vale per tutti i luoghi con interno).
- [ ] **Blocco del gioco**: a volte si freeza e non riparte più durante la distruzione.
- [ ] **Interni credibili**: i muri interni generati sembrano finti e troppo sottili. Devono avere spessore da muro; lo scoppio che apre la facciata entra e distrugge i tramezzi perpendicolari e gli arredi dal lato dell'esplosione, in proporzione a distanza e potenza, con collisioni coerenti (niente muri invisibili).

### Distruttibilità — esito del collaudo V3 (richiesta del 29/12)

**Collaudo del 30/12 (Leonardo):** verifica dal vivo fatta, fori nei muri a posto, sfarfallio non più visto. Anche i crateri vanno bene così.

Collaudo di Leonardo sulla 8151 (`fix/distr-v3-final`). Parte di `verify-destruction-fixes`. Vedi anche «Distruttibilità unificata — stato completo al 29/12».

- [~] **Rivedere i crateri**: approvati da Leonardo il 30/12. Nota precedente: si formano, ma forma e resa non convincono ancora. Nelle prove automatiche in Chrome headless `craters.list` è rimasto vuoto, anche sparando a terra: capire perché lì differisce dal gioco.
  - **File da guardare:** `lib/craters.js`, `lib/weapon-bazooka.js` (`burst`), `test/craters.mjs`, `test/crateri-esterni-v3.mjs`.
  - **Criteri di accettazione:** un razzo su strada, piazza e prato lascia un cratere visibile con bordo e fondo coerenti con la fisica; nessun cratere sotto i portici e negli interni; console pulita.
  - **Decisioni aperte:** cosa cambiare nell'aspetto (forma, profondità, bordo, colore), da indicare con Leonardo.
- [ ] **Indagare i fori nei muri**: nella prova automatica in via Clavature (muro con la vetrina delle due sagome) il gioco registra un'apertura nel muro, ma nell'immagine 5 secondi dopo il razzo non si vede nessun foro. Può essere il punto di vista della prova o uno strato disegnato davanti al muro che non viene tagliato.
  - **File da guardare:** `test/destr-scenarios.js` (`muro-0`), `layers/breach.js`, `lib/breach-geometry.js`, `layers/quadrilatero.js`.
  - **Criteri di accettazione:** ogni apertura registrata si vede a schermo e si attraversa; lo scenario `muro-0` mostra il foro.
- [ ] **Meno flickering sparando di sbieco**: con un tiro angolato sui muri il flickering è maggiore e le texture cambiano aspetto.
  - **File da guardare:** `lib/breach-geometry.js` (ritaglio e UV), `lib/breach-rim.js`, `layers/buildings.js` (vicino/lontano).
  - **Criteri di accettazione:** tiri a 0°, 45° e 70° sulla stessa facciata, camera in movimento: nessuna superficie che sfarfalla e texture, colore e scala invariati attorno al foro.
  - **Prove:** scenari `muro-0` e `muro-60` di `test/destr-scenarios.js`, poi a mano.
- [~] **Pelle dei danni** (31/12, passo 1 del piano dei fori, e il difetto delle bruciature mai pulite): la fuliggine non è più fatta di 24 rettangoli (restavano in aria quando il muro si apriva e non tornavano mai puliti) ma di copie dei triangoli disegnati intorno allo scoppio (`lib/damage-skin.js`), con 6/14/24 scoppi da 1.000 triangoli, intorno ai fori mattone a vista, rifatta quando lì cambia qualcosa e tolta col ripristino; anche le bruciature a terra tornano pulite da lontano (`layers/fire.js`). Prova `node test/damage-skin.mjs`; foto da guardare.
- [~] **Bordo dei fori del colore della casa** (31/12, passo 2 del piano dei fori): l’intonaco del bordo prende il colore della facciata, la fuliggine usa la stessa funzione della pelle (via la striscia e le chiazze a contorno netto), tetto del bordo per parete 8.000/16.000/24.000 triangoli secondo la qualità (`lib/breach-rim.js`, `lib/breach-geometry.js`); foto da guardare.
- [~] **Intonaco scrostato intorno ai fori** (31/12, passo 3 del piano dei fori): tra il foro e 1,4 volte il raggio, chiazze di mattone a vista con il filo scuro, solo sulle facciate dipinte della mappa e mai sui vetri; pietra e luoghi a mano solo scheggiati; niente mattone a qualità Bassa (`lib/damage-skin.js`, prova in `test/damage-skin.mjs`); foto da guardare.
- [~] **Fori dei luoghi fatti a mano e crateri meno finti** (31/12, passi 4 e 5 del piano dei fori): bordo irregolare, teste di mattone che sporgono, fondo più scuro in alto, al massimo 40 fori (si ripara il più vecchio fuori vista) (`lib/breach-curated.js`); intorno ai crateri fuliggine dal bordo sfrangiato, raggiera di terra e schegge chiare, forma invariata (`lib/craters.js`). Prova `test/curated-niches.mjs`; foto da guardare.
- [ ] **Estetica dei danni**: migliorare l'aspetto di fori, bordi, segni e crateri. Da definire insieme a Leonardo con immagini di riferimento.
- [~] **Luoghi distrutti più sporchi e realistici** (richiesta del 29/12, con la grafica della 0.5.0): oggi intorno a un foro muri, strada e stanze restano quasi puliti, con un po' di fuliggine e mattoncini. Devono sembrare davvero colpiti.
  - **Obiettivi:** fuliggine e annerimento intorno allo scoppio e sopra le aperture; intonaco scrostato con mattone a vista oltre il bordo del foro; polvere che resta su strada e pavimenti; cumuli di macerie alla base; interni in disordine (polvere, calcinacci, arredi rotti e bruciacchiati); polvere in aria per qualche secondo.
  - **Criticità:** prestazioni (niente nuove luci né `discard` nei materiali estesi, pochi disegni in più, texture piccole condivise, tetto alla quantità secondo la qualità grafica); niente segni sospesi o sfarfallanti su muri e pavimenti; `mend` pulisce tutto.
  - **File da guardare:** `lib/breach-rim.js`, `lib/breach-geometry.js`, `lib/breach-space-rooms.js`, `lib/debris-pieces.js`, `lib/craters.js`, `lib/crater-surface.js`, `layers/breach.js`.
  - **Criteri di accettazione:** dopo qualche razzo il punto si riconosce da lontano come distrutto; nessun flickering; fps senza regressioni nella stessa scena; console pulita.
  - **Decisioni aperte:** immagini di riferimento dell'autore per il livello di sporco.
  - **Vedi anche:** «Estetica dei danni» qui sopra e «Ciò che rompi diventa le macerie».
  - **Fatto il 31/12 (ramo `danni-050`, foto da guardare: `prove050/citta/distrutti1.js`):** polvere e calcinacci a terra intorno allo scoppio (`lib/damage-skin.js`); un solo cumulo per ogni apertura, luoghi a mano compresi, e le schegge ricadono quando si apre il solaio (`lib/debris-pieces.js` `heapAt`, riserva 220/480/800); nelle stanze generate arredi bruciacchiati e scaraventati, poi spostati e impolverati (`lib/breach-space-rooms.js`, `lib/breach-room.js`); nuvola di polvere dai fori nuovi (`lib/blast-fx.js`); arredi di strada entro 2 m anneriti (`layers/fire.js`). Prove: `test/damage-skin.mjs`, `test/debris-v2.mjs`, `test/breach-shock.mjs`, `test/dust-cloud.mjs`.
  - **Resta:** soffitti più neri del resto; arredi bruciacchiati negli interni fatti a mano; cumuli per le aperture dei sotterranei della stazione; prova in salita e con la neve.
- [ ] **Blocco intermittente, da tenere d'occhio**: due prove automatiche si sono piantate (CPU oltre il 100%, pagina senza risposta). Secondo Leonardo forse perché stava provando il gioco nello stesso momento; causa non verificata. Da ripetere a macchina scarica; se si ripresenta, fermare il debugger e prendere lo stack.
- **Segnalazione del 30/12 (muri interni fatti male):** dopo il bazooka, dentro un palazzo a x 895, z -529 (guardando a sud): solai sottili sospesi, grandi piani inclinati beige e bordi a scalini. Rapporto locale `reports/20261230-143753/`.

### Presa e lancio caricato della Molotov

- [x] Presa, preparazione in alto a destra, carica con la barra dei pugni e lancio al rilascio, più lontano quanto maggiore la carica (`lib/weapon-molotov.js`, `layers/controls.js`, `layers/weapons.js`). Pubblicato nella 0.4.2.

- [ ] Salto + scavalco: riuscire a superare anche le recinzioni. Obiettivo di prova: quelle tra via de’ Carracci e i binari della stazione. Per dopo. (richiesta del 27/12)
- [ ] Bazooka: animazione della ricarica tra un razzo e l’altro (un razzo alla volta è giusto, ma oggi non si vede ricaricare). Per dopo. (richiesta del 27/12)
- [~] Razzo nel sottopasso (27/12): il fotogramma precedente mostrava i getti di sangue collegati in volo; ora le esplosioni producono gocce separate, conservando macchie e pozze. Polvere, scintille e fiamme partono alla quota del colpo, limitate dal pavimento e dal soffitto; niente bagliore o detriti stradali sopra lo scoppio sotterraneo. File: `lib/{blast-fx,vehicle-fx,weapon-bazooka,blood,people-health}.js`, `layers/{binari,fire}.js`. Da verificare a mano nel sottopasso e al Kiss&Ride.
- [ ] **Coltello** (richiesta del 27/12, per la questline Pizza Mafia): arma nuova, con la skill `crea-arma`; Marco lo dà al protagonista dopo la missione 3.
- [x] **Molotov** (richiesta del 27/12, sul branch `nuovo-lavoro`, da provare): arma nuova fatta con la skill `crea-arma`. 12 bottiglie in tutto (infinite in Gioco Libero/Debug), si lancia con clic o `Q`; in mano ha la pezzuola accesa, il lancio segue un’animazione reale (gameasset.net, CC0) adattata alle braccia in prima persona. Dove si rompe: vetri verdi, scintille, fiamme, benzina accesa che si allarga in più focolai; il fuoco usa il sistema di `layers/fire.js` (brucia persone, auto che poi esplodono, alberi e arredi e lascia bruciature), non è un’esplosione. Modello “Molotov” di CreativeTrio (CC0, Poly Pizza), file invariato. Manca: la quest dei collettivi che la dà al giocatore (`{ weapon: 'molotov' }`); prova visiva finale. File: `lib/weapon-molotov.js`, `lib/molotov-throw-data.js`, `tools/bake-molotov-throw.mjs`, `models/weapons/molotov.glb`, `layers/fire.js` (`molotov`), `layers/weapons.js`, `layers/controls.js`, `CREDITS.md`, `models/CREDITS.txt`, `test/run.mjs`.
### Principio del 26/12: tutto il mondo distruttibile con la stessa fisica (`AGENTS.md`)
- [ ] Dopo la stazione: inventario di ciò che nel resto della città è ancora fisso (luoghi, locali, piazze, monumenti esclusi quelli della memoria) e passaggio ai sistemi comuni.

### Richiesta del 26/12: tutto distruttibile (stazione)
- [~] Ogni oggetto della stazione si rompe (piazzale, facciata, atrio, sottopassaggi, Kiss&Ride, AV, banchine, treni, Carracci, piazzali Ovest ed Est), senza bug; nessuna zona protetta (richiesta 26/12, anche i memoriali).
- [~] Sottopassaggi, Kiss&Ride, sala e banchine AV (sotto terra, non l'atrio dell'edificio): ora si rompono anche muri (nicchie con mattoni), pilastri e colonne (moncone), soffitti (squarcio e macerie), pareti delle scale, cartelli e ringhiere; pavimenti e gradini restano. File: `lib/binari-damage.js`, `lib/shatter.js`, `lib/weapon-bazooka.js`, `layers/binari.js`. Anche pugni e calci ora sfondano i muri (dopo 8 colpi) e staccano i parapetti delle scale mobili. Le banchine in superficie non sono state riprovate.
- [~] Guasti segnalati il 26/12 e corretti sul ramo: pavimenti rialzati, razzi sottoterra, razzi attraverso gli arredi, mappa dai treni, cartelli sui treni. Da fare: atrio (scale dove sono davvero e ciò che manca), audio muto da riprodurre.
- [~] Atrio principale rifatto dalle foto dell'utente (26/12): scala del sottopasso al suo posto (muro ovest) con lampadario e cartello, ascensore e tabaccheria, biglietteria vetrata a est, tabelloni, desk Itallo, totem, percorso tattile; ala ovest sul piazzale. Da fare: interni dei negozi sotto la pensilina. File: `lib/station-inside.js`, `lib/station-art.js`, `lib/station-model.js`, `lib/station-plan.js`, `lib/station-breakables.js`, `lib/indoor-places.js`, `layers/stazione.js`, `lib/binari-plan.js`, `layers/binari.js` (ritocchi).

### Incendi ed esplosioni (clone r2-incendi, da testare)

- [x] **«Incendi, esplosioni, esplosioni che distruggono altre cose»**: l'esplosione di un'auto ora spinge e ammacca i veicoli vicini, che prendono fuoco ed esplodono a loro volta dopo qualche secondo (al massimo 3 per incidente); butta a terra e fa scappare le persone; rovescia e rompe l'arredo, abbatte lampioni, semafori, cartelli; strappa rami o abbatte alberi, scheggia o fa crollare le colonne dei portici, apre brecce nei muri delle case, annerisce gli altri muri e l'asfalto. Il fuoco passa a siepi, arredi in legno e plastica, alberi (restano scheletri neri) e auto, si spegne da sé, la pioggia lo accorcia. Il giocatore si ferisce (bordo rosso, scossa, fischio), se è vicino cade e si rialza: non muore mai. Nei luoghi della memoria (Memoriale della Shoah, ala della stazione con sala d'attesa, lapidi e orologio, Sacrario e lapidi di Piazza del Nettuno) niente fuoco né distruzione.
  Non compresi: autobus, tram e corriere (non bruciano né si spostano), arredi degli interni, moto e bici (vengono sbalzate, non esplodono), oggetti già a terra.
  Da provare: lo scoppio provocato guidando (nei test è chiamato da codice), il suono a orecchio, i fps su un Mac scarico.
  File: `layers/fire.js`, `lib/protected.js` (nuovi), `lib/vehicle-fx.js`, `lib/vehicle-damage.js`, `lib/props-geo.js`, `layers/streetlife.js`, `layers/felling.js`, `layers/breach.js`, `layers/people.js`, `layers/audio.js`, `main.js`, `CONTRACT.md`.

### 24/12 — bus, pugni, lanci (fatto)
- Bus: urti e spinte con la stessa fisica dei pullman (`lib/transit-driving.js`, `lib/driving.js`, `layers/transit.js`). Un bus urtato resta fermo dove finisce.
- Bus e tram si ammaccano e si rompono i vetri negli urti e coi lanci (`lib/bus-damage.js`, `layers/transit.js`, `lib/driving.js`, `layers/carry.js`).
- Pugni: barcolla e si mette in guardia, cade dopo 3–4 colpi, si rialza, muore a vita finita (`layers/people.js`).
- Oggetti lanciati: danno anche quelli leggeri; fanno cadere chi è in bici o in moto (`layers/carry.js`).

- [x] Spawner veicoli col tasto Z (`layers/spawner.js`, `main.js`, `layers/controls.js`).
#### Difetti segnalati dall'utente il 25/12
- [x] Potatato: bancone di fronte all'ingresso con cassa, vetrina e scritta (layers/potatato.js).
- [x] Furgoni: il portellone posteriore gira come una ruota.
- [x] Ruote perse: moto e auto continuano come se niente fosse (devono tirare e andare male); le ruote per terra continuano a girare.
- [x] Paleotti rifatto: portineria all'ingresso, passaggio, corte interna porticata (quella della mappa), scala, sale studio al primo piano; corretto il muro lato Piazza Verdi (la stanza bucava la facciata). Fonti: pieghevole Unibo con pianta del primo piano, foto Affluences; posizione di scala e passaggio e le facciate della corte sono nostre (`layers/paleotti.js`, `lib/luoghi-kit.js`).
- [ ] Braccia in prima persona: per i pugni diventano piccole / non si vedono dopo moto o mappa (utente su Chrome; non riprodotto in Chrome/Firefox di test: serve una schermata).
- [x] Persone colpite: cadono borse, telefono, cappello, bicchiere, trolley; poi li raccolgono (lib/dropped.js, layers/people.js).
- [x] Audio scooter: minimo e accelerazione ora diversi (lib/engine-two.js); il "taglio" non riprodotto, aggiunte protezioni.
- [x] Bici: nel suono si sente una persona che canta.
- [x] Oggetti degli artisti in Piazza Verdi: ora fisici, si prendono e volano (layers/studentlife.js).
- [x] Stazione: persone immobili e immortali.
- [x] La Torinese: distesa arretrata verso il palazzo, via dalla linea A (lib/caffe-data.js).
- [x] Minimappa: mostrare le icone dei luoghi (senza scritte).
- [x] Sottopassi della stazione: con qualsiasi mezzo abbastanza stretto si scende e si risale (lib/binari-drive.js, layers/binari.js, lib/driving.js).
- [x] Modernissimo: nessuno cammina più sul vuoto della scala (lib/pits.js, anche in stazione), i mezzi scendono, la gente dentro si muove ed è colpibile.
- [x] Torre degli Asinelli: strombature delle finestre montate al rovescio, si vedeva attraverso il muro (lib/asinelli-model.js).
- [x] Persona presa con G: due corpi (25/12: per l'utente è risolto, col corpo unico).
- [x] Il corpo del personaggio è diverso da quello che tira pugni e calci.
- [x] Entrando in auto compare una figura al posto di guida, brutta da vedere.
- [x] Auto che esplodendo diventa «infinita» (`lib/vehicle-fx.js`).

#### Stanotte (24→25/12): stato

**Online, da provare (Leonardo)**
- [x] Guida in tre dimensioni: l'auto guidata è sempre un corpo rigido cannon-es (rollio, beccheggio, salti, ribaltamento; `lib/rollover.js`). Rollback: `git revert 1eb6381`.
- [x] Uscita animata da un'auto sul fianco o sul tetto; risalendo si raddrizza (`lib/boarding.js`, `lib/driving.js`).
- [x] Pezzi che si staccano su tutte le auto (portiere, cofano, bagagliaio, specchietti, tetto, paraurti, ruote, vetri); bruciate annerite; bus di linea che si inclinano (`lib/model-cars.js`, `vehicles.js`, `vehicle-damage.js`, `vehicle-fx.js`).
- [x] Visuale in prima persona delle auto a modello rifatta (utente: «non vedo nulla»): interno del modello, occhi sopra il volante, tetto alzato per chi guida, volante che gira, mani e strumenti (`lib/model-cars.js`, `lib/fp-cockpit.js` `modelCockpit`, `layers/firstperson.js`, `lib/driving.js`). Vale per ogni veicolo nuovo.
- [x] 37 auto a modello (25 nuove dalle collezioni «premium» di Vinish.Dev, CC BY 4.0), file compressi con `tools/build-vehicles.mjs` (le 12 di prima da 19 a 5 MB), copie lontane in un solo BatchedMesh per materiale, caricamento a pezzi (`lib/model-cars.js`, `lib/vehicles-ai.js`, `layers/traffic.js`, `models/cars/`).
- [x] 21 due ruote a modello (5 scooter e motorini, 6 moto, 6 bici, 2 cargo bike, 2 monopattini; Vinish.Dev CC BY 4.0, `models/bikes/`): manubrio che sterza con la ruota, pedivelle e pedali, pezzi che si staccano, posa di chi guida misurata su ogni modello, visuale in prima persona col manubrio vero, in traffico, in sosta e nel menu Z a gruppi. Restano col corpo vecchio le bici RideBolo (hanno i loro colori) e le bici ferme nelle rastrelliere.
- [x] 5 furgoni (anche consegne e posta) e 3 camion a modello (Vinish.Dev CC BY 4.0): in traffico, in sosta e nel menu Z, con portelloni, porta scorrevole, serranda, sponda e cassone che cedono negli urti. I corpi vecchi di furgone e camion non compaiono più (restano solo alla qualità più bassa, sui telefoni, come per le auto). Copie lontane delle due ruote alleggerite (4-8 volte).
- [x] Prima persona ancora coperta in diverse auto: in mezza città (z > 0) le ruote non trovavano la strada e l'auto guidata affondava di 22 cm (`lib/rollover.js`), più cruscotti e padiglioni ora abbassati/alzati per chi guida (`lib/model-cars.js`).
- [x] Più traffico ovunque (`lib/density.js`, `lib/vehicles-ai.js`).
- [x] Stessa auto, stesso clacson (`layers/audio.js`). Dentro un edificio si resta dentro (`lib/geo.js`, `lib/driving.js`).
- [x] NPC meno paurosi; il gelato non apre più il menu Esc; «Metti via» sul tasto X.
- [x] Changelog nel menu, PR verso `develop` e release GitHub (`CHANGELOG.json`, `tools/changelog.mjs`, `.github/`). Sito in HTTPS obbligatorio.

- [x] **Salaborsa, soglia e arco del bar**: sugli scalini e nel primo mezzo metro dentro la porta non si vede più la sala «da fuori» con la città tagliata (si passa alla sola sala quando gli occhi superano il muro, anche uscendo); l’arco fra l’uscita di via Ugo Bassi e il bar ha pavimento e spallette (prima: buco e non si passava); Z non crea veicoli invisibili dentro. File: `layers/salaborsa.js`, `lib/salaborsa-model.js`, `layers/spawner.js`.

**In corso (agenti)**
- [ ] Veicoli: prima persona che si veda bene in ogni veicolo; 30 auto, 5-6 scooter, 4-5 moto, 5 bici, 3 furgoni, 2 camion, cargo e monopattini.
- [x] Piazza Verdi: la maggior parte delle colonne non si rompe ancora. Fatto: tutte le 293 colonne e pilastri tra San Giacomo Maggiore, Piazza Verdi, le vie attorno e Piazza Scaravilli si rompono (in auto e a pugni, ~10 colpi): rompibili ora anche Scuderie Bentivoglio, portico di San Giacomo Maggiore e Scaravilli; soglie abbassate (un'auto a ~45 km/h basta); tolte le 11 colonne invisibili di Scaravilli. Resta fisso il chiostro interno del Conservatorio. **Da vedere dall'utente.** File: `layers/colonne.js`, `layers/controls.js`, `lib/places-chiese.js`, `lib/places-scaravilli.js`.
- [x] Musica in giro (Scaravilli ecc.): vera techno / hard techno da brani liberi scaricati (CC0 o CC BY, con crediti), al posto di quella sintetizzata. Fatto: 7 brani CC BY (netlabel ON-Mix e Zimmer, 130–140 BPM) per il set, 5 loop di 8 battute per le casse in strada. **Da ascoltare a orecchio.** File: `layers/rave.js`, `layers/audio.js`, `layers/nightlife.js`, `layers/controls.js`, `sounds/rave-*`, `sounds/beat-*`, `sounds/CREDITS.txt`.

**In coda, uno alla volta**
  - [x] **Unione** = sala studio UNIone, via Azzo Gardino 33 (l'unica sala studio con questo nome nell'elenco Unibo; non è in via Zamboni): fronte da foto, sala al piano terra con tavoli, sedie su cui sedersi, studenti, custode; in mappa tra «Biblioteche e sale studio». Interno di fantasia (nessuna foto della sala). File: `lib/luoghi-kit.js`, `lib/luoghi-fronts.js`, `layers/unione.js`, `layers/poimenu.js`, `lib/portico-trim.js`, `main.js`.
  - [x] **Paleotti**: via Zamboni 25, fronte e sala da foto (Affluences), pianta Unibo (le sale sono al primo piano): portale, atrio, scala vera con corrimano, sala di lettura al primo piano con soffitto a travi, banconi con schermi e lampade, sedie su cui sedersi. Scala e divisione degli spazi nostre; solo una delle molte sale. File: `layers/paleotti.js`, `lib/luoghi-fronts.js`, `main.js`.
  - [x] **Bigiavi**: via delle Belle Arti 33, ingresso dal fronte cieco, atrio con prestito, sala di lettura sul retro ricostruita dalla foto della biblioteca (pavimento rosso, soffitto a pannelli con lucernari tondi, pareti lattescenti, tavoli e sedie arancio). Facciata e atrio di fantasia (nessuna foto). File: `layers/bigiavi.js`, `lib/luoghi-fronts.js`, `lib/portico-trim.js`, `main.js`.
- [x] Bar Maurizio e 2-3 ristoranti in via San Vitale (Potatato, Pizza Mafia…): interni veri, sulla mappa.
- [ ] Portiere delle auto più fisiche: si aprono, sbattono e si staccano urtando oggetti.
- [x] Paleotti: il pavimento del piano di sopra non era disegnato (ora ogni piano rialzato di `lib/luoghi-kit.js` si disegna da sé).
- [x] Corpo in prima persona: buco fra bacino e cosce (trasparenza della texture e stoffa a una faccia; `lib/fp-kit.js`, `lib/fp-fight.js`).
- [x] Braccia che spariscono: chiusi quattro casi trovati nel codice (pugni sotto la stazione e in Salaborsa, braccia nascoste senza sostituto, oggetto in braccio non lasciato, strati spenti per errori sparsi o rimasti visibili dopo la mappa). Causa del caso segnalato (braccia che si spostano o spariscono lontano da Piazza Maggiore): il materiale dei pugni in `lib/fp-fight.js` perdeva `NO_TERRAIN` e veniva alzato una seconda volta della quota del suolo. Corretto e provato a quota 0, -11 e -15 m; riprodotto e confermato dall'utente.
- [x] Lanterne da parete sospese in Piazza Verdi: riappoggiate alla facciata (`tools/patch-lanterns.mjs`, `data/lamps.json`).
- [x] Telefono mentre si picchia: tre mani. La mano del telefono (o del cibo/sigaretta) non sferra pugni; con tutte e due occupate resta il calcio (`lib/fp-fight.js`, `layers/controls.js`, `layers/firstperson.js`).
- [x] Parvenza: numero di eventi sull'icona; notifica in basso a destra (stile GTA 6) quando compare un evento; quell'angolo è delle notifiche (eventi, messaggi...).
- [x] Attribuzioni OpenStreetMap e DTM via dallo schermo di gioco: solo nei Crediti.
- [x] Foto estesa: il personaggio tiene il telefono a braccio teso (autoscatto), si vede che sta facendo una foto.
- [x] Foto estesa: il personaggio guarda ciò che si inquadra e ha un telefono vero in mano (`lib/held-phone.js`).
- [x] Paleotti: la panchina davanti al passaggio dell'ingresso va spostata.
- [ ] **Prossimo giro:** animazioni di ballo per i passanti (per esempio a Scaravilli) e per il giocatore, con un menu di emote da cui sceglierle.
- [x] Calcio guardando in basso: non si vedeva, le gambe restavano ferme.
- [x] **App del telefono «Scroll»**, una lista di meme presi dalla pagina Instagram «italypilled» (è la pagina dell'utente). Deciso: niente API Meta; l'utente fornisce lo ZIP dell'esportazione di Instagram (contenuti/post, JSON) e i post vanno nel repo separato `italypilled-memes`; a ogni avvio il gioco ne pesca 100 diversi. Fatto e caricati 3.666 post; pubblicato. Like (salvati sul dispositivo) e tasto «manda» aggiunti.
- [x] **Auto meno fragili contro pali e arredi** — tre volte più resistenti agli urti con pali, alberi, arredi e oggetti caduti (muri e altri veicoli come prima). File: `lib/vehicle-damage.js`, `lib/driving.js`, `lib/lying.js`. Con la scritta «Nessun post salvato» in Scroll.
- [x] **Mirino e changelog** — niente mirino sui veicoli; se la versione è cambiata dall'ultima partita, il changelog si apre dopo il caricamento. File: `layers/controls.js`, `main.js`.
- [x] **Accovacciarsi e aggrapparsi** — `C` per accovacciarsi; saltando verso un ostacolo alto ci si aggrappa e lo si scavalca, con animazioni prese in rete (licenza libera). Fatto, da provare: `C` con il corpo che si piega, e arrampicata sopra veicoli, arredi e ostacoli fino a 3 m (`lib/parkour.js`), con movimento calcolato; mancano le animazioni motion capture e le mani che si aggrappano.
- [x] **Scivolata e slancio in volo** (richiesta: «se premo C dopo aver saltato dopo una corsa, si accovaccia in volo ma continua col momento di prima… se premo C mentre sto correndo, fa una scivolata… finita la quale rimane in crouch»). Fatto, pubblicato: animazione Quaternius UAL2 (CC0); `lib/slide.js`, `lib/slide-data.js`, `tools/bake-slide.mjs`, `layers/{controls,firstperson,audio}.js`. Manca un suono di strisciata; niente tasto su telefono.
- [ ] **Copisterie-armeria** (richiesta del proprietario): «In copisteria puoi acquistare di tutto! Appunti, videolezioni, bombolette spray, armi…». Le copisterie diventano le “armerie” di roba illegale del gioco: si entra, si vede il banco con la merce e si compra (appunti, videolezioni, bombolette spray, armi).
- [x] **Balconi, tende, grondaie, insegne che cadono** con le esplosioni (`lib/portico-trim.js`, `layers/buildings.js`): da provare.
- [x] **Tram che deragliano** per esplosioni e urti (`layers/transit.js`; non il tram guidato dal giocatore): da provare.
- [x] **Palazzo degli Strazzaroli** (i “muri senza facciata” di Piazza della Mercanzia): facciata disegnata a mano senza portico (`lib/places-ravegnana.js`, `lib/places-ids.js`, `tools/patch-strazzaroli.mjs`, `data/`), tabaccheria nella sua bottega (`layers/tobacco.js`). Pubblicato nella 0.1.0.
- [x] **Tram deragliato fisico**: urta pali, alberi, veicoli, persone e muri, e si danneggia (`layers/transit.js`). Pubblicato nella 0.1.0.
- [x] **Campane** ogni 3 ore di gioco (`layers/church-bells.js`).
- [x] **Streaming dei danni**: allontanandosi (e senza guardare) torri, muri, macerie e oggetti rotti tornano com'erano e liberano memoria; le macerie lontane non si disegnano. (`layers/mend.js`, `layers/breach.js`, `lib/breach-wall.js`, `layers/towers.js`, `lib/towers-*.js`, `lib/shatter.js`, `lib/holes.js`). Pubblicato nella 0.1.0.
- [ ] **Veicolo trivella** (richiesta del proprietario): parcheggiata in qualche cantiere; si guida e si usa per trivellare nelle case e scavare un tunnel.
- [x] **Accovacciarsi e aggrapparsi** — `C` per accovacciarsi; saltando verso un ostacolo alto ci si aggrappa e lo si scavalca, con animazioni prese in rete (licenza libera). Fatto, da provare: `C` con il corpo che si piega, e arrampicata fin sopra veicoli, arredi ed edifici fino a 32 m (`lib/parkour.js`), con movimento calcolato; mancano le animazioni motion capture e le mani che si aggrappano.
- [x] **Tunnel nei palazzi** (fatto al piano terra, da provare: `layers/breach.js`, `lib/breach-room.js`; l’uscita sul retro non si apre sempre) (richiesta del proprietario): i razzi devono distruggere anche le pareti interne delle stanze aperte, stanza dopo stanza, fino a uscire dalla facciata opposta. Ogni stanza generata proceduralmente e diversa: cucine, camere, bagni, salotti, sgabuzzini e altro, con mobili fisici.
- [x] **Ombrelli** — non devono sparire quando si colpisce chi li tiene: cadono e restano oggetti fisici; cercare un modello 3D più bello. Fatto, da provare: cadono con chi li tiene, restano a terra e il proprietario li riprende; modello nuovo disegnato (`lib/umbrella-geo.js`), nessuno scaricabile con licenza adatta.
- [x] **Fluidità e figure sui mezzi appena caricato il gioco** — lavoro recuperato da una copia locale: meno invii ripetuti alla scheda grafica (`lib/gl-cache.js`), detriti, alberi e fiamme preparati in anticipo (`lib/prewarm.js`), figure sedute disponibili dal primo fotogramma (`lib/riders.js`). In `develop`, da provare.
- [x] **«Scroll»: video automatici e meme salvati** — i video partono quando sono sullo schermo e si fermano quando li si scorre via (tolta la scritta sotto); tasto «Salva» sotto ogni meme e raccolta «Salvati» in alto a destra. File: `lib/phone-scroll.js`.
- [ ] **FUTURO (con il multiplayer): «Scroll» tra amici** — mandare un meme agli amici dal tasto «manda»; like per ogni meme condivisi tra i giocatori, con il conteggio sotto ciascuno. Ora i like restano solo sul proprio dispositivo.

### Scalini, ingressi per i veicoli, Modernissimo e Piazza Verdi rompibili (clone r2-ingressi)

- [x] **Scalini**: una sola legge per tutti i veicoli (`lib/treads.js`); auto salgono fino a ~25 cm, bus 12 cm. Regola in CONTRACT.md, controllo in `tools/check-steps.js`.
- [x] **Modernissimo**: la pensilina si rompe a pezzi (montanti, copertura per campate, vetri, muro rosso, ascensore); l'interno è invariato.
- [x] **Colonne di Piazza Verdi** (arcata del Teatro Comunale) rompibili come quelle dei portici.
- [ ] Vetrine e porte strette (Freud, tabaccherie, Torinese, Bar Romano) non si rompono: ci passano scooter e moto, non le auto. Torre Asinelli, Salaborsa: nessun passaggio per veicoli.
- [ ] Chiostro del Conservatorio: le sue arcate restano fisse.
  File: `lib/treads.js`, `lib/canopy-break.js`, `tools/check-steps.js` (nuovi), `lib/driving.js`, `lib/vehicle-hit.js`, `lib/transit-driving.js`, `lib/physics.js`, `lib/props-physics.js`, `lib/stunts.js`, `lib/geo.js`, `lib/unstick.js`, `lib/places-verdi.js`, `lib/autostazione-poles.js`, `layers/traffic.js`, `layers/transit.js`, `layers/controls.js`, `layers/firstperson.js`, `layers/colonne.js`, `layers/modernissimo.js`, `CONTRACT.md`.

### Persona presa in spalla (clone r2-spalla)

- [x] **«Le persone che prendo con G devono essere prese IN SPALLA»**: presa da pompiere (ci si china, si solleva, si carica sulla spalla destra; gambe davanti tenute dal braccio, busto e testa dietro), si cammina senza correre, `G` posa accucciandosi, `E` lancia dalla spalla; in modalità foto il personaggio regge il corpo. Il corpo è posato, non simulato, finché lo si tiene. Portatore da mocap CMU (115_07, 69_75, 113_26); in CMU non c’è una clip di persona trasportata, il corpo è animato a mano. I bambini non si prendono.
  Limiti: nei sottopassi della stazione la persona non si vede (i livelli sotterranei non disegnano le persone) e non si può posare; Salaborsa non provata.
  File: `lib/shoulder.js`, `lib/carry-data.js`, `tools/bake-carry.mjs`, `tools/mocap.mjs` (nuovi), `tools/bake-getup.mjs`, `layers/carry.js`, `layers/people.js`, `lib/ragdoll.js`, `layers/firstperson.js`, `layers/controls.js`, `README.md`, `CONTRACT.md`.

### Prendere, posare e lanciare oggetti e persone (clone r2-prendere, da testare)

- [x] **«Prendere con E oggetti o persone da terra, per poi lasciarle o lanciarle con abbastanza forza»**: si guarda una persona caduta o un oggetto e si preme E (G per sedie e arredi in piedi quando E serve a sedersi o ad altro); braccia in prima persona; E posa, clic o Q lancia. Fino a 5 kg con una mano, fino a 45 kg con due, persone in braccio (si cammina piano), 45–140 kg si trascinano, oltre non si alza. Ciò che è lanciato colpisce persone, veicoli e vetrine secondo la quantità di moto. Nel gioco non esistono persone morte: si prendono quelle cadute.
  File: `layers/carry.js`, `main.js`, `layers/controls.js`, `layers/people.js`, `lib/ragdoll.js`, `lib/lying.js`, `lib/indoor.js`, `layers/streetlife.js`, `layers/destruction.js`, `layers/sit.js`, `layers/firstperson.js`, `CONTRACT.md`.

### Magnum

- [x] Le gomme sgonfie devono peggiorare moderatamente sterzo, aderenza e velocità, senza rendere l'auto quasi inguidabile; verificare con una e più gomme.
- [x] Correggere anche la presa della mano destra sul bazooka durante la corsa, mantenendola sul punto di impugnatura mentre oscilla. FATTO in stage: la mano avvolge l'impugnatura in corsa (`lib/weapon-bazooka.js`); da provare nel gioco.
- [x] Le ruote colpite si sgonfiano visibilmente; il sangue resta nell'abitacolo e, rubando un'auto con il guidatore morto, il giocatore ne estrae il corpo prima di salire. Riprovare e correggere corsa e ricarica.
- [x] Stato stage: deformazione delle gomme e macchie provate in scena isolata su un modello 3D e shader dei veicoli procedurali compilato; estrazione del conducente verificata con simulazione isolata. La prova completa della città in Chrome headless scade in caricamento. Ricarica, mani e presa del bazooka richiedono ancora verifica in movimento e qualità visiva; non pubblicare come completate.
- [x] Correggere ricarica cercando animazioni online, mano in mira, particelle dalla volata, rinculo della visuale e corsa a una mano con oscillazione orizzontale ben visibile. FATTO in stage: ricarica scritta a mano (tamburo che si apre, bossoli, caricatore rapido inserito dalla mano sinistra con IK, chiusura) su braccia riggate; `lib/fp-rig.js`, `lib/weapon-magnum.js`. Da provare nel gioco.
- [x] Migliorare braccia e mani con modelli 3D ridistribuibili: impugnatura a una mano, due in mira con transizione fluida, corsa a una mano simile al bazooka; aggiungere effetti e integrare la grafica presente su develop. Verificare visivamente nel gioco. FATTO in stage: braccia Cransh (CC BY) con l'arma figlia della mano destra, IK a due ossa per la sinistra, una mano senza mira, due in mira, corsa di traverso sul petto.
- [x] Magnum scarica: al clic sinistro riprodurre un clic meccanico udibile; verificare anche la caduta con un solo colpo e gli occupanti dei veicoli.
- [x] Rendere colpibili dalla Magnum anche piccioni e animali presenti nel gioco.

- [x] Magnum: modello e audio sostituiti, mira con zoom e clic sinistro verificati in scena isolata; restano da completare e provare ricarica realistica, mani, impatti su vetri, ruote e occupanti e prova completa nel gioco. File: `lib/weapon-magnum.js`, `layers/{weapons,controls,audio}.js`, `models/weapons/`, `sounds/`, crediti, test e changelog.

- [ ] Magnum, rifiniture: scheggie di legno vicino al manico a metà ricarica (le dita attraversano il legno); posa delle dita della mano sinistra in mira (usa ancora quella della Glock); luce e ombre da riguardare di notte.

### Calci e combinazioni (branch calci)

- [x] **Calci contestuali e combo** (tasto destro, touch: Punch tenuto premuto): basso / spinta / corpo / alto secondo la mira; jab-cross-calcio, spinta-diretto, jab-low-cross, gancio-low, question mark (spinta poi di nuovo calcio). Scritto ma non provato: solo controllo di sintassi.
  Da provare a mano/orecchio: forma della gamba nei quattro calci (è il calcio frontale CMU piegato a mano), soglie della mira testa/busto/gambe, finestra delle combo, suoni, inciampo da low kick, spinta su auto e moto, muri, touch (pressione lunga su iOS/Android), tasto destro su trackpad.
  File: `lib/fp-fight.js`, `layers/{controls,people,audio}.js`, `lib/{hit-react,vehicle-punch,station-crowd}.js`.

- [x] **Sangue più abbondante e fluido**: fiotti a fili con velocità ereditata, gravità e attrito, schizzi orientati su terra e muri (con colature), pozze che crescono e si fondono, gocciolio dai feriti. Viste in headless due scene prima dell'ultimo ritocco allo spessore delle gocce; mai viste le macchie sui muri. Poi rifatto come liquido (capsule fuse e a filamenti, bordi a menisco, riflessi del cielo, quantità molto maggiore): mai provato, solo sintassi. Da provare a mano: che gli shader compilino, aspetto, quantità, muri e portici, pendenze, notte, prestazioni nelle mischie.
  File: `lib/blood.js`, `lib/people-health.js`.

- [x] **Dropkick** (tasto destro in aria): volo da mocap CMU 90_07 adattato a due piedi, caduta di schiena e rialzata; non provato, solo sintassi. Da provare: forma del corpo in prima persona e in foto, telecamera, colpo su persone, auto e muri, al chiuso. Su touch manca il salto, quindi non si può fare.
  File: `lib/dropkick.js`, `lib/dropkick-data.js`, `tools/bake-dropkick.mjs`, `layers/{controls,people}.js`.

### Rosa completa delle armi

- [ ] **Definire la rosa completa delle armi**: nove posti nella ruota. Già pensati: Magnum, molotov, coltello, mazza da baseball, mitra e bazooka (il bazooka arriva dalla storia principale: arma militare fornita da poliziotti infiltrati nella frangia violenta del collettivo e poi usata per far cadere le Due Torri; vedi la voce «Storia principale: bazooka, complotto e titoli» e `quest/manifestazione/descrizione-generale.md`). Restano tre armi da scegliere, con funzione, provenienza narrativa e missione/questline in cui si ottengono.

### Armi e bazooka (branch bazooka)

- [x] **«Il bazooka, prima arma»**: nell'inventario di tutti fin dall'inizio, munizioni infinite, rotellina fra le armi (0 mani/pugni, 1 bazooka); distrugge persone, pavimento (cratere), palazzi, veicoli, arredi. Modello preso in rete con licenza libera. Sistema fatto per aggiungere altre armi (`layers/weapons.js`).
  Limiti: monumenti, palazzi storici e muri alti non si aprono (bruciatura e macerie); bus e tram si ammaccano ma non esplodono; niente cratere su ponti, pavimentazioni rialzate e interni; da provare a mano con mouse e trackpad, i suoni a orecchio, e il touch.
  File: `layers/weapons.js`, `lib/weapon-bazooka.js`, `lib/craters.js`, `models/weapons/`, `sounds/rocket-*.mp3`, `layers/{controls,fire,breach,audio,tobacco,firstperson,streets,terrain}.js`, `main.js`.

- [x] **Torri abbattibili col lanciarazzi** (richiesta del proprietario, branch `torri`): tutte le torri e i campanili isolati della mappa (`k === 'tower'`) contano i razzi per altezza e lato, si crepano e si spezzano dove sono più colpite, cadendo da quella parte (un solo corpo sul cardine fino all’urto, poi tronconi e macerie che restano; le case sotto sfondate con lib/towers-crush.js). Nessuna notifica. Fatto, da provare a mano. Limiti: la torre resta abbattuta fino al ricaricamento; le macerie sui tetti e i tronconi a riposo sono solo in parte calpestabili; si sfonda dal tetto, non fino al piano terra; massimo 64 varchi insieme (poi il più vecchio si richiude); gli Asinelli abbattuti non si scalano più.
  File: `layers/towers.js`, `lib/towers-{list,cut,fall,fx}.js` (nuovi), `layers/{asinelli,fire}.js`, `lib/{indoor,weapon-bazooka}.js`, `main.js`.

### Lotta realistica (clone lotta)

- [x] **«Creare animazioni di lotta realistiche… ora sono troppo molli, gommose, finte, e meccaniche»**: in prima persona braccia e gamba vere (dal personaggio Rocketbox, pugni chiusi) mosse da mocap CMU di boxe e calcio frontale; combinazione diretto, diretto, gancio, montante, calcio; arresto all'impatto e contraccolpo della visuale. Chi è colpito reagisce per zona (testa, busto, gambe) e direzione: testa e busto scattano (molle smorzate), arretra con passi veri (piedi fermi a terra, gambe risolte dai piedi), si copre con le braccia (non alza più il pugno), cade dopo più colpi. Panico solo per chi è vicino. Suoni registrati per tipo di colpo, voce e respiro, caduta. Osso in più non aggiunto: nel vertex shader la schiena ora si piega e torce per gradi e le spalle si alzano.
  Da fare: in terza persona (modalità foto) il giocatore non mima i colpi; le mani di chi si copre restano aperte; reazioni non da mocap (CMU non ha colpi subiti); provare l'audio a orecchio e su telefono; a terra la posa di caduta resta quella del ragdoll di prima.
  File: `lib/fp-fight.js`, `lib/fight-data.js`, `lib/hit-react.js`, `tools/bake-fight.mjs`, `models/people/Male_Adult_04-fists.glb` (nuovi), `tools/bake-people.py`, `lib/first-person-arm.js` (tolto), `layers/people.js`, `layers/controls.js`, `layers/audio.js`, `layers/pigeons.js`, `lib/people-shader.js`, `lib/people-health.js`, `sounds/`.

### Munizioni perforanti per il bazooka (richiesta del 29/12)

- [ ] **Aggiungere razzi perforanti capaci di scavare un palazzo da parte a parte.** Il razzo apre un varco nella facciata, attraversa le pareti interne lungo la traiettoria e, se ha ancora capacità di perforazione, esce dalla facciata opposta. Esplode una sola volta raggiunto il limite. I razzi normali continuano a esplodere al primo impatto.

  - **Criteri di accettazione**
    - In un edificio sottile si vedono i fori di entrata e uscita allineati. In uno più profondo il razzo esplode all’interno e lascia intatte le pareti oltre il raggio dello scoppio.
    - Un varco già aperto non consuma perforazione. Un muro condiviso tra due palazzi conta una volta sola. Ogni foro visibile coincide con le collisioni e si ripara con `mend`.
    - Detriti a ogni perforazione, un solo boato finale e nessun danno attraverso solai integri.
  - **Prove** — Estendere `test/explosion-trace.mjs`, provare dal vivo su due palazzi adiacenti e ripetere il tiro nello stesso varco. Verificare console pulita, budget di `CONTRACT.md` rispettati e `node test/run.mjs` verde.
  - **File da guardare** — `lib/weapon-bazooka.js` (`march`, `fly`, `burst`), `layers/breach.js`, `layers/fire.js`, `layers/mend.js`. Vedi anche «Distruttibilità unificata — stato completo al 29/12».
  - **Da tarare** — Limite di profondità o numero massimo di muri attraversabili prima dello scoppio.

### Distruttibilità — cedimenti, materiali e reazioni degli NPC (richiesta del 29/12)

- [ ] **Integrità strutturale.** Collegare muri portanti, colonne, travi e solai ai loro appoggi nel modello unificato. Ricalcolare solo la parte interessata dal danno. In una prova con due appoggi sufficienti anche singolarmente, tolto il primo il solaio regge, tolto l’ultimo cade con gli elementi fissati. Il palazzo adiacente resta stabile se ha sostegni indipendenti.
- [ ] **Propagazione fisica.** Una porzione di solaio che cade può sfondare quello sottostante. Registrare un solo danno per impatto reale nel registro comune, con energia decrescente. I frammenti decorativi non innescano altri cedimenti. Ripetere la prova con un solaio resistente e verificare che arresti la caduta senza danni al piano inferiore.
- [ ] **Materiali differenziati.** Definire resistenza, massa, rottura e detriti per vetro, legno, laterizio e cemento armato. Usare gli stessi dati per urti, razzi e crolli. A pari spessore e impulso, verificare un caso in cui il vetro si frantuma, il laterizio si apre e il cemento si scheggia ma resta solido. Conservare il moltiplicatore ×1,8 una sola volta.
- [ ] **IA adattiva.** Aggiornare i percorsi locali di pedoni e polizia quando si apre, si ostruisce o si ripara un passaggio. Inseguimento di prova tra due cortili con un varco più breve della strada normale. Gli agenti lo usano solo se largo e alto abbastanza e con pavimento continuo. Dopo un crollo o `mend` cambiano percorso senza attraversare muri o cadere nei fori.
- [ ] **Affidabilità.** Automatizzare una prova ripetibile con almeno 1.000 impatti tra facciate, muri condivisi e solai, alternando urti d’auto, razzi, uscita e rientro dalla zona e `mend`. Confrontare mesh, collisioni e percorsi dopo ogni ciclo. A ripristino completo nessuna stanza duplicata, parete invisibile o parte sospesa, salto funzionante e conteggi di geometrie e corpi stabili dopo il riscaldamento.

  - **Vincoli comuni** — Derivare mesh, collisioni e percorsi dallo stesso registro dei danni. Rispettare `geo.floor(x,z,y)`, `otherLevel` e `geo.addStorey` nei sotterranei. Nessuna scansione dell’intera città né allocazioni per frame.
  - **File da guardare** — `layers/breach.js`, `layers/mend.js`, `lib/breach-wall.js`, `lib/towers-fall.js`, `lib/physics.js`, `lib/shatter.js`, `lib/geo.js`, `layers/people.js`, `lib/crowd-nav.js`. Su `feat/distr-all` anche `lib/breach-store.js`, `lib/breach-spaces.js` e `lib/breach-geometry.js`.
  - **Prove comuni** — Estendere `test/explosion-trace.mjs` e aggiungere test per appoggi, percorsi e cicli di ripristino. Verificare `node test/run.mjs` e provare dal vivo su due palazzi adiacenti e sotto i portici. Console pulita, budget di `CONTRACT.md` rispettati a qualità 2, nessun picco oltre 25 ms.
  - **Vedi anche** «Distruttibilità unificata — stato completo al 29/12» e «Munizioni perforanti per il bazooka».

### Ciò che rompi diventa le macerie (richiesta del 29/12)

- [ ] **I pezzi che cadono sono quelli tolti dal muro**, come in Red Faction: Guerrilla. Oggi il foro sparisce e a parte compaiono mattoncini generici.

  - **Obiettivi:** pezzi con la forma del foro, lo spessore del muro e la facciata dipinta; insieme riempiono il buco (la «massa» si conserva); i più grossi si spezzano ancora toccando terra; resta un cumulo su cui si cammina.
  - **Come (proposta):** spezzare la sagoma del foro, già nota, in 10–30 pezzi; fisica con Rapier; appena fermi, fonderli in un cumulo statico che quasi non pesa.
  - **Fuori portata:** migliaia di pezzi sempre mobili e rompibili all'infinito; calcolo degli sforzi su tutta la città.
  - **Criticità:** prestazioni (tetto ai corpi attivi, legato alla qualità grafica, niente allocazioni per frame); niente pezzi sospesi o che bloccano il passaggio; `mend` rimuove tutto; vale su ogni piano (`geo.floor(x,z,y)`).
  - **File da guardare:** `lib/debris-pieces.js`, `lib/breach-store.js`, `lib/breach-rim.js`, `layers/breach.js`, `lib/physics.js`.
  - **Criteri di accettazione:** dopo un razzo si riconoscono i pezzi del muro colpito; il cumulo resta; fps come prima quando tutto è fermo; console pulita.
  - **Primo passo:** prototipo su un solo muro, dopo la 0.4.3 e l'ottimizzazione, da approvare per resa e peso.
  - **Vedi anche:** «Crollo dei palazzi per mancanza di sostegno»: usa gli stessi pezzi, più grandi; questo viene prima.

### Crollo dei palazzi per mancanza di sostegno (richiesta del 29/12)

- [ ] **Un palazzo senza più appoggi viene giù**: oggi i palazzi normali si bucano (muri, tramezzi, solai) ma ciò che sta sopra resta in aria anche se sotto non c'è più niente; solo le torri crollano, contando i colpi. Il crollo deve nascere da **quello che regge**, come in Red Faction: Guerrilla: togli i sostegni di un pezzo e quel pezzo cade.

  - **Obiettivi (ciò che vede chi gioca):**
    - Sfondo quasi tutto il piano terra di un lato: la parte sopra cede e crolla; il resto del palazzo resta in piedi.
    - Sfondo tutti i sostegni: viene giù il palazzo intero, piano dopo piano.
    - Un foro normale, una finestra o pochi colpi non fanno crollare niente.
    - Prima del crollo ci sono segnali (crepe, polvere, scricchiolii) e un attimo per scappare.
    - Restano macerie solide su cui si cammina e contro cui si sbatte; colonne, solai, arredi e persone sopra cadono insieme.
  - **Come funziona (proposta):**
    - Ogni palazzo si divide in pochi pezzi: per piano e per tratto di facciata o campata. Ogni pezzo sa su cosa poggia (muri sotto, colonne, pezzi accanto collegati a terra).
    - Dopo un danno si ricontrollano solo i pezzi di quel palazzo: un pezzo che non arriva più a terra, o a cui resta troppo poco appoggio, cade. La caduta può sfondare il solaio sotto e innescarne altri.
    - Stesso registro dei danni di oggi (`lib/breach-store.js`): disegno, collisioni e macerie nascono da lì, così non restano pezzi sospesi né muri invisibili.
    - Il grafo degli appoggi di arredi e oggetti esiste già (`SupportGraph` in `lib/indoor.js`): valutare se estenderlo ai pezzi di palazzo invece di crearne un secondo.
    - Le torri tengono il loro sistema (non si toccano le meccaniche), ma macerie e polvere si riusano (`lib/towers-fall.js`, `lib/towers-fx.js`).
  - **Passi:**
    1. Analisi breve in `piani/crollo-palazzi.md` con le domande per l'autore, da approvare prima del codice.
    2. Prototipo su **un palazzo isolato generico**: appoggi, cedimento di un lato, macerie, `mend`.
    3. Solai che cadono uno sull'altro e crollo totale.
    4. Palazzi attaccati, portici, edifici curati e interni fatti a mano.
  - **Criticità e cose da non rompere:**
    - **Prestazioni:** è il rischio principale (già oggi 17–30 fps mentre si distrugge). Ricontrollo solo del palazzo colpito, lavoro spalmato su più fotogrammi, numero massimo di pezzi in caduta, macerie fuse e ferme dopo pochi secondi. Fare **prima** la passata di ottimizzazione.
    - Il palazzo accanto, con appoggi suoi, non cade; niente cielo visibile dai muri in comune.
    - Persone, veicoli e giocatore sotto o sopra non restano incastrati; `geo.floor(x,z,y)`, `otherLevel`, `geo.addStorey` per ciò che sta sotto terra.
    - `mend` rimette tutto senza doppioni; streaming (uscire e rientrare dalla zona) conserva il crollo; missioni e luoghi di missione non devono diventare irraggiungibili.
  - **File da guardare:** `layers/towers.js`, `lib/towers-list.js`, `lib/towers-fall.js`, `lib/towers-cut.js`, `lib/towers-crush.js`, `lib/towers-fx.js`, `lib/tower-recut-queue.js`, `layers/breach.js`, `lib/breach-store.js`, `lib/breach-spaces.js`, `lib/breach-space-rooms.js`, `lib/breach-geometry.js`, `lib/breach-hit.js`, `lib/weapon-bazooka.js`, `lib/driving.js`, `layers/fire.js`, `layers/mend.js`, `lib/geo.js`, `lib/physics.js`, `lib/debris-pieces.js`, `lib/debris-support.js`, `lib/indoor.js`, `CONTRACT.md`, `AGENTS.md`.
  - **Criteri di accettazione:**
    - Su un edificio di prova: tolti gli appoggi di un lato crolla solo quel lato; tolto l'ultimo appoggio crolla tutto; con appoggi sufficienti non cade nulla.
    - Dopo il crollo niente resta sospeso, nessun muro invisibile, si cammina sulle macerie; `mend` ripristina il palazzo com'era.
    - Nessun blocco: il calcolo del cedimento non aggiunge scatti oltre 50 ms e la scena torna agli fps di prima quando le macerie si fermano.
    - Console pulita; `node test/run.mjs` e test di distruttibilità verdi, più un test offline sugli appoggi (edificio isolato, due palazzi attaccati, portico, più piani).
  - **Prove:** test Node sul grafo degli appoggi; `tools/vivo.mjs` e `tools/perf.mjs` sul palazzo di prova; poi collaudo dell'autore.
  - **Decisioni aperte:** quanto deve essere facile far crollare (quanti razzi per un palazzo medio); crollo solo per edifici comuni o anche monumenti e chiese; le macerie restano fino a `mend` o spariscono da sole; il crollo si salva tra una partita e l'altra; in quale versione (proposta: dopo la 0.4.3).
  - **Vedi anche:** «Distruttibilità — cedimenti, materiali e reazioni degli NPC» (integrità strutturale e propagazione fisica: stessi meccanismi, non farli due volte), «Torri abbattibili col lanciarazzi».

### Contributi della comunità open source (richiesta del 29/12)

- [ ] **Quando il progetto sarà open source, chiedere alla comunità di aiutarci** su animazioni, asset, interni, personaggi, texture, modelli e altri contenuti: preparare linee guida e strumenti perché i contributi esterni siano utili, sicuri e integrabili senza rallentare le release.

  - **Obiettivi:**
    - Una guida chiara per contribuire (nuovo `CONTRIBUTING.md`), con formati, cartelle, licenze ammesse (CC0, CC BY, MIT, Apache, pubblico dominio), crediti obbligatori in `CREDITS.md`, `models/CREDITS.txt` e `sounds/CREDITS.txt`, e regole su cosa non inviare (storia, testi e dialoghi restano dell’autore).
    - Template di issue/PR, etichette per lavori adatti a nuovi contributori e una lista di richieste concrete: animazioni, modelli di arredi/veicoli/edifici, texture, interni, personaggi, suoni.
    - Pipeline di revisione: controllo licenze/crediti, conversione/compressione, LOD, test automatici, prova visiva e integrazione in `develop`; i contributi non bloccano le release e possono essere accettati solo se rispettano `AGENTS.md`/`CONTRACT.md`.
  - **Cosa fare:** scrivere `CONTRIBUTING.md` (nuovo) e il template PR/issue in `.github/` (nuova cartella o file esistenti); pubblicare la policy licenze e crediti; creare una pagina/wiki con “come preparare un modello/animazione” e gli strumenti `tools/`; aggiungere un controllo automatico su crediti/licenze dove possibile; coordinare con `## Licenza e donazioni` e con le voci «Asset autoriali e procedurali», «Personaggi e animazioni da asset online + procedurali», «Interni…», «Parco veicoli e LOD compressi dai modelli veri».
  - **Criticità e cose da non rompere:** licenze non chiare = non si usa; niente asset remoti a runtime né dipendenze/CDN; storia e testi sono dell’autore; qualità e stile di Bologna; peso repo/GitHub Pages e budget GPU; revisione e test prima di `develop`; niente contributi che rompono distruttibilità, fisica, salvataggi o missioni.
  - **File da guardare:** `README.md`, `AGENTS.md`, `CONTRACT.md`, `CREDITS.md`, `models/CREDITS.txt`, `sounds/CREDITS.txt`, `tools/`, `.github/`, `TODO.md` (nuovo `CONTRIBUTING.md` e template in `.github/`).
  - **Criteri di accettazione:** esiste una guida di contribuzione pubblica con licenze, formati, crediti e procedura PR; issue/PR template presenti; almeno una richiesta “buon primo contributo” per categoria; un contributo di prova (asset/animazione) viene valutato con la checklist e integrato con crediti e test; nessuna modifica a storia/testi riservati.
  - **Prove:** dry-run con un asset finto/esterno: licenza, crediti, conversione, LOD, test e PR di prova; revisione di `README.md`/`.github/`; controllo che `develop` resti verde.
  - **Dipendenze / decisioni aperte:** parte quando il progetto diventa open source e dopo la scelta definitiva della licenza (vedi `## Licenza e donazioni`); decidere piattaforma per issue/discussioni e quanto automatizzare il controllo licenze.

### Parkour, salti e dislivelli (richiesta del 30/12)

- [ ] **Scavalcare e salire devono funzionare sempre (correzioni, 0.6.0)**: oggi scavalcamento, salti e passaggi fra piani e altezze sbagliano in più punti (per esempio le recinzioni non si superano).

  - **Cosa fare:** prima l’elenco dei casi, provati camminando (scatola nera con **U** dove succede): muretti, recinzioni, finestre, fori nei muri, scale, soppalchi, tetti, veicoli, sotterranei; poi si corregge la regola comune, non il singolo posto.
  - **Criticità:** `geo.floor(x, z, y)` e `geo.addStorey` sono l’unica fonte dei piani; non si passano muri né si finisce dentro le cose; con una persona in spalla o un’arma in mano si resta liberi.
  - **File da guardare:** `lib/parkour.js`, `layers/controls.js`, `lib/geo.js`, `lib/breach-spaces.js`, `lib/indoor.js`.
  - **Criteri di accettazione:** ogni caso dell’elenco si scavalca o è chiaramente troppo alto; si scende senza bloccarsi o cadere nel vuoto; le recinzioni di via de’ Carracci si superano; `node test/piani.mjs` e `node test/run.mjs` verdi; console pulita.
  - Vedi anche «Salto + scavalco» (recinzioni) e il salto che a volte smette di funzionare dopo i razzi.

- [ ] **Parkour: salire in alto quando c’è dove aggrapparsi (novità, 0.6.0)**: oggi si sale al massimo di **3 m** sopra dove si è (`REACH` in `lib/parkour.js`), quindi le case restano fuori portata. Si deve poter salire di appiglio in appiglio (veicoli, cassonetti, tettoie, balconi, cornici, tetti).

  - **Cosa fare:** parte da `/speckit-specify`: mosse (scavalco, appiglio, salita, salto tra tetti, discesa), appigli ricavati da ciò che è disegnato, animazioni in prima e terza persona.
  - **Criticità:** niente dalle zone non disegnate o vuote sopra i tetti; ciò che si rompe sotto i piedi fa cadere; prestazioni (nessun raggio su tutta la scena a ogni fotogramma); controller e touch.
  - **Criteri di accettazione:** un percorso di prova da strada a tetto e ritorno; senza appigli non si sale; fotogrammi invariati.
  - **Decisioni aperte:** fin dove si può salire; se cadendo ci si fa male; quanto “realistico” o da videogioco.

### Sedie di San Petronio (collaudo di 52a018b, 31/12)

- [~] Una sedia rovesciata finiva a quota piazza e le auto passavano attraverso le sedie. Ora l’ingombro segue come l’oggetto è girato (`extent`, `lib/indoor.js`), un pavimento dichiarato da un luogo vale anche sopra le solette, e i veicoli in moto sono solidi per gli oggetti (fino a 6 alla volta): le sedie vengono scansate e rovesciate davanti e ai lati. Vale per ogni oggetto di `lib/indoor.js`. Prova senza browser: `node test/sedie.mjs`. **Da provare a mano.** File: `lib/indoor.js`.

## Autobus che partono a razzo (bug, richiesta del 27/12, non ora)

- [ ] Un autobus fermo troppo a lungo, per recuperare la fermata, riparte a velocità enorme e travolge tutto ciò che trova. Probabile causa: la posizione segue l’orario; deve ripartire a velocità normale, accumulando ritardo.

## Menu delle missioni (richiesta del 27/12, nella 0.4.2)

- Flusso deciso (tipo Cyberpunk 2077): si accettano e restano in attesa nel diario e nel mondo; si avviano solo andandoci di persona; dal diario si sceglie quale seguire, e di quella si vedono il percorso su minimappa e mappa e l’obiettivo a schermo.
- [x] Missioni accettate in attesa (partono andando sul posto), una seguita con percorso su mappa e minimappa, categoria «Missioni» nei punti di interesse (27/12). `lib/missions.js`, `layers/{missions,navigation,minimap,maplabels,poimenu}.js`, `lib/mission-save.js`.

- [x] Fare per bene il menu delle missioni (J): vederle separate (disponibili, accettate in attesa, in corso, completate, fallite), scegliere quale seguire, tracciarla sulla mappa e a schermo, leggere i dettagli di ognuna, con scheda missione e documenti. Pubblicato nella 0.4.2: `layers/missions.js`, `style.css`, `test/missioni.mjs`.

## Chi scende dai veicoli (richiesta del 27/12)

- [x] **Chi scende dai veicoli** si vede scendere: auto (si apre la portiera), scooter, moto, bici, passeggeri di bus e tram, autista del bus. Animazioni Rocketbox (MIT), `lib/alight.js`, `tools/bake-alight.mjs`, `layers/people.js`. **Resta da collaudare a occhio**; sulle due ruote la gamba che scavalca è disegnata dal codice (nessuna registrazione libera trovata).

## Fuga dagli spari (richiesta del 27/12)

- [ ] Chi è su un veicolo (auto, moto, bici, qualsiasi) e sente spari vuole solo fuggire: contromano, accelerando, passando col rosso, superando, rischiando incidenti e investimenti; oppure a piedi.

## Diario delle missioni (richiesta del 27/12)

- [x] Menu Missioni a parte, con il tasto J (journal), presente nei comandi rapidi. Rifatto nella 0.4.2 con questline, stati, dettaglio della missione e scheda missione: `layers/missions.js`, `style.css`, `test/missioni.mjs`.

## Questline Pizza Mafia: cosa manca (richiesta del 27/12)

- [ ] **Scelta dell’autore (27/12, proposta da confermare): la prima beta pubblica = prologo + tutta la questline di Pizza Mafia tranne la missione 7 (quella con la polizia).** Oltre al prologo (arrivo al binario 1 est, casa in via Belmeloro, coinquilini) la beta porterebbe le **missioni 1–6 di Pizza Mafia** (compresa l’attuale Missione 1 delle tre consegne) e la **secondaria di Silvia**, con la seconda missione della prima lezione in università nel percorso d’apertura. **Da decidere:** come chiudere la beta senza la missione 7 — se la missione 6 chiude un arco, cartello «continua nella prossima versione»; se il finale è dentro la missione 7, spostarlo o scrivere un finale alternativo. **Polizia e questura restano fuori dalla beta** (dopo). Restano da chiudere prima della beta: coltello e mazza da baseball, luoghi della questline (fornitore, case popolari, locale della catena e furgoni), minacce e riscossione, azioni notturne, perdere e recuperare con i 500 € d’affitto se resta nel gioco, Magnum e munizioni, salvataggi completi (scelte, armi, note, messaggi, soldi), menu missioni e scheda missione, tutti i dialoghi scritti dall’autore e prove complete dall’inizio alla fine della beta.

Scaletta degli agenti: `piani/missioni-pizza-mafia.md`. Polizia e coltello hanno la loro voce.

- [x] Motore delle missioni: incarico, obiettivi, segnalino sulla mappa, dialoghi con scelte, scatole da trasportare, paga e trattenute. In `develop` con la PR; nessuna missione vera ancora. Formato in `CONTRACT.md`, «Missions»; prova `node test/missioni.mjs`. File: `layers/missions.js`, `lib/{missions,mission-save,mission-dialog,mission-ui,mission-world,messages,phone-messages}.js`, `lib/story/index.js`, `layers/{phone,minimap,maplabels,controls}.js`, `main.js`. I soldi restano infiniti come oggi: paghe e trattenute finiscono in un registro nel salvataggio (e nel portafoglio quando tornerà finito).
- [x] Salvataggio dei progressi (soldi, missioni, scelte, armi avute), con azzeramento dal menu.
- [x] Esporta e importa il salvataggio come file, dal menu (approvato il 27/12).
- [x] App Messaggi nel telefono: conversazioni, avvisi, risposte, proposte nei due sensi di attività ripetibili.
- [ ] Un accompagnatore che cammina o viaggia col giocatore (servirà a questline future; il motore non lo copre).
- [ ] Marco e Silvia con un aspetto loro; l’ufficio di Marco.
- [ ] Luoghi: porte dei clienti, il fornitore, le case popolari, il locale della catena (dentro e fuori, forno sabotabile, furgoni).
- [ ] Mazza da baseball (skill `crea-arma`).
- [ ] La magnum non più disponibile dall’inizio: la dà la questline.
- [ ] La magnum arriva con **soli 6 colpi**; altri colpi si comprano, e dove lo scopre il giocatore (non lo dice nessun dialogo). Serve un posto che li venda.
- [ ] Minacciare qualcuno e scegliere come farsi pagare.
- [ ] Muoversi di nascosto di notte: chi ti vede e ti sente.
- [x] Missione 1: tre consegne (Zamboni, Strada Maggiore, Torleone) in ordine libero, 5 minuti da quando si sale su un mezzo, paga 30 € solo se si sta nei tempi (altrimenti la missione si compie senza paga e Marco fa un altro discorso, deciso il 27/12), scooter della pizzeria, Marco e Silvia con i loro modelli e le facce in rubrica e nei messaggi. `lib/story/`, `lib/story-text.js`, `layers/pizzamafia.js`, `tools/bake-portraits.mjs`, `models/people/`.
- [x] Missione 1, rifiniture del 27/12: radio accesa alla prima salita sullo scooter, clienti immortali, cartoni sul bauletto, braccia che reggono i cartoni (prima e terza persona), mani occupate mentre li porti, suono e cifra che sale a fine missione; primo tocco di N sulla stazione già scelta. `lib/mission-world.js`, `lib/reward.js`, `lib/car-radio.js`, `layers/{missions,people,controls,weapons,carry,food,tobacco,phone}.js`.
- [ ] Dialoghi della missione 1: li scrive l’autore in `lib/story/testi/01-studenti.md` (i dialoghi non li scrive mai un agente).
- [x] Soldi finiti: si parte con 300 € per tutti, gli acquisti si rifiutano se non bastano, salvati anche nel file esportato. `lib/wallet.js`, `layers/{tobacco,food,…}.js`.
- [ ] Le altre 6 missioni, la secondaria di Silvia e il finale. **Piano originario del 29/12 (superato il 02/01):** in 1.0.0 missioni 1–6 (Il posto, Il capitale umano, Per qualche euro in più, I soliti ignoti, Il portaborse, Concorrenza sleale) e secondaria Silvia (Tutta la vita davanti); missione 7 (La polizia ringrazia) e finale restano in post-1.0. Dal 02/01 tutte le missioni narrative sono rinviate a post-1.0, da ripensare dopo il MMORPG.
- [ ] Prezzi di Pizza Mafia molto bassi.
- [ ] In Messaggi e in Contatti ogni persona ha come immagine del profilo il suo volto, preso dal suo modello nel gioco.
- [x] Soldi finiti: già fatto (vedi sopra); a inizio gioco si hanno **300 €** (deciso il 27/12).
- [ ] Marco e Silvia hanno un modello fisso, loro e di nessun altro nella folla (avatar Rocketbox mai usati nella folla: Marco `Business_Male_04`, Silvia `Female_Adult_13`, scelti il 27/12).

## Polizia (richiesta del 27/12)

- [ ] Aggiungere la polizia: agenti e auto in città, che reagiscono ai reati (spari, violenza, furti d’auto), inseguono a piedi e in auto e provano ad arrestare; si può scappare e seminarli. Serve alla missione 7 di Pizza Mafia (`quest/pizza-mafia/`). Da decidere: livelli di allerta, cosa succede se ti arrestano, divise e auto inventate. Gli appostati e l’agente della questline usano lo stesso sistema.
- [ ] Fare anche la **questura**, con gli interni della questura visitabili: edificio reale con ingressi, atrio, uffici e stanze secondo com’è davvero; tutto fisico e interagibile come gli altri interni (si corre, si salta, gli arredi si spostano). Serve alla questline della polizia.

## Missioni

### Ripensare la modalità Storia dopo la 1.0.0 (richiesta del 02/01)

- [ ] **Sospendere lo sviluppo narrativo fino a post-1.0 e ripensare la Storia dopo le fondamenta MMORPG**. Prologo, missioni, questline, personaggi e ambienti specifici, dialoghi, tutorial narrativi e strumenti esclusivamente dedicati alla Storia si riprendono solo con una nuova decisione dell’autore dopo la 1.0.0. Le richieste restano conservate nello storico, in `quest/` e nelle voci `post-1.0` della roadmap. I lavori già pubblicati e i progressi esistenti restano utilizzabili e coperti dalle prove di regressione.
  - **Criteri di accettazione:** nessuna nuova attività esclusivamente narrativa nelle release 0.5.0–1.0.0. Quando l’autore vorrà riprenderla, prima si definisce una nuova specifica coerente con il MMORPG e la mappa scelta. Solo dopo si rivalutano le singole missioni e le voci rinviate, senza perdere i testi originali.
  - **Vedi anche:** «Passaggio a MMORPG — infrastruttura privata su Archleo» nella sezione Infrastruttura e pubblicazione. Meccaniche comuni, salvataggi e controlli di regressione restano riutilizzabili.

### Documentazione della storia

- [x] Portati in `develop` e nella 0.4.2 i 46 documenti della storia e delle questline (`quest/`); contenuto da verificare con l’autore.

### Missione secondaria RideBolo (richiesta del 27/12)

- [ ] Arriva un messaggio nell'app RideBolo (bike sharing): c'è un lavoro, portare in giro per la città le bici e lasciarle in una stazione RideBolo qualsiasi; ogni consegna dà dei soldi; le bici sono un numero finito; si sblocca una missione secondaria e, una volta finita, in regalo una bici.

### Giornali e racconto del mondo (richiesta del 27/12)

- [ ] Aggiornare progressivamente i giornali leggibili nel gioco (oggi «La Gazzetta del Portico», `lib/sit-paper.js`) in base agli eventi della città, all’avanzamento delle questline, agli esiti e alle scelte del giocatore. Le notizie devono riflettere i fatti già accaduti nella partita, rispettando ciò che può essere noto in quel momento.
- [ ] Usare i giornali anche per raccontare la storia del mondo, il contesto e dettagli di lore che non emergono o non devono essere esplicitati nei dialoghi e nelle scene. Per ogni missione valutare quali notizie o approfondimenti aggiungere, anche se facoltativi per il giocatore. Regola salvata nella skill `questline`.

### Dialoghi nel Markdown: battute, personaggi, scelte e inquadrature (richiesta del 27/12)

- [x] Scrivere i dialoghi delle missioni **solo nel Markdown**, senza codice: sintassi completa in `DIALOGHI.md` (blocchi `## Dialogo: <id>`, righe `personaggio: testo` in ordine, scelte Markdown con rami indentati che si ricongiungono togliendo il rientro, `[fine]`/`[stop]` anche su riga sola, `[se ...]`/`[set ...]`, `tu:` per il giocatore). Implementato: parser e compilatore in `lib/story-text.js` (`compileDialogue`/`scriptDialogue`), i dialoghi della missione usano il blocco di copione se c’è (altrimenti restano le vecchie chiavi), la camera segue il personaggio in `lib/talk.js` (primo piano su `marco`/`silvia`, `tu:` torna alla visuale del giocatore, persone generiche con `name` in `layers/people.js`), il server locale rilegge il file in tempo reale e aggiorna la missione in corso (`layers/missions.js`, `lib/missions.js`), test in `test/missioni.mjs`. Da convertire i dialoghi vecchi della missione 1 se e quando serve, e provare a occhio l’inquadratura con `tu:`. File: `DIALOGHI.md`, `lib/story-text.js`, `lib/story/studenti.js`, `lib/mission-dialog.js`, `lib/talk.js`, `layers/missions.js`, `layers/people.js`, `test/missioni.mjs`, `AGENTS.md`, `.claude/skills/questline/SKILL.md`.

### Scheda missione nel diario (richiesta del 27/12)

- [x] Nel menu Missioni (J), per ogni missione presente nel diario, una «i» che apre una scheda con tutto quello che sappiamo sulla missione: una spiegazione, lo stato e gli obiettivi, ricompense, prerequisiti e tutti i documenti eventuali trovati a riguardo (note, fogli, foto), rileggibili dal lettore esistente. Pubblicato nella 0.4.2: `layers/missions.js`, `style.css`, `test/missioni.mjs`.

### Diario diviso per questline (richiesta del 27/12)

- [x] Nel menu Missioni (J) le questline hanno una scheda con le missioni in corso, accettate, da accettare e completate, e le relative note e risorse. Le missioni senza linea sono in «Altre missioni». Le schede in cima sono sotto l’intestazione «Questline», così si capisce che Pizza Mafia e le altre sono le questline. File: `layers/missions.js`, `lib/story/{index,studenti}.js`, `CONTRACT.md`. Da verificare manualmente (nessuna prova eseguita per richiesta dell’autore).

- [x] Dialoghi meno freddi (27/12): riquadro molto più grande, testo lettera per lettera (un tasto completa, il successivo avanza), primo piano della camera su chi parla, che si gira verso il giocatore, muove la bocca e gesticola (animazioni Microsoft Rocketbox, MIT); i personaggi delle missioni seguono con la testa chi passa. In PR verso `missione-uno`, da provare. File: `lib/{talk,talk-data,mission-ui}.js`, `models/people/mouth.json`, `tools/{bake-talk,bake-people}.py`, `layers/{missions,people}.js`, `lib/{people-avatars,people-shader}.js`, `main.js`, `test/missioni.mjs`, `CONTRACT.md`. Restyle generale dell’interfaccia: più avanti.

### La fidanzata (richiesta del 27/12)

- [ ] Una questline sentimentale, che si apre da una missione con i coinquilini. La storia è documentata in `quest/`.

### Coinquilini: messaggi per la spesa (richiesta del 27/12)

- [ ] Ogni tanto arrivano messaggi dai coinquilini che chiedono di andare al supermercato a comprare qualcosa (oggetti e lista della spesa da definire). Andare a comprare e portare la spesa a casa migliora la relazione con i coinquilini e fa arrivare le missioni della questline dei coinquilini (contenuti da definire). Da integrare con il telefono (app Messaggi), la casa in via Belmeloro e i supermercati/negozi da aggiungere.

### Elezioni comunali (richiesta del 27/12)

- [ ] Una questline sulle elezioni comunali di Bologna, che saranno a breve. È già seminata in Pizza Mafia (il candidato Tepore, i buoni «se vince», il collettivo): da lì si riparte. Candidati, liste e collettivi inventati.

### Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini (richiesta del 27/12, prima missione)

- [ ] **Prima missione, il prologo.** Il protagonista arriva a Bologna in treno: il treno di arrivo ferma al **binario 1 est** e si scende da lì. Dalla banchina del binario 1 est si va verso la **nuova casa in affitto**, da fare in **via Belmeloro** (vicino all’università e al futuro lavoro di Pizza Mafia); il mezzo pubblico per arrivare in via Belmeloro si prende probabilmente in **viale Angelo Masini** (da sistemare prima, vedi la voce). Arrivato a casa **parla con i coinquilini**, che gli danno la **missione di andare in pizzeria** e lo indirizzano alla prima lezione in università del mattino. Da definire e costruire: la scena dell’arrivo con il treno al binario 1 est, il percorso a piedi o con i mezzi pubblici dal binario alla casa, la casa in affitto in via Belmeloro, i coinquilini e l’aggancio all’inizio della Modalità Storia. Serve anche per la questline dei coinquilini. Il tragitto mostra sia il percorso a piedi sia quello con i mezzi pubblici (vedi «Percorsi delle missioni»). **Da decidere (28/12):** niente meccanica del biglietto dei mezzi; il divertimento del prologo sta nel raggiungere la casa, imparare a usare i mezzi e vedere la città per la prima volta; la scelta morale è già prendere i mezzi o rubare un’auto.

### Seconda missione: prima lezione in università (richiesta del 27/12, da scrivere)

- [ ] **Seconda missione (da scrivere): la prima lezione in università, la mattina.** Dopo il prologo parte questa missione: il protagonista va in università per la sua prima lezione del mattino. Svolgimento, obiettivi e dialoghi sono ancora da scrivere (i testi li scrive l’autore, come per le altre missioni; vedi la questline Università). Solo dopo, nel pomeriggio, si può andare a fare la missione della pizzeria (le tre consegne).

### Percorsi delle missioni: a piedi e con i mezzi pubblici (richiesta del 27/12)

- [ ] Le missioni, dal prologo e poi tutte le altre, devono mostrare accanto al percorso **a piedi** anche il **percorso con i mezzi pubblici** (bus e tram), così il giocatore decide come andare: a piedi, con i mezzi, in bici o prendendo/rubando un veicolo. Il percorso con i mezzi deve comparire dove compare quello a piedi (mappa grande, minimappa e navigatore della missione) e aggiornarsi man mano; il percorso a piedi resta sempre disponibile. File da guardare: `lib/missions.js`, `layers/missions.js`, `layers/navigation.js`, `layers/minimap.js`, `lib/navigation-data.js`.

### Storia principale: bazooka, complotto e titoli (idea dell’autore, 28/12)

- **Bazooka dalla polizia:** è un’arma militare e non può nascere dai collettivi. Nella frangia più violenta del collettivo ci sono poliziotti infiltrati da tempo, che lo mettono a disposizione «per affrontare la polizia» in manifestazione. Durante la manifestazione qualcuno lo usa per abbattere le Due Torri: l’attentato è pilotato da dietro (polizia/candidato potente) per far ricadere la colpa sulle frange violente.
- **Chi lo sa (da chiarire):** non tutti nel collettivo lo sanno; può essere un segreto di una cella ristretta dentro il collettivo radicale di Barabba, può spuntare solo in manifestazione, oppure essere affidato al protagonista solo sul percorso più estremo del collettivo. Barabba fa parte del collettivo radicale, non di quello moderato: il collettivo moderato è un altro, collegato a Làbas, e sostiene leggermente Tepore. Sul percorso della polizia il protagonista può aiutare a organizzare la cosa con piccoli compiti senza sapere il bersaglio finale. La verità è una sola, ma ogni percorso mostra solo il pezzo che il personaggio può conoscere. Chi spara materialmente, chi procura l’arma e come i collettivi la accettano si decideranno scrivendo la quest.
- **Titolo riservato:** **«Indagine su un cittadino al di sopra di ogni sospetto»** per la missione della linea Polizia o per l’indagine sul crollo delle Due Torri; «Sbatti il mostro in prima pagina» può passare a una missione su stampa/opinione pubblica se servirà. Dettagli in `quest/manifestazione/descrizione-generale.md`, `quest/polizia/descrizione-generale.md`, `quest/barabba-collettivo/descrizione-generale.md`, `quest/elezioni/descrizione-generale.md`, `quest/indice.md`.

### Prime linee di missioni (dal proprietario, 27/12)

Scelte del proprietario (27/12):
- Il protagonista parte sostanzialmente indifferente alla politica, «centrista», e ne scopre le sfaccettature dal basso, vivendola.
- Non sceglie il genere, il genere non c’è: nei testi «ciao car3» e simili, alla bolognese; cambia anche secondo chi parla.
- Un solo finale, almeno all’inizio.
- Tono alla GTA: divertente, con un sottotono serio e di satira.

- [ ] **Storia principale:** un ragazzo o una ragazza di 19 anni, fuori sede dal Sud, arriva a Bologna per studiare e viene trascinato nella vita politica attiva della città.
- [ ] **Università:** studiare, dare esami, missioni in università.
- [ ] **Pizza Mafia:** un lavoretto part time per mettere da parte soldi. Si comincia con le consegne, poi incarichi sempre più loschi e illegali. È la linea che fa guadagnare e quella con cui si «trovano» le armi del gioco.
  - *Lore:* in apparenza una normale pizzeria d’asporto. La chiamano mafiosa per il nome e per i prezzi bassissimi, che non si capisce come reggano. All’inizio il proprietario se ne offende: fa solo concorrenza. È un imprenditore neoliberista fino al midollo e un critico feroce della mafia, ma non si accorge di essere lui a portarla: nel modo di fare affari, di trattare i dipendenti e di usare l’attività vengono fuori, lungo la questline, metodi mafiosi. Il senso: la mafia non è solo quella degli stereotipi, è dentro la società, l’impresa, la politica, il lavoro, anche quando si pensa di no.
  - Dal suo punto di vista le attività illegali e gli incarichi che affida sono perfettamente leciti, perché «il fine giustifica i mezzi»; non si rende conto che stanno tutti dentro una logica di sopraffazione e di mafia.
  - Il fine è amaro, come in ogni satira: niente scopo simpatico, niente redenzione, niente lieto fine.
  - Scheda in scrittura in `quest/pizza-mafia/` (skill `questline`).
- [ ] **Coinquilini:** il protagonista vive nella nuova casa in affitto di **via Belmeloro** (vicino all’università e al futuro lavoro di Pizza Mafia; vedi «Prologo»), con dei coinquilini, ognuno con le sue missioni secondarie: feste in casa, problemi vari, eccetera.
  - [ ] **Subquest dei goliardi:** introdurre i goliardi bolognesi come linea secondaria dei coinquilini, con una missione goliardica originale; completandola si riceve una spada come premio. Da sviluppare personaggi, prova e ruolo della subquest.
  - [ ] **Spada:** modellare una spada utilizzabile come arma da mischia, con moveset dedicato e combattimento ispirato ai soulslike (schivata/rotolata); è la ricompensa della subquest dei goliardi. Definire animazioni, controlli, bilanciamento e comportamento nel mondo.

### Missioni: infrastruttura di gioco (da progettare e creare)

- [ ] **Perdere e recuperare** (deciso il 27/12): non si muore, **si paga**. Più si finisce male, più soldi si perdono e più missioni servono per i 500 € d’affitto. Le armi sono oggetti unici della storia e non si perdono: con l’arresto si pagano la multa e i colpi (l’arma resta scarica).
  - Proposte da approvare: a vita zero ci si risveglia al Sant’Orsola (conto e pizze perse); l’arresto porta in questura; la vita si vede solo quando si è feriti, si recupera mangiando o dormendo a casa (da sola solo a metà).
  - Da decidere: se la violenza per strada porta soldi; quando la polizia insegue.
  - (Deciso il 27/12) A schermo solo soldi, vita e ricercato; «verso chi pendi» resta nascosto; con Eva e gli altri contano le scelte, senza barre; la vita si cura **solo mangiando**; niente fame né stanchezza. Il caffè piace (effetto a tempo).
  - **Droghe** (27/12; dettagliate in «Varie droghe e collasso»): oltre a canne e alcol, ketamina, cocaina e LSD, ognuna con effetti e conseguenze diversi nel gioco; si sbloccano nella questline dei coinquilini. Raccontate come in un videogioco di satira, senza istruzioni che valgano nella realtà; mai con personaggi di età 0.
    - Proposte da approvare. Caffè: si corre più a lungo. Canne: tutto rallenta, guida peggiore. Alcol: andatura che ondeggia, guida pessima. Cocaina: veloci e sicuri di sé, mira e sterzo nervosi, poi un calo; costa moltissimo (l’affitto si allontana). Ketamina: mondo lontano e ovattato, comandi in ritardo, si può cadere. LSD: colori, forme e città che cambiano per un po’, senza vantaggi; spazio per una missione visionaria. Con la polizia: multa e sequestro.

- [ ] **Schema e infrastruttura missioni** (in futuro; da fare prima di scrivere missioni):
  - **Schema di una missione**: id, titolo, descrizione, luogo/giver (NPC o marker), trigger di avvio, obiettivi/passi (con contatori, luoghi, oggetti, bersagli), condizioni (ora, meteo, giorno/notte, missioni prerequisite, stato mondo), dipendenze/blocchi (`requires`, `unlocks`, catene e missioni secondarie), fallimento/timeout/ritentabilità, ricompense, stato (locked/available/active/completed/failed), salvataggio.
  - **Mission manager** (`lib/missions.js` + layer opzionale `layers/missions.js`): registro missioni, macchina a stati per obiettivo, eventi (`ctx.bus`: consegna oggetto, raggiungi luogo, parla con NPC, sopravvivi, ecc.), salvataggio/caricamento in `localStorage`, validazione dello schema, esempi di prova.
  - **HUD missioni**: pannello compatto con missione attiva, obiettivi e progresso (es. 2/5), timer, toast di aggiornamento/completamento/fallimento, stile coerente con l’HUD esistente; mostra/nascondi.
  - **Selezione e diario missioni**: menu per vedere disponibili/attive/completate/bloccate, prerequisiti, avvio da giver o menu, tracciamento della missione selezionata.
  - **Mappa e POI**: mostrare giver e obiettivi sulla mappa grande, minimappa e menu Punti di interesse (icone dedicate, missione attiva evidenziata), waypoint/percorso verso l’obiettivo; integrazione con `ctx.poi` e `ctx.nav`.
  - **Dipendenze e mondo**: sbloccare missioni secondarie/eventi in base a missioni completate, stato del mondo, ora/meteo; integrazione con eventi casuali, telefono e interazioni `ctx.actions`/E.
  - **Testing e autoring**: validatore schema, missione demo end-to-end (giver → obiettivo → ricompensa), criteri di accettazione e documentazione in `CONTRACT.md`/README.

## Audio e radio

### Test autoradio e stazione ricordata

- [x] Il test delle autoradio inizializza e ripristina la stazione ricordata (`test/run.mjs`); pubblicato nella 0.4.2.

### Suono degli scooter (richiesta del 27/12)

- [ ] Il suono degli scooter «fa schifo» (segnalato dal proprietario dopo la prova del 27/12): da rifare o sostituire con registrazioni migliori. Oggi in `lib/engine-two.js`, `layers/audio.js`; vedi anche «Rumore scooter/moto» qui sotto.

### Voci della gente (richiesta del 27/12)

- [ ] Più audio delle persone, registrazioni vere scaricate con licenza ridistribuibile: brusio e ambiente, dialoghi, urla e paura nel panico.

### Radio e conflitti audio (richiesta del 27/12)

- [~] Si sentono poche auto con la radio accesa: aumentarle. Fino a due insieme, più auto con la radio, udibili da più lontano.
- [~] La radio del telefono accesa **non** deve zittire le radio altrui (auto degli altri, locali): non è mai stato chiesto.
- [~] Entrando in un’auto con la radio accesa, la radio del telefono si spegne (la Musica va in pausa).
- [~] Conflitti audio gestiti in un solo posto. **La tabella `piani/audio-conflitti.md` è da approvare**; nessuno ha ancora ascoltato a orecchio.
- [~] Tutte le radio allo stesso volume reale (-16 LUFS, `lib/radio-level.js`) e la radio accesa nel 70% delle auto del traffico.
- [~] La radio lasciata accesa in un’auto resta accesa anche accendendo quella di un’altra.
  File: `lib/{audio-mix,radio-level,radio-stations,car-radio,phone-music,weather-audio,modernissimo-film}.js`, `layers/{audio,buskers,controls,modernissimo,sanpetronio}.js`, `test/{audio,run}.mjs`.

### Annunci dei treni in stazione (richiesta del 27/12)

- [ ] «Il treno regionale X per Y è in arrivo al binario Z»: annunci montati a pezzi con i dati veri dei treni (tipo, numero, orario, destinazione o provenienza, binario), din-don ed eco dell’altoparlante, solo voce (nessuna notifica a schermo). Voce sintetica libera (es. Piper «Paola», licenza da ricontrollare); le registrazioni RFI e Loquendo non si usano senza autorizzazione. Prima un annuncio di prova da far ascoltare.
- Il sottofondo dell’atrio (`sounds/train-hall.mp3`, registrazione di Torino Porta Nuova) si tiene: al proprietario piace l’atmosfera (27/12). Quando ci saranno gli annunci veri, controllare che non si accavallino con quelli della registrazione.

### Audio ambientali (richiesta del 27/12)

- [ ] Sistemare gli audio ambientali (quelli che ci sono: capire quali non vanno o suonano male) e aggiungerne altri, registrazioni vere con licenza ridistribuibile e crediti.

### Suoni: tante registrazioni vere per tutto ciò che suona (clone r2-suoni)

- [x] **«Scarica tanti suoni con lo stesso criterio, per cose che ci sono già»** (licenze usabili, 4–5 varianti per tipo, niente suoni sintetizzati): 285 nuove registrazioni (CC0, 8 CC BY) per clacson, campanelli, motori, strada, gomme, pioggia, vento, tuoni, fuoco, esplosioni, crolli, passi, porte, monete, accendino, cibo, oggetti, piccioni, folla, casse, musicisti, carillon, coro. Caricamento pigro (`lib/sound-bank.js`). **Da ascoltare a orecchio**: nessuna è stata ascoltata.
  File: `layers/{audio,buskers,pigeons,sanpetronio,tobacco,controls}.js`, `lib/{sound-bank,engine-two,weather-audio,busker-music,modernissimo-film}.js`, `sounds/`, `CREDITS.md`.

### Pugni: suoni realistici per materiale e danni ai veicoli (clone r2-pugni, da testare)

- [x] **«I suoni dei pugni più realistici, e diversi a seconda di cosa colpisco»**: registrazioni CC0 da freesound (aria, corpo, muro, pietra, legno, metallo, carrozzeria, vetro, plastica, albero, terra, più quelle dei props per cartone, stoffa, gomma, ceramica); il materiale è quello di ciò che il pugno colpisce davvero (veicoli, arredi, muri e vetrine dal modello disegnato, anche negli interni, dove ora si può tirare pugni). **«I pugni dovrebbero danneggiare i veicoli»**: segno nel punto colpito, pannello che cede poco (mai fuoco), vetri e fari che si crepano e al terzo/secondo colpo si rompono, moto e bici a terra, allarme delle auto vuote, clacson e frenata del conducente che al quarto colpo scende.
  Da provare a orecchio: i suoni non sono stati ascoltati.
  File: `lib/punch-hit.js`, `lib/vehicle-punch.js` (nuovi), `lib/vehicle-damage.js`, `lib/vehicles.js`, `lib/openings.js`, `layers/controls.js`, `layers/audio.js`, `layers/traffic.js`, `sounds/`, `README.md`, `CREDITS.md`.

### Radio del telefono (richiesta del 26/12)

- [ ] Il primo tocco di N, a radio spenta (in auto o a piedi), la accende sulla stazione già selezionata, senza passare alla successiva. (richiesta del 27/12)
- [~] N e ruota delle radio (fatto, da provare): anche a piedi e sui mezzi aperti; niente barra in alto per la radio (resta per la musica); auricolari al personaggio anche con la radio.
- [~] Titolo e artista in onda in basso a destra, per le radio che li pubblicano (Neu Radio, Città Fujiko; San Luchino non li lascia leggere al browser).

### Radio: un solo riquadro (richiesta del 26/12)

- [~] Titolo in onda e «N» in un riquadro solo, che in guida sta sopra velocità, barra dei danni e avvisi; notifiche e pulsanti touch salgono di conseguenza. File: `lib/{on-air,car-radio,notify,driving}.js`. Da provare su telefono.

### Radio e musica

- [ ] Più avanti: chiedere ad artisti veri di Bologna che il proprietario conosce se vogliono mettere la loro musica nel gioco. Per ognuno serve il permesso scritto (uso nel gioco e nel repository pubblico) e il credito. (richiesta del 27/12)

- [x] **App Musica**: brani importati e conservati sul dispositivo, riproduzione casuale, banner e scorciatoie 1–5 e 0 per fermare e chiudere. Tolti i vecchi spostamenti con 1–4. Verificata in Chromium e confermata dall’utente in locale (`lib/phone-music.js`, `lib/phone-music-ui.js`, `layers/phone.js`, `layers/audio.js`).

- [x] **Radio nei veicoli e app Radio** (`lib/car-radio.js`, `lib/radio-stations.js`; permessi: il proprietario ha deciso di non chiederli, 2026-12-25): stazioni web in auto e sul telefono, auto parcheggiate inizialmente spente e auto del traffico eventualmente accese, audio esterno ovattato con passabasso dinamico; da realizzare in seguito.

- [x] **Tre radio in più** (richiesta 2026-12-26): Radio Onda Rossa (Roma), Radio Onda d’Urto (Brescia) e Radio Sherwood (Padova) nell’app Radio, in auto e nella ruota; licenze verificate dal proprietario. Il server di Onda Rossa non manda CORS: in auto non è ovattata, cambia solo il volume (`raw` in `lib/radio-stations.js`, `lib/car-radio.js`, `lib/phone-music.js`, `layers/audio.js`, `layers/controls.js`).

### Audio / telefono

- [x] **Danni da oggetti caduti sui veicoli**: deformazione localizzata di tetto e superfici superiori in proporzione all'urto, sui modelli dettagliati e semplificati; ammaccatura e accumulo attenuati dopo il riscontro dell’utente; riparazione verificata, da riprovare nel gioco. File: `lib/lying.js`, `lib/vehicle-damage.js`, `lib/roof-dent.js`, `lib/model-cars.js`, `lib/vehicles.js`.

- [x] **Musica da cartella**: lettura ricorsiva dei file originali senza copiarli; nei browser compatibili si conserva il collegamento alla cartella, negli altri la scelta vale per la sessione. I vecchi brani importati restano disponibili. Da verificare nel gioco. File: `lib/phone-music.js`, `lib/phone-music-ui.js`.

- [x] **Auricolari durante la musica**: auricolari con fili dalle orecchie alla tasca quando un brano è selezionato, anche in pausa; visibili anche al volante e sul conducente in visuale esterna, oltre che a piedi e in modalità foto. Verificata la comparsa in test isolato, da controllare visivamente nel gioco. File: `lib/earphones.js`, `layers/firstperson.js`, `lib/riders.js`.

- [x] **Ritmi quotidiani della città**: traffico intenso 8–10 e 16–18, più furgoni al mattino, bambini e accompagnatori vicino alle scuole fra le 9 e le 14, giovani vicino ai locali di notte; luoghi OSM e categoria della mappa, senza coordinate fisse. Serrande generiche animate mattina/sera. Provato in Chromium; da provare nel gioco. Restano da realizzare vere consegne a piedi. File: `lib/daily-rhythm.js`, `lib/crowd-density.js`, `layers/people.js`, `lib/vehicles-ai.js`, `lib/facade.js`, `layers/sky.js`, `data/daily-places.json`, `tools/build-daily-places.mjs`.

- [x] **Anteprima del link di produzione**: titolo Grand Theft Bolo, versione aggiornata a ogni release e screenshot della galleria per Telegram e altre app. File: `index.html`, `social-preview.jpg`, `tools/changelog.mjs`.

- [x] **Campane delle chiese a ogni ora di gioco**: registrazioni reali CC0, udibili entro 300 metri dalle chiese con volume e direzione spaziali; da ascoltare e provare in locale. File: `layers/church-bells.js`, `main.js`, `sounds/church-bells-*.mp3`, crediti in `sounds/CREDITS.txt` e `CREDITS.md`.

- [x] **Audio dei props quando cadono o si muovono (in stage, da testare)**: 48 suoni CC0 per legno/metallo/plastica/ceramica/cartone/pietra/gomma/tessuto (impatti, rimbalzi, rotolamento, scivolamento, rottura, detriti) + `lib/prop-audio.js` e agganci in fisica/indoor/carry/detriti; crediti in `sounds/CREDITS.txt`.: oggi c’è poco/nessun suono; aggiungere impatti, rimbalzi, rotolamento e scivolamento per props e arredi (legno, metallo, plastica, vetro, ceramica, ecc.) in base a materiale, velocità e massa, anche per detriti e oggetti spostati da auto/pedoni.

- [x] **Suoni veri e vari per pugni, urla e urti**: registrazioni CC0 (freesound) per pugni, colpi sul corpo, urla di paura e di dolore (uomo/donna), urti (leggeri, medi, forti, pali, plastica, legno, vetro), scelte a caso senza ripetizioni. Da ascoltare e tarare. File: `layers/audio.js`, `layers/people.js` (solo eventi `fear`/`pedhit`), `sounds/`, `sounds/CREDITS.txt`.

- [x] **Radio di Bologna**: app radio con solo radio bolognesi.

### Loghi nella ruota delle radio (richiesta del 30/12)

- [x] **Nella ruota ogni radio mostra il suo logo con il nome sotto**, tutto leggibile e ben dentro la ruota.
  - Il logo si carica dal sito della radio (nessun file nel repo), con una targhetta nostra se non arriva; eccezione scritta in `AGENTS.md` e riga nei Crediti («i loghi appartengono alle rispettive radio»).
  - **File da guardare:** `lib/radio-stations.js` e il modulo della ruota.
  - **Criteri di accettazione:** foto a schermo da computer, telefono e Steam Deck senza sovrapposizioni; senza rete si vedono le targhette e la console è pulita.

### Tracce salvate dalla radio (richiesta del 30/12, nella 0.6.0)

- [ ] **Salvare la canzone che sta passando in radio**: con una stazione che dice cosa trasmette (l’«RDS»: oggi Radio Città Fujiko e Neu Radio), dall’app Radio del telefono si salva il brano; lo si ritrova in «Tracce salvate», nella stessa app.

  - **Obiettivi:** pulsante «Salva traccia» accanto al titolo in onda, solo quando il titolo c’è; elenco «Tracce salvate» con titolo, stazione, data e ora; si può togliere una traccia; lo stesso brano non si salva due volte.
  - **Cosa fare:** il titolo viene già da `onAir()` (`lib/radio-stations.js`); l’elenco si salva con `saveKey` (Storia, Gioco Libero e Debug separati) ed entra anche in «Esporta/Importa salvataggio» (`lib/mission-save.js`).
  - **Criticità:** il titolo arriva in ritardo o sbagliato e può essere il nome di un programma: si salva quello mostrato; si salva solo testo, mai audio; nessuna richiesta di rete oltre a quelle di oggi; l’app non deve chiedere il titolo quando è chiusa; lista con un tetto.
  - **File da guardare:** `lib/radio-stations.js`, `layers/phone.js`, `lib/phone-music-ui.js`, `lib/mission-save.js`, `lib/game-mode.js`.
  - **Criteri di accettazione:** con Fujiko in onda si salva il brano e resta dopo aver ricaricato la pagina; compare nel file esportato e torna con l’importazione; con San Luchino il pulsante non c’è; console pulita.
  - **Decisioni aperte:** se serve anche un tasto rapido mentre si guida o dalla ruota delle radio; se offrire un link per cercare il brano fuori dal gioco.

## Grafica

### Prova dei materiali su quattro soggetti (0.5.0, piano approvato il 31/12)

- [~] **Colori preparati offline** per `retro-city-car`, `sport-motorcycle`, Magnum (con meno bordo e luce propria) e panchina `bench0`: occlusione, cavità, spigoli, cielo dipinto su vernice e metalli, polvere in basso, gomme e cromature con un colore proprio, assi diverse tra loro. Zero disegni, texture, luci e shader di città in più. File: `tools/bake-materials.mjs`, `models/materiali/` (un file a modello), `lib/material-sample.js`, `lib/model-cars.js`, `lib/weapon-magnum.js`, `lib/props-geo.js`, `test/materiali.mjs`, `test/materiali-tavola.mjs`. Prima/dopo: `bologna.materiali(false|true)` (temporaneo). **Da fare:** foto in «Alta» e giudizio dell'autore; misura delle prestazioni; se approvata, portarla nel generatore dei veicoli (punto A) e togliere file laterale e interruttore. Limiti: le sagome lontane e i mezzi parcheggiati prendono solo il colore di base, non l'ombreggiatura; rugosità e riflesso non cambiano.
- [~] **Secondo giro, più deciso** (31/12: in gioco la differenza non si vedeva). Auto e moto: un solo shader di finitura condiviso, senza texture né `discard` (polvere grigio-beige in basso e dietro le ruote diversa per veicolo, fughe scure, pannelli di tono diverso, gomme, polvere dei freni, plastiche opache, metallo brunito, riflesso sulla vernice); Magnum brunita con spigoli consumati e calcio in legno; panchine con assi molto diverse, venature, viti e ruggine. File: `lib/finish-shader.js`, `lib/model-cars.js`, `lib/weapon-magnum.js`, `lib/props-geo.js`, `test/materiali-shader.mjs`. Aperto: sporco sul bordo dei vetri non fatto; le altre auto non hanno ancora la finitura; vista da dentro senza finitura; foto in gioco e prestazioni da controllare.
- [~] **Ritocchi dopo le foto** (31/12): fughe sottili in vernice scurita e solo sulle fughe vere; sporco distribuito (metà quasi pulite, poche molto sporche); Magnum più leggibile di notte; panchina un po' meno contrastata. Le mani sono tornate com'erano: per vertice venivano solo più rosse e piatte; servirebbe una texture o uno shader apposta. Piano per estendere la finitura: `piani/31b-estendere-materiali.md` (cartella delle prove), da decidere.
- [~] **Estensione alle auto più comuni** (approvata il 31/12): un file di colori per modello in `models/materiali/`, scaricato col modello (12 file, 1,4 MB); 4 byte per vertice (`aFin`), colori di prima intatti; una regola sola per riconoscere i materiali; soglie in proporzione all'altezza; finitura su 10 auto, moto sportiva e Magnum; fughe solo su citycar rétro, compatta sportiva e coupé familiare (sulle altre segnavano cornici o fascia del taxi, o non ce n'erano). Aperto: foto (`mat10.js`) e costo in gioco (`mat-costo.js`, con la variante senza rumore oltre 10 m), poi gli altri veicoli e le altre armi.
- [~] **Estensione a tutti i mezzi a motore** (31/12): 73 auto, furgoni e camion, 10 scooter e moto, Magnum; 85 file in `models/materiali/`, 2,1 MB in tutto (formato alleggerito: gzip, passi di 6, verde e differenze: un sesto di prima). Polvere ridotta di un quarto sulle tinte medio-scure; grana solo sulla plastica scura; scritte e rivestimenti senza grana. Le fughe scure solo sui modelli già controllati. Restano senza: biciclette, cargo bike, monopattini; bazooka e molotov (colori piatti da una tavolozza: per finirli serve un materiale in più, cioè uno shader in più). Elenco in `lib/material-list.js`. Aperto: foto (`mat11.js`), giudizio dell'autore, fughe sui nuovi modelli.

### Luce in chiesa e negli interni (richiesta del 31/12)

- [~] **Luce in chiesa e negli interni** (31/12, richiesta dell'autore: «Vorrei anche migliore illuminazione/effetti di luce e grafica in chiesa e interni»; piano approvato `29-luce-interni`, ramo `interni-050`). San Petronio: ombre cotte in angoli, imposte delle volte, piedi dei muri e cappelle (C1); macchie di sole dalle finestre vere, colorate dove le vetrate lo sono (C2); ombra morbida sotto sedie, panche e pilastri (C5); di notte la luce viene dalle lampade e candele disegnate, con alone, e le luci di navata senza lampada sono molto attenuate (C4); ciò che guarda le finestre al sole è più caldo (C3); le persone dentro non fanno più ombra solare. Interni: pozze di luce sotto le lampade disegnate in sala del Modernissimo, atrio dell'Autostazione e strada sotto Porta Europa (R1). File: `lib/sanpetronio-kit.js`, `lib/interior-light.js`, `lib/sanpetronio-lamps.js`, `layers/sanpetronio.js`, `lib/sanpetronio-chapels.js`, `lib/sanpetronio-choir.js`, `lib/rooms.js`, `layers/people.js`, `layers/modernissimo.js`, `layers/portaeuropa.js`, `test/luce-interni.mjs`.
  - **Da fare:** foto prima/dopo e misura di prestazioni (tetto +5% dentro la chiesa); approvazione dell'autore. Non fatti: C6 (raggi visibili, escluso), R2 (finestre vere nelle stanze) e R3 (aloni negli altri interni).
  - **Limiti:** un foro nuovo non fa entrare sole e una finestra distrutta continua a proiettare; la luce cotta delle lampade resta anche a lampada rotta; i pilastri non fanno ombra al sole nelle navatelle; negozi, caffè, Labàs, Galleria e le altre stanze con lampade irregolari o non disegnate restano a griglia uniforme.

### 0.5.0, collaudo dell’autore: punto 8, luce dei fari
- [~] Bordo del fascio sfumato a metri, niente luce prima di 1 m davanti ai fari (`lib/lights.js`), gocce illuminate solo fino all’altezza della sorgente (`lib/weather-fall.js`, solo la definizione di `lampAt`). Da vedere nel gioco.

### 0.5.0, punto 12: ombre dei lampioni
- [~] `lib/lamp-shadows.js` (una mesh a istanze, al massimo 160, spenta in Bassa), `ctx.lampsNear` in `layers/effects.js`, ombra di luna attenuata sotto i lampioni (`lib/people-view.js`). Foto del confronto da rivedere.
- [~] **Sagome più belle** (31/12, ramo `fix-prove-050`): persone (testa, spalle, braccia, gambe col passo), auto con abitacolo, finestrini e pancia scura, furgoni col cassone, bici e moto sottili, colore caldo, passaggio morbido fra lampioni (`lib/lamp-shadows.js`, `lib/vehicles.js`). Provate senza browser (`node test/lamp-shadows.mjs`) e su tavola disegnata (`tools/ombre-tavola.mjs`, `tools/ombre-eval.mjs`). Da vedere nel gioco: copione `prove050/citta/s12h.js`.

- [~] **Pavimento di Piazza Maggiore sfocato e con righe fuori posto** (31/12, ramo `luci-dinamiche`): lastra per lastra in `lib/places-maggiore.js` (`paving`), grana del granito in `lib/places-kit.js` (`grit`, solo con `w: 9`), seconda grana da vicino per pietra e asfalto in `lib/surfaces.js`. Da misurare con le altre luci prima di pubblicare.

### Strada e marciapiedi (richiesta del 27/12)

- [ ] Dividere meglio la strada dai marciapiedi: marciapiede leggermente rialzato in tutta la mappa dove c’è davvero. I pedoni non vanno in mezzo alla strada se non costretti o sulle strisce. Attenzione alle altezze: dopo non ci devono essere pedoni, props, veicoli, portici o altro compenetrati nel marciapiede o nella strada. Più bello, e con una fisica di veicoli e passi che renda bene salire e scendere, senza rompere nulla. Prima un piano, con una via campione.
- [ ] Auto parcheggiate (insieme ai marciapiedi): non devono invadere troppo né la carreggiata né il marciapiede; dove non ci stanno si tolgono; dove ha senso possono stare con due ruote sul marciapiede e due sulla strada (inclinate, con la fisica giusta). La vecchia proposta (PR #91) è stata chiusa: qui serve una soluzione nuova, da decidere.

### Fori e danni dei proiettili (richiesta del 27/12)

- [ ] Non si vedono i colpi dei proiettili né i danni che fanno: crearli e renderli realistici su case, palazzi, finestre, finestrini, props e tutto il resto (fori, scheggiature, intonaco saltato, polvere e schegge all’impatto, lamiera bucata, legno, pietra, vetro crepato), cercando riferimenti e asset online con licenza ridistribuibile. Prima controllare cosa c’è già e perché non si vede.

### Vetro e rotture (richiesta del 27/12)

- [~] **Gli scoppi rompono i vetri veri** (31/12, passo 1 del piano dei vetri, solo lo scoppio): `layers/fire.js` chiamava `ctx.panes.blast`, che non esisteva. Ora esiste (`lib/panes.js`, raggi in `lib/punch-hit.js`): stessa rottura del pugno, un vetro una volta, solo ciò che lo scoppio raggiunge sul suo piano, al massimo 12 per scoppio e 2 per fotogramma; i fori adesivi spariscono se il muro si apre. Restano fuori finestre alte dipinte, mezzi, magnum e oggetti lanciati. Prova `node test/glass-blast.mjs`; da vedere nel gioco.
- [~] **Vetri rifatti, piano 20** (31/12, ramo `vetri-050`): `lib/glass.js` (tre tipi, crepe, denti, aspetto), `lib/panes.js`, `lib/facade-panes.js`, `lib/punch-hit.js`, `lib/model-cars.js` (parabrezza crepato), `lib/transit-fixed.js` (pensiline), Magnum e oggetti lanciati. Attraverso un vetro vero rotto si passa e di corsa lo si sfonda. Prove `node test/glass.mjs`, `node test/glass-blast.mjs`; niente visto nel browser.
  - Restano: **passaggio dalle vetrine dipinte** (serve il registro dei fori, `lib/breach-*`, e che `addedOpenings` tenga anche `glass:`; oggi c’è un incavo buio); crepe nella pelle dei danni (piano 21); `lib/breach-wall.js` che usi `facade-panes.js`; vetri `MeshBasic` (Carracci, treni) e ritocco delle vetrine dipinte; bus senza `discard`.
- [ ] **Rifare tutti i vetri, da come si vedono a come si rompono** (dettagliata il 30/12; **ultimo lavoro della 0.5.0**, deciso dall’autore): finestre, vetrine, porte a vetri, pensiline, lucernari, finestrini e parabrezza di auto, bus e treni. Oggi le vetrine dipinte sui muri ricevono solo un adesivo di buco nero, i vetri veri (`lib/panes.js`) spariscono interi con poche schegge, e riflessi e trasparenza sono poveri.

  - **Aspetto:** riflessi di cielo e strada, trasparenza che cambia con l’angolo, un po’ di sporco e cornici; di notte la luce da dentro.
  - **Rottura e fisica:** crepe che partono dal punto colpito e crescono coi colpi; vetro **temperato** (finestrini, pensiline: tanti dadini) diverso dallo **stratificato** (parabrezza, vetrine: resta appeso a ragnatela); schegge che cadono, rimbalzano e restano a terra; denti di vetro sul telaio; suono diverso per tipo e grandezza.
  - **Giocatore:** pugno, calcio, armi, esplosioni, urti di persone, oggetti e veicoli; attraversando una vetrata di corsa o lanciati si passa e si rompe; **rotto il vetro si passa davvero**, senza muri invisibili; camminando sui cocci si sente; chi è vicino reagisce.
  - **Cosa fare:** è un sistema che tocca più moduli: si parte da `/speckit-specify`, con specifica e piano approvati dall’autore prima del codice. Prima si censiscono tutti i tipi di vetro e come si rompono oggi.
  - **Criticità:** una sola regola comune per tutti i vetri (anche quelli di un luogo aggiunto domani); ciò che si vede e ciò che è solido dagli stessi dati; vetri rotti che tornano interi solo lontano e non visti (`layers/mend.js`); poche superfici trasparenti grandi, niente `discard` in più, riflessi senza ridisegnare la scena, schegge con un tetto.
  - **File da guardare:** `lib/panes.js`, `lib/openings.js`, `lib/breach-geometry.js`, `lib/debris-pieces.js`, `layers/controls.js` (pugni), `lib/model-cars.js`, `lib/bus-damage.js`, `lib/transit-fixed.js`, `lib/env-light.js`, `lib/indoor.js`.
  - **Criteri di accettazione:** per ogni tipo di vetro: si crepa, si rompe e lascia cocci; da un vetro rotto passano giocatore, persone e proiettili; nessuna lastra o scheggia sospesa; riflessi visibili di giorno e di notte approvati dall’autore su foto; `node test/run.mjs` verde, console pulita, fps non peggiori nella stessa scena.
  - **Già tolto (30/12):** l’adesivo nero con le punte che `layers/destruction.js` metteva sulle finestre urtate e che restava in aria. Resta quello di `lib/panes.js` (pugni).
  - **Decisioni aperte:** se attraversare un vetro ferisce.
  - Vedi anche «Fori e danni dei proiettili» e «Riflessi e superfici bagnate, pioggia».

### Sangue realistico (richiesta del 27/12)

- [x] Rendere realistico il sangue (schizzi, macchie, pozze, su persone, muri e pavimenti, con ogni arma e urto). Ramo `sangue`: colori più scuri, macchie e schizzi più vari (8 forme), pozze irregolari che crescono in mezzo minuto e seccano, gocce che finiscono sul pavimento vero (scalini), niente schizzi su muri di altri piani, macchie su pelle e vestiti, un pugno ne fa meno di un colpo d’arma; le macchie vecchie spariscono quando non si guardano. Visto in headless a Piazza Maggiore, a terra e su un muro, di giorno e di notte. Restano: nei treni il sangue cade sui binari e non sul pavimento della carrozza; fps non misurati. Non c’è un’impostazione per spegnere il sangue. File: `lib/{blood,people-health,people-shader}.js`.

### Grafica generale

- [ ] **Migliorare la grafica generale**: estetica dei palazzi (facciate, cornici, balconi, varietà, proporzioni) e **texture sopra / negozi** — i soliti negozi generici rompono facilmente l'immagine (ripetitivi, texture che stonano); curare vetrine, insegne, materiali, illuminazione e coerenza visiva complessiva. Vedi anche le voci su illuminazione dinamica, riflessi/pioggia, post-produzione e asset autoriali/procedurali.

- [ ] **Migliorare la grafica e la pipeline di rendering (obiettivo qualità visiva GTA V 2013, compatibile con GitHub Pages)**. Procedere per blocchi misurabili, confrontando Piazza Maggiore e altre scene di giorno, notte e con pioggia.
  - [ ] (26/12, notte) **Superfici fotografiche in «Elevata»** (`lib/surfaces.js`, `textures/pbr/`): muri, tetti, strade.
  - [ ] (26/12) **Color grading «Bologna Cinematic»** (richiesta utente): ACES, preset giorno/tramonto/notte/nuvoloso/pioggia interpolati, interruttore, screenshot prima/dopo.
  - Vincolo dell’utente (26/12): le zone restano realistiche e fedeli a com’è davvero la città; niente colori o dettagli inventati.
  - [ ] (26/12, blocco 2) **Resa di distruzione**: esplosioni (flash, onda, fumo a strati, scintille, detriti, annerimento), fuoco (fiamme, braci, fumo, luce, bruciature, fumo residuo), brecce con sezione di muratura e interno senza vuoti, macerie varie e appoggiate, interni (luce, angoli, materiali, niente infiltrazioni), danni su veicoli/persone/colonne/alberi. Prima/dopo, ms/fps. **Stato 26/12**: fatto, sul ramo `grafica-rendering` (PR #77); resto in `piani/grafica-notte.md`. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).
  - [x] (26/12, blocco 3) **Vegetazione, acqua e liquidi**: alberi per specie con tronco, radici, corteccia, controluce e vento; erba 3D, siepi, cespugli, fiori, edera, vasi, foglie cadute; acqua di Nettuno, fontane e canali (riflessi, rifrazione, correnti, schiuma, caustiche, getti, spruzzi, sponde umide); pozzanghere; bevande, schizzi, sangue, superfici che asciugano. Alberi abbattibili e collisioni invariati. **Stato 26/12**: fatti erba 3D, alberi (radici, corteccia, controluce, foglie cadute), vasi/cespugli/siepi, Nettuno, canali e laghetti con pioggia. Mancano edera, rifrazione, spruzzi di oggetti che cadono in acqua. File: `layers/grass.js`, `layers/fountain.js`, `layers/trees.js`, `layers/streetlife.js`, `layers/streets.js`, `lib/props-geo.js`; resoconto in `piani/grafica-notte.md`.
  1. **Materiali PBR**: passare gradualmente a `MeshStandardMaterial` per facciate, pietra, mattoni, pavimentazione e arredi; normal map, roughness map, parallax mapping limitato alle superfici vicine; colori e texture più naturali.
  2. **Illuminazione indiretta**: HDRI locali coerenti con il cielo, PMREM, light probe e rimbalzi cromatici; valutare lightmap precalcolate in Blender per monumenti/luoghi statici e soluzioni procedurali per la città in streaming, preservando il ciclo giorno/notte, meteo e distruzione.
  3. **Ombre e ambient occlusion**: ombre morbide, contact shadows per persone, veicoli, sedie, vasi e dettagli architettonici; GTAO/SSAO a risoluzione ridotta e qualità adattiva, senza ridisegnare tutte le ombre a ogni frame.
  4. **Riflessi**: `MeshPhysicalMaterial` con clearcoat per carrozzerie, vetri credibili, environment map e reflection probe locali; valutare `CubeCamera` aggiornate solo quando necessario.
  5. **Imperfezioni**: decals e shader procedurali per sporco, umidità, crepe, intonaco usurato, muschio, escrementi di piccioni e pavimentazione consumata; usare `DecalGeometry` dove conviene, rispettando edifici rompibili, fisica e terreno.
  6. **Post-processing**: confrontare Neutral e ACES Filmic tone mapping, color grading, bloom moderato, SMAA o anti-aliasing temporale se sostenibile; motion blur opzionale e depth of field soprattutto in modalità foto.
  7. **Densità e qualità geometrica**: migliorare NPC, vegetazione, tavolini, sedie, piante nei vasi, infissi e decorazioni; riusare i modelli, instancing e LOD esistenti, senza impoverire le scene vicine.
  8. **Atmosfera**: perfezionare scattering, cielo, sole, foschia, nuvole e illuminazione atmosferica; valutare effetti volumetrici sui preset superiori.
  **Prestazioni**: mantenere Three.js/WebGL, asset locali e hosting statico su GitHub Pages. Riutilizzare streaming dei tile, risoluzione dinamica, instancing, batching, LOD e Meshopt già presenti; valutare KTX2/Basis per texture e Draco solo dove conveniente. Preset Prestazioni/Alta/Ultra e fallback mobile; misurare FPS, tempi GPU, memoria, caricamento e draw call su ogni intervento, rispettando `CONTRACT.md`. Valutare WebGPU in un secondo momento. Priorità iniziale: materiali, illuminazione e ombre/AO. Verificare anche la compatibilità con shader del terreno, crateri, portici, interni, lampioni, meteo e modalità foto.

  **Valutazione tecnica specifica del progetto (prima di implementare)**:
  - GitHub Pages è adatto al rendering sulla GPU del giocatore; il limite dell'hosting statico riguarda soprattutto peso, trasferimento e caricamento degli asset. Nessun backend necessario.
  - `MeshStandardMaterial`/`MeshPhysicalMaterial` non hanno costo automaticamente basso rispetto al Lambert attuale: `lib/facade.js`, `layers/streets.js`, `lib/model-cars.js` e `lib/people-shader.js` usano materiali Lambert con shader personalizzati, batching e/o instancing. Migrare per materiale e LOD, iniziando dalle superfici vicine e dalla carrozzeria; preservare gli hook di `lib/terrain.js`, `lib/lights.js`, `lib/weather-surface.js`, interni, crateri e distruzione. Testare la compilazione degli shader e il costo GPU prima di estendere la modifica a tutta la città.
  - Le lightmap Blender per l'intera Bologna non sono una buona prima scelta: geometria OSM generata e assemblata in streaming, ciclo solare dinamico, edifici distruttibili e necessità di UV secondarie, baking e memoria. Preferire occlusione ambientale precalcolata per vertice/materiale o per i luoghi statici, illuminazione indiretta procedurale e probe; provare una lightmap locale su Piazza Maggiore o un interno, separando la componente ambientale da ombre solari e luci variabili.
  - `layers/sky.js` contiene già cielo procedurale, sole, luna, nuvole, foschia, luci direzionale/emisferica e ombre PCF aggiornate a scatti. Regolare prima intensità, bilanciamento e contrasto; provare HDRI/PMREM dal cielo dinamico con aggiornamento limitato, evitando illuminazione doppia. La shadow map attuale segue il giocatore, è condivisa e non si aggiorna ogni frame: migliorare bias, risoluzione e copertura vicina o provare cascata locale mantenendo questo vincolo.
  - GTAO/SSAO richiedono buffer di profondità e ricostruzione delle normali; provare half-resolution con filtro bilaterale e rispettare stencil di interni, trasparenze, terreno deformato dagli shader e camera in prima persona. Le ombre blob e le ombre proiettate dei passanti esistono già: migliorarle prima di sostituirle. `CubeCamera` richiede fino a sei rendering della scena per aggiornamento: usare probe condivise a bassa risoluzione, aggiornate a intervalli o statiche per area; evitare una cubemap per auto o ogni frame.
  - Tone mapping Neutral, MSAA e risoluzione dinamica sono già in `main.js`; ACES è una scelta estetica da confrontare con colori e luminosità di giorno/notte. Integrare eventuale post-processing con `ctx.render`, gli effetti esistenti in `lib/high.js`, il ciclo `terrain.before/after` e stencil/depth; evitare catene di passaggi inutili e limitare motion blur e DOF ai casi in cui servono.
  - La città ha già world streaming, LOD, `InstancedMesh`/batching e Meshopt. Estenderli ai nuovi asset; KTX2/Basis serve soprattutto a ridurre memoria GPU e trasferimento, richiede decoder/worker locali e fallback; Draco è opzionale se Meshopt basta. Le decals singole possono aumentare draw call e z-fighting: usare atlas, instancing, maschere procedurali nei materiali e pooling per quelle dinamiche.
  - Obiettivo pratico: prima una scena campione con luce, facciate, pavimentazione, auto e arredi; confronto screenshot a parità di inquadratura/ora/meteo e benchmark della stessa scena prima/dopo. Solo dopo estendere a tutta la mappa. Il livello di GTA V è un riferimento estetico, non una promessa di equivalenza a parità di hardware. WebGPU resta un lavoro separato: gli shader personalizzati attuali e i loro hook richiederebbero adattamento; nessun beneficio grafico automatico.

### Alberi e vento

- [ ] **Vegetazione ed erba, miglioramenti grafici**: erba vera in prati, giardini e parchi (non una tinta piatta), cespugli, siepi, fiori, aiuole, rampicanti; texture del terreno, ombre e movimento col vento, con LOD per le prestazioni.

- [ ] **Sistemare il render degli alberi e renderli più belli** (forme/chiome più naturali, varietà, materiali e texture, LOD, ombre).
- [ ] **Vento** (da aggiungere in seguito): oscillazione di chiome, erba, oggetti leggeri, effetti atmosferici. In parte: le chiome oscillano secondo il meteo, pioggia e neve sono inclinate, c’è il suono del vento; restano erba e oggetti leggeri.

### Illuminazione dinamica completa (richiesta del 29/12)

- **Regola dell'autore (31/12):** l'illuminazione è una **tecnica**, non luci nuove sparse per la città. Usa solo ciò che esiste: lampioni nei dati, fari e freni dei mezzi, incendi, esplosioni, semafori. Le luci mancanti di una via si aggiungono dopo, con la skill `decora-via` (sezione «Luci della via»).
- [~] **Primo pezzo, sul ramo `luci-dinamiche`:** `lib/near-lights.js` sceglie le luci vicine e le dipinge nella mappa dei lampioni (`lib/lights.js`), con le ombre dei fari; opzione «Luci dinamiche» nelle impostazioni. Provata e scartata la luce calcolata punto per punto: da 40 a 24 fps in Piazza Maggiore.
- [ ] **Completare l’illuminazione dinamica della città**: oggi `lib/lights.js` dipinge i lampioni in una light field letta da tutti i materiali, `layers/sky.js` gestisce sole/luna/emisfero/ombre, `lib/near-shadow.js` la mappa d’ombra vicina, `lib/rooms.js` la luce degli interni e `lib/vehicles.js` disegna solo via shader le pozze dei fari; mancano luci dinamiche reali e coerenti per fari, lampioni, insegne, semafori, sirene, esplosioni, incendi, vetrine e interni, che reagiscano a ora, meteo e distruzione. Obiettivo: la notte e la pioggia devono avere la stessa profondità di GTA IV, non solo un velo di luce dipinta.

  - **Obiettivi:**
    - Fari delle auto (giocatore, traffico, mezzi di servizio) che illuminano davvero strada, muri, persone, veicoli e detriti; freni, indicatori e lampeggianti visibili a distanza.
    - Lampioni, insegne luminose, vetrine, semafori, luci degli interni e fuochi/incendi che proiettano luce locale credibile, con caduta, colore e superfici bagnate coerenti.
    - Sirene e lampeggianti con luce pulsante; esplosioni con lampo che illumina l’ambiente per un attimo.
    - Ombre/luci notturne gestite a budget, senza aggiornare costantemente shadow map costose.
  - **Cosa fare:** censire le fonti di luce esistenti in `lib/lights.js`, `layers/sky.js`, `layers/streetlife.js`, `layers/signs.js`, `lib/model-cars.js`, `lib/vehicles.js`, `layers/fire.js`, `lib/blast-fx.js`, `lib/rooms.js`; aggiungere un campo di luci dinamiche vicine con pool a numero fisso (niente `PointLight`/`SpotLight` per ogni lampione) e integrazione nei materiali condivisi; collegare fari/freni/sirene ai veicoli, lampi a esplosioni/fuoco/fulmini, vetrine/insegne a ora e meteo; esporre le nuove voci in `lib/gfx-settings.js` con fallback per Bassa/Media e telemetria.
  - **Criticità e cose da non rompere:** `patch()` di `lib/lights.js` e `patchWeather()` devono girare prima della prima compilazione (li chiama `layers/sky.js`); rispettare `lib/terrain.js`, `lib/weather-surface.js`, `lib/rooms.js`, stencil interni, crateri, brecce e `NO_BREACH`; niente luci con ombre per ogni fonte né `scene.traverse` per-frame; attenzione a shader variant/prewarm e a `lib/breach-switch.js`; budget su draw call, uniform e memoria; modalità Storia/Libero/Debug, touch, Chrome e Firefox/Zen.
  - **File da guardare:** `lib/lights.js`, `lib/near-shadow.js`, `layers/sky.js`, `lib/rooms.js`, `lib/model-cars.js`, `lib/vehicles.js`, `layers/traffic.js`, `layers/streetlife.js`, `layers/signs.js`, `layers/fire.js`, `lib/blast-fx.js`, `lib/env-light.js`, `lib/gfx-settings.js`, `layers/effects.js`, `lib/weather-state.js`.
  - **Criteri di accettazione:** di notte i fari illuminano la strada e i muri davanti all’auto; lampioni/insegne/vetrine/incendi producono luce locale visibile su asfalto, facciate, veicoli e persone; i lampeggianti pulsano; un’esplosione illumina l’ambiente per un breve lampo; nessuna luce attraversa i muri o resta accesa in un edificio distrutto; console pulita; `node test/run.mjs`, `node test/gfx.mjs`, `node test/piani.mjs`, `node test/placement.mjs` verdi; nessuna regressione percepibile di fps/p95 e misure in `tools/perf.mjs` a parità di preset.
  - **Prove:** scena campione a Piazza Maggiore, Via delle Moline e Via Goito di giorno, notte, pioggia e temporale; misurare prima/dopo con `tools/perf.mjs`/`tools/bench-ab.mjs`; controllare gli screenshots a parità di inquadratura; provare `?zona=stazione` e un interno.
  - **Dipendenze / decisioni aperte:** coordinare con «Riflessi e superfici bagnate, pioggia» e «Post-produzione cinematografica completa»; decidere quante luci dinamiche reali tenere (pool massimo) e se il campo luci diventa una nuova impostazione o resta dentro i preset.

### Riflessi e superfici bagnate, pioggia (richiesta del 29/12)

- [~] **Riflessi, superfici bagnate e pioggia al livello di GTA IV**: oggi abbiamo già `lib/weather-state.js` (sereno/coperto/pioggia/temporale/nebbia/neve), `lib/weather-fall.js` (gocce, fiocchi, schizzi, fulmini, gocce sul vetro dell’auto), `lib/weather-surface.js` (bagnato, pozzanghere, neve, anelli di pioggia, asciutto sotto i tetti), `lib/weather-audio.js`, `lib/weather-umbrellas.js`, `lib/env-light.js` (riflessi del cielo su vetri/carrozzerie/metalli) e gli anelli in `layers/streets.js`; manca la qualità diffusa e dinamica dei riflessi su asfalto bagnato, auto, vetri, acqua e delle gocce sulle superfici.
  - [~] (31/12, piano B 16.1) Mani, armi, cibo, sigaretta e abitacoli non si bagnano e non si innevano (`NO_WX` in `lib/terrain.js`, `lib/fp-lining.js`, `lib/weather-surface.js`); `userData.wx` per chi invece deve. In `grafica-050`, da provare.
  - [~] (31/12, piano B 16.2) Rumore di pozzanghere e neve da una texture 256×256 ripetibile con mipmap (`surf.noise`, `wxT` in `lib/weather-surface.js`) invece degli hash per pixel: campionatori al massimo 14 su 16 in Elevata.
  - [~] (31/12, piano B 16.3) Asfalto bagnato rifatto: alone liscio dei lampioni senza rumore, pozzanghere dal bordo netto che specchiano cielo, profili delle case e finestre accese, anelli solo nelle pozzanghere vicine, bordo dei portici sfumato (mappa dei tetti filtrata), bagnatura a zone, asciugatura più lenta.
  - [~] (31/12, piano B 16.4) Scie di lampioni, fari, freni, fuochi e insegne accese sulla strada bagnata (`lib/wet-streaks.js`, agganciato a `layers/effects.js`): un solo disegno, fino a 96, spente dietro un palazzo (due controlli di visibilità per fotogramma), sotto i portici, di giorno e a secco; seguono il ponte.
  - [~] (31/12, piano B 16.5) Gocce più fini e tenui davanti agli occhi, lunghe col vento e chiare in controluce; schizzi più piccoli (≤13 cm), meno opachi, entro 9 m (420 invece di 600).
  - [~] (31/12, piano B 16.6) Voce «Superfici bagnate» (`wet`: Semplici/Normali/Piene, uniform `wxC.w`, nessuno shader ricompilato): Bassa 0, Media 1, Alta ed Elevata 2; tabella in `README.md`.
  - [~] (31/12, piano B 19.1) `lib/fine-pass.js`: oltre 140 m (meno con la nebbia fitta) niente occlusione: saltati i campioni dell’AO e i 16 della sfocatura.
  - [~] (31/12, revisione) Mani, armi, persone e veicoli tagliati in due colori vicino ai monumenti illuminati: la causa era la soglia netta sulla normale della luce dei monumenti in `lib/lights.js`; ora è sfumata. Non era il bagnato.
  - [~] (31/12, abbellire a costo minimo, `grafica-050`) Luce fredda in R3: erano i fari delle auto del traffico alle spalle (`layers/traffic.js`, più deboli e caldi); un'auto attaccata dietro schiarisce ancora un poco. Pozzanghere più morbide (`lib/weather-surface.js`). Interno di autobus e tram asciutto (`wxBox` in `lib/weather-surface.js`, `saloon()` in `layers/weather.js`; provato solo l'autobus fermo).
  - [~] (31/12) Finestre accese con telai, tende, tinta e forza diverse per casa, stessa luminosità da vicino e da lontano (`lib/facade.js` `WINDOW_LIGHT`, `layers/buildings.js`, `lib/places-kit.js`). Ciottoli fotografici in via del Pratello (`layers/streets.js`). Saltati i calcoli di superficie che non cambiano nulla (`lib/surfaces.js`, `lib/facade.js`). Provati e annullati perché non si vedevano: giunti smussati delle lastre e mattoni più profondi. Costo da misurare a Mac fermo.

  - **Obiettivi:**
    - Asfalto e selciato bagnati che riflettono cielo, lampioni, fari, freni, insegne e facciate, con pozzanghere speculari e scie di luce; bagnato che si asciuga lentamente e resta asciutto sotto portici/interni.
    - Carrozzerie con clearcoat/riflessi ambiente e riflessi locali delle luci; vetri e parabrezza con riflessi/trasparenza credibili; acqua di fontane/canali/laghetti con riflessi migliori.
    - Pioggia più viva: strati in controluce, vento, schizzi a terra, spruzzi da auto/persone, gocce su finestre e vetri, fulmini con lampo e tuoni; neve coerente.
    - Effetti opzionali per preset (Bassa/Media/Alta/Elevata) senza costo a secco o su mobile.
  - **Cosa fare:** estendere `lib/weather-surface.js` con roughness/normal/riflessi locali e luce dei lampioni/fari nelle pozzanghere, riusando la light field di `lib/lights.js`; valutare reflection probe locali o screen-space/planar limitato per pozzanghere/acqua, senza cubemap per auto; migliorare `lib/env-light.js`/materiali di `lib/model-cars.js` e `lib/vehicles.js`; potenziare `lib/weather-fall.js` con spruzzi e gocce sulle superfici; collegare a `lib/grade.js`, `layers/sky.js`, `layers/streets.js`, `lib/gfx-settings.js`.
  - **Criticità e cose da non rompere:** gli shader chunk condivisi devono restare compatibili con terreno, crateri, brecce, interni, stencil e `NO_BREACH`; `patchWeather()` va chiamato prima della prima compilazione; evitare `CubeCamera` per veicolo o ogni frame; attenzione a `meshStandardMaterial`/Lambert e shader custom di `lib/vehicles.js`/`lib/model-cars.js`; niente acqua dentro gli interni; mantenere `lib/weather-state.js` come fonte unica; console pulita e prewarm.
  - **File da guardare:** `lib/weather-state.js`, `lib/weather-surface.js`, `lib/weather-fall.js`, `lib/weather-audio.js`, `lib/weather-umbrellas.js`, `lib/env-light.js`, `lib/lights.js`, `lib/grade.js`, `lib/gfx-settings.js`, `lib/model-cars.js`, `lib/vehicles.js`, `layers/sky.js`, `layers/streets.js`, `layers/traffic.js`, `layers/effects.js`, `layers/fountain.js`.
  - **Criteri di accettazione:** con pioggia a Piazza Maggiore le pozzanghere riflettono lampioni, fari, insegne e cielo; la strada bagnata ha specular e scie visibili; le auto hanno riflessi ambiente/luci coerenti; si vedono gocce su finestre/auto e spruzzi di passaggio; fulmini con lampo; sotto i portici e negli interni resta asciutto; niente artefatti/z-fighting; console pulita; `node test/run.mjs`, `node test/gfx.mjs`, `node test/dynres.mjs` verdi; nessuna regressione oltre i budget concordati di fps/p95/GPU.
  - **Prove:** confronto screenshot a Piazza Maggiore, Via delle Moline e in auto con pioggia/temporale, giorno e notte; `tools/perf.mjs` e `tools/bench-ab.mjs` a parità di preset; prove in Storia/Libero/Debug e touch; guardare dentro portici, negozi e gallerie.
  - **Dipendenze / decisioni aperte:** dipende da «Illuminazione dinamica completa» per le luci riflesse; decidere la tecnica di riflesso (SSR/planar/probe) e il preset minimo in cui attivarla.

### Post-produzione cinematografica completa (richiesta del 29/12)

- [ ] **Post-produzione cinematografica completa**: oggi `lib/fine-pass.js` fa già AO a metà risoluzione, glow e contrasto, `lib/grade.js` applica ACES e i preset giorno/tramonto/notte/nuvoloso/pioggia con vignetta e grana, `lib/upscale.js` gestisce «Nitida veloce»; mancano un vero pacchetto HDR/bloom, profondità di campo, motion blur, lens flare/ghost, aberrazione, auto-esposizione e trattamenti dedicati a cutscene/foto/azioni.
  - [~] (31/12, piano B 19.2) In Elevata (colore «Bologna Cinematic») preset per nebbia e neve; con pioggia, nebbia e neve l'alone parte morbido e i bianchi pieni tengono un po' di forma; di notte con pioggia o nebbia le luci sbavano di più; a sereno invariato (`lib/grade.js`, `lib/fine-pass.js`).
  - [~] (31/12, piano B 19.4) Cursore «Sfocatura» in modalità Foto: profondità di campo con fuoco al centro dell'inquadratura, solo con il passaggio di post-produzione (Alta/Elevata); lo shader si crea solo la prima volta che si usa. Bassa e Media (19.3), motion blur ed effetti dell'obiettivo non fatti (`lib/fine-pass.js`, `layers/controls.js`).

  - **Obiettivi:**
    - Bloom/HDR selettivo su lampioni, insegne, fari, fuochi, esplosioni e vetri, senza alone su UI né su superfici opache.
    - Profondità di campo in modalità foto/cutscene e, se sostenibile, in momenti selezionati; motion blur opzionale in guida/azione; lens flare/ghost, lens dirt, aberrazione cromatica e vignetta/grana coerenti con «Bologna Cinematic».
    - Esposizione automatica/adattiva leggera tra interni bui e strada; grading che segue ora, meteo, cinema e sostanze (`lib/high.js`) senza doppio tone mapping.
    - Impostazioni e preset chiari: Bassa/Media senza costi, Alta/Elevata con effetti selettivi e possibilità di spegnerli.
  - **Cosa fare:** estendere `lib/fine-pass.js` con pass aggiuntivi a risoluzione ridotta e ricomposizione, integrandoli in `lib/env-light.js`/`main.js` e nel percorso `ctx.render`/scene target; aggiungere uniform in `lib/grade.js`; collegare foto/cutscene (`layers/controls.js`, `lib/photo-store.js`) e sostanze (`lib/high.js`); aggiungere opzioni in `lib/gfx-settings.js` e test in `test/gfx.mjs`/`test/dynres.mjs`.
  - **Criticità e cose da non rompere:** rispettare depth/stencil di interni, trasparenze, terreno deformato, brecce e `NO_BREACH`; niente doppio tonemapping con `NeutralToneMapping`/ACES; compatibilità con FSR/upscale e risoluzione dinamica; niente catene di passaggi inutili, allocazioni per-frame o target mai liberati; costi misurabili su iGPU/MacBook Air e telefono; `Esc` e UI sempre leggibili.
  - **File da guardare:** `lib/fine-pass.js`, `lib/grade.js`, `lib/env-light.js`, `lib/upscale.js`, `lib/high.js`, `lib/gfx-settings.js`, `main.js`, `layers/sky.js`, `layers/controls.js`, `lib/photo-store.js`, `lib/dynamic-res.js`, `test/gfx.mjs`, `test/dynres.mjs`, `tools/perf.mjs`.
  - **Criteri di accettazione:** in Elevata lampioni/insegne/esplosioni hanno bloom selettivo senza bruciare l’immagine; in foto/cutscene DOF e lens effects sono visibili e disattivabili; motion blur opzionale non impasta l’immagine; interno buio → strada luminosa non acceca; UI e changelog restano nitidi; console pulita; `node test/run.mjs`, `node test/gfx.mjs`, `node test/dynres.mjs` verdi; nessuna regressione oltre i budget di fps/p95/GPU nei preset interessati.
  - **Prove:** screenshot prima/dopo a parità di scena/ora/meteo (Piazza Maggiore giorno/notte/pioggia, interno, esplosione, guida); confronto preset Bassa/Media/Alta/Elevata; `tools/perf.mjs` e `tools/bench-ab.mjs`; prova su telefono/touch.
  - **Dipendenze / decisioni aperte:** da coordinare con illuminazione e riflessi; decidere quali effetti restano solo in modalità foto/cutscene e quali sempre attivi in Elevata; decidere se introdurre TAA/SMAA o restare su MSAA/upscale.

### Asset autoriali e procedurali (richiesta del 29/12)

- [ ] **Migliorare gli asset della città mescolando librerie online con licenza e generazione procedurale**: oggi facciate, edifici, negozi e arredi sono in larga parte procedurali (`lib/facade.js`, `lib/facade-detail.js`, `layers/buildings.js`, `lib/props-geo.js`, `layers/streetlife.js`, `layers/signs.js`, `lib/quadrilatero-sign.js`, `lib/lettering.js`, `lib/surfaces.js`, `textures/pbr/`), con kit riusati e i soliti negozi generici; alcuni modelli vengono già da librerie online (Rocketbox, Vinish.Dev, ecc. in `models/`, con crediti in `CREDITS.md` e `models/CREDITS.txt`). Serve una pipeline chiara per prendere asset gratuiti con licenza ridistribuibile e affiancarli a generatori procedurali, senza asset remoti a runtime.

  - **Obiettivi:**
    - Più varietà visibile di facciate (cornici, balconi, portoni, infissi, intonaci, mattoni, tetti), negozi/vetrine/insegne, arredi urbani, piante, targhe, poster, decals e dettagli di strada.
    - Meno ripetizione e meno “modelli rozzi”: scegliere prima modelli/texture pubblici di qualità (CC0/CC BY/MIT/Apache/PD) e usarli come riferimento/base, integrandoli con generatori procedurali per varianti, danni, insegne, colori e adattamento a Bologna.
    - Rispettare fedeltà e regole dell’autore: niente dettagli inventati dove ci sono dati/foto reali, niente monumenti duplicati, ogni asset con crediti e licenza.
  - **Cosa fare:** fare un inventario dei buchi visivi con screenshot; cercare e valutare librerie online con licenza chiara; creare strumenti/locali di conversione (Meshopt/KTX2/WebP, atlas, LOD, collisioni) simili a `tools/build-vehicles.mjs`; integrare i pezzi in `lib/facade.js`/`layers/buildings.js` (facciate), `layers/streetlife.js`/`lib/props-geo.js` (arredi), `layers/signs.js`/`lib/quadrilatero-sign.js`/`lib/lettering.js` (insegne) e `lib/surfaces.js`/`textures/pbr/` (materiali); aggiornare `CREDITS.md`, `models/CREDITS.txt`, pannello Crediti; usare instancing/batching/LOD.
  - **Criticità e cose da non rompere:** licenze solo redistribuibili e crediti obbligatori nello stesso commit; niente dipendenze/CDN/asset remoti a runtime; peso repo/GitHub Pages e memoria GPU; draw call e streaming; z-fighting; gli asset devono restare distruttibili e coerenti con `lib/breach.js`, `lib/indoor.js`, `lib/terrain.js`, `lib/facade.js`; non rompere l’estetica realistica di Bologna né i test di placement/piani.
  - **File da guardare:** `lib/facade.js`, `lib/facade-detail.js`, `lib/surfaces.js`, `layers/buildings.js`, `layers/streetlife.js`, `layers/signs.js`, `lib/props-geo.js`, `lib/props-art.js`, `lib/quadrilatero-sign.js`, `lib/lettering.js`, `layers/trees.js`, `textures/pbr/`, `models/`, `CREDITS.md`, `models/CREDITS.txt`, `layers/controls.js`, `tools/`.
  - **Criteri di accettazione:** in una via campione (Piazza Maggiore, Via delle Moline, Via Zamboni) si vedono più facciate/negozi/arredi diversi e meno ripetizioni riconoscibili; ogni nuovo asset ha autore, URL, licenza e modifiche in `CREDITS.md`/`models/CREDITS.txt` e nel pannello Crediti se richiesto; nessun asset remoto a runtime; console pulita; `node test/run.mjs`, `node test/gfx.mjs`, `node test/placement.mjs`, `node test/piani.mjs` verdi; nessuna regressione di fps/draw call/memoria oltre i budget.
  - **Prove:** screenshot prima/dopo della stessa via; controllo crediti/licenze; prova di distruzione e collisione sugli asset nuovi; `tools/perf.mjs` e `tools/bench-ab.mjs`.
  - **Dipendenze / decisioni aperte:** si collega a «Migliorare la grafica generale», «Personaggi e animazioni…», «Interni…» e al blocco «Contributi della comunità open source»; decidere le librerie/fonti da usare e quanto spingere sul procedurale rispetto ai modelli scaricati.

### Densità e varietà urbana (richiesta del 29/12)

- [ ] **Rendere la città più densa e varia di dettagli, come una città viva e non una serie di strade vuote**: oggi la mappa è enorme e ha già tanti elementi (`layers/streetlife.js`, `lib/props-geo.js`, `layers/signs.js`, `layers/moline.js`, `layers/nightlife.js`, `layers/people.js`, `layers/traffic.js`, `lib/crowd-lod.js`, `lib/traffic-lod.js`), ma molte vie si somigliano e mancano dettagli minuti che fanno la differenza: arredi, rifiuti, cantieri, cartelloni, dehors, merci, fiori, biciclette parcheggiate, segnaletica, vetrine e vita di quartiere.

  - **Obiettivi:**
    - Più varietà per quartiere e per ora del giorno: centro, università, portici, mercato, stazione, periferia, notte; niente “soliti negozi generici” o file di oggetti identici.
    - Più dettagli di strada credibili e coerenti con Bologna: cassette, bidoni, transenne, cantieri, cassette di frutta, fioriere, menù, manifesti, adesivi, rastrelliere, monopattini, biciclette, cartelli, edicole, luminarie, gazebo, dehors, oggetti dimenticati.
    - Folla e traffico più vari e distribuiti (persone con ruoli/oggetti diversi, veicoli differenti, gruppi e attività per zona) sfruttando i LOD esistenti, senza pop-in né cali di fps.
    - Tutto coerente con la città vera: niente dettagli inventati dove ci sono foto/dati reali; usare fonti online con licenza e generatori procedurali con crediti.
  - **Cosa fare:** mappare le vie più povere di dettagli con screenshot; definire kit di arredi/dettagli per tipo di quartiere (condivisi con «Asset autoriali e procedurali» e «Interni…»); aggiungere spawn/variazioni deterministiche per zona e ora in `layers/streetlife.js`, `layers/moline.js`, `layers/nightlife.js`, `layers/signs.js`, `lib/props-geo.js`; diversificare folla/traffico nei rispettivi layer e `lib/density.js`/`lib/crowd-lod.js`/`lib/traffic-lod.js`; rispettare placement, marciapiedi, carreggiate e distruttibilità; misurare draw call, triangoli, memoria e streaming.
  - **Criticità e cose da non rompere:** niente oggetti in mezzo alla strada o sui binari, niente muri invisibili/compenetrazioni, tutto fisico e distruttibile (`registerProp`/`carveProps`, `lib/breach.js`, `lib/panes.js`), niente allocazioni per frame, rispettare `lib/far-cull.js`, streaming, LOD, `CONTRACT.md`; il traffico e i pedoni non devono superare i limiti di densità né peggiorare fps/p95; crediti per asset online; modalità Storia/Libero/Debug, touch.
  - **File da guardare:** `layers/streetlife.js`, `lib/props-geo.js`, `lib/props-art.js`, `lib/props-data.js`, `layers/signs.js`, `layers/moline.js`, `layers/nightlife.js`, `layers/people.js`, `layers/traffic.js`, `lib/crowd-lod.js`, `lib/traffic-lod.js`, `lib/density.js`, `lib/far-cull.js`, `layers/stream.js`, `lib/quadrilatero-sign.js`, `test/placement.mjs`, `test/placement-traffic.mjs`, `test/run.mjs`, `tools/perf.mjs`.
  - **Criteri di accettazione:** in un giro a piedi in Piazza Maggiore, Via delle Moline, Via Zamboni e zona stazione si vedono più dettagli e varietà rispetto a prima, con quartieri riconoscibili; nessun oggetto in carreggiata o compenetrato; tutti gli oggetti nuovi sono fisici/distruttibili; console pulita; `node test/run.mjs`, `node test/placement.mjs`, `node test/placement-traffic.mjs`, `node test/piani.mjs` verdi; nessuna regressione oltre i budget di fps/p95/draw call/memoria.
  - **Prove:** screenshot prima/dopo delle stesse vie a diverse ore; conteggio oggetti/draw call; `tools/perf.mjs`/`tools/bench-ab.mjs`; prova di corsa, salto, urti, distruzione e ricarica della zona.
  - **Dipendenze / decisioni aperte:** da coordinare con «Asset autoriali e procedurali» e «Parco veicoli e LOD compressi dai modelli veri»; decidere quanti dettagli aggiungere per zona e quanto usare librerie online rispetto ai generatori procedurali.

### Distensione del FOV ad alta velocità in auto (richiesta del 30/12)

- [~] **Far «distendere» il campo visivo (FOV) quando si guida molto veloce in auto**: oggi `lib/driving.js` (`camera()`) ha già un accenno di effetto velocità: il FOV parte da 62° (75° in portrait) e somma `+6°` in prima persona, `+min(13, sp * 0.34)` con la velocità avanti e un ulteriore termine se si è sotto sostanze; è lineare, arriva al massimo a circa 137 km/h e si nota poco. Deve diventare un effetto visivo riconoscibile di «distensione» ad alta velocità, legato alla velocità dell'auto e non a un semplice zoom, senza dare nausea né rompere la camera in curva. Voce del piano **0.5.0 «Fondamenta visive»**, area grafica / effetti visivi, in coordinamento con «Post-produzione cinematografica completa».
  - **In develop, provato dall'autore il 30/12:** `lib/speed-view.js` (quanto si apre, curvatura, distanza della telecamera), `lib/driving.js`, `lib/fine-pass.js` (`lens`: la curvatura c'è solo con «Occlusione ambientale e glow»). Moto, furgoni e camion come prima. Il 01/01 l'autore accetta l'intensità attuale, anche se la trova un po' attenuata.

  - **Obiettivi:**
    - In auto, accelerando da fermo il FOV si allarga in modo progressivo e percepibile solo sopra una soglia di velocità (es. autostrada, tangenziale, lunghi rettilinei), con un massimo contenuto; in città a velocità normale resta quasi invariato.
    - L'effetto è fluido: nessuno scatto all'accelerazione, in frenata, in curva o al passaggio tra prima e terza persona; tornando fermi il FOV rientra dolcemente. Funziona sia in prima persona sia nella camera dietro l'auto, con il modello attuale di `lib/driving.js` (incluso `this.first`, il FOV base 62°/75° e la camera dietro con `sp`).
    - Se possibile, lieve componente di «distensione» cinematografica (es. FOV + leggera sensazione di velocità) coerente con i futuri effetti di post-produzione/motion blur, senza diventare un effetto da corridoio o da nausea.
    - Nessun effetto indesiderato su moto, bici, autobus, treni, a piedi, in foto, nei dialoghi/cutscene o dopo terapie (`lib/high.js`).
  - **Cosa fare:** rivedere la formula del FOV in `lib/driving.js` (`camera()`): soglia, curva non lineare (es. smoothstep/saturazione) e tetto massimo; valutare il legame con la velocità avanti `v.u` (non il valore assoluto in retromarcia) e con `this.two`; mantenere la smoothing già presente e aggiornare `updateProjectionMatrix()` solo quando il valore cambia davvero; esporre eventualmente un'interruttore/impostazione in `lib/gfx-settings.js` (area effetti visivi) e collegarlo a `lib/fine-pass.js`/`lib/grade.js` se si aggiunge la parte post-produzione; aggiornare `README.md`/menu Comandi solo se serve un'opzione visibile.
  - **Criticità e cose da non rompere:** `lib/driving.js` è condiviso da auto, moto/bici (`t.two`) e mezzi pesanti: non alterare la camera di guida o gli altri effetti (`this.shake`, `pull`, `tilt`, `v.roll`, `high.drive`, `sprint`); non toccare il FOV della modalità foto (`layers/controls.js`), della telecamera libera, dei dialoghi (`lib/talk.js`), di `lib/boarding.js`, `lib/train-drive.js` e `lib/high.js` (che modifica temporaneamente `camera.fov`); rispettare `cam.aspect < 0.8` (75° vs 62°), il touch e i preset grafici senza cambi automatici di qualità; nessuna allocazione per frame, nessun nuovo passaggio a schermo intero o `discard`/luce; `node test/run.mjs`, `test/gfx.mjs` e `test/dynres.mjs` verdi; console pulita; Firefox/Zen e `Esc` invariati.
  - **File da guardare:** `lib/driving.js` (`camera()`, `shut()`, `update`), `main.js` (FOV base e tone mapping), `lib/high.js`, `lib/fine-pass.js`, `lib/grade.js`, `lib/gfx-settings.js`, `lib/dynamic-res.js`, `layers/controls.js` (foto/FOV), `lib/talk.js`, `lib/boarding.js`, `lib/train-drive.js`, `README.md`, `tools/vivo.mjs`, `tools/perf.mjs`, `test/gfx.mjs`, `test/dynres.mjs`, `test/run.mjs`.
  - **Criteri di accettazione:**
    - In auto, da fermo a velocità massima su un rettilineo, il FOV si allarga in modo chiaramente percepibile rispetto a oggi (valore misurato da console/telemetria) e torna a rientrare frenando fino a fermarsi, senza salti.
    - A velocità di città l'effetto è minimo o nullo; in retromarcia non aumenta (o aumenta in modo trascurabile); il tetto massimo è rispettato.
    - Prima persona e camera dietro l'auto si comportano in modo coerente; nessun effetto su moto/bici/mezzi pesanti se non richiesto, e nessun effetto in foto, dialoghi, telecamera libera, treni o a piedi.
    - `camera.fov` non varia con sostanze/altri effetti in modo imprevisto; nessuna allocazione per frame né regressione di fps/p95 misurata con `tools/perf.mjs` in guida a Piazza Maggiore e in un rettilineo veloce; console pulita.
    - Test automatico nuovo o esistente per la curva FOV (soglia, tetto, ritorno) verde; `node test/run.mjs`, `node test/gfx.mjs`, `node test/dynres.mjs` verdi.
  - **Prove:** `tools/vivo.mjs` in auto (Piazza Maggiore, tangenziale/lunga strada, di giorno/notte, pioggia) misurando `camera.fov` a 0, 30, 50, 80, 130 km/h e in frenata; confronto screenshot in prima e terza persona; prova con moto/bici e in modalità foto; `node test/run.mjs`, `test/gfx.mjs`, `test/dynres.mjs`; `tools/perf.mjs` prima/dopo.
  - **Dipendenze / decisioni aperte:** da coordinare con «Post-produzione cinematografica completa» (0.5.0) per l'eventuale motion blur/velocità; decidere se l'effetto vale solo per le auto o anche moto/bus, se aggiungere un'interruttore nelle impostazioni degli effetti visivi (default acceso) e i valori esatti di soglia, massimo e curva (da tarare a occhio con l'autore; l'effetto attuale è già in `lib/driving.js`).

### Tecniche di resa grafica: cielo, acqua, luce e colore (richiesta del 30/12)

- [ ] **Coprire l'elenco di tecniche chiesto dall'autore senza rifare ciò che c'è**: molte esistono già e vanno migliorate dentro le voci pianificate per la 0.5.0, poche sono nuove.

  | Tecnica | Oggi | Dove si fa |
  |---|---|---|
  | Cielo HDRI | cielo procedurale con ciclo giorno/notte (`layers/sky.js`), nessuna immagine HDRI | «Illuminazione dinamica completa» |
  | Environment map | c'è: il cielo sfocato si riflette su vernici e vetri (`lib/env-light.js`) | «Riflessi, superfici bagnate e pioggia» |
  | Shader dell'acqua | c'è per il Nettuno (`layers/fountain.js`) e i canali (`layers/streets.js`) | «Riflessi, superfici bagnate e pioggia», «Canali di Via Reno» |
  | Riflessi planari | non ci sono | «Riflessi, superfici bagnate e pioggia» (pozzanghere e acqua) |
  | Texture e normal map | ci sono per muri, tetti e strade in «Elevata» (`textures/pbr/`) | «Migliorare la grafica generale» |
  | Ombre morbide | ombre PCF, più una mappa ravvicinata (`lib/near-shadow.js`) | «Illuminazione dinamica completa» |
  | Ambient occlusion | c'è, a metà risoluzione (`lib/fine-pass.js`) | «Post-produzione cinematografica completa» |
  | Particelle | pioggia, neve, fuoco e detriti | «Riflessi, superfici bagnate e pioggia», «Resa di distruzione» |
  | Luce volumetrica | non c'è (solo da valutare) | **nuova**: «Illuminazione dinamica completa» |
  | Color grading | c'è: ACES e preset per ora e meteo (`lib/grade.js`) | «Post-produzione cinematografica completa» |
  | Path tracing | non c'è | **nuova**: vedi sotto |

  - **Obiettivi:** luce volumetrica (raggi del sole tra portici e vie, coni dei lampioni con nebbia e pioggia); riflessi planari nelle pozzanghere o nell'acqua; cielo più ricco; ombre dai bordi più morbidi.
  - **Criticità e cose da non rompere:** i 45 fps non sono ancora raggiunti (vedi «Ottimizzazione di base prima della 0.5.0»). I riflessi planari ridisegnano la scena una seconda volta. Niente passaggi a schermo intero o luci con ombra senza misura. Ogni effetto pesante si può spegnere, e le impostazioni non cambiano da sole. Un HDRI scaricato deve avere licenza libera e va nei crediti, e va conciliato con il ciclo giorno/notte.
  - **File da guardare:** `layers/sky.js`, `lib/env-light.js`, `lib/fine-pass.js`, `lib/grade.js`, `lib/near-shadow.js`, `layers/fountain.js`, `layers/streets.js`, `lib/gfx-settings.js`.
  - **Criteri di accettazione:**
    - ogni tecnica nuova si vede in un confronto prima/dopo a parità di inquadratura, ora e meteo;
    - si può spegnere dal menu Grafica;
    - con l'effetto spento gli fps sono quelli di prima;
    - console pulita e `node test/run.mjs` verde.
  - **Decisioni aperte:**
    - **Path tracing:** in tempo reale su questa città, a 45 fps su un MacBook Air, non è realistico. Si può al più valutare per la sola modalità foto, ad immagine ferma, ed è un lavoro grosso (libreria o motore a parte). Serve la scelta dell'autore: foto, oppure si scarta.
    - L'autore decide l'ordine e la release. Per i sistemi nuovi (volumetrica, riflessi planari, path tracing) si parte da `/speckit-specify`.

### Albe e tramonti (richiesta del 31/12)

- [ ] **Rendere albe e tramonti particolarmente belli**: oggi il cielo (`layers/sky.js`) sfuma i colori in base alla sola altezza del sole, quindi l'alba è un tramonto al contrario, identica ogni giorno. Le nuvole sono un solo strato e prendono poco colore, non ci sono raggi né velature alte, e la luce calda cambia poco facciate e strade. Devono diventare i momenti più belli della giornata, da fermarsi a guardare.

  - **Obiettivi:**
    - **Cielo:** passaggio ricco dall'arancio all'orizzonte al rosa, al viola e al blu; dalla parte opposta al sole la fascia rosa con sotto l'ombra blu della terra; sole grande, basso e arrossato, senza bordo netto.
    - **Nuvole accese:** illuminate da sotto, orlo dorato vicino al sole, rosa e poi viola quando è sceso; qualche velatura alta e sottile che resta accesa per ultima.
    - **Alba diversa dal tramonto:** più fresca, rosa e limpida, con foschia bassa; il tramonto più caldo e polveroso.
    - **Ogni giorno diverso:** intensità, tinte e nuvole variano da un giorno all'altro, con alcuni tramonti spettacolari e altri più quieti.
    - **Città:** luce radente su mattoni, torri e colli, ombre lunghe e azzurrate, vetri che riflettono il cielo acceso; dopo il tramonto un'ora blu in cui si accendono finestre e lampioni.
  - **Cosa fare:**
    1. Foto di riferimento di tramonti e albe veri a Bologna (solo da guardare) e tavola di com'è oggi, stesse inquadrature.
    2. Colori separati per mattina e sera e una variazione del giorno. Oggi l’orologio gira sulle 24 ore e non conta i giorni: serve un contatore, salvato con i progressi.
    3. Nuvole: colore preso dal sole attraverso lo spessore già calcolato (canale `lit` della mappa), più lo strato alto nella stessa mappa.
    4. Accordare luce del sole, luce diffusa, foschia lontana e il preset `sunset` di `lib/grade.js`, che oggi vale anche per l'alba.
    5. Raggi del sole solo per ultimi, se il tempo di disegno lo permette.
  - **Criticità e cose da non rompere:**
    - Il cielo copre molto schermo: il lavoro va nella mappa delle nuvole, disegnata a strisce poche volte al secondo, non in ogni pixel. Nessun passaggio a schermo intero, luce, ombra o `discard` nuovi; nessuna allocazione per fotogramma (`setTime` gira a ogni frame).
    - `u.low`, `u.hor`, `u.opp`, `uNight` e `ctx.lightDir` servono anche a foschia, riflessi (`lib/env-light.js`), meteo e colore finale: cielo, foschia lontana e riflessi devono restare dello stesso colore, senza riga all'orizzonte.
    - Il sole che passa alla luna sotto l'orizzonte non deve dare scatti di luce o di ombre; le ombre lunghissime non devono tremare.
    - Con coperto, pioggia, nebbia e neve l'effetto si spegne con gradualità. La pioggia che finisce al tramonto può lasciare uno spiraglio acceso, solo se viene bene.
    - Deve essere bello anche in Bassa e Media, dove il colore finale non c'è; niente tinte da cartolina o viola fluorescenti.
  - **File da guardare:** `layers/sky.js`, `lib/grade.js`, `lib/env-light.js`, `lib/fine-pass.js`, `layers/weather.js`, `lib/facade.js` (finestre che si accendono), `lib/gfx-settings.js`.
  - **Criteri di accettazione:**
    - Alla stessa inquadratura e alla stessa altezza del sole, alba e tramonto si distinguono a colpo d'occhio.
    - Cinque giorni di fila danno cinque tramonti diversi; lo stesso giorno ricaricato dà lo stesso.
    - Facendo scorrere l'ora dalle 19 alle 22 e dalle 5 alle 8 non si vedono scatti, strisce di colore, righe all'orizzonte o cambi improvvisi delle ombre.
    - Mezzogiorno e notte fonda restano com'erano, confronto pixel per pixel a scena ferma.
    - Tempo di disegno entro +0,2 ms in Elevata e invariato in Bassa, misurato con `tools/perf.mjs`.
    - Console pulita; `node test/run.mjs`, `test/gfx.mjs` e `test/shaders.mjs` verdi.
  - **Prove:** foto prima/dopo da San Luca, colle dell'Osservanza, cima della torre Asinelli, Piazza Maggiore, via Rizzoli verso il sole e un portico, a ore fisse (alba, sole basso, tramonto, ora blu) e con sereno, poche nuvole e coperto. Il giudizio finale è dell'autore.
  - **Vedi anche:** «Tecniche di resa grafica: cielo, acqua, luce e colore» (raggi del sole), «Illuminazione dinamica completa», «Post-produzione cinematografica completa».
  - **Deciso dall'autore il 31/12:** nella 0.5.0, da fare subito; questi momenti durano il **doppio** (la luce calda passa da circa 2 minuti e un quarto a 4 e mezzo reali, il sole basso sull'orizzonte da 20 a 40 secondi). L'orologio rallenta con gradualità quando il sole è basso; il resto del giorno e della notte tiene la velocità di oggi, quindi il ciclo si allunga di circa 5 minuti. Chi usa `ctx.clock.minutesPerSecond` (treni, orari) deve seguire il rallentamento.

## Luoghi ed edifici

### Via Calzolari

- [x] Ricreare Via Alfredo Calzolari seguendo la skill `decora-via`; rendere visitabile il civico 34 con appartamenti ispirati agli annunci di affitto: easter egg, non menzionarlo in alcun changelog. Piano approvato; prima versione scartata dall’autore. In develop (28/12, non pubblicato su main): strada ricostruita con case su impronte OSM (`lib/calzolari-street.js`), edificio del 34 e secondo edificio del complesso modellati da foto/planimetrie con balconi a cassetta sui fianchi corti (non sulla facciata strada a fessure), ingresso pedonale a destra delle cassette postali, garage sulla facciata strada, cancello verde scorrevole e corte parcheggio a ovest, scala, ascensore con scelta del piano nella cabina e tre appartamenti (3°, 6°, 7° piano) arredati con arredi fisici separati (`lib/calzolari-plan.js`, `lib/calzolari-model.js`, `lib/calzolari-furnish.js`, `layers/calzolari.js`, `main.js`, `models/calzolari/`, `CREDITS.md`, `piani/via-alfredo-calzolari.md`); nessun POI/indicatore in mappa, caricamento senza messaggio dedicato e nessuna zona di prova. Restano: brecce sulle facciate nuove, garage/interni garage e interrato, piani 1–2–4–5 chiusi, finestra bagno 6°, residenti, prova completa dell’autore (non eseguita su sua richiesta).

### Supermercati e negozi (richiesta del 27/12)

- [ ] Aggiungere **supermercati e negozi** in città, utili per la vita quotidiana e per le commissioni dei coinquilini: punti vendita con interni visitabili, arredi fisici e distruttibili come gli altri luoghi, prodotti acquistabili, casse/commessi, orari, insegne, ingresso nella mappa e nei Punti di interesse. Da decidere elenco, catene (reali o verosimili) e assortimento; seguire le regole di `ricreare-interni` e i crediti.

### Treni di notte (richiesta del 27/12)

- [x] Dentro i treni di notte è troppo buio: aggiungere le luci interne (plafoniere nelle carrozze, vestiboli e cabina), accese di notte e sotto terra, visibili anche da fuori dai finestrini, senza nuove luci con ombre. In PR (branch auto-in-fuga): luce cotta nei vertici degli interni (`lib/train-models.js`, attributo `aLamp`) accesa dallo shader di notte (`layers/treni.js`), senza luci vere; cabina di guida più chiara (`lib/train-drive.js`); automotrice ALn con interni e finestrini accesi. Resta: nel Frecciarossa sotto terra e nelle carrozze a due piani le pareti sono quasi bruciate (già così prima, solo attenuate le due piani).

### Piazza Verdi e largo Respighi (richiesta del 27/12)

- [ ] Skill `decora-via` su piazza Verdi (già decente: partire da cosa c’è e cosa differisce dal vero) e su largo Respighi: prima i piani in `piani/`, da approvare, poi il codice. In coda dopo proiettili, animazioni e voci, piani veri e vetro. Sostituisce via Riva di Reno.

### Facoltà di Ingegneria (richiesta del 27/12)

- [ ] La sede di viale Risorgimento: esterni e interni fedeli a quelli veri, percorribili, e il parco davanti. Prima rilievo e piano.

### Porte delle mura (richiesta del 27/12)

- [ ] Sistemare tutte le porte della città sul perimetro delle mura (le porte storiche): fedeli a quelle vere, rilievo porta per porta con foto, ai posti e alle quote giuste, percorribili dove lo sono, senza glitch né muri invisibili, con la distruttibilità della città. Prima un controllo di come sono oggi.

### Scale, sottopassaggi e Scaravilli (richiesta del 27/12)

- [~] Persona in spalla sulle scale: non ci si blocca più, si lancia e si posa; dal fondo delle scale si vede la città.
- [ ] Scaravilli: muro invisibile e colonne sospese. Restano le segnalazioni di `test/muri.mjs` in altri luoghi (Montagnola, Pincio, Galliera, San Petronio), da verificare una per una. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).

### Treni: interni di guida e binari 1-2 Est (richiesta del 27/12)

- [ ] Interni della cabina di guida troppo finti: rifarli, con modelli veri presi in rete (licenza ridistribuibile) se esistono. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).
- [ ] Piazzale Est, binari 1-2: banchina o arredi si intersecano con i binari su cui devono passare i treni. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).
- [ ] Memoriale della Shoah: tra il memoriale e la strada glitch e piani mancanti. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).
- [ ] Glitch uscendo dai sottopassaggi (cima delle scale bianca). — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).
- [ ] Fra i binari e via de’ Carracci non c’è niente: metterci ciò che c’è davvero (da controllare su Google Maps o simili), compreso ciò che divide la via dalla stazione e dai binari. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).

### Stazione Centrale rifatta (richiesta del 26/12, ramo stazione-centrale)

Piano approvato in `piani/stazione-centrale.md`: blocchi pubblicabili, ognuno con PR verso `develop`.

- [x] 0. Rilievo (gioco e OpenStreetMap fatti; foto e Street View blocco per blocco).
- [x] 1. Kiss&Ride: uscita delle auto su via Serlio, rami dall'asse Nord-Sud, rampa di via de' Carracci solo per taxi (`lib/binari-{plan,drive,under}.js`, `layers/binari.js`, `lib/roadgraph.js`). Guidato in Chrome headless da via Svampa e dall'asse Nord-Sud fino a via Serlio.
- [x] 2. Taxi vivi in fila, sotto e nel piazzale (`lib/taxi-rank.js`, `lib/station-crowd.js`): tassista a bordo, il primo carica un passante e parte, gli altri avanzano; taxi ridipinti di bianco.
- [x] 3. Tutti i binari sul tracciato vero, con scambi, pali e filo (`tools/build-rail.mjs`, `data/rail.json`, `lib/rail-net.js`).
- [x] 4. Treni: modelli scaricati dove ci sono (Vinish.Dev CC BY, ALn 663 di pasticcia), preferiti ai modelli fatti in casa (richiesta del 26/12); Rokk e Vivalta a due piani in Blender (`lib/train-models.js`, `models/trains/`).
- [x] 5. Treni rifatti, partono e arrivano, si viaggia a bordo. Fatto nel branch `stazione-treni` (da pubblicare): carrozze collegate e tutte aperte, porte che scorrono, gente che sale e scende, tabelloni e annunci sugli orari veri, meno treni di notte, AV in movimento, interno dei due piani allineato (`layers/treni.js`, `lib/train-{run,deck,people,board,models}.js`, `lib/trains.js`). Vagone sospeso al binario 3: non riprodotto (carrelli più pieni da lontano). Poi: treni guidabili (`ctx.trains.run.take(i)`: mancano muri che seguono il treno fuori dal posto e la scelta dello scambio).
- [x] Prova del 26/12: banchine rialzate (`lib/binari-surface.js`), ruote del Rokk/Vivalta (`tools/blender/train-rock.py`), tetto, passeggeri sui sedili veri (`lib/train-models.js`, `lib/binari-people.js`), manifesti e foglio dei cartelli pieno (`lib/binari-kit.js`), città visibile sulle rampe aperte (`layers/binari.js`), sgommate e pezzi alla quota della rampa (`lib/vehicle-fx.js`).
- [ ] Kiss&Ride: altri piani invisibili o quote sbagliate da localizzare con l'utente; (binari visti dal piano di sopra del Rokk: finestrini alzati nel branch `stazione-treni`).
- [ ] 6. Piazza delle Medaglie d'Oro e facciata.
- [ ] 7. Piani interni.
- [~] 8. Passata finale (percorsi, crediti, mappa fatti; prestazioni non misurate). Il fast food si chiama «Burger Kong» ovunque nel gioco.

### Stazione, blocco 7: interni e tutti gli edifici (richiesta del 26/12: «tutti gli interni fatti bene e tutti i plessi sensati come nella realtà»)
- [x] 7a binario 1 e atrio (26/12): tettoia a capriate, vetrine, lampioni, marmo, biglietterie, chioschi, tabacchi, tattile. Da fare: 7b scale mobili e ascensori, 7c Carracci, 7d sala AV, 7e sottopassaggi e Kiss&Ride, 7f edifici fuori, 7g passaggio XX Settembre.
- [x] 7b scale mobili e ascensori usabili (26/12, ramo `stazione-scale`), posizioni da OpenStreetMap: rampe di Kiss&Ride, sala AV, binari AV, via de' Carracci, sottopassaggio centrale–banchine, sottopassaggi–Kiss&Ride; ascensori atrio–sottopassaggio, 4 banchine, Carracci (3 piani), 2 sala–binari AV. Non fatti (in OSM ma dove il gioco non ha quel piano): scale mobili AV a u -147…-262, ascensori a u -203 e u 174. File: `lib/station-lifts.js`, `lib/station-escalators.js` (nuovi), `lib/binari-plan.js`, `lib/binari-under.js`, `layers/binari.js`, `lib/station-crowd.js`, `lib/station-inside.js`, `layers/stazione.js`, `lib/binari-surface.js`. `tools/vivo.mjs` ora porta la scheda in primo piano (senza, i fotogrammi non giravano).
- [x] 7d e 7e (ramo `stazione-av`): sala AV, banchine AV, sottopassaggi e Kiss&Ride arredati (macchinette, negozi, banchi, cartelli gialli e blu, tabelloni con orologio, granito, scala dell’atrio in marmo). File: `lib/station-av-fit.js` (nuovo), `lib/binari-under.js`, `lib/binari-kit.js`, `lib/binari-plan.js`, `layers/binari.js`. Da fare: fps, servizi, vani vetrati alti.
- [x] 7c ingresso di via de' Carracci (26/12, ramo `stazione-carracci`): atrio sull'impronta OSM (way 447910981), porte a u -70/-45/-14, scorrevoli, pensilina curva scura, marciapiede con paletti e percorso tattile, rete traforata a ovest, atrio con colonne, biglietterie, distributori, tabellone, panche, gente; vetri, paletti, rete e arredi si rompono. Non fatti: seconde scale mobili a u -92…-74 e -4…15, scale esterne a u -9…18, stazione sopraelevata del Marconi Express, tornelli. File: `lib/station-carracci.js` (nuovo), `lib/binari-plan.js`, `lib/binari-surface.js`, `layers/binari.js`, `lib/station-crowd.js`, `lib/canopy-break.js`, `lib/visitabili.js`.
- [ ] Rilievo piano per piano ed edificio per edificio (`piani/stazione-interni.md`), poi atrio e ali, sottopassaggi, Kiss&Ride, sala AV e banchine AV, ingresso Carracci, piazzali Ovest ed Est, anche da fuori.

- [ ] Galleria che collega piazza XX Settembre a viale Pietramellara (richiesta del 26/12, in questo lavoro): rilievo, poi percorribile, fedele e rompibile.

### Piazza delle Medaglie d'Oro (blocco 6)
- [x] **Prove più veloci** (richiesta 26/12): `?zona=stazione` (`main.js`, `layers/stream.js`), browser sempre aperto (`tools/vivo.mjs`, `test/chrome.mjs`), controllo dei piani senza browser (`test/piani.mjs`).
- [x] **Stazione Centrale · treni guidabili** (richiesta 26/12, blocco 11 di `piani/stazione-centrale.md`; branch `stazione-guida`, da pubblicare): E alla testa o in coda di ogni treno (dal marciapiede o da dentro), cabina e vista esterna, binari veri con scambi (A/D), fine binario e urti che fermano, porte, fari, fischio, AV sotto terra (poche decine di metri: finiscono i binari), i muri seguono il treno, lasciato lontano torna all'orario. File: `lib/train-{drive,cab,sound,run,deck}.js`, `lib/rail-graph.js`, `lib/rail-net.js`, `lib/geo.js` (`moveWall`), `layers/treni.js`, `layers/controls.js`, `test/run.mjs`. Restano: sentire i suoni con le orecchie, fps sul Mac durante la guida, chi sale o scende alle fermate di un treno guidato, tasti su telefono.
- [x] **Piani veri nel motore** (ramo `piani-veri`, non ancora pubblicato: fatti `geo.floor(x, z, y)`, sotterranei dichiarati con `geo.addStorey` (stazione, cinema), muri con un'altezza, razzi, proiettili, scoppi, pugni, sangue, oggetti lasciati o lanciati, persone posate (anche sui treni in corsa); `geo.openings` e `ctx.underground` non ci sono più. File: `lib/{geo,binari-storey,places,craters,physics,dropped,punch-hit,train-deck,weapon-bazooka,weapon-magnum}.js`, `layers/{binari,modernissimo,fire,carry,people,controls,breach,portaeuropa,traffic}.js`, `test/{piani,run}.mjs`. Restano: veicoli sotto terra (`geo.under`, `geo.vfloor`, `v.deep`); il driver a parte di `layers/binari.js` (scale mobili, parapetti, occhio al livello delle aperture) e le altre stanze che camminano il giocatore; soffitti e muri sotterranei restano dentro `storey.hit`; arredi di strada portati sotto terra non si vedono lì. Vera scala per il Kiss&Ride accanto al marciapiede di via de’ Carracci (u -190..-161) da fare.) Richiesta: fix definitivo di pavimenti invisibili, razzi e scoppi sotto terra; richiesta 26/12): (1) una sola funzione per i pavimenti che tiene conto dell'altezza e delle aperture (`geo.floor(x, z, y)`), ogni sotterraneo dichiara piani e buchi; (2) muri e soffitti con un'altezza; (3) camminata, salti, persone, veicoli, razzi, esplosioni e oggetti usano quella, e spariscono i casi speciali (`ctx.underground`, `deep`, `geo.openings`, il driver a parte di `layers/binari.js`). Ramo a sé, un sistema alla volta, test prima. Ore di lavoro.
- [x] **Rampa di via Serlio** (26/12): la faccia sopra l’imbocco lontano della galleria ora arriva al terreno, niente più striscia di cielo (`lib/binari-drive.js`). Da guardare guidando.
- [x] Selciato, aiuola con il memoriale della ruota, pennoni, pensiline, paletti, taxi, facciata (`layers/piazzale.js`, `lib/piazzale-plan.js`, `layers/stazione.js`). Aggiunti (ramo `stazione-piazzale`): 4 lampioni alti a disco, cartelli, biglietterie automatiche, defibrillatore, idrante, pali con telecamere, paletti e bici sul cordolo dell’isola (`lib/piazzale-things.js`, `lib/piazzale-plan.js`). Rastrelliere non messe (nessuna in OSM né nelle foto).
- [x] Passaggio pedonale fra piazza XX Settembre e viale Pietramellara (senza nome, scelta del proprietario): pavimento a onde, ballatoi d’acciaio con scale, tende, mattoni (`layers/stazione-passaggio.js`). Il ballatoio dei residenti è chiuso da un cancello in cima alle scale.

### Stazione: passata finale (26/12 notte, ramo `stazione-finale`)
- [ ] Rimasti dei blocchi: pugni e calci sulla struttura e sui parapetti, auto che esplodono sotto terra, anima delle colonne spezzate, pali sovrapposti nell’atrio, tabelloni PARTENZE/ARRIVI dai treni veri, notifiche sopra la barra del treno, scale di Carracci e interne che mostrano la sala vera, cielo nelle trincee, pedoni sopra le scale aperte, numeri dei binari AV in mezzo alle scale. File: `lib/{binari-damage,binari-drive,binari-under,notify,pits,station-est,station-furnish,train-drive}.js`, `layers/{binari,controls,fire,people}.js`. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).
- [ ] Restano: fps sul Mac (`tools/perf.mjs`); suoni da ascoltare; percorsi a piedi e in auto da fare a mano; vetrine sotto la pensilina ovest non entrabili; lapidi della facciata da confrontare con foto; scale mobili AV a u -147…-262 e seconde di Carracci non fatte.

### Stazione, secondo giro (clone r2-stazione, da testare)

- [ ] **Kiss&Ride: uscita sbagliata**: l’uscita non esce affatto in via de’ Carracci ma in via Serlio (dove c’è già una strada); verificare online/com’è nella realtà e correggere l’uscita del Kiss&Ride. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).

- [x] **Sottopassaggio**: chi entrava dal fianco di una scala restava bloccato. Sistemato.
- [x] **Kiss&Ride e taxi**: corsia a senso unico con rampe da e per via de’ Carracci (pianta da OpenStreetMap), guidabile; 22 taxi e 5 auto sono veicoli veri. Sotto il piano stradale i veicoli hanno griglie di collisione proprie (`v.deep`, `geo.under`, `geo.vfloor`). Il traffico automatico non ci passa.
- [x] **Via Matteotti**: sul ponte i veicoli erano nascosti e senza collisioni (bandiera HIDDEN data ai ponti di OSM); tolti anche i pali invisibili dei piloni sotto l’impalcato.
- [x] **Memoriale della Shoah**: piazza ristretta, fuori da carreggiate e marciapiede di via de’ Carracci.
- [x] **Ingresso di via de’ Carracci** arretrato dalla strada.
- [x] **Palazzo ovest e padiglioni sul piazzale** (Caffè del Piazzale, Burger Kong, atrio, sala d’attesa, Polfer, bagni e bagagli): interni percorribili; si ordina al banco dei caffè e del Burger Kong; arredi registrati con `registerProp` (qui `lib/indoor.js` è uno stub).
  File: `lib/binari-drive.js`, `lib/binari-plan.js`, `lib/binari-under.js`, `layers/binari.js`, `lib/station-furnish.js`, `lib/station-plan.js`, `lib/station-model.js`, `lib/station-inside.js`, `layers/stazione.js`, `lib/driving.js`, `lib/vehicle-hit.js`, `lib/vehicles-ai.js`, `lib/unstick.js`, `lib/riders.js`, `lib/geo.js`, `lib/roadgraph.js`, `layers/traffic.js`, `layers/bridge.js`, `lib/shoah-plan.js`, `layers/food.js`, `lib/food-view.js`, `layers/poimenu.js`, `lib/visitabili.js` (copia da stage-physics), `lib/indoor.js` (stub).

### Treni fermi ai binari

- [x] 11 treni di superficie e 2 Frecciarosa all'Alta Velocità, lunghezze reali: Intercittà (E.464), Frecciarosa 1000 e 500, Frecciabanca, Rokk, Popp, Vivalta, OBBB Reiljet e nightget. Marchi storpiati.
- [x] Una carrozza per treno a porte aperte: si sale, si cammina, si siede (E); qualche passeggero; segnati in mappa.
- [ ] Salita al piano superiore di Rokk e Vivalta (si percorre solo il piano basso).
- [ ] Verificare su telefono, Firefox e livelli di densità bassi. Frecciabanca: non confermato che nel 2026 fermi ancora a Bologna.
- File: lib/trains.js, layers/treni.js (nuovi); main.js (layer "treni"), lib/binari-plan.js (floorArea, binari AV), lib/binari-under.js (tolto il vecchio treno finto), layers/binari.js (seduti sottoterra), layers/traffic.js (niente prompt taxi dal piano AV).

### Stazione: Kiss&Ride e Alta Velocità

- [x] Kiss&Ride: ingresso da via Domenico Svampa come su OpenStreetMap (rampa curva, galleria sotto via de' Carracci), uscita su via de' Carracci a est; rampe percorse in auto nei due sensi e a piedi (`lib/binari-plan.js`, `lib/binari-drive.js`, `layers/binari.js`).
- [x] Kiss&Ride: ingresso nord e sud dall’asse Nord-Sud e prosecuzione a est (OSM): disegnati (ramo stazione-centrale).
- [x] Alta Velocità: tolte le barriere invisibili ai bordi delle banchine (si scende sui binari e si risale) e oltre le testate (`lib/binari-plan.js`, `lib/binari-under.js`, `layers/treni.js`, `layers/binari.js`).

### Via Pescherie Vecchie e il Quadrilatero (richiesta del 26/12, ramo via-pescherie-vecchie)

- [x] **Piano** in `piani/via-pescherie-vecchie.md` (skill `decora-via`): approvato dall'utente il 26/12/2026. Mercato di Mezzo solo piano terra.
- [x] **Blocchi 1-4 fatti, da provare tutti insieme** (ramo `via-pescherie-vecchie`, commit locali, non pubblicato): facciate, insegne, serrande con graffiti, banchi, tavoli/sgabelli/sedie separati e fisici, pavimenti per via, lanterne, stelle del jazz (`layers/quadrilatero.js`); 12 locali dove entrare (`layers/quadrilatero-locali{,2,3}.js`); gente e ritmi (`layers/quadrilatero-vita.js`); dati e strumenti (`lib/quadrilatero-{plan,faces,palette,styles}.js`, `tools/{build,patch}-quadrilatero.mjs`); prova senza gioco `node tools/smoke-quadrilatero.mjs`.
  Palazzo dei Banchi: soffitto sotto il tetto (il cielo si vedeva dai passaggi). File: `lib/places-maggiore.js`.
  Non verificato: tutto a vista nel gioco vero. Insegne: circa 15 viste su Street View, le altre supposte (elenco in `piani/via-pescherie-vecchie.md` 2f-2g).
  Da fare: banchi che spariscono o si coprono di notte; più insegne viste da vicino; Cibo Veloce (Caprarie) e Caffè Masino (fuori dalle vie del piano); scatto di 0,37 s alla prima costruzione di `quadrilatero.js` (da spezzare); 88 disegni nel layer delle facciate (budget 60).

### Làbas, vicolo Bolognetti 2 (clone r2-labas, da testare)

- [x] **«Fare il Làbas»**: lo spazio sociale nell’ex convento dei Santi Leonardo e Orsola. Cortile con archi su colonne sui quattro lati, finestre con tende rosse, striscione, bandierine, tavoli da birreria, tavolini pieghevoli, banchi del mercato contadino con gazebo, gallerie voltate, ciclofficina Labike, ingresso dal vicolo con scritta a spruzzo, bar. Si siede, si ordina al banco, al mercato o dal posto, si consuma; arredi, casse e gazebo spostabili; persone secondo l’ora; luce, pioggia fuori dai portici, edificio evidenziato in mappa.
  Verificato da foto: cortile e portici, striscione, arredi, gazebo, muro dipinto sul vicolo. **Senza foto:** interno del bar (inventato), posizione di ingresso/bar/ciclofficina, orientamento delle facce del cortile. Murales e grafica originali; prezzi inventati. Mercato sempre montato (nella realtà è un giorno a settimana). Il cancello sul retro visto in una foto non è modellato.
  File: `layers/labas.js`, `lib/labas-{plan,arch,things,art}.js`, `main.js`.

### Porta Europa, l’edificio-ponte su via Stalingrado (clone r2-portaeuropa, da testare)

- [x] **«In via Stalingrado c’è un ponte di Bologna Fiere, o di CUBO… fallo uguale»**: era Porta Europa (piazza Sergio Vieira de Mello). Via Stalingrado ora passa sotto a livello strada (auto nei due sensi, traffico, pedoni); sopra, la piazza rialzata con i giardini e quattro scale, il portale con ponte degli uffici e passerella vetrata, il padiglione curvo a sud, le ali con la griglia rossa, le torri in pietra, l’insegna storpiata «Unibol GRUBBO» e due sale «CUBBO» visitabili (reception, opere, mediateca con posti a sedere). Sulla mappa è evidenziato.
  Da controllare a mano: quote e proporzioni (stimate da foto), fps sul posto, passaggio dei bus di linea sotto la piazza.
  Dopo una ricostruzione dei dati: `node tools/patch-portaeuropa.mjs data`.
  File: `layers/portaeuropa.js`, `lib/portaeuropa-plan.js`, `lib/portaeuropa-kit.js`, `tools/patch-portaeuropa.mjs`, `lib/roadgraph.js`, `layers/people.js`, `main.js`, `data/t/1_-2.json`, `data/t/1_-3.json`, `data/props/1_-2.json`, `data/props/1_-3.json`, `data/far.json`, `data/lamps.json`, `lib/weather-surface.js` (coperture non-edificio: `ctx.roofs`), `README.md`.

### Galleria Accursio (clone r2-accursio, da testare)

- [x] **«Fai anche realistici gli interni di Galleria Accursio»**: rifatti i passaggi di Palazzo d’Accursio chiamati così da OpenStreetMap: Cortile d’Onore con portici su tre lati, fronte rinascimentale con orologio, ingressi da Piazza Maggiore (portale e porta nord), dal portico della Farmacia Comunale, da ovest; Farmacia Comunale e URP entrabili; arredi mobili, persone, luci, edificio evidenziato in mappa. Misure stimate. Il sottopassaggio di via Rizzoli (l’odonimo ufficiale «Galleria Accursio») NON è stato toccato.
  File: `layers/galleria.js`, `lib/galleria-plan.js`, `lib/galleria-arch.js`, `lib/galleria-shops.js`, `lib/places-maggiore.js`, `layers/buildings.js`, `lib/portico-trim.js`, `main.js`, `.claude/skills/ricreare-interni/SKILL.md`.

### Gelateria Giannino, Due Torri (clone r2-giannino, da testare)
- [x] Gelateria entrabile in via San Vitale 2/a, angolo via Zamboni (parodia della Gelateria Gianni): facciata verso le torri e porta dal portico, banco con 24 gusti dai cartellini veri, cono o coppetta a scelta preparati dal gelataio, da mangiare camminando o seduti, arredi fisici, sulla mappa tra i posti visitabili. File: `layers/giannino.js`, `lib/gelato.js`, `lib/food-view.js`, `layers/food.js`, `layers/vie.js`, `main.js`.
- [ ] Nessuna foto pubblicata di interno e facciata di questa sede: la sala riprende quella di via Montegrappa (unica foto ufficiale), banco, facciata, disposizione e prezzi sono supposti. Da rifinire se l’utente manda foto.

### Piazza Maggiore viva: quattro bar e musicisti di strada (clone r2-piazza, da testare)

- [x] **Bar veri, con sala percorribile, banco, barista, clienti e dehors** (si ordina al banco o al tavolo, B per consumare): Caffè Vittorio Emanuele (Piazza Maggiore 1), La Torinese (Piazza Re Enzo 1/c), Bidibo (Piazza Maggiore 2/d), Bar Romano (Via de’ Pignattari 1). 56 tavolini, tutto mobile; chi è seduto su una sedia urtata si alza. Nomi e posizioni da OpenStreetMap e siti di recensioni (fonti nel README), **non** da Google Maps; interni, colori, listini e insegne sono inventati. Da confermare che siano aperti e come sono dal vivo.
- [x] **Musicisti di strada**: fisarmonica (davanti ai Banchi), violino (Nettuno), chitarra e cajón (lato Palazzo Comunale), con pubblico, custodia per le monete (E) e musica registrata (più brani per strumento, a caso); si sente solo il più vicino. **Da ascoltare a orecchio.**
  Tolti i tre caffè anonimi che `layers/centro.js` metteva in piazza.
  File: `layers/caffe.js`, `lib/caffe-data.js`, `layers/buskers.js`, `lib/busker-music.js`, `lib/busker-spots.js`, `main.js`, `layers/centro.js`, `layers/poimenu.js`, `layers/controls.js`, `layers/food.js`, `lib/food-view.js`, `lib/crowd-nav.js`, `lib/openings.js` (8→16 aperture, come r2-freud), `README.md`, `sounds/CREDITS.txt`.

### Piazza Verdi: Bar Freud e UniBo Store (clone r2-freud, da testare)

- [x] **Bar Freud**: portico delle Scuderie aperto davanti al bar (nei dati mancava), due porte, sala percorribile con banco (E per ordinare), barista, clienti, dehors con sedie nere, arredi mobili. Insegne «Bar Freud» e «Bar Freud & Cantoncino»: nelle foto trovate l’insegna è ancora «Bar Piccolo&Sublime», da confermare sul posto.
- [x] **UniBo Store**: dietro la serranda dipinta «Cooperativa Libraria» nel murale (si apre 10–19, chiusa il murale è identico a prima), commesso, clienti, si compra al banco e il capo finisce nello zaino.
  I graffiti del muro d’angolo sono arretrati di 3,2 m sul nuovo fondo del portico; tolti i tre dove ora ci sono le porte del bar.
  Dopo una ricostruzione dei dati: `node tools/patch-freud.mjs` (dopo `patch-scuderia` e `build-props`).
  File: `layers/freud.js`, `layers/unibostore.js`, `lib/verdi-kit.js`, `tools/patch-freud.mjs`, `data/t/0_-1.json`, `data/props/0_-1.json`, `layers/graffiti.js`, `layers/streetlife.js`, `layers/tobacco.js`, `layers/poimenu.js`, `layers/controls.js`, `lib/openings.js` (8→16 aperture), `main.js`.

### Benzinai e carburante

- [ ] **Benzinai fedeli agli originali, senza marchi**: ricostruire distributori realmente presenti a Bologna, rispettando posizione, struttura, accessi e disposizione delle pompe, ma senza loghi né marchi; usare arredi fisici e mantenere percorribili le aree di servizio. **Ambito 0.6.0 (deciso il 29/12):** quelli lungo i viali e quello in via Riva Reno.
- [ ] **Carburante**: aggiungere serbatoio, indicatore e consumo ai veicoli, con comportamento chiaro quando il carburante finisce; permettere il rifornimento alle pompe.
- [ ] **Servizi a pagamento**: pagare il carburante e riparare a pagamento i veicoli danneggiati presso i benzinai, integrando saldo, costo e ripristino con i sistemi esistenti. Definire prezzi e interazione prima dell'implementazione.

### Luoghi, edifici e ambiente

- [x] **Spawn point**: all’avvio (senza salvataggio) il giocatore deve partire nell’incrocio fra Via Indipendenza, Via Ugo Bassi e Via Rizzoli, cioè nella piazza davanti a Sala Borsa (lato Piazza Nettuno / via Ugo Bassi–Rizzoli), con visuale sensata verso il centro. **Già fatto** (commit `6ee9c87`, poi `0aee705`; `layers/controls.js`: default `{ x: -37, z: -94, yaw: Math.atan2(-10, -74) }`): verificato su :8160 con stato pulito, parte a (-37, -94) davanti a Sala Borsa con HUD “Via Francesco Rizzoli” e vista su Piazza Maggiore; da pubblicare in main.

- [x] **Bar Maurizio** (rifatto da foto in via Guerrazzi 22, sotto il portico: insegne al neon, saletta con bancone, bottiglie, tavoli, dehors, si ordina; `layers/maurizio.js`, `lib/luoghi-kit.js`, `layers/food.js`, `lib/food-view.js`; l’utente lo chiama “Bar Mauro”; il vero è Bar Maurizio): locale reale da ricreare fedelmente, visitabile e usabile.
- [ ] **Osteria delle Donzelle** (l’utente la chiama “Osteria Belle Donnine”; la vera è Osteria delle Donzelle): ricreare il locale reale, visitabile, con tavoli/cucina/ordini.
- [x] **Via delle Moline fatta bene**: sistemare bene la via (edifici, negozi, arredo urbano, atmosfera) come nella realtà. Fatta il 25/12, pubblicata nella 0.2.0: stato e cose mancanti in fondo a `piani/via-delle-moline.md`. File: `layers/moline.js`, `layers/moline-locali.js`, `lib/moline-plan.js`, `tools/patch-moline.mjs`, `layers/streets.js`, `layers/buildings.js`, `lib/portico.js`, `lib/luoghi-fronts.js`, `main.js`, `data/t/0_-1.json`, `data/props/0_-1.json`, `tools/queries/portici-comune.json`.
- [x] **Via delle Moline: graffiti veri e nomi storpiati** (25/12): nomi storpiati ovunque; graffiti disegnati in stile writer (`lib/graffiti-styles.js`). Poi ritagli da foto libere di Wikimedia Commons in `textures/graffiti.webp` (crediti in `CREDITS.md` e nel menu); skill `graffiti`.
- [x] **Via delle Moline: seconda tornata** (25/12): teatro vuoto e senza notifiche; più props e tavolini fuori; più gente la sera; crêperie («Bomboclat») e libanese («Lebanon Snack») visitabili.
- [ ] **Pizzeria Sorbillo** (l’utente la chiama “Pizzeria Sorbitto”; la vera è Sorbillo): ricreare la pizzeria reale, visitabile e con ordini/pizze.
- [ ] **Bar all’incrocio fra Via Francesco Acri e Via dei Bibiena**: ricreare il bar reale all’angolo tra via Francesco Acri e via dei Bibiena (zona Aldrovandi / Santo Stefano; verificare nome e indirizzo attuali, probabilmente Kaffeina Kaffè in via dei Bibiena 3a): locale visitabile e usabile, con banco, ordini, dehors, insegna, arredi, barista e clienti.
- [ ] **Bar di Via Petroni**: ricreare i bar reali della via della zona universitaria (oltre al già fatto Bar Freud in via Petroni 4/a / Piazza Verdi) — es. Caffè Petroni (via Petroni 27), Jimmy Cocktail Lab & Food (via Petroni 32/c), Birroteca Lupulus, La Cambusa e gli altri locali della via — verificare nomi/indirizzi attuali; ciascuno visitabile con interno, banco/ordini, dehors, insegna e clienti.
- [ ] **Navigli di Bologna fatti bene**: ricostruire fedelmente il sistema dei canali e dei “navigli” di Bologna (Canale di Reno, Canale delle Moline, Canale Navile, Porto, Sostegno della Bova, ponti, chiuse, mulini, lavatoi e tratti a cielo aperto o tombati, es. via delle Moline / via Capo di Lucca), con acqua credibile (corrente, riflessi, sponde, scalinate), percorsi pedonali e barche/navigazione dove storicamente possibile; verificare tracciati e stato attuale su OpenStreetMap e foto storiche, integrare con Via delle Moline e il resto della mappa senza rompere edifici e dati esistenti.

- [x] **Stazione Ovest** (piazzale ovest): rifatti da foto il corpo basso con le cinque porte, l’atrio (soffitto a cassettoni, tabelloni, lanterne, negozi) e il piazzale coperto con lucernario (`lib/station-ovest.js`, `lib/station-plan.js`, `layers/stazione.js`, `lib/station-furnish.js`). La scala dall’atrio scende al sottopassaggio Ovest; le cinque porte si attraversano (`lib/binari-plan.js`, `lib/binari-under.js`). Resta: il passaggio a nord fra padiglione e palazzo (nella realtà è costruito).
- [x] **Stazione Piazzale Est**: ingresso in mattoni di via Iacopo Barozzi con biglietteria, panche, scalinata ai binari Est, torre dell’acqua (`lib/station-est.js`, `lib/station-plan.js`, `layers/stazione.js`, `lib/station-furnish.js`, `lib/station-crowd.js`, `lib/binari-surface.js`).
- [x] **Treni come veicoli** (massa per carrozza, sagoma solida coi musi, ammaccature e vetri rotti agli urti, dondolio; non guidabili: `lib/train-body.js`, `ctx.trains.vehicles`) e **piano superiore** dei treni a due piani, nella carrozza aperta, con scale e posti a sedere (`lib/trains.js`, `lib/train-deck.js`, `layers/treni.js`). Manca il movimento sui binari (collisioni da spostare insieme al treno).
- [x] **Folla in stazione** nei sottopassaggi, banchine e atrii (`lib/station-crowd.js`, `layers/binari.js`); muri invisibili AV e muri attraversabili del Kiss&Ride (`layers/treni.js`, `lib/binari-plan.js`, `lib/binari-under.js`); chiome lontane col tronco (`layers/trees.js`).
- [x] **Approvati dall'utente il 24/12** (non ancora pubblicati): Re Enzo (scala e loggia), sedersi e consumare, luci degli interni (per ora), Galleria Accursio, auto danneggiate, Bar Freud, Kiss&Ride (salvo muri trapassabili), brecce (per ora, da migliorare). Aperti: Porta Galliera (pavimento), ponte di Stalingrado (auto che si inclina su un lato), muri invisibili in stazione AV.
- [x] **Approvati dall'utente il 24/12 sera** (non pubblicati): prendere e lanciare (salvo la presa delle persone), alberi e colonne, esplosioni, incendi (per ora).
- [x] **Sangue, vita e uccisioni** (richiesta utente): gli NPC hanno punti vita; picchiati (o investiti, colpiti) abbastanza muoiono e restano a terra, con sangue. **Prese in mano**: ciò che si solleva, persone comprese, deve poggiare sopra le braccia, non fluttuare davanti. *In stage (da provare): vita degli NPC, danni da pugni/veicoli/oggetti/esplosioni/fuoco, morti che restano a terra e si possono prendere, sangue (schizzi, pozze, scie; niente sui memoriali), passanti in fuga; si colpisce anche chi è a terra o si sta rialzando, con pugno dall’alto; i bambini non si feriscono; chi lavora in un posto torna solo quando ci si è allontanati. Prese in mano: avambracci sotto ciò che si porta. File: `layers/people.js`, `lib/people-health.js`, `lib/blood.js`, `layers/carry.js`, `lib/hold-shape.js`, `lib/fp-kit.js`, `lib/ragdoll.js`, `lib/physics.js`, `layers/controls.js`, `layers/fire.js`, `CONTRACT.md`.*
- [x] **Animazione e posa col cellulare** (richiesta utente): telefono in mano in prima persona (schermo acceso, pollice che tocca e scorre, sguardo che si abbassa; mano sinistra se la destra ha cibo o sigaretta, il braccio corrispondente lascia volante, manubrio o tavolo) a piedi, in auto, due ruote, bus/tram (alla guida, in piedi, seduto) e seduto al bar; nella visuale esterna il personaggio porta il telefono davanti al petto e china la testa. In stage (clone r2-persona), da guardare dall'utente. File: `lib/fp-kit.js`, `layers/firstperson.js`, `lib/riders.js`, `layers/sit.js`, `lib/sit-body.js`, `layers/transit.js`.
- [x] **Via Zamboni percorribile in auto** e **le vie Pratello, San Vitale, Petroni, Zamboni** (pubblicato). Controllate su OpenStreetMap: Zamboni pedonale senza motori dalle Due Torri a Piazza Rossini e da Piazza Verdi a Largo Trombetti (il giocatore ci passa, il traffico no), ZTL con permesso fino a Piazza Rossini (nel gioco senza traffico: nessun accesso carrabile nel grafo), senso unico verso Piazza Verdi poi; San Vitale senso unico verso il centro; Petroni senso unico verso San Vitale; Pratello riservato ai permessi. Fatto: traffico in Petroni, sotto il Torresotto e sul Pratello (senso dei tratti del grafo), tolti 15 vasi e 17 veicoli parcheggiati in carreggiata, palo del semaforo fuori dall’imbocco di Petroni, batterista di Piazza Verdi spostato fuori dalla traiettoria di Zamboni, acciottolato del Pratello con le due guide di granito, porfido di Petroni, 54 insegne con nomi storpiati, coronamento del Torresotto di San Vitale. File: `tools/patch-vie.mjs`, `data/graph/{-2_-1,-1_-1,0_-1}.json`, `data/props/*`, `layers/{streets,vie,landmarks,studentlife}.js`, `lib/{vie-data,places-vie,portico-trim,signals}.js`, `main.js`, `README.md`, `AGENTS.md`. Non fatti: facciate disegnate una per una (San Giacomo c’era, palazzi generici), dissuasori di Petroni, dissuasore mobile di Piazza Rossini.
  - [x] **Via San Vitale** (dopo la prova dell’utente): portici veri su entrambi i lati dalla mappa del Comune (anche dove mancavano in Zamboni, Petroni, Pratello), **POTATATO** (80/a) e **PIZZA MAFIA** (45/a) con banco, coda, tavolini, si ordina e si mangia, in mappa sotto “Bar e locali”. File: `tools/patch-portici.mjs`, `tools/queries/portici-comune.json`, `data/t/*`, `layers/{sanvitale,food,poimenu}.js`, `lib/{sanvitale-data,vie-data,food-view}.js`, `main.js`, `CREDITS.md`. Da provare.
  - [x] **POTATATO rifatto** (80/a): locale entrabile ricostruito dalle foto del vero (fronte rosso con insegna luminosa, finestra di vendita, banco, friggitrici, dispenser delle salse, frigoriferi, lavagne, coni, mensola con sgabelli, fila e sedie fuori), si ordina da dentro e dalla finestra. File: `layers/potatato.js`, `layers/sanvitale.js`, `lib/{sanvitale-data,luoghi-fronts}.js`, `main.js`.
  - [x] **PIZZA MAFIA rifatta** (45/a): pizzeria entrabile dalle foto del vero (intonaco ruggine, insegna bianca, porta a vetri e cancello, bacheca del menu, pareti verde menta, banco, forno a legna, tavoli tondi e sgabelli rossi, panca, tavolini fuori). File: `layers/pizzamafia.js`, `lib/{sanvitale-data,luoghi-fronts}.js`, `layers/poimenu.js`, `main.js`; tolto `layers/sanvitale.js`.
- [x] **Sistemare la prima persona** (richiesta utente): corpo visibile guardando in basso (a piedi, interni, bus/tram); in auto, furgone, camion e pullman abitacolo con volante che gira, cruscotto con strumenti funzionanti, portiere, montanti, specchietti, mani e gambe; manubri con freni, strumenti, mani sulle manopole e gambe che pedalano; bus e tram dal posto di guida (prima la camera stava davanti al muso); punti di vista rivisti. In stage (clone r2-persona), da guardare dall'utente. File: `lib/fp-kit.js`, `lib/fp-cockpit.js`, `layers/firstperson.js`, `lib/vehicles.js` (`t.view`, `ON.COCKPIT`), `lib/driving.js`, `lib/transit-driving.js`, `layers/transit.js`, `layers/controls.js`, `main.js`.
- [x] **Luci degli interni di giorno**: passata decisa fatta (clone r2-sanpetronio), vedi «Luce degli interni». Da guardare dall'utente.
- [x] **Brecce più realistiche** (seconda passata, da far approvare; nella versione pubblicata la voce `breach` in `main.js` resta spenta finché non è approvata): muro che si gonfia e rientra, placche fuori piano, crepe dal punto d'urto, intonaco in lastre, mattoni sfalsati e spezzati, solaio e travetti rotti, stanza al piano di sopra, finestre e persiane storte, cumuli, polvere. **Non fatto** (non approvato): crollo dei piani superiori. File: `layers/breach.js`, `lib/breach-wall.js`, `lib/breach-room.js`.
- [x] **Una delle Due Torri scalabile**: Torre degli Asinelli (`layers/asinelli.js`, `lib/asinelli-plan.js`, `lib/asinelli-model.js`; toccati `lib/places-ravegnana.js`, `main.js`, `layers/{controls,audio,stream,sky}.js`, `lib/places.js`). Poi: muri a sacco spessi, percorso senza travi in testa, oggetti e persone lanciati fino al suolo (`lib/tri-shell.js`, `lib/{indoor,physics,ragdoll}.js`, `layers/carry.js`), pedana in cima per buttarsi. In cima 16,7 ms di mediana (p95 33) ai 4 livelli di densità (misurati prima dei muri spessi). La Garisenda resta chiusa.
  - Da fare: negli altri posti alti (loggia di Re Enzo, Porta Europa, ponti) gli oggetti d’interno lanciati possono ancora fermarsi a mezz’aria (`lib/indoor.js` usa come pavimento la quota di chi lancia).
- [ ] **San Luca**: entrabile e il più possibile identica all'originale; sistemare l'ambiente attorno (salita, elevazione, terreno, sentieri) senza problemi.
- [x] **Cinema Modernissimo** fedele, con ingresso spostato fuori dal percorso degli autobus (approvato e pubblicato).
- [x] **Palazzo Re Enzo**: difetti grafici e muri corretti (pubblicato). La scala del cortile ora arriva dove arriva davvero (planimetria del primo piano di palazzoreenzo.com): nella loggia coperta, percorribile fino al portale (chiuso) del Salone del Podestà, con parapetti; corri e salti. Non modellati: Salone del Podestà, Sala degli Atti, loggia scoperta. File: `lib/places-enzo.js`. Da unire e da vedere dall’utente.
- [ ] **Sale studio e biblioteche usabili e fedeli** (Salaborsa fatta e approvata): Aula Studio Unione, Paleotti, **Salaborsa tutta**, **Palazzo Hercolani tutto**, **Biblioteca dell'Archiginnasio**, **Biblioteca Walter Bigiavi** (Giurisprudenza). Servono per la meccanica "studio" che verrà aggiunta più avanti (posti a sedere, scrivanie/lampade, silenzio, tempo di studio, ecc.).
- [x] **Palazzo Re Enzo** senza glitch e fedele all'originale: rifatto in `lib/places-enzo.js` (fronti con trifore e merli, portone, cortile con loggia, scala coperta e pozzo, cappella dei Carcerati, Torre dei Lambertini, Voltone del Podestà percorribile). Loggia superiore percorribile dalla scala; non percorribili i saloni interni.
- [x] **Cinema Modernissimo** uguale all'originale (sotterraneo, pensilina Mario Nanni, sala Basili). Fatto in `layers/modernissimo.js`, `lib/modernissimo-{art,kit,film}.js` (+ voce in `layers/poimenu.js`, categoria “Monumenti e luoghi”): pensilina in Piazza Re Enzo, scala con parete rossa, galleria, bar, foyer, sala con platea e galleria; ci si siede e parte un corto originale.
- [x] **Re Enzo e Modernissimo, secondo giro** (da unire). `lib/places-enzo.js`: chiuse le botteghe del Podestà (via il muro "sospeso" visto da Piazza Maggiore e due muri invisibili lunghi), imbocco della scala del cortile allargato, mensole sotto le volte della loggia, travi sotto il tetto della scala, timpano sopra l'arco sud. `layers/modernissimo.js`, `lib/modernissimo-{art,people}.js`: niente richiesta di scendere (si entra camminando), corsa, mobili sciolti (`registerProp`), barista, clienti e gente che gira, bar del Caffè Pathé (E), interni rivisti sulle foto. `layers/{food,controls}.js`: cibo in mano anche dentro, Esc col banco aperto. `lib/indoor.js` è un segnaposto: in unione vale quello del lavoro sugli interni, togliendo il suo `cinemaProps` da `layers/modernissimo.js`. Da pubblicare.
- [x] **Re Enzo e Modernissimo, terzo giro** (da unire). `lib/places-enzo.js`: in cima alla scala del cortile mancava la muratura fra blocco alto, loggia e ala est, e il tetto sopra il braccio ovest (si vedeva attraverso il palazzo). `layers/modernissimo.js`, `layers/poimenu.js`, `lib/visitabili.js`: pensilina e scala spostate dal percorso degli autobus della linea A al lato del palazzo, dove OpenStreetMap ha la scala (PLACE 51.6, -73.3). Da pubblicare.
- [x] **Via del Pratello**: divertente, interessante e molto simile all'originale (primo giro in `r2-vie`: pavimento, insegne, traffico; restano eventi e interni).
- [ ] **Canali di Via Reno**: acqua fatta bene.
- [ ] **Cassero**: utilizzabile, identico all'originale, con eventi la sera.
- [ ] **Labas**: esplorabile come l'originale, mercatini dentro, eventi anche di giorno.
- [ ] **Dumbo**: esplorabile come l'originale, eventi anche di giorno.
- [x] **Stazione Centrale** uguale all'originale. Fatto in stage: facciata, pensilina a colonne, orologio fermo alle 10:25, atrio e sala d'attesa (squarcio, lapidi) visitabili, ali, padiglioni, binario 1, POI (`layers/stazione.js`, `lib/station-*.js`). Pubblicata la prima versione. In lavorazione: ali ovest ed est, sottopassaggi, banchine, piani taxi/Kiss&Ride, Alta Velocità. Manca anche il monumento «La vita che continua». I nomi sulle lapidi sono trascritti da una foto, non confrontati con un elenco ufficiale.
- [x] **Stazione Centrale** uguale all'originale. Fatto in stage: facciata, pensilina a colonne, orologio fermo alle 10:25, atrio e sala d'attesa (squarcio, lapidi) visitabili, ali, padiglioni, binario 1, POI (`layers/stazione.js`, `lib/station-*.js`); binari con pensiline, panchine, tabelloni e viaggiatori, Piazzale Ovest/Est, sottopassaggi, Kiss&Ride e taxi, stazione AV (atrio e binari 16–19), tutto percorribile (`layers/binari.js`, `lib/binari-*.js`, pianta da OpenStreetMap, quote da RFI). Manca: treni ai binari di superficie, scale mobili in movimento e ascensori, e monumento «La vita che continua» nel piazzale.
- [x] **Stazione Centrale** uguale all'originale. Fatto in stage: facciata, pensilina a colonne, orologio fermo alle 10:25, atrio e sala d'attesa (squarcio, lapidi) visitabili, ali e padiglioni di testa (con due bar e edicola visitabili), binario 1, scala dall'atrio al sottopasso, POI (`layers/stazione.js`, `lib/station-*.js`); binari con pensiline, panchine, tabelloni e viaggiatori, Piazzale Ovest/Est, sottopassaggi, Kiss&Ride e taxi, stazione AV (atrio e binari 16–19), tutto percorribile (`layers/binari.js`, `lib/binari-*.js`, pianta da OpenStreetMap, quote da RFI). Manca: treni ai binari di superficie, scale mobili in movimento e ascensori, e monumento «La vita che continua» nel piazzale.
- [x] **Stazione Centrale, edifici esterni** (blocco 7f, in ramo `stazione-esterni`): Cabina A e B (torri sopra i binari, da foto Commons), B-café e KIKA entrabili sotto la pensilina ovest, palazzi di viale Pietramellara e capannoni lungo i binari ridipinti con insegne (restano palazzi della città: si sfondano), tolta la casa sorta sulla sala sotterranea AV (`lib/station-plessi.js`, `layers/stazione-plessi.js`, `layers/stazione.js`, `lib/station-plan.js`, `lib/station-furnish.js`). Da fare: parcheggi P1/P3/Multipiano, facciate vere degli uffici (senza foto), Piazzale Est dentro.
- [ ] **Binari dei treni** sistemati e **linee dei treni** attive.
- [ ] **Ponti**: sistemare tutti i ponti almeno nel centro città; **Ponte di Stalingrado** e la banca col ponte su Stalingrado; valutare tangenziale e autostrada.
- [x] **Ponte di Stalingrado** (nel clone `r2-ponti`, non pubblicato): impalcato a schiena d’asino, rampe, parapetti dipinti e pannelli, piloni, scale est; si guida sopra e sotto, traffico e pedoni sui due livelli. Quote, piloni, scale e disegni sono stime. File: `lib/stalingrado-plan.js`, `layers/stalingrado.js`, `main.js`, `lib/terrain.js`, `lib/roadgraph.js`, `lib/vehicles-ai.js`, `layers/{streets,people,traffic}.js`.
- [x] **Porta Galliera** (nel clone `r2-ponti`, non pubblicato): rifatta da foto e OSM (due fronti, fianchi, attico, iscrizioni, passaggio), fossato con ringhiere, passerella, le due fontane e i monconi di mura. Sculture semplificate. File: `lib/places-galliera.js`, `tools/patch-galliera.mjs`, `layers/landmarks.js`, `data/far.json`, `data/t/0_-2.json`, `README.md`. Pavimento di passaggio e passerella reso solido sopra il fossato (persone, veicoli, oggetti): `lib/galliera-deck.js`, `layers/galliera.js`, `main.js`.
- [x] **Auto storta sul bordo dei ponti** (nel clone `r2-ponti`): le sonde laterali della pendenza cadevano oltre l’impalcato (fino a 58° su Stalingrado, 56° su Matteotti; ora circa 3°). File: `lib/vehicles-ai.js`.

- [x] **Salaborsa, secondo giro**: tutte le stanze entrabili (videoteca al primo piano, dove sta davvero; musica e auditorium accanto agli scavi), ingresso senza caricamento e illuminato da fuori, uscita su via Ugo Bassi con la Fontana Vecchia, bar rifatto e usabile, corrimano, arredi mobili. Da fare all'unione: con la `lib/indoor.js` vera, togliere da `layers/salaborsa.js` la vecchia chiamata `salaborsaProps` di "interni" (gli arredi li registra già il layer) e provare di nuovo. Targa 2 agosto: invariata, in attesa di decisione. File: `layers/salaborsa.js`, `layers/poimenu.js`, `layers/food.js`, `lib/salaborsa-{model,plan,kit,art,furniture,north}.js`, `lib/places-maggiore.js`, `lib/places-ids.js`, `lib/indoor.js` (stub), `tools/patch-salaborsa.mjs`, `data/{landmarks,far}.json`, `data/t/-1_-1.json`, `data/props/-1_-1.json`.

- [x] **Salaborsa, fuori visibile da dentro e auditorium libero**: da dentro si disegna prima la città e sopra la sala (porte e finestre delle stanze sul fronte mostrano la piazza vera); tolta la ringhiera degli scavi che chiudeva la porta dell'Auditorium Enzo Biagi. File: `layers/salaborsa.js`, `lib/salaborsa-model.js`.
- [x] **Salaborsa, dentro non ci si muoveva**: dal sistema comune per sedersi (`d02da34`) la variabile `S` in `layers/salaborsa.js` copriva il seno della rotazione della sala: ogni passo dava NaN e si restava fermi all’ingresso. Corretto; al bancone «E · Ordina al bar» compare solo se E non fa sedere su uno sgabello; Esc sul pannello del bar non apre più anche il menu. Provato a piedi nel clone (due porte, tre piani, scavi, bar, sedie, menu mappa). File: `layers/salaborsa.js`, `layers/controls.js`.

### Interni: qualità e varietà con asset online + procedurali (richiesta del 29/12)

- [ ] **Aumentare e rifinire gli interni visitabili con asset online e procedurali**: oggi esistono già molti interni fatti (stazione, bar, Salaborsa, Modernissimo, Galleria Accursio, negozi e locali vari) con `lib/indoor.js`, `lib/interior.js`, `lib/rooms.js`, `lib/luoghi-kit.js`, `lib/indoor-places.js`, `lib/visitabili.js`, ma la maggior parte degli edifici comuni ha interni assenti o semplici e gli arredi ripetono kit procedurali. Obiettivo: interni più credibili e vari, con arredi e materiali presi da librerie online con licenza e arricchiti proceduralmente, senza perdere “tutto come la strada” e “tutto si rompe”.

  - **Obiettivi:**
    - Kit modulari per appartamenti, bar, negozi, uffici, studi, sale d’attesa, retrobottega e locali pubblici, con arredi, banconi, scaffali, bottiglie, sedie, tavoli, lampade, quadri, elettrodomestici e dettagli credibili.
    - Più interni visitabili nei palazzi e nei luoghi reali già esistenti, in coerenza con le richieste già aperte (supermercati e negozi, questura, Osteria delle Donzelle, Pizzeria Sorbillo, bar di Via Petroni, facoltà, piani della stazione); prima i piani e i rilievi, poi il codice.
    - Materiali, illuminazione degli interni, LOD/occlusione e oggetti tutti fisici e distruttibili come in strada; niente modelli rozzi.
  - **Cosa fare:** censire gli interni esistenti e le lacune; scegliere modelli online con licenza ridistribuibile e creare un catalogo locale in `models/` con crediti; riusare `lib/interior.js`/`lib/indoor.js`/`lib/rooms.js`/`lib/luoghi-kit.js` per costruire stanze e arredi; integrare luci (`lib/rooms.js`, `lib/lights.js`), porte, scale, collisioni, fisica e `lib/breach.js`; aggiungere streaming/LOD e occlusion culling; aggiornare `CREDITS.md`/`models/CREDITS.txt`.
  - **Criticità e cose da non rompere:** “tutto come la strada” (corsa/salto e props fisici) e “tutto si rompe” (niente arredi immortali); piani veri `geo.floor`/`addStorey`; stencil/occlusione degli interni visti da fuori; salvataggi e missioni; licenze e crediti; niente asset remoti a runtime; performance su telefono e GitHub Pages.
  - **File da guardare:** `lib/indoor.js`, `lib/interior.js`, `lib/rooms.js`, `lib/indoor-places.js`, `lib/visitabili.js`, `lib/luoghi-kit.js`, `lib/ufficio-arredo.js`, `lib/binari-plan.js`, `layers/streetlife.js`, `lib/props-geo.js`, `lib/breach.js`, `models/`, `CREDITS.md`, `models/CREDITS.txt`, `test/piani.mjs`, `test/run.mjs`.
  - **Criteri di accettazione:** almeno un nuovo interno campione è visitabile, arredato con asset online + procedurali, tutti gli oggetti sono fisici/distruttibili, le luci interne sono coerenti e i piani calpestabili; console pulita; `node test/piani.mjs` e `node test/run.mjs` verdi; crediti completi; nessuna regressione di fps/draw call/memoria oltre i budget.
  - **Prove:** entrare e girare per l’interno campione in Storia/Libero/Debug, rompere arredi, salire/scendere piani, guardare da fuori, confronto screenshot prima/dopo; `node test/piani.mjs`, `node test/run.mjs`, `tools/perf.mjs`.
  - **Dipendenze / decisioni aperte:** collegare alle richieste esistenti su supermercati/negozi, questura, locali e stazione; decidere quali interni vengono prima e il mix tra modelli online e procedurale; vedi anche «Asset autoriali e procedurali».

### Bar con burraco contro NPC e tornei (richiesta del 29/12)

- [ ] **Giocare a burraco in un bar con NPC e tornei**: oggi i bar visitabili (`layers/caffe.js`, `layers/maurizio.js`, `layers/freud.js`, `layers/scuderia.js`, ecc.) permettono di sedersi, ordinare, consumare, leggere il giornale e chiacchierare (`lib/sit.js`, `layers/sit.js`), ma non c’è nessun gioco di carte; il Bar Maurizio ha già un poster del «TORNEO di briscola» (`layers/maurizio.js`), ma è solo disegno. Serve un bar (esistente o nuovo, da decidere) dove ci si siede a un tavolo e si gioca a burraco contro NPC con IA, con la possibilità di iscriversi a tornei a orario; giocare deve essere un’attività del mondo vero (si sta seduti al proprio posto, si può uscire quando si vuole) e integrarsi con arredi fisici, ordini, denaro e vita del locale.

  - **Obiettivi:**
    - Un tavolo da burraco nel bar scelto: seduti, con un tasto/pulsante contestuale o una voce del menu del tavolo si apre la partita a 4 (giocatore + 3 NPC, due squadre) o la variante decisa; le carte si vedono e si giocano con mouse, tastiera e touch.
    - Regole complete del burraco italiano (doppio mazzo con jolly, pozzetti pulito/sporco, mazzetto iniziale, scale e tris, pinnacolo, burraco pulito e sporco, chiusura e conteggio punti) con partite che finiscono con un esito chiaro; esito e premio visibili al giocatore.
    - IA degli NPC credibile e corretta: non bara, non vede le carte altrui, gioca con euristiche/regole del burraco e difficoltà variabile; i compagni/avversari sono persone del locale sedute al tavolo, animate con gesti e sguardi; se il locale va in panico, il tavolo viene urtato o l’arredo si sposta, la partita si interrompe con un avviso.
    - Tornei a orario (giorno/ora di gioco, es. un pomeriggio o una sera alla settimana): iscrizione al banco, turni/sfide contro NPC, premio in denaro o consumazione, possibilità di rigiocare senza restare bloccati se si perde o si esce.
  - **Cosa fare:** nuovo modulo regole/AI (`lib/burraco.js`, nuovo: mazzo, distribuzione, turni, validazione delle giocate, punteggio, IA a regole con difficoltà); nuovo layer/UI (`layers/burraco.js`, nuovo) agganciato a `lib/sit.js`/`layers/sit.js` e al bar scelto; tavolo e posti dedicati costruiti con `lib/luoghi-kit.js` (o bar esistente adattato); NPC seduti via `layers/people.js`/`lib/people-pose.js` e `CONTRACT.md`; iscrizione e premi collegati al portafoglio (`ctx.tobacco.state.money`) e agli ordini esistenti; HUD in `style.css` con scala `--ui`, navigabile da tastiera e touch.
  - **Criticità e cose da non rompere:** “tutto come la strada”: sedie, tavoli, carte e arredi restano fisici e distruttibili, niente arredi immortali; la partita non deve bloccare movimento, camera o `Esc` (che chiude sempre partita/menu), mai pointer lock su Firefox/Zen; nessun conflitto con i tasti del posto (`B`/`O`/`G`/`P`/`C` in `layers/sit.js`) né col telefono; UI leggibile con la dimensione interfaccia e su touch; IA senza allocazioni pesanti per frame e senza bloccare il frame; niente asset remoti/CDN né generati da IA: eventuali carte/illustrazioni solo con licenza ridistribuibile e crediti, oppure disegnate in canvas/CSS; Storia/Libero/Debug con salvataggi separati (`lib/game-mode.js`), missioni e salvataggi esistenti intatti; prestazioni del locale invariate.
  - **File da guardare:** `lib/luoghi-kit.js`, `layers/maurizio.js`, `layers/caffe.js`, `lib/caffe-data.js`, `layers/freud.js`, `layers/scuderia.js`, `layers/sit.js`, `lib/sit.js`, `layers/food.js`, `lib/food-view.js`, `lib/indoor.js`, `lib/visitabili.js`, `layers/poimenu.js`, `layers/people.js`, `lib/people-pose.js`, `lib/people-avatars.js`, `layers/controls.js`, `style.css`, `lib/game-mode.js`, `lib/mission-save.js`, `lib/autosave.js`, `main.js`, `lib/burraco.js` (nuovo), `layers/burraco.js` (nuovo), `test/burraco.mjs` (nuovo).
  - **Criteri di accettazione:**
    - Al bar si gioca una partita completa di burraco contro 3 NPC: distribuzione, turni, pesca/pozzetti, calate valide e non, chiusura, conteggio e vincitore corretti; nessuna giocata illegale dell’IA nei test automatici.
    - I 3 NPC sono seduti al tavolo, animati e coerenti col locale; alzandosi o cambiando posto la partita si mette in pausa o si chiude in modo chiaro; se il tavolo viene spostato/urtato o arriva il panico la partita si interrompe senza blocchi.
    - Torneo: iscrizione al banco, svolgimento dei turni, premio accreditato, possibilità di rigiocare; tutto visibile da HUD/avvisi e senza rompere i salvataggi.
    - `node test/burraco.mjs` (nuovo, regole + IA + torneo) verde; `node test/run.mjs`, `test/piani.mjs`, `test/placement.mjs` verdi; console pulita; nessuna regressione di fps/draw call/memoria; funziona con mouse/tastiera, touch, Chrome e Firefox/Zen.
  - **Prove:** `node test/burraco.mjs`; `node test/run.mjs`, `node test/piani.mjs`; `tools/vivo.mjs` nel bar scelto (partita intera, torneo, uscita con Esc, sedia/tavolo urtati, panico); prova touch e ridimensionamento; screenshot del tavolo e della HUD; `tools/perf.mjs` nel locale.
  - **Dipendenze / decisioni aperte:** quale bar (riusare il Bar Maurizio col suo poster del torneo o crearne uno nuovo reale/verosimile, seguendo `decora-via`/`ricreare-interni` con piano approvato prima del codice); variante esatta del burraco e numero di giocatori (assumo 4 in 2 squadre), durata delle partite, se le carte sono fisiche sul tavolo o HUD, regole del torneo (a eliminazione o a punti, a che ora) e premi (soldi/consumazione), se salvare progressi e tornei; battute di barista/giocatori: [DA SCRIVERE: frasi brevi per iscrizione e commenti al tavolo, se servono]. Voce nel piano **post-1.0** come funzionalità non bloccante.

### Interni «backrooms» dietro i muri rotti (idea del 30/12)

- [ ] **Far diventare voluta l'assurdità delle stanze generate**: oggi rompendo un palazzo si entra in stanze che provano a sembrare case vere e hanno poco senso (`lib/breach-room.js`, `lib/breach-space-rooms.js`, `lib/breach-spaces.js`). L'idea è uno spazio in stile backrooms, in **versione originale bolognese**: retrobottega e corridoi che si ripetono, intonaco ocra, cotto, portici che non finiscono, neon che ronzano. Si fa **dopo i 60 fps**.

  - **Obiettivi:** dal foro si capisce subito di essere finiti in un posto strano; ci si cammina e ci si perde; si torna fuori da dove si è entrati.
  - **Criticità e cose da non rompere:** tutto resta fisico e rompibile come fuori; si riusano le stanze e i solai esistenti e i loro fori; nessuna luce vera in più (neon dipinti); pochi materiali e moduli ripetuti, gli fps non devono scendere; niente testi, immagini o suoni copiati da giochi o video altrui, niente asset generati da IA, crediti per ciò che si scarica; i luoghi fatti a mano restano come sono.
  - **Criteri di accettazione:**
    - rompendo un palazzo generico compare l'interno nuovo, visto bene dal foro, di giorno e di notte;
    - niente stanze che escono dal palazzo né pareti nell'aria (salvo lo spazio separato, se scelto);
    - razzi, fuoco e crolli funzionano dentro come fuori;
    - fps non peggiori di oggi nella stessa scena, console pulita, `node test/run.mjs` e le prove sui fori verdi.
  - **Decisioni aperte (dell'autore):**
    - **dentro il perimetro** del palazzo (lavoro piccolo) o **spazio infinito separato** oltre il foro (sistema nuovo, parte da `/speckit-specify`);
    - **ovunque** o **raro** (di solito una stanza normale, ogni tanto le backrooms);
    - nome e carattere dello spazio.

### San Petronio: soffitto marrone dopo un danno in città; uscita dall'auto ribaltata fuori dalla chiesa (31/12)
- [~] Dopo un danno qualsiasi le facciate diventavano a due facce e da dentro si vedeva il tetto del guscio cittadino (19,8 m) sotto le volte: ora in un salone con guscio proprio (`ctx.ownShell`) restano a una faccia. L'uscita strisciando cercava il posto libero «in strada» e finiva a 30 m, fuori: ora usa l'interno. File: `lib/breach-switch.js`, `layers/sanpetronio.js`, `lib/boarding.js`. Da guardare: gli altri saloni curati con volte più alte del guscio.

### 0.5.0, collaudo dell'autore: volte e piccioni di San Petronio (punti 3 e 4)

- [~] **Razzi e volte:** il «muro invisibile» era il blocco piatto della mappa (22 m) sotto la chiesa, che ha volte a 42 m: i colpi partiti da dentro si fermavano lì (e sul tetto esterno, disegnato a 19,8 m, attraverso il controllo delle facce). Ora la basilica si dichiara come sala (`geo.addHall`): da dentro non contano i blocchi della mappa né la pelle esterna girata dall'altra parte. File: `lib/geo.js`, `lib/breach-hit.js`, `lib/breach-curated.js`, `layers/sanpetronio.js`, `test/volte.mjs`.
- [~] **Piccioni nel tetto:** volano sopra il tetto disegnato (fino a 45 m, 65 m al campanile) e si posano su quello, non sul blocco della mappa. File: `layers/pigeons.js`, stessa dichiarazione.
- [ ] Da provare nel gioco: `prove050/citta/h3.js` (sonda e razzo), `h4.js` (piccioni). Non controllati gli altri edifici curati disegnati più alti della mappa (torre dell'Arengo, torre dell'orologio): si dichiarano allo stesso modo se si vede lo stesso difetto.

### 0.5.0, collaudo dell'autore: guida in San Petronio (punto 1)

- [~] **«Dondola subito quando curvi dentro la chiesa»:** su un pavimento rialzato la spinta delle gomme veniva data all'altezza della strada (1,2 m più in basso: leva tre volte più lunga, a 10 m/s l'utilitaria si ribaltava: 76° contro 5,6°), e pendenze di arrotondamento accendevano lo stabilizzatore dei gradini anche sul piano. Ora la leva parte da dove stanno le ruote e lo stabilizzatore solo su pendenze vere. Vale per ogni pavimento rialzato. File: `lib/vehicle-world.js`, `test/veicoli-pavimenti.mjs` (angolo e velocità di rollio identici a 3, 6, 10 m/s). Da provare nel gioco.

### 0.5.0, collaudo dell'autore: sedie sugli scalini dell'altare (punto 2)

- [~] **Sedie dentro gli scalini e pile a mezz'aria:** il pavimento dichiarato coincide con quello disegnato (cinque gradini da 22 cm); era la fisica degli oggetti a tenere come pavimento la quota della navata. Corretto in `lib/indoor.js` (commit a2f22ee); ora provato sui gradini veri (`test/sedie.mjs`): prima 9–15 sedie dentro gli scalini fino a 1,11 m, dopo nessuna e nessuna in aria, a 3, 5, 10, 18 m/s. Da provare nel gioco.

## Veicoli e traffico

- [~] **Parti allentate mosse dal vento (collaudo 31/12, punto 3):** cerniere vere in `lib/loose-parts.js` (aria, frenate, curve, peso, attrito, fermi, strappo oltre una forza), usate da `lib/model-cars.js`; prova `test/cerniere.mjs`. Da provare nel gioco.
- [~] **Strada davanti in anticipo (collaudo 31/12, punto 2):** niente più taglio secco a 9 m/s (`lib/driving.js`, `lib/tiles.js`, `test/strada.mjs`). Tram e bus hanno ancora il loro taglio.

### 0.5.0, collaudo dell’autore: punti 5 e 7
- [~] Cartelli di linea appoggiati alla carrozzeria dei bus modellati (`lib/transit-real.js`, `layers/transit.js`). Non seguono le ammaccature.
- [~] Fari automatici / accesi / spenti: L, Y tenuto, pulsante «Fari» sul tocco in auto e moto (`lib/lamps-switch.js`). Sul tocco i bus non hanno il pulsante.

### 0.5.0, punto 6 e prove 1–9: autobus colpiti e bloccati
- [~] Il colpo al bus gommato si risolve per massa (`lib/vehicle-hit.js`, `lib/driving.js`), soffietto solido (`lib/transit-driving.js`), ritorno sulla linea, precedenza dopo 12 s e spostamento dopo 20 s (`layers/transit.js`). Da provare ancora: filobus, camion, precedenza fra due bus, stanze accucciate sotto la pioggia (cerchio asciutto fra le ginocchia, `lib/weather-surface.js`).

- [~] **Autobus, mezzi piccoli e controllo di tutti i mezzi** (31/12, ramo `luci-dinamiche`): autobus veri (`lib/transit-real.js`), due e-bike e triciclo (`lib/model-cars.js`), robot e carrelli (`layers/streetlife.js`), forme leggere saldate (`body` in `lib/model-cars.js`), bici lontane dai muri (`clear` in `lib/roadgraph.js`). Foto di ogni mezzo: `node test/veicoli-foto.mjs`. Restano otto autobus rari.

### Evento speciale: treno ghepardo

- [ ] Implementare un evento speciale con il «treno ghepardo», ispirato all’immagine fornita dall’autore: un treno con livrea maculata e una grande testa di felino sulla parte anteriore. Il treno corre sulle zampe e può muoversi anche fuori dai binari.

### Tutorial di guida dello scooter in Storia

Eventuali nuovi interventi sul tutorial narrativo sono rinviati a `post-1.0`, quando si ripenserà la modalità Storia. Il lavoro già pubblicato resta registrato qui.

- [x] Alla prima salita sullo scooter in Storia il tutorial di guida precede quello della radio (`lib/car-radio.js`); verificata la sequenza. Pubblicato nella 0.4.2.

- [ ] Le auto che scappano o fanno manovra (dopo gli spari, davanti a un ostacolo) sembrano finte: devono guidare con la fisica normale dei veicoli, solo su percorsi improvvisati e alternativi, senza animazioni a parte (richiesta del 27/12, dopo il collaudo). Prima parte in develop (PR #99/#100). Seconda PR (branch auto-in-fuga), dopo il collaudo: chi sente gli spari ha un solo scopo, allontanarsi da chi spara (`lib/flee.js`): accelera, contromano, col rosso, gira attorno agli ostacoli anche sul marciapiede; inversione e retromarcia solo se andando avanti si avvicinerebbe; bici (pedalata più veloce), moto e scooter lo stesso; bus e tram di linea restano sul percorso, saltano le fermate e passano col rosso, o si fermano se gli spari sono davanti (`layers/transit.js`); i bambini non vengono mai toccati. Al massimo 8 mezzi guidano così insieme, entro 130 m. Resta da collaudare. — **Rimandato** (vecchia richiesta non completata; da riprendere in un giro futuro).

### Cappottamenti con la fisica vera (richieste del 27/12 e del 30/12, per la 0.5.0)

- [~] I ribaltamenti delle auto più realistici e fisici, non cartoneschi e ridicoli: peso e inerzia veri, meno rimbalzi e giravolte, strisciate, lamiere che si ammaccano, vetri, suoni. Restano una conseguenza della fisica, rari e naturali.
  - **Fatto il 31/12, provato dall'autore («sembra ok»):** un corpo rigido per auto guidate e colpite (`lib/vehicle-world.js`, `lib/vehicle-spec.js`); prove `test/rollover.mjs`, `test/vehicle-handling.mjs`. 
  - [~] **Uscita dall'auto ribaltata** (31/12, «falle tu»): animazioni fatte nel gioco, senza file scaricati. Tetto in giù: striscia sui gomiti fuori dal finestrino, ginocchio, in piedi. Su un fianco: si tira su dalla portiera, si siede sul bordo, salta e si accuccia. File: `lib/boarding-wreck.js`, `lib/boarding.js`. In stage, da pubblicare.
  - **Richiesta del 30/12:** il ribaltamento non deve essere scriptato ma risultare dalla fisica: urto, punto d'impatto, velocità, aderenza, peso e baricentro. Va fatto insieme a «Chi è a bordo segue l'inclinazione del mezzo».
  - **Oggi (`lib/rollover.js`):** il corpo rigido c'è (cannon-es), ma il colpo che lo fa girare è una formula (`strike`: una quota fissa `GRIP` dell'urto diventa rotazione, più una spinta verso l'alto), e la strisciata è uno smorzamento fisso. Vanno sostituiti da impulsi nel punto d'urto e da attrito vero.
  - **In prima persona** la visuale resta dentro l'auto anche quando si ribalta: non passa da sola alla terza.
  - **Criteri di accettazione:** a pari urto conta dove si è colpiti; un'auto bassa si ribalta meno di un furgone; sotto i 40 km/h su strada piana non ci si ribalta; niente salti o giravolte senza causa; l'auto si ferma da sola e chi è a bordo resta dentro.

### Bus che trapassano (richiesta del 27/12)

- [ ] I bus, per rispettare gli orari, attraversano tutto (veicoli, persone, oggetti). Non devono perdere i passaggi, ma serve un modo più elegante: ostacoli veri, attesa e clacson, sorpasso o scostamento, recupero del ritardo lontano dalla vista.

### Code, ostacoli e panico nel traffico (richiesta del 27/12)

- [x] Niente code infinite: se un ostacolo (o il giocatore fermo) blocca la strada, chi è dietro non resta lì per sempre né si compenetra: suona, sorpassa, fa manovra, torna indietro, cambia strada o scende. (`lib/traffic-react.js`, `lib/vehicles-ai.js`; misure con `node test/traffico.mjs`. Resta: ingorghi a catena agli incroci grandi, che c’erano anche prima.)
- [x] Il traffico reagisce agli spari: panico, accelera o scappa, oppure scende dall’auto e fugge a piedi. (`lib/traffic-react.js`, evento `bang` da `lib/weapon-magnum.js` e `layers/fire.js`; `layers/people.js` solo per l’autista che scappa.)

### Veicoli

- [ ] **Aumentare il parco auto e moto** e renderle più belle e dettagliate, ispirandosi a modelli reali (più varietà di auto, scooter, moto; forme, fari, dettagli interni/esterni curati). Vedi anche «Parco veicoli e LOD compressi dai modelli veri».
- [ ] **Auto parcheggiate**: spawnarle bene negli stalli lungo la strada, senza compenetrazioni tra auto né con edifici, marciapiedi, pali, fermate, props o altre vetture; rispettare i parcheggi reali e la larghezza della carreggiata.
- [x] **Auto più resistenti e danno realistico**: danno in base a velocità, massa e zona colpita (`lib/vehicle-damage.js`).
- [x] **Ferraresi da sistemare**: pubblicati su main prompt generico come le altre auto, ingresso/uscita dal lato guida e sedili dentro la carrozzeria (`layers/traffic.js`, `lib/vehicles.js`, `lib/boarding.js`). **Ancora un po' buggata dopo il primo fix: da rifinire/verificare** (modello, interni, camera/guida, ecc.).
- [x] **Bici RideBolo visivamente distinte, uguali alle RideMovi** (in stage su :8160, da pubblicare): nuovo modello procedurale ispirato alla flotta RideMovi (telaio grigio metallizzato step-through, cerchi arancio, gomme nere, parafanghi neri, cestino frontale nero traforato con badge arancione, copricatena/motore arancione, batteria nera sul portapacchi posteriore con etichetta arancio/ciano, sella nera, manopole con anelli arancio, luci, cavalletto). Uguale sia per le bici in stazione (`RIDEBIKE` in `lib/props-geo.js`, usato da `layers/bikeshare.js`) sia per le e-bike in strada/da guidare (`ebike()` in `lib/vehicles.js`, colore `#b9bec2` in `layers/bikeshare.js` e `lib/vehicles-ai.js`); le bici normali restano invariate. Testato su :8160: stazione Piazza Maggiore, e-bike sparse, presa con E e guida, 0 errori in console.
- [x] **RideBolo e-bike sparse (in stage, da testare)**: 56 e-bike sparse in 26 zone, deterministiche, batteria 10–45%, presa con E/prompt con carica, lasciate dove si vuole o restituite/ricaricate in stazione; app RideBolo (“In giro”), POI e marker mappa (`layers/bikeshare.js`, `layers/traffic.js`, `layers/phone.js`, `lib/phone-map.js`, `layers/poimenu.js`).: trovare e-bike in giro anche fuori dalle stazioni, in punti casuali (marciapiedi, angoli, vicino ai portici), ma con batteria più scarica (es. 10–45%); prelevabili e restituibili come le altre.

### Parco veicoli e LOD compressi dai modelli veri (richiesta del 29/12)

- **Modelli scelti il 30/12** (50 file, già scaricati): elenco e regole in `piani/veicoli-0.5.0.md`, «Scelte dell’autore». Prossimo passo: inserimento.

- [ ] **Ampliare il parco veicoli e usare LOD compressi dai modelli veri**: oggi in `models/cars/` ci sono i modelli reali (Vinish.Dev/CC BY e altri, vedi `models/CREDITS.txt`) usati da `lib/model-cars.js`, mentre parte del traffico e dei mezzi comuni usa ancora modelli procedurali generati in `lib/vehicles.js` (mini, suv, van, ferraresi, lorry, bici, moto, scooter) e i LOD leggeri vengono costruiti a runtime da `lib/model-cars.js` con `lighter()`/`coarse()`; l’autore vuole più veicoli e vuole che i LOD semplici siano **compressioni dei modelli veri**, non modelli generati.

  - **Obiettivi:**
    - Aggiungere altri veicoli credibili e vari (auto, scooter, moto, bici, furgoni, camion, bus/tram dove serve) da librerie online con licenza ridistribuibile, con crediti e senza asset remoti a runtime.
    - Per ogni modello vero, preparare offline LOD1 e LOD2 come versioni semplificate/compresse dello stesso GLB (meshopt, normali/paint/fari preservati, silhouette fedele), invece dei LOD generati a runtime o dei sostituti procedurali; usare i LOD nelle distanze e nei parcheggi lontani.
    - Mantenere fisica, collisioni, danni, portiere/cofani, interni, fari/freni e guida dei modelli completi vicini; niente pop visibile né cali di prestazioni.
  - **Cosa fare:** censire i tipi ancora procedurali e scegliere i modelli online; estendere `tools/build-vehicles.mjs` per produrre LOD0/LOD1/LOD2 compressi (o uno script dedicato) e caricarli in `lib/model-cars.js`/`models/cars/`; ridurre il peso dei modelli e i tempi di boot; integrare `lib/traffic-lod.js`/`layers/traffic.js` per la scelta del LOD; aggiornare `lib/vehicles.js` solo come fallback per mezzi senza modello o per biciclette/oggetti speciali; aggiornare `CREDITS.md`/`models/CREDITS.txt` e la documentazione.
  - **Criticità e cose da non rompere:** licenze e crediti obbligatori; pesi GitHub Pages e memoria GPU; niente pop alle soglie LOD; collisioni/fisica/danni/`lib/vehicle-damage.js`/`lib/roof-dent.js`/`lib/boarding.js`; sedili e visuale in prima persona; parcheggi e placement; il traffico non deve diventare tutto auto rare; `test/traffic-lod.mjs`, `test/placement-traffic.mjs`, `test/run.mjs`.
  - **File da guardare:** `models/cars/`, `models/CREDITS.txt`, `tools/build-vehicles.mjs`, `lib/model-cars.js`, `lib/vehicles.js`, `lib/traffic-lod.js`, `lib/vehicles-ai.js`, `layers/traffic.js`, `lib/vehicle-damage.js`, `lib/roof-dent.js`, `lib/boarding.js`, `lib/fp-cockpit.js`, `lib/model-cars.js`, `test/traffic-lod.mjs`, `test/placement-traffic.mjs`, `tools/perf.mjs`.
  - **Criteri di accettazione:** almeno N nuovi veicoli reali in traffico/parcheggio/menu Z con LOD1/LOD2 compressi ricavati dal modello vero; nessun veicolo comune in strada usa più un sostituto procedurale dove esiste il modello vero; passaggio LOD senza pop visibile a 24/55 m e in parcheggio; crediti completi; `node test/traffic-lod.mjs`, `node test/placement-traffic.mjs`, `node test/run.mjs`, `node test/piani.mjs` verdi; nessuna regressione di fps/draw call/memoria/boot oltre i budget; console pulita.
  - **Prove:** confronto screenshot e triangoli/draw call/memoria prima/dopo in Piazza Maggiore, in guida e in parcheggio; `tools/perf.mjs`/`tools/bench-ab.mjs`; controllare tutte le soglie LOD in movimento e da fermo.
  - **Dipendenze / decisioni aperte:** collegato a «Migliorare il parco auto e moto» e «Auto leggere/LOD traffico»; decidere quali categorie restano procedurali (bici, monopattini, mezzi speciali) e quanti LOD/che budget di triangoli usare.

### Scaletta decisa dall'autore per la 0.5.0 (30/12 sera)

- [ ] In quest'ordine: 1) **ribaltamento con la fisica**, realistico come GTA 5: **un corpo rigido unico che comanda sempre** per l'auto guidata e quelle colpite (mondo Rapier dei veicoli), come consiglia GPT Astra (`piani/ribaltamento-astra.md`; confermato dall'autore il 30/12); la guida di oggi si registra prima in numeri e la nuova deve ridarla (±5% circa), altrimenti non si pubblica; 2) togliere la deformazione dell'abitacolo; 3) occhi all'altezza giusta; 4) **illuminazione dinamica completa**: misura prima, ricerca di Claude 5.6 e Astra 6.3, sunto, revisione dei due, messa in opera, stessa misura dopo; 5) **aggiungere i 19 mezzi rimasti**: prima due e-bike, triciclo e i quattro oggetti fisici (robot, carrello postale, portapacchi, carrello a gabbia), poi i 12 autobus e pulmini (linee, fermate, porte, passeggeri); 6) controllo di tutti i veicoli, compresi questi; 7) se resta tempo, riflessi, superfici bagnate e pioggia con lo stesso metodo. Le misure si fanno con Chrome e Zen chiusi e il Mac fermo.

### [ ] Uscire da un'auto ribaltata: animazioni vere (31/12)
- Richiesta dell'autore: oggi chi esce da un'auto sul fianco o sul tetto fa movimenti sbagliati. Cercare animazioni 3D già fatte (uscire strisciando, alzarsi da terra, calarsi) con licenza che permette di ridistribuirle (CC0, CC BY), da persone vere; mai generate da IA. Mixamo no: vieta di ridistribuire i file.
- Dove: `lib/boarding.js` (`crawl`, `leave`), `lib/riders.js`. Crediti in `CREDITS.md` nello stesso commit.
- Prova: uscita dal fianco sinistro, dal destro, dal tetto e su un pendio, in prima e terza persona: nessun corpo dentro la lamiera, mani e piedi che toccano.

### [~] Contro oggetti e scale l'auto non deve impazzire (31/12)
- Pali, vasi, panchine, cestini e simili si abbattono e l'auto prosegue quasi indisturbata, anche se la fisica direbbe altro (scelta dell'autore). `lib/impact.js`, `lib/vehicle-hit.js`, `layers/streetlife.js`.
- Scale (sagrato di San Petronio): per le ruote una gradinata è un piano inclinato continuo (`ramp` in `lib/treads.js`, usata da `lib/vehicle-world.js` e `lib/stunts.js`), anche per moto e bici. Prova: `test/rollover.mjs`.
- Restano fermi: alberi, colonne, muri, fontane e altri mezzi pesanti.

### Controllo di tutti i veicoli, uno per uno (richiesta del 30/12, nella 0.5.0)

- [ ] **Ogni veicolo, vecchio e nuovo, va provato e corretto** (di notte, col Mac libero). Per ciascuno, con foto guardate davvero:
  - aspetto generale: davanti, dietro, di lato, colori, vetri, ruote, targa, versione da lontano;
  - animazioni: portiere, cofano, bagagliaio, sponde e porte dietro che si aprono e si chiudono del tutto; rottura, ammaccature, pezzi che si staccano, riparazione che riporta tutto a posto;
  - ribaltamento sul fianco e sul tetto, con e senza ruote: nessuna parte del corpo di guidatore e passeggero esce dalla carrozzeria (fondo, muso, tetto, fianchi), anche da dritti;
  - tachimetro e navigatore: appoggiati al cruscotto, leggibili, non sopra o dentro il volante.
  - specchietti, sia i retrovisori esterni (le «orecchie» ai lati) sia quello interno sul parabrezza (per l'autore «fanno tutti schifo», 30/12): forma, posizione, attacco alla portiera, vetro che sembri uno specchio e non una lastra grigia o nera; da fuori e dal posto di guida; seguono la portiera che si apre, si staccano e tornano con la riparazione;
  - **dal posto di guida niente storto, e si vede il cofano** (autore, 30/12, due U nella Coupé bianca a strisce, 145 km/h): oggi `seenFromInside` (`lib/model-cars.js`) deforma apposta l'abitacolo: alza il tetto e schiaccia tutto ciò che sta tra 17° sotto e 16° sopra gli occhi, cofano, cruscotto e montanti compresi. Va tolta o ridotta al minimo: abitacolo con le sue forme vere, occhi alla quota giusta, cofano visibile in basso, cruscotto e montanti dritti, specchietto interno attaccato; si nasconde solo ciò che copre davvero la strada. Tachimetro e navigatore (`dashPanels`) usano la stessa deformazione e vanno rifatti insieme.
    - Come si controlla: per ogni mezzo una foto dal posto di guida da fermo e una a 140 km/h; misura automatica di quanta strada è libera, se il cofano è nell'immagine e di quanto ogni punto dell'abitacolo si sposta rispetto al modello vero (deve essere quasi zero).
  - **Fatto il 31/12:** abitacolo non più deformato, telecamera fissa all'abitacolo (`seated` in `lib/driving.js`), sedili abbassati (`lowerSeats`), strumenti sul cruscotto vero (`dashPanels`), specchietti con riflesso finto (`findMirrors`, `looking` in `lib/model-cars.js`). Da rivedere uno per uno.
  - **Difetti già visti dall'autore:** Camioncino: i piedi escono dal muso (`within` in `lib/riders.js` li porta avanti senza guardare dove finisce la cabina); Furgone a tetto alto e Furgone dei traslochi: tachimetro in mezzo al volante (`dashPanels` in `lib/model-cars.js`; probabile in tutti i furgoni con la stessa cabina); Camper d'epoca: «tutto sballato», da rifare per intero (visuale, cruscotto, corpo).
  - **Va bene per l'autore:** Pulmino; Furgone a tetto alto, tachimetro a parte.
  - **Criteri di accettazione:** una tabella con l'esito di ogni voce per ogni veicolo; difetti corretti nella regola comune quando valgono per più mezzi; prove complete verdi.

### Chi è a bordo segue l'inclinazione del mezzo (bug, richiesta del 30/12)

- [~] **Persone e protagonista restano attaccati al sedile anche se l'auto si inclina o si cappotta**: oggi l'auto si mette di traverso e chi è dentro resta dritto rispetto al terreno.
  - **In develop, provato dall'autore il 30/12:** `lib/riders.js` prende posto e inclinazione dalla carrozzeria come è disegnata; bacino e piedi sopra il pianale (`under` in `lib/model-cars.js`); prima persona anche da ribaltati (`over` in `lib/driving.js`).
  - **Indizio nel codice (da confermare):** l'auto usa beccheggio e rollio (`lib/vehicles.js`, `lib/model-cars.js`), mentre la posa di chi guida (`lib/riders.js`) riceve solo posizione, direzione e un piccolo rollio.
  - **Cosa fare:** dare a chi è a bordo la stessa trasformazione completa del mezzo; vale per guidatori, passeggeri, moto, bici, bus e per la visuale in prima persona dall'abitacolo.
  - **Criticità e cose da non rompere:** salire e scendere, estrarre qualcuno, colpire chi è a bordo, moto che cadono (il pilota si stacca come ora), rampe e salite, niente allocazioni per frame.
  - **File da guardare:** `lib/riders.js`, `layers/traffic.js`, `lib/vehicles.js`, `lib/model-cars.js`, `lib/driving.js`.
  - **Criteri di accettazione:** con l'auto sul fianco o capovolta, guidatore e passeggeri restano al loro posto dentro l'abitacolo, in terza e in prima persona; sulle rampe non sporgono; console pulita.

### Traffico e luci in lontananza (richiesta del 30/12, per la 0.5.0)

- [ ] **Vedere auto e luci anche lontano, come in Cyberpunk 2077**: oltre la zona dove il traffico è simulato le strade sono vuote e di notte spente. Si aggiunge un «traffico lontano» finto: sagome e coppie di fari (bianchi davanti, rossi dietro) che scorrono lungo le strade, senza fisica né guida vera.

  - **Obiettivi:** dall’alto, in volo e in fondo ai viali si vedono auto in movimento e, di notte, file di fari e finestre/lampioni che continuano in lontananza; avvicinandosi il finto lascia il posto al traffico vero senza comparse o sparizioni visibili.
  - **Cosa fare:** punti e sagome a istanze mossi lungo il grafo stradale (`lib/roadgraph.js`), in pochissimi disegni; dissolvenza tra finto e vero alla distanza di `layers/traffic.js`; densità legata a «Densità veicoli» e all’ora.
  - **Criticità:** niente luci vere (solo aloni), niente ombre né collisioni, nessuna allocazione per frame, sensi unici rispettati, niente finte auto dove la strada è chiusa, distrutta o sotto terra; con la nebbia e con «Guida fluida» deve restare coerente.
  - **File da guardare:** `layers/traffic.js`, `lib/vehicles-ai.js`, `lib/roadgraph.js`, `lib/model-cars.js`, `lib/lights.js`, `lib/gfx-settings.js`.
  - **Criteri di accettazione:** di notte da una torre e da un viale dritto si vedono i fari muoversi oltre il traffico vero; nessuna auto finta compare o sparisce davanti agli occhi; in guida e in Piazza Maggiore gli fps calano al massimo del 2–3%; console pulita.
  - **Ordine (deciso il 30/12):** prima i fari di notte (tanto effetto, poco lavoro), poi le sagome di giorno. Finestre e lampioni lontani ci sono già (`layers/buildings.js`, `layers/effects.js`): si controllano dall’alto e si ritoccano solo se serve.
  - **Decisioni aperte:** quanto lontano arrivare.
  - **[~] Passo 1 del piano (31/12, ramo `luci-050`): fari e stop delle auto vere a ogni distanza.** Anche i modelli scaricati hanno gli aloni; da 220 a 300 m l’alone passa per gradi a un punto luce, che arriva fin dove vive il traffico (un disegno in più, di notte). Gli aloni si attenuano nella nebbia come i lampioni. File: `lib/car-lamps.js`, `layers/{traffic,effects}.js`, `lib/vehicles.js`, `test/car-lamps.mjs`. Non visto nel browser.
  - **[~] Ritocchi al passo 1 (31/12):** gli aloni dei modelli scaricati stanno sui loro fari veri, letti una volta al caricamento (`lib/lamp-spots.js`: 82 modelli su 97 completi, 12 solo davanti o solo dietro, 3 senza; il resto resta stimato). Nella nebbia fitta una luce che ha già l’alone largo (`lib/mist-halos.js`) non riceve anche quello dell’auto.
  - **[~] Passi 2–5 (31/12): traffico lontano finto.** `tools/build-far-traffic.mjs` → `data/traffic-far.bin` (475 km di strade dalla classe tertiary in su, 251 KB); `lib/far-traffic.js` muove i fari fino a 1,2 km (2,5 dall’alto), passa le auto a quelle vere verso 420 m e le riprende quando vengono tolte; la nebbia le spegne, temporale e neve ne accorciano il raggio, uno scoppio svuota e chiude le strade attorno. Prova `test/far-traffic.mjs`. Non visto nel browser, fps non misurati. Resta il passo 6 (sagome di giorno).
  - **[~] Si vedono (31/12):** dalla foto quasi nessuna luce era visibile: nucleo di 0,7 px e quasi tutte le auto dietro i palazzi. Ora i punti delle auto hanno un aspetto loro (`CAR_LOOK` in `lib/lights-models.js`), le strade in linea di vista hanno più auto, e dall’alto le luci sono alzate fino a 16 m per non sparire dietro i tetti. Prova `test/car-glow.mjs` (formule dello shader e vista tra gli edifici). Da rivedere nel gioco.

### Prima persona in ogni veicolo, con uno standard (richiesta del 30/12, nella 0.5.0)

- [ ] **Migliorare la prima persona in ogni veicolo e fissare uno standard uguale per tutti**: oggi modelli scaricati, abitacoli procedurali, due ruote, bus e tram hanno occhi, interni e strumenti fatti in modi diversi, e la qualità cambia da un veicolo all'altro. Si scrive lo standard, si controlla ogni veicolo e si correggono quelli che non lo rispettano.

  - **Obiettivi:** in ogni auto, furgone, camion, moto, scooter, bici, cargo, monopattino, bus e tram si vede bene la strada, con cruscotto o manubrio, mani e strumenti al loro posto.
  - **Cosa fare:** scrivere lo standard in `.claude/skills/auto-veicoli/SKILL.md` (altezza e posizione degli occhi, quanta strada e orizzonte liberi, campo visivo, volante e mani, strumenti funzionanti, specchietti, notte, sguardo intorno), partendo dal criterio che c'è già; una prova che fotografa e misura **tutti** i modelli (da fermo, in curva, di notte); correggere nel punto comune prima che modello per modello.
  - **Criticità e cose da non rompere:** un modello scaricato usa il proprio interno, mai sopra l'abitacolo procedurale; il tetto si alza solo per chi guida; niente disegni in più che pesino in guida (la 0.4.4 punta a 60 fps).
  - **File da guardare:** `layers/firstperson.js`, `lib/fp-cockpit.js`, `lib/fp-kit.js`, `lib/model-cars.js` (`prepare`), `lib/vehicles.js`, `lib/driving.js`, `lib/transit-driving.js`.
  - **Criteri di accettazione:** lo standard è scritto nella skill; la prova passa su ogni modello, anche nella metà città con z > 0; le foto di tutti i veicoli sono approvate dall'autore; console pulita e fps in guida non peggiorati.
  - **Decisioni aperte:** scegliere i due o tre veicoli che per l'autore oggi sono il riferimento «fatto bene»; specchietti veri o finti.
  - Vedi anche «Veicoli: prima persona che si veda bene in ogni veicolo» (ancora aperta) e «Sistemare la prima persona».

### La retromarcia non parte con una persona dietro (bug, richiesta del 30/12, nella 0.5.0)

- [~] **Una persona appoggiata al paraurti non deve bloccare l'auto come un muro**: con qualcuno esattamente dietro, premendo la retromarcia l'auto resta ferma. Causa letta nel codice (`lib/driving.js`, riga dei pedoni nelle collisioni): sotto i 2,2 m/s il contatto con una persona riporta indietro l'auto e azzera la velocità, a ogni fotogramma, quindi da fermi non si arriva mai alla velocità che la investe. Vale anche in avanti.
  - **In develop, provato dall'autore il 30/12:** `nudge` in `layers/people.js`, usata da `lib/driving.js` e `lib/vehicle-hit.js`. L'autore conferma il 01/01 che funziona.

  - **Obiettivi:** l'auto parte; la persona viene spinta, si sposta o cade, secondo il peso del veicolo (con bici e monopattino può ancora fermare).
  - **Cosa fare:** dare alla persona un peso nel contatto lento (spinta e passo di lato o caduta, riusando `dodge` e `hitByVehicle` di `layers/people.js`) invece di correggere solo l'auto.
  - **Criticità e cose da non rompere:** a passo d'uomo non si deve attraversare la folla; persone a terra, sedute o immortali; bus e tram.
  - **File da guardare:** `lib/driving.js`, `layers/people.js`, `lib/vehicle-hit.js` (stessa regola per le auto sbandate).
  - **Criteri di accettazione:** con una persona dietro, la retromarcia sposta l'auto entro un secondo; lo stesso in avanti; a velocità bassa nessuno viene attraversato; console pulita.
  - Vedi anche «Andare sopra le persone con l'auto».

### Traffico di tutti i giorni: quanto passa e dove si inceppa (richiesta del 30/12, nella 0.6.0)

- [ ] **Controllare come si comportano i veicoli quando il giocatore non fa niente**: se ne passano abbastanza, se si bloccano, se si formano code che non si sciolgono, se si compenetrano; poi correggere la regola che sbaglia, non il singolo incrocio.

  - **Obiettivi:** strade mai deserte né intasate; nessun veicolo fermo senza motivo; code che si sciolgono; i bus non attraversano niente.
  - **Cosa fare:** prima si misura. In alcuni punti fissi (incroci grandi, viali, centro, ZTL, di giorno e di notte, a ogni densità) si sta fermi qualche minuto e si registrano: veicoli passati al minuto, tempo fermo più lungo, lunghezza delle code, sovrapposizioni, veicoli rimossi perché incastrati (`stats` in `lib/vehicles-ai.js`). Si parte da `node test/traffico.mjs`, che oggi prova solo strada bloccata e spari.
  - **Criticità:** resta noto l’**ingorgo a catena agli incroci grandi** (voce «Code, ostacoli e panico nel traffico»); niente comparse o sparizioni a vista (`seen`); densità e minimi in `lib/density.js`; il costo per fotogramma non deve salire.
  - **File da guardare:** `lib/vehicles-ai.js`, `lib/traffic-react.js`, `lib/density.js`, `lib/roadgraph.js`, `lib/signals.js`, `layers/traffic.js`, `layers/transit.js`, `test/traffico-page.js`.
  - **Criteri di accettazione:** una tabella prima e dopo per i punti fissi; in 5 minuti nessun veicolo fermo più di un ciclo di semaforo senza un ostacolo vero, nessuna coda che cresce senza fine, nessuna sovrapposizione; `node test/traffico.mjs` e `node test/run.mjs` verdi.
  - **Decisioni aperte:** quante auto si vogliono vedere passare in centro e sui viali.
  - Vedi anche «Bus che trapassano» e «Densità e varietà urbana».

### Auto in San Petronio: telecamera e ombra sotto il pavimento (collaudo di 52a018b, 31/12)

- [~] Guidando su un pavimento rialzato (chiesa, Crescentone, portici) la telecamera esterna e l’ombra restavano a quota piazza. Ora chi disegna, illumina o guarda un veicolo prende la quota del suolo da un punto solo (`groundOf`, `lib/treads.js`); il corpo rigido nasce e si spegne alla quota giusta, e la memoria dei gradini si rifà quando un luogo dichiara un pavimento. Prova senza browser: `node test/veicoli-pavimenti.mjs`. File: `lib/{treads,places,vehicle-world,driving,vehicles,riders,held-consumable}.js`, `layers/traffic.js`.

### 0.5.0, collaudo 2: tram guidati e telecamera dei mezzi lunghi (punti 1–4 e 6)

- [~] **Il tram si fermava al primo ostacolo e non ripartiva dietro una bici:** ora vale la massa (37 t): auto, moto, bici e camion vengono spinti fuori dai binari e il tram perde solo ciò che pesano (auto 3,4%, camion 24%), pali e lampioni si abbattono; lo fermano solo un altro tram o un autobus. File: `lib/transit-driving.js`, `test/tram.mjs`. Un muro sui binari non è controllato (i binari non attraversano muri).
- [~] **Telecamera di tram, snodati, autobus e treni:** una funzione sola (`lib/follow-cam.js`): centrata sul vagone o sulla carrozza in cui si è, a un vagone di distanza, mai dentro case, muri, altri treni e le pensiline dei binari; si avvicina con dolcezza e si alza. Tolto il minimo fisso di 4,8 m dei treni. File: `lib/follow-cam.js`, `lib/transit-driving.js`, `lib/train-drive.js`. Da provare nel gioco (`prove050/citta/t1.js`, `t2.js`).
- [~] **Fisica e deragliamento dei treni** (piano approvato `prove050/piani/M-treni.md`, fatto a→e): `lib/derail.js` (stessa fisica dei tram, `test/derail.mjs`), soglie e urti per massa in `lib/train-impact.js` (`test/treni-urti.mjs`), deragliamento carrozza per carrozza, rollio, passeggeri, ferite e ripristino oltre 300 m in `lib/train-wreck.js` (`test/treni-deraglio.mjs`), binari rotti in `lib/train-marks.js` e curve guidate (`test/treni-binari.mjs`). Da provare nel gioco e nelle foto (`prove050/citta/t2.js`, `t3.js`). Limiti: il tram guidato non deraglia; carrozze, pensiline e colonne non si rompono nel deragliamento; chi cammina dentro non vede l'inclinazione (è messo fuori quando il treno si ferma); un camion contro un treno fermo non lo fa deragliare.
- [ ] Punto 5, deragliamento dei treni: prima il piano in `prove050/piani/M-treni.md`, approvato prima del codice.

## Personaggi e animali

### Animazioni dei clienti seduti nei locali

- [ ] Le persone sedute in bar, locali e ristoranti devono avere animazioni in cui mangiano, invece di restare sedute senza fare nulla.

### Protezioni in un solo file (27/12)

- [ ] Raccogliere in `lib/protection.js` le regole dei personaggi che non si possono ferire, colpire né sollevare (età 0), oggi sparse in più punti, con una prova che le verifichi. Sempre attive, senza interruttore.

### Folla a grappoli (richiesta del 27/12)

- [x] In via delle Moline e nelle altre vie affollate la gente va bene come quantità, ma compare in grappoli troppo grandi e ridicoli: spargerla di più, in gruppi di al massimo 5-6 persone, ben distanziati, in tutta la mappa. *Fatto nel branch `folla-panico`, da pubblicare. Causa principale in via delle Moline: `layers/moline.js` non riconosceva più le persone create e ne aggiungeva all’infinito. Inoltre spazio libero tra le compagnie, nodi che si sciolgono camminando, gruppi notturni da 4. Controllo: `node tools/vivo.mjs tools/check-folla.js`. Restano qualche gruppetto di 7-13 passanti che si incrociano. File: `layers/people.js`, `layers/moline.js`, `layers/nightlife.js`, `tools/check-folla.js`.*

### Panico dei pedoni (richiesta del 27/12)

- [x] **Passi per scansare i veicoli nelle vie strette** (27/12): posa spalle al muro della PR #112 con passi all’indietro da mocap CMU 09_12, spostamento sincronizzato; il veicolo del giocatore viene evitato anche a passo d’uomo. File: `layers/people.js`, `lib/{people-pose,wall-step-data}.js`, `tools/bake-wall-step.mjs`. Da provare manualmente in Via Castel Tialto (nessuna prova eseguita, come richiesto dall’autore).
- [ ] Più animazioni di panico e paura, scaricate (licenza ridistribuibile), provate e belle.
- [x] Nel panico si corre in direzioni più varie, non tutti allo stesso modo. *Fatto nel branch `folla-panico`, da pubblicare: direzioni e velocità diverse, partenze sfalsate, chi si rannicchia o resta impietrito e poi scappa (`flee` in `layers/people.js`).*

### Personaggi, fisica e animazioni

- [x] **Piazza Verdi viva: giovani, interazione e panico** (in stage su :8160, da pubblicare): gli studenti di Piazza Verdi, Via Zamboni e Via Petroni non sono più script immobili e vecchi. Ora sono persone del crowd normale con look chiaramente giovane/studentesco (`why: 2`, `age: 1`, `student: true`: niente anziani/grigi/impermeabili, vestiti casual e colorati, zaini), formano cerchietti che si girano verso il centro e si alternano a parlare con gesti (`spawnGroup` in `layers/people.js`, stato `chat`), e ci sono anche alcuni camminatori. Artisti di strada e spacciatori sono `reactive`: scappano in caso di panico/pugni/incidenti e poi tornano al loro posto. Aggiornati anche i gruppi notturni (`layers/nightlife.js`: giovani e reattivi). File: `layers/studentlife.js`, `layers/people.js`, `lib/people-look.js`, `layers/nightlife.js`, `CONTRACT.md`.

- [ ] **Sistema fisico e di animazioni migliore** e **personaggi più realistici**: corpi/volti/abiti più curati, proporzioni e movimenti più naturali (camminata, corsa, gesti, reazioni, cadute, salite/discese), fisica più credibile per urti, cadute, veicoli e props. Vedi anche «Personaggi e animazioni da asset online + procedurali».

### Personaggi realistici (clone personaggi)

- [x] **«I personaggi sono veramente brutti»**: passanti, gente seduta, piloti e folle ora sono 32 persone della libreria Microsoft Rocketbox (MIT), adattate alle 15 ossa del gioco (camminata, seduta, veicoli, ragdoll, rialzarsi, spalla invariati).
  Da fare: preti/frati/suora restano le figure di prima; braccia e corpo in prima persona restano quelli di prima (da allineare al realismo); stazione e altri interni visti solo in parte; prova su telefono (texture a metà risoluzione).
  File: `lib/people-avatars.js`, `tools/bake-people.py` (nuovi), `models/people/`, `lib/people-body.js`, `lib/people-shader.js`, `lib/people-view.js`, `lib/people-look.js`, `lib/riders.js`.

### Cani e guinzagli (branch feat/cani-guinzagli)

- [x] Otto razze animate Vinish.Dev (CC BY 4.0), LOD con massimo 8 rig, guinzaglio fisico Verlet a 16 nodi. Verificati in Chrome headless a Piazza Maggiore e in scena isolata: otto razze, sei clip, caduta, riciclo, nessun errore nuovo, 58 FPS in Piazza Maggiore (1000×650). Da provare a mano: camminare accanto ai cani, correre, osservare il guinzaglio teso e morbido su pendenze e durante investimenti, prestazioni su telefono. Limiti: collisione del guinzaglio con terreno, fallback procedurale mentre si carica il GLB o si supera il budget. File: `lib/{people-dogs,leash,people-props}.js`, `layers/{people,controls}.js`, `models/dogs/`, `CREDITS.md`, `models/CREDITS.txt`.

- [x] Corretto lo spawn naturale dei cani (`lib/people-look.js`): la probabilità diurna era quasi interamente occupata dai passeggini. Test in Chrome senza spawn forzati: da 0 a 9 cani all’avvio, 10 a Piazza Maggiore (8 entro 90 m), nessun errore nuovo.

- [x] Se il padrone muore o rimane a terra per 0,4 s, lascia la presa; il cane fugge trascinando il guinzaglio, evita gli ostacoli e viene riciclato lontano. Test Chrome in Piazza Maggiore: padrone morto e padrone abbattuto, cani liberi in corsa a 25,6 m e 18 m dalla partenza, nessun errore nuovo; prova isolata del rilascio, animazione Run e riciclo superata. File: `layers/people.js`, `lib/{people-props,people-dogs,leash}.js`.

### Personaggi e animazioni da asset online + procedurali (richiesta del 29/12)

- [ ] **Portare personaggi e animazioni al livello successivo con asset online e procedurali**: oggi abbiamo 32 avatar Microsoft Rocketbox (MIT) in `models/people/` tramite `lib/people-avatars.js`/`tools/bake-people.py`, rig a 15 ossa con skinning in shader (`lib/people-shader.js`), pose procedurali/ragdoll (`lib/people-pose.js`, `lib/ragdoll.js`, `lib/getup.js`, `lib/alight.js`) e alcune clip mocap (CMU/Rocketbox) per camminata, lotta, panico, salita/discesa; mancano varietà di corpi/volti/abiti (preti/frati/suora, lavoratori, ecc.), animazioni facciali/labiale, gesti e movimenti più naturali, e le braccia/corpo in prima persona sono ancora indietro.

  - **Obiettivi:**
    - Più avatar e outfit credibili e vari, con età, corporature, vestiti e ruoli riconoscibili; niente figure “brutte” o ripetute in modo evidente.
    - Animazioni di qualità da librerie online con licenza ridistribuibile (mocap/gesture/IDLE/lotta/camminata/corsa/seduta/mangiare/bere/telefono/panico/caduta/rialzata/veicoli) integrate con il rig e il baking esistente; animazioni facciali semplici (bocca/labiale, sguardo, blink) dove servono.
    - Prima persona allineata al corpo/braccia realistici; costi contenuti per folla/LOD e nessuna allocazione per frame.
  - **Cosa fare:** censire i buchi (avatar, vestiti, clip, prima persona); cercare librerie con licenza chiara (CC0/CC BY/MIT/PD) e salvare fonti/licenze; estendere `tools/bake-people.py`/`tools/bake-*.mjs` e il rig/texture layout di `lib/people-shader.js` solo se necessario; aggiungere clip e stati in `lib/people-pose.js`/`layers/people.js`, condividerle tra folla completa e LOD; rifare braccia/corpo prima persona in `lib/fp-rig.js`/`lib/fp-kit.js` se serve; aggiornare crediti e prewarm.
  - **Criticità e cose da non rompere:** 15 ossa, vertex shader, texture FLOAT per-persona, budget CPU/GPU e dimensioni atlas; non rompere camminata/seduta/veicoli/ragdoll/rialzata/spalla/trasporto; promozione/demozione `lib/crowd-lod.js` e `lib/people-lod.js`; niente pop-in; missioni e NPC scriptati restano invariati; licenze/crediti obbligatori; niente asset remoti a runtime; mobile.
  - **File da guardare:** `lib/people-avatars.js`, `lib/people-shader.js`, `lib/people-body.js`, `lib/people-pose.js`, `lib/people-look.js`, `lib/people-health.js`, `lib/ragdoll.js`, `lib/getup.js`, `lib/alight.js`, `lib/crowd-lod.js`, `lib/people-lod.js`, `layers/people.js`, `lib/fp-rig.js`, `lib/fp-kit.js`, `lib/fp-lining.js`, `tools/bake-people.py`, `tools/bake-*.mjs`, `models/people/`, `CREDITS.md`, `models/CREDITS.txt`.
  - **Criteri di accettazione:** in Piazza Maggiore e Via delle Moline si vedono più avatar/outfit e almeno una nuova clip online funzionante; il labiale/sguardo si muove nei dialoghi se implementato; prima persona coerente; nessun errore/warning nuovo in console; `node test/people-lod.mjs`, `node test/run.mjs`, `node test/piani.mjs`, `node test/placement.mjs` verdi; nessuna regressione oltre i budget di fps/p95/CPU; crediti completi.
  - **Prove:** giro a piedi a Piazza Maggiore/Verdi/Moline con folla, dialoghi, seduti, veicoli, panico, presa in spalla; test automatici; screenshot prima/dopo; `tools/perf.mjs`/`tools/bench-ab.mjs`.
  - **Dipendenze / decisioni aperte:** collegato a «Sistema fisico e di animazioni migliore», «Personaggi realistici» e «Dialoghi meno freddi»; decidere quali librerie usare e quanti avatar/clip tenere per budget; quando il progetto sarà open source, la comunità può contribuire (vedi «Contributi della comunità open source»).

### Arti dei personaggi che si staccano e sangue splatter (richiesta del 29/12)

- [~] **Arti dei personaggi che si staccano e sangue splatter**: oggi i personaggi sono un corpo unico a 15 ossa disegnato in `lib/people-shader.js` con un ragdoll a 13 punti (`lib/ragdoll.js`); il sangue è già liquido con fiotti, schizzi, colature e pozze (`lib/blood.js`), ma i colpi non staccano nulla e non c’è un effetto splatter esplicito. Deve diventare un sistema unico di mutilazione e sangue: i colpi più forti (bazooka, Magnum, esplosioni, urti violenti) possono staccare braccia, gambe o testa a seconda della zona e dell’energia del colpo; il pezzo staccato vola, cade con la fisica e resta a terra, mentre sul corpo resta il moncone insanguinato. Lo splatter deve essere più ricco: fiotti e spruzzi più forti, sangue su muri, veicoli, pavimento e persone vicine, e in casi estremi (esplosione o colpo ravvicinato) anche sulla visuale del giocatore per qualche secondo, che poi si pulisce da sola.
  - **Fatto in `cadute-050`, piano `prove050/piani/23-sangue-arti.md`** (`lib/{gore,protection,limbs,blood,people-health,people-shader,ragdoll,vehicle-punch}.js`, `layers/{people,controls}.js`; prove `test/limbs.mjs`):
    - [~] S1: «Sangue: Completo / Leggero / No» (`lib/gore.js`) e protezione in un file (`lib/protection.js`), senza interruttore per i bambini.
    - [~] S2: circa un terzo più sobrio (valori in `LOOK`), alla scheda va solo ciò che cambia, le macchie spariscono con muri, solai e crateri.
    - [~] S3–S4: testa, braccio o gamba si staccano da adulti che muoiono in quel colpo (o già morti); il pezzo vola, cade al suo piano, si urta coi piedi.
    - [~] S5: schizzi su al più tre adulti vicini e su una fiancata.
    - Non fatto, per decisione: sangue sulla telecamera, pezzi da raccogliere. Da fare: foto (`prove050/citta/sangue1.js`), prova nel gioco, misura, revisione.

  - **Obiettivi:**
    - Colpo forte nella zona giusta → l’arto o la testa si staccano: il corpo resta mutilato (moncone chiuso e insanguinato) e il pezzo parte nella direzione del colpo, rimbalza e si ferma come oggetto solido, raccoglibile e lanciabile come gli altri.
    - Il pezzo staccato ha l’aspetto giusto (pelle, manica, pantalone, scarpa, macchie di sangue) e non “sanguina” più da solo; il moncone continua a gocciolare/colare sangue.
    - Effetto splatter più esplicito e credibile: schizzi su muri, pavimento, auto e vestiti delle persone vicine, pozze più generose e, sui colpi forti in prima persona, schizzi temporanei sulla telecamera.
    - I corpi mutilati restano coerenti con ragdoll, rialzata, presa in spalla, trasporto e LOD: nessuna parte “ricompare”, nessun pezzo resta sospeso o sotto terra.
  - **Cosa fare:** estendere `lib/people-health.js` con un modello di mutilazione (zona colpita, energia/soglia, `how`, bambino protetto) e un elenco di parti mancanti per persona; in `lib/people-shader.js`/`lib/people-body.js` nascondere i vertici dell’arto staccato e chiudere il moncone, creando un pezzo staccato con lo stesso outfit/skin (mesh dedicata o pool istanziato, non un modello nuovo per ogni persona); dare al pezzo una corpo fisico con Rapier (`lib/physics.js`) o il sistema oggetti mobili (`lib/lying.js`/`layers/loose.js`), con tetto di pezzi attivi e riciclo lontano/fuori vista; agganciare lo splatter potenziato a `lib/blood.js` (già a buffer ad anello) e alla telecamera in `layers/controls.js`/`layers/firstperson.js`; far funzionare tutto anche con folla LOD (`lib/crowd-lod.js`, `lib/people-lod.js`, `lib/people-view.js`) e con `ctx.people.hurt`; aggiornare `lib/people-health.js` per non ri-appendere arti a scriptati/rianimati.
  - **Criticità e cose da non rompere:** bambini (`age === 0`) e personaggi protetti non si feriscono, non sanguinano e non perdono arti (`lib/people-health.js`, `lib/protection.js` da creare); i personaggi delle missioni/scriptati non devono perdere pezzi che servono alla storia (o vanno ripristinati da `revive`); niente arti o sangue che passano da un piano all’altro (`geo.floor(x,z,y)`, `otherLevel`, `geo.addStorey`) né che cadono attraverso treni/sotterranei; prestazioni: pezzi e sangue con tetto legato alla qualità, pooling, niente allocazioni per frame, niente nuovi `discard`/`frustumCulled = false`/luci con ombre; il sangue continua a usare i suoi buffer ad anello (`MARKS`/`POOLS`/`DROPS`/`JETS`) e le vecchie macchie si cancellano; LOD pedoni: promozione/demozione senza pop e senza perdere arti mancanti; Storia/Libero/Debug, touch, Chrome/Firefox/Zen, `Esc` sempre funzionante; salvataggi e missioni intatti; eventuali nuovi asset solo con licenza ridistribuibile e crediti (niente asset generati da IA).
  - **File da guardare:** `lib/people-shader.js`, `lib/people-body.js`, `lib/people-health.js`, `lib/blood.js`, `lib/ragdoll.js`, `lib/people-pose.js`, `lib/getup.js`, `lib/hit-react.js`, `lib/people-view.js`, `lib/people-lod.js`, `lib/crowd-lod.js`, `layers/people.js`, `lib/weapon-magnum.js`, `lib/weapon-bazooka.js`, `layers/weapons.js`, `layers/fire.js`, `lib/blast-fx.js`, `layers/carry.js`, `lib/lying.js`, `layers/loose.js`, `lib/physics.js`, `layers/firstperson.js`, `lib/fp-rig.js`, `lib/protection.js` (nuovo, vedi «Protezioni in un solo file»).
  - **Criteri di accettazione:**
    - Con bazooka o esplosione ravvicinata si stacca visibilmente testa o arto; con Magnum alla testa sì; con pugni, calci e colpi leggeri no (resta il sangue di oggi); la soglia dipende da zona, energia e arma.
    - Il pezzo staccato vola nella direzione del colpo, cade, rimbalza, è solido e raccoglibile; il corpo resta con il moncone chiuso e insanguinato; niente pezzi sospesi, nel vuoto o sotto terra.
    - Splatter visibile su muri/pavimento/auto/persone vicine; sangue temporaneo sulla telecamera solo nei casi previsti e si pulisce da solo; dopo il tempo/lontananza i pezzi vengono riciclati e non restano a consumare memoria.
    - Nessun arto ai bambini né ai protetti; NPC scriptati/missione gestiti senza rompere missioni e `revive`; promozione/demozione LOD conserva gli arti mancanti; console pulita.
    - `node test/limbs.mjs` (nuovo) verde; `node test/run.mjs`, `test/people-lod.mjs`, `test/crowd-lod.mjs`, `test/piani.mjs`, `test/placement.mjs` verdi; nessuna regressione oltre i budget di fps/p95/draw call; nessuna allocazione per frame.
  - **Prove:** `node test/limbs.mjs` (soglie, zone, tetto pezzi, riciclo, ripristino, protezione bambini), `node test/run.mjs`, `test/crowd-lod.mjs`, `test/people-lod.mjs`, `test/piani.mjs`; `tools/vivo.mjs` a Piazza Maggiore con bazooka, Magnum, auto ed esplosione di giorno e di notte; prova in un sottopasso e in treno; prendere/lanciare un pezzo e trasportare un corpo mutilato; `tools/perf.mjs` con 5–10 corpi mutilati; screenshot prima/dopo.
  - **Dipendenze / decisioni aperte:** assumo che gli arti si stacchino solo con colpi forti/letali e che i bambini e i protetti restino interi; da decidere se un vivo può perdere un arto e restare in piedi o muore dissanguato, se gli NPC scriptati/di missione possono essere mutilati, se serve un interruttore/intensità «Sangue» nel menu (spento = niente arti staccati, sangue normale) e quanto esplicito spingere lo splatter; da coordinare con «Protezioni in un solo file», «Personaggi e animazioni da asset online + procedurali» e con «Estetica dei danni». Collegato al piano 0.5.0 «Fondamenta visive».

### Comportamento degli NPC: vita quotidiana e paura (richiesta del 30/12)

- [ ] **Far sembrare vivi i passanti, quando è tutto calmo e quando hanno paura**: oggi camminano, stanno fermi e nel panico scappano, si rannicchiano o restano impietriti. Servono più azioni a riposo, una paura più credibile con la fuga e il nascondersi, e animazioni varie.

  - **A riposo:** parlare in gruppo, guardare il telefono, fumare, appoggiarsi a un muro o sedersi, guardare vetrine e monumenti, salutarsi; diverso per ora del giorno e luogo.
  - **Paura:** reazioni diverse a spari, scoppi, crolli, incendi e auto addosso: scappare lontano dal pericolo, urlare, chinarsi, chiamare qualcuno; poi calmarsi e tornare a ciò che si faceva.
  - **Nascondersi:** dietro auto, colonne, portici, angoli e dentro i portoni, scegliendo il riparo rispetto a dove sta il pericolo.
  - **Animazioni:** da mocap o raccolte con licenza ridistribuibile (mai generate da IA), con crediti.
  - **Criticità e cose da non rompere:** prestazioni (molti passanti: azioni ricche solo da vicino, niente allocazioni per frame), folla leggera e LOD, persone portate in spalla o colpite, niente comparse o sparizioni a vista, chi è sotto terra resta sul suo piano, chi è scriptato torna al suo posto, i bambini non vengono mai travolti dai comportamenti.
  - **Vedi anche:** «Panico dei pedoni», «Fuga dagli spari», «NPC reattivi in tutte le piazze», animazioni di ballo ed emote, «Più audio delle persone».
  - **File da guardare:** `layers/people.js`, `lib/people-pose.js`, `lib/crowd-nav.js`, `lib/people-props.js`, `lib/people-phys.js`, `tools/bake-wall-step.mjs`.
  - **Cosa fare:** è un lavoro su più moduli, si parte da `/speckit-specify` (specifica in `specs/`, approvata dall'autore).
  - **Criteri di accettazione:**
    - in un minuto fermi in una piazza si vedono almeno cinque azioni diverse;
    - dopo uno sparo i passanti vicini reagiscono in modi diversi, qualcuno si ripara e il riparo sta dalla parte giusta;
    - finita la minaccia tornano alla normalità;
    - nessuno attraversa muri o auto, console pulita, fps non peggiori di prima.
  - **Decisioni aperte:** quali azioni prima; eventuali frasi dette dai passanti (le scrive solo l'autore).

### Andare sopra le persone con l'auto (bug, richiesta del 30/12)

- [~] **Chi è a terra finisce sotto l'auto e le ruote gli passano sopra**: oggi si può investire, ma il corpo viene spinto e trascinato e non si riesce mai a passargli sopra.
  - **In develop, provato dall'autore il 30/12:** `lib/ragdoll.js`: chi è a terra lo è dal primo istante, le ruote lo schiacciano, un sobbalzo per asse. Da 29 a 94 km/h il corpo si sposta al massimo di 70 cm.
  - **Causa vista nel codice** (`lib/ragdoll.js`, `world()`, da confermare nel gioco): per il corpo il veicolo è una scatola **piena fino a terra** (alta circa 0,9 m davanti), senza spazio sotto; quindi può solo essere spinto fuori o salire sopra, e sale solo sopra i 5 m/s.
  - **Cosa fare:** dare al veicolo uno spazio libero sotto la scocca e rendere solide le ruote; chi è già a terra resta a terra e l'auto ci passa sopra, anche piano, con il sobbalzo (`bumpOver` in `lib/driving.js` c'è già) e il danno.
  - **Criticità e cose da non rompere:** all'impatto a velocità il corpo deve ancora poter salire sul cofano; niente corpi incastrati, che vibrano o attraversano la strada; bus, tram, moto e bici hanno altezze e ruote diverse; i bambini si scansano sempre e non vengono investiti; sangue, vita e persone portate in spalla invariati; sotterranei e piani diversi.
  - **File da guardare:** `lib/ragdoll.js`, `lib/people-phys.js`, `layers/people.js`, `lib/driving.js`, `lib/vehicle-hit.js`.
  - **Criteri di accettazione:**
    - una persona a terra, passandoci sopra piano, resta dov'è e l'auto sobbalza a ogni asse;
    - a velocità alta il primo urto la butta giù o sul cofano, come ora;
    - dopo il passaggio il corpo è a terra, fermo, non trascinato per metri;
    - console pulita, `node test/run.mjs` verde.
  - **Prove:** a mano in Piazza Maggiore e in via Indipendenza, piano e veloce, con auto, bus e moto.

### Revisione del sistema ragdoll con Claude e Astra (richiesta del 30/12)

- [ ] **Una revisione a fondo di come cadono e si muovono i corpi**, fatta da Claude e da GPT Astra, ciascuno per conto suo, poi confrontata. Prima si guarda e si propone, il codice si cambia dopo.
  - **Cosa guardare:** cadute, urti con veicoli (vedi «Andare sopra le persone con l'auto»), muri, scale e piani, colpi, scoppi, persone portate in spalla, rialzarsi, limiti delle giunture, arti che si staccano, costo per fotogramma.
  - **Cosa esce:** un elenco di problemi in ordine di gravità, con come riprodurli, e una proposta (ritocchi o rifacimento; in quel caso si parte da `/speckit-specify`).
  - **File da guardare:** `lib/ragdoll.js`, `lib/people-phys.js`, `lib/hit-react.js`, `layers/people.js`, `lib/physics.js`.
  - **Criteri di accettazione:** elenco approvato dall'autore; ogni problema riprodotto nel gioco o segnato come non confermato.
  - **Quando:** prima dei lavori su arti staccati e comportamento degli NPC, che si appoggiano ai ragdoll.
  - **Cadute, piano approvato (`prove050/piani/24-cadute.md`), ramo `cadute-050`:**
    - [~] C1, ognuno sul suo piano: muri, pali, arredi e mezzi di un altro livello non fermano più chi cade (`lib/ragdoll.js`, `lib/people-phys.js`, `layers/people.js`; prova `node test/cadute.mjs`).
    - [~] C2, il pavimento sotto ogni punto del corpo, all'altezza del punto (cache per corpo: si richiede solo se il punto si è mosso): scale, parapetti, aperture; a riposo il pavimento del corpo è quello sotto il bacino; chi cade sotto la strada resta a quel piano.
    - [~] C3, braccia credibili: spalla al massimo a 80° dal busto e richiamo leggero (mezzo secondo, metà per chi muore di colpo) verso un angolo di riposo personale di 15–55°, diverso a destra e a sinistra.
    - [~] C4, anche tram, moto e bici passano sopra chi è a terra (tram: 35 cm di spazio; due ruote: fascia di ±12 cm), un sobbalzo per asse, e nessun mezzo dà più di 3 m/s verso l'alto. Chiude quel che restava di «Andare sopra le persone con l'auto».
    - [~] C5, quando cadono in tanti: 10/14/18 corpi per qualità, il posto si prende dal più quieto a terra, oltre 45 m basta la posa fissa; pose fisse con le braccia raccolte e quattro varianti.
    - Prove: `test/cadute.mjs` (ragdoll), `test/cadute-gioco.mjs` (il layer delle persone vero, con `test/folla-scene.mjs`: cadute, scale, spalla, dislivelli, retromarcia) e `test/riders.mjs` (chi è a bordo di un'auto inclinata).
    - Da fare: guardare le foto (`prove050/citta/cadute1.js`), provare nel gioco, revisione separata di GPT Astra.

### Errore dei musicisti di strada di notte (collaudo di 52a018b, 31/12)

- [~] Prima delle 9:18 e dopo le 23:30 `layers/buskers.js` dava un `TypeError` ogni 0,3 s (la lista dei nomi dei suonatori di `lib/busker-spots.js` restava al posto dei suonatori), gli altri punti non si aggiornavano più e compariva «Lascia una moneta» senza nessuno. Corretto. File: `layers/buskers.js`.

## Interfaccia e telefono

### Rinnovamento dei menu

- [x] Aggiornati menu Impostazioni, Missioni, Comandi e changelog; regolazioni audio separate e ripristino impostazioni. Pubblicato nella 0.4.2. File: `layers/controls.js`, `layers/missions.js`, `layers/audio.js`, `lib/audio-settings.js`, `lib/commands-menu.js`, `style.css` e moduli audio collegati.

### Menu Comandi (richiesta del 28/12)

- [x] Rifatto il menu Esc → Comandi: sezioni chiare (Camminare, Lotta, Armi, Veicoli, Mezzi pubblici, Mappa, Telefono, Zaino e oggetti, Altro), ricerca, differenze tra le modalità, tabella delle combinazioni di lotta, layout responsive per mouse, tastiera e touch. Pubblicato nella 0.4.2. File: `lib/commands-menu.js`, `layers/controls.js`, `style.css`, `test/run.mjs`.

### Changelog del menu: ultimi 5 aggiornamenti e link a GitHub (richiesta del 28/12)

- [x] Il changelog del menu Esc mostra solo gli ultimi 5 aggiornamenti; per tutti gli altri c’è il link alla pagina delle release GitHub. Pubblicato nella 0.4.2. File: `layers/controls.js`, `style.css`, `test/run.mjs`.

### Telefono

- [x] **Parvenza**: app eventi con festa in Piazza Scaravilli quando è in corso (23–05), stato vuoto fuori orario e pulsante per il navigatore; verificata in Chromium e confermata dall’utente in locale (`layers/phone.js`).

- [x] **Navigazione del telefono da tastiera**: frecce e Invio selezionano app e controlli senza muovere personaggio o veicolo; WASD rimane disponibile. Verificata in Chromium e confermata dall’utente in locale (`layers/phone.js`, `layers/controls.js`, `lib/driving.js`, `lib/phone-music-ui.js`).

- [x] **Schermata iniziale più pulita**: griglia di quattro app per riga con icone grandi e relativi nomi, senza saluto, descrizioni o testo aggiuntivo; verificata in Chromium desktop e mobile e confermata dall’utente in locale (`layers/phone.js`).

### Avviso all'avvio del Gioco Libero (richiesta del 27/12)

- [x] Quando si apre il **Gioco Libero**, un prompt con OK (come i suggerimenti automatici già usati per la radio, ricordato per modalità) spiega all'utente cosa in più può fare rispetto alla Modalità Storia: teletrasportarsi per esplorare (mappa con «Walk here» e «Vai a»), tutte le armi già nell'inventario con munizioni infinite, invincibilità, creare veicoli (`Z`), riparare i veicoli (`R`), scegliere ora del giorno e meteo, senza missioni né cose della storia. Fatto in `layers/controls.js`: si apre una volta per modalità, aspetta la chiusura del changelog se c'è un aggiornamento e non compare in Modalità Storia; provato in Chrome headless. Modifica locale non ancora in `develop`: da portare in PR.

### Schermata di caricamento (richiesta del 27/12)

- [ ] Cambiare la **schermata di caricamento** del gioco (oggi è solo uno sfondo chiaro con «Bologna», una barra e i messaggi dei layer in inglese): renderla curata e riconoscibile, coerente con lo stile del gioco (vedi «Identità visiva dell’interfaccia»), con titolo/logo, indicatore di avanzamento, messaggi di caricamento in italiano e una buona resa su desktop e telefono. File: `play/index.html`, `play/debug/index.html`, `style.css`, `main.js`.

### Identità visiva dell’interfaccia (richiesta del 27/12)

Decisioni dell’autore del 30/12: le quattro scelte di `piani/ui-review/ANALISI.md` si prendono quando si fa la UI in generale; il nome del gioco si decide alla fine, con la 1.0.0.

- [ ] Usare una skill di ricerca (per esempio una skill di ricerca sul web/design o `deep-research`) per studiare e definire uno **stile identificativo e riconoscibile del gioco**, poi applicarlo a tutta l’interfaccia: palette, tipografia, bottoni, icone, cornici, pannelli, animazioni e suoni UI, coerenti con Bologna e col tono del gioco. Deve coprire HUD, menu, telefono, diario e missioni, mappa e minimappa, notifiche, crediti, avvisi e tutorial, restando leggibile e usabile con mouse, tastiera e touch e con la dimensione interfaccia. Prima documentare la ricerca e le linee guida, poi modificare il codice. File principali: `style.css`, `layers/controls.js`, `layers/phone.js`, `lib/mission-ui.js`, `lib/notify.js`, `lib/tutorial-modal.js`, `lib/ui-scale.js`, `layers/minimap.js`.

- [ ] **Rivedere tutto ciò che è grafico e di interfaccia, con una regola che lo tenga coerente** (richiesta del 30/12, release 0.7.0): HUD, avvisi, menu, mappa, minimappa, telefono, inventario, diario, dialoghi, pagina iniziale, caricamento, touch, controller, cartelli e insegne. Astra scrive `piani/ui-review/ANALISI.md` (elenco con gravità e fatica) e `DESIGN.md`, collegato in `AGENTS.md`.
  - **Metodo:** identità da cose vere di Bologna; pochi token (colori, caratteri, spaziature); 2–3 proposte sulla stessa schermata, sceglie l'autore; pagina campionario; controllo automatico di colori e caratteri fuori elenco. Niente estetica generica da IA.
  - **Skill (richiesta del 01/01):** durante la revisione UI/UX della 0.7.0 usare anche [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md). Prima di progettare, leggere la skill e applicarne il metodo di ricerca e revisione insieme ad Astra, `piani/ui-review/ANALISI.md` e alle regole di `DESIGN.md`. Documentare le scelte e sottoporre le proposte all'autore.
  - **Criteri di accettazione:** `DESIGN.md` approvato dall'autore; i problemi ad alta gravità dell'analisi risolti; nessun nome in inglese nell'interfaccia; console pulita e fps invariati.
  - **Visti nelle foto, da verificare:** in «Vai a» nomi in inglese («Two Towers», «Whole city», «Neptune»); con la mappa aperta `Esc` sembra aprire il menu invece di chiuderla.
- Analisi di Astra del 30/12 (46 rilievi, dieci priorità) in `piani/ui-review/ANALISI.md`; regole in `DESIGN.md`, con quattro proposte che l'autore deve approvare.

### Menu: risoluzione nativa (richiesta del 26/12, sostituisce la PR #81)

- [x] Nativa (predefinita con ogni qualità) più 2160p, 1440p, 1080p, 720p quando sono più piccole, coi pixel veri sotto; si aggiornano col ridimensionamento; «Nitida veloce» a parte; 80/65/50% salvati passano alla misura più vicina. File: `layers/controls.js`, `style.css`, `test/run.mjs`. Fps prima e dopo non misurati (misure interrotte su richiesta).

### Scelta al centro delle ruote col controller (bug, richiesta del 30/12)

Segnata fatta dall’autore il 30/12: la prova col controller vero si fa sulla versione pubblicata.

- [x] **Col controller si deve poter scegliere la voce al centro** della ruota delle radio e di quella delle armi: oggi non si riesce a selezionarla.
  - **Criteri di accettazione:** con la levetta a riposo o riportata al centro la voce centrale si evidenzia e si conferma; le altre voci si scelgono come prima; mouse, tastiera e tocco invariati.
- [ ] Visto lavorandoci: chiudendo una ruota con **B** si apre anche il menu del gioco (gestore di Esc in `layers/controls.js`); probabile anche con Esc da tastiera, da provare.

### Ora e meteo scelti nella modalità foto (richiesta del 30/12)

- [ ] **Nella modalità foto si possono cambiare ora del giorno, meteo e il resto dell’atmosfera**, solo per la foto: chiudendola tornano quelli di prima e il gioco non cambia.

  - **Obiettivi:** comandi per ora, pioggia, neve, cielo e nebbia mentre si inquadra (app «Foto» del telefono), con effetto immediato.
  - **Criticità:** non salvare la scelta, non muovere l’orologio delle missioni, ripristinare anche se si esce con Esc o si viene interrotti; cursori usabili anche col controller.
  - **File da guardare:** `layers/controls.js`, `layers/sky.js`, i layer del meteo.
  - **Criteri di accettazione:** cambio ora e meteo, scatto, chiudo: tutto è come prima; console pulita.
  - **Decisioni aperte:** quali altre regolazioni (profondità di campo). Si fa nella 0.7.0 insieme a «Rifare l’app Fotocamera del telefono».

### Rifare l’app Fotocamera del telefono (richiesta del 30/12, nella 0.7.0)

- [ ] **La modalità foto diventa una vera app Fotocamera del telefono**: oggi l’app «Foto» chiude il telefono e apre la modalità foto del gioco (pannello con cursori, filtri, «Prima persona / Estesa»). Deve sembrare l’app di uno smartphone: si inquadra da un mirino, si scatta col pulsante tondo, si rivede l’ultimo scatto.

  - **Obiettivi:** mirino a schermo da app fotocamera (cornice del telefono, pulsante di scatto, miniatura dell’ultima foto); zoom con scatti rapidi (es. 0,5× 1× 2×) e rotella o pizzico; filtri scelti a strisce con anteprima; fotocamera **selfie** (il protagonista inquadrato col telefono a braccio teso); **modalità estesa** migliorata.
  - **Niente in mano mentre si inquadra:** armi, mani, sigaretta, cibo e oggetti tenuti non si vedono, né in prima persona né sulla figura; chiusa l’app tornano com’erano.
  - **Criticità e cose da non rompere:** galleria e salvataggio delle foto (`lib/photo-store.js`); foto da dentro un veicolo, portando qualcuno in spalla, in volo o scivolando; `ctx.photo.state.mode === 'ext'` letto da `layers/firstperson.js` (auricolari, corpo); `body.photo-mode` nasconde l’interfaccia; la tastiera, il tocco e il controller; niente pointer lock su Firefox/Zen; loghi e nomi secondo `DESIGN.md`.
  - **File da guardare:** `layers/controls.js` (modalità foto), `layers/phone.js` (app e galleria), `lib/held-phone.js`, `lib/photo-store.js`, `layers/firstperson.js`, `lib/weapons` e `layers/food.js`, `layers/tobacco.js` per ciò che sta in mano.
  - **Criteri di accettazione:** dal telefono si apre il mirino senza passare da un pannello di cursori; zoom, filtro, selfie ed estesa si scelgono da lì; con un’arma o una sigaretta in mano la foto non le mostra; la foto salvata è uguale a ciò che si vede nel mirino (zoom e filtro compresi); Esc chiude e tutto torna come prima; console pulita e `node test/run.mjs` senza errori.
  - **Prove:** a mano con mouse, controller e tocco, in prima persona, in auto, con arma in mano e col cibo.
  - **Decisioni aperte:** cosa esattamente non va oggi nella modalità estesa; quali filtri tenere o aggiungere; se l’app sta dentro lo schermo del telefono o occupa tutto lo schermo (proposta: a tutto schermo con comandi da app, in verticale non serve).
  - Vedi anche «Ora e meteo scelti nella modalità foto», che va fatta insieme.

### Scheda del luogo e «Vai» sulla mappa (richiesta del 30/12, nella 0.7.0)

- [ ] **Sulla mappa, fermandosi sull’icona di un luogo si legge cos’è e si parte**: dopo circa mezzo secondo sopra l’icona compare una scheda con nome e tipo del luogo e il pulsante «Vai», che avvia il navigatore fin lì.

  - **Obiettivi:** scheda piccola accanto all’icona, che resta mentre ci si sposta sul pulsante e sparisce uscendo; «Vai» traccia la rotta (e sostituisce la destinazione di prima).
  - **Cosa fare:** riusare le icone della mappa (`layers/maplabels.js`, dati di `layers/poimenu.js`) e `ctx.nav.setWaypoint()` (`layers/navigation.js`).
  - **Criticità:** senza mouse serve lo stesso: **tocco** con un tap sull’icona, **controller** puntando l’icona; non deve disturbare il trascinamento della mappa né il clic destro che mette o toglie la destinazione; icone vicine: vince la più vicina al puntatore; nessuna ricerca su tutti i luoghi a ogni movimento del mouse; nella Storia non deve permettere teletrasporti.
  - **File da guardare:** `layers/maplabels.js`, `layers/poimenu.js`, `layers/navigation.js`, `layers/controls.js`, `lib/map-view.js`.
  - **Criteri di accettazione:** con mouse, tocco e controller si vede la scheda e «Vai» porta la rotta a quel luogo; trascinando la mappa la scheda non compare; `Esc` chiude prima la scheda; console pulita.
  - **Decisioni aperte:** il tempo di attesa (proposto 0,5 s); se nella scheda mettere anche distanza, orari o la voce «Segui con i mezzi».

### Camminare senza chiudere la finestra (richiesta del 30/12, nella 0.5.0)

- [~] **Cambiare il tasto per camminare piano**: oggi si cammina tenendo Ctrl, Cmd o Alt (`SLOW` in `layers/controls.js`), e su Mac Cmd + W chiude la finestra (su Windows e Linux lo fa Ctrl + W). Il gioco non può impedirlo: il tasto va cambiato.

  - **Obiettivi:** si cammina senza nessuna combinazione che chiuda o ricarichi la pagina, premendo i tasti in qualsiasi ordine.
  - **Cosa fare:** togliere Cmd e Ctrl; proposta: **Alt/Opzione** tenuto (accettando i tasti di movimento mentre è premuto, cosa che oggi il gioco scarta) oppure un tasto lettera libero come interruttore. Aggiornare menu Comandi, guida e legenda rapida.
  - **Criticità:** Maiusc per correre e Blocco Maiuscole restano come sono; controller e touch invariati; su Windows Alt può aprire il menu del browser.
  - **Criteri di accettazione:** su Mac con Chrome, Safari e Zen si cammina in tutte le direzioni senza chiudere niente; il menu mostra il tasto nuovo; console pulita.
  - **Decisioni aperte:** quale tasto.
  - **Fatto (31/12, ramo `luci-050`):** **Y** è un interruttore del passo lento; Maiusc corre e lo spegne; salire su un veicolo o sedersi lo spegne; Ctrl, Cmd e Alt non fanno più niente a piedi; al rilascio di Cmd si svuotano i tasti. Tasto in un posto solo: `lib/walk-pace.js`. File: `layers/controls.js`, `lib/{walk-pace,commands-menu,notify}.js`, `README.md`, `test/passo-lento.mjs`. Da provare a mano nel browser (Chrome, Safari, Zen). **Collaudo del 01/01:** funziona; l'autore chiede di togliere la notifica all'attivazione e alla disattivazione. Rimossa in `layers/controls.js`, verificata da `test/passo-lento.mjs` e Chrome (passo normale 5,0 m/s, lento 1,8 m/s, poi 5,4 m/s, nessun avviso). Unita in develop con PR #165; collaudo completo verde.

## Prestazioni e motore

### [~] 0.5.0: meno domande per l'occlusione, meno scansioni (punti B e C di G-fps)

Nel ramo `fps-050`, un commit per intervento, con interruttori temporanei `ctx.diag.occlusion / scans` (da togliere dopo la misura). File: `lib/occlusion-query.js`, `lib/scene-changes.js`, `lib/far-cull.js`, `lib/breach-switch.js`; prove `test/occlusion-perf.mjs`, `test/scene-scans.mjs`; copione di misura temporaneo `tools/ab-fps050.mjs`. Il punto E (folla) è stato annullato: guadagno di circa 1 µs. Manca la misura dal vivo (Mac fermo, col consenso dell'autore): sotto le soglie del piano l'intervento si annulla.

### 60 fps sul MacBook Air M4 (richiesta del 30/12)

Le voci di ottimizzazione ancora aperte (`perf-draw`, `perf-far-detail`, `perf-memory`, `perf-sim-lod`, `perf-workers`) e gli scatti negli interni sono nella **0.5.1**, dopo la grafica (deciso il 30/12).

- [ ] **60 fps ovunque, anche in guida e dopo aver sparato, garantiti a 1080 di risoluzione e tentati a 1440** (16,7 ms a fotogramma; scatti sotto i 50 ms solo nelle esplosioni). Tutto si può riconsiderare; le rinunce visibili le sceglie l'autore con fps e foto prima/dopo.
  - Scelte dell'autore (30/12): va bene **disegnare con meno dettaglio pedoni, veicoli e palazzi lontani** e **ridurre di default la distanza visibile**; mostrare comunque fps e foto prima/dopo.
  - Fasi: laboratorio di misura con prove a sottrazione, analisi in parallelo, interventi invisibili, poi strutturali (specifiche in `specs/004-60fps/`), poi il preset «60 fps».
  - Partenza (telemetria vera del 30/12): 24 fps medi, processore 20 ms a piedi e 39 in guida.
  - **Release:** è la **0.4.4 «Città più fluida»** (deciso il 30/12), prima della 0.5.0. Dentro anche: blocchi da shader, scatti dopo i razzi, audio dei motori, memoria (almeno misurata). Il tempo di caricamento resta fuori. La persona in spalla sulle scale non è in questa release.
  - **Trovato il 30/12:** gli scatti nascono da fotogrammi che sforano di poco i 16,7 ms (lavoro medio 15–16 ms) e quindi durano il doppio.
  - **Tecniche dagli open world (30/12, richiesta: tutto ciò che è utile, in questa release):** occlusion culling precalcolato, isolati lontani fusi, gente e auto lontane simulate più di rado, caricamento fuori dal filo principale; raggruppamento degli oggetti dentro «alleggerire il disegno». Scartato il disegno guidato dalla GPU (non fattibile in WebGL); la risoluzione ingrandita esiste già («Nitida veloce»).
  - **Ordine:** 1) picchi; 2) shader, scatti dopo i razzi, audio; 3) prova piccola e misurata di occlusion culling e isolati lontani, poi specifica in `specs/004-60fps/` approvata dall'autore; 4) alleggerire il disegno, simulazione lontana, caricamento; 5) prova vera, memoria e misura per release; 6) distanza e dettaglio lontano, con foto.
  - **Occlusion culling, da non rompere:** un muro sfondato o un palazzo crollato apre nuove viste.
  - **Regola per la 0.5.0:** ogni novità grafica deve stare nel tempo per fotogramma, misurato.
  - [~] **Impronta delle misure di release** (richiesta del 02/01): il controllo deve invalidare le misure anche quando cambiano dati della città, texture, suoni o gli script della prova, non solo il codice e i modelli. Escludere documentazione, crediti e testi dei dialoghi. Conservare le misure storiche verificando il commit realmente misurato e l'identità delle risorse rispetto alla release, senza modificare i numeri o ripetere misure valide. File: `tools/release-perf.mjs`, `tools/release-perf-fingerprint.mjs`, `test/release-perf.mjs` (incluso nella suite offline). Verificati cambi di asset, codice, documentazione e formato storico (0.4.4 e 0.4.6 corrispondono alle rispettive release; 0.4.5 mantiene la nota del benchmark precedente al tag).

### Ottimizzazione di base prima della 0.5.0 (richiesta del 30/12)

- [~] **Primo giro di ottimizzazione** (spec e registro in `specs/003-ottimizzazione-base/`): blocchi in guida introdotti dalla 0.4.3 (fino a 1,4 s), allocazioni per fotogramma, pezzi di città che restavano in memoria. File: `layers/buildings.js`, `lib/breach-geometry.js`, `lib/breach-store.js`, `lib/breach-curated.js`, `lib/places.js`, `layers/stream.js`, `layers/transit.js`, `test/stream-memory.mjs`. Contro la 0.4.2 (M4, Elevata): Maggiore 35→37 fps, Verdi notte 37→41, guida 45→44, razzi 22→33.
- [ ] **Persona in spalla sulle scale sotto terra** (segnalato il 30/12, da correggere nella 0.5.0 per decisione dell'autore del 01/01): nella prova intera `test/run.mjs` il controllo «su ogni scala, con una persona in spalla» fallisce a volte (due giri su tre: «non si prende», «fermi», «non si libera»), da solo passa. Non è accertato se dipenda dalle modifiche del 30/12 (matrici nascoste, `lib/matrix-sleep.js`). Riprodotto il 01/01 sul codice pubblicato già presente prima della 0.4.6: primo giro scale 4 e 5, secondo giro 19 e 20 (indici del test); tutte le altre prove di `test/run.mjs`, la console e `test/piani.mjs` sono verdi. Il comportamento intermittente va corretto e provato nel collaudo completo. Il giro del 01/01 sulla candidata della PR #165 è passato su tutte le 29 scale; il difetto intermittente rimane aperto.
- [~] **Calcio volante che non ricadeva** (`layers/controls.js`, segnalato con U il 30/12): la gravità era saltata durante il volo.
- [~] **Sala Borsa: blocchi di 1 s dopo ogni danno** (`layers/salaborsa.js`): telai ricontrollati solo per danni vicini e un raggio per passo.
- [ ] **Dalla telemetria del 30/12 (analisi di GPT Astra)**: compilazione tardiva di shader (fino a 1,4 s), ricostruzione dopo i razzi (fino a 400 ms), `mend`, popolazione del traffico, loop audio dei motori.
- [~] **Registrazione dei muri a fette anche dopo un colpo** (`layers/buildings.js`, `lib/breach-store.js`, `test/breach-spread.mjs`): negli edifici niente più blocchi oltre 50 ms in guida dopo tre colpi. Se si spara mentre una cella è a metà, resta un piccolo scatto.
- [~] **Matrici degli oggetti nascosti non ricalcolate** (`lib/matrix-sleep.js`): circa 12.400 oggetti su 16.400 erano spenti e si aggiornavano lo stesso. Chi legge la `matrixWorld` di un oggetto nascosto chiama prima `updateWorldMatrix` (vedi `CONTRACT.md`).
- [ ] **Traguardo 45 fps fissi non raggiunto** (37–44): in città il processore costa 15 ms e la grafica oltre 40 ms per fotogramma secondo il contatore. Proposte da approvare in `specs/003-ottimizzazione-base/tasks.md`.
- [ ] **In guida il processore lavora il 50% più che nella 0.4.2** (16 contro 11 ms): disegno, persone, traffico. Da capire con la telemetria.

### Passata di ottimizzazione dopo le fondamenta visive (richiesta del 29/12)

- [ ] **Misurare l'interruttore della distruzione** (rimandato da Spec Kit, 29/12): `tools/perf.mjs` prima (commit `26fad00`) e dopo, alternati a Mac libero; a voce spenta, dopo 30 razzi, nessuno scatto oltre 50 ms dovuto a fori o interni.

- [ ] **Ottimizzare dopo la distruttibilità e dopo le fondamenta visive (0.5.0), prima di pubblicare la 0.6.0**: ridurre scatti e memoria (skill `ottimizza`, misure prima e dopo a Mac libero). Spostata dal piano 0.4.3 al piano 0.6.0 il 29/12: prima si chiudono le fondamenta visive, così si ottimizza una sola volta.
  - **Da guardare:** scatti di 0,2–0,6 s mentre si caricano pezzi di città, memoria fino a 4,8 GB (registrazioni telemetria del 29/12), circa 26 fps medi.
  - **Scatto allo scoppio:** il calcolo di stanze, muri e solai parte tutto insieme (telemetria: fino a 0,7 s). Verificare con misure e, se confermato, spalmarlo su più fotogrammi.
  - **Criteri di accettazione:** meno scatti e memoria più bassa nella stessa scena, confronto nella stessa sessione, niente cambiamenti visibili.

- [ ] Prova «chi è posato in un treno che parte va con il treno» (`test/run.mjs`): da sola passa (scarto 0,09 m), nel giro completo a volte fallisce (4,8 m). Capire cosa lasciano le prove precedenti, o se la persona scivola davvero. Da fare con i piani veri.
### Densità separate pedoni/veicoli — WIP unito in develop il 29/12 (da verificare/decidere)

- [~] **Densità pedoni e veicoli separate** (commit `b190011` su `wip/split-density`, unito in develop con `d4c9f68`): menu e salvataggi separati per densità pedoni (`bologna-density`) e traffico (`bologna-traffic`), modifiche a `layers/controls.js`, `layers/traffic.js`, `lib/density.js`, `main.js`, `test/density.mjs`, `test/placement-traffic.mjs`, `test/run.mjs`, `tools/perf-page.js`; conflitto in `lib/breach-switch.js` risolto tenendo la versione più recente di `fix/shader-freeze` (varianti shader, scan a budget, `NO_BREACH`). Test offline verdi (`density`, `placement-traffic`; `run` non eseguito in browser). **Rimasto a metà:** è un WIP; verificare in gioco menu/UX e salvataggi, controllare che la densità del traffico non rompa placement/traffico, numeri/perf da misurare, decidere se tenere o rimuovere.

### Prestazioni: 45–60 fps (richiesta del 26/12, MacBook Air 13" M4 16 GB)

- [~] **Nuova scala di densità** (unita in develop con PR #143 `opt/integration`; nella 0.4.3 in preparazione): più leggera, con «Elevata» (predefinita) pari alla vecchia «Bassa» (qualità normale: 230 pedoni dinamici più quelli scriptati, 52 auto; stazione 90 sotto e 40 sopra). Costanti riunite in `lib/density.js` (anche quelle della stazione, prima in `lib/station-crowd.js`), hint del menu aggiornato, prova Node `test/density.mjs`. Misure del 28/12 in PR #143 (regressione chiusa); ora affiancata dal WIP densità separate qui sotto; da provare in gioco e pubblicare.
- [~] Eliminata la scansione continua per ritagliare le torri crollate: coda incrementale attivata da crollo, streaming o sostituzione di geometria (`lib/towers-fall.js`, `lib/tower-recut-queue.js`). Telemetria M4: 801/801 frame del finale ≥3 ms per le torri; verifica sintetica della coda `node test/tower-recut.mjs`, benchmark prima/dopo e prova di crollo/ricaricamento da completare.
- [~] Corretta telemetria: conservare la storia dei layer, attribuire gli intervalli al frame che li produce, distinguere durata della sessione e finestra registrata, mantenere aggregati per secondo e compatibilità dei report. Verifiche Node in `test/perf-recorder.mjs`, export reale v1 verificato con `tools/perf-report.mjs`; da misurare overhead in finestra vera.

- [ ] Profiling in finestra vera (fps, 1% low, CPU per layer, GPU per passaggio, draw call, memoria, GC), ottimizzazioni misurate una per commit a parità di qualità e popolazione, risoluzione dinamica graduale (senza cambiare le impostazioni del menu), tabella prima/dopo per scenario. Ramo `grafica-rendering`, PR #77. Non pubblicare su main.
- [~] Texture: quelle non usate si liberano dalla scheda grafica (`lib/tex-release.js`; dopo un giro 575 → 273 MB). Disegno delle insegne al caricamento: 0,38 s su 12, non vale un lavoro layer per layer.
- [ ] Caricamento (10,7 s headless ai tempi della misura): il layer terrain vale 2,2 s; geometrie 568 MB, Chrome 3,5 GB residenti. Dopo PR #143 il boot è sceso (primo frame 6,6 s, `farReady` 11,3 s, `bootDone` 52,9 s): da rimisurare terreni/memoria e aggiornare i numeri.
- [~] Test dei varchi nei muri compilato solo quando un varco esiste (lib/breach-switch.js): Maggiore −8%, Verdi −11%, pioggia −23% di tempo per frame. Il primo sfondamento blocca 0,36 s invece di 0,22.
- [~] Test dei crateri nel terreno compilato solo quando c'è un cratere: era il 14–27% di un frame. Ringhiere e binari: nessun costo misurabile.
- [~] Misurati gli interni visti da fuori: stanze nello shader 1–4 ms, arredi piccoli (circa 100 disegni) non misurabili. Non sono un collo di bottiglia.
- [ ] Circa 6.400 materiali in scena: vedere quali si possono condividere.
- [~] (richiesta 26/12, «Nitida veloce», lib/upscale.js) Voce «Risoluzione» nel menu con ingrandimento intelligente (AMD FSR 1, spento di default); immagini affiancate e fps prima e dopo.
- [ ] CPU: a Maggiore e Verdi il frame è quasi tutto CPU (invio dei disegni 15–20 ms, persone 4–5, traffico 2, piccioni 1,6). Ridurre i disegni: arredi interni lontani (~300), unire materiali.
- [~] (richiesta 26/12) CPU, in ordine: 1) persone, traffico e piccioni lontani o fuori vista aggiornati meno spesso (FATTO: `layers/people.js`, `lib/vehicles-ai.js`, `layers/traffic.js`, `layers/pigeons.js`); 2) interni e dettagli non visibili non disegnati, per zone (DA FARE: non ancora nascosto nulla per zone); 3) unione degli oggetti (FATTO: palazzi lontani a blocchi di nove riquadri in `layers/stream.js`, pezzi fermi fuori da Salaborsa, strisce del memoriale; treni fuori vista non disegnati, `layers/treni.js`). Restano gli arredi fisici della stazione (sedie, tavoli, panche: circa 40 disegni). Il disegno su un secondo processore si valuta dopo. Ramo `prestazioni-cpu`, non pubblicato.

  Misure in Chrome headless a 1100×700, «Elevata», stessa sessione, versioni alternate, mediana (schermo del Mac bloccato: **gli fps in finestra vera restano da misurare** con `tools/perf.mjs`). CPU = somma dei tempi per frame di `bologna.prof`; disegni = `renderer.info` (ombre comprese). Maggiore: 5 giri; gli altri: 3.

  | Luogo | CPU ms prima → dopo | Disegni prima → dopo | Persone ms | Traffico ms | Triangoli (M) |
  |---|---|---|---|---|---|
  | Piazza Maggiore | 10,9 → 9,6 | 866 → 719 | 1,9 → 1,5 | 0,6 → 0,6 | 4,8 → 5,2 |
  | Piazza Verdi | 11,0 → 9,0 | 699 → 560 | 2,5 → 2,0 | 0,5 → 0,4 | 4,1 → 4,1 |
  | Piazzale stazione | 10,8 → 9,2 | 635 → 539 | 1,5 → 1,1 | 1,5 → 1,0 | 3,4 → 3,7 |
  | Binario | 15,3 → 9,9 | 748 → 583 | 2,5 → 0,9 | 2,5 → 1,4 | 4,1 → 4,3 |
  | Atrio | 10,5 → 8,7 | 589 → 490 | 1,6 → 1,0 | 1,6 → 1,0 | 3,4 → 3,7 |

  Non è servito: matrici degli oggetti fermi non ricalcolate (voce sotto), blocchi dei palazzi lontani di quattro riquadri invece di nove.
- [ ] (richiesta 26/12) Piccioni più belli: fino a 16 col corpo (modello pieno solo ai 3 più vicini, versione leggera lib/pigeon-lite.js agli altri), sagome più tonde.
- [ ] Scartata per ora: matrici degli oggetti fermi non ricalcolate (piani/perf/matrici-ferme.js, non attivo). Provata il 26/12 con profilo headless: la quota di CPU per le matrici passa da circa 12,5% a 9–11,5% e il totale per frame non migliora (il confronto su ~9.400 oggetti costa quasi quanto il ricalcolo). Restano: interni nascosti prima (oggi 220–480 m), oggetti piccoli lontani.

### Caricamento

- [x] **Blocco su “Releasing the pigeons”**: il modello dettagliato ora si carica in background e non blocca l’avvio; sagome disponibili subito. Verificato in Chromium e confermato dall’utente in locale (`layers/pigeons.js`).

### Refactoring del motore (scritto il 24/12 — NON iniziare finché non lo chiede Leonardo)

Obiettivo: modifiche più rapide e meno bug, senza cambiare motore (restano Three.js, Rapier, moduli ES) e **senza cambiare niente di ciò che si vede o si fa giocando**. Ogni passo si pubblica da solo e lascia il gioco funzionante.
Regole che restano valide: quelle di AGENTS.md/CONTRACT.md (densità e minimi, niente pop, giorno/notte, rompibili, POI/minimappa/telefono, sostanze, braccia, niente pointer lock su Firefox/Zen, Esc, console pulita), risorse locali senza CDN.
Quando farlo: a nessun agente al lavoro sugli stessi file; un passo alla volta, mai in parallelo sugli stessi moduli.

- [~] **0. Prove automatiche** (per prime, proteggono tutto il resto). Una cartella `test/` nel repo con un solo comando che lancia: caricamento pulito (console e layer), guida auto/pullman/bus/bici, urto contro muro, palo e veicolo, lasciare e riprendere un mezzo, pugni fino alla morte e rialzata, prendi/lascia/lancia, lancio su pedone e ciclista, entrata a piedi e in veicolo in ogni edificio entrabile, mappa e tempo fermo. Partire dagli script oggi fuori repo (`/private/tmp/bologna-work/phys/`, cartella temporanea: copiarli presto). Fatto il primo pezzo (`node test/run.mjs`: caricamento, console, layer, funzioni principali); mancano le prove di guida.
  Fatto quando: il comando dice passa/non passa senza guardare screenshot.
- [ ] **1. Un solo sistema per ogni cosa** (uno alla volta, ciascuno con la sua prova):
  - [ ] veicoli: una sola fisica d'urto per auto del giocatore, traffico sbalzato, pullman, bus, moto e bici (oggi `lib/driving.js`, `slide` in `lib/vehicles-ai.js`, `lib/transit-driving.js`, `lib/vehicle-hit.js`);
  - [ ] colpi e danni: un unico punto «qualcuno/qualcosa è colpito» (chi, forza, direzione, causa) usato da pugni, lanci, veicoli, esplosioni e detriti, per persone, ciclisti, oggetti e vetrine;
  - [ ] oggetti solidi e rompibili: un'unica registrazione (muri, pali, arredi, colonne) valida per piedi, veicoli e lanci;
  - [ ] ingressi e scalini: un unico modo di dichiarare una porta/soglia, valido per tutti gli edifici presenti e futuri.
  Fatto quando: per cambiare un comportamento si tocca un solo file.
- [ ] **2. Codice leggibile**: spezzare le righe lunghissime e i file troppo grandi (`layers/people.js`, `lib/driving.js`, `layers/transit.js`, `layers/controls.js`), niente commenti a metà riga (ne è già nato un bug), formattazione automatica come solo strumento di sviluppo, commit separati «solo forma».
  Fatto quando: prove identiche prima e dopo.
- [ ] **3. Librerie pronte, solo dove conviene** (incluse in `vendor/` con licenza e crediti; prima una prova misurata, poi si decide): `recast-navigation` per far camminare le persone, `three-mesh-bvh` per collisioni e mira precise, modelli e animazioni glTF al posto di quelli costruiti nel codice (legato al lavoro sulla grafica).
  Fatto quando: per ciascuna c'è un sì/no motivato con fps, memoria e tempo di caricamento.

### Confronto con Helsinki Online: WebGPU, leggerezza del mondo e idee da riprendere (richiesta del 29/12)

- [ ] **Analisi di Helsinki Online e decisioni su WebGPU, streaming e idee da riprendere**: ragionamento del 29/12 sul gioco concorrente Helsinki Online (Pietari Niinimäki / Albedo Delight Oy, browser, WebGPU), su cosa ha meglio e peggio di noi, se WebGPU migliorerebbe le nostre prestazioni, come fa a far pesare meno il mondo e cosa ispirarci. **Non è un lavoro da eseguire subito**: è la nota di confronto da cui l'autore deciderà quali voci figlie aprire e in quale release. Nota: il confronto su Helsinki Online si basa su sito, pagina Steam, press kit, pagina «How I use AI» e client pubblico offuscato (non open source); dove non è verificabile è indicato come inferenza.

  - **Helsinki Online: com'è fatto (riscontro, non notizia):**
    - Client browser in **JavaScript/TypeScript** compilato con **Vite/Rolldown** e offuscato; niente engine commerciale dichiarato né framework UI pubblico; rendering **WebGPU** nativo (non WebGL), richiesto esplicitamente; multiplayer con account e progressi sul server; infrastruttura proprietaria (`net.helsinkionlinegame.com`) e **Supabase** per l'autenticazione; sito e DC su Cloudflare.
    - Città 1:1 da **dati aperti**: laser scanning 2021 e 3D city model del Comune di Helsinki, registro edifici e alberi, land cover HSY, OpenStreetMap, orari HSL (GTFS); texture fotogrammetriche ripulite; ~130 MB di città al primo accesso; prima versione pubblica 5/11/2026, versione Steam per Windows in arrivo (marzo 2027), prezzo €9,99.
    - Contenuti: mondo condiviso con amici, chat, appartamenti comprabili e arredabili in edifici veri, lavori (taxi, rider, pesca, bottiglie), eventi live a orario (Natale, Vappu, feste), oca/bagnarola volanti, stagioni e meteo, Workshop di missioni della community; missioni e trama più leggere («goose story»).
    - AI dichiarata nella pagina «How I use AI»: codice testato/corretto, pulizia fotogrammetria, riconoscimento alberi, alcune piante/volti/suoni; musica e modelli di mano sono di autori umani.
  - **Cosa ha meglio di noi:**
    - **Multiplayer vero** e persistente (mondi condivisi, amici, chat, inviti a casa, eventi live); noi siamo single player con salvataggi locali/file.
    - **Distribuzione e prodotto**: sito dedicato, checkout, Steam, wishlist, free weekend, press kit, Discord, devlog, FAQ, pagina prestazioni per browser; noi siamo su GitHub Pages con una repo pubblica, ottima per sviluppo/trasparenza ma con presentazione e ricambio di giocatori diversi.
    - **Città come servizio leggero**: ~130 MB al primo accesso, streaming per zone, «trova casa tua» con ricerca indirizzo, PWA con asset versionati e cache immutabile su CDN.
    - **Renderer WebGPU** e pipeline pensata per il browser; popolazione a costo basso (volti/NPC come billboard/atlanti pixelati), fisica e distruzione molto più leggere (niente taglio geometrico dei muri, niente `carveProps`/sfondamenti, niente oggetti fisici ovunque).
    - **Contenuti «vita quotidiana» e sociali**: casa propria, lavori ripetibili, stagioni/meteo, eventi ricorrenti, quest della community.
    - **Pipeline dati con AI** (alberi da foto aeree, texture fotogrammetriche ripulite, volti pixelati) e **comunicazione tecnica chiara** (pagina AI, pagina performance, press kit, devlog).
  - **Cosa ha peggio di noi:**

    - **Fisica e distruttibilità**: la nostra regola «tutto si rompe, ovunque, con la stessa fisica» (`registerProp`/`carveProps`, `lib/breach.js`, `lib/indoor.js`, `lib/panes.js`, test dedicati) e i piani sotterranei sono più profondi di quanto Helsinki Online mostri di avere; anche gli interni fatti a mano (San Petronio, Sala Borsa, Modernissimo, stazione, negozi) contro appartamenti generati e arredabili.
    - **Narrativa**: dialoghi scritti dall'autore, scelte, rami, stato salvato, questline; da loro missioni più leggere e quest della community.
    - **Requisiti e portabilità**: loro richiedono WebGPU (niente telefoni/tablet, Firefox su Linux con problemi, Safari solo 26), connessione obbligatoria, account, server e prezzo d'ingresso; noi giriamo su WebGL2, UI touch, senza account/connessione, gratis su GitHub Pages.
    - **Dipendenze da server**: progressi sul loro account e mondo sui loro server (promettono 90 giorni di preavviso in caso di chiusura); noi salviamo in locale, export/import, Libero/Debug.
    - **Trasparenza**: nostro codice pubblico e leggibile contro client offuscato e progetto chiuso.
    - **Strumenti di qualità**: scatola nera, telemetria, `node test/run.mjs`, `test/piani.mjs`, changelog senza spoiler, roadmap machine-readable; loro si autodefiniscono «un po' traballanti» e ammettono contenuti AI/sostituibili.
    - **Varietà autoriale e crediti**: insegne/cartelli con stile vero, radio bolognesi reali, telefono con app (Moviti, RideBolo, Musica, Parvenza), musica personale, crediti rigorosi; nostra regola: **niente asset generati da IA**.
  - **WebGPU migliorerebbe le nostre prestazioni? Non in automatico:**
    - **GPU / costo per pixel** (Piazza Maggiore e Verdi con pioggia; i `discard` che su Apple impediscono l'early-Z): WebGPU **non risolve** questo; `discard` resta costoso, trasparenza e overdraw pure. Un depth pre-pass o un cambio di materiale si possono fare anche in WebGL2.
    - **CPU / draw call** (~1.700 disegni per frame a Piazza Maggiore; budget 1,5 ms per layer, invio disegni 15–20 ms): qui WebGPU **aiuta** (meno overhead per draw call, render bundle, storage buffer, istanziazione, compute per culling/animazioni di massa), ma non fa sparire 1.700 draw call e i render bundle aiutano solo ciò che è statico.
    - **Memoria / caricamento** (~750 MB massimi di texture canvas, oltre 200 varianti di shader): WebGPU non c'entra; servono budget texture, atlanti, rilascio (`lib/tex-release.js`) e compressione.
    - **Costo reale per noi**: 21 `ShaderMaterial` GLSL e **91 `onBeforeCompile`** tra `lib/` e `layers/`, più vertici del terreno nei chunk condivisi (`lib/terrain.js`), `lib/people-shader.js`, `lib/breach-switch.js`: andrebbero riscritti in **TSL/node materials**; servirebbe il fallback WebGL2 di `WebGPURenderer` per Safari/Firefox vecchi e telefoni (due backend da tenere allineati, confronto pixel identico difficile). Il nostro vantaggio attuale è che WebGL2 funziona ovunque, touch compreso.
    - **Indicazione**: non migrare «per sperare negli fps»; prima spremere WebGL2 con quello che è già in roadmap (LOD veicoli, riduzione varianti/materiali, streaming texture, fix `discard`, culling); poi, dopo la 0.5.0 (luci, riflessi/pioggia, post-produzione), valutare un **prototipo isolato** in TSL o un branch sperimentale `WebGPURenderer` con fallback, misurato con `tools/perf.mjs` e confronto pixel. Se il guadagno è solo CPU e si ottiene con merge/instancing, non vale il rischio. Vedi anche «Illuminazione dinamica completa» (che già dice: valutare WebGPU in un secondo momento) e «Passata di ottimizzazione dopo le fondamenta visive».
  - **Come fa Helsinki Online a far pesare meno il mondo (inferenze da sito/client):**
    - **Mondo pre-cotto e a tasselli**: città generata offline e servita a blocchi/distretti man mano che ti avvicini; primo accesso ~130 MB, quelli dopo in cache (PWA, asset con hash, `cache-control: immutable`, Cloudflare); il server multiplayer manda solo posizioni/stato, non la città.
    - **Dati già leggeri**: 3D city model e laser scan di Helsinki sono mesh relativamente povere; texture fotogrammetriche ripulite e (quasi certamente) compresse in formati GPU (KTX2/Basis/WebP), non canvas 2048 generati a runtime; meno materiali e varianti di shader.
    - **Popolazione low-cost**: NPC come billboard/atlanti pixelati, non personaggi scheletrici con 15 ossa e shader dedicati; auto e oggetti da pacchetti «split e re-materialati», non sistemi fisici complessi.
    - **Fisica e distruzione leggere**: niente tagli geometrici, niente `carveProps`/sfondamenti, niente oggetti fisici ovunque → costo CPU per frame molto più basso.
    - **LOD e distanza aggressivi**: città lontana semplificata, foschia/prospettiva aerea, dettagli solo vicino.
    - **WebGPU per l'overhead CPU** (istanziazione, meno bind, possibile compute) e «Auto» grafico che adatta da solo la qualità (da noi vietato per scelta dell'autore); anche loro hanno problemi su Firefox, Linux e grafica integrata.
    - **Traducibile senza WebGPU**: streaming e scaricamento zone (abbiamo già `?zona=` e layer lazy, `layers/stream.js`), texture KTX2/compressione (`vendor/ktx2` c'è già), LOD per veicoli/persone/edifici lontani, atlanti comuni per insegne e dettagli, meno materiali/varianti, e **non** portare fisica/distruzione dove non serve (la città lontana non partecipa alla distruzione).
  - **Idee da riprendere (in ordine di beneficio/sforzo; da aprire come voci figlie solo se l'autore le approva):**
    1. **Pagina del gioco per chi non sviluppa** (con dentro il riquadro di «Richiesta di vie dalla home del sito») (sito statico anche su GitHub Pages): cosa è, come si gioca, FAQ, pagina «prestazioni per browser», press kit con screenshot, devlog, pagina «come usiamo l'AI» (per noi: «niente AI negli asset»), crediti leggibili. Costo basso, effetto alto; si incastra con 0.7.0 (presentazione, sito HTTPS) e 0.9.0. Vedi anche «Nuovo nome del gioco e aggiornamento della presentazione» e «Sito online».
    2. **Eventi a orario annunciato**: calendario pubblico di eventi ricorrenti con piccoli effetti visivi facili da accendere/spegnere (cappelli, addobbi, luci, musica), senza server (controllo data/ora locale + annuncio sul sito); riusa `layers/natale.js` e `layers/rave.js`. Vedi anche «Eventi casuali nelle piazze e nei luoghi principali» (0.6.0).
    3. **Lavori brevi ripetibili** (taxi, rider, pesca, bottiglie): missioni di 5–10 minuti che danno soldi e riempiono il mondo tra una missione di storia e l'altra; portafoglio e mezzi esistono già, manca il «lavoretto quotidiano». Vedi anche «Pizza Mafia» e la quest del tassista.
    4. **«Trova casa tua» e casa personale**: ricerca indirizzo (anche solo elenco luoghi/POI) e appartamento di via Belmeloro come casa arredabile e base operativa (specifico della Storia, rinviato a post-1.0 il 02/01); idea da rubare: appartamenti generati dentro edifici reali per riempire la città. Vedi anche «Prologo: arrivo alla stazione, casa in via Belmeloro e coinquilini» e «Dormire a casa».
    5. **Sistema unico stagioni/meteo**: progettare ora un sistema condiviso (non aggiunte una per una) che accenda pioggia/neve/addobbi/feste; si aggancia a `gfx-reflections-rain` in 0.5.0 e a `layers/natale.js`.
    6. **Trasparenza sulle prestazioni**: tabella onesta «fps misurati per browser/qualità» e limiti noti, usando `lib/perf-recorder.js` e `tools/perf.mjs`.
    7. **WebGPU con calma**: prototipo/studio isolato dopo la 0.5.0 (vedi sopra), mai migrazione di punto in bianco; la decisione del 29/12 di limitarsi eventualmente alla co-op è superata il 02/01: si pianifica un MMORPG privato su Archleo (vedi la voce dedicata in Infrastruttura e pubblicazione).
    8. **Da non copiare**: asset/volti/suoni generati da AI (nostra regola: autori umani e licenze chiare), grafica automatica (da noi le impostazioni non cambiano mai da sole), obbligo di WebGPU/telefono non supportato.
  - **GitHub Pages resta statico anche con WebGPU**: WebGPU è un'API del browser, gira interamente sul computer del giocatore; GitHub Pages serve solo file statici via HTTPS (che è anche il requisito di secure context per WebGPU). Nessun server, account o build step. Stessi limiti di oggi: niente header personalizzati (COOP/COEP) su GitHub Pages (WebGPU non li richiede, ma servirebbero per `SharedArrayBuffer`/worker con memoria condivisa), niente cache-control su misura (versionare nomi/query), il multiplayer vero resta l'unica cosa che richiede server (con o senza WebGPU).
  - **Cosa fare:** per ora **solo questa nota**; se l'autore approva, aprire voci figlie per le idee 1–6 e, per il punto 7, un prototipo isolato con misure prima/dopo; eventuale decisione su WebGPU dopo la 0.5.0 con confronto `tools/perf.mjs` e pixel identici; nessuna modifica ora a `vendor/`, shader o renderer.
  - **Criticità e cose da non rompere:** niente migrazione a WebGPU senza misura e fallback WebGL2 (Safari/Firefox vecchi e telefoni devono continuare a funzionare); non toccare `lib/terrain.js`, i chunk shader, `lib/breach-switch.js`, `lib/people-shader.js` senza test completi (`test/run.mjs`, `test/piani.mjs`, confronto pixel); niente asset/AI dove la nostra regola li vieta; niente dipendenze esterne/CDN né server obbligatorio per il singleplayer; grafica che non cambia mai da sola; GitHub Pages resta statico; niente spoiler di missioni; non duplicare lavoro già in roadmap (LOD veicoli 0.5.0, streaming già presente in `layers/stream.js` e `lib/tex-release.js`, eventi in 0.6.0, casa/Prologo in post-1.0).
  - **File da guardare:** `main.js`, `vendor/three.module.js`, `vendor/three.core.js`, `vendor/ktx2/`, `lib/terrain.js`, `lib/breach-switch.js`, `lib/people-shader.js`, `lib/stream.js`, `lib/far-cull.js`, `lib/tex-release.js`, `lib/density.js`, `lib/perf-recorder.js`, `tools/perf.mjs`, `layers/controls.js`, `layers/stream.js`, `layers/natale.js`, `layers/rave.js`, `README.md`, `CREDITS.md`, `CONTRACT.md`, `AGENTS.md`, `piani/release/*.json`.
  - **Criteri di accettazione:** questa nota resta l'unica cosa fatta; se l'autore decide di procedere, ogni idea approvata diventa una voce/PR a sé con i suoi criteri; eventuale prototipo WebGPU: branch separato, fallback WebGL2 funzionante, guadagno misurato con `tools/perf.mjs` (stessa scena/qualità, alternato) e pixel identici a parità di scena ferma, altrimenti si scarta e si resta su WebGL2; se si pubblica materiale sito/FAQ, nessun asset nuovo senza crediti e nessuna AI negli asset; il gioco pubblicato su GitHub Pages resta statico, senza account né server.
  - **Prove:** percorso manuale nei browser di riferimento quando si farà un prototipo (Chrome/Edge, Firefox, Safari, touch); `node test/run.mjs` e `node test/piani.mjs` verdi a ogni modifica di renderer/shader; confronto screenshot/pixel e `tools/perf.mjs` prima/dopo; controllo che `index.html` e i file serviti da GitHub Pages non richiedano backend.
  - **Dipendenze / decisioni aperte:** decidere quali idee 1–6 meritano una voce (e in quale release/`post-1.0`) e se il prototipo WebGPU si fa dopo la 0.5.0 o più tardi; il confronto con Helsinki Online va aggiornato se loro pubblicano dettagli tecnici o se Steam cambia versione; per il multiplayer resta la decisione di «Open source, singleplayer gratis, crowdfunding e multiplayer a pagamento»; non collegata a una release del piano (`ROADMAP.md`).

## Infrastruttura e pubblicazione

### Riallineamento della release pubblicata (richiesta del 01/01)

- [x] Allineati il tag, il changelog, la versione e la misura delle prestazioni al codice pubblicato dopo la PR #162 (0.4.6, PR #163, controlli GitHub verdi). La patch 0.4.6 include il fix di avvio già su main. Verificare i controlli changelog, release-plan e prestazioni, GitHub Pages e il riallineamento di develop, preservando il lavoro della 0.5.0.

### Launcher Electron e compatibilità browser — prima release pubblica

- [ ] **Prima release pubblica:** realizzare un launcher desktop con Electron per il gioco.
- [ ] **Prima release pubblica:** rendere il gioco compatibile con Firefox e gli altri browser, verificando funzionamento, comandi, audio e prestazioni.

### Nuovo nome del gioco e aggiornamento della presentazione

- [ ] Ragionare sul nome definitivo del gioco, valutando la storia e altre idee insieme all’autore. «Grand Theft Bolo» è troppo derivativo; «Bologna 3D» è troppo generico e nasce come nome del progetto iniziale della sola città 3D. Shortlist di partenza: **Felsinea ⭐**, Felsina, Pendenza, Inclinazione, Contrappeso, Dentro le mura, La Rossa, Le Due Torri. La scelta resta aperta. Valutare anche il dominio del sito, comprese disponibilità, costi e condizioni di registrazione (possibile idea: felsi.na, non verificato). Una volta scelto il nome, aggiornare tutti i nomi pertinenti nella repository e rinnovare il README con screenshot, tutorial, spiegazione del gioco e link utili, inclusi sito e donazioni quando disponibili.

### Ricerca automatica nelle mappe (richiesta del 28/12)

- [x] Consentire nella skill `decora-via` la raccolta automatica di informazioni e immagini di riferimento da Google Maps e Street View; file `.claude/skills/decora-via/SKILL.md`. Modifica locale, non pubblicata.

### Ricarica delle modifiche senza aggiornare la pagina

- [ ] Esaminare e implementare dove possibile il caricamento delle modifiche al gioco senza ricaricare la pagina, preservando lo stato; usare il rilevamento dei cambiamenti già esistente.

### Test automatici del gioco in GitHub Actions (richiesta del 01/01)

- [~] Anticipata una suite offline del motore su ogni PR e push verso develop e main (`.github/workflows/game-tests.yml`, `tools/test-offline.mjs`): sintassi dei 497 moduli del gioco e 24 gruppi di test, tutti verdi localmente e sulla PR #168, unita in develop. Il 01/01 il check `game-tests` è stato reso obbligatorio su develop e main su richiesta dell'autore, preservando il bypass amministratore. Comprende le regole e i salvataggi attuali delle missioni senza browser, tramite `UNIT_ONLY=1`; ripristinati anche i test del registro dei danni e della telemetria. Ogni errore fa fallire la CI. Restano le prove di salvataggi storici (0.7.0) e il collaudo completo del browser in CI (0.9.0); benchmark GPU sul Mac come da flusso di rilascio.

### Test automatici dei salvataggi nelle pull request (richiesta del 27/12)

- [ ] Creare dei test automatici (magari con GitHub Actions) che, a ogni pull request verso `develop` o `main`, verifichino che i salvataggi di versioni precedenti del gioco vengano caricati correttamente dalla PR. Servono salvataggi di esempio di ogni versione (o generati dalle versioni precedenti) da importare/caricare nel gioco della PR e controllare che missioni, progressi e portafoglio vengano letti senza errori né perdite di dati, segnalando il fallimento nella PR.

### Infrastruttura

- **Ambiente develop pubblicato**: deciso il 31/12, si fa sul server Archleo e non su Cloudflare Pages. Vedi «Develop e staging su Archleo» qui sotto.

### Develop e staging su Archleo (richiesta del 31/12, per la 0.5.0)

**Fatto il 31/12, funzionamento confermato dall'autore il 01/01:** `bologna.archleo.net` (develop, si aggiorna da solo) e `bologna-staging.archleo.net` (candidata). File: `tools/prove/`, `tools/pubblica-prova.mjs`, `README.md`. Provati: gioco giocabile dal Mac via VPN, copia rotta rifiutata, ritorno alla copia prima, rifiuto dal lato pubblico, altri servizi intatti. **Verifica del 01/01:** rispondono entrambi gli indirizzi dalla VPN, develop ha ricevuto automaticamente il merge della 0.4.6 in 6096f5c, confermato dall'autore. Restano come verifiche successive HTTPS (Chrome avvisa sui siti `http`), secondo computer, riavvio di Archleo e prova del tasto **U** sulle copie di prova.

- [~] **Due copie di prova del gioco sul server Archleo, raggiungibili solo dalla VPN**: oggi per provare una versione non pubblicata bisogna stare sul Mac dove gira `tools/serve.py`. Con due indirizzi fissi l'autore prova da ogni suo computer collegato a Tailscale, mentre GitHub Pages resta la produzione di `main`.

  - **Obiettivi:**
    - **develop**: segue da sola il ramo `develop` di GitHub, entro pochi minuti da ogni push;
    - **staging**: mostra la versione candidata scelta (per esempio `fix-prove-050`), **anche se non è su GitHub**, mandata dal Mac con un comando solo;
    - in gioco si legge sempre quale copia, ramo, commit e data si sta provando;
    - salvataggi separati tra produzione, develop e staging.
  - **Cosa fare:**
    1. Un repository git nudo su Archleo riceve i rami direttamente dal Mac via ssh (per staging) e scarica `develop` da GitHub con un timer di systemd dell'utente (niente porte aperte verso internet, niente segreti in GitHub Actions).
    2. Ogni versione va in una cartella nuova; il passaggio è uno scambio di collegamento, così nessuno carica una copia a metà. Si tengono le ultime tre, per tornare indietro.
    3. **Controllo prima dello scambio:** la copia nuova deve caricarsi fino in fondo in Chromium senza errori; se fallisce resta online quella di prima e l'errore si legge nel registro.
    4. Un contenitore separato serve le due cartelle, in sola lettura, con file compressi e `Cache-Control: no-cache`.
    5. Un comando `tools/pubblica-prova.mjs` (nuovo): `staging [ramo]`, `stato`, `indietro <ambiente>`. Istruzioni in `README.md`.
  - **Criticità e cose da non rompere:**
    - Su Archleo girano Jellyfin, Pi-hole, nginx e il contenitore HTTPS: **non si fermano e non si riavviano**. Ogni modifica alla configurazione di nginx si fa solo col sì dell'autore, dopo una copia e `nginx -t`.
    - Il contenitore ascolta **solo sull'indirizzo della VPN**, mai su `0.0.0.0`; gli ambienti non devono essere raggiungibili dall'esterno (c'è un altro contenitore pubblico, `public-https-staged-public-https-1`).
    - I salvataggi (`localStorage`) dipendono dall'indirizzo: due indirizzi diversi li separano da soli. Non usare due cartelle dello stesso indirizzo.
    - `tools/serve.py` ascolta solo su 127.0.0.1 e il tasto **U**, la targhetta e la prova delle missioni si accendono solo su `127.0.0.1`/`localhost` (`lib/blackbox.js`, `lib/dev-tag.js`, `lib/game-mode.js`, `layers/missions.js`): serve una regola sola «copia di prova», falsa in produzione. Se si accettano i rapporti dalla rete vanno tenuti i limiti di peso e di origine.
    - Il gioco pesa circa 500 MB con la storia git esclusa solo in parte: solo i file che servono, niente `.git`, `reports/`, `test/`.
    - Archleo consegna solo i file: gli fps dipendono dal computer su cui si gioca. Mentre fa il controllo di caricamento non deve disturbare Jellyfin (priorità bassa).
  - **File da guardare:** `tools/serve.py`, `tools/serve_log.py`, `lib/{dev-tag,blackbox,game-mode}.js`, `layers/{missions,controls}.js`, `index.html`, `.github/workflows/`.
  - **Criteri di accettazione:**
    - da un secondo computer nella VPN i due indirizzi aprono il gioco e si arriva a giocare, console pulita;
    - fuori dalla VPN non rispondono;
    - un push su `develop` compare da solo entro 5 minuti, con il commit giusto scritto in gioco;
    - `staging` pubblica un ramo locale senza passare da GitHub;
    - una copia rotta di proposito **non** sostituisce quella buona;
    - tornare alla versione prima richiede meno di un minuto;
    - dopo un riavvio di Archleo ripartono da soli; Jellyfin e gli altri servizi restano come prima;
    - su GitHub Pages nulla cambia (niente tasto U né targhetta).
  - **Prove:** `curl` dalla VPN e da fuori, caricamento completo in Chrome dal Mac e da un altro computer, prova della copia rotta, `node test/run.mjs` per le parti del gioco toccate.
  - **Decisioni aperte:** nomi degli indirizzi (proposta: `develop.archleo.net` e `staging.archleo.net`, senza HTTPS o col certificato già in uso, da verificare); se i rapporti del tasto U si salvano su Archleo o si scaricano (proposta: si scaricano).
  - **Vedi anche:** «Comando unico per avviare tutto» e «Server Docker automatico», che restano nella 0.7.0.

### Comando unico per avviare tutto (richiesta del 27/12)

- [ ] Un modo più semplice di lanciare tutto con un **singolo comando** invece di `python3 tools/serve.py`: anche solo un file shell (es. `./start` o `./avvia`), con molte opzioni e parametri utili (porta, apertura automatica del browser, modalità/percorso, server già in uso, arresto, ecc. da definire). Tutto spiegato bene nel `README.md`, con attenzione anche alle **dipendenze** (cosa serve, come controllarle e messaggi chiari se manca qualcosa).

### Server Docker automatico (richiesta del 28/12)

- [ ] **Immagine Docker del server pubblicata in automatico**: aggiungere un `Dockerfile` (server statico del gioco, porta 8017, file locali del repo) e una GitHub Actions che a ogni release/merge su `main` (o tag `v*`) costruisca e pubblichi l’immagine su GitHub Packages, `ghcr.io/leonardoman9/bologna-3d:latest` e con il tag della versione. Deve funzionare con `docker run -p 8017:8017 ghcr.io/leonardoman9/bologna-3d`, con permessi `packages: write` nel workflow, senza dipendenze esterne a runtime; verificare build, avvio, caricamento del gioco dal contenitore e documentare il comando nel `README.md`. Valutare dimensione dell’immagine e cache dei layer.

### Pubblicazione online

- [x] **itch.io:** valutato e scartato per ora: il gioco gira già statico su GitHub Pages (gratis, link diretto, stesso browser); itch.io non aggiunge nulla di necessario. Eventualmente in futuro solo come vetrina/community o per build scaricabili, non come hosting principale.

- [ ] **Versione per smartphone, sempre da browser**: rendere il gioco pienamente giocabile da smartphone/tablet direttamente dal browser, senza app né installazione (WebGL mobile): controlli touch completi (joystick sinistro, trascinamento per guardare, pulsanti azione/salto/corsa/E/G/Q, guida e freno), menu, telefono, mappa, inventario e foto adattivi e leggibili su schermi piccoli, orientamento portrait/landscape e schermo intero, niente effetti hover/pointer lock, audio sbloccato al primo tocco, qualità grafica/densità automatiche e modalità prestazioni per non scaldare troppo o consumare batteria, caricamento più leggero e progressivo dei dati/modelli/suoni, test reali su iOS Safari e Android Chrome (touch, FPS, memoria, rotazione, ritorno dalla sospensione), crediti e link condivisibili.

- [x] **Sito online**: `grandtheftbolo.archleo.net` (GitHub Pages da `main`, `CNAME`, `.nojekyll`); in attesa del certificato HTTPS, poi “Enforce HTTPS”.

### Ricontrollo di `develop` a ogni push (richiesta del 28/12)

- [x] Regola aggiunta in `AGENTS.md`: dopo ogni push o merge su `develop` si fa `git fetch`, si verifica che il commit sia su `origin/develop`, che `CHANGELOG-next.json` e `TODO.md` siano coerenti, che non siano state sovrascritte modifiche altrui e che non ci siano conflitti. File: `AGENTS.md`.

### Changelog senza spoiler delle missioni (richiesta del 27/12)

**Aggiornamento del 02/01:** l’automazione e la separazione specifica dei changelog narrativi sono rinviate a `post-1.0`. Vale sempre la regola già scritta in `AGENTS.md` di evitare spoiler nelle release del gioco.

- [ ] Nel changelog che compare nel gioco (quello che si apre da solo dopo un aggiornamento) le missioni si nominano soltanto: al massimo «Aggiunta missione <titolo>» o «Corretta missione <titolo>», senza trama, obiettivi, personaggi, luoghi, dialoghi, scelte o finali. I dettagli precisi delle missioni vanno nel changelog del sito, che chi vuole va a leggere lì; in gioco resta vago. Regola aggiunta in `AGENTS.md`. Da fare: separare il changelog mostrato in gioco da quello dettagliato del sito (e pubblicarlo sul sito), aggiornare `tools/changelog.mjs` e il controllo, e ripulire le righe della 0.4.0 già scritte che spoilerano. File: `tools/changelog.mjs`, `CHANGELOG.json`, `layers/controls.js`, sito.

### Crediti e documentazione

- [x] **Menu Crediti completo** (pulsante **Crediti** nel menu Esc → schermata dedicata, fuori dal menu principale): OSM ODbL, DTM CC BY 4.0, Three.js MIT, Rapier Apache-2.0, GLTFLoader/SkeletonUtils, Vinish Pigeon CC BY 4.0 (modificato), mocap CMU, suoni freesound CC0/Internet Archive, link a CREDITS.md/README. **Menu Crediti completo**: nel menu dei crediti (footer del menu Esc o schermata dedicata) elencare tutto ciò che è attualmente usato/presente a schermo: OpenStreetMap (ODbL), DTM Regione Emilia-Romagna (CC BY 4.0), Three.js (MIT), Rapier 3D (Apache-2.0), modello piccioni Vinish “Pigeon” (CC BY 4.0, modificato), suoni freesound (CC0), canto gregoriano (pubblico dominio), tracce rave/techno CC0, mocap CMU, ecc., con link a licenze/sorgenti e note modifiche. In futuro ogni nuovo asset/modello/suono/libreria aggiunto va inserito anche lì.
- [x] **AGENTS.md fix crediti**: aggiungere in `AGENTS.md` la regola che ogni nuovo asset/modello/suono/libreria (con relativa licenza) va documentato in `CREDITS.md`, nel menu Crediti in gioco e nel `README.md`, con titolo/autore/sorgente/licenza/note modifiche.

### Spec Kit: skill per i task più difficili (richiesta del 29/12)

- [~] **Adottare un flusso Spec Kit per i task più difficili**: oggi i lavori complessi (refactor della distruttibilità unificata, pipeline grafica, missioni, salvataggi, performance) nascono da `TODO.md` e piani sparsi (`piani/`, `ROADMAP.md`) senza un percorso unico specifica → piano → task → verifica. Introdurre un set di skill/comandi spec-driven (ispirato a GitHub Spec Kit: specify → plan → tasks → implement) adattato a Bologna in 3D, così prima di scrivere codice c'è una specifica verificabile e non si va avanti a patch impulsive.

  - **Obiettivi:**
    - Skill e comandi in `.claude/skills/` e `.opencode/commands/` (es. `/specify`, `/plan`, `/tasks`, `/implement`, o nomi italiani da concordare) che guidino l'agente dalla richiesta alla specifica, al piano tecnico, alla lista task e all'implementazione con verifica.
    - Una cartella/file per ogni lavoro difficile (es. `specs/<id>/spec.md`, `plan.md`, `tasks.md` oppure `piani/specs/…`: da decidere) con stato, requisiti, criteri di accettazione, file coinvolti, rischi, test e prove; collegamento alla voce `TODO.md` e al piano `piani/release/*.json`/`ROADMAP.md` quando esiste.
    - Regola chiara: sui task difficili non si scrive codice finché specifica e piano non sono approvati dall'autore; le modifiche rispettano `AGENTS.md`/`CONTRACT.md`, i budget e i test.
    - Funziona con gli agenti del progetto (Claude/Codex/OpenCode), senza dipendenze runtime né servizi esterni: comandi e template sono file locali.
  - **Cosa fare:** leggere `/todo`, `/release-plan`, `piani/` e le skill di progetto; valutare se adattare GitHub Spec Kit o creare 4 skill locali leggere; scrivere i template `spec.md`/`plan.md`/`tasks.md` e le regole di passaggio; integrare con `/todo` (una richiesta difficile crea prima la bozza di specifica), `/release-plan` (la voce resta nel piano release e si segna `done` solo dopo la verifica) e `AGENTS.md`; aggiungere un pilota su un task difficile reale (es. distruttibilità unificata o pipeline luci/riflessi/post); aggiornare crediti/licenze se si importa testo di terzi.
  - **Criticità e cose da non rompere:** non appesantire i task piccoli; niente duplicati tra TODO, specifiche e piano release (una fonte per i dettagli, il piano per stato/changelog); niente dipendenze esterne/CDN; non cambiare `tools/release-plan.mjs` senza test; rispettare `AGENTS.md`, `CONTRACT.md`, `ROADMAP.md`; le approvazioni dell'autore restano necessarie; non inventare dialoghi/storia.
  - **File da guardare:** `.claude/skills/` (nuove skill), `.opencode/commands/` (nuovi comandi), `AGENTS.md`, `CONTRACT.md`, `TODO.md`, `ROADMAP.md`, `piani/` (e nuova cartella specifiche), `piani/release/*.json`, `tools/release-plan.mjs`, `test/release-plan.mjs`, `CREDITS.md` se si importa materiale esterno.
  - **Criteri di accettazione:** esistono skill/comandi e template; su un task difficile di prova (es. distruttibilità unificata) viene prodotta una specifica con obiettivi/criteri di accettazione, un piano tecnico e una lista task prima del codice; la voce è collegata a TODO e release plan; un task piccolo non richiede il flusso completo; `node tools/release-plan.mjs check` e `node test/release-plan.mjs` verdi; `node test/run.mjs` verde se si tocca codice; nessuna dipendenza esterna; documentazione in `AGENTS.md`.
  - **Prove:** dry-run su un task difficile reale con revisione dell'autore; una specifica fittizia verificata senza toccare codice; controlli release-plan esistenti.
  - **Dipendenze / decisioni aperte:** decidere se usare GitHub Spec Kit upstream o skill locali su misura; nomi/lingua dei comandi; percorso `specs/` o `piani/specs/`; quali task sono “difficili” e se il controllo debba essere di processo o anche bloccante in hook/CI.

**Chiuso il 29/12:** GitHub Spec Kit 1.2.2 per Claude e OpenCode, costituzione, ruoli degli agenti in `AGENTS.md`, collegamento con `/todo` e `/release-plan`; prova pilota sull'interruttore della distruzione (`specs/001-interruttore-distruzione/`).

### Titolo obbligatorio per ogni release (richiesta del 29/12)

- [~] **Ogni release deve avere un titolo chiaro, che dica a cosa serve**: oggi `piani/release/*.json` e `ROADMAP.md` hanno già un `title` di piano, ma `CHANGELOG.json`, il menu del gioco e la release GitHub mostrano solo il numero di versione (es. «Versione 0.4.3»). Rendere il titolo obbligatorio e visibile in tutto il percorso di pubblicazione, così chi legge capisce subito il senso della release (es. «0.5.0 — Fondamenta visive»).

  - **Obiettivi:**
    - Ogni release ha un titolo breve e descrittivo (2–4 parole, in italiano, non generico come «Versione X.Y.Z»), deciso in `piani/release/<versione>.json` o al momento della `--release`.
    - Il titolo compare in `CHANGELOG.json` (nuovo campo `title` per le versioni future, fallback per lo storico), nel menu Changelog del gioco, in `ROADMAP.md`, nel titolo/note della GitHub release e nella PR `develop → main`.
    - `tools/release-plan.mjs` e `tools/changelog.mjs` rifiutano una release senza titolo o con titolo vuoto/uguale al numero; `prepare <versione>` passa il titolo del piano al changelog.
  - **Cosa fare:** aggiungere `title` obbligatorio in `tools/changelog.mjs --release` (es. `--title "Fondamenta visive"`, lettura dal piano release se presente), aggiornare `.github/workflows/release.yml` per usare il titolo in `gh release create` e nelle note, aggiornare `layers/controls.js`/`style.css` se il changelog nel menu mostra solo la versione, aggiornare `tools/release-plan.mjs`/`test/release-plan.mjs`, documentare in `AGENTS.md`/`README.md`; decidere se aggiungere titoli anche alle versioni storiche di `CHANGELOG.json` o usare un fallback «Versione X.Y.Z».
  - **Criticità e cose da non rompere:** `CHANGELOG.json` è letto da menu, test e workflow `release`; niente spoiler di missioni nel titolo; compatibilità con le versioni già pubblicate senza `title`; non duplicare il titolo tra `CHANGELOG.json` e `piani/release` senza una regola chiara (il piano prepara il changelog); test e changelog hook devono restare verdi.
  - **File da guardare:** `tools/changelog.mjs`, `tools/release-plan.mjs`, `.github/workflows/release.yml`, `CHANGELOG.json`, `CHANGELOG-next.json`, `ROADMAP.md`, `piani/release/*.json`, `layers/controls.js`, `style.css`, `test/release-plan.mjs`, `AGENTS.md`, `README.md`.
  - **Criteri di accettazione:** una release senza titolo viene rifiutata da `--release`/`prepare`; una con titolo lo mostra in `CHANGELOG.json`, nel menu del gioco, in `ROADMAP.md` e nella GitHub release; le versioni vecchie senza `title` continuano a funzionare; titolo senza spoiler; `node tools/release-plan.mjs check`, `node test/release-plan.mjs` e `node test/run.mjs` (se si tocca il menu) verdi.
  - **Prove:** preparare una release di prova in una copia/temp, controllare `CHANGELOG.json`, il menu in Chrome headless e il workflow `release`; provare il rifiuto senza titolo; controllare il changelog con una versione vecchia.
  - **Dipendenze / decisioni aperte:** decidere se il titolo vive solo nel piano release o anche in `CHANGELOG-next.json`; se backfillare i titoli storici; quali parole evitare (titoli generici, spoiler).

**Fatto il 29/12:** `tools/changelog.mjs` (titolo obbligatorio da 0.4.3, preso dal piano o da `--title`), `layers/controls.js` (menu), `.github/workflows/release.yml`, `AGENTS.md`. Lo storico resta «Versione X.Y.Z».

### Logging esteso del server locale (richiesta del 29/12)

- [~] **Logging esteso quando si lancia `python3 tools/serve.py -v`, `-vv` o `-vvv`**: oggi `tools/serve.py` accetta solo `--open`/`PORT` e spegne ogni log (`log_message` è vuoto); `/__texts` e `/__dev` sono gli unici endpoint speciali. Aggiungere livelli di dettaglio crescenti, ispirati alla telemetria del gioco (`lib/perf-recorder.js`, `piani/telemetria.md`) ma estesi a tutto ciò che il server locale può osservare: richieste, tempi, file, errori, ricarica a caldo, stato della copia servita e riepilogo di sessione. Senza flag il comportamento resta silenzioso come oggi. Vedi anche «Comando unico per avviare tutto (richiesta del 27/12)».

  - **Obiettivi:**
    - `-v`, `-vv`, `-vvv` (anche ripetuti `-v -v -v`) attivano livelli crescenti di log; `python3 tools/serve.py` senza flag, con `--open` o `PORT=...` resta come ora.
    - `-v`: avvio (cartella servita, branch/commit se disponibile, porta, opzioni), una riga per richiesta con metodo, percorso, stato, byte inviati e durata, errori 4xx/5xx e richieste lente.
    - `-vv`: tutto di `-v` più query string, header principali di richiesta/risposta, tipo MIME, file/percorso reale, dimensione/data, Range/cache/condizionali, risultato di `/__texts` e `/__dev`, cambiamenti della copia servita e statistiche periodiche (richieste, byte, errori, tempi, connessioni).
    - `-vvv`: tutto di `-vv` più massimo dettaglio possibile (header completi, decisioni di servizio, ciclo di connessione/thread, stato e diff degli endpoint di sviluppo, stack trace completi), con riepilogo finale all'arresto e possibilità di leggere/moltiplicare l'output come una traccia di telemetria.
  - **Cosa fare:** aggiungere una piccola infrastruttura di log in `tools/serve.py` (solo libreria standard Python), con timestamp monotonici e di orologio, livelli, scrittura thread-safe perché il server è `ThreadingHTTPServer`, aggregati limitati in memoria e riepilogo a `Ctrl+C`; preservare `--open`, `PORT`, `ROOT`, `/__texts`, `/__dev`, la risposta quando la porta è occupata e il silenzio senza flag; documentare i livelli e qualche esempio in `README.md`; aggiungere un test automatico offline (per esempio `test/serve-log.mjs`, nuovo, o test Python) che avvii il server su una porta libera e controlli i livelli.
  - **Criticità e cose da non rompere:** nessun rallentamento né output quando i flag non ci sono (molti strumenti avviano `tools/serve.py` con `stdio: 'ignore'`); non rompere `/__texts` (`layers/missions.js`) e `/__dev` (`lib/dev-tag.js`, `tools/vivo.mjs`); niente log infiniti o memoria illimitata (buffer/aggregati limitati, nessun corpo delle risposte statiche grandi tenuto in memoria, niente dump di binari enormi); righe intere anche con richieste concorrenti; niente dipendenze esterne; nessun file di log scritto nella repo; compatibile macOS/Linux/Windows e con `python3 tools/serve.py` lanciato anche dagli script di test/benchmark.
  - **File da guardare:** `tools/serve.py`, `README.md`, `lib/perf-recorder.js`, `piani/telemetria.md`, `tools/perf-report.mjs`, `tools/vivo.mjs`, `lib/dev-tag.js`, `layers/missions.js`, `test/perf-recorder.mjs`, `test/run.mjs`, `tools/smoke-quadrilatero.mjs`, `tools/perf.mjs`.
  - **Criteri di accettazione:**
    - Senza flag l'output resta quello attuale e gli script esistenti che avviano `tools/serve.py` continuano a funzionare; `--open`, `PORT` e porta occupata invariati.
    - `-v`, `-vv`, `-vvv` sono accettati e ogni livello mostra almeno tutto il precedente più i dettagli richiesti; output leggibile e coerente con esempio documentato.
    - Richieste normali, 404, errori, Range/304, `/__texts`, `/__dev` e richieste concorrenti vengono registrate senza crash, righe spezzate o perdita di risposte.
    - Una sessione lunga con molte richieste resta con memoria/campi aggregati limitati; a `Ctrl+C` compare un riepilogo chiaro; senza opzione esplicita non viene creato alcun file persistente.
    - Nuovo test automatico offline verde; `node test/run.mjs` verde (il gioco non cambia); `git diff --check` pulito; `README.md` aggiornato.
  - **Prove:** avviare `python3 tools/serve.py -v`, `-vv` e `-vvv` su una porta libera e fare richieste con `curl`/`node`/fetch (file statico, file grande, 404, Range, `/__texts`, `/__dev`, richieste in parallelo); confrontare l'assenza di output senza flag; interrompere con `Ctrl+C` e leggere il riepilogo; verificare che `tools/smoke-quadrilatero.mjs`/`tools/perf.mjs`/`tools/vivo.mjs` continuino ad avviare il server; misurare che i tempi di risposta con log spento non cambiano e che a `-vvv` restano accettabili.
  - **Dipendenze / decisioni aperte:** scegliere formato esatto (testo leggibile contro JSON lines, soprattutto a `-vvv`), destinazione (stdout o stderr), se aggiungere `--log-file`/rotazione/dimensione massima e soglia richieste lente; decidere se e come integrare l'invio della telemetria client (`ctx.perf`) al server o se tenere solo log server-side; stabilire se `-v` e `--open`/`PORT` si combinano liberamente e l'esatta mappatura dei tre livelli.

**Fatto il 29/12:** `tools/serve.py`, `tools/serve_log.py`, `test/serve-log.mjs`, `README.md`, `.gitignore`; rapporti di bug in `reports/` dalla scatola nera `lib/blackbox.js` (tasto U). Manca solo la pubblicazione su `main`.

### Passaggio a MMORPG — infrastruttura privata su Archleo (richiesta del 02/01)

- [ ] **Sviluppare il gioco come MMORPG urbano**: iniziare dal multiplayer privato su Archleo, con sviluppo locale sul Mac. Prima due giocatori reali nello stesso mondo, poi personaggi persistenti, interazioni condivise e prove di carico. La città attuale serve da banco di prova; l’ambientazione definitiva resta da progettare.
  - **Spec Kit:** `specs/005-mmorpg-archleo/spec.md` approvata dall’autore il 02/01; piano tecnico `specs/005-mmorpg-archleo/plan.md` approvato il 02/01. `specs/005-mmorpg-archleo/tasks.md` contiene 61 task con dipendenze, prove e agenti consigliati. Prima milestone: T001–T028 (fondamenta e due giocatori reali); poi persistenza, fisica condivisa, PvP sempre attivo da P3 con salute, morte e respawn sicuro senza perdita di beni (menu senza immunità, chiarito il 02/01), carico 2/8/16 e percorso fino a 100 contemporanei.
  - **Criteri:** accesso solo via VPN, servizi e dati isolati, ripristino verificato, due giocatori sincronizzati, progressi persistenti, veicoli e distruttibilità coerenti, test di carico e regressioni del gioco libero.
  - **Priorità (02/01):** la modalità Storia viene accantonata fino a dopo la 1.0.0 inclusa; si riprenderà solo dopo una nuova decisione dell’autore. Vedi «Ripensare la modalità Storia dopo la 1.0.0». Le meccaniche generiche restano disponibili per il MMORPG.
  - **Calendario privato collegato al piano release:** 0.5.0 infrastruttura (T001–T018), 0.5.1 due giocatori (T019–T028), 0.6.0 progressi persistenti (T029–T035), 0.7.0 fisica e mondo condivisi (T036–T044), 0.8.0 PvP e respawn (T045–T050), 0.9.0 carico 2/8/16 e verifica del prototipo (T051–T055, T059–T061), 1.0.0 obiettivi condizionati per portabilità e prove 32/64/100 (T056–T058). Dettagli e gate esecutivi in `specs/005-mmorpg-archleo/tasks.md`. Sono milestone private con calendario indicativo non bloccante per le pubblicazioni del gioco libero. Prima di `prepare` si sposta all’obiettivo successivo ogni milestone privata ancora aperta: non deve restare in un piano `released`. Le prove da 100 giocatori richiedono capacità misurata e, se necessario, un host esterno autorizzato. Apertura pubblica, nome, città definitiva e game design richiedono decisioni separate.

### Open source, singleplayer gratis, crowdfunding e multiplayer a pagamento (richiesta del 29/12)

- [ ] **Piano di distribuzione e sostenibilità del gioco**: decidere e mettere per iscritto il modello: il gioco e tutto il necessario per giocarlo restano **open source** (repo pubblica con codice, dati, asset, strumenti e server multiplayer); il **singleplayer** gira gratis nel browser su **GitHub Pages**, senza backend né account; il **multiplayer online** arriverà in futuro sui **server pubblici ufficiali a pagamento** per sostenere i costi di server, banda, manutenzione, moderazione e sviluppo, mentre chiunque può clonare la repo e avviare il proprio **server personale gratuito**. Il finanziamento di tutto il progetto (sviluppo, tempo, asset, dominio, server) si appoggia a **Kickstarter** (campagna a obiettivo, con ricompense) e **Ko-fi** (donazioni continue): combinazione scelta il 29/12; GoFundMe non è necessario salvo esigenze diverse. Resta l'eventuale pagamento dei server ufficiali. Serve un business plan scritto in `piani/` con fasi, licenze, costi, prezzi, campagna di raccolta fondi, ricompense, rischi e regole, da approvare prima di aprire la repo o avviare il multiplayer pubblico. Dal 02/01 è autorizzata la pianificazione del MMORPG privato su Archleo, vedi la voce precedente.

  - **Obiettivi:**
    - **GitHub: repo con tutto**: codice, dati della mappa, asset ridistribuibili, documentazione, test, strumenti `tools/` e codice del server multiplayer sotto una licenza open source (da confermare; proposta nei TODO: AGPL-3.0 o altra licenza compatibile con gli asset già presenti). Niente segreti, chiavi di pagamento, dati personali o asset di terzi non ridistribuibili; licenze e crediti di terzi verificati (OpenStreetMap ODbL, DTM CC BY 4.0, Three.js MIT, Rapier Apache-2.0, modelli/suoni CC0/CC BY, ecc.).
    - **Browser: singleplayer gratuito su GitHub Pages**: il gioco attuale (Storia, Gioco Libero, Debug) resta un sito statico su GitHub Pages (`grandtheftbolo.archleo.net` o nuovo dominio), senza login/account e senza server necessari; peso, caricamento, cache e limiti di GitHub Pages verificati. Chi vuole giocare offline può clonare la repo e usare `tools/serve.py` o un container.
    - **Multiplayer: a pagamento solo sui server pubblici ufficiali**: architettura client-server con server autorevole, sessioni/stanza, sincronizzazione, anti-cheat, moderazione e log; i server ufficiali si finanziano con un pagamento chiaro (abbonamento/pass; prezzo da decidere), senza pay-to-win né vantaggi di gioco; misurare il costo reale per utente/ora e il punto di pareggio. Il singleplayer non dipende mai dal multiplayer né dal pagamento.
    - **Self-hosting libero**: chiunque cloni la repo può avviare il proprio server personale o comunitario senza pagare l'autore e senza chiedere permessi; guida passo passo (requisiti, configurazione, porte, aggiornamenti, sicurezza, backup, obblighi della licenza) e stesso protocollo dei client. L'accesso ai server ufficiali è un servizio gestito, non un blocco al codice.
    - **Crowdfunding e donazioni (Kickstarter + Ko-fi, scelti il 29/12)**: finanziare tutto il progetto con una campagna **Kickstarter** (a obiettivo, tutto-o-niente) e donazioni continue su **Ko-fi**; GoFundMe non è necessario salvo esigenze diverse. Obiettivi chiari e trasparenti su dove vanno i soldi (sviluppo, asset, dominio, server, moderazione), aggiornamenti periodici ai sostenitori, ricompense semplici e compatibili con l'open source (es. crediti/ringraziamenti, nome nei crediti, cosmetici estetici, prova dei server ufficiali; da decidere), mai contenuti esclusivi che violino l'open source o vantaggi pay-to-win. Verificare commissioni, termini per l'Italia, metodi di incasso, IVA/tasse e obblighi verso i sostenitori.
    - **Business plan** in `piani/` (nuovo, es. `piani/business-plan.md`): fasi (open source → GitHub Pages → crowdfunding → multiplayer), licenza, modello di ricavo (crowdfunding, donazioni, abbonamento/pass per i server ufficiali), costi stimati (VPS, banda, storage, moderazione, sviluppo), obiettivi di raccolta, piattaforme e commissioni, ricompense, prezzo e alternative, aspetti fiscali/IVA/privacy/termini di servizio in Italia/UE, rischi (abusi, carichi, copyleft, licenze asset, hosting, campagne non riuscite) e metriche per decidere se e quando accendere i server.
  - **Cosa fare:** prima il documento in `piani/` da approvare con l'autore; poi (solo dopo l'approvazione) `LICENSE`, verifica di tutte le licenze e dei crediti di codice e asset, pulizia della repo pubblica e README con licenza, contributi, download, come giocare e link a crowdfunding/donazioni; confermare GitHub Pages (CNAME, HTTPS, `.nojekyll`, limiti, compressione, niente asset remoti a runtime) ed eventuale archivio/build singleplayer; preparare la campagna di crowdfunding (pagina con demo singleplayer su GitHub Pages, video/screenshot, obiettivi, ricompense, aggiornamenti) e la pagina donazioni (Ko-fi/GoFundMe) collegate da README, `index.html` e menu del gioco; in una fase successiva progettare il multiplayer (protocollo, server autorevole, account/pagamenti, server browser, self-hosting via Docker/compose, documentazione) e collegarlo alle voci esistenti su «Contributi della comunità open source», «Launcher Electron e compatibilità browser», «Server Docker automatico», «Ambiente develop pubblicato» e «FUTURO (con il multiplayer): Scroll tra amici».
  - **Criticità e cose da non rompere:** non vendere il codice né chiudere il self-hosting; nessun DRM o controllo online obbligatorio per il singleplayer; niente pay-to-win; le ricompense del crowdfunding non devono contraddire l'open source (tutto il gioco resta nella repo pubblica, niente contenuti a pagamento esclusivi) né promettere ciò che non si può mantenere; verificare condizioni e commissioni reali di Kickstarter/GoFundMe/Ko-fi per l'Italia, obblighi verso i sostenitori, rimborsi, IVA/tasse e privacy dei donatori; verificare la compatibilità tra licenza del codice, asset e dati (OSM ODbL: attribuzione e condivisione dei dati derivati; CC BY: crediti; AGPL: obblighi su modifiche offerte via rete); nessun segreto/chiave API nel repo; la repo pubblica non deve contenere dati personali o materiali non ridistribuibili; costi dei server misurati e prezzo che li copra davvero; niente CDN/dipendenze esterne nuove a runtime nel singleplayer; GitHub Pages ha limiti di dimensione e banda; il multiplayer non deve degradare o complicare il singleplayer né i test attuali (`test/run.mjs`, `test/piani.mjs`); Firefox/Zen, touch, `Esc` e salvataggi restano come sono.
  - **File da guardare:** `README.md`, `AGENTS.md`, `CREDITS.md`, `models/CREDITS.txt`, `sounds/CREDITS.txt`, `index.html`, `layers/controls.js`, `piani/`, `CNAME`, `.nojekyll`, `.github/workflows/`, `tools/serve.py`, `piani/release/*.json`, `ROADMAP.md`, `TODO.md`, `LICENSE` (nuovo), `piani/business-plan.md` (nuovo), `CONTRIBUTING.md` (nuovo, vedi «Contributi della comunità open source»), `Dockerfile` e `docker-compose.yml` (nuovi, per il self-hosting; vedi «Server Docker automatico»).
  - **Criteri di accettazione:**
    - Esiste `piani/business-plan.md` approvato dall'autore con licenza scelta, distribuzione (repo GitHub con tutto, singleplayer gratuito su GitHub Pages, multiplayer a pagamento sui server ufficiali, self-hosting libero), piano di crowdfunding/donazioni (piattaforme, obiettivo, ricompense, costi/commissioni, tempi e fiscalità), costi/prezzi stimati, fasi e rischi.
    - Licenza verificata e compatibile con tutti gli asset e i dati di terzi; `LICENSE` presente, crediti completi; nessun segreto né asset non ridistribuibile nella repo pubblica; il README spiega come giocare gratis, clonare e avviare il proprio server, e rimanda a crowdfunding/donazioni.
    - Il singleplayer su GitHub Pages funziona senza account, backend né pagamenti; `node test/run.mjs` e `node test/piani.mjs` verdi; nessun asset remoto nuovo a runtime.
    - Le ricompense di campagna e donazioni non tolgono nulla all'open source e non danno vantaggi pay-to-win; i link/pulsanti di sostegno sono visibili ma non invasivi e non bloccano il gioco.
    - Per il multiplayer (quando verrà fatto): guida di self-hosting riproducibile (clone, configurazione e avvio del proprio server) e server ufficiale a pagamento separato e chiaramente indicato; nessun blocco del self-hosting; costi e funzionamento documentati.
  - **Prove:** revisione del piano con l'autore; controllo di licenze e crediti di tutti i file (`CREDITS.md`, `models/CREDITS.txt`, `sounds/CREDITS.txt`, licenze in `vendor/`); test del singleplayer da GitHub Pages anche senza login; `node test/run.mjs`, `node test/piani.mjs`; dry-run di self-hosting su macchina pulita (clone, avvio del server, connessione, senza servizi dell'autore); verifica che nessuna chiave o segreto sia nella repo; controllo delle pagine di crowdfunding/donazioni (testi, ricompense, link, commissioni e termini aggiornati).
  - **Dipendenze / decisioni aperte:** scegliere licenza esatta (AGPL-3.0 o altra) e nome del gioco; confermata la combinazione Kickstarter + Ko-fi (29/12), restano da decidere obiettivo economico, durata e ricompense della campagna Kickstarter, se attivare membership o ricompense anche su Ko-fi e quando lanciare la campagna; decidere se il pagamento dei server ufficiali resta un secondo canale o se bastano crowdfunding/donazioni, e in che misura; prezzo e forma del pagamento per i server ufficiali (abbonamento, pass, altro; mai pay-to-win); se e come gestire account, aspetti fiscali e privacy; decidere cosa comprende il multiplayer (solo mondo libero? anche missioni/Storia?), dimensione dei server, moderazione e anti-cheat; quando aprire la repo pubblica (prima del multiplayer) e se usare il dominio attuale o uno nuovo; coordinare con «Contributi della comunità open source», «Licenza e donazioni», «Nuovo nome del gioco e aggiornamento della presentazione», «Launcher Electron e compatibilità browser», «Server Docker automatico», «Ambiente develop pubblicato» e «FUTURO (con il multiplayer): Scroll tra amici». Non ancora collegata a una release del piano (`ROADMAP.md`): il multiplayer/online va pianificato quando l'autore sceglie la versione.

### Guida fluida (richiesta del 30/12)

- [x] **Mentre si guida la grafica si alleggerisce** (85% di risoluzione, niente dettagli delle facciate, vista più corta; le ombre ravvicinate, tolte all’inizio, sono tornate il 30/12: senza, l’ombra dell’auto restava indietro): accesa di partenza a ogni qualità, «Elevata» compresa, e disattivabile in Impostazioni. Provata dall'autore il 30/12 (58,8 fps in guida nella sua telemetria). File: `layers/controls.js`, `lib/gfx-settings.js`, `lib/near-shadow.js`, `layers/buildings.js`.

### Scatti con scoppi, incidenti e interni generati (richiesta del 30/12)

- [ ] **Bazooka, incidenti e interni generabili non devono più far scattare il gioco**: la guida normale è a posto, restano questi casi.
  - **Dalla telemetria del 30/12 (16:39):** in guida 58,8 fps, a piedi 37. Negli scatti con urti a piedi pesa la distruzione (`breach`, circa 63 ms a scatto); in auto pesano il disegno e il traffico; il peggiore (700 ms) è di disegno in Strada Maggiore.
  - **Criteri di accettazione:** in una partita con razzi, incidenti e muri sfondati nessun fotogramma oltre 50 ms fuori dall’istante dello scoppio; controllo sulla telemetria di una partita vera.
  - **File da guardare:** `layers/breach.js`, `lib/breach-geometry.js`, `lib/breach-store.js`, `lib/prewarm.js`, `lib/vehicles-ai.js`.

  - **Fatto il 30/12, primo giro:** finestre di Sala Borsa ricontrollate solo per danni vicini; al colpo si completano solo i muri vicini; shader delle facciate a due facce pronti al caricamento; pareti delle stanze ridisegnate una volta per colpo; detriti e ammaccature più leggeri; più pause nella ricostruzione dei muri. Prova completa passata. Scene ripetibili: `tools/stutter.mjs`.
  - **Da fare:** il guadagno non è ancora misurato (lo stesso codice oscilla tra 37 e 52 fps in Chrome senza finestra: il Mac si scalda); confronto con pause di raffreddamento e partita dell’autore con la telemetria. Solo dopo, se serve: opzioni visibili (ombre, meno detriti).

### Misura delle prestazioni a ogni release (richiesta del 30/12, concordata)

- [ ] **Ogni release verso `main` si misura e si documenta**: oggi i cali di fps passano inosservati. GitHub non ha la scheda grafica del Mac, quindi si misura sul Mac dell'autore e GitHub controlla solo che la misura ci sia.

  - **Cosa fare:** un comando unico (~10 minuti, da `tools/perf.mjs`) con scene fisse a 1080: fermo in Indipendenza, guida vera, dopo i razzi, Piazza Maggiore; tre giri per scena con pause; fps medi, percentuale di fotogrammi lunghi, blocco peggiore, memoria; `PRESTAZIONI.md` con una riga per release e la differenza dalla precedente; controllo nella PR verso `main` (accanto a `tools/release-plan.mjs --check`) e regola in `AGENTS.md`.
  - **Soglia:** all'inizio blocca solo un calo netto (oltre il 10% di fps); eccezione solo se l'autore la autorizza, con il motivo scritto. Raggiunti i 60, blocca anche sotto il traguardo.
  - **Criteri di accettazione:** senza misura, o con misura di un codice diverso da quello pubblicato, la PR verso `main` non passa; due misure dello stesso codice differiscono meno della soglia.
  - **Dipendenze:** la scena di guida vera con spari, da costruire. Si fa dopo i primi interventi sugli scatti.

### Richiesta di vie dalla home del sito (richiesta del 30/12, nella 0.7.0)

- [ ] **Sulla home del sito chi gioca può chiedere la sua via**: un riquadro tipo «Vuoi la tua via rifatta ad hoc? Scrivila qui» che raccoglie le richieste, per sapere quali vie sono le più volute.

  - **Obiettivi:** un invito visibile ma discreto in `index.html`, sotto le due modalità; si scrive il nome della via e basta; l’autore legge un elenco con quante volte è chiesta ogni via.
  - **Cosa fare:** il sito è statico (GitHub Pages), quindi serve dove raccogliere. Proposta: un semplice **link** a un modulo esterno senza accesso (es. Google Moduli o Tally), aperto in un’altra scheda; in alternativa una segnalazione GitHub precompilata, che però richiede un account.
  - **Criticità:** nessuno script o modulo di terzi caricato dalla pagina o dal gioco (regola «nessuna dipendenza esterna»); non chiedere dati personali (niente nome o email); testo che non prometta ogni via: «le più richieste entreranno nelle prossime versioni».
  - **File da guardare:** `index.html`, `style.css`.
  - **Criteri di accettazione:** dalla home, anche dal telefono, si invia il nome di una via senza registrarsi; la risposta arriva nell’elenco dell’autore; aprendo la home non parte nessuna richiesta verso il servizio finché non si clicca.
  - **Decisioni aperte:** quale servizio e con quale account (lo crea l’autore); testo definitivo; se mostrare sul sito la classifica delle vie.
  - **Quando:** non prima; si fa insieme alla pagina di presentazione del gioco (landing page, voce «Pagina del gioco per chi non sviluppa» nel confronto con Helsinki Online).

## Storico e voci miste

### In corso / richieste già fatte in precedenza

- [x] **Modalità foto** (`K` o app **Foto** nel telefono): si apre in **prima persona** (dal POV del giocatore, trascina per guardare, rotella per FOV); con il pulsante **Estesa** si passa alla camera libera attorno al personaggio, che diventa visibile (trascina per ruotare, rotella per zoom). FOV, ora del giorno, filtri (Caldo, B/n, Vintage, Vivido, Blu notte), HUD nascosto; le foto si salvano nella **Galleria** del telefono (IndexedDB) e da lì si possono scaricare sul PC o eliminare. App telefono aggiunte anche **Contatti** e **Telefono** (“Momentaneamente non disponibile”). File: `layers/controls.js`, `layers/phone.js`, `lib/photo-store.js`.

- [x] **Densità di veicoli e persone**: 4 livelli (Bassa / Media / Alta / Elevata) in Menu → Impostazioni, con salvataggio in `localStorage` (`layers/controls.js`, `lib/density.js`).
- [x] **Minimi garantiti**: sempre pedoni e auto nelle strade dove si trova il giocatore, anche di notte, in zone tranquille e con densità Bassa (`PEOPLE_MIN`, `CARS_MIN`, `LOCAL_CARS` in `lib/density.js`; spawn locale in `lib/vehicles-ai.js`).
- [x] **Ciclo giorno/notte da 10 minuti a testa**: `DAY_SECONDS = 600`, `NIGHT_SECONDS = 600` in `layers/sky.js` (10 min di giorno + 10 min di notte).
- [x] **Fermate bus e lampioni rompibili**: paline, totem, pensiline (bus e tram), pali filobus e lampioni solidi che si piegano/cadono come i semafori (`lib/transit-fixed.js`, `lib/transit-models.js`, `layers/effects.js`, `lib/driving.js`).
- [x] **Rumore scooter/moto**: rifatto (`lib/engine-two.js`, `layers/audio.js`): variatore per gli scooter, marce con frizzione per le moto, strati da registrazioni CC0 a grani + sintesi, scoppiettii in rilascio, Doppler. Pubblicato; da tarare ascoltando.
- [x] **Auto e persone che compaiono/scompaiono**: niente pop visibile di veicoli o pedoni mentre si cammina/guida, a qualsiasi densità (spawn/despawn fuori vista o con occlusione, niente comparsa a vista).

### Richieste del 25/12 (sera)
- [x] Semaforo rotto spento anche con due pali sovrapposti (`lib/signals.js`).
- [x] Bici parcheggiate coi modelli realistici, tutte prendibili (`layers/streetlife.js`, `layers/traffic.js`, `lib/model-cars.js`).
- [x] Navigatore: blu e arancione affiancati, a piedi tratteggiato, tempi a 5 km/h anche sulla mappa grande (`lib/navigation-data.js`, `layers/navigation.js`, `layers/minimap.js`).
- [x] Annotare in `AGENTS.md` che le versioni seguono il Semantic Versioning.
- [x] ~~Webradio 24/7 Synthwave Radio~~: tolta, l’app Radio ha solo radio di Bologna.
- [x] Skill `decora-via` (`.claude/skills/decora-via/`, `piani/`).
- [x] (`layers/towers.js`) Dalla cima della Torre degli Asinelli non si riesce a sparare razzi verso il basso.
- [x] SUV fuoristrada (`lib/model-cars.js`): la ruota di scorta gira come una ruota normale.
- [x] (`layers/towers.js`, `lib/towers-fall.js`) Torri: se una cade addosso a un'altra, la seconda si spezza nella stessa direzione, ed è solida (la prima ci rimbalza); tutto con la fisica.
- [x] (`layers/controls.js`, `lib/fp-fight.js`, `layers/people.js`) Pugni e calci caricati: più si carica più fanno male, gesto, spinta e rinculo; tenendo premuto il tasto (sinistro o destro) il colpo si carica, si dà al rilascio.
- [x] Telefono: con la radio accesa il banner non mostra avanti/indietro (`lib/phone-music-ui.js`).
- [x] Skill `decora-via`: distruttibilità nel piano e sezione «Lezioni» che si aggiorna a ogni richiesta dell’utente.
- [x] Ruota delle radio: tenendo premuto N il tempo si ferma, 8 spicchi (3 occupati), al centro radio off (`lib/radio-wheel.js`, `lib/car-radio.js`, `main.js`).
- [x] Esc (menu aperto) mette il gioco in pausa (`main.js`, `layers/controls.js`, `layers/audio.js`).
- [x] Radio delle auto: suono localizzato sull’auto, non diffuso, e auto vicine su stazioni diverse (`lib/car-radio.js`).

- [x] Suoni veri di treni e stazione (lib/train-sound.js, sounds/train-*.mp3). Mancano: rotolamento a più velocità, scambi, treno AV in passaggio, rumore dei treni in marcia non guidati, prova in gioco.

### Altri TODO precedenti (da `scratchpad/TODO.md`)

- [x] B4: San Petronio — organo volante, più realistico, fedeli preti/frati/suore, illuminazione interni in generale; La Scuderia vera con barista e clienti. _(Scuderia pubblicata in prima versione; interno in rifacimento sulle foto dell’utente. File: portico reale con `tools/patch-scuderia.mjs`, `lib/portico.js` (look dedicato), `layers/scuderia.js`, `lib/scuderia-hours.js`; POI “Bar e locali”. Il resto della voce, San Petronio, è a parte.)_
  - San Petronio, interno rifatto su foto e pianta reali (da verificare dall’utente): 22 cappelle con cancellate e pale, pilastri compositi, volte, vetrate, due organi, presbiterio con ciborio e coro, meridiana, pavimento, luce naturale precalcolata; arredi spostabili. Restano: fedeli/preti/frati/suore, “organo volante”, revisione luce degli altri interni. File: `layers/sanpetronio.js`, `lib/sanpetronio-{kit,art,arch,chapels,choir,props}.js`, `lib/places-maggiore.js` (facce interne del campanile tolte sotto i 24 m), `lib/indoor.js` (stub: in unione vale quello condiviso).
  - San Petronio, secondo giro: preti, frati, suore e fedeli (fermi, in cammino, in preghiera, seduti; colpibili); sedie e panche con lo schienale verso l’ingresso; presbiterio pieno fino a terra, croce sul suo stelo, organi su basamento, pala dell’abside su zoccolo; sedie che non volano più per la navata (`vmax` in `lib/indoor.js`). File: `lib/sanpetronio-people.js`, abiti in `lib/people-body.js`, pose in `lib/people-pose.js`, `lib/people-shader.js`. Da verificare dall’utente.
- [ ] B6: tossicodipendenti nei vicoli, senzatetto con coperte sotto i portici, materassi (non splatter).
- [ ] B7: Fiera di Santa Lucia ai Servi uguale al vero; dislivello portico Servi invertito (verificare foto). La fiera c’è (`layers/natale.js`); resta da verificare il dislivello.
- [x] **Colonne di Via dei Servi** (portico/Fiera): appoggiate a terra; il luogo dichiara la quota del proprio piano (`level`, `lib/places.js`, `lib/places-chiese.js`). (Albero di Natale non più volante: ok. Base Due Torri e persona in strada a Piazza Verdi: risolti.)
- [ ] B9: altezze LiDAR; Mazzini (elevazione).
- [x] Autostazione, esterni e interni (layers/autostazione.js, lib/autostazione-*.js): edificio, atrio, bar, biglietterie, 23 stalli, pullman, viaggiatori. Mancano il piano superiore e la rampa del garage; altezze stimate da foto.
  - [x] Pullman = veicoli veri (tipo `coach` in lib/vehicles.js: si guidano con E, si ammaccano e bruciano); pali, colonne metalliche, ringhiere, tabellone, semafori, sbarra, dissuasori abbattibili (lib/autostazione-poles.js); panchine, rastrelliere e bici del piazzale sono quelle di strada (ctx.propSeeds in layers/streetlife.js); arredi dell'atrio spostabili (registerProp: lib/indoor.js è un segnaposto, vale il modulo comune). File toccati: layers/{autostazione,streetlife,traffic,audio}.js, lib/{autostazione-coach,autostazione-model,autostazione-yard,autostazione-poles,indoor,vehicles,vehicle-hit,transit-driving,driving,props-geo}.js. Restano fissi: colonne in cemento, pensiline, muri, chiosco, ciminiera. Suoni del pullman non ascoltati.
  - [x] Tolta la scala dell'atrio che finiva nel soffitto (al primo piano ci sono uffici, non modellati). La gente non passa sulle corsie dei pullman (`roadway` in lib/autostazione-plan.js, ctx.keepOff in lib/crowd-nav.js; il giocatore ci va liberamente); i pullman in servizio rallentano e si fermano davanti a persone e mezzi.
- [ ] Locali vegani: iniziare da Zen Vegan, Via Mascarella 76a, poi altri.
- [x] Graffiti Piazza Verdi: scritte a spruzzo, falce e martello, tag, volantini/adesivi (anche sulle colonne della Scuderia) e lenzuoli “Free Palestine” sotto gli archi e dalle finestre, a Piazza Verdi, portico di Via Zamboni e Via Petroni (`layers/graffiti.js`, `lib/graffiti-art.js`, `main.js`). Testi originali, nessuna persona reale; scritte anche sotto il portico del Teatro Comunale; niente su memoriali, lapidi, chiese o ingresso della Scuderia.
- [ ] Prova guida manuale sul ponte Matteotti dopo il merge guida.
- [ ] Memoriale Shoah: rifiniture se necessarie (già pubblicato).
- [x] **Luce degli interni** (tutta in un punto, `lib/rooms.js`): ambiente basso dentro le stanze, luce dalle finestre che cade verso il fondo, macchie di sole, pozze sotto le lampade, angoli e piedi dei muri in ombra, ombra morbida sotto i mobili (mappa vista dall’alto, ridisegnata solo se cambia), lucernario in Sala Borsa. Anche le superfici che si dipingono la luce da sé (Sala Borsa, Modernissimo, sottopassi e AV) la ricevono con `bakedRoom`. San Petronio invariato. Corretto il Modernissimo, che dopo lo spostamento non riceveva la luce di stanza. Stanze dietro le brecce non ancora coperte. Da verificare su GPU vera.
  Stanza nuova: `addLightRoom(toWorld, u0, u1, v0, v1, y0, y1, 'hall'|'cosy'|'shop'|'under', { window, back, depth, gap, lamp })` nel layer.
  File: `lib/rooms.js`, `lib/lights.js`, `layers/sky.js`, `layers/salaborsa.js`, `lib/salaborsa-model.js`, `layers/scuderia.js`, `layers/modernissimo.js`, `layers/binari.js`, `layers/tobacco.js`, `layers/freud.js`, `layers/unibostore.js`, `layers/caffe.js`.- [ ] **«G Prendi» fisso, non prende nulla** (visto una volta online su un altro PC, sparito al riavvio): se ricapita, guardare la console (F12). Riproducibile impedendo il caricamento del motore fisico.

- Clacson/campanello tenuti premuti (H o pulsante touch): lib/horn.js (nuovo), lib/driving.js, lib/transit-driving.js, layers/audio.js. Non ascoltato a orecchio.

## Note da trovare e ufficio di Marco (richiesta del 27/12)

- [x] Sistema di note: fogli e foto nel mondo, si leggono con E (anche al tocco), Esc chiude; salvate ed esportate; si rileggono dal diario sotto la loro missione. `lib/{notes,note-reader}.js`, `layers/missions.js`, `lib/mission-save.js`, `lib/story/`.
- [x] Dialoghi: un leggero ticchettio mentre il testo si scrive, con un tono diverso per chi parla. `lib/type-sound.js`, `lib/mission-ui.js`, `sounds/type-tick.wav`.
- [x] Ufficio di Marco dietro la pizzeria (si entra dal vano accanto al frigo), scrivania e arredi, cinque note; la lettera si apre dopo le altre quattro. `layers/pizzamafia.js`, `lib/story/foto.js`.
- [x] Ufficio di Marco rifatto: ufficio e magazzino, pieno di scaffali, sacchi di farina, latte di pomodori, cartoni, casse, cassaforte; modelli veri di Poly Haven (CC0), ogni mobile o pila è un prop fisico. `lib/ufficio-arredo.js`, `models/ufficio.glb`, `layers/pizzamafia.js`.
- [ ] Testi delle note: li scrive l’autore in `lib/story/testi/01-studenti.md` (righe `nota.*`).
