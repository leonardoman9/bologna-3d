# Audio: chi suona, chi si abbassa, chi si spegne

Stato: **da approvare**. Le righe «**Tue parole**» vengono dalla richiesta del 27/12; le righe «**Proposta**» sono scelte
fatte da chi ha scritto il codice, da confermare o cambiare. Le regole stanno tutte in `lib/audio-mix.js` (provate da
`node test/audio.mjs` e `node test/run.mjs`); tabella e codice si cambiano insieme. I numeri sono quanto resta del
volume di quella fonte.

## Le fonti

Radio del telefono; musica propria del telefono (app Musica); autoradio della propria auto; radio delle auto degli altri
(anche ferme o lasciate con la radio accesa); musicisti di strada; rave in Scaravilli (locale); coro di San Petronio;
carillon del Modernissimo; video dell’app Scroll; menu di pausa, scheda nascosta, tasto «Sound off». Le chiamate non ci
sono ancora (l’app Telefono è vuota).

## Entrare, uscire, accendere

| Caso | Cosa succede | Di chi è |
| --- | --- | --- |
| Radio del telefono accesa | radio delle altre auto e locali **si sentono lo stesso** | **Tue parole** |
| Salgo in un’auto con la radio accesa e ho la radio del telefono | la radio del telefono **si spegne** | **Tue parole** |
| Salgo in un’auto con la radio accesa e ho la Musica | la Musica va **in pausa**, riprende da dov’era se la riavvio | Proposta |
| Salgo in un’auto a radio spenta | il telefono continua | Proposta |
| In auto accendo il telefono (radio o Musica) | si spegne l’autoradio (l’ultima accesa vince) | Proposta (c’era già) |
| In auto premo N per l’autoradio | si spegne il telefono | Proposta (c’era già) |
| Scendo lasciando l’autoradio accesa | continua a suonare in quell’auto; il telefono non si riaccende da solo | **Tue parole** (il telefono: proposta) |
| Poi salgo in un’altra auto e accendo la sua radio, o cambio stazione | la radio della prima **resta accesa**, con la sua stazione; si sente da fuori secondo la distanza | **Tue parole** (da dentro un’auto con radio accesa, a 0,5: proposta) |
| Risalgo nella prima | riprende la stessa stazione | **Tue parole** |
| Moto e bici | non hanno autoradio: N comanda il telefono | Proposta (c’era già) |
| Bus, tram, treno, a piedi | N comanda il telefono | Proposta (c’era già) |

## Quanto si sente il resto

| Situazione | Telefono | Autoradio | Altre auto | Locali e musicisti | Di chi è |
| --- | --- | --- | --- | --- | --- |
| A piedi, niente di acceso | — | — | 1 | 1 | — |
| Telefono in ascolto (cuffie) | 1 | — | 0,6 | 0,6 | **Tue parole** che si sentano; il 0,6 è proposta |
| Vicino a un locale o a un musicista, a piedi | 1 | — | 0,4 | 1 | Proposta |
| In auto a radio spenta | 1 | — | 1 (già ovattate) | 0,6 | Proposta |
| In auto con l’autoradio | spento | 1 | tacciono (restano quelle lasciate accese da te, 0,5) | 0,35 | Proposta |
| Video con l’audio in Scroll | tace, poi torna | 0,25 | ×0,4 | ×0,4 | Proposta |
| Sotto il piano stradale | 1 | — | tacciono | 1 | Proposta |
| Menu di pausa, scheda nascosta, «Sound off» | fermo | muta | mute | muti | Proposta (coro, carillon, video e pioggia prima continuavano) |

## Le radio delle auto degli altri (più radio, senza confusione)

- **Tue parole**: se ne sentivano poche, vanno aumentate.
- **Proposta**: ha la radio accesa il 70% delle auto che passano (**tue parole**; prima 50%); si sentono da 34 m (prima 28), più forti e
  meno ovattate; **al massimo due insieme** (una a qualità bassa), la più lontana a 0,6; mai la stessa emittente due volte
  (farebbe eco); una radio resta sulla sua auto finché si sente, a meno che un’altra sia almeno 8 m più vicina (così non
  si ricollega di continuo). Se un’emittente non risponde si riprova dopo 20 secondi.
- **Proposta**: le auto lasciate accese da te passano davanti a quelle di passaggio.
- Le radio sono dirette scaricate solo mentre suonano: con due insieme la rete usata raddoppia.

## Tutte le radio allo stesso volume

**Tue parole**: «bisogna normalizzare i volumi delle radio e mandarli in output tutti con lo stesso volume reale».
Il codice è in `lib/radio-level.js`; il livello comune è **-16 LUFS** (proposta). Misure di 100 s di diretta, prese il
27/12 con ffmpeg (`ebur128`), senza salvare audio:

| Emittente | Com’è | Correzione | Come si regola |
| --- | --- | --- | --- |
| Radio Città Fujiko | -13,0 | -3,0 dB | ascolto dal vivo |
| Radio San Luchino | -9,5 | -6,5 dB | ascolto dal vivo |
| Neu Radio | -12,0 | -4,0 dB | ascolto dal vivo |
| Radio Onda Rossa | -19,8 | +3,8 dB | misura fissa (il server non lascia leggere l’audio) |
| Radio Onda d’Urto | -24,6 | +8,6 dB | ascolto dal vivo |
| Radio Sherwood | -9,6 | -6,4 dB | ascolto dal vivo |

«Ascolto dal vivo»: si parte dalla misura fissa e il gioco la corregge piano mentre la radio suona (i silenzi non
contano), ricordandola per la volta dopo. La musica propria del telefono non viene toccata.
