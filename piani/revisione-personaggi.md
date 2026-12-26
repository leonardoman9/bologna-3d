# Revisione personaggi, 26 dicembre 2026

Obiettivo del lavoro: protagonista e NPC coerenti con il mondo interattivo di Bologna, maggiore naturalezza e dettaglio vicino alla camera con 45–60 FPS sul MacBook Air M4 e densità elevata. Il ramo è `personaggi-realisme`, basato su `develop`. La verifica del proprietario precede la promozione a `main`.

## Architettura e audit

| Sistema | Stato di partenza e difetti da affrontare | Intervento del primo blocco |
| --- | --- | --- |
| Modelli (`people-avatars`, `people-body`, `bake-people.py`) | 32 Rocketbox MIT, atlante 1280×768, tre LOD, 15 ossa sintetiche e massimo due pesi. Testa e dita collassate in una parte rigida, texture senza mappe di roughness. Le facce hanno espressione fissa. | Variazione della corporatura, dettaglio tessile filtrato e piccolo lobo speculare vicino, scelta dei personaggi in funzione della distanza. |
| Materiali (`people-shader`, `people-view`) | Lambert su tutti i LOD; priorità LOD secondo ordine della lista, anche con una persona più vicina in fondo alla lista. IK e trigonometria rieseguiti per ogni vertice. | Risoluzione IK per istanza, GPU skinning conservato, budget geometrico, priorità ai modelli vicini e quarto LOD derivato dalla mesh bassa con raggruppamento dei vertici per zona UV e ossa oltre 45 m. |
| Locomozione (`people-pose`, `people-look`, `layers/people`) | Passo basato su velocità filtrata, braccia sinusoidali, pavimento rilevato sotto il centro. Cambiando velocità la fase può slittare. | Fase legata alla distanza percorsa, tre cicli CMU delle braccia, correzione del piano per piede, ritorno della fase di oscillazione continuo. |
| Prima persona (`firstperson`, `fp-kit`) | Gambe sinusoidali con traiettoria distinta da NPC, scivolamento sull'appoggio e movimento camera trasmesso ai piedi. CPU skinning anche a corpo fuori vista. | Traiettoria condivisa, componenti laterale/indietro, base del corpo dal pavimento, compressione all’atterraggio, aggiornamento della posa visibile, braccia CMU. |
| Combattimento (`fp-fight`, `fight-data`, `hit-react`) | CMU soggetti 14 e 135, contatto a tempo del colpo, reazioni procedurali a molla con appoggio. Calci contestuali costruiti sul calcio frontale. Possibile degenerazione dell'asse di IK quando l'arto è allineato al bersaglio. | Proiezione robusta dell'asse IK e trasferimento alla fisica da una posa che include il passo. |
| Fisica (`ragdoll`, `getup`, `people-phys`) | Ragdoll a 13 punti, massimo 14 simultanei, 120 Hz; la posa iniziale ignorava il passo GPU e le dimensioni della figura. Lettura del ragdoll azzerava anche i dati estetici. | Punti iniziali da andatura e corporatura, lunghezze individuali delle ossa, dati estetici preservati, fine rialzata esatta. |
| Interazioni (`people-props`, `held-phone`, `fp-kit`, `riders`) | Guinzaglio Verlet, posizione mano stimata senza oscillazione del busto; telefono esterno ignorava il piano rialzato; pose esplicite delle comparse sostituite dall'idle dopo un frame. Veicoli già risolvono mani e piedi su coordinate del mezzo. | Attacco guinzaglio dai punti articolari, telefono all'altezza del pavimento, pose esplicite persistenti, target di presa di bici, passeggino e trolley risolti con lo stesso IK dei veicoli, pavimento dei props e del cane procedurale. |
| Comportamento | Cerchi di conversazione e reazioni contestuali presenti, gesti delle braccia periodici, sguardi e palette variabili. | Inviluppo di gesti e respirazione variati nel tempo, andature individuali. |
| Visuale terza persona | È la visuale fotografica del gioco, che ferma i controlli; avatar su veicolo visibile nella chase camera. | Identità del protagonista adulto coerente nella foto e nei veicoli. |

## Asset e licenze

- Rocketbox ha rig, viso e quattro livelli di dettaglio originali (115 avatar, MIT). Il rig completo è una base utile per volti e mani in un piccolo pool di personaggi vicini. Fonte: https://github.com/microsoft/Microsoft-Rocketbox
- CMU Graphics Lab offre registrazioni di locomozione e comportamento, riutilizzabili. La conversione BVH di Bruce Hahne è disponibile in https://github.com/una-dinosauria/cmu-mocap. Prove 07_01, 07_04 e 09_11 convertite in coefficienti della fase delle braccia. Le gambe seguono il terreno in tempo reale. Fonte: https://mocap.cs.cmu.edu/
- MakeHuman/MPFB offre mesh, morph e texture core CC0, da valutare per un generatore con età/corporatura e un rig facciale più dettagliato. I singoli asset della comunità vanno verificati. Fonte: https://static.makehumancommunity.org/about/license.html
- Quaternius Universal Animation Library 2, già utilizzata per lo slide, offre clip CC0 utili per confronti di animazioni semplificate. Fonte: https://quaternius.com/packs/universalanimationlibrary2.html

Nessun servizio a pagamento. I dati BVH originali rimangono nella cartella di lavorazione; nel gioco entrano solo i coefficienti delle tre clip con crediti.

## Verifica ripetibile

`node test/gait.mjs` verifica contatto della pianta in fase di appoggio, periodicità, valori finiti della risoluzione e dati inviati alla GPU a velocità 0,1–9,5 m/s.

`URL=http://127.0.0.1:8150/ node test/people-motion.mjs /tmp/people-after` registra screenshot giorno/notte, foto esterna, clip di camminata NPC, knockdown/rialzata, movimento protagonista avanti/laterale/indietro e pugno. Il video è senza audio. Con `INTERACTIONS=1` viene controllata anche la posa con tre props, la seduta e la caduta causata dal contatto con un veicolo. La versione di riferimento è `f5fe170`, servita su 8151. Il test usa Chrome headless con ANGLE Metal, seme iniziale fissato, densità elevata, camera a Piazza Maggiore e risoluzione impostata al 80% da script. In presenza di altri processi grafici, i tempi possono variare. Annotare popolazione, triangoli, draw call, risoluzione, qualità, FPS e 1% low insieme. Il risultato è di prova, da confermare in una finestra normale Retina.

## Risultato misurato del primo blocco

| Scenario | FPS prima | FPS dopo | 1% low prima/dopo | Persone simulate prima/dopo | Triangoli personaggi prima/dopo | Draw call personaggi prima/dopo |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Piazza Maggiore 11:00 | 56,5 | 60,0 | 24,0 / 59,5 | 782 / 783 | 657.312 / 294.860 | 62 / 65 |
| Piazza Maggiore 23:00 | 44,3 | 60,0 | 29,9 / 59,5 | 841 / 841 | 647.647 / 362.520 | 64 / 73 |

Chrome headless ANGLE Metal Apple M4, buffer 1024×570, qualità 2, densità 3. Gli FPS risultano limitati dal refresh a 60 Hz. Il budget di 250.000 triangoli del layer resta superato nelle folle di massima densità, soprattutto di notte, perché viene riservato il livello minimo a ogni persona e si garantisce dettaglio nelle immediate vicinanze. Il quarto LOD ha ridotto la geometria senza ridurre la quantità di passanti. Le draw call del layer sono cresciute a causa di un ulteriore livello di dettaglio; le draw call complessive sono passate da 803 a 800 di giorno e da 810 a 806 di notte.

La registrazione mostra un NPC camminare, cadere e rialzarsi, il movimento in prima persona e la foto esterna. Sono passati i controlli automatizzati di IK, camminata, ragdoll, rialzata, pose esplicite (bere/sedersi), tre props, contatto veicolo e assenza di errori in console. La prova della presa verifica la soluzione della posizione e la geometria finita; le dita non hanno ancora una rig indipendente. La registrazione precede il piccolo ritocco finale alla rotazione del polso sui props.

I risultati numerici sono in `piani/revisione-personaggi-benchmark.json`. Video e screenshot locali: `/private/tmp/bologna-work/personaggi-evidence/`. I test precedenti con processi grafici concorrenti hanno misurato valori più bassi, quindi non estendiamo questa misurazione alla finestra Retina.

## Blocchi successivi

- Pool limitato di rig ad alto dettaglio per protagonista e NPC vicini, con occhi, mandibola, dita e blendshape del volto. Verifica visiva di mesh e texture, collo e mani, LOD senza pop, prestazioni a parità di popolazione.
- IK completa in tre dimensioni per i gradini alti, mutamenti rapidi di direzione, salto, atterraggio, vault e corsa con ostacoli. Verificare che ogni punto del piede sulla superficie sia stabile, anche nel passaggio tra clip.
- Combattimento completo con hitbox di arti e interazione del piede/pugno con la superficie reale, più variazioni di colpi, posture di parata e schivata. Terza persona durante il gioco richiede una visuale attiva e una posa completa sincronizzata con le clip, distinta dalla foto statica esistente.
- Mani e oggetti con vincolo di presa per borse, biciclette spinte, trolley, passeggini, cibo, sigarette, telefoni e armi. Montaggio e discesa dai mezzi, porte, postura in cabina, trasporto in spalla e trascinamento vanno controllati in movimento e su pendenze.
- Stato di affaticamento e panico, osservazione di interlocutori, piccole espressioni facciali e movimento secondario economico. Validare interni, treni/stazione e mezzi pubblici, piazze affollate giorno e notte.
- Misurazione in finestra reale a risoluzione Retina del MacBook Air, con GPU timer quando esposto e profiler CPU per layer, senza concorrenza di altri processi grafici. La sola frequenza di rendering in headless non dimostra l'obiettivo di 45–60 FPS.
