# TODO — Bologna in 3D

Lista delle richieste aperte. Le voci `[x]` sono già pubblicate su `main` (`~/bologna-3d`), quelle `[~]` sono in stage e vanno testate/pubblicate.

## Porta Europa, l’edificio-ponte su via Stalingrado (clone r2-portaeuropa, da testare)

- [~] **«In via Stalingrado c’è un ponte di Bologna Fiere, o di CUBO… fallo uguale»**: era Porta Europa (piazza Sergio Vieira de Mello). Via Stalingrado ora passa sotto a livello strada (auto nei due sensi, traffico, pedoni); sopra, la piazza rialzata con i giardini e quattro scale, il portale con ponte degli uffici e passerella vetrata, il padiglione curvo a sud, le ali con la griglia rossa, le torri in pietra, l’insegna storpiata «Unibol GRUBBO» e due sale «CUBBO» visitabili (reception, opere, mediateca con posti a sedere). Sulla mappa è evidenziato.
  Da controllare a mano: quote e proporzioni (stimate da foto), fps sul posto, passaggio dei bus di linea sotto la piazza.
  Dopo una ricostruzione dei dati: `node tools/patch-portaeuropa.mjs data`.
  File: `layers/portaeuropa.js`, `lib/portaeuropa-plan.js`, `lib/portaeuropa-kit.js`, `tools/patch-portaeuropa.mjs`, `lib/roadgraph.js`, `layers/people.js`, `main.js`, `data/t/1_-2.json`, `data/t/1_-3.json`, `data/props/1_-2.json`, `data/props/1_-3.json`, `data/far.json`, `data/lamps.json`, `lib/weather-surface.js` (coperture non-edificio: `ctx.roofs`), `README.md`.

## Galleria Accursio (clone r2-accursio, da testare)

- [~] **«Fai anche realistici gli interni di Galleria Accursio»**: rifatti i passaggi di Palazzo d’Accursio chiamati così da OpenStreetMap: Cortile d’Onore con portici su tre lati, fronte rinascimentale con orologio, ingressi da Piazza Maggiore (portale e porta nord), dal portico della Farmacia Comunale, da ovest; Farmacia Comunale e URP entrabili; arredi mobili, persone, luci, edificio evidenziato in mappa. Misure stimate. Il sottopassaggio di via Rizzoli (l’odonimo ufficiale «Galleria Accursio») NON è stato toccato.
  File: `layers/galleria.js`, `lib/galleria-plan.js`, `lib/galleria-arch.js`, `lib/galleria-shops.js`, `lib/places-maggiore.js`, `layers/buildings.js`, `lib/portico-trim.js`, `main.js`, `.claude/skills/ricreare-interni/SKILL.md`.

## Sedersi nei bar, consumare, leggere il giornale (clone r2-sedersi, da testare)

- [~] **Un solo sistema per sedersi** (`lib/sit.js`): si guarda una sedia, uno sgabello o una panca libera, E per sedersi (prima persona, braccia e gambe visibili), E / Spazio / movimento per alzarsi; posto occupato rifiutato; se la sedia viene urtata ci si alza. Si ordina al tavolo o al banco (O), l'oggetto compare sul tavolo, B per consumare; giornale di fantasia «La Gazzetta del Portico» (G, 4 pagine), telefono (P), chiacchiera (C). Vale per i quattro bar di Piazza Maggiore, Bar Freud, Scuderia, Stazione (Caffetteria, Caffè del Piazzale, Burger King, atrio, attesa, panche dei binari), treni, Autostazione, Salaborsa, Modernissimo, sedie e panchine di strada.
  Non collegati: sedie e panche di San Petronio (chiesa). Le tabaccherie non hanno posti.
  File nuovi: `lib/sit.js`, `lib/sit-body.js`, `lib/sit-paper.js`, `layers/sit.js`. Modificati: `main.js`, `lib/indoor.js` (sedersi/alzarsi non spinge più le sedie), `lib/station-furnish.js`, `layers/stazione.js`, `layers/binari.js`, `layers/treni.js`, `layers/autostazione.js`, `layers/caffe.js`, `layers/freud.js`, `layers/scuderia.js`, `layers/salaborsa.js`, `layers/modernissimo.js`, `layers/people.js`, `layers/controls.js`, `layers/food.js`.

## Piazza Maggiore viva: quattro bar e musicisti di strada (clone r2-piazza, da testare)

- [~] **Bar veri, con sala percorribile, banco, barista, clienti e dehors** (si ordina al banco o al tavolo, B per consumare): Caffè Vittorio Emanuele (Piazza Maggiore 1), La Torinese (Piazza Re Enzo 1/c), Bidibo (Piazza Maggiore 2/d), Bar Romano (Via de’ Pignattari 1). 56 tavolini, tutto mobile; chi è seduto su una sedia urtata si alza. Nomi e posizioni da OpenStreetMap e siti di recensioni (fonti nel README), **non** da Google Maps; interni, colori, listini e insegne sono inventati. Da confermare che siano aperti e come sono dal vivo.
- [~] **Musicisti di strada**: fisarmonica (davanti ai Banchi), violino (Nettuno), chitarra e cajón (lato Palazzo Comunale), con pubblico, custodia per le monete (E) e musica originale sintetizzata; si sente solo il più vicino. **Da ascoltare a orecchio.**
  Tolti i tre caffè anonimi che `layers/centro.js` metteva in piazza.
  File: `layers/caffe.js`, `lib/caffe-data.js`, `layers/buskers.js`, `lib/busker-music.js`, `lib/busker-spots.js`, `main.js`, `layers/centro.js`, `layers/poimenu.js`, `layers/controls.js`, `layers/food.js`, `lib/food-view.js`, `lib/crowd-nav.js`, `lib/openings.js` (8→16 aperture, come r2-freud), `README.md`, `sounds/CREDITS.txt`.

## Piazza Verdi: Bar Freud e UniBo Store (clone r2-freud, da testare)

- [~] **Bar Freud**: portico delle Scuderie aperto davanti al bar (nei dati mancava), due porte, sala percorribile con banco (E per ordinare), barista, clienti, dehors con sedie nere, arredi mobili. Insegne «Bar Freud» e «Bar Freud & Cantoncino»: nelle foto trovate l’insegna è ancora «Bar Piccolo&Sublime», da confermare sul posto.
- [~] **UniBo Store**: dietro la serranda dipinta «Cooperativa Libraria» nel murale (si apre 10–19, chiusa il murale è identico a prima), commesso, clienti, si compra al banco e il capo finisce nello zaino.
  I graffiti del muro d’angolo sono arretrati di 3,2 m sul nuovo fondo del portico; tolti i tre dove ora ci sono le porte del bar.
  Dopo una ricostruzione dei dati: `node tools/patch-freud.mjs` (dopo `patch-scuderia` e `build-props`).
  File: `layers/freud.js`, `layers/unibostore.js`, `lib/verdi-kit.js`, `tools/patch-freud.mjs`, `data/t/0_-1.json`, `data/props/0_-1.json`, `layers/graffiti.js`, `layers/streetlife.js`, `layers/tobacco.js`, `layers/poimenu.js`, `layers/controls.js`, `lib/openings.js` (8→16 aperture), `main.js`.

## Stazione, secondo giro (clone r2-stazione, da testare)

- [~] **Sottopassaggio**: chi entrava dal fianco di una scala restava bloccato. Sistemato.
- [~] **Kiss&Ride e taxi**: corsia a senso unico con rampe da e per via de’ Carracci (pianta da OpenStreetMap), guidabile; 22 taxi e 5 auto sono veicoli veri. Sotto il piano stradale i veicoli hanno griglie di collisione proprie (`v.deep`, `geo.under`, `geo.vfloor`). Il traffico automatico non ci passa.
- [~] **Via Matteotti**: sul ponte i veicoli erano nascosti e senza collisioni (bandiera HIDDEN data ai ponti di OSM); tolti anche i pali invisibili dei piloni sotto l’impalcato.
- [~] **Memoriale della Shoah**: piazza ristretta, fuori da carreggiate e marciapiede di via de’ Carracci.
- [~] **Ingresso di via de’ Carracci** arretrato dalla strada.
- [~] **Palazzo ovest e padiglioni sul piazzale** (Caffè del Piazzale, Burger King, atrio, sala d’attesa, Polfer, bagni e bagagli): interni percorribili; si ordina al banco dei caffè e del Burger King; arredi registrati con `registerProp` (qui `lib/indoor.js` è uno stub).
  File: `lib/binari-drive.js`, `lib/binari-plan.js`, `lib/binari-under.js`, `layers/binari.js`, `lib/station-furnish.js`, `lib/station-plan.js`, `lib/station-model.js`, `lib/station-inside.js`, `layers/stazione.js`, `lib/driving.js`, `lib/vehicle-hit.js`, `lib/vehicles-ai.js`, `lib/unstick.js`, `lib/riders.js`, `lib/geo.js`, `lib/roadgraph.js`, `layers/traffic.js`, `layers/bridge.js`, `lib/shoah-plan.js`, `layers/food.js`, `lib/food-view.js`, `layers/poimenu.js`, `lib/visitabili.js` (copia da stage-physics), `lib/indoor.js` (stub).

## Treni fermi ai binari

- [x] 11 treni di superficie e 2 Frecciarosa all'Alta Velocità, lunghezze reali: Intercittà (E.464), Frecciarosa 1000 e 500, Frecciabanca, Rokk, Popp, Vivalta, OBBB Reiljet e nightget. Marchi storpiati.
- [x] Una carrozza per treno a porte aperte: si sale, si cammina, si siede (E); qualche passeggero; segnati in mappa.
- [ ] Salita al piano superiore di Rokk e Vivalta (si percorre solo il piano basso).
- [ ] Verificare su telefono, Firefox e livelli di densità bassi. Frecciabanca: non confermato che nel 2026 fermi ancora a Bologna.
- File: lib/trains.js, layers/treni.js (nuovi); main.js (layer "treni"), lib/binari-plan.js (floorArea, binari AV), lib/binari-under.js (tolto il vecchio treno finto), layers/binari.js (seduti sottoterra), layers/traffic.js (niente prompt taxi dal piano AV).

## Stazione: Kiss&Ride e Alta Velocità

- [x] Kiss&Ride: ingresso da via Domenico Svampa come su OpenStreetMap (rampa curva, galleria sotto via de' Carracci), uscita su via de' Carracci a est; rampe percorse in auto nei due sensi e a piedi (`lib/binari-plan.js`, `lib/binari-drive.js`, `layers/binari.js`).
- [ ] Kiss&Ride: ingresso nord e sud dall’asse Nord-Sud e prosecuzione a est (OSM) non disegnati.
- [x] Alta Velocità: tolte le barriere invisibili ai bordi delle banchine (si scende sui binari e si risale) e oltre le testate (`lib/binari-plan.js`, `lib/binari-under.js`, `layers/treni.js`, `layers/binari.js`).

## Da fare per PRIMA da Claude (sessione principale, al riavvio 18:10)

- [x] **Scaravilli di notte** (23:00–05:00, angolo nord-ovest del cortile): DJ e console, 5 casse, LED wall e fasci di luce, traccia techno CC0 “Going Deep” posizionale, folla che balla, banchetto drink (E) che mette le bevande nello zaino. File: `layers/rave.js`, `lib/merge.js`, `main.js`, `sounds/rave-going-deep.ogg`; corretto `ctx.audio.music` (`layers/audio.js`) e aggiunto `age` a `ctx.people.spawn`.
- [x] **Più canzoni al set di Scaravilli**: 13 tracce CC0 in ordine casuale, una dopo l’altra, in streaming; il set prosegue anche quando ci si allontana. Da ascoltare. File: `layers/rave.js`, `layers/audio.js`, `sounds/rave-*`, `sounds/CREDITS.txt`.

## In corso / richieste già fatte in precedenza

- [x] **Densità di veicoli e persone**: 4 livelli (Bassa / Media / Alta / Elevata) in Menu → Impostazioni, con salvataggio in `localStorage` (`layers/controls.js`, `lib/density.js`).
- [x] **Minimi garantiti**: sempre pedoni e auto nelle strade dove si trova il giocatore, anche di notte, in zone tranquille e con densità Bassa (`PEOPLE_MIN`, `CARS_MIN`, `LOCAL_CARS` in `lib/density.js`; spawn locale in `lib/vehicles-ai.js`).
- [x] **Ciclo giorno/notte da 10 minuti a testa**: `DAY_SECONDS = 600`, `NIGHT_SECONDS = 600` in `layers/sky.js` (10 min di giorno + 10 min di notte).
- [x] **Fermate bus e lampioni rompibili**: paline, totem, pensiline (bus e tram), pali filobus e lampioni solidi che si piegano/cadono come i semafori (`lib/transit-fixed.js`, `lib/transit-models.js`, `layers/effects.js`, `lib/driving.js`).
- [x] **Rumore scooter/moto**: rifatto (`lib/engine-two.js`, `layers/audio.js`): variatore per gli scooter, marce con frizzione per le moto, strati da registrazioni CC0 a grani + sintesi, scoppiettii in rilascio, Doppler. Pubblicato; da tarare ascoltando.
- [x] **Auto e persone che compaiono/scompaiono**: niente pop visibile di veicoli o pedoni mentre si cammina/guida, a qualsiasi densità (spawn/despawn fuori vista o con occlusione, niente comparsa a vista).

## Fix e miglioramenti gameplay

- [~] **Interni come la strada**: corsa e salto anche negli interni che muovono loro il giocatore (Salaborsa, Modernissimo, sottopassi/AV); arredi fisici e spostabili in Scuderia (sedie, sgabelli, tavoli, piante, totem, griglie, pila di sedie, pouf), Salaborsa (sedie, scrivanie, tavolini, panche, carrelli), Modernissimo (bar e sedie del foyer), Stazione (panche, sedute della sala d’attesa, tavolini e sedie dei bar, banchi libri), panche di sottopassi e binari. Principio scritto in `CONTRACT.md` e `AGENTS.md`. Restano: persone “scolpite” sedute su panche/sedie di stazione e sottopassi che non si alzano quando il sedile si sposta; Palazzo Re Enzo, Autostazione e San Petronio curati da altri blocchi. File: `lib/indoor.js`, `lib/indoor-places.js`, `lib/physics.js`, `layers/loose.js`, `layers/controls.js`, `layers/scuderia.js`, `layers/salaborsa.js`, `lib/salaborsa-model.js`, `layers/modernissimo.js`, `layers/binari.js`, `layers/stazione.js`.
- [x] **Meteo / condizioni atmosferiche**: sereno, nuvoloso, pioggia, nebbia, ecc. (selezionabili o ciclo), integrati con cielo, luci, suolo bagnato e suoni. Fatto (menu Esc → Meteo, ciclo automatico, neve, temporale con lampi e tuoni, portici asciutti, ombrelli, aderenza ridotta): `layers/weather.js`, `lib/weather-*.js`; pubblicato.
- [ ] **Tutti i personaggi investibili e uccidibili**: anche quelli scriptati (studenti, artisti, spacciatori, gente in Piazza Verdi, gruppi notturni, ecc.) devono reagire a veicoli e pugni.
- [ ] **A volte non si riesce a picchiare nessuno**: sistemare la selezione/raycast del pugno.
- [x] **Braccia in prima persona**: nuovo braccio con manica per il pugno (pugno chiuso, dal basso dello schermo) e mano del fumo con manica che esce dallo schermo; con mano destra occupata (sigaretta/joint/cibo/bevanda) il pugno usa solo il braccio sinistro.
- [x] **POI sulla minimappa**: punti colorati delle categorie attive, aggiornati col menu Punti di interesse (Seleziona/Deseleziona tutto).
- [x] **Telefono a destra senza pausa**: pannello sul lato destro (desktop/mobile), il gioco non si ferma, si cammina/guida col telefono aperto, non fa uscire dai veicoli; chiusura con P/Esc/× (`layers/phone.js`, `layers/controls.js`, `lib/driving.js`, `lib/transit-driving.js`).
- [x] **Droghe cumulative, mix e guida alterata**: fumare la stessa sostanza più volte aumenta gli effetti; erba+hashish+alcol si sommano; guidare sotto sostanze altera sterzo, accelerazione, frenata, deriva e rollio in proporzione, e torna normale da sobri (`lib/high.js`, `lib/driving.js`, `layers/tobacco.js`).
- [x] **Effetto visivo dell'alcol**: visione doppia/soft-focus, tinta calda, zoom/ondeggiamento che si somma ai visuali di erba e hashish (`lib/high.js`).
- [ ] **Prima persona dentro i veicoli**: sistemare e renderla bella (mani/volante, cruscotto, visuale).
- [x] **Bici incastrate nei muri** a caso: posa di bici e auto controllata quando compaiono, quando vengono lasciate o si fermano dopo un urto e quando si riprendono (`lib/unstick.js`, `layers/traffic.js`, `layers/streetlife.js`, `lib/driving.js`). Le bici di arredo che i dati mettono dentro un muro non vengono mostrate.
- [x] **Fisica ragionevole** per umani, veicoli e props: Rapier 3D (`vendor/`, `lib/physics.js`; di riserva `lib/props-physics.js`) per oggetti, pali e detriti, scambio di quantità di moto (`lib/impact.js`), ragdoll per le persone (`lib/ragdoll.js`, `lib/people-shader.js`), rialzata da motion capture (`lib/getup*.js`, `tools/bake-getup.mjs`), corpi a terra trascinati, oggetti a terra sempre solidi (`lib/lying.js`, `layers/loose.js`), pugni a chi è in bici/moto (`lib/rider-punch.js`), salto dal mezzo con inerzia. Restano fuori: persone e veicoli non si impigliano nei cavi a terra; bus e tram non si danneggiano per oggetti che cadono.
- [~] **Distruzione degli edifici** (brecce vere con deformazione del modello): vedi la voce sotto.
- [~] **Bici incastrate nei muri** a caso: posa di bici e auto controllata quando compaiono, quando vengono lasciate o si fermano dopo un urto e quando si riprendono (`lib/unstick.js`, `layers/traffic.js`, `layers/streetlife.js`, `lib/driving.js`). Le bici di arredo che i dati mettono dentro un muro non vengono mostrate.
- [ ] **Fisica ragionevole** per umani, veicoli e props.
- [~] **Distruzione degli edifici**: sbattendo con auto/mezzi il tratto di facciata viene tolto dalla geometria della città e sostituito da un muro deformabile: ammaccature, intonaco che cade, crepe, vetri e mattoni che saltano, buco vero con spessore, stanza arredata dietro (arredi fisici), attraversabile a piedi e in auto se abbastanza grande, danni cumulativi e persistenti nella sessione; tende da sole che cadono; monumenti, palazzi, luoghi e muri con scritte esclusi. Crollo di interi palazzi fuori portata. File: `layers/breach.js`, `lib/breach-wall.js`, `lib/breach-room.js`, `lib/geo.js` (`holes`), `lib/openings.js` (`nearRoom`), `layers/buildings.js` (`ctx.boardMaterial`), `layers/graffiti.js` (export `WALLS`), `NOTES.md`.
- [~] **Colonne dei portici distruttibili** (clone r2-portici, da vedere dall’utente): scheggiatura (intonaco via, mattone a vista), crepe, crollo con danni cumulativi; soglie in quantità di moto, più alte del resto. Quando cade: ceppo, rocchi, capitello, conci e mattoni fisici; cedono arco e volta della SOLA campata colpita (i piani restano). Integri identici a prima. Portico delle Scuderie, porte, torri, mura e monumenti si scheggiano soltanto; Galleria Accursio, Re Enzo e Sala Borsa (disegnati a mano) non si toccano. Soglie da tarare guidando.
  File: `layers/colonne.js`, `lib/breakable.js`, `lib/portico.js` (registra i vertici di campate e sostegni), `layers/buildings.js` (`ctx.onFine`), `lib/geo.js`, `lib/driving.js`, `lib/vehicle-hit.js`, `lib/transit-driving.js`, `main.js`.
- [~] **Alberi distruttibili** (clone r2-portici, da vedere dall’utente): foglie e corteccia scorticata; rami strappati; tronco spezzato con ceppo; sradicamento, secondo quantità di moto e spessore del tronco, con danni cumulativi. Rami e tronchi caduti sono corpi solidi e pesanti. Restano interi gli alberi sulle terrazze (Montagnola e simili, quota propria). Passando a piedi le chiome non collidono.
  File: `layers/felling.js`, `layers/trees.js` (`ctx.trees`), `lib/breakable.js`, `lib/geo.js`, `lib/driving.js`, `lib/vehicle-hit.js`, `lib/transit-driving.js`, `main.js`.
- [~] **Cumuli di macerie delle brecce solidi** (clone r2-portici): a piedi e in auto ci si sale sopra, frenano, scuotono e a velocità danneggiano (`layers/breach.js`, `lib/breach-wall.js`, `lib/physics.js`).
- [x] **Cartelli con i nomi di vie e piazze distruggibili**: come semafori, lampioni e fermate; se investiti si piegano/cadono e non ostacolano più.
- [x] **Pali del filobus e fili**: un palo rotto lascia cedere la campata; con due pali consecutivi rotti (o niente a cui restare appesi) i fili si spezzano e cadono a terra/sui mezzi e restano lì; i filobus (e i tram) che arrivano sul tratto caduto perdono la linea, scarrellano e si fermano; guidati a mano vanno a batteria (`lib/wires-fall.js`, `lib/transit-fixed.js`, `layers/transit.js`, `lib/terrain.js`). Dopo il feedback: cavi a tratti di 80 cm con lasco, frustata e spire, due fili indipendenti; fili integri agganciati a pali, mensole, tiranti, morsetti e facciate (corretto il sollevamento sul terreno delle barre inclinate). Restano fuori: persone e veicoli non urtano/impigliano i fili a terra; il tram guidato a mano continua a muoversi.
- [ ] **Ragionare su quali altre app aggiungere** al telefono.
- [ ] **Volantinaggi di Lotta Comunista**: banchetti/volantinaggio in centro e zone universitarie con militanti, giornali e volantini (scena riconoscibile, senza loghi protetti oltre il consentito).
- [ ] **Musicisti di strada**: più artisti/musicisti in giro per la città (chitarra, fisarmonica, violino, bongos, sax, ecc.) con musica vera posizionale, mance e pubblico; ampliare/migliorare i 4 artisti già presenti in `layers/studentlife.js`.
- [ ] **Offrire canne e bevande alla gente**: poter offrire ai personaggi/NPC una canna (erba/hashish) o qualcosa da bere preso dall'inventario, con reazioni sensate (accettano/rifiutano, si siedono/chiacchierano, effetti su di loro, ecc.).

- [ ] **Semafori e simili in mezzo alla strada**: ce ne sono un po' ovunque; spostarli fuori dalla carreggiata (sul bordo/pavimento corretto) e controllare pali, cartelli, fermate e lampioni che finiscono in strada.

## Veicoli

- [ ] **Aumentare il parco auto e moto** e renderle più belle e dettagliate, ispirandosi a modelli reali (più varietà di auto, scooter, moto; forme, fari, dettagli interni/esterni curati).
- [ ] **Auto parcheggiate**: spawnarle bene negli stalli lungo la strada, senza compenetrazioni tra auto né con edifici, marciapiedi, pali, fermate, props o altre vetture; rispettare i parcheggi reali e la larghezza della carreggiata.
- [x] **Auto più resistenti e danno realistico**: danno in base a velocità, massa e zona colpita (`lib/vehicle-damage.js`).
- [~] **Ferraresi da sistemare**: pubblicati su main prompt generico come le altre auto, ingresso/uscita dal lato guida e sedili dentro la carrozzeria (`layers/traffic.js`, `lib/vehicles.js`, `lib/boarding.js`). **Ancora un po' buggata dopo il primo fix: da rifinire/verificare** (modello, interni, camera/guida, ecc.).
- [ ] **RideBolo e-bike sparse per la città**: trovare e-bike in giro anche fuori dalle stazioni, in punti casuali (marciapiedi, angoli, vicino ai portici), ma con batteria più scarica (es. 10–45%); prelevabili e restituibili come le altre.

## Personaggi, fisica e animazioni

- [ ] **Sistema fisico e di animazioni migliore** e **personaggi più realistici**: corpi/volti/abiti più curati, proporzioni e movimenti più naturali (camminata, corsa, gesti, reazioni, cadute, salite/discese), fisica più credibile per urti, cadute, veicoli e props.

## Grafica generale

- [ ] **Migliorare la grafica generale**: estetica dei palazzi (facciate, cornici, balconi, varietà, proporzioni) e **texture sopra / negozi** — i soliti negozi generici rompono facilmente l'immagine (ripetitivi, texture che stonano); curare vetrine, insegne, materiali, illuminazione e coerenza visiva complessiva.

## Alberi e vento

- [ ] **Vegetazione ed erba, miglioramenti grafici**: erba vera in prati, giardini e parchi (non una tinta piatta), cespugli, siepi, fiori, aiuole, rampicanti; texture del terreno, ombre e movimento col vento, con LOD per le prestazioni.

- [ ] **Sistemare il render degli alberi e renderli più belli** (forme/chiome più naturali, varietà, materiali e texture, LOD, ombre).
- [ ] **Vento** (da aggiungere in seguito): oscillazione di chiome, erba, oggetti leggeri, effetti atmosferici. In parte: le chiome oscillano secondo il meteo, pioggia e neve sono inclinate, c’è il suono del vento; restano erba e oggetti leggeri.

## Luoghi, edifici e ambiente

- [~] **Stazione Ovest** (piazzale ovest): rifatti da foto il corpo basso con le cinque porte, l’atrio (soffitto a cassettoni, tabelloni, lanterne, negozi) e il piazzale coperto con lucernario (`lib/station-ovest.js`, `lib/station-plan.js`, `layers/stazione.js`, `lib/station-furnish.js`). Resta: la scala del sottopassaggio Ovest dentro l’atrio; il passaggio a nord fra padiglione e palazzo (nella realtà è costruito).
- [x] **Approvati dall'utente il 24/12** (non ancora pubblicati): Re Enzo (scala e loggia), sedersi e consumare, luci degli interni (per ora), Galleria Accursio, auto danneggiate, Bar Freud, Kiss&Ride (salvo muri trapassabili), brecce (per ora, da migliorare). Aperti: Porta Galliera (pavimento), ponte di Stalingrado (auto che si inclina su un lato), muri invisibili in stazione AV.
- [ ] **Prossimi (scelti dall'utente, dopo i lavori in corso)**: Torre degli Asinelli scalabile (interno e vista dalla cima); alberi, colonne e portici distruttibili. San Luca non adesso.
- [ ] **Prendere, lasciare e lanciare con E** (richiesta utente): prendere da terra oggetti o persone (cadute, vive o morte), poi posarli o lanciarli con abbastanza forza; fisica credibile per chi e cosa viene colpito.
- [ ] **Animazione e posa col cellulare** (richiesta utente): quando il personaggio usa il telefono deve avere una posa e un'animazione proprie (mani, braccia, sguardo) in ogni situazione: a piedi, in auto, in bici, scooter/moto, sui mezzi, seduto e in qualsiasi altro caso.
- [ ] **Acrobazie con bici e moto** (richiesta utente): impennata con la bici non elettrica e con la moto; salto con la bici non elettrica. Con fisica, posa del personaggio e cadute credibili.
- [ ] **Via Zamboni percorribile in auto** (richiesta utente): verificare bene su OpenStreetMap (ed eventualmente altre fonti) quali tratti sono carrabili, in che verso e con quali limiti (ZTL, tratti pedonali, Piazza Verdi), e rendere guidabile la strada di conseguenza, senza ostacoli né muri invisibili.
- [ ] **Prossime vie da sistemare** (richiesta utente): via del Pratello, via San Vitale, via Petroni, via Zamboni (per la percorribilità in auto di Zamboni vedi la voce sopra).
- [ ] **Làbas** (richiesta utente): ricreare lo spazio sociale Làbas, fedele ed entrabile (skill `ricreare-interni`), verificandone sede attuale, spazi interni ed esterni su foto e fonti.
- [ ] **Sistemare la prima persona** (richiesta utente): rivedere la visuale in prima persona (braccia, mani, posa e camera, a piedi e sui veicoli). Chiedere all'utente quali difetti vede.
- [ ] **Incendi ed esplosioni** (richiesta utente): esplosioni che danneggiano e distruggono ciò che hanno vicino (le auto troppo vicine esplodono a catena, persone, props e muri reagiscono), vegetazione che prende fuoco, incendi che si propagano e si spengono; con prestazioni sotto controllo.
- [~] **Luci degli interni di giorno**: passata decisa fatta (clone r2-sanpetronio), vedi «Luce degli interni». Da guardare dall'utente.
- [~] **Brecce più realistiche** (seconda passata, da far approvare; nella versione pubblicata la voce `breach` in `main.js` resta spenta finché non è approvata): muro che si gonfia e rientra, placche fuori piano, crepe dal punto d'urto, intonaco in lastre, mattoni sfalsati e spezzati, solaio e travetti rotti, stanza al piano di sopra, finestre e persiane storte, cumuli, polvere. **Non fatto** (non approvato): crollo dei piani superiori. File: `layers/breach.js`, `lib/breach-wall.js`, `lib/breach-room.js`.
- [ ] **Una delle Due Torri scalabile** (almeno una).
- [ ] **San Luca**: entrabile e il più possibile identica all'originale; sistemare l'ambiente attorno (salita, elevazione, terreno, sentieri) senza problemi.
- [x] **Cinema Modernissimo** fedele, con ingresso spostato fuori dal percorso degli autobus (approvato e pubblicato).
- [~] **Palazzo Re Enzo**: difetti grafici e muri corretti (pubblicato). La scala del cortile ora arriva dove arriva davvero (planimetria del primo piano di palazzoreenzo.com): nella loggia coperta, percorribile fino al portale (chiuso) del Salone del Podestà, con parapetti; corri e salti. Non modellati: Salone del Podestà, Sala degli Atti, loggia scoperta. File: `lib/places-enzo.js`. Da unire e da vedere dall’utente.
- [ ] **Sale studio e biblioteche usabili e fedeli** (Salaborsa fatta e approvata): Aula Studio Unione, Paleotti, **Salaborsa tutta**, **Palazzo Hercolani tutto**, **Biblioteca dell'Archiginnasio**, **Biblioteca Walter Bigiavi** (Giurisprudenza). Servono per la meccanica "studio" che verrà aggiunta più avanti (posti a sedere, scrivanie/lampade, silenzio, tempo di studio, ecc.).
- [~] **Palazzo Re Enzo** senza glitch e fedele all'originale: rifatto in `lib/places-enzo.js` (fronti con trifore e merli, portone, cortile con loggia, scala coperta e pozzo, cappella dei Carcerati, Torre dei Lambertini, Voltone del Podestà percorribile). Loggia superiore percorribile dalla scala; non percorribili i saloni interni.
- [~] **Cinema Modernissimo** uguale all'originale (sotterraneo, pensilina Mario Nanni, sala Basili). Fatto in `layers/modernissimo.js`, `lib/modernissimo-{art,kit,film}.js` (+ voce in `layers/poimenu.js`, categoria “Monumenti e luoghi”): pensilina in Piazza Re Enzo, scala con parete rossa, galleria, bar, foyer, sala con platea e galleria; ci si siede e parte un corto originale.
- [~] **Re Enzo e Modernissimo, secondo giro** (da unire). `lib/places-enzo.js`: chiuse le botteghe del Podestà (via il muro "sospeso" visto da Piazza Maggiore e due muri invisibili lunghi), imbocco della scala del cortile allargato, mensole sotto le volte della loggia, travi sotto il tetto della scala, timpano sopra l'arco sud. `layers/modernissimo.js`, `lib/modernissimo-{art,people}.js`: niente richiesta di scendere (si entra camminando), corsa, mobili sciolti (`registerProp`), barista, clienti e gente che gira, bar del Caffè Pathé (E), interni rivisti sulle foto. `layers/{food,controls}.js`: cibo in mano anche dentro, Esc col banco aperto. `lib/indoor.js` è un segnaposto: in unione vale quello del lavoro sugli interni, togliendo il suo `cinemaProps` da `layers/modernissimo.js`. Da pubblicare.
- [~] **Re Enzo e Modernissimo, terzo giro** (da unire). `lib/places-enzo.js`: in cima alla scala del cortile mancava la muratura fra blocco alto, loggia e ala est, e il tetto sopra il braccio ovest (si vedeva attraverso il palazzo). `layers/modernissimo.js`, `layers/poimenu.js`, `lib/visitabili.js`: pensilina e scala spostate dal percorso degli autobus della linea A al lato del palazzo, dove OpenStreetMap ha la scala (PLACE 51.6, -73.3). Da pubblicare.
- [ ] **Sale studio e biblioteche usabili e fedeli**: Aula Studio Unione, Paleotti, **Salaborsa tutta**, **Palazzo Hercolani tutto**, **Biblioteca dell'Archiginnasio**, **Biblioteca Walter Bigiavi** (Giurisprudenza). Servono per la meccanica "studio" che verrà aggiunta più avanti (posti a sedere, scrivanie/lampade, silenzio, tempo di studio, ecc.).
- [ ] **Via del Pratello**: divertente, interessante e molto simile all'originale.
- [ ] **Canali di Via Reno**: acqua fatta bene.
- [ ] **Cassero**: utilizzabile, identico all'originale, con eventi la sera.
- [ ] **Labas**: esplorabile come l'originale, mercatini dentro, eventi anche di giorno.
- [ ] **Dumbo**: esplorabile come l'originale, eventi anche di giorno.
- [~] **Stazione Centrale** uguale all'originale. Fatto in stage: facciata, pensilina a colonne, orologio fermo alle 10:25, atrio e sala d'attesa (squarcio, lapidi) visitabili, ali, padiglioni, binario 1, POI (`layers/stazione.js`, `lib/station-*.js`). Pubblicata la prima versione. In lavorazione: ali ovest ed est, sottopassaggi, banchine, piani taxi/Kiss&Ride, Alta Velocità. Manca anche il monumento «La vita che continua». I nomi sulle lapidi sono trascritti da una foto, non confrontati con un elenco ufficiale.
- [~] **Stazione Centrale** uguale all'originale. Fatto in stage: facciata, pensilina a colonne, orologio fermo alle 10:25, atrio e sala d'attesa (squarcio, lapidi) visitabili, ali, padiglioni, binario 1, POI (`layers/stazione.js`, `lib/station-*.js`); binari con pensiline, panchine, tabelloni e viaggiatori, Piazzale Ovest/Est, sottopassaggi, Kiss&Ride e taxi, stazione AV (atrio e binari 16–19), tutto percorribile (`layers/binari.js`, `lib/binari-*.js`, pianta da OpenStreetMap, quote da RFI). Manca: treni ai binari di superficie, scale mobili in movimento e ascensori, e monumento «La vita che continua» nel piazzale.
- [~] **Stazione Centrale** uguale all'originale. Fatto in stage: facciata, pensilina a colonne, orologio fermo alle 10:25, atrio e sala d'attesa (squarcio, lapidi) visitabili, ali e padiglioni di testa (con due bar e edicola visitabili), binario 1, scala dall'atrio al sottopasso, POI (`layers/stazione.js`, `lib/station-*.js`); binari con pensiline, panchine, tabelloni e viaggiatori, Piazzale Ovest/Est, sottopassaggi, Kiss&Ride e taxi, stazione AV (atrio e binari 16–19), tutto percorribile (`layers/binari.js`, `lib/binari-*.js`, pianta da OpenStreetMap, quote da RFI). Manca: treni ai binari di superficie, scale mobili in movimento e ascensori, e monumento «La vita che continua» nel piazzale.
- [ ] **Binari dei treni** sistemati e **linee dei treni** attive.
- [ ] **Ponti**: sistemare tutti i ponti almeno nel centro città; **Ponte di Stalingrado** e la banca col ponte su Stalingrado; valutare tangenziale e autostrada.
- [~] **Ponte di Stalingrado** (nel clone `r2-ponti`, non pubblicato): impalcato a schiena d’asino, rampe, parapetti dipinti e pannelli, piloni, scale est; si guida sopra e sotto, traffico e pedoni sui due livelli. Quote, piloni, scale e disegni sono stime. File: `lib/stalingrado-plan.js`, `layers/stalingrado.js`, `main.js`, `lib/terrain.js`, `lib/roadgraph.js`, `lib/vehicles-ai.js`, `layers/{streets,people,traffic}.js`.
- [~] **Porta Galliera** (nel clone `r2-ponti`, non pubblicato): rifatta da foto e OSM (due fronti, fianchi, attico, iscrizioni, passaggio), fossato con ringhiere, passerella, le due fontane e i monconi di mura. Sculture semplificate. File: `lib/places-galliera.js`, `tools/patch-galliera.mjs`, `layers/landmarks.js`, `data/far.json`, `data/t/0_-2.json`, `README.md`. Pavimento di passaggio e passerella reso solido sopra il fossato (persone, veicoli, oggetti): `lib/galliera-deck.js`, `layers/galliera.js`, `main.js`.
- [~] **Auto storta sul bordo dei ponti** (nel clone `r2-ponti`): le sonde laterali della pendenza cadevano oltre l’impalcato (fino a 58° su Stalingrado, 56° su Matteotti; ora circa 3°). File: `lib/vehicles-ai.js`.

- [~] **Salaborsa, secondo giro**: tutte le stanze entrabili (videoteca al primo piano, dove sta davvero; musica e auditorium accanto agli scavi), ingresso senza caricamento e illuminato da fuori, uscita su via Ugo Bassi con la Fontana Vecchia, bar rifatto e usabile, corrimano, arredi mobili. Da fare all'unione: con la `lib/indoor.js` vera, togliere da `layers/salaborsa.js` la vecchia chiamata `salaborsaProps` di "interni" (gli arredi li registra già il layer) e provare di nuovo. Targa 2 agosto: invariata, in attesa di decisione. File: `layers/salaborsa.js`, `layers/poimenu.js`, `layers/food.js`, `lib/salaborsa-{model,plan,kit,art,furniture,north}.js`, `lib/places-maggiore.js`, `lib/places-ids.js`, `lib/indoor.js` (stub), `tools/patch-salaborsa.mjs`, `data/{landmarks,far}.json`, `data/t/-1_-1.json`, `data/props/-1_-1.json`.

- [x] **Salaborsa, fuori visibile da dentro e auditorium libero**: da dentro si disegna prima la città e sopra la sala (porte e finestre delle stanze sul fronte mostrano la piazza vera); tolta la ringhiera degli scavi che chiudeva la porta dell'Auditorium Enzo Biagi. File: `layers/salaborsa.js`, `lib/salaborsa-model.js`.

## Audio / telefono

- [x] **Suoni veri e vari per pugni, urla e urti**: registrazioni CC0 (freesound) per pugni, colpi sul corpo, urla di paura e di dolore (uomo/donna), urti (leggeri, medi, forti, pali, plastica, legno, vetro), scelte a caso senza ripetizioni. Da ascoltare e tarare. File: `layers/audio.js`, `layers/people.js` (solo eventi `fear`/`pedhit`), `sounds/`, `sounds/CREDITS.txt`.

- [ ] **Radio di Bologna**: app radio con solo radio bolognesi.

## Altri TODO precedenti (da `scratchpad/TODO.md`)

- [~] B4: San Petronio — organo volante, più realistico, fedeli preti/frati/suore, illuminazione interni in generale; La Scuderia vera con barista e clienti. _(Scuderia pubblicata in prima versione; interno in rifacimento sulle foto dell’utente. File: portico reale con `tools/patch-scuderia.mjs`, `lib/portico.js` (look dedicato), `layers/scuderia.js`, `lib/scuderia-hours.js`; POI “Bar e locali”. Il resto della voce, San Petronio, è a parte.)_
  - San Petronio, interno rifatto su foto e pianta reali (da verificare dall’utente): 22 cappelle con cancellate e pale, pilastri compositi, volte, vetrate, due organi, presbiterio con ciborio e coro, meridiana, pavimento, luce naturale precalcolata; arredi spostabili. Restano: fedeli/preti/frati/suore, “organo volante”, revisione luce degli altri interni. File: `layers/sanpetronio.js`, `lib/sanpetronio-{kit,art,arch,chapels,choir,props}.js`, `lib/places-maggiore.js` (facce interne del campanile tolte sotto i 24 m), `lib/indoor.js` (stub: in unione vale quello condiviso).
  - San Petronio, secondo giro: preti, frati, suore e fedeli (fermi, in cammino, in preghiera, seduti; colpibili); sedie e panche con lo schienale verso l’ingresso; presbiterio pieno fino a terra, croce sul suo stelo, organi su basamento, pala dell’abside su zoccolo; sedie che non volano più per la navata (`vmax` in `lib/indoor.js`). File: `lib/sanpetronio-people.js`, abiti in `lib/people-body.js`, pose in `lib/people-pose.js`, `lib/people-shader.js`. Da verificare dall’utente.
- [ ] B6: tossicodipendenti nei vicoli, senzatetto con coperte sotto i portici, materassi (non splatter).
- [ ] B7: Fiera di Santa Lucia ai Servi uguale al vero; dislivello portico Servi invertito (verificare foto).
- [x] **Colonne di Via dei Servi** (portico/Fiera): appoggiate a terra; il luogo dichiara la quota del proprio piano (`level`, `lib/places.js`, `lib/places-chiese.js`). (Albero di Natale non più volante: ok. Base Due Torri e persona in strada a Piazza Verdi: risolti.)
- [ ] B9: altezze LiDAR; Mazzini (elevazione).
- [~] Autostazione, esterni e interni (layers/autostazione.js, lib/autostazione-*.js): edificio, atrio, bar, biglietterie, 23 stalli, pullman, viaggiatori. Mancano il piano superiore e la rampa del garage; altezze stimate da foto.
  - [x] Pullman = veicoli veri (tipo `coach` in lib/vehicles.js: si guidano con E, si ammaccano e bruciano); pali, colonne metalliche, ringhiere, tabellone, semafori, sbarra, dissuasori abbattibili (lib/autostazione-poles.js); panchine, rastrelliere e bici del piazzale sono quelle di strada (ctx.propSeeds in layers/streetlife.js); arredi dell'atrio spostabili (registerProp: lib/indoor.js è un segnaposto, vale il modulo comune). File toccati: layers/{autostazione,streetlife,traffic,audio}.js, lib/{autostazione-coach,autostazione-model,autostazione-yard,autostazione-poles,indoor,vehicles,vehicle-hit,transit-driving,driving,props-geo}.js. Restano fissi: colonne in cemento, pensiline, muri, chiosco, ciminiera. Suoni del pullman non ascoltati.
  - [x] Tolta la scala dell'atrio che finiva nel soffitto (al primo piano ci sono uffici, non modellati). La gente non passa sulle corsie dei pullman (`roadway` in lib/autostazione-plan.js, ctx.keepOff in lib/crowd-nav.js; il giocatore ci va liberamente); i pullman in servizio rallentano e si fermano davanti a persone e mezzi.
- [ ] Locali vegani: iniziare da Zen Vegan, Via Mascarella 76a, poi altri.
- [x] Graffiti Piazza Verdi: scritte a spruzzo, falce e martello, tag, volantini/adesivi (anche sulle colonne della Scuderia) e lenzuoli “Free Palestine” sotto gli archi e dalle finestre, a Piazza Verdi, portico di Via Zamboni e Via Petroni (`layers/graffiti.js`, `lib/graffiti-art.js`, `main.js`). Testi originali, nessuna persona reale; scritte anche sotto il portico del Teatro Comunale; niente su memoriali, lapidi, chiese o ingresso della Scuderia.
- [ ] Prova guida manuale sul ponte Matteotti dopo il merge guida.
- [ ] Memoriale Shoah: rifiniture se necessarie (già pubblicato).
- [~] **Luce degli interni** (tutta in un punto, `lib/rooms.js`): ambiente basso dentro le stanze, luce dalle finestre che cade verso il fondo, macchie di sole, pozze sotto le lampade, angoli e piedi dei muri in ombra, ombra morbida sotto i mobili (mappa vista dall’alto, ridisegnata solo se cambia), lucernario in Sala Borsa. Anche le superfici che si dipingono la luce da sé (Sala Borsa, Modernissimo, sottopassi e AV) la ricevono con `bakedRoom`. San Petronio invariato. Corretto il Modernissimo, che dopo lo spostamento non riceveva la luce di stanza. Stanze dietro le brecce non ancora coperte. Da verificare su GPU vera.
  Stanza nuova: `addLightRoom(toWorld, u0, u1, v0, v1, y0, y1, 'hall'|'cosy'|'shop'|'under', { window, back, depth, gap, lamp })` nel layer.
  File: `lib/rooms.js`, `lib/lights.js`, `layers/sky.js`, `layers/salaborsa.js`, `lib/salaborsa-model.js`, `layers/scuderia.js`, `layers/modernissimo.js`, `layers/binari.js`, `layers/tobacco.js`, `layers/freud.js`, `layers/unibostore.js`, `layers/caffe.js`.