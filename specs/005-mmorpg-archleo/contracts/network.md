# Contratto di rete v1 (proposto)

Stessa origine privata per client, HTTP e WebSocket. Nel Mac è accettabile HTTP su loopback per la fase tecnica, su Archleo usare HTTPS/WSS con certificato verificato per le credenziali. Il client offline non contatta questi endpoint. Autenticazione via cookie di sessione sicuro, handshake con validazione Origin e account. Le operazioni mutative HTTP verificano Origin/CSRF. Nessun token nella query string.

## HTTP

| Metodo e percorso | Input | Risultato |
|---|---|---|
| `GET /health/live` | origine privata | 200 processo vivo, payload minimo |
| `GET /health/ready` | origine privata | 200 solo con DB e manifesto pronti, altrimenti 503 |
| `POST /api/v1/redeem` | invito, nome, password | 201, account e sessione; 400/409 invito o nome non valido |
| `POST /api/v1/login` | nome, password | 200 e cookie, 401 credenziali errate, 429 limite |
| `POST /api/v1/logout` | sessione | 204, revoca e chiusura socket |
| `GET /api/v1/me` | sessione | stato account/personaggio autorizzato, 401 se assente |
| `GET /api/v1/world` | sessione | manifest world id, hash dati/collisioni, protocollo, versione build |
| `GET /ws/v1` (upgrade) | cookie e Origin | socket autenticato, 401/403 in caso di rifiuto |

L'admin crea/rimuove inviti e utenti su CLI del servizio, accessibile solo localmente. Limiti iniziali proposti 10 KiB per richiesta JSON ordinaria; eccezioni snapshot server documentate e dimensione massima misurata.

## Messaggi WebSocket

Ogni messaggio è un oggetto JSON con `type`, `v` (protocollo), `payload`; i messaggi client hanno `seq` monotona per connessione, quelli server `epoch`, `tick`. Gli errori portano `code`, `message` e riferimento `seq`/`actionId` quando applicabile. Tutti i campi numerici sono finiti, limiti e tipi verificati.

| Direzione | Tipo | Payload essenziale |
|---|---|---|
| C→S | `hello` | world hash, build, protocollo, eventuale ultima revisione nota |
| S→C | `welcome` | assegnazione personaggio, epoch, tick, stato iniziale, frequenze |
| C→S | `input` | seq, assi [-1,1], yaw, comandi consentiti, nessuna posizione definitiva |
| S→C | `snapshot` | ack input, tick, personaggi/entità visibili e stato proprio |
| S→C | `zone.snapshot` | tileId, revision, entità, stato danni e quote |
| S→C | `zone.delta` | tileId, fromRevision, toRevision, cambiamenti con ID stabili |
| C→S | `zone.resync` | tileId, revisione nota |
| C→S | `chat.send` | actionId, testo massimo 256 caratteri, nessun mittente fornito |
| S→C | `chat.message` | messageId, displayName assegnato server, testo, tick |
| C→S | `action` | actionId, tipo consentito, eventuale target/aim; server ricostruisce hit/energia/possesso |
| S→C | `action.result` | actionId, accepted, code, revisione o esito confermato |
| S→C | `progress` | revisione, saldo, delta inventario confermato |
| C→S | `action` con tipo `attack` (P3) | actionId, input mira/arma o gesto; bersaglio, energia, munizioni, cooldown e quote validati sul server |
| S→C | `combat.state` (P3) | characterId, revision, health 0–100, lifeState `alive`/`dead`, deathId se morto, tick ed esito del colpo |
| C→S | `action` con tipo `respawn` (P3) | actionId, deathId corrente, senza posizione o salute fornite dal client |
| S→C | `error` | codice e contesto |

Previsione locale input; interpolazione remota da buffer di snapshot iniziale 100 ms da misurare. Il server ack l'ultima sequenza elaborata. Delta di una zona si applica solo se `fromRevision` coincide; altrimenti resync. Un cambio epoch invalida snapshot vecchi. Azioni persistenti vengono ritentate con lo stesso actionId fino a esito, senza doppio commit; azioni di movimento scadono e non alterano il passato.

Limiti iniziali: input 30/s per connessione, chat 2/s con breve burst, azioni discrezionali 10/s, limiti di dimensione e coda per socket. Taratura dopo misure. Rifiuto e metriche su superamento, chiusura per abuso continuato. Heartbeat e scadenza occupazione a timeout configurato (proposta 10 s); riconnessione con snapshot completo e nessuna nuova autenticazione finché la sessione è valida. Backpressure: saltare snapshot sostituibili, mai scartare silenziosamente eventi duraturi; resync/chiusura se coda supera il limite.

In P3 lo stato `combat.state` è incluso anche negli snapshot e nella riconnessione. Il server convalida l’esecuzione di colpi tra giocatori, dispone la morte una sola volta e respinge un respawn per un deathId non corrente. L’operazione respawn confermata sceglie un punto sicuro non occupato, riporta salute a 100 e non cambia saldo/inventario. I menu e il telefono restano locali: l’input può essere inattivo, ma rete, tick e aggiornamenti ricevuti continuano e il personaggio vive nello stato autorevole. Il client non può dichiararsi invulnerabile.
