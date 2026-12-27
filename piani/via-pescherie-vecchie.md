# Via Pescherie Vecchie e il Quadrilatero — piano (26/12/2026, **da approvare**: nessun codice toccato)

## Decisioni dell'utente (26/12/2026, risposte alle domande del punto 13)

1. **Mercato di Mezzo: solo il piano terra** (26/12/2026, dopo la prima risposta «tutto»): i tre livelli vengono solo dal comunicato AUSL e nelle foto viste c'è solo il piano terra; se i piani alti non si trovano in foto, non si fanno.
2. **Locali visitabili:** la lista del punto 7 va bene, **con i nomi cambiati** (tabella del punto 8, già corretta dall'utente).
3. **Orari: quelli veri** (mercato e negozi come nella realtà, non inventati).
4. **Portici: quelli reali**, come sono davvero (non solo quelli dei dati OSM: da verificare in foto e dal Comune).
5. **Street View:** guardarlo nel Chrome dell'utente (poche viste, a mano, senza scaricare). Se Chrome non risponde, chiedere gli screenshot.
6. **Gioco:** un solo caricamento per vedere com'è oggi, poi si chiude tutto.
7. **Pesce: fedele** alla realtà (non inventare una pescheria che non c'è).
8. **Nomi:** quelli della tabella, corretti dall'utente (Atti → «Forno», Tamburini → «Cibo Veloce», Ravioleria → «Raviolame vario»).
9. **Gente: come nella realtà** (densità e orari veri; non un numero deciso a tavolino).
10. **Props nuovi:** in una libreria riusabile per le vie successive.

Legenda: **V** verificato (fonte e data) · **S** supposto. Coordinate in metri da Piazza Maggiore (x est, z sud). **OSM** = Overpass interrogato il 26/12/2026 (base dati del 26/12/2026). **Dati gioco** = `data/t/*.json`, misurato il 26/12/2026. **Non fatto:** Street View e Mapillary non sono stati guardati (vanno a mano, nel Chrome dell'utente); nessun caricamento del gioco (il PC dell'utente si impalla): «com'è oggi» viene dai dati, non da screenshot. Vedi «Domande».

## 1. Scheda

Il Quadrilatero è un rettangolo di vicoli pedonali a est di Piazza Maggiore, fra via Rizzoli (nord), via de' Musei / Marchesana (sud) e via Caprarie / Drapperie (est). I nomi sono mestieri medievali: pescivendoli, drappieri, orafi, chiavari ([Bologna Welcome](https://www.bolognawelcome.com/en/places/shopping-places/the-old-market-in-the-quadrilatero)).

| Via | Tracciato (dati gioco) | Lungh. | Larghezza fra le facciate (dati gioco) | Altezze |
| - | - | - | - | - |
| **Pescherie Vecchie** | (57,6) → (65,7) → (83,11) → (107,17) → (135,24) → (148,28) → (171,35) | 118 m | 18 m a 90 m (slargo dei Banchi), poi **3,3–5,5 m** da 100 m a 171 m | 12–17 m |
| **Drapperie** | (166,72) → (171,35) → (179,0) → (181,-9) | 82 m | **3,7–4,4 m** | 13–19 m |
| **Clavature** | (58,44) → (95,53) → (125,62) → (166,72) → (234,90) | 182 m | 4–5 m a ovest, **6–6,4 m** a est; slargo a 117 m (Mercato di Mezzo) | 7–19 m |
| **Orefici** | (63,-36) → (113,-25) → (173,-12) → (178,-11) | 118 m | **12 m** (più larga), con palazzo porticato a sud | 10–21 m |
| Vicolo Ranocchi | (107,17) → (111,0) → (116,-24) | 42 m | stretto, collega Pescherie a Orefici | — |
| Via Caprarie | (221,0) → (178,-10) | 45 m | strada, non pedonale | — |


- **V** (dati gioco) tutte pedonali, `paving_stones`, tranne Caprarie (residenziale). Nessuna larghezza esplicita nei dati: il gioco la ricava dal tipo di strada, non dai palazzi. Le larghezze sopra sono quelle reali fra i footprint OSM.

- **V** (dati gioco) piana: dislivello nei dati del terreno trascurabile (centro storico). **S** nessun gradino di rilievo.

- **V** (OSM) niente traffico: vicoli pedonali; **S** carico/scarico di mattina presto con furgoncini (da guardare).

- **V** (OSM, [Bologna Welcome](https://www.bolognawelcome.com/en/places/shopping-places/the-old-market-in-the-quadrilatero)) il mercato vero e proprio è ancora qui: banchi di frutta e verdura, pescherie, salumerie, gastronomie, panifici.

- **V** ([AUSL Bologna, comunicato](https://www.ausl.bologna.it/ufficio-stampa/cartelle-stampa/il-nuovo-mercato-di-mezzo/Comunicato%20stampa%20MercatoDiMezzo-integrato%20AUSL.pdf/@@download/file/Comunicato%20stampa%20MercatoDiMezzo_integrato%20AUSL.pdf)) il **Mercato di Mezzo** è un palazzo ottocentesco fra via Clavature, Pescherie Vecchie e Drapperie, ristrutturato su tre livelli (circa 730 m², piano terra 370 m² con i chioschi), ingressi da Clavature e da Pescherie Vecchie. Orario sui siti turistici: tutti i giorni circa 9:00–24:00 (fino all'1 gio-ven), da confermare. Si chiama come l'antica «via Mercato di Mezzo» (oggi Rizzoli, demolita nel 1909: dato non verificato da due fonti).

- **S** colori: intonaci ocra, rosa, arancio spento; cornici in pietra; mensole in ferro; serrande con scritte; teli bianchi e a righe dei banchi. Da Street View e foto Commons (a mano).

## 2. Com'è oggi nel gioco (dati, 26/12/2026) — da non rifare

- **Esiste:** i tracciati delle 4 vie e di Ranocchi, 79 edifici `house`/`church` nella zona (nessun nome, quasi tutti senza piano terra dedicato `gf`), l'intera Santa Maria della Vita (`lib/places-chiese.js`, x128 z43, interna), Palazzo Re Enzo, Modernissimo, i bar di Piazza Maggiore (`lib/caffe-data.js`), Piazza Maggiore e il Podestà.

- **Esiste, generico:** `tools/build-props.mjs:221` mette cassette, fiori e banchetti lungo le sei vie (uguali ovunque, né pesce né salumi); `tools/build-crowd.mjs:44` fissa la densità di pedoni per le vie (0: 2,2 · 1: 2 · 4: 0,8) e un nodo di folla a (130,40); `lib/portico-trim.js` mette insegne a caso (Forno, Farmacia, Merceria…) sui portici.

- **Portici:** nei dati OSM solo il palazzo a sud di via Orefici (z-36, h 21 m) e gli angoli verso Piazza Maggiore hanno muri `w=1`; **il resto del Quadrilatero non ha portico nei dati**. Quelli veri (Pavaglione, Banchi) sono già in OSM come «Portico del Pavaglione» e «Portici commerciali dei Banchi» (V). Pescherie Vecchie vera: **S** niente portico lungo la strada, solo ai Banchi.

- **Non c'è nulla** su Pescherie Vecchie, Drapperie e Clavature (nessun luogo, interno, insegna, arredo dedicato, nessuna voce in `lib/visitabili.js`): **confermato** (grep su `lib/`, `layers/`, `data/`). Le tre stringhe nei dati sono solo i nomi delle strade.

- **Da controllare (richiede il gioco):** spigoli dei palazzi su strade così strette (3–4 m), muri fantasma sotto i palazzi nuovi, banchi di `build-props` che bloccano il passaggio, ombre nei vicoli.

## 2b. Com'è oggi nel gioco: screenshot (26/12/2026, ore 11, 11 viste, console senza errori)

Riferimento fuori dal repository (`scratchpad/shots/`), da cancellare a lavoro finito.

- **Già bello e vivo, da non buttare:** vie ricostruite con palazzi colorati (arancio, ocra, grigio), persiane verdi, balconi, lampade a fune,
  banchetti di frutta (arance, uva, mele) lungo i muri, passanti, ciclisti, tavolini fuori in via Orefici, tende a righe, pavimento a lastre.
  Il nome della via compare in alto («Via Pescherie Vecchie, area pedonale»).
- **Insegne false e a caso:** «OROLOGERIA», «Profumeria», «…ATURE» ripetute ovunque (`lib/portico-trim.js`), non i negozi veri.
- **Manca:** pesce, ghiaccio, salumi appesi, vetrine vere, nomi veri (storpiati), Mercato di Mezzo.
- **Bug visibile (da correggere nel blocco 1):** in via Clavature, davanti al Mercato di Mezzo (143,62 → 149,46), due **pareti nere piene**
  (una a sinistra, una a destra, alte quanto il palazzo, con un tetto di tenda gigante in legno): la «fessura nera» che c'era già in via delle Moline.
  Probabilmente muro fantasma o facciata senza texture sotto i palazzi nuovi.
- **Le vie sono davvero strette** (3–4 m): si vedono bene muro a muro; la prima persona va stretta.

## 2c. Cosa si vede nella via vera (Google Maps, foto sferica ago. 2019 e foto utente ott. 2016, guardate a mano il 26/12/2026)

Solo due viste e un tratto (Pescherie Vecchie verso est, 90–110 m). **V** per ciò che si vede; **S** per ogni estensione ad altri tratti.
Nessun nome di persona annotato; le immagini restano fuori dal repository.

- **Pavimento:** grandi lastre grigie irregolari, giunti larghi e profondi, superficie consumata (diverso dalle lastre regolari del gioco).
- **Muri:** intonaco rosso mattone e arancio, ocra; bugnato e zoccolo in pietra scura; persiane marroni o verdi.
- **Tende:** teli inclinati rossi/bordeaux e marroni sporgenti sopra i banchi, quasi a toccare il lato opposto; un telo a righe chiare.
- **Lampade:** lanterne su braccio di ferro battuto, a metà altezza dei piani, in coppia sui due lati.
- **Banchi della frutta:** cassette inclinate in legno scuro con cartellini scritti a mano e prezzi, frutta in file (pomodori, uva, pesche, verdure a foglia), in tre o quattro livelli, spesso aperti fin sotto le tende.
- **Dehors:** tavoli alti in legno scuro con sgabelli alti addossati al muro, per tutta la lunghezza (non sedie basse).
- **Insegne:** cartelli rettangolari scuri a bandiera («Pizza al taglio» sull'angolo con l'arco), scritte bianche; serrande metalliche chiare nei negozi chiusi.
- **Arco in fondo:** un arco in muratura attraversa la via sopra la strada verso Drapperie (si vede in lontananza); **S** il passaggio è sotto un palazzo ponte, da verificare con una vista da Drapperie.
- **Gente:** molta; gruppi fermi davanti ai banchi, turisti con lo zaino; la via a tratti si riduce a un corridoio di circa 1,5–2 m fra banchi e dehors.
- **Salumi:** vetrine con prosciutti e culatelli appesi e lavagne di menu all'esterno (viste in anteprima, non per tratto).

**Cose del gioco che non corrispondono:** lastre troppo regolari e chiare; sedie basse al posto degli sgabelli alti; tende troppo piccole e corte; insegne «Orologeria» e simili.

## 2d. Altre viste (Google Maps, foto sferiche ago. 2019 / foto utenti dic. 2020 e dic. 2026, guardate a mano il 26/12/2026)

Sei viste in più, una o due per via. Nessun nome di persona annotato; immagini fuori dal repository.

- **Drapperie** (dic. 2020, ago. 2019): **tende verdi** scure a falda lunga sopra i banchi; banchi di frutta e verdura con cassette e cartellini; paletto rosso e bianco con
  catena davanti ai banchi; pavimento a **lastre rossastre/arancio** (bagnate, quindi scure); insegna rotonda rosa luminosa e scritte a neon sopra le vetrine; un
  **portone ad arco in legno scuro** con battenti ad anello di ferro e portoncino con tracce di ruggine e graffiti; targa «Ditta A.F. Tamb…» con «VIA DRAPPERIE» in bianco
  su blu; vetrina con cartello «Fuori tutto» (negozio in chiusura, 2020).
- **Clavature** (ago. 2019): via di circa 6 m con **lastre rosa-terracotta** irregolari; **sporti in legno** (travi e mensole) sui palazzi di destra, ocra e rosso; dehors con tavoli
  di metallo grigio e sedie, **grandi ombrelloni color crema**, vasi con piante; insegne a bandiera in ferro; serrande grigie; portico a volta in fondo, illuminato di notte.
- **Mercato di Mezzo** (dic. 2026): **insegna «MERCATO DI MEZZO»** in lettere bianche di serif maiuscolo su fascia marrone scuro, con un piccolo stemma a sinistra; ingresso con **vetrine
  grandi e porte a vetri**; dentro: **soffitto di vetro e acciaio** (lucernario alto), una lunga sala con **banconi di legno e sgabelli alti** a più file, chioschi con banco vetrato
  (affettati, pasta fresca, panini), pavimento chiaro; addobbi natalizi. Orario su Maps: aperto fino alle 24 (anche a Santo Stefano). **V** (Maps, 26/12/2026).
  Fuori, dalla via: facciata di mattoni rossi con finestre ad arco e un oculo (**S**, da una miniatura).
- **Orefici** (ago. 2019): via più larga; pavimento a **lastre grigie** con **stelle di pietra/ottone incastonate** (Strada del Jazz: stelle dedicate a musicisti), file di
  **biciclette parcheggiate** lungo il muro, **serrande metalliche con graffiti**, cavi elettrici sospesi, dehors con tende e ombrelloni bianchi, palazzi color mattone e ocra.

**Da aggiungere in gioco (nuovo rispetto al piano):** stelle del jazz nel pavimento di Orefici (come targhe a terra, calpestabili); portone ad arco con battenti ad anello a Drapperie;
tende verdi su Drapperie e rosse su Pescherie; sporti in legno sui palazzi di Clavature; lucernario di vetro nel Mercato di Mezzo; sgabelli alti nei banconi.

## 2e. Viste di Street View mandate dall'utente (Google Street View ufficiale, lug. 2018 e ott. 2024)

Cinque schermate incollate in chat dall'utente il 26/12/2026; riferimento fuori dal repository.

- **5 Via Drapperie (ott. 2024):** parete in intonaco **giallo senape** scrostato; **portale monumentale ad arco** con una cornice di pietra a **fascia decorata** (motivo a rilievo continuo); dentro un
  **androne con volte a crociera bianche** e pareti arancio, usato come **fioraio** (fiori e piante che escono sulla strada, due o tre gradini); a sinistra una **targa tonda scura** sul muro
  (testo illeggibile: **non inventarlo**, solo una targa generica) e un banco di verdure (porri, peperoni, carciofi); scaffale verde con fiori a destra; tenda verde; lampada con faretto fissata al muro.
- **10 Via Drapperie (lug. 2018):** via di circa 3,5 m, **lastre grigio-blu**; **lampione a braccio di ferro battuto molto lavorato**; vetrine con intonaco arancio e tende verdi e rosse; a destra un palazzo con
  **grandi sporti ad arco in muratura** (barbacani) sopra il negozio; scritte moderne sulle vetrine.
- **3 Via Pescherie Vecchie (ott. 2024), angolo con Vicolo Ranocchi:** intonaco **salmone/terracotta scrostato**, con **tag bassi** sul muro; **cartello ovale nero «PIZZA AL TAGLIO»** con freccia, a bandiera su braccio di
  ferro; insegna rossa «PANE & PASTA» con lettere dorate; **targa bianca «VICOLO RANOCCHI»** con numero blu; **persiane verdi**; **tavoli alti** con **sgabelli alti** di legno e metallo bianco; pavimento a
  lastre/ciottoli irregolari rossastri; cavalletto con foto di tortelli; molta gente.
- **1 Vicolo Ranocchi (ott. 2024):** vicolo di circa 3 m, **pavimento rosso a mattoni/pietra irregolare**; **tenda a bracci bordeaux molto grande**; tavoli di legno con tovaglie a quadretti rossi e sgabelli; insegna
  scura con lettere arancio corsive; porte a vetri con scaffali illuminati; lavagna del menu; cartelli a bandiera su ferro battuto.
- **Vicolo Ranocchi, locale con salumeria (ott. 2024):** banco vetrato con **formaggi** (forme), **cestini e salumi appesi**, bottiglie, un'**affettatrice rossa d'epoca** in vetrina; **festoni di verde e lucine** a
  sfera sotto la tenda; lavagne; tavoli alti e sgabelli bianchi.

**Cosa cambia nel piano:** il Vicolo Ranocchi diventa una **mini-zona di dehors** (tende bordeaux, tavoli a quadretti, lucine) e va fatta con cura; i pavimenti sono **diversi per via** (rossastro in Ranocchi, grigio-blu in
Drapperie); le insegne vere si fanno **ovali a bandiera**; l'androne di Drapperie 5 (fioraio) è una **cavità con volte** da modellare; targa tonda: solo generica.

## 3. Raccolta (stato)

| Fonte | Stato |
| - | - |
| OSM (negozi, civici, orari, altezze) | **fatto** 26/12/2026 (elenco al punto 4) |
| Open data portici del Comune | già usati per 4 vie; **da guardare** per il Quadrilatero (CC BY 4.0) |
| Bologna Welcome, AUSL, guida «botteghe storiche» della Città metropolitana | **letti i risultati di ricerca**, non le pagine intere |
| Wikipedia / Commons | nessuna categoria dedicata a Pescherie Vecchie; da cercare «Quadrilatero» e «Mercato di Mezzo» (foto CC BY-SA, solo riferimento) |
| Mapillary | **da fare** (Chrome dell'utente) |
| Street View / foto utenti su Google Maps | **fatto** il 26/12/2026: Pescherie (2 viste, sezione 2c), Drapperie, Clavature, Orefici, Mercato di Mezzo (sezione 2d). Sezione 2e: viste mandate dall'utente (Drapperie 5 e 10, Pescherie 3, Ranocchi). Mancano: l'arco fra Pescherie e Drapperie; i piani alti del Mercato di Mezzo non si fanno |


Ogni dato non OSM va marcato V solo con fonte e data dello scatto; per ora i colori, le insegne e gli interni sono **S**.

## 4. Schema via per via (civici e attività da OSM, 26/12/2026; **S** che siano aperti)

Nomi dei locali come in OSM; nel gioco vanno storpiati (tabella al punto 8).

**Pescherie Vecchie, da Piazza Maggiore (m 0) a Drapperie (m 118).**

| m | Nord | Sud |
| - | - | - |
| 0–40 | La Baita Formaggi (3a), Salumeria Simoni Laboratorio (3e), Zerocinquantino (3f, bar, Do-Gi 11–24) | Birrina (2), Caffè del Mercato (bar), Zerocinquantello, Baretto, Dante Zanetti (deli) |
| 40–80 | Ceccarelli (8, supermercato), Agnoletto e Gieri (macellerie), Kasbon (10c), greengrocer ×4 (Bardelli e altri), Pescheria del Pavaglione (supermercato) | Ferri (bar), Assud |
| 80–118 | accesso al Mercato di Mezzo (ingresso da Pescherie) | Gilberto (deli), Romanzo / Rossopomodoro (Clavature 12) |


**Drapperie, da Pescherie (m 0) a Caprarie.** Albergo delle Drapperie (5), Drogheria Eliseo (5), Salumeria Simoni (5/2, Lu-Gi 8–13:30 e 16:30–19, Ve 8–19:30, Sa 8–14), Ravioleria Quadrilatero (7b), Atti (6, panificio, Lu-Gi 7:30–19:15), Drappeli (cafe), Antica Aguzzeria del Cavallo (12b).

**Clavature, da Piazza Maggiore a est.** Regina Sofia (1c), Bella Vita (bar), Brooksfield, WP Store, Cinti, Momoni (moda); **Mercato di Mezzo** (w149034518, 12: DeGusto Coop, Centrale del Gusto, L'antica Bottega, Il Forno, DeVino); Woolrich, Diesel, Luciana Conti, Melega (deli), Atipici, Bottega della Luce, Tommy Hilfiger, Rosarose bistrot (18b), Trattoria Gianni (18), Roccati (17a), Panificio Armando Priori (22a), Pam Local (17).

**Orefici.** Bruscè, Fleur du Vin (7), Roberto Caffè (9a), Otello (15), **Eataly Bologna** (19, ex Cinema Ambasciatori, 9–24), Osteria del Podestà (21), Librerie Coop, Venchi (23), Caffè degli Orefici, Murtadella, Tigelleria Tigellino, Coin.

**Vicolo Ranocchi.** La Frasca al Vicolo (4, pub), Osteria del Sole (1d, pub).

## 5. Palazzi importanti (cosa copiare identico)

| Palazzo | Perché conta | Cosa copiare | Dati |
| - | - | - | - |
| **Mercato di Mezzo** | cuore del Quadrilatero, tre livelli | fronte su Clavature, vetrate, corte coperta, chioschi, scala | **S** (da foto) |
| Santa Maria della Vita | già fatta | niente: solo allineare la facciata sul vicolo se serve | esiste |
| Palazzo con portico di via Orefici (z-36) | l'unico con portico qui | numero arcate e altezze da OSM | dati gioco + **S** |
| Albergo delle Drapperie, Eataly (ex Ambasciatori) | facciate riconoscibili | facciata e ingresso | **S** |
| Case Nascentori (w149034529) | storica | facciata | **S** |


Per il resto: **non ricalcare** le facciate, ma partire dai footprint OSM veri, dalle altezze OSM e dai colori da foto.

## 6. Cosa ricreare, in ordine di importanza

1. **Facciate e portici.** Palazzi a 3–4 m l'uno dall'altro: piani terra veri (zoccolo in pietra, vetrine, portoni, serrande) al posto dei generici; archi dove esistono davvero (Orefici, estremi di Pescherie e Clavature).

2. **Il mercato all'aperto.** Banchi di frutta e verdura (cassette, teli a righe, cartellini, bilance), banche del pesce (ghiaccio, vassoi, spigole, cozze, cartellini), carrelli; solo nelle ore giuste (6:30–14:00 e qualche banco il pomeriggio).

3. **Mercato di Mezzo.** Interno al piano terra con i chioschi del cibo (tipi: pasta fresca, pesce fritto, salumi e formaggi, pizza, vino); **solo piano terra** (decisione dell'utente).

4. **Salumerie, gastronomie, panifici e bar** con banco, vetrina rompibile, vetrinette.

5. **Insegne** (nuove, procedurali, con nomi storpiati; niente `portico-trim.js` a caso qui).

6. **Arredo urbano:** lampade a muro su mensola in ferro, cestini, rastrelliere bici, targhe delle vie, dehors dei locali.

7. **Gente e ritmi:** mattina presto (carichi, banchi che si aprono), mezzogiorno (pranzo, code), sera (aperitivo, capannelli fuori dai locali), notte (serrande chiuse, pochi in giro).

8. **Luce di sera:** lanterne, vetrine illuminate, insegne accese, banchi smontati, ghiaccio e acqua per terra dopo il mercato.

**Props nuovi da fare** (procedurali, riusabili): banco del pesce (ghiaccio, cartellini), banco della frutta con cassette e teli a righe, cassa/bilancia, carrello a due ruote, salumi appesi, vetrina con prosciutti e formaggi, lanterna a mensola, cartello del mercato, lavagna del menu, cesta del pane, ombrellone/telo, spugne e secchi, cassette impilate. Esistono già: sedie, tavolini, ombrelloni, cestini, rastrelliere, cassette base (`build-props`).

## 7. Locali visitabili (proposta, da scegliere)

Priorità **subito** (ordine, banco, dehors come negli altri; skill `ricreare-interni`):

1. **Mercato di Mezzo** — piano terra con 5-6 chioschi; si ordina, si mangia in piedi/al tavolo.

2. **Salumeria Simoni** — banco, salumi, assaggio (ordinare un panino).

3. **Atti (panificio)** — banco del pane e dei dolci; si compra.

4. **Pescheria** (invento una «pescheria del Quadrilatero» in base al mercato vero) — banco del pesce, ghiaccio, si compra.

5. **Tamburini/Velocibò** — Caprarie 1, ristorante.

6. **Eataly (ex Ambasciatori)** — solo ingresso e sala al piano terra.

**Dopo:** Rossopomodoro, Osteria del Sole, La Frasca, Venchi (gelato), Caffè Masini, Roccati (cioccolato), Panificio Priori, Ravioleria Quadrilatero. **Solo facciata e vetrina:** moda e negozi chiusi la sera (Diesel, Woolrich, Tommy, Coin…). Voce in mappa nella categoria «Bar e locali» o «Mercati» (da decidere), tinta ambra come gli altri (`lib/visitabili.js`).

## 8. Nomi nel gioco (regola fissa: sempre storpiati, restano veri vie, piazze, palazzi storici e civici)

| Nome vero | Nome nel gioco |
| - | - |
| Mercato di Mezzo | **resta** (è un edificio storico e una via antica) |
| Salumeria Simoni | Salumeria Simeoni |
| Atti | Forno  |
| Tamburini «Velocibò» | Cibo Veloce |
| Eataly Bologna | Eatally Bologna |
| Drogheria Eliseo | Drogheria Eliso |
| Rossopomodoro | Rossopomodorino |
| Osteria del Sole | Osteria del Sale |
| La Frasca al Vicolo | La Frasca al Vicoletto |
| Zerocinquantino / Zerocinquantello | Zerocinquantotto / Zerocinquantino |
| La Baita Formaggi | La Baita dei Formaggi |
| Caffè Masini | Caffè Masino |
| Venchi | Vanchi |
| Roccati | Roccotti |
| Panificio Armando Priori | Panificio Armando Priore |
| Tigelleria Tigellino | Tigelleria Tigellone |
| Murtadella | Murtadellina |
| Ravioleria Quadrilatero | Raviolame vario |
| Pescheria del Pavaglione | Pescheria del Padiglione |
| Melega, Gieri, Agnoletto, Bardelli | Melenga, Gheri, Agnolotto, Bardolli |


Marchi nazionali (Coin, Diesel, Tommy Hilfiger, Mango, Nike, Max Mara…): insegne con altro nome e altro disegno, nessun logo.

## 9. Materiali, vita, graffiti

- **Pavimentazione:** lastre irregolari di pietra chiara, con la canalina centrale (S da foto); oggi lastre grigie uniformi: nuova texture a lastre e giunti, con strisce umide dopo il mercato.

- **Intonaci:** 4–5 tinte (ocra, rosa, arancio, grigio, giallo), zoccoli di pietra, cornici; nuovo set di facciate «Quadrilatero» riusabile per Santo Stefano e Pratello.

- **Soffitti e archi:** volte a crociera nei portici Orefici (S).

- **Vita:** gente 24 ore su 24 con 4 profili (mattina mercato, pranzo, aperitivo, notte). Suoni: voci, banchi, ghiaccio, coltelli, campanelli, saracinesche (da licenza libera; nessun suono scaricato finora).

- **Graffiti:** sulle serrande, fitti ma piccoli: tag e adesivi dei writer, manifesti strappati; **da guardare in foto** prima (colore, densità, altezza). Poco su facciate nobili.

## 10. Distruttibilità (voce per voce)

| Cosa | Come si rompe | Cosa regge | Ripristino |
| - | - | - | - |
| Banchi e cassette | pugni, calci, auto: cadono e rotolano; frutta e ghiaccio per terra | il bancone fisso del mercato | lontano dalla vista |
| Teli e tendoni | si strappano, cadono, bruciano | pali | idem |
| Vetrine, vetrinette | si rompono in pezzi (`lib/panes.js`) | muri | idem |
| Insegne e lanterne | si staccano da sole e a pezzi | mensole di ferro (piegano) | idem |
| Serrande | ammaccate | telaio | idem |
| Cestini, rastrelliere | fisici (`lib/indoor.js`) | — | idem |
| Mercato di Mezzo (interno) | arredi mobili si spostano, chioschi fissi come i banconi | muri e colonne | idem |
| Facciate nuove | si crepano e bruciano come le altre; il razzo apre solo palazzi «house/plain» | monumenti | rigenerate |


**Indistruttibili:** Santa Maria della Vita, Palazzo Re Enzo e simili (luoghi della memoria, `lib/protected.js`).

## 11. Rischi

- Larghezza 3–4 m: la camera in prima persona buca i muri, il giocatore non passa fra banchi e dehors, le persone si incastrano. Mitigazione: banchi alternati su un solo lato, corridoio minimo 1,6 m, dehors ridotti.

- Muri fantasma e doppioni sotto i nuovi palazzi (`ctx.sift`, `b.bare`, `b.gf`).

- Prestazioni: tante facciate e props in pochi metri; strategia: istanze per zona, facciate unite, carico solo da vicino, nessun `discard` nuovo, nessuna luce nuova con ombre (AGENTS.md §7).

- Pedoni e navigatore (`data/navigation.json`) dopo nuovi muri; niente veicoli in queste vie (da tenere).

- Ombre nei vicoli stretti a mezzogiorno (`renderer.shadowMap.autoUpdate` è spento).

- Orari: un locale chiuso alla stessa ora nel gioco e nella realtà; i dati OSM possono essere vecchi.

## 12. Blocchi pubblicabili (stime, una PR ciascuno verso `develop`)

1. **Facciate e piani terra** (4 vie + Ranocchi), insegne con nomi storpiati, lanterne e pavimentazione: circa 2 sessioni.

2. **Il mercato all'aperto:** banchi, pesce, frutta, cassette, teli, props nuovi: 1–2 sessioni.

3. **Mercato di Mezzo (piano terra) e le prime tre botteghe:** 2–3 sessioni.

4. **Gente, ritmi, suoni e luce di sera:** 1 sessione.

5. **Altri locali visitabili e rifiniture:** 2 sessioni.

## 13. Domande aperte per l'utente

1. **Mercato di Mezzo, piano superiore:** sì o no (palazzo su tre livelli, 730 m²)? Io farei prima solo il piano terra.

2. **Locali visitabili:** confermi la lista del punto 7 o ne vuoi altri? Quali sono davvero aperti oggi (OSM può essere vecchio)?

3. **Orari:** il mercato vero chiude verso le 14:00 e riapre in parte il pomeriggio; lo seguo o lo faccio diverso?

4. **Portici:** per il Quadrilatero, il Comune non ne ha: lascio com'è (solo Orefici e gli angoli verso Piazza Maggiore) oppure ne vuoi di più?

5. **Foto:** mi servono a mano, per tratto, queste viste (Street View, poche): Pescherie Vecchie a 20, 50, 80, 110 m (due lati); Drapperie a 20, 50; Clavature all'ingresso del Mercato di Mezzo e a 150 m; Orefici davanti a Eataly. Se non puoi, posso fare solo con le foto libere (Commons, Mapillary).

6. **Gioco:** posso aprire il gioco **una volta sola** per guardare com'è oggi la zona (screenshot per tratto, poi chiudo)?

7. **Pesce:** ok per una pescheria inventata fedele al mercato vero, oppure meglio solo i banchi in strada?

8. **Nomi:** ti vanno bene le storpiature della tabella?

9. **Gente:** densità: più alta di Piazza Maggiore a pranzo e sera (sì/no)?

10. **Props nuovi:** li metto in una cartella riusabile per Pratello e Santo Stefano (sì/no)?

## 14. Crediti e fonti usate fin qui

- © OpenStreetMap contributors (ODbL), query del 26/12/2026.

- [Bologna Welcome](https://www.bolognawelcome.com/en/places/shopping-places/the-old-market-in-the-quadrilatero), [AUSL Bologna](https://www.ausl.bologna.it/ufficio-stampa/cartelle-stampa/il-nuovo-mercato-di-mezzo/Comunicato%20stampa%20MercatoDiMezzo-integrato%20AUSL.pdf/@@download/file/Comunicato%20stampa%20MercatoDiMezzo_integrato%20AUSL.pdf), [guida botteghe storiche](https://www.cittametropolitana.bo.it/botteghestoriche/Engine/RAServeFile.php/f/guida.pdf): solo informazioni, nessun contenuto copiato.


## 2f. Insegne viste (Google Maps, foto guardate a mano il 26/12/2026; nomi storpiati, mai loghi)
Voci aggiunte a `STYLE` in `lib/quadrilatero-styles.js`.
- Drogheria Eliso (vera: Gilberto): **verificato** 26/12/2026. Fascia di legno marrone scuro, lettere in rilievo crema, serif maiuscolo, una riga.
- Vanchi (vera: Venchi): **verificato**. Fascia blu notte, scritta corsiva crema, luci natalizie.
- Roccotti (vera: Roccati): **verificato in parte** (miniatura). Nero con serif maiuscolo oro.
- Eatally Bologna (vera: Eataly): **verificato**. Scuro, bianco sans largo spaziato con sottotitolo.
- Libreria Nanno (vera: Nanni): **verificato**. Fascia nera con serif maiuscolo chiaro, sotto i portici.
- Librerie Coup (vera: Coop Ambasciatori): **supposto** dal rosso dell'interno e della vetrina.
- Rossopomodorino, Signorvini, Macelleria Agnolotto, Pescheria del Padiglione: **supposto** (visto solo l'interno: pescheria con piastrelle verde acqua, macelleria bianca, enoteca scura con rame).
- Non visti: tutte le altre voci di SHOPS (limite di tempo; le ricerche per nome spesso aprono l'elenco, non la scheda).

## 2g. Insegne viste (secondo giro)
Voci aggiunte a `STYLE` in `lib/quadrilatero-styles.js`. Verificato il 26/12/2026 solo quanto segue; il resto e **supposto**.
- Bar Ferro (vero: Bar Ferri, Pescherie Vecchie 12a): scheda trovata, foto = bottiglie, panini, interno. In Street View (foto utente mag. 2019) la via e stretta, coperta da tende verde acqua; la scritta della fascia non si legge. Colori **supposto** (verde acqua).
- Tutte le altre nuove voci (bar, ristoranti, gastronomie, macellerie, fruttivendoli, forni, dolci, vino, gioiellerie, libri, abbigliamento): **supposto** dal tipo di locale e dalla conoscenza della zona. Le coordinate cadono su foto sferiche utente dentro portoni o vie coperte da tende; nessuna fascia leggibile. Per i marchi di abbigliamento: fascia plausibile, nome storpiato, mai logo.
- Da verificare a mano appena possibile: Bar Ferro, Birrona, Caffe del Mercatino, Otelo, Caffe degli Orafi, Bruscello, Giustini, Stringhetto, Carobbi, Armando Priore.

## 15. Stato a fine lavoro (26/12/2026)

| Voce | Stato |
|---|---|
| Facciate, insegne (nomi storpiati), serrande, tende, lanterne, pavimenti per via | fatto, **non verificato a vista** |
| Banchi frutta/pesce, tavoli, sgabelli, sedie (modelli separati e fisici) | fatto; provato a pezzi dall'utente (fisica ok) |
| Mercato di Mezzo (solo piano terra), Salumeria Simeoni, Forno Atto | fatto, non verificato |
| Osteria del Sale, La Frasca, Zerocinquantotto, Raviolame vario, Eatally, Rossopomodorino, Vanchi, Roccotti, Tigelleria | fatto, non verificato |
| Insegne nello stile vero | circa 15 viste su Street View, le altre supposte (2f, 2g) |
| Gente e ritmi, suono di sala | fatto, non verificato |
| Stelle del jazz in Orefici | fatto, posizione inventata (voluto dall'utente) |
| Banchi che si coprono di notte | **non fatto** |
| Cibo Veloce (Caprarie), Caffè Masino | **non fatti** (fuori dalle vie del piano) |
| Arco fra Pescherie e Drapperie | **non c'è** (verificato dall'utente) |
| Prove automatiche | `node tools/smoke-quadrilatero.mjs` passa; `node test/run.mjs` non lanciato |
