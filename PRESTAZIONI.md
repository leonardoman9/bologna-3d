# Prestazioni per versione

Generato da `tools/release-perf.mjs`, non si modifica a mano. Sul Mac dell'autore, a 1080 righe, qualità «Elevata»,
senza il limite dello schermo, mediana di 3 giri dopo uno di riscaldamento. In ogni casella: **fotogrammi al secondo** (e differenza dalla
versione prima) · fotogrammi oltre 33 ms · blocco peggiore. Una versione più lenta di oltre il 10% non va in `main`.

| Versione | Data | Indipendenza, fermo | Indipendenza, in guida | Guida con scoppi | Piazza Maggiore, razzi | Piazza Maggiore | Memoria | Eccezione |
|---|---|---|---|---|---|---|---|---|
| 0.4.5 | 2026-12-30 | 61.2 (+7%) · 5.5% · 36 ms | 43.1 (-2%) · 2% · 92 ms | 44.2 (+3%) · 5.1% · 170 ms | 38.7 (-2%) · 7.2% · 92 ms | 73.4 (+7%) · 0.1% · 35 ms | 2054 MB |  |
| 0.4.4 | 2026-12-30 | 57.4 · 8.7% · 36 ms | 44.2 · 1.3% · 49 ms | 43.1 · 5.3% · 157 ms | 39.3 · 3.2% · 100 ms | 68.9 · 0.4% · 66 ms | 1778 MB |  |
