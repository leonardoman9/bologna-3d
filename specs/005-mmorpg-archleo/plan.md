# Piano tecnico — MMORPG urbano su Archleo

**Ramo** `docs/mmorpg-technical-plan` | **Data** 2027-01-02 | **Specifica** [spec.md](spec.md), approvata dall'autore

**Stato** Approvato dall’autore il 02/01/2027, incluso l’aggiornamento PvP e la correzione dei gate individuata da `speckit-analyze`. [Task esecutivi](tasks.md).

## Architettura

```mermaid
flowchart LR
  C1[Browser giocatore 1] -->|HTTPS e WebSocket| S[Server di gioco autorevole]
  C2[Browser giocatore 2] -->|HTTPS e WebSocket| S
  S --> W[Simulazione e stato del mondo]
  W --> D[(PostgreSQL)]
  S --> L[Log e metriche]
  B[Backup] --> D
  A[Dati mappa e collider versionati] --> W
  A --> C1
  A --> C2
```

Il server mantiene la verità su movimento, interazioni, possesso e progressi; al browser restano rendering, input, interpolazione e previsione locale. Il primo obiettivo è una piccola zona percorribile della città attuale, con due giocatori reali. Server e database privati su Archleo, stack equivalente sul Mac. Nessun servizio pubblico nuovo.

## Contesto tecnico

- **Linguaggio** JavaScript ESM, Node.js LTS (target 24, versione precisa da fissare nel lock e nell'immagine dopo la verifica di compatibilità), browser Three.js attuale.
- **Dipendenze** WebSocket lato browser nativo, server `ws`, PostgreSQL con driver `pg`, Rapier locale già presente in `vendor/rapier.mjs` ove compatibile. Dipendenze backend installate in fase di build da lockfile, licenze attribuite. Nessuna risorsa remota aggiunta al gioco libero.
- **Storage** PostgreSQL per account, personaggi, inventario, operazioni idempotenti e backup. Stato fisico vivo in memoria, snapshot di zona per rientri durante la sessione. Da P3, salute, morte e respawn del personaggio persistono con operazioni idempotenti. Persistenza cross-restart del danno rinviata.
- **Ambiente** Linux Archleo, Docker Compose con servizi separati; macOS locale equivalente. Sito statico esistente e pubblicazione GitHub Pages disaccoppiati dal server di gioco.
- **Prestazioni** simulazione iniziale a 20 Hz per locomozione/stato, snapshot 10–20 Hz configurabili; fisica rigida con sottopassi esistenti a 60/120 Hz quando integrata. Budget tick iniziale 50 ms, p95 propagazione 250 ms con RTT registrato; obiettivo client entro 10% del riferimento.
- **Scala** un singolo processo mondo e un database per ambiente. Test a 2, 8, 16 utenti, con percorso successivo verso 32, 64 e 100 contemporanei. Niente sharding fino a riscontro di saturazione. [Analisi di scalabilità e deploy esterno](scalability.md) contiene scelte, stime, soglie, percorso multi-processo e migrazione.
- **Test** Node e browser Playwright, test di integrazione con PostgreSQL, suite attuale `node test/run.mjs`, `node test/piani.mjs`, test di danno specifici; prove da due dispositivi veri via VPN.

## Fasi tecniche e gate

| Fase privata | Attività | Gate per proseguire |
|---|---|---|
| 0 — Fondamenta | Inventario read-only di CPU/RAM/disco/porte e architettura Archleo; immagini riproducibili, DB isolato, manifesto fixture di test, healthcheck, backup/ripristino, CI, accesso VPN, test locale | Compose locale e CI verdi, rollback verificato, servizi esistenti raggiungibili, porta privata verificata. |
| 1 — Due giocatori | Manifesto mondo e versione, zona limitata, estrazione locomozione da controlli/UI, input validati, avatar remoti, chat, disconnessione | 15 minuti di partita da due dispositivi, p95 e log misurati, SC-001/002/006. |
| 2 — Persistenza | Account di prova su invito, sessioni revocabili, personaggio, inventario/saldo, transazioni e backup | SC-003; test modifica arbitraria, identità incrociata e riavvio. |
| 3 — Fisica condivisa | Veicoli: possesso e comando; danni: ID stabili, commit autorevole e snapshot; oggetti: fisica headless e collisioni per piano; PvP: colpi, salute, morte e respawn autorevoli | SC-004/008; test simultanei, riconnessione, passaggio di zona, scala, portici e combattimento tra giocatori. |
| 4 — Scala e integrazione | Interesse spaziale, misura a 8 e 16, regressioni client, rifinitura del comportamento; valutazione estrazione del mondo e personalizzazione | SC-005/007, report capacità effettiva e prossima specifica. |

Ogni fase ha una PR piccola verso develop e prova privata su staging. La distribuzione della 0.5.0 e delle release successive segue i gate correnti; nessuna milestone privata viene automaticamente promossa a produzione. Il piano delle release dalla 0.5.0 alla 1.0.0 include obiettivi privati non bloccanti collegati ai task e ai relativi checkpoint, come indicato nella tabella di `tasks.md` e nei JSON `piani/release/`. Se una milestone è ancora aperta quando si prepara una release, va spostata prima della preparazione. La Storia è rimandata oltre 1.0.0; la si ripensa con una nuova specifica approvata dall’autore prima di riprendere i lavori narrativi. Restano disponibili le meccaniche riutilizzabili e il gioco libero. La capacità futura di 100 contemporanei sarà validata con i gradini 32/64/100 definiti in `scalability.md`, su Archleo finché sicuro e poi su host esterno autorizzato: non è un gate della prima versione privata.

## Integrazione con il motore

1. `main.js` costruisce un solo `ctx` con renderer, `Geo`, `Movers`, `Bus` e `player`. Introdurre un contratto di mondo e un adapter online separato con entry point esplicito, senza aggiungere una richiesta di rete al percorso offline.
2. `layers/controls.js` e i moduli richiamati diventano sorgente di input; estrarre il passo locomozione e le query di collisione condivise, con la stessa convenzione x est, z sud, y locale e altezza nelle query. Server aggiorna e valida; client prevede e riconcilia usando ack input, rendendo i personaggi remoti con `lib/people-view.js`, `lib/people-avatars.js` e `lib/people-pose.js`.
3. `lib/geo.js`, `lib/tiles.js`, `lib/shared.js`, `layers/stream.js`, dati `data/t/` e `data/city.json` servono da base. Il manifesto include hash dei dati e dei collider. Per architetture curate e portici si verifica la parità tramite un artefatto collisioni generato dalla stessa fonte geometrica. Vietato duplicare regole per mappa o per client/server.
4. `lib/physics.js`, `lib/vehicle-world.js`, `layers/physics.js` e `lib/indoor.js` richiedono un passaggio progressivo: eliminare dipendenze da scena/camera e da giocatore unico nei componenti di simulazione, usando adapter di rendering solo lato client. Il server può avere più zone attive contemporaneamente. I test `test/vehicle-handling.mjs` e `test/breach-support.mjs` già avviano Rapier in Node; riutilizzare il loro caricamento e misurarlo. Prima veicolo, poi oggetti, danni e piani; nessuna promessa di simulazione headless completa al primo gate.
5. `lib/breach-store.js` possiede il registro dei danni e ID di superficie; `lib/breach-hit.js` offre query, trace e commit. Estrarre DTO e serializzazione senza spostare la geometria renderizzata nel server. Server convalida hit/energia, ordina commit; client applica il risultato, ricostruisce collisioni e geometria dagli stessi dati, senza invocare un secondo danno. Nuove superfici e oggetti hanno ID stabili nel manifesto, mai ID della mesh runtime.
6. PvP sempre attivo nell’area online abilitata da P3. Estrarre regole di convalida condivise da `lib/people-health.js`, `layers/weapons.js`, `lib/weapon-*.js` e `layers/fire.js`, con adattamento delle unità di salute. Stato online da 0 a 100, ordine server di colpi (raggio, linea di vista, munizioni, cooldown, livello e possesso verificati), transizioni vivo → morto → vivo, death ID e operazioni idempotenti. Il server conferma le modifiche durature dopo il commit; una riconnessione non guarisce né duplica un personaggio. Respawn con input esplicito, salute ripristinata e posizione sicura, saldo e inventario identici. `layers/controls.js` e `main.js` continuano applicare i menu locali senza sospendere tick/rete/aggiornamenti online o dare immunità; offline resta la regola di pausa esistente.
7. `lib/game-mode.js`, `lib/mission-save.js` e `lib/autosave.js` mantengono il singleplayer. L'adapter online legge e scrive lo stato al server. Interazioni offline e online sono selezionate dal modo di gioco, senza conversioni automatiche dei salvataggi esistenti.

## Infrastruttura proposta

- Prima di aggiungere file backend, limitare l’archivio statico di `tools/prove/pubblica.sh` oggi basato su tutto il commit: allowlist degli asset/client o regola di esclusione verificata. Mai configurazioni, log o segreti sotto `www`.
- Nuovo progetto Compose `mmorpg-dev` in una cartella dedicata dell'utente su Archleo, con server e DB, rete interna per database, volume separato, nomi disgiunti da `bologna-prove` e da Jellyfin. Locale e staging hanno Compose project name, immagini, volumi e credenziali propri.
- Il server espone una sola porta fissata sull'indirizzo Tailscale di Archleo (loopback su Mac). Verificare effettivo binding e ACL da VPN e da fuori. Servire client e API dalla stessa origine privata con TLS prima di usare account persistenti; provisioning del certificato e DNS nella fase 0. Nessuna modifica al proxy esistente senza conferma specifica e verifica `nginx -t`.
- Immagini immutabili legate a commit, hash di mondo e protocollo; deploy su Archleo dopo build e test CI verdi, healthcheck e smoke test. La fase di infrastruttura usa un manifesto fixture verificabile che espone solo health/auth, senza autorizzare partite prima del manifesto collisioni reale. Rollback dell'immagine precedente con compatibilità DB dichiarata; migrazioni additive, backup prima delle migrazioni, ripristino in DB separato.
- Credenziali da file esclusi da git e con permessi limitati; DB senza porte host, processi non root, limiti CPU/RAM e rotazione log determinati dopo inventario, nessun accesso al socket Docker dall'app. Log di salute, lag del tick, query lente, latenza rete, utenti e dimensione snapshot, senza token o password.
- Backup giornaliero e prima di migrazioni, copia separata dal volume DB (preferibilmente anche sul Mac), ripristino verificato. Il server di prova riparte da solo a reboot; verifica che servizi esistenti restino disponibili. Opera via comandi Compose espliciti del solo progetto MMORPG.

## Struttura prevista

```text
server/                    # nuovo servizio Node ESM, package e lock propri
  src/                     # bootstrap, sessioni, rete, mondo, storage
  migrations/              # schema e migrazioni reversibili/compatibili
  test/                    # test server e integrazione
shared/                    # protocollo, DTO, regole pure estratte dal motore
lib/online/                # client rete, applicazione snapshot, riconciliazione
layers/                    # integrazione avatar/controlli/entità esistenti
tools/multiplayer/        # compose, comando deploy, backup e ripristino
specs/005-mmorpg-archleo/ # spec, plan, research, scalability, data-model, contracts, quickstart
```

Percorsi nuovi proposti. Riutilizzare i moduli esistenti quando compatibili, evitando di spostare tutto il motore in una sola PR.

## Verifica della costituzione

- I/II: stessa fonte collisione/visuale e registro danni; piani e quote nei test, nessuna eccezione permanente per luoghi curati.
- III/IV: budget dichiarati, prove reali, telemetria e regressioni esistenti; nessuna variazione automatica delle impostazioni grafiche.
- V: gate indipendenti e compatibilità di protocollo/schema; migrazioni additive e rollback.
- VI/IX: specifica e piano approvati; suddivisione e ruoli definiti in `tasks.md`. Claude per estrazione simulazione e integrazione complessa, GPT/Codex per revisione e contratti, DeepSeek/OpenCode per task circoscritti con prove.
- VII/X/XIV: backend privato autorizzato; librerie incluse nell'immagine, fonti/licenze documentate, asset esistenti di autori umani, salvataggi offline leggibili.
- XI–XIII: interpolazione avatar, interruzione rete con riconnessione, avvio offline indipendente e layer opzionale.

Verifica prima e dopo progettazione: conforme come piano incrementale. La verifica della compatibilità headless e della parità collisioni è un gate implementativo, non un risultato già dimostrato.
