## Riassunto per l’autore

1. Il ribaltamento sembra finto perché l’auto viene spostata da una fisica e fatta girare da un’altra.
2. Nella versione che hai provato, anche un colpo al centro dell’auto la fa saltare e ruotare.
3. La versione nuova migliora gli urti, ma conserva il problema principale.
4. Ho verificato che basta mezzo grado d’inclinazione in più per provocare uno scatto nella rotazione.
5. Ho trovato anche un urto contro un muro che aumenta l’energia dell’auto.
6. Oggi un marciapiede può far inciampare l’auto anche dove non esiste un gradino reale.
7. Per ottenere un risultato credibile, ruote, carrozzeria e ostacoli devono interagire nella stessa simulazione.
8. Conserverei la risposta di acceleratore, sterzo, freni e derapata che ti piace già.
9. Aggiungerei un controllo limitato in volo e la possibilità di raddrizzarsi dondolando, come in GTA V.
10. Consiglio di cambiare l’architettura della fisica delle auto attive, prima di spendere altro tempo a ritoccare le costanti.

---

# 1. Che cosa rende credibile GTA V

## Quello che è documentato

Il riferimento pubblico più utile è il [GTA 5 Metadata Glossary di GTACars](https://gtacars.net/gta5/glossary), curato da Broughy1322 e dagli esperti della community. Descrive i parametri esposti da `handling.meta`.

È documentazione della community. Non costituisce una specifica ufficiale dell'algoritmo interno di Rockstar.

| Parametro | Significato documentato | Applicazione a Bologna |
|---|---|---|
| `fMass` | Massa in kg, rilevante soprattutto negli urti. | Un camion deve spostare facilmente un'utilitaria. |
| `vecCentreOfMassOffset` | Posizione del baricentro rispetto al centro del modello. | Il peso effettivo può essere più basso, avanzato o arretrato rispetto al centro geometrico. |
| `vecInertiaMultiplier` | Resistenza alla rotazione separata sui tre assi. | Un'auto può essere agile nello sterzo e pesante nel ribaltamento. |
| `fTractionCurveMax` | Aderenza di picco degli pneumatici. | Determina quanto lateralmente può accelerare prima di scivolare. |
| `fTractionCurveMin` | Aderenza residua in scivolamento. | Permette una derapata progressiva. |
| `fTractionCurveLateral` | Intervallo angolare di deriva degli pneumatici. | Determina come si passa dalla tenuta allo scivolamento. |
| `fSuspensionForce` | Rigidezza delle sospensioni. | Determina quanto si comprime la sospensione sotto carico. |
| `fSuspensionCompDamp` e `ReboundDamp` | Smorzamento distinto in compressione ed estensione. | Permette un assestamento credibile dopo un urto. |
| `fSuspensionUpperLimit` e `LowerLimit` | Corsa disponibile delle sospensioni. | Una ruota può comprimersi o perdere il contatto. |
| `fAntiRollBarForce` | Accoppiamento delle sospensioni sui lati opposti. | Controlla l'inclinazione della carrozzeria in curva. |
| `fRollCentreHeightFront/Rear` | Altezza dei centri di rollio anteriore e posteriore. | Influenza il braccio con cui le forze laterali inclinano il corpo. |

In GTA V gli assi dichiarati per l'inerzia sono X beccheggio, Y rollio, Z imbardata. In Bologna, con Y verticale e il muso verso −Z, diventano rispettivamente **X, Z, Y**.

È documentata anche la possibilità di correggere l'orientamento in aria e riportare sulle ruote un'auto capovolta usando i comandi direzionali. La descrivono sia la [guida di Gamepressure](https://www.gamepressure.com/gtav/cars-motorcycles-how-to-use/zd55b1) sia la [recensione originale di Stevivor](https://stevivor.com/reviews/grand-theft-auto-v/).

Non ho trovato una specifica pubblica affidabile che descriva esattamente il calcolo degli impulsi, degli pneumatici e del recupero automatico di GTA V.

## La mia interpretazione del risultato da ottenere

Il comportamento che riprodurrei in Bologna è questo.

### A. Il peso si sente prima dell'incidente

Accelerando si comprime il retrotreno. Frenando si carica l'avantreno. In curva si caricano le ruote esterne.

Il trasferimento laterale di carico, in prima approssimazione, vale:

\[
\Delta F_z = \frac{m\,a_{\mathrm{lat}}\,h}{T}
\]

Dove `T` è la carreggiata e `h` l'altezza del baricentro.

Su un'utilitaria da 1.200 kg, con baricentro a 55 cm, carreggiata di 1,51 m e accelerazione laterale di 8 m/s², passano circa **3.500 N dal lato interno a quello esterno**.

Questa differenza deve influenzare contemporaneamente:

- compressione delle sospensioni;
- capacità delle gomme di tenere;
- inclinazione della carrozzeria;
- possibilità che le ruote interne si sollevino.

### B. Normalmente l'auto scivola prima di ribaltarsi

Un indicatore fisico utile è lo **Static Stability Factor**, utilizzato dalla NHTSA:

\[
SSF = \frac{T}{2h}
\]

È una misura geometrica approssimata dell'accelerazione laterale, espressa in g, necessaria per portare il veicolo al limite di ribaltamento quasi statico.

| Mezzo esemplificativo | Carreggiata | Baricentro | SSF |
|---|---:|---:|---:|
| Sportiva | 1,74 m | 0,44 m | 1,98 |
| Utilitaria | 1,51 m | 0,55 m | 1,37 |
| SUV | 1,63 m | 0,69 m | 1,18 |
| Furgone | 1,71 m | 0,81 m | 1,06 |
| Camion | 1,96 m | 1,13 m | 0,87 |

Sono esempi calcolati per Bologna. Il metodo e il confronto tra categorie sono documentati nello studio NHTSA [Measured Vehicle Inertial Parameters](https://static.nhtsa.gov/nhtsa/downloads/NRD/Research/pre-2026/sae1999-01-1336.pdf).

Se un'utilitaria ha gomme che tengono circa 0,95 g, su asfalto piano normalmente inizierà a scivolare prima di raggiungere 1,37 g.

È una parte fondamentale della sensazione di realismo.

### C. Il ribaltamento più interessante nasce da un inciampo

L'auto arriva di traverso, le gomme stanno già scivolando, una ruota incontra il bordo di un marciapiede.

La parte bassa viene rallentata bruscamente. Il baricentro continua a muoversi. La sospensione esterna si comprime, le ruote opposte si sollevano e la carrozzeria comincia a ruotare.

La NHTSA descrive questo meccanismo nei suoi studi sui ribaltamenti provocati da ostacoli, compresi cordoli e irregolarità del terreno. [Ricerca NHTSA sui ribaltamenti](https://www-nrd.nhtsa.dot.gov/pdf/BIO/Proceedings/2007_35/35-9.pdf).

La differenza percepibile è che **si vede quale parte dell'auto si è impuntata**.

### D. Un urto può far girare l'auto in tre modi diversi

- Contro il centro della portiera, all'altezza del baricentro, prevale lo spostamento laterale.
- Contro la ruota anteriore, prevalgono rotazione sul piano e possibile inciampo.
- Contro il montante alto, può nascere una rotazione nella direzione opposta a quella prodotta da un colpo basso.

La formula fondamentale è:

\[
\Delta \boldsymbol{\omega}
= I^{-1}(\mathbf r \times \mathbf J)
\]

`r` va dal baricentro al punto dell'urto. `J` è l'impulso. `I` è il tensore d'inerzia.

### E. Ogni appoggio successivo deve consumare energia

Il primo appoggio può avvenire sul pneumatico, il secondo sulla portiera, il terzo sul montante, il quarto sul tetto.

Ogni contatto cambia la velocità e la rotazione. L'auto può fermarsi sul fianco, tornare sulle ruote o continuare a rotolare.

A rendere il tutto convincente contribuiscono anche:

- deformazione locale;
- vetri che si rompono quando toccano;
- scintille durante lo scorrimento;
- rumore distinto di pneumatico, metallo e vetro;
- movimento degli occupanti e della visuale coerente con la carrozzeria.

### F. Il controllo in aria è una concessione al gioco

Per Bologna introdurrei un aiuto intenzionale, separato dalla fisica passiva.

Permetterei al giocatore di correggere moderatamente rollio e beccheggio durante un salto e di accumulare oscillazione quando è fermo sul tetto.

Il gioco dovrebbe continuare a produrre un incidente fisicamente coerente anche lasciando completamente i comandi.

---

# 2. Diagnosi della versione `26a317d`

I riferimenti di questa sezione sono al commit che hai provato.

Per i calcoli uso un'utilitaria rappresentativa della `hatch` procedurale, con massa 1.200 kg, larghezza 1,76 m, lunghezza 4,04 m e altezza 1,47 m.

## 2.1. Ogni colpo laterale diventa una rotazione prestabilita

**`lib/rollover.js:22–27,61–75`**

```js
const GRIP = .45;
```

La formula prende il cambiamento di velocità e lo trasforma in rollio utilizzando la stessa frazione per tutti gli urti.

Con la `hatch`:

- semilarghezza fisica di 0,810 m;
- baricentro a 0,559 m;
- variazione laterale di velocità di 10 m/s.

Il risultato calcolato è:

| Effetto imposto | Valore |
|---|---:|
| Velocità iniziale di rollio | 1,84 rad/s |
| Rotazione iniziale equivalente | 105°/s |
| Velocità verticale aggiunta | 1,04 m/s |
| Energia verticale e rotazionale aggiunta | circa 1.361 J |

Questi risultati sono identici colpendo la portiera in alto, il centro dell'auto o la parte bassa, a parità di variazione di velocità.

**Cosa vede chi gioca:** l'auto sembra conoscere in anticipo il movimento che deve fare dopo il colpo.

Inoltre la formula somma sempre una componente verticale positiva. Anche un urto orizzontale perfettamente centrato può far saltare il veicolo.

## 2.2. L'urto viene prima risolto sul piano e poi reinterpretato

**`lib/driving.js:265–278`**  
**`lib/vehicle-hit.js:71–76,109–122`**  
**`lib/rollover.js:22–39,67–76`**

La collisione sul piano ha già calcolato:

- velocità dopo l'impatto;
- rotazione orizzontale;
- rimbalzo;
- attrito tangenziale.

Successivamente `strike()` aggiunge rollio, beccheggio e velocità verticale.

Questa operazione non contiene un bilancio complessivo dell'energia del contatto.

È importante distinguere due problemi. Non ho trovato una semplice duplicazione permanente della velocità orizzontale, perché questa viene poi riscritta. Ho trovato invece **due risoluzioni parziali dello stesso incidente**, che possono produrre energia e momento angolare incompatibili.

## 2.3. Si aggiunge anche un secondo sobbalzo artificiale

**`lib/driving.js:128,217–220,278`**

`hurt()` produce un movimento verticale e un rollio casuale. `jolts()` li trasferisce al corpo cannon-es.

Con un urto sufficientemente forte, la sola componente verticale aggiuntiva raggiunge:

\[
0,8 \times 0,8 = 0,64\ \mathrm{m/s}
\]

Questa si somma alla velocità verticale già prodotta da `strike()`.

Nell'esempio precedente si può arrivare a circa **1,68 m/s verso l'alto**, prima della risposta delle sospensioni.

**Cosa vede chi gioca:** un effetto da molla o da giocattolo, diverso anche ripetendo lo stesso incidente.

La versione nuova corregge in parte questo punto.

## 2.4. La strisciata è governata da una frenata esponenziale

**`lib/rollover.js:42,81–85`**

L'attrito tra carrozzeria e strada è disabilitato. La velocità viene ridotta artificialmente con:

\[
v(t)=v_0 e^{-1,5t}
\]

Con velocità iniziale di 18 m/s, circa 65 km/h:

| Modello | Spazio teorico di arresto |
|---|---:|
| Smorzamento della vecchia versione | 12 m |
| Attrito radente con μ = 0,45 | 36,7 m |

Dopo un secondo, la vecchia versione è già scesa da 18 a circa 4 m/s.

**Cosa vede chi gioca:** la macchina viene frenata violentemente appena si cappotta e poi si trascina lentamente.

Inoltre lo smorzamento dipende dalla quota del baricentro, quindi può intervenire anche prima che la carrozzeria abbia realmente toccato terra.

## 2.5. Le sospensioni non determinano la traiettoria

**`lib/rollover.js:31–39,94–99`**

Le ruote cannon-es hanno `frictionSlip: 0`.

Il percorso dell'auto viene deciso da `driving.js`, mentre la simulazione verticale riceve una ricostruzione delle accelerazioni già avvenute.

Una ruota può perdere il contatto senza che quella perdita riduca direttamente la forza disponibile per sterzare.

È questo uno dei motivi per cui si percepisce una separazione tra la guida e l'incidente.

---

# 3. Diagnosi della versione nuova

La nuova implementazione contiene miglioramenti sostanziali:

- elimina `strike()` dal percorso principale delle auto;
- introduce la quota dell'urto;
- tiene conto dell'inerzia del corpo;
- limita l'energia aggiunta alla rotazione;
- introduce attrito dipendente dai contatti della carrozzeria;
- elimina parte dei sobbalzi casuali;
- aggiunge una batteria di prove automatiche.

La conserverei come termine di confronto e come fonte di test. Non la userei come architettura definitiva.

## 3.1. Il difetto principale rimane la doppia autorità sul movimento

**Gravità: critica**

**`lib/driving.js:113–130,142–201`**  
**`lib/vehicles-ai.js:282–294`**  
**`lib/rollover.js:43–57`**  
**`lib/vehicle-hit.js:155–164`**

Ogni fotogramma il corpo viene riportato alla posizione e velocità orizzontale decise altrove:

```js
b.position.x = v.x;
b.position.z = v.z;
b.velocity.x = v.vx;
b.velocity.z = v.vz;
```

Poi cannon-es fa avanzare nuovamente quel corpo.

Le coordinate X/Z risultanti dalla simulazione vengono ignorate. Solo in alcune condizioni vengono recuperate le velocità.

### Prova numerica

Ho eseguito un calcolo isolato con il codice attuale di `tumble()`, imponendo un impulso equivalente a 9 m/s su una `hatch` da 1.200 kg.

Dopo un passo di 1/120 s:

| Variabile | Risultato |
|---|---:|
| `v.vx` | 9 m/s |
| `body.velocity.x` | 9 m/s |
| `v.x` | 0 m |
| `body.position.x` | 0,075 m |

Quindi l'impulso orizzontale registrato da `struck()` non produce automaticamente 18 m/s. La sottrazione a `rollover.js:39` evita quella duplicazione.

Il problema è che esistono due posizioni e che una delle due viene periodicamente scartata. A 100 km/h e 60 fps, un fotogramma vale già 46 cm.

Finché il mondo cannon-es contiene un piano infinito, lo scarto è relativamente nascosto. Appena vi si aggiungessero muri o altri veicoli, diventerebbe un problema immediato.

## 3.2. Ho riprodotto lo scatto dell'imbardata

**Gravità: critica**

**`lib/rollover.js:43–57,113–115`**  
**`lib/vehicles-ai.js:290–292`**  
**`lib/vehicle-hit.js:160`**

La soglia è:

\[
\arccos(0,9)=25,842^\circ
\]

Sopra `up = .9`, l'orientamento orizzontale viene imposto e la velocità angolare verticale viene azzerata.

Sotto la soglia, cannon-es integra la rotazione. Per un'auto del traffico, subito dopo, `advance()` aggiunge ancora `v.w * h` all'angolo letto dal corpo.

Ho provato i due percorsi con un corpo isolato in aria, velocità di rotazione di 1 rad/s, fotogramma di 1/60 s, senza urti.

| Inclinazione iniziale | Angolo dopo `tumble()` | Angolo dopo `advance()` |
|---|---:|---:|
| 25,78° | 0° | 0,955° |
| 26,36° | 0,953° | 1,906° |

**Mezzo grado d'inclinazione cambia quasi del doppio l'angolo risultante del primo fotogramma.**

Nei fotogrammi successivi rimane uno scarto di fase. Ho verificato che la velocità visuale non continua a raddoppiare indefinitamente.

Per l'auto guidata il percorso è diverso. A `driving.js:146` viene applicato uno smorzamento aggiuntivo dell'imbardata quando si supera la soglia.

Il giocatore e il traffico hanno quindi risposte differenti alla stessa situazione fisica.

## 3.3. Un muro può aggiungere energia

**Gravità: critica**

**`lib/driving.js:274–279`**

Il codice calcola la velocità tangenziale del punto di contatto, applica una forza tangenziale alla traslazione, ma aggiorna la rotazione solamente con la componente normale:

```js
v.r += j * arm / I;
v.vx += f * tx;
v.vz += f * tz;
```

Manca il momento dovuto a `f`.

### Controesempio verificato con il metodo `wall()` del branch

- Massa di 1.200 kg.
- Muso a 2,02 m dal centro.
- Velocità laterale di 2 m/s.
- Avvicinamento al muro di 0,5 m/s.
- Rotazione di 2 rad/s.
- Contatto al centro del muso.
- Muro fermo.

| Grandezza | Prima | Dopo |
|---|---:|---:|
| Velocità laterale | 2,000 | 2,2065 m/s |
| Velocità normale | −0,500 | +0,090 m/s |
| Rotazione | 2,000 | 2,000 rad/s |

La variazione di energia cinetica è:

\[
\Delta E =
\frac{1200}{2}
(2,2065^2+0,09^2-2^2-0,5^2)
=\mathbf{+376,05\ J}
\]

Il muro aggiunge 376 J all'auto, mentre la registrazione dell'urto dichiara 145 J dissipati.

Questo è un difetto concreto già presente nella risposta sul piano. Il limite `TURNS` non può correggerlo.

**Cosa vede chi gioca:** un'auto che strisciando contro un muro può ricevere una spinta laterale inattesa.

## 3.4. `TURNS` limita il risultato senza risolvere il contatto tridimensionale

**Gravità: alta**

**`lib/rollover.js:18,72–85`**  
**`lib/blow.js:29–38`**

`TURNS = .2` permette di utilizzare per la rotazione al massimo il 20% dell'energia attribuita all'urto.

Il bilancio è un passo avanti, ma il procedimento resta incoerente.

La collisione sul piano calcola prima l'impulso ignorando rollio e beccheggio. Dopo, `land()` riduce il momento applicato, lasciando invariata la traslazione che quell'impulso aveva prodotto.

### Esempio verificato

`hatch`, impulso di 10.800 N·s, equivalente a 9 m/s, applicato a 15 cm da terra.

- Baricentro a 55,86 cm.
- Braccio verticale di 40,86 cm.
- Inerzia di rollio di 418,43 kg·m².

| Calcolo | Velocità di rollio |
|---|---:|
| Impulso completo attorno al baricentro | 10,55 rad/s |
| Dopo la correzione di massa efficace del branch | 7,13 rad/s |
| Dopo il limite `TURNS` | 6,10 rad/s |
| Misurata dopo un passo isolato in aria | 6,09 rad/s |

La velocità lineare rimane sempre 9 m/s.

In un vero contatto, la possibilità del corpo di ruotare modifica anche **quanto impulso si scambiano i due corpi**.

L'impulso normale va calcolato una volta sola:

\[
J_n =
-\frac{(1+e)v_n}
{
m_A^{-1}+m_B^{-1}
+(\mathbf r_A\times\mathbf n)^T I_A^{-1}(\mathbf r_A\times\mathbf n)
+(\mathbf r_B\times\mathbf n)^T I_B^{-1}(\mathbf r_B\times\mathbf n)
}
\]

La velocità del contatto deve includere tutte e tre le componenti di rotazione.

È un lavoro da affidare al risolutore del motore fisico.

## 3.5. La quota dell'urto è ancora una stima molto grossolana

**`lib/blow.js:11–27`**  
**`lib/impact.js:24,32–39`**  
**`lib/vehicle-hit.js:20–25,63–68,118`**

Nella `hatch` utilizzata per i calcoli, `touch()` produce:

| Contatto | Quota calcolata |
|---|---:|
| Muro alto contro la fiancata | 56,60 cm |
| Muro alto contro il muso | 51,45 cm |
| Baricentro | 55,86 cm |

Un muro laterale alto ha quindi un braccio di appena **7,35 millimetri**.

Di conseguenza un'intera categoria di collisioni laterali produce quasi zero rollio diretto, indipendentemente da quale elemento della fiancata abbia incontrato il muro.

Ci sono altri due problemi:

- `touch()` non verifica che due intervalli verticali si sovrappongano realmente.
- `impact.collide()` conosce già `py`, la quota del contatto con un oggetto, ma `push()` ricalcola una quota convenzionale.

Quando l'auto è inclinata oltre `up < .8`, la fiancata viene sostituita da un intervallo verticale approssimato che parte sempre dal terreno. Anche un'auto sospesa può quindi essere trattata come se arrivasse fino all'asfalto.

## 3.6. I cordoli sono ancora in parte inventati

**Gravità: alta**

**`lib/driving.js:236–239`**  
**`lib/vehicles-ai.js:289,301`**  
**`lib/blow.js:40–45`**  
**`lib/treads.js:9–14,37–46,80–94`**

`trip()` usa:

```js
const KERB = .12, HELD = .22;
```

Ogni attraversamento riconosciuto del margine stradale sottrae il 22% della velocità laterale, come se il bordo fosse sempre alto 12 cm.

La presenza dell'ostacolo deriva da `offRoad()`, che consulta il grafo stradale.

Non vengono misurati:

- altezza effettiva del bordo;
- orientamento della faccia;
- ruota che lo incontra;
- velocità normale alla faccia;
- eventuale rampa, passo carrabile o interruzione.

A 15 m/s laterali, la funzione sottrae sempre 3,3 m/s, equivalenti a 3.960 N·s sulla `hatch`.

Il risultato è molto diverso tra bordo assente e bordo rilevato, ma identico tra un marciapiede reale di 3 cm e uno di 18 cm.

Inoltre `driving.js:239` continua a introdurre il sobbalzo verticale e il beccheggio anche senza usare un gradino misurato.

A 10 m/s, nell'esempio della `hatch`, questo aggiunge circa **326 J** tra movimento verticale e beccheggio, partendo da fermo su questi assi.

Bologna possiede già `treads.js` e le informazioni dei pavimenti. Partirei da quelle, aggiungendo la geometria dei bordi dove manca.

## 3.7. Il corpo rigido vede solamente una scatola e un piano

**Gravità: critica**

**`lib/rollover.js:162–184`**  
**`lib/driving.js:248–272`**  
**`lib/vehicle-hit.js:32–68,100–128,136–164`**

Ogni veicolo ha un proprio `CANNON.World`.

Dentro ci sono:

- un piano infinito;
- una scatola;
- quattro sospensioni a raggi.

Il tetto esiste come faccia superiore della scatola. Non esiste un profilo separato per tetto, montanti, cofano e fiancate.

I muri, i pali e le altre auto vengono risolti esternamente usando cerchi o rettangoli sul piano.

Questo produce situazioni come:

| Situazione | Comportamento possibile oggi |
|---|---|
| Auto sul fianco contro un muro | Urta con la larghezza dell'auto ancora dritta. |
| Auto che rotola contro un'altra | Il contatto ignora la velocità del tetto prodotta dal rollio. |
| Auto sopra un'altra | I rettangoli si respingono orizzontalmente anche quando servirebbe un appoggio verticale. |
| Auto che urta una tettoia | Il corpo rigido non ha un soffitto contro cui collidere. |
| Auto sul tetto contro un cordolo | Il contatto dipende dal vecchio ingombro sul piano. |
| Auto che cade su una fiancata | Il bordo squadrato della scatola determina il movimento successivo. |

Un esempio geometrico chiarisce il problema.

Un furgone largo 1,96 m e alto 2,28 m, quando è appoggiato sul fianco, presenta un ingombro orizzontale diverso da quando è sulle ruote. Inoltre il centro geometrico del suo ingombro cambia rispetto al baricentro.

`vehicle-hit.js` continua a utilizzare gli stessi `hw` e `hl`.

**È sufficiente questo a rendere poco convincenti gli incidenti complessi.**

## 3.8. Ci sono tre inerzie diverse per la stessa auto

**`lib/rollover.js:168–171`**  
**`vendor/cannon-es.js:3852–3862`**  
**`lib/driving.js:267,275`**  
**`lib/vehicle-hit.js:70`**

Cannon-es calcola l'inerzia approssimandola con quella della scatola delimitatrice.

Per l'utilitaria esemplificativa ho misurato direttamente:

| Asse | Inerzia cannon-es |
|---|---:|
| Rollio Z | 418 kg·m² |
| Beccheggio X | 1.478 kg·m² |
| Imbardata Y | 1.584 kg·m² |

Per la stessa auto, le collisioni sul piano utilizzano:

| Risoluzione | Inerzia di imbardata |
|---|---:|
| Corpo cannon-es | 1.584 kg·m² |
| Auto contro auto | 1.942 kg·m² |
| Auto guidata contro muro | 2.693 kg·m² |

Il muro utilizza un'inerzia superiore del 70% rispetto al corpo rigido.

Non è necessariamente sbagliato partire dall'inerzia di una scatola come prima approssimazione. Il problema è che **la stessa auto cambia inerzia a seconda della funzione chiamata**.

Inoltre spostare verticalmente la scatola rispetto all'origine in cannon-es non ricalcola automaticamente una distribuzione realistica delle masse. La sua approssimazione usa le dimensioni della scatola delimitatrice.

Motore, ruote, pianale, abitacolo e carico non partecipano separatamente.

## 3.9. Il baricentro dipende troppo dall'altezza grafica

**`lib/blow.js:6`**  
**`lib/rollover.js:122`**  
**`lib/vehicles.js:282–291,296–306,327`**  
**`lib/vehicles-ai.js:55–62`**

La nuova regola è:

```js
H * (H > 1.9 ? .34 : .38)
```

Applicata alle altezze nominali dei modelli produce approssimativamente:

| Mezzo | Altezza nominale | Baricentro risultante |
|---|---:|---:|
| Sportiva | 1,17 m | 0,445 m |
| Utilitaria | 1,47 m | 0,559 m |
| Berlina | 1,44 m | 0,547 m |
| SUV | 1,68 m | 0,638 m |
| Furgone | 2,28 m | 0,775 m |
| Camion | 3,20 m | 1,088 m |

Alcuni di questi valori sono ragionevoli come punto iniziale.

Il difetto evidente è la discontinuità:

- veicolo alto 1,90 m → baricentro a 72,2 cm;
- veicolo alto 1,91 m → baricentro a 64,94 cm.

Un centimetro in più abbassa il baricentro di oltre sette centimetri.

Inoltre i modelli dettagliati possono modificare `v.hw` e `v.hl` conservando altezza e parametri fisici della categoria.

Serve un profilo fisico esplicito, con possibilità di correzione per modello e carico.

## 3.10. Le sospensioni sono sostanzialmente uguali per ogni categoria

**`lib/rollover.js:15–17,53,178–181`**  
**`vendor/cannon-es.js:7389–7413,7435–7466`**

Con `STIFF = 34`, cannon-es moltiplica la rigidezza per la massa totale del veicolo.

Assumendo distribuzione uniforme sulle quattro ruote:

\[
f_n=\frac{\sqrt{4\cdot34}}{2\pi}=1,86\ \mathrm{Hz}
\]

L'abbassamento statico è:

\[
\frac{9,81}{4\cdot34}=7,2\ \mathrm{cm}
\]

Questi due valori sono uguali per sportiva, utilitaria, furgone e camion.

La rigidezza assoluta aumenta con la massa, ma la risposta temporale resta quasi identica.

Anche gli smorzamenti normalizzati sono condivisi.

C'è un'ulteriore particolarità di cannon-es. A `7435` il raggio di ricerca della ruota arriva a `restLength + radius`. Il `maxSuspensionTravel` impostato a 22 cm non equivale automaticamente a 22 cm di estensione realmente disponibile oltre la lunghezza di riposo.

Infine, `PRESS` riduce la forza massima delle sospensioni in base all'inclinazione generale dell'auto.

**Cosa vede chi gioca:** mezzi molto diversi si assestano con una cadenza simile e perdono il sostegno delle sospensioni seguendo una regola comune.

## 3.11. L'attrito nuovo è migliore, ma cambia improvvisamente

**`lib/rollover.js:43–56,90–109`**  
**`lib/driving.js:146,185–186`**  
**`lib/vehicles-ai.js:283–286`**

`rub()` è una delle parti migliori del nuovo lavoro. Usa la forza normale del contatto e limita l'impulso per evitare di invertire lo scorrimento.

Rimangono tre difficoltà:

1. Entra solamente quando `up <= .9`, con una soglia decisa all'inizio del fotogramma.
2. L'aderenza laterale delle ruote passa a `RUBBER = .9`, indipendentemente da categoria, danni e meteo.
3. Prima della soglia, la guida può continuare ad accelerare e sterzare anche con tutte le ruote sollevate.

A `driving.js:148` il controllo che disattiva la trazione in volo riguarda esplicitamente le due ruote.

A `rollover.js:48` `ground` condiziona l'inclinazione prodotta dalle gomme, senza disattivare la trazione già applicata sul piano.

**Cosa vede chi gioca:** durante un salto l'auto può modificare la traiettoria come se fosse ancora sulla strada. Appena si inclina abbastanza, i comandi smettono di funzionare.

## 3.12. Il terreno è inclinato visivamente, ma rimane orizzontale nella simulazione

**`lib/vehicles-ai.js:42–51`**  
**`lib/driving.js:114,132,171`**  
**`lib/rollover.js:167`**  
**`lib/vehicles.js:498–504`**  
**`layers/traffic.js:172`**

La guida e il disegno utilizzano già informazioni sulla pendenza. Cannon-es continua a simulare un piano orizzontale.

Su una pendenza del 10%, la componente della gravità lungo la strada è circa:

\[
9,81\sin(\arctan(0,1))=0,976\ \mathrm{m/s^2}
\]

Un'auto sul tetto, con attrito 0,45 e velocità di 18 m/s, dovrebbe arrestarsi approssimativamente dopo:

| Direzione | Distanza |
|---|---:|
| Salita del 10% | 30,2 m |
| Piano | 36,7 m |
| Discesa del 10% | 47,4 m |

Il mondo di `rollover.js` non conosce questa differenza.

L'aggiunta grafica di `pitch`, `rollS` e della posa sui gradini può inoltre far divergere l'orientamento disegnato da quello che determina i contatti.

Bisogna rispettare l'attuale sistema di terreno a shader, convertendo esplicitamente la posa fisica nelle coordinate locali previste dal progetto.

## 3.13. Il tetto può rompersi mentre l'auto è ancora in aria

**`lib/rollover.js:58–66`**  
**`lib/vehicle-damage.js:9–10,40–46`**

La condizione attuale è:

```js
if (t.up < -.8 && !t.roofed)
```

Ho verificato con un corpo capovolto e baricentro a circa 4,43 m dal suolo che la richiesta di perdita del tetto viene emessa immediatamente.

La perdita effettiva dipende poi dal modello e dalla disponibilità del pezzo.

In ogni caso l'evento è anticipato. Il danno dovrebbe dipendere dal contatto del tetto e dall'intensità dell'urto.

Esiste già `damageRoof()`, che può ricevere danno localizzato.

## 3.14. L'assestamento è ancora in parte deciso dal tempo

**`lib/rollover.js:64–66`**

Per il traffico, la simulazione può terminare dopo:

- mezzo secondo di calma;
- nove secondi con velocità lineare bassa;
- quaranta secondi in ogni caso.

Una macchina ancora in rotazione ma quasi ferma come posizione può quindi perdere il proprio corpo fisico.

Il criterio migliore è lo stato di riposo del corpo, verificato insieme agli appoggi e alla velocità angolare. Un veicolo appoggiato contro un altro deve poter riprendere a cadere se perde quel sostegno.

---

# 4. Decisione di architettura

## Raccomandazione unica: un corpo rigido autorevole per ogni auto attiva, in un mondo Rapier condiviso

Userei **Rapier già presente in `vendor/rapier.mjs`**, senza introdurre dipendenze nuove.

Ho verificato che il progetto contiene:

- `vendor/cannon-es.js`, versione 0.20.0;
- `vendor/rapier.mjs`, indicato nel README come 0.21.0;
- inizializzazione Rapier in `lib/physics.js:242–244`;
- gestione locale di muri, pali, pavimenti e corpi vicini in `lib/physics.js:97–238`.

Il modulo Rapier disponibile espone già le funzioni per proprietà di massa, impulsi in un punto, ricerca di collisioni lungo uno spostamento e CCD.

La [documentazione delle proprietà di massa di Rapier](https://www.rapier.rs/docs/user_guides/javascript/rigid_body_mass_properties/) e quella sulla [rilevazione continua delle collisioni](https://rapier.rs/docs/user_guides/javascript/rigid_body_ccd/) descrivono le funzionalità necessarie.

La scelta di Rapier comporta una migrazione, ma offre un vantaggio concreto per Bologna: la città possiede già un'infrastruttura per raccogliere ostacoli vicini e gestire corpi che dormono.

Non sposterei immediatamente tutte le auto dentro l'attuale mondo dei detriti. Costruirei un mondo Rapier dedicato ai veicoli attivi, condiviso fra loro, riutilizzando la raccolta degli ostacoli.

Il mondo attuale dei detriti ha infatti alcune caratteristiche inadatte alle auto:

- piano orizzontale mobile;
- passo di 1/60 s;
- veicoli rappresentati come ostacoli cinematici;
- limitazione delle velocità dei corpi appena creati;
- arresto degli aggiornamenti quando non ci sono oggetti attivi.

### Architettura proposta

```text
Comandi del giocatore / AI
            │
            ▼
Acceleratore, freni, sterzo, derapata
            │
            ▼
Forze delle quattro ruote
            │
            ▼
┌─────────────────────────────────────┐
│       Un mondo fisico Rapier        │
│                                     │
│  Auto guidata                       │
│  Auto investite o coinvolte         │
│  Veicoli vicini pronti al contatto  │
│                                     │
│  Strada, cordoli, muri, ostacoli    │
│  Contatti tra carrozzerie           │
└─────────────────────────────────────┘
            │
            ▼
Posizione, orientamento, velocità
            │
            ├── Disegno e ruote
            ├── Camera e occupanti
            ├── Danni, vetri e suoni
            └── ctx.movers e traffico
```

Una sola funzione avanza la simulazione. Tutti gli altri sistemi ne leggono il risultato.

## Come mantenere la guida attuale

Questa è la parte più delicata.

Conserverei da `lib/driving.js:153–186`:

- progressività dell'acceleratore;
- curva di accelerazione;
- velocità massima;
- rapporti del cambio;
- risposta dello sterzo alla velocità;
- comportamento del freno a mano;
- progressività della derapata;
- differenze tra veicoli;
- effetti di gomme forate, danni e meteo.

Il modello di guida esistente diventerebbe un **controllore delle forze richieste alle ruote**.

Per esempio, oggi calcola direttamente una velocità di rotazione desiderata:

\[
r_{\mathrm{target}} =
\frac{u\tan(\delta)}{L}
\]

Conserverei lo stesso obiettivo.

La differenza rispetto alla rotazione effettiva determina una richiesta di momento:

\[
M_y =
I_y\frac{r_{\mathrm{target}}-r}{\tau}
\]

Questo momento viene prodotto distribuendo le forze laterali tra avantreno e retrotreno, entro il limite di aderenza delle gomme.

Se le ruote sono in aria, la forza disponibile è zero. Se stanno scivolando, il controllo dispone di meno autorità. Se un urto fa girare l'auto, la guida la recupera progressivamente.

Il controllore non deve scrivere direttamente velocità e orientamento.

### Cosa si rischia di perdere

| Comportamento attuale | Rischio | Protezione |
|---|---|---|
| Sterzo immediato e intuitivo | Auto più lenta a rispondere | Riprodurre la curva temporale dello sterzo attuale. |
| Facilità nelle manovre | Oscillazioni a bassa velocità | Regolazione dedicata sotto 5 km/h. |
| Derapata controllabile | Testacoda più frequenti | Conservare il controsterzo assistito entro l'aderenza disponibile. |
| Freno a mano divertente | Bloccaggio troppo brusco | Riduzione progressiva della tenuta posteriore. |
| Facilità nel salire piccoli gradini | Ruote che si impuntano | Contatto delle gomme con volume e profilo arrotondato. |
| Veicoli molto stabili | Ribaltamenti accidentali | Baricentro, carreggiata e pneumatici calibrati insieme. |

Non prometterei una guida identica al primo tentativo. La proteggerei con prove comparative obbligatorie prima di sostituire quella pubblicata.

## Costo stimato

Stima di sviluppo, senza misure sul Mac:

| Blocco | Giorni di lavoro |
|---|---:|
| Registrazione e confronto della guida attuale | 1–2 |
| Mondo fisico, corpi e profili | 2–3 |
| Sospensioni, gomme e guida | 3–5 |
| Collisioni con la città e il traffico | 3–5 |
| Ribaltamenti, recupero, danni e occupanti | 2–4 |
| Calibrazione, regressioni e prestazioni | 2–4 |
| **Totale indicativo** | **13–23** |

Il rischio maggiore è l'integrazione con la città e la conservazione della guida. Il calcolo della rotazione è una parte relativamente piccola.

---

# 5. Parametri iniziali consigliati

I valori seguenti sono **proposte per Bologna**, ricavate dalle dimensioni e dalle prestazioni già presenti nel progetto, da formule fisiche e dagli ordini di grandezza delle misure NHTSA.

Non sono valori ufficiali di GTA V e non costituiscono misure sperimentali dei singoli modelli.

## 5.1. Massa, baricentro e geometria

| Categoria | Massa kg | Massa iniziale | Baricentro m | Carreggiata iniziale | Passo |
|---|---:|---:|---:|---:|---:|
| Utilitaria | 900–1.300 | 1.200 | 0,48–0,58 | 1,51 | 2,52 |
| Sportiva | 1.250–1.700 | 1.480 | 0,38–0,49 | 1,74 | 2,76 |
| Berlina | 1.350–1.800 | 1.500 | 0,50–0,60 | 1,57 | 2,78 |
| SUV | 1.650–2.300 | 1.850 | 0,62–0,78 | 1,63 | 2,70 |
| Furgone | 1.900–3.500 | 2.300 | 0,72–0,95 | 1,71 | 3,27 |
| Camion | 5.000–12.000 | 7.000 | 0,95–1,35 | 1,96 | 4,55 |

Terrei inizialmente le masse e i passi di `lib/vehicles.js:296–306`.

La carreggiata va ricavata dai centri effettivi delle ruote.

Oggi la `hatch` presenta già una differenza:

- ruote disegnate a `hw - .125`, quindi carreggiata di 1,51 m;
- sospensioni a `hw * .92`, quindi carreggiata di 1,619 m;
- posa sui gradini a `hw * .84`, quindi carreggiata di 1,478 m.

Riferimenti in `lib/vehicles.js:71,104`, `lib/rollover.js:122,179` e `lib/treads.js:60`.

Serve un solo dato.

Per la distribuzione statica del peso partirei da:

- utilitaria 60% davanti;
- sportiva 45–50% davanti;
- berlina 54–57% davanti;
- SUV 53–56% davanti;
- furgone 52–58% davanti a vuoto;
- camion 40–50% davanti, dipendentemente dal carico.

Sono ipotesi di taratura. Vanno corrette quando si conoscono motore e distribuzione dei volumi del modello specifico.

## 5.2. Inerzia separata per asse

Userei il metodo di normalizzazione descritto nelle figure 7–9 dello [studio NHTSA sulle proprietà inerziali](https://static.nhtsa.gov/nhtsa/downloads/NRD/Research/pre-2026/sae1999-01-1336.pdf).

\[
I_{\mathrm{roll}}=k_r\,m(T/2)^2
\]

\[
I_{\mathrm{pitch}}=k_p\,m(L/2)^2
\]

\[
I_{\mathrm{yaw}}=k_y\,m(L/2)^2
\]

Intervalli iniziali di inerzia in kg·m², calcolati attorno alle masse e geometrie iniziali:

| Categoria | Rollio Z | Beccheggio X | Imbardata Y |
|---|---:|---:|---:|
| Utilitaria | 400–500 | 1.500–1.800 | 1.700–2.000 |
| Sportiva | 560–760 | 2.100–2.650 | 2.400–2.950 |
| Berlina | 550–710 | 2.300–2.850 | 2.600–3.150 |
| SUV | 780–1.030 | 2.750–3.500 | 3.050–3.750 |
| Furgone | 1.150–1.600 | 5.100–6.500 | 5.500–7.000 |
| Camion | 6.000–10.000 | 29.000–42.000 | 34.000–48.000 |

Per la `hatch` partirei concretamente da:

```js
mass: 1200,
comHeight: 0.55,
track: 1.51,
wheelbase: 2.52,
inertia: {
  x: 1638,
  y: 1810,
  z: 445
}
```

Lo studio NHTSA riguarda principalmente veicoli leggeri. I valori della sportiva e soprattutto del camion sono estrapolazioni di progetto.

In Rapier imposterei esplicitamente massa, centro di massa e inerzie principali evitando che i collisori aggiungano nuovamente massa. È un dettaglio importante del modello di massa additivo descritto nella [documentazione Rapier](https://www.rapier.rs/docs/user_guides/javascript/collider_mass_properties/).

## 5.3. Sospensioni

Per ogni ruota:

\[
k=(2\pi f_n)^2m_s
\]

\[
c=2\zeta\sqrt{k m_s}
\]

`m_s` è la massa sospesa sostenuta dalla ruota. Per le stime iniziali ho usato `m/4`. Nell'implementazione va corretta usando la distribuzione del peso.

| Categoria | Frequenza Hz | Rigidezza per ruota kN/m | Smorzamento kN·s/m | Corsa totale |
|---|---:|---:|---:|---:|
| Utilitaria | 1,35–1,60 | 22–30 | 1,5–2,5 | 18–24 cm |
| Sportiva | 1,75–2,05 | 45–61 | 3,1–4,8 | 12–17 cm |
| Berlina | 1,30–1,55 | 25–36 | 1,8–3,1 | 18–25 cm |
| SUV | 1,25–1,50 | 29–41 | 2,3–3,9 | 22–32 cm |
| Furgone | 1,30–1,55 | 38–55 | 3,2–5,3 | 22–32 cm |
| Camion | 1,35–1,60 | 126–177 | 10,7–17,6 | 25–40 cm |

Queste frequenze e corse sono scelte iniziali di taratura. Le rigidezze e gli smorzamenti derivano dalle formule sopra.

Imposterei:

- smorzamento in estensione pari a 1,2–1,5 volte quello in compressione;
- fine corsa progressivo nell'ultimo 15–20% della compressione;
- precarico statico sufficiente a sostenere il veicolo all'altezza grafica corretta;
- nessuna forza di sospensione quando manca il terreno.

La barra antirollio può essere modellata come:

\[
F_{\mathrm{arb}}=k_{\mathrm{arb}}(x_L-x_R)
\]

con forze opposte sui due lati e limiti coerenti con il contatto delle ruote.

Tarerei il risultato cercando queste inclinazioni in curva a 0,8 g:

| Categoria | Rollio desiderato |
|---|---:|
| Sportiva | 1,5–3° |
| Utilitaria | 3–5° |
| Berlina | 2,5–4,5° |
| SUV | 4–6° |
| Furgone | 4,5–7° |
| Camion | 4–7° |

Anche questi sono obiettivi di gioco. Il camion andrebbe provato entro la sua aderenza disponibile.

## 5.4. Gomme e lamiera

La prima fonte per l'aderenza deve essere la guida che l'autore apprezza già.

A `lib/driving.js:186` il massimo laterale senza deriva pronunciata è circa `1.12 * t.grip`.

Quindi:

\[
\mu_{\mathrm{picco}}\simeq\frac{1,12\,t.grip}{9,81}
\]

| Categoria | μ ricavato dalla guida attuale | μ picco proposto | μ in scivolamento |
|---|---:|---:|---:|
| Utilitaria | 1,00 | 0,94–1,04 | 0,72–0,84 |
| Sportiva | 1,19 | 1,12–1,24 | 0,86–1,00 |
| Berlina | 1,05 | 0,98–1,09 | 0,76–0,88 |
| SUV | 0,94 | 0,88–0,98 | 0,68–0,80 |
| Furgone | 0,82 | 0,76–0,88 | 0,60–0,72 |
| Camion | 0,71 | 0,65–0,76 | 0,50–0,63 |

La relazione tra aderenza di picco e scivolamento conserva approssimativamente il rapporto attuale `0.85 / 1.12`.

Userei una curva continua della forza rispetto alla deriva, con saturazione combinata:

\[
\sqrt{F_x^2+F_y^2}\leq\mu F_z
\]

Una gomma che sta usando quasi tutta la propria aderenza per frenare avrà meno capacità di sterzare.

Per i contatti passivi partirei da questi intervalli di calibrazione:

| Materiali | Attrito dinamico μ | Restituzione |
|---|---:|---:|
| Lamiera su asfalto asciutto | 0,35–0,50 | 0,02–0,08 |
| Lamiera su asfalto bagnato | 0,22–0,35 | 0,02–0,06 |
| Carrozzeria contro muro | 0,25–0,45 | 0,05–0,15 |
| Carrozzeria contro carrozzeria | 0,25–0,40 | 0,08–0,20 |
| Cerchio su asfalto | 0,30–0,50 | 0,04–0,12 |

Non ho verificato misure sperimentali specifiche per le superfici di Bologna. Sono intervalli iniziali da regolare attraverso le distanze di arresto e i rimbalzi.

Per la lamiera inizierei da **0,42**, uguale per tutte le categorie con la stessa superficie.

## 5.5. Controllo in aria e recupero sul tetto

Questi valori sono volutamente assistenze di gioco.

| Assistenza | Valore iniziale |
|---|---:|
| Accelerazione angolare in aria, rollio | 2–4 rad/s² |
| Accelerazione angolare in aria, beccheggio | 1,5–3 rad/s² |
| Velocità angolare ottenibile con la sola assistenza | 0,8–1,3 rad/s |
| Tempo senza contatto prima dell'assistenza | 80–150 ms |
| Velocità massima per il recupero sul tetto | 1–2 m/s |
| Frequenza indicativa del dondolio | 0,8–1,4 Hz |

L'assistenza in aria deve applicare una coppia limitata al corpo. Non deve spostare direttamente il baricentro.

Per il recupero sul tetto, userei una coppia proporzionale alla massa e alla geometria:

\[
\tau_{\mathrm{aiuto}} = k\,m\,g\,b
\]

con `b` semicarreggiata e `k` da calibrare inizialmente tra 0,3 e 0,7.

La spinta sarebbe più efficace quando il giocatore asseconda il movimento già iniziato. Alternare correttamente destra e sinistra dovrebbe permettere di superare il punto di equilibrio in qualche oscillazione.

Nessun cambio istantaneo di orientamento. Nessuna oscillazione autonoma senza input.

---

# 6. Piano di implementazione

È un lavoro su più moduli e modifica il sistema fisico comune. Secondo le istruzioni della repository, per l'implementazione seguirei **Spec Kit**, con specifica e piano approvati dall'autore prima del codice.

Lo dividerei così.

## Passo 1 — Congelare il comportamento della guida attuale

**File**

- `test/rollover.mjs`
- nuovo `test/vehicle-handling.mjs`
- nuovo `test/vehicle-reference.mjs`

Registrare sulle sei categorie:

- 0–50 e 0–80 km/h;
- arresto da 50 e 90 km/h;
- raggio di curva a 30, 50 e 90 km/h;
- velocità di risposta allo sterzo;
- slalom;
- derapata con freno a mano;
- velocità persa durante la derapata;
- tempo per riallinearsi.

Conservare riferimenti separati per `26a317d` e per il branch nuovo.

**Criterio per procedere:** avere un confronto numerico ripetibile della guida che si vuole conservare.

## Passo 2 — Introdurre profili fisici e il nuovo corpo

**File**

- nuovo `lib/vehicle-physics-spec.js`
- nuovo `lib/vehicle-world.js`
- `lib/vehicles.js`
- `lib/model-cars.js`
- `lib/physics.js`

Creare un corpo Rapier con:

- massa e inerzie esplicite;
- baricentro specifico;
- collisore inferiore del pianale;
- volume di cofano e muso;
- abitacolo con montanti inclinati;
- tetto più stretto e arrotondato;
- volume del cassone per camion e furgoni.

Userei indicativamente 3–6 forme convesse semplici per automobile.

Il profilo della carrozzeria deve seguire il modello reale abbastanza da evitare che l'auto rotoli come una scatola rettangolare.

Abilitare la nuova fisica dietro un'opzione di sviluppo, lasciando accessibile il percorso attuale.

**Prova:** lasciar cadere il mezzo fermo sulle ruote, sul fianco, su uno spigolo e sul tetto.

## Passo 3 — Implementare le quattro sospensioni

**File**

- nuovo `lib/vehicle-wheels.js`
- `lib/treads.js`
- `lib/vehicle-world.js`

Per ogni ruota:

1. Individuare il terreno.
2. Calcolare corsa e velocità della sospensione.
3. Calcolare forza elastica e smorzamento.
4. Applicare la forza nel punto di contatto.
5. Conservare il carico verticale per il calcolo degli pneumatici.

Userei raggi verticali sul terreno regolare, affiancati da verifiche volumetriche sulla parte anteriore e laterale delle ruote vicino a gradini e bordi.

Un singolo raggio verticale non intercetta adeguatamente un cordolo preso di traverso.

**Prova:** superare un dosso con una ruota alla volta e verificare che la carrozzeria reagisca nella direzione corretta.

## Passo 4 — Trasferire la guida alle forze delle gomme

**File**

- `lib/driving.js`
- `lib/vehicle-wheels.js`
- `lib/vehicle-world.js`

Separare l'attuale `sub()` in:

- lettura dei comandi e risposta del veicolo;
- produzione delle forze richieste;
- risoluzione della simulazione comune;
- lettura dei risultati.

La velocità e l'imbardata del corpo attivo diventano la fonte per `v.vx`, `v.vz`, `v.r` e `v.yaw`.

**Blocco obbligatorio:** se accelerazione, frenata e sterzo non rispettano i confronti del passo 1, la nuova guida rimane sperimentale.

## Passo 5 — Portare nella simulazione il mondo vicino

**File**

- `lib/physics.js`
- `lib/geo.js`
- `lib/treads.js`
- `lib/terrain.js`
- nuovo `lib/vehicle-surfaces.js`

Riutilizzare le griglie della città per raccogliere:

- muri con altezza iniziale e finale;
- pali;
- barriere;
- ostacoli distruttibili;
- marciapiedi esistenti;
- pavimenti;
- soffitti e solai pertinenti;
- rampe e sottopassaggi.

Creare localmente superfici fisiche usando:

\[
Y_{\mathrm{fisico}} =
\text{geo.height}(x,z)
+
\text{pavimento locale pertinente}
\]

La quota del piano deve essere determinata con le funzioni di `geo` appropriate per il veicolo e per il livello fisico.

Il disegno continua a ricevere coordinate compatibili con gli shader attuali.

Eliminare per le auto attive le correzioni grafiche duplicate di pendenza e gradini.

**Prova:** passare sopra e sotto un ponte, contro un parapetto, attraverso un'apertura già distrutta e lungo una pendenza.

## Passo 6 — Unificare gli urti

**File**

- `lib/vehicle-hit.js`
- `lib/blow.js`
- `lib/impact.js`
- `lib/driving.js`
- `lib/vehicles-ai.js`
- `layers/fire.js`
- `lib/weapon-bazooka.js`
- `lib/vehicle-fx.js`

Regola fondamentale: ogni contatto meccanico ha un solo responsabile dell'impulso.

Per le auto attive:

- niente secondo `wall()` che modifica la velocità;
- niente secondo `bounce()`;
- niente `strike()` ricostruito dal cambiamento di velocità;
- niente `trip()` basato sulla percentuale;
- niente `advance()` che integra nuovamente la posizione;
- niente correzione verticale scollegata dal contatto.

Gli urti con oggetti gestiti da altri sistemi dovranno trasferire impulsi uguali e opposti attraverso un'interfaccia comune.

Le esplosioni rimangono forze esterne e vanno contabilizzate separatamente nel bilancio dell'energia.

## Passo 7 — Attivare il traffico solo quando necessario

**File**

- `lib/vehicles-ai.js`
- `layers/traffic.js`
- `lib/vehicle-world.js`
- `lib/pilot.js`
- `lib/flee.js`

| Stato | Simulazione |
|---|---|
| Auto che segue regolarmente una corsia | AI attuale. |
| Auto vicina ma non coinvolta | Rappresentazione cinematica locale. |
| Auto sul punto di subire un impatto | Promozione a corpo dinamico prima del contatto. |
| Auto investita o in movimento libero | Corpo dinamico completo. |
| Auto ferma dopo l'incidente | Corpo addormentato, ancora solido. |
| Auto recuperata e riallineata | Rientro controllato nell'AI. |

La promozione deve conservare posizione, velocità e velocità angolare precedenti.

È importante che avvenga prima dello scambio dell'impulso. Altrimenti una macchina ancora cinematica può comportarsi come un muro di massa infinita.

### Budget iniziale

- Simulazione a 120 Hz con accumulatore comune.
- Due sottopassi a 60 fps, quattro a 30 fps.
- CCD selettivo sui corpi veloci.
- Obiettivo ordinario di 1–6 auto dinamiche.
- Prove di stress con 12 e 24 auto coinvolte.
- Riutilizzo di forme e strutture temporanee.
- Raccolta degli ostacoli dalle griglie già esistenti.

A 130 km/h un'auto percorre 30 cm in un singolo passo di 1/120 s. Per un palo sottile o un cordolo il controllo continuo rimane necessario.

L'obiettivo deve stare nel budget di `CONTRACT.md` di 1,5 ms CPU per il layer. Non ho misurato se il Mac lo consente con questa configurazione.

## Passo 8 — Conservare l'interfaccia esistente

**File**

- `lib/rollover.js`
- `lib/vehicles.js`
- `lib/model-cars.js`
- `lib/riders.js`
- `lib/boarding.js`
- `lib/driving.js`

Trasformerei `rollover.js` nell'adattatore del nuovo sistema.

| Interfaccia | Nuovo significato |
|---|---|
| `v.tip.a`, `p` | Angoli ricavati dall'orientamento fisico. |
| `v.tip.y`, `ox`, `oz` | Posizione dell'origine grafica corretta rispetto al baricentro. |
| `v.tip.up` | Prodotto scalare tra verticale dell'auto e verticale del mondo. |
| `v.tip.ground` | Presenza reale di ruote caricate. |
| `v.tip.roofed` | Contatto effettivo del tetto. |
| `world`, `body`, `car` | Riferimenti alla simulazione e ai relativi adattatori. |
| `com` | Altezza del baricentro nel profilo fisico. |
| `calm`, `time` | Monitoraggio del riposo e della durata dell'attivazione. |
| `upright()` | Informazione per AI, accesso e recupero. |
| `lift()` | Compatibilità con il disegno attuale. |
| `prime()` | Preparazione dell'attivazione del veicolo. |
| `sprung()` | Presenza delle sospensioni fisiche. |
| `tumble()` | Compatibilità con i chiamanti e aggiornamento della posa. |

Il mondo condiviso deve essere avanzato centralmente una volta per sottopasso. `tumble()` non deve avanzarlo nuovamente per ogni singola auto.

Userei direttamente il quaternione del corpo per disegno, occupanti e camera. Gli angoli di Eulero resterebbero disponibili per compatibilità.

Altrimenti, vicino ai 90° di beccheggio, anche l'estrazione attuale con ordine `YXZ` può produrre discontinuità nella rappresentazione dell'orientamento.

## Passo 9 — Aggiungere recupero, danni e sensazioni

**File**

- `lib/vehicle-damage.js`
- `lib/roof-dent.js`
- `lib/vehicle-fx.js`
- `layers/audio.js`
- `lib/driving.js`
- `lib/riders.js`

Usare i contatti effettivi per decidere:

- ammaccatura del tetto;
- deformazione dei pannelli;
- rottura dei vetri;
- distacco delle parti;
- scintille;
- intensità dei suoni;
- contraccolpo della camera.

La camera interna deve restare nell'abitacolo durante tutto l'incidente.

Terrei la camera in terza persona abbastanza stabile da permettere di leggere la rotazione dell'auto rispetto all'orizzonte.

---

# 7. Prove automatiche

## Prima correggere i limiti di `test/rollover.mjs`

Il test esistente è una buona base, ma non dimostra ancora la correttezza energetica dichiarata.

| Righe | Limite |
|---|---|
| `9` | Sopprime globalmente errori e avvisi. |
| `17–21` | Mondo piano simulato, privo delle superfici reali della città. |
| `27–32` | Bilancio energetico che cambia metodo in funzione di `up`. |
| `36–39` | Somma anche `blow.e`, una stima dell'energia dissipata, all'energia disponibile. |
| `52,62,69` | `base: Infinity` disattiva la misurazione della crescita energetica per diverse prove. |
| `59` | Il cordolo è una condizione booleana sulla coordinata X. |
| `62–63` | Il test di caduta aggiunge artificialmente 3 m/s orizzontali per innescare il corpo. |
| `69` | La guida di prova non richiama l'intero aggiornamento reale, compreso `kerb()`. |
| `83` | Una rotazione oltre 60° viene già classificata come ribaltamento. |
| `91` | Il controllo globale dell'energia comprende casi in cui la crescita non è stata realmente calcolata. |
| `92` | Consente un sollevamento del baricentro vicino a due metri anche in scenari ordinari. |
| `96` | Una strisciata con arresto tra 1,5 e 8 secondi è una tolleranza troppo ampia. |

In particolare, un mezzo che arriva a 65° e torna sulle ruote deve essere riconosciuto come un quasi ribaltamento recuperato.

## Matrice di accettazione proposta

Le tolleranze seguenti sono obiettivi progettuali iniziali.

### A. Conservazione della guida normale

| Prova | Scenario | Risultato atteso |
|---|---|---|
| A1 | Accelerazione 0–50 km/h | Tempo entro ±4% rispetto a `26a317d`. |
| A2 | Accelerazione 0–80 km/h | Entro ±5%, per i mezzi che raggiungono 80. |
| A3 | Frenata da 50 e 90 km/h | Spazio entro ±5%. |
| A4 | Curva costante a 30, 50 e 90 km/h | Raggio entro ±5%. |
| A5 | Sterzo improvviso a 60 km/h | Tempo di risposta entro ±10%. |
| A6 | Freno a mano a 70 km/h per 0,8 s | Rotazione finale entro ±8° e velocità residua entro ±8%. |
| A7 | Sterzate alternate a 90 km/h | Nessun ribaltamento delle auto standard su piano asciutto privo di ostacoli. |
| A8 | Auto ferma per 20 s | Spostamento <2 cm, oscillazione residua <0,3°. |

Per A1–A6 bisogna utilizzare esattamente gli stessi comandi e condizioni iniziali nelle due versioni.

### B. Urti e quantità di moto

| Prova | Scenario | Risultato atteso |
|---|---|---|
| B1 | Impulso di 6.000 N·s al baricentro della `hatch` isolata | Δv = 5 m/s ±1%, rotazione <0,02 rad/s. |
| B2 | Stesso impulso 30 cm sopra e sotto il baricentro | Rotazioni di segno opposto, magnitudine entro ±3% da `Jr/I`. |
| B3 | Stesso impulso contro centro e angolo anteriore | Contatto centrale quasi senza imbardata, angolo con imbardata coerente con il braccio. |
| B4 | Due auto identiche, una ferma e una a 36 km/h, contatto centrato, e = 0,15, senza terreno | Velocità finali 4,25 e 5,75 m/s ±0,15. |
| B5 | Auto da 1.200 kg contro camion da 7.000 kg, urto centrale isolato | Quantità di moto totale conservata entro 1%. |
| B6 | Caso radente contro muro descritto sopra | Nessuna crescita dell'energia complessiva oltre la tolleranza numerica. |
| B7 | Auto contro parete frontale a 60 km/h | Nessun ribaltamento senza ostacolo basso o dislivello. |

Per B1–B5 userei prima corpi isolati e gravità disattivata, così da misurare esclusivamente il risolutore degli urti.

### C. Cordoli e ribaltamenti

| Prova | Scenario | Risultato atteso |
|---|---|---|
| C1 | Uscita dalla carreggiata su superficie completamente piana, 60 km/h | Nessun impulso verticale dovuto al cambio di classificazione della strada. |
| C2 | Gradino di 3 cm preso a 30 km/h | Nessuna perdita significativa di controllo. |
| C3 | Cordolo di 12 cm con scivolamento laterale a 20, 30 e 39 km/h | Nessun ribaltamento nelle configurazioni ordinarie previste dal TODO. |
| C4 | Cordolo di 15 cm, ingresso laterale crescente da 40 a 90 km/h | Evidenziare una soglia di ribaltamento per categoria. |
| C5 | Sportiva e furgone contro lo stesso cordolo | Soglia della sportiva almeno 15% superiore, da validare dopo la taratura. |
| C6 | Stesso cordolo preso frontalmente e lateralmente | Rollio laterale nettamente maggiore. |
| C7 | Urto sul cordolo con una sola ruota anteriore | Rotazione combinata sui tre assi, nessun salto prestabilito. |
| C8 | Inclinazione iniziale di 25,5° e 26,5° in volo | Differenza nella rotazione integrata <2% a parità di velocità angolare. |

La regola «sotto i 40 km/h su strada piana non ci si ribalta» va interpretata come requisito di gioco per le condizioni ordinarie concordate.

Nella fisica reale un vincolo laterale sufficientemente brusco può ribaltare un veicolo anche a velocità inferiori. Non introdurrei un blocco del tipo `if (speed < 40) return`.

### D. Caduta, strisciata e assestamento

| Prova | Scenario | Risultato atteso |
|---|---|---|
| D1 | Caduta verticale sulle quattro ruote da 30 cm | Assestamento entro 2 s, massimo due oscillazioni visibili. |
| D2 | Caduta sul tetto da 1 m | Primo contatto dopo circa 0,45 s ±0,04, danno solo al contatto. |
| D3 | Scivolamento sul tetto a 18 m/s con μ = 0,45 | Arresto in 4,08 s e 36,7 m, tolleranza ±15%. |
| D4 | Stessa prova in salita e discesa del 10% | Circa 30 e 47 m, tolleranza ±15%. |
| D5 | Corpo appoggiato sul fianco per 20 s | Nessuna oscillazione crescente, niente scorrimento immotivato. |
| D6 | Auto appoggiata contro un muro | Penetrazione a riposo <2 cm. |
| D7 | Auto sul tetto di un'altra | Appoggio stabile, caduta naturale alla rimozione del sostegno. |
| D8 | Auto che scivola contro un palo a 90 km/h | Nessun attraversamento del palo. |

### E. Energia e indipendenza dal frame rate

Per le prove passive calcolare, per tutti i corpi coinvolti:

\[
E =
\frac12m|\mathbf v|^2
+\frac12\boldsymbol\omega^T I\boldsymbol\omega
+mgy
+\sum_i \frac12 k_i x_i^2
+E_{\mathrm{barra}}
\]

Con una quota di riferimento comune e coerente per tutto il test.

Tenere separato il lavoro introdotto da motore, esplosioni e assistenze del giocatore.

| Prova | Criterio |
|---|---|
| Urto passivo isolato | Energia finale ≤ iniziale +0,5%. |
| Sequenza di ribaltamenti senza input | Nessun aumento persistente oltre l'1% dell'energia iniziale dovuto al risolutore. |
| Simulazione a 30, 60, 120 e 144 fps | Stesso esito nei casi lontani dalla soglia. |
| Arresto dopo una strisciata | Distanza entro ±3% tra frame rate. |
| Primo contatto | Differenza temporale ≤ un passo fisico. |
| Orientamento dopo un secondo di volo libero | Scarto <1° tra frame rate. |

Eviterei di pretendere una diminuzione matematica dell'energia a ogni singolo sottopasso. I risolutori numerici e le molle introducono piccoli errori temporanei.

### F. Occupanti e controllo

| Prova | Criterio |
|---|---|
| Ribaltamento in prima persona | La visuale rimane interna per tutto il movimento. |
| Guidatore e passeggeri | Posizione relativa al sedile entro 3 cm durante la rotazione, salvo animazioni esplicite. |
| Auto in aria senza input | Traiettoria balistica coerente. |
| Auto in aria con sterzo | Cambia orientamento senza accelerazione orizzontale artificiale. |
| Auto ferma sul tetto senza input | Rimane ferma. |
| Auto sul tetto con comandi alternati | Recupero controllabile in circa 2–5 oscillazioni per le auto leggere. |

---

# 8. Cinque manovre da far provare all'autore

Le farei su una zona di collaudo ripetibile, con lo stesso tratto, gli stessi veicoli e la possibilità di ripristinare la situazione.

## 1. Il cambio di corsia violento

**Utilitaria, 90 km/h, strada larga e pianeggiante.**

Sterza completamente a sinistra, poi immediatamente a destra.

Devi sentire la carrozzeria spostarsi, caricare le sospensioni e recuperare. Se esageri, l'auto deve cominciare a scivolare.

Non deve partire una capriola perché hai premuto lo sterzo.

Questa è la prova principale per verificare che la guida rimanga piacevole.

## 2. Lo stesso incidente con tre mezzi diversi

**Sportiva, utilitaria e furgone, 70 km/h.**

Prendi la stessa curva con il freno a mano e arriva di traverso su un marciapiede.

Cerca la differenza tra:

- sportiva che scivola;
- utilitaria che solleva due ruote e può recuperare;
- furgone che ha maggiore tendenza a superare il punto di equilibrio.

Deve essere riconoscibile la ruota che ha incontrato il bordo.

## 3. Il colpo alla portiera e quello al parafango

**Berlina ferma, stessa auto investitrice a 60 km/h.**

Ripeti l'urto:

- al centro della portiera;
- vicino alla ruota anteriore;
- vicino alla ruota posteriore.

La berlina deve reagire in tre modi diversi. L'urto centrale deve soprattutto spostarla, gli altri due devono far girare rispettivamente muso e coda.

Se tutte e tre le prove producono la stessa capriola, il sistema non è pronto.

## 4. La strisciata contro un muro

**Auto già capovolta, circa 65 km/h.**

Falla scivolare sul tetto lungo un muro, con un angolo piccolo.

Osserva se:

- il tetto gratta realmente;
- l'auto perde velocità progressivamente;
- il contatto modifica la rotazione;
- le scintille escono dal punto giusto;
- smette di muoversi senza tremare;
- non attraversa la parete.

Ripeti in prima persona.

## 5. Il salto e il recupero

**Rampa, 70–90 km/h.**

Prima lascia i comandi durante il salto. Poi ripeti correggendo l'inclinazione.

Infine, dopo esserti fermato sul tetto, alterna destra e sinistra.

Devi poter distinguere il movimento naturale dell'incidente dall'aiuto impartito con i comandi. Raddrizzarti deve richiedere qualche oscillazione leggibile.

---

# 9. Cosa terrei e cosa eliminerei

| Componente | Decisione |
|---|---|
| Risposta dell'acceleratore e curva del motore | Conservare. |
| Sterzo progressivo dipendente dalla velocità | Conservare. |
| Derapata e freno a mano | Conservare come comportamento obiettivo. |
| Masse e passi dei veicoli | Conservare come base. |
| Interfaccia `v.tip` | Conservare. |
| `test/rollover.mjs` | Estendere e correggere. |
| Raccolta locale degli ostacoli di `physics.js` | Riutilizzare. |
| `strike()` e soglie basate sul Δv | Eliminare per le auto. |
| `TURNS` | Eliminare. |
| `HELD` e cordolo sintetico | Eliminare. |
| `up > .9` come commutatore della fisica | Eliminare. |
| `RUBBER` come aderenza universale | Sostituire con le proprietà degli pneumatici. |
| Riscrittura di posizione e imbardata | Eliminare sui corpi attivi. |
| Piano infinito individuale per auto | Eliminare. |
| Sobbalzi artificiali applicati al corpo | Eliminare quando esiste il corrispondente contatto fisico. |

---

# 10. Limiti della verifica

Ho lavorato in sola lettura.

Ho esaminato il commit `26a317d`, le differenze del branch, il codice delle librerie fisiche locali, le interfacce dei veicoli, il terreno e i test esistenti.

Ho eseguito solamente brevi calcoli Node e microsimulazioni isolate di pochi passi, con dipendenze grafiche e danni sostituiti da funzioni minime dove necessario.

Ho verificato numericamente:

- la rotazione imposta dalla vecchia formula;
- le inerzie della scatola cannon-es;
- la risposta del nuovo `land()` a impulsi di diversa altezza;
- lo scatto dell'imbardata attraversando la soglia;
- l'aumento di energia nell'urto radente contro un muro;
- l'attivazione del danno al tetto prima del contatto.

**Non ho avviato browser, server, test completi o benchmark. Non ho modificato file.**

Non posso quindi giudicare direttamente la sensazione visiva della nuova versione, confermare che tutti i casi di `test/rollover.mjs` passino o quantificare il costo reale della migrazione sul Mac.

La conclusione tecnica rimane netta. **Il prossimo investimento dovrebbe essere un'unica simulazione tridimensionale autorevole delle auto attive, accompagnata da prove che impediscano di peggiorare la guida normale.** Continuare a calibrare le percentuali dell'attuale sistema lascerebbe irrisolti i difetti che ho riprodotto.