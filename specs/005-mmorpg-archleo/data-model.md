# Modello dati

Tutte le tabelle sono in un database per ambiente. Identificatori UUID generati dal server salvo le entità del manifesto del mondo. Timestamp UTC. Valori di denaro in interi (unità minima); coordinate in metri, y locale, yaw in radianti. Le revisioni sono interi monotoni per sessione/superficie; il server stabilisce l'ordine.

| Entità | Campi essenziali | Regole |
|---|---|---|
| `account` | id, nome univoco normalizzato, password_hash, created_at, disabled_at | Accesso su invito; disabilitazione revoca sessioni. |
| `invite` | id, token_hash univoco, expires_at, used_at | Consumo atomico, monouso. |
| `session` | token_hash univoco, account_id, expires_at, revoked_at | Token mai in chiaro su DB/log. Una sessione di gioco attiva per personaggio; riconnessione invalida il socket precedente. |
| `character` | id, account_id, world_id, revision, appearance JSON versionato, x/y/z, yaw, balance_minor | Un personaggio per account nella prima fase. Posizione sempre convalidata; saldo non negativo. |
| `character_combat` (da P3) | character_id, health, life_state, revision, death_id, updated_at | Salute finita in [0,100], vivo con salute positiva, morto con salute zero, death_id univoco per evento di morte. Un record per personaggio; riconnessione non rigenera salute. |
| `inventory_slot` | character_id, item_id, quantity | PK composta, quantità intera positiva, catalogo item autorevole. |
| `operation` | character_id, operation_id, action_type, request_hash, outcome, committed_at | Unicità composta; retry identico restituisce esito; payload diverso con ID uguale rifiutato. Aggiornamento economico e operazione nella stessa transazione. |
| `world_manifest` | world_id, revision_hash, data_hash, collision_hash, protocol_version | Artefatto immutabile associato al build; incompatibilità rifiutata. |
| `game_session` (memoria) | epoch, tick, world_revision, connections, zones | Epoch diverso a riavvio. Sequenza tick monotona. |
| `zone` (memoria) | tile_id, revision, entity_ids, damage_state | Snapshot per ingresso/riconnessione, stato mantenuto anche senza utenti attivi durante la sessione. |
| `entity` (memoria) | stable_id, type, zone_id, transform, velocity, owner/driver, revision | Trasformazioni finite e vincoli di tipo; un solo conducente, liberato alla scadenza/disconnessione. |
| `damage_surface` (memoria) | surface_id, revision, openings, grid/structural_state, level | Basato su ID stabili del mondo e registro comune. Revisioni ordinate, collisione e geometria ricavate dallo stesso stato. |
| `action_outcome` (memoria) | actor_id, action_id, tick, outcome | Deduplicazione finché valida l'epoch; finestra e rate limit bounded. Gli esiti persistenti vanno in `operation`. |

## Relazioni e transizioni

- Account → sessioni e personaggio; personaggio → inventario e operazioni. Un invito consumato genera al massimo un account in transazione.
- Invito `valido → consumato/scaduto`; sessione `attiva → revocata/scaduta`; connessione `handshake → attiva → disconnessa`; personaggio `libero → connesso → riconnessione/chiusura`.
- Veicolo `libero → occupato → libero`; claim atomico nel tick autorevole. La prenotazione scade su disconnessione secondo timeout dichiarato nel protocollo.
- Posizione/modalità di movimento persistite a checkpoint periodico e uscita quando possibile; solo checkpoint confermato è garantito. Inventario e saldo si confermano dopo il commit DB.
- In P3 il server ordina i colpi e conferma i cambiamenti di salute dopo commit. Un attacco valido ha actionId univoco per attore e applicazione idempotente al bersaglio. Transizione `vivo → morto → vivo` con death_id e nuova revisione; respawn validato e consumato una sola volta nella stessa transazione dell’operazione, salute a 100 e posizione sicura, nessuna modifica a saldo o inventario. Retry identico restituisce l’esito; riconnessione ricostruisce lo stato confermato, compresa la morte.
- Cambiamenti fisici validi incrementano revisione. Snapshot sostituisce una zona solo a revisione coerente, delta si applica al predecessore atteso; gap o epoch diverso richiedono snapshot.
- Migrazioni additive con incremento versione schema, backup e test restore. Nei salvataggi del browser non si scrivono record online. Il mondo delle sessioni non è ancora persistente tra riavvii.
