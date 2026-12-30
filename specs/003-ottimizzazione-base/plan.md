# Piano

Analisi completa di GPT Astra 6.3 in `research.md`. Un intervento per commit, A = ultimo commit accettato.

## Misura
- Elevata esplicita: `EXTRA='&gfx=elevata&dynres=0&density=3&traffic=3'`, Mac libero, `tools/perf.mjs` e `tools/bench-ab.mjs`.
- Prima un confronto A/A per conoscere il rumore.
- Dove il guadagno è di pochi millisecondi dentro un caricamento, gli fps non lo vedono: si misura la funzione (tempo e conteggio).

## Si tiene se
il guadagno supera il rumore (o il contatore mirato scende), le prove mirate sono verdi e nulla di visibile cambia.
