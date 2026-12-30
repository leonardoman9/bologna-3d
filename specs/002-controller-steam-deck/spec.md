# Feature Specification: Controller e Steam Deck

**Feature Branch**: `feat/controller-steamdeck`

**Created**: 2026-12-30

**Status**: Approvata per delega (l’autore ha chiesto di completare tutto il flusso senza domande)

**Input**: voce «Supporto Steam Deck e controller» di `TODO.md`, ristretta dall’autore il 30/12: associare i
controlli e mostrare i suggerimenti giusti. Le prestazioni sono fuori ambito. La prova la fa l’autore.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Girare e guidare (Priority: P1)
Con il solo controller ci si muove, si guarda, si corre, si salta, ci si abbassa, si interagisce, si sale
su un mezzo, lo si guida e si scende, si apre e chiude il menu di pausa.

**Independent Test**: partire in Piazza Maggiore, camminare, salire su un’auto, guidare, scendere.

**Acceptance Scenarios**:
1. **Given** il gioco caricato, **When** si preme un tasto o si muove uno stick, **Then** il controller è riconosciuto.
2. **Given** vicino a qualcosa con cui interagire, **When** si preme il tasto mostrato, **Then** avviene l’azione.
3. **Given** alla guida, **When** si usano grilletti e stick, **Then** il mezzo accelera, frena, retrocede e sterza.

### User Story 2 - Menu, pannelli, telefono, mappa, dialoghi (Priority: P1)
Ogni schermata che si apre si percorre, si usa e si chiude dal controller.

**Independent Test**: aprire una per una le schermate e chiuderle senza toccare il touchscreen.

**Acceptance Scenarios**:
1. **Given** una schermata aperta, **When** si muove il D-pad, **Then** la selezione si sposta ed è visibile.
2. **Given** una voce selezionata, **When** si preme A, **Then** fa ciò che farebbe un clic.
3. **Given** una schermata aperta, **When** si preme B, **Then** si chiude o torna indietro.
4. **Given** la mappa aperta, **When** si usano stick e grilletti, **Then** si sposta, ruota e ingrandisce.

### User Story 3 - Armi, lotta e oggetti (Priority: P2)
Pugni e calci (anche caricati), scelta dell’arma, mira, fuoco, ricarica, oggetti in mano.

**Independent Test**: fare una combo, impugnare un’arma, mirare, sparare, ricaricare, prendere e lanciare.

### User Story 4 - Suggerimenti giusti (Priority: P2)
Usando il controller, ogni indicazione a schermo nomina i tasti del controller; toccando tastiera o mouse
tornano quelle di prima. Il menu Comandi elenca la mappatura del controller.

**Independent Test**: passare da controller a mouse e viceversa guardando le stesse indicazioni.

### Edge Cases
- Controller scollegato o scheda in secondo piano mentre un tasto è tenuto: nessun tasto resta premuto.
- Uno stick fermo ma non perfettamente al centro non muove e non ruba il dispositivo attivo.
- Passando da una schermata al gioco con un tasto tenuto, non parte un’azione non voluta.
- Più controller: comanda quello usato per ultimo.

## Requirements *(mandatory)*

### Functional Requirements
- **FR-001**: il controller DEVE essere riconosciuto al primo uso, anche collegato a gioco avviato.
- **FR-002**: ogni comando di tastiera/mouse necessario a giocare DEVE avere un equivalente sul controller
  (tabella in `contracts/mappatura.md`).
- **FR-003**: ogni schermata DEVE essere percorribile e chiudibile dal solo controller.
- **FR-004**: i suggerimenti DEVONO seguire l’ultimo dispositivo usato, con nomi adatti (Deck/Xbox, PlayStation).
- **FR-005**: il menu Comandi DEVE mostrare la mappatura del controller.
- **FR-006**: mouse, tastiera e touch DEVONO comportarsi come prima.
- **FR-007**: a 1280×800 la legenda e le indicazioni nuove DEVONO essere leggibili.
- **FR-008**: nessuna cattura del mouse causata dal controller; nessuna impostazione grafica cambiata da sola.
- **FR-009**: un guasto del supporto controller NON DEVE fermare il gioco.

## Success Criteria *(mandatory)*
- **SC-001**: l’autore gira, guida, usa telefono, mappa e menu sul Deck senza touchscreen né tastiera.
- **SC-002**: nessuna schermata resta impossibile da chiudere.
- **SC-003**: nessuna indicazione nomina un tasto di tastiera mentre si usa il controller, salvo testi scritti
  dall’autore (dialoghi e missioni), che non si toccano.

## Assumptions
- Il browser vede il controller con la disposizione standard (Steam Input in modalità «Gamepad»).
- Mappatura predefinita scelta dall’agente, non rimappabile in questa versione.
- Scrivere testo libero (campi di ricerca, note) resta alla tastiera a schermo del Deck.
- Fuori ambito: prestazioni, preset grafici, comandi giroscopio/trackpad (li gestisce Steam Input), vibrazione.
- Verifica: nessun test automatico o prova dall’agente, per richiesta dell’autore (deroga al principio IV).
