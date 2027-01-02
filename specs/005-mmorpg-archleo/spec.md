# Specifica — MMORPG urbano su Archleo

**Ramo** `005-mmorpg-archleo`
**Data** 2027-01-02
**Stato** Approvata dall’autore il 02/01/2027
**Richiesta** Pianificare con Spec Kit il passaggio a un MMORPG ospitato su Archleo, iniziando in un ambiente privato di sviluppo. Accantonare la modalità Storia fino a dopo la 1.0.0.

## Obiettivo e perimetro

Trasformare il gioco in un mondo urbano condiviso e persistente, sfruttando rendering, personaggi, fisica, veicoli, distruttibilità e streaming già esistenti. Il Mac serve allo sviluppo locale, Archleo ospita il server privato comune, accessibile dai computer autorizzati nella VPN. La città attuale permette di verificare il motore mentre si decide come costruire la città originale. La prima milestone è una partita tra due giocatori reali.

La progressione verso un MMORPG comprende identità e personaggi persistenti, interazioni fisiche condivise, personalizzazione, attività ed economia. Le ultime tre richiedono specifiche successive per il game design. Il gioco libero esistente resta utilizzabile durante la transizione. La modalità Storia e i suoi contenuti specifici sono rinviati oltre la 1.0.0. Nome, mappa definitiva, produzione pubblica, monetizzazione e numero finale di giocatori sono decisioni successive.

## Clarifications

### Session 2027-01-02

- Q: Nella prima versione con fisica condivisa, vuoi già consentire ai giocatori di ferirsi e uccidersi tra loro? → A: Sì, includiamo già combattimento e danni tra giocatori (PvP).
- Q: Quando un giocatore muore nel combattimento online, come deve tornare in gioco? → A: Respawn in un punto sicuro, mantenendo inventario e soldi.
- Q: Quando un giocatore apre il menu o il telefono mentre è online, deve poter continuare a essere colpito? → A: Sì, resta vulnerabile anche con i menu aperti. Il mondo condiviso continua.
- Q: Nel prototipo privato, il combattimento tra giocatori deve essere sempre possibile o attivabile solo con il consenso reciproco? → A: PvP sempre attivo nel mondo di prova.

## Scenari utente e prove indipendenti

### P1 — Ambiente privato e due giocatori

L'autore avvia una sessione locale sul Mac oppure accede ad Archleo via VPN. Due tester entrano nello stesso mondo, si vedono, si muovono e comunicano con chat testuale.

- Dati due client distinti nella VPN, quando entrambi entrano nella sessione, ciascuno vede posizione, orientamento, movimento e animazioni dell'altro aggiornarsi.
- Dato un messaggio inviato da un tester, l'altro lo riceve una sola volta con il mittente corretto.
- Dato un client incompatibile o non autorizzato, l'accesso viene rifiutato con un messaggio comprensibile.
- Dato Archleo con i servizi attuali attivi, quando si avvia, aggiorna o arresta il server di gioco, gli altri servizi continuano a funzionare. Fuori dalla VPN il multiplayer privato è irraggiungibile.

### P2 — Identità e progressi persistenti

Un tester entra con un account di prova individuale e ritrova il proprio personaggio dopo una disconnessione o un riavvio del server.

- Dopo un salvataggio confermato, posizione valida, inventario e saldo si ritrovano identici alla riconnessione e dopo il riavvio.
- Due account non possono modificare i rispettivi dati senza un'interazione autorizzata dal gioco.
- Un'azione ripetuta a causa della rete non accredita due volte lo stesso oggetto o importo.
- Un backup ripristinato in ambiente isolato restituisce i progressi salvati.

### P3 — Fisica e mondo condivisi

Due tester interagiscono con lo stesso veicolo e danneggiano lo stesso edificio. Possono inoltre combattere tra loro, ferirsi e uccidersi nel mondo privato. Osservano gli stessi risultati anche dopo un allontanamento e un ritorno nella zona.

- Due richieste simultanee di guida dello stesso veicolo assegnano un solo conducente.
- Un urto o uno sfondamento valido viene applicato una sola volta; geometria, collisioni e stato condiviso convergono su entrambi i client.
- Chi entra in una zona già danneggiata riceve lo stato attuale, inclusi i cambiamenti alle collisioni.
- La perdita temporanea della connessione libera i controlli del giocatore e consente di riallinearsi al ritorno.
- Un colpo PvP valido modifica una sola volta la salute del bersaglio, anche se il bersaglio usa il menu o il telefono. Il server determina l’esito e lo mostra a entrambi.
- Esaurita la salute, il personaggio muore e può riapparire su un punto sicuro con inventario e saldo identici a quelli precedenti la morte.

### P4 — Capacità e stabilità

L'autore esegue sessioni misurate da 2, 8 e 16 giocatori di prova, con interazioni concentrate e distribuite in più zone, per decidere la capacità della prossima fase.

- Le prove riportano latenza, frequenza di aggiornamento, CPU, memoria, traffico e fps client, hardware e condizioni di rete.
- Un carico oltre la capacità misurata viene limitato con un errore comprensibile, preservando la sessione attiva.
- Gli eventuali limiti emersi diventano requisiti misurabili delle milestone successive.

## Casi limite

- Perdita, duplicazione e arrivo fuori ordine dei messaggi; riconnessione durante un'azione o un cambio zona.
- Accessi paralleli allo stesso personaggio, account non autorizzato, dati client alterati, azioni impossibili.
- Riavvio inatteso, backup incompleto, aggiornamento incompatibile, rollback con dati persistenti.
- Danni simultanei, collisioni su più livelli, veicolo disconnesso mentre è occupato, giocatore che rientra in una zona modificata.
- Sessioni separate tra locale, develop e staging; indisponibilità del backend con gioco libero ancora avviabile.
- Colpi PvP simultanei, morte e riconnessione, richiesta ripetuta di respawn, punto di respawn occupato/pericoloso, menu aperto durante il combattimento.

## Requisiti funzionali

- **FR-001** L'autore può avviare e arrestare il multiplayer locale e quello privato su Archleo indipendentemente dagli altri servizi.
- **FR-002** Solo utenti autorizzati nella VPN accedono alla sessione privata; il server verifica identità e permessi. Nessuna registrazione pubblica nella prima fase.
- **FR-003** Il server mantiene lo stato condiviso autorevole e valida azioni, movimento, possesso e variazioni economiche. I client mostrano e interpolano lo stato ricevuto.
- **FR-004** I giocatori nella stessa area vedono azioni e animazioni remote; lo stato delle zone viene consegnato al loro ingresso e riallineato alla riconnessione.
- **FR-005** La chat testuale consegna messaggi attribuiti all'identità autenticata, con limiti di frequenza e lunghezza.
- **FR-006** Account, personaggio, inventario e saldo di prova sono persistenti, con salvataggi confermati e protezione contro duplicazioni. Una posizione non più valida viene recuperata su un punto sicuro.
- **FR-007** Veicoli, danni e oggetti fisici condivisi rispettano le stesse regole di collisione e distruttibilità del gioco esistente; gli eventi concorrenti hanno un ordine comune.
- **FR-008** Lo stato fisico modificato resta disponibile durante la sessione, anche quando una zona esce dalla vista. La conservazione del mondo fra riavvii sarà decisa successivamente; i progressi personali sono persistenti da P2.
- **FR-009** Locale, develop e staging hanno dati distinti; aggiornamenti, ripristini e backup sono documentati e verificabili. Segreti e dati personali restano fuori dal repository.
- **FR-010** Il gioco libero attuale continua a funzionare senza backend. I salvataggi locali e online sono distinti; nessun azzeramento o importazione automatica dei progressi esistenti.
- **FR-011** Il sistema rileva versioni incompatibili del client e mostra lo stato della connessione; limita richieste abusive e registra errori, carico e azioni rilevanti.
- **FR-012** Il mondo e le regole del motore restano separabili per supportare una futura città originale. La personalizzazione del personaggio dovrà essere rappresentabile nello stato persistente, con risorse compatibili con animazioni e licenze esistenti.
- **FR-013** Le milestone fino alla 1.0.0 si concentrano sul mondo giocabile e sulle meccaniche comuni; Prologo, missioni narrative, dialoghi e ambienti specifici della Storia restano post-1.0.
- **FR-014** Da P3 il PvP è sempre attivo nell’area online abilitata. Il server è autorevole per colpi, salute, morte e respawn. Aprire menu, telefono o altri pannelli non sospende la simulazione e non conferisce invulnerabilità. Dopo la morte il personaggio riappare su un punto sicuro con inventario e saldo conservati. Una richiesta ripetuta o una riconnessione durante morte/respawn non crea due personaggi né duplica o perde beni.

### Entità principali

- **Account** — identità, autorizzazioni e sessioni.
- **Personaggio** — identificatore, aspetto, posizione, inventario, saldo, salute e stato vivo/morto/respawn.
- **Sessione e zona** — versione del mondo, partecipanti, stato e aggiornamenti.
- **Entità condivisa** — veicolo, oggetto o superficie danneggiabile, identità stabile, stato e proprietà rilevanti.
- **Azione ed evento** — attore, identificatore, ordine, convalida ed esito.
- **Backup** — ambiente, versione e progressi confermati recuperabili.

## Criteri di successo

- **SC-001** Due browser su dispositivi distinti giocano per almeno 15 minuti via VPN, vedendosi e scambiandosi messaggi, senza errori non gestiti.
- **SC-002** In prova controllata con due giocatori, tempo di propagazione delle azioni remote p95 entro 250 ms, con RTT registrato; obiettivo da validare sul server reale.
- **SC-003** Tre cicli di riconnessione, un riavvio e un ripristino di backup conservano tutti i progressi confermati. Nessuna duplicazione nei test di azioni ripetute.
- **SC-004** Nei test di concorrenza su veicoli e danni, entrambi i client ottengono lo stesso stato e le stesse collisioni a convergenza; nessun evento applicato due volte.
- **SC-005** Prove da 2, 8 e 16 giocatori documentate con capacità effettiva; obiettivo iniziale due giocatori, capacità superiore da convalidare. La prova comparabile del client locale non perde oltre il 10% degli fps rispetto al riferimento senza multiplayer.
- **SC-006** Avvio, arresto e rollback della copia privata verificati senza interruzione dei servizi esistenti; accesso esterno alla VPN rifiutato.
- **SC-007** Test di regressione esistenti del gioco libero superati, insieme alle nuove prove multiplayer su riconnessione, autorizzazione e stato condiviso.
- **SC-008** In una partita PvP a due giocatori si verifica almeno un colpo valido anche con menu aperto, un colpo su piano diverso rifiutato, una morte, respawn sicuro, inventario/saldo identici, e un retry/riconnessione durante il respawn senza duplicazione. I due client convergono su salute e stato del personaggio.

## Assunzioni e decisioni rinviate

- Archleo è già raggiungibile via VPN; le copie statiche esistenti e GitHub Pages restano utilizzabili. Nessuna modifica al proxy condiviso senza decisione esplicita dell'autore.
- Il primo gruppo di tester è privato, con account di prova autorizzati dall'autore. Nessun pagamento o lancio pubblico in questa specifica.
- Il piano tecnico definirà scelta del backend, protocollo, database, simulazione fisica, amministrazione, budget hardware e deploy dopo aver verificato le risorse reali di Archleo.
- Il percorso P1–P4 e la scalabilità futura sono milestone private collegate alle release dalla 0.5.0 alla 1.0.0 nella tabella di `tasks.md` e in `ROADMAP.md`. Sono obiettivi non bloccanti per il gioco libero e le milestone aperte si spostano prima della preparazione della rispettiva release. Le meccaniche MMORPG di lungo periodo (economia, lavori, socialità, abitazioni, personalizzazione, eventuali missioni condivise) saranno progettate a partire dalle prove.
- La mappa originale e il nome sono ancora aperti. Il progetto conserva i contenuti narrativi già prodotti e rinvia a post-1.0 tutti i lavori specifici della Storia. Prima di riprendere lo sviluppo narrativo si definisce una nuova specifica approvata dall’autore (voce `post-story-review`).
