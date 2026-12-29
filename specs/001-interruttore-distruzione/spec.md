# Feature Specification: Interruttore della distruzione

**Feature Branch**: `001-interruttore-distruzione` (nessun ramo creato, si lavora su `develop`)

**Created**: 2026-12-29

**Status**: Draft

**Input**: User description: "interruttore della distruzione, leggi in /todo" (voce «Interruttore
della distruzione nelle impostazioni» di `TODO.md`, piano 0.4.3)

## Clarifications

### Session 2026-12-29

- Q: Con la distruzione spenta, balconi, tende, tubi e insegne vicini a uno scoppio si staccano
  ancora dalla facciata? → A: i balconi restano; tende, tubi e insegne cadono.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Giocare con la città intera (Priority: P1)

Dal menu Esc il giocatore spegne la distruzione. Le armi continuano a funzionare, ma la città non
si rompe più.

**Why this priority**: è la richiesta: chi vuole, o ha un computer che fatica, gioca senza buchi.

**Independent Test**: con la distruzione spenta, sparare razzi su muro, strada, solaio, torre ed
edificio curato, e schiantare un'auto contro un muro.

**Acceptance Scenarios**:

1. **Given** distruzione spenta, **When** un razzo colpisce un muro, **Then** esplode sul muro con
   fuoco, fumo, spinta e feriti, e il muro resta intero e solido.
2. **Given** distruzione spenta, **When** un razzo colpisce strada, piazza o prato, **Then** non
   si forma un cratere.
3. **Given** distruzione spenta, **When** si colpisce più volte una torre, **Then** non si aprono
   fori e non crolla.
4. **Given** distruzione spenta, **When** un veicolo urta forte un muro, **Then** il veicolo si
   danneggia come sempre e il muro non si segna né si sfonda.
5. **Given** distruzione spenta, **When** si colpiscono un lampione, un vetro o un cartello,
   **Then** si rompono come sempre.

---

### User Story 2 - Riaccenderla senza ricaricare (Priority: P2)

**Why this priority**: senza, per cambiare idea bisognerebbe ricominciare.

**Independent Test**: spegnere, sparare, riaccendere e sparare nello stesso punto.

**Acceptance Scenarios**:

1. **Given** distruzione appena riaccesa, **When** un razzo colpisce un muro, **Then** si apre il
   foro come sempre.
2. **Given** fori già aperti, **When** si spegne la distruzione, **Then** restano come sono,
   attraversabili come prima.

---

### User Story 3 - La scelta resta (Priority: P3)

**Why this priority**: evita di rispegnerla a ogni partita.

**Independent Test**: spegnere, ricaricare la pagina e controllare la voce.

**Acceptance Scenarios**:

1. **Given** primo avvio, **When** si apre il menu, **Then** la distruzione risulta accesa.
2. **Given** distruzione spenta, **When** si ricarica, **Then** risulta ancora spenta.
3. **Given** distruzione spenta, **When** si usa «Ripristina predefiniti», **Then** torna accesa.

### Edge Cases

- Razzo già in volo quando si cambia la voce: vale lo stato al momento dell'impatto.
- Crollo già iniziato quando si spegne: si completa, compresi i danni che fa cadendo (unica
  eccezione a FR-004).
- Spenta, nessun razzo attraversa un muro e nessuno esplode a mezz'aria a causa dell'opzione.
- Vale dentro, fuori, sottoterra e su ogni piano.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Il menu Esc DEVE avere la voce «Distruzione: sì/no», accesa di default.
- **FR-002**: La scelta DEVE valere dal colpo successivo, senza ricaricare.
- **FR-003**: La scelta DEVE essere ricordata nel browser e tornare al default con «Ripristina
  predefiniti».
- **FR-004**: Spenta, muri, pavimenti, solai, strada, torri ed edifici curati DEVONO restare
  interi e non DEVONO comparire interni generati.
- **FR-005**: Spenta, esplosioni, spinta, feriti, incendi e danni ai veicoli DEVONO comportarsi
  come da accesa.
- **FR-006**: Spenta, arredi di strada, vetri e cartelli DEVONO restare rompibili, come da
  accesa (scelta dell'autore, 29/12).
- **FR-009**: Spenta, le colonne dei portici DEVONO restare intere e solide, perché sono struttura.
- **FR-010**: Spenta, i balconi DEVONO restare attaccati alla facciata; tende, tubi e insegne
  appesi DEVONO cadere come da accesa.
- **FR-007**: La voce NON DEVE cambiare mai da sola.
- **FR-008**: La voce DEVE valere in tutte le modalità di gioco, senza toccare missioni e
  salvataggi.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Spenta, dopo 30 razzi e 10 urti su muri, strada, solai, torri ed edifici curati ci sono zero fori, crateri,
  crolli e interni nuovi.
- **SC-002**: Spenta, dopo 30 razzi nessuno scatto oltre 50 ms è dovuto a fori o interni.
- **SC-003**: Accesa, il comportamento è identico a quello di oggi.
- **SC-004**: Si cambia la voce in non più di tre azioni dal gioco.

## Assumptions

- Le rotaie della stazione, non nominate, si comportano come oggi.
- I segni di bruciato che non forano niente restano anche da spenta.
- La distruzione già fatta non si ripara spegnendo la voce.
- Le prestazioni con distruzione accesa non sono parte di questo lavoro.
