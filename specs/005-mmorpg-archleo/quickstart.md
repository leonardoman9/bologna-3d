# Validazione del piano

Questi comandi sono interfacce previste per l'implementazione, non ancora disponibili. La fase 0 dovrà renderli eseguibili e documentarli nel README.

## 1. Mac e infrastruttura

- Verificare Docker Compose, Node LTS, disponibilità porte e spazio; predisporre `.env` locale da un modello privo di segreti.
- `docker compose -f tools/multiplayer/compose.yml -p mmorpg-local up -d --build`.
- `docker compose -f tools/multiplayer/compose.yml -p mmorpg-local ps` e GET `http://127.0.0.1:<porta>/health/ready`: 200 dopo migrazione, dati e manifesto caricati.
- Aprire due contesti Chromium distinti, accedere con due inviti, muoversi e usare chat per 15 minuti. Controllare telemetria di rete e console.
- Arrestare solo il progetto `mmorpg-local`, riavviarlo e verificare progressi. Ripristinare il dump in una terza istanza isolata e confrontare revisioni e inventari.

## 2. Archleo

- Inventario in sola lettura di architettura CPU, RAM, disco, binding Tailscale, Docker e carico servizi esistenti. Scegliere limiti e porta dedicata, verificare certificato e DNS privato.
- Distribuire la stessa immagine identificata dal commit e i dati con hash corrispondente; inizializzare progetto DB separato. Avviare la candidata e controllare `/health/ready`; accedere da due computer VPN. Verificare indisponibilità da rete esterna e assenza di porta DB sull'host.
- Verificare Jellyfin, Pi-hole, proxy e copie statiche prima e dopo avvio/arresto della sola istanza; non riavviare servizi condivisi. Simulare una candidata incompatibile e mantenere la versione precedente. Test di ripristino in istanza separata e verifica dopo reboot in finestra concordata.

## 3. Prove fase per fase

- P1: input, animazione remota, chat, disconnessione e rifiuto protocollo incompatibile.
- P2: progressi confermati, doppio invio, due account, salvataggio, ripristino e revoca sessione.
- P3: conducente unico, urti simultanei, stesso stato di danno e collisioni su entrambi, uscita/rientro zona, scale e portici; riuso dei test del danno esistenti. PvP con colpo valido anche mentre il bersaglio usa il menu, colpo su piano diverso rifiutato, morte e respawn sicuro, tentativo ripetuto e riconnessione senza perdita/duplicazione di inventario o saldo.
- P4: carico da 2, 8, 16 client (simulati per la maggior parte, almeno due browser reali), prove concentrate/distribuite, latenza p95, RTT, tick p95/p99, CPU, RSS, traffico, fps. Conservare risultati e confronto con la stessa scena offline.
- Regressione su stage: `node test/piani.mjs`, `node test/run.mjs`, test specifici del sistema modificato e `node tools/release-plan.mjs check`. Verificare immagini e console. La prova completa sul Mac resta obbligatoria prima di consegnare codice.
