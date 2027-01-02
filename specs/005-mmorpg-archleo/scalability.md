# Scelta dello stack, crescita fino a 100 giocatori e migrazione su server esterni

**Obiettivo di lungo periodo** — 100 giocatori contemporanei nello stesso mondo, da verificare con carico realistico. Le fasi private da 2, 8 e 16 utenti rimangono i primi traguardi. L'hardware di Archleo non è ancora stato misurato e la capacità reale dipenderà dalla fisica, dalla densità e dal comportamento dei giocatori.

## Perché queste tecnologie

| Scelta | Perché adesso | Come evolve con il gioco |
|---|---|---|
| JavaScript ESM + Node.js LTS | Il client, `Geo`, il registro danni e le regole del gameplay sono già JavaScript. Possiamo condividere codice e test, evitando la doppia implementazione delle collisioni. | Node gestisce connessioni e I/O asincrono. La fisica/calcolo CPU-intensivo si separa in worker/processi se il tick satura; l'interfaccia del simulatore permette anche una futura implementazione nativa per i soli punti misurati. |
| WebSocket (`ws` sul server) | Disponibile nel browser, bidirezionale, funziona via HTTPS/reverse proxy, semplice da ispezionare e da testare. | JSON versionato per prototipo, poi delta, batching e formato binario compatto se profili mostrano traffico/serializzazione elevati. Coda bounded e snapshot sostituibili; WebTransport valutabile più avanti se serve datagramma, dopo compatibilità browser e analisi. |
| Rapier esistente, server autorevole | La fisica rigida ha già test Node; riuso di passi e collisioni del motore. Input convalidati dal server e predizione client per risposta rapida. | Separare simulazione da rendering e gestire zone attive; mantenere sottopassi per corpi attivi. Precalcolo collider statici, sonno corpi, interesse e budget misurati. Dipendenze runtime e mesh Three non entrano nella rete. |
| PostgreSQL | Integrità di account, inventario, possesso e valuta tramite transazioni e vincoli; schema versionato e restore verificabile. SQLite sarebbe più leggero ma il DB centrale permette già accesso concorrente e host distinti in futuro. | DB container locale/Archleo, stesso schema e driver su server remoto o PostgreSQL gestito. Pool limitato, indici, query misurate; database separato dal processo simulazione. Replica/alta disponibilità solo se i requisiti operativi lo richiedono. |
| Docker Compose, immagini OCI e configurazione per ambiente | Mac e Archleo usano gli stessi servizi riproducibili; isolamento da Jellyfin, dati e segreti separati dal codice. | Identiche immagini su un VPS/dedicato Linux, con override di DNS, TLS, risorse, volumi e DB. Build multiarch ARM64/AMD64 se richiesto. Con più host, l'orchestrazione può cambiare senza riscrivere il motore. |
| Tailscale, endpoint privato | Permette test su Archleo senza aprire il servizio a Internet. VPN e account sono due controlli distinti. | In futuro sito pubblico con HTTPS/WSS, gateway e regole firewall dedicate. Tailscale rimane utile per amministrazione privata, manutenzione e backup. |
| Monolite modulare iniziale | Un solo mondo autorevole riduce corse, inconsistenze e difficoltà di debug. Moduli di rete, simulazione e persistenza hanno confini espliciti. | Si può separare rete/login, simulazione, DB e strumenti operativi in processi quando i dati lo giustificano. Redis/broker solo se emerge necessità di sessioni distribuite, messaggi fra processi o coordinamento. |
| Dati mondo versionati e asset statici | Il server conosce colliders e ID stabili, il browser carica geometrie/texture localmente; stesso hash garantisce compatibilità. | Asset pesanti su origine statica o CDN di proprietà/autorizzata soltanto se approvato il cambio di distribuzione. Il traffico delle texture è separato dagli snapshot del gioco. Una città originale entra usando lo stesso formato di mondo, senza cambiare il protocollo. |

I/O asincrono non rende automaticamente veloci i calcoli della fisica: il loop di Node deve restare corto e il costo delle simulazioni deve essere misurato. Il WebSocket classico richiede gestione applicativa della coda quando la produzione dei messaggi supera la capacità del client. Riferimenti ufficiali: [Node.js, event loop e worker](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop), [MDN, WebSocket](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API), [PostgreSQL, transazioni](https://www.postgresql.org/docs/current/tutorial-transactions.html), [Docker Compose in produzione](https://docs.docker.com/compose/how-tos/production/).

## Quanto costa il multiplayer

Il traffico dipende dalle entità visibili, non soltanto dal numero di utenti. Il sistema di interesse spaziale riusa la divisione in settori da 500 m del motore per identificare chi riceve un aggiornamento, con sotto-celle e margine ai confini dove necessario. Le modifiche strutturali sono eventi revisionati; le geometrie statiche sono caricate dal manifesto; non si inviano mesh per ogni frame.

Stima illustrativa della sola uscita di snapshot movimento, prima di compressione, senza costi di TLS/HTTP, chat, auto, pedoni, danni o ricaricamento iniziale. Ipotesi: 100 byte medi per entità aggiornata e 60 byte di overhead applicativo per pacchetto, 10 snapshot/s. In pratica si misurerà la dimensione JSON e l'eventuale codifica binaria.

| Scenario | Uscita stimata del server |
|---|---:|
| 100 utenti, 20 avatar rilevanti a testa | 100 × 10 × (20 × 100 + 60) = 2,06 MB/s (16,5 Mbit/s) |
| 100 utenti tutti nello stesso luogo, 99 avatar rilevanti | 100 × 10 × (99 × 100 + 60) = 9,96 MB/s (79,7 Mbit/s) |
| 100 utenti concentrati, 20 snapshot/s | 19,92 MB/s (159,4 Mbit/s) |

Il server deve inoltre simulare collisioni, veicoli, pedoni rilevanti, detriti attivi e distruzione. L'area d'interesse riduce la rete e la simulazione distante; non elimina il costo del gruppo concentrato. Nel client le entità remote richiedono animazioni e LOD: testare anche la resa grafica con la folla. Se si salvasse una posizione ogni 10 secondi, 100 giocatori genererebbero circa 10 checkpoint al secondo oltre alle transazioni reali di inventario/economia. Il movimento per tick rimane in RAM.

## Roadmap tecnica di capacità (privata, poi estendibile)

| Gradino | Carico | Gate e interventi |
|---|---|---|
| A | 2 reali | Connessione stabile, predizione, correttezza, salute del server. |
| B | 8–16 | Carico misto, profilo CPU, heap/RSS, rete, tick; entità rilevanti per area, prove di veicoli/distruzione. |
| C | 32–64 | Test da 30 minuti con giocatori distribuiti e concentrati, azioni concorrenti, riconnessioni. Se CPU satura, profilare per sistema, spostare lavoro fuori dal loop e ridurre serializzazione/copie. |
| D | 100 | Test da 60 minuti in due scenari (distribuiti e tutti nella stessa area), incluse guida, scoppi, chat, ingressi/uscite e checkpoint. Verificare anche più browser reali e misurare il comportamento grafico. |

Target proposti C/D su host da caratterizzare: tick a 20 Hz (50 ms), p95 del tempo di elaborazione entro 35 ms e p99 entro 50 ms, niente crescita continua della memoria o della coda, almeno 25% di margine CPU/RAM sul carico stabile, p95 propagazione entro 250 ms con RTT annotato e nessuna perdita di operazioni confermate. La prova su Archleo può fermarsi prima se l'host non dispone del margine; il test a 100 viene ripetuto su una macchina esterna caratterizzata. Nessuna promessa di capacità prima del benchmark.

## Come distribuire il lavoro su più core/host

1. **Prima verticale.** Un'istanza del mondo in un processo. Database separato. Profili per tick e zona. Migrare su CPU più veloce o host dedicato se necessario: è l'intervento più semplice da verificare.
2. **Separare rete e simulazione.** Un gateway con WebSocket e autenticazione può mantenere socket e inoltrare input al processo autorevole; le simulazioni indipendenti possono usare core separati. Catena di messaggi limitata, ordinata e misurata. Le query DB non bloccano il tick. Si replica un gateway solo dopo avere sessioni e routing coerenti.
3. **Partizionare spazialmente quando serve.** Un unico proprietario autorevole per ogni zona/entità, identificatori stabili, un tick di trasferimento e revisione univoca quando si attraversa un confine. Zone adiacenti scambiano stato rilevante e collisioni di bordo. Prima provare un processo per gruppo di zone sullo stesso host, poi distribuire su host diversi. Un veicolo attraversa il confine una sola volta e non ha mai due proprietari; danni transfrontalieri e interazioni vengono instradati al proprietario. Stato persistente personale resta in DB. Un broker/servizio di coordinamento è giustificato solo qui se il trasporto diretto non basta.
4. **Gestire concentrazioni.** Se cento persone sono nella stessa piazza, il proprietario della piazza continua a sostenere la maggior parte del lavoro. Ottimizzare colliders, frequenze distanti, code e rappresentazione; convalidare l'eventuale suddivisione fisica nello stesso spazio. Se il limite resta, prevedere attesa/capacità dichiarata o istanze per attività, con decisione dell'autore sul game design. Il load balancing HTTP non distribuisce automaticamente la fisica di una stessa sessione.

Regola fondamentale: nessuna doppia simulazione autorevole della stessa entità. Le interfacce di snapshot, comandi, persistenza e manifesto devono essere indipendenti dalla collocazione del processo, così il passaggio da un host ai più host non cambia i contratti del browser.

## Trasferimento su VPS/server dedicato

```mermaid
flowchart LR
  P[Giocatori] --> G[HTTPS/WSS gateway]
  P --> A[Origine statica degli asset]
  G --> S[Simulazione autorevole]
  S --> D[(PostgreSQL privato)]
  S --> M[Metriche e log]
  D --> B[Backup separati]
  O[Amministrazione via VPN] --> S
```

- Archleo continuerà a essere sviluppo privato. Una futura macchina esterna usa le stesse immagini OCI versionate, manifeste mondo/collider, migrazioni e contratti. Configurazioni di ambiente contengono URL, dimensioni pool, tick, limiti, DB e percorsi backup; nessun hostname Archleo nel codice.
- Primo deploy esterno consigliato quando autorizzato: singolo VPS o server dedicato Linux con CPU/RAM e banda scelte dai benchmark, Compose, dominio TLS e ingresso HTTPS/WSS, DB non esposto. Storage durevole con spazio per backup, monitoraggio latenza e capacità. Il costo mensile si stima da risorse effettive e trasferimento, scegliendo regione vicina ai giocatori.
- Migrazione dei dati (solo account/ambienti che l'autore decide di trasferire): blocco temporaneo delle scritture, dump PostgreSQL consistente, restore su destinazione, verifica schema e conteggi/inventari, avvio candidata con hash mondo compatibile, smoke test, cambio endpoint, osservazione. Conservare una copia precedente recuperabile; nessun doppio server scrivente sullo stesso mondo durante il passaggio.
- Dopo autorizzazione di una vera produzione si aggiungono protezione da abuso/DoS, registrazione e recupero account, moderazione chat, monitoraggio con alert, policy dati e backup esterno, obiettivi di disponibilità e disaster recovery. Se servono più istanze, gateway con routing per mondo/zona, DB gestito o su host dedicato e orchestrazione valutata sui dati. Kubernetes non è necessario come primo passo; diventa un'opzione operativa quando più host/servizi e aggiornamenti coordinati lo rendono utile.

Nessun fornitore esterno o macchina a pagamento è stato scelto. La decisione avviene sulla base del profilo reale di Archleo e dei test a 16/32/64/100.
