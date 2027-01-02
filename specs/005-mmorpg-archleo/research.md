# Ricerca tecnica e decisioni

## Server autorevole e rete

**Decisione:** un processo Node ESM, WebSocket bidirezionale, JSON versionato all'inizio. Frequenze e dimensioni limitate; test prima di eventuale codifica binaria. Server riceve input, non trasformazioni definitive o denaro dal client.

**Motivo:** riuso della lingua e delle regole del motore browser, debugging semplice, compatibilità web. Il WebSocket trasporta messaggi ordinati, ma ritardi, disconnessioni e retry applicativi richiedono sequenze, ack e snapshot.

**Alternative:** WebRTC peer-to-peer lascia autorità e persistenza fragili; server in Rust/Go richiede porting delle regole; framework completo di networking introduce vincoli da valutare dopo il prototipo. Un server headless browser può essere una prova transitoria di parità, ma non è l'architettura finale.

## Simulazione e mondo

**Decisione:** estrazione progressiva della simulazione pura dal codice esistente. `main.js` contiene renderer, camera e `ctx.player` singolo; `lib/physics.js` usa Rapier con colliders vicino ai corpi attivi, `lib/vehicle-world.js` ha passo 1/120 s; il runtime è accoppiato anche a query di `Geo`, `ctx.movers` e alla scena. Per P1 usare una zona con dati collisione verificati e avatar; P3 estrae progressivamente fisica e danni. Test comparativi browser/Node prima di ogni sostituzione.

**Motivo:** Rapier non risolve automaticamente l'autorità dei sistemi di gameplay. `lib/breach-store.js` ha ID di superficie canonici, commit ed eventi, ma include riferimenti di geometria e contesto. Separare i dati replicabili dalle risorse runtime e conservare la regola comune. Il mondo distribuisce manifesti revisionati e collider provenienti dalla stessa fonte; le zone attive dipendono dai giocatori, non da una camera.

**Alternative:** replicare mesh intere costa banda e perde la corrispondenza tra collisione e gioco; applicare danni arbitrari ricevuti dai client introduce divergenze. Un refactor completo iniziale ritarda la prima partita e amplia il rischio. I test `test/vehicle-handling.mjs`, `test/breach-support.mjs` e `test/debris-v3.mjs` già avviano Rapier in Node con il vendor e gli hook di import; verificare questa strada prima di introdurre un loader diverso.

## Persistenza

**Decisione:** PostgreSQL separato per ambiente, migrazioni versionate, vincoli e transazioni; account locali su invito e sessione revocabile. Snapshot fisici per zona in memoria; persistenza dei progressi confermati su DB. Password hash con scrypt di Node e sale casuale, token opaco ad alta entropia conservato come hash, cookie HttpOnly/SameSite/Secure su HTTPS. Nessun dato account nel browser statico.

**Motivo:** vincoli univoci e transazioni consentono concorrenza per inventario, possesso e saldo. Il ripristino è indipendente dal codice client. L'autorizzazione VPN limita raggiungibilità, gli account distinguono utenti e progressi.

**Alternative:** localStorage non è autorevole; SQLite può bastare al prototipo ma il requisito di più giocatori e aggiornamento isolato favorisce già un DB centrale; servizi gestiti esterni incompatibili con il perimetro privato. Redis o broker non necessari nella prima fase.

## Archleo

**Decisione:** servizio Compose privato separato da `tools/prove/docker-compose.yml`, che oggi serve file statici tramite rete `jellyfin_proxy`; non estendere il timer `bologna-develop.timer` per il DB. Stesso stack locale e remoto con configurazioni e credenziali distinte. Endpoint separato sulla VPN, TLS per account, aggiornamento accoppiato a protocollo e dati, backup ripristinabile.

**Motivo:** la copia statica non simula il mondo; aggiornamento del client senza compatibilità server può invalidare la partita. I container separati, il binding privato e i limiti risorse evitano conflitti con i servizi esistenti.

**Alternative:** riusare container/proxy condivisi subito aumenta il raggio di guasto; cloud pubblico non richiesto; PC personale come host principale interromperebbe le sessioni allo spegnimento del Mac. Lo script `tools/prove/pubblica.sh` archivia tutto il commit, quindi introdurre una allowlist di contenuti statici prima di aggiungere il backend (mantenendo i test offline). Risorse reali di Archleo non ancora misurate: inventario read-only, carico di base e porte sono attività obbligatorie prima del deploy, con limiti iniziali basati sui dati rilevati. Nessuna capacità garantita oltre due utenti finché misurata.

## Crescita e portabilità

La motivazione di ogni scelta, il percorso da 2 a 100 giocatori, le stime di banda e i criteri per passare a host esterni sono in [scalability.md](scalability.md).

## Combattimento tra giocatori (chiarimenti dell’autore)

**Decisione** Il PvP è sempre attivo nella fase di fisica condivisa P3. Salute e stato vivo/morto sono autorevoli e persistenti; il respawn è validato e idempotente, conserva inventario e saldo. Il menu non sospende la sessione né protegge il giocatore.

**Motivo** Il combattimento condiviso richiede gli stessi controlli di quota, traiettoria, energia e autorità delle altre interazioni. Il server ordina gli eventi, l’adapter online converte lo stato di salute nella presentazione esistente preservando le regole del gioco libero. La registrazione di un’operazione durevole impedisce che una riconnessione guarisca o duplichi un personaggio. Le soglie numeriche e il flusso di prova sono in `data-model.md`, `contracts/network.md` e `tasks.md`.
