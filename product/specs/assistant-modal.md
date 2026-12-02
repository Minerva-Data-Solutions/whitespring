# Assistent en modal i barra ràpida — spec

## Version & scope

**v0.24.0** · brief [features/assistant-modal.md](../features/assistant-modal.md).

**Dins:** R1–R6 del brief. **Fora:** canvis a l'API o al model de dades de l'assistent; dreceres configurables; una
barra ràpida al portal de client (l'assistent és només per a l'equip intern).

## Decisions locked

Del propietari (xat, 2026-12-01), CONFIRMAT:
- `Ctrl/⌘ + J` és una interacció ràpida: barra petita, resposta a sota, conversa nova cada cop, recuperable després.
- El modal és gran i centrat, amb la llista de converses a l'esquerra a l'escriptori i pantalla sencera al mòbil.

Decisions de spec, INICIALS:
- **Barra ràpida:** `<dialog>` modal ancorat a dalt (a 15vh), 40rem d'ample (al mòbil, tot l'ample menys 1rem).
  Capçalera mínima: un camp d'una línia que creix fins a 6 línies, amb el context de la pàgina com a xip
  («Sobre: Web Acme»). En enviar, crea el fil (`POST /assistant/threads` amb el context) i hi envia el missatge. A sota,
  la conversa compacta (com el panell d'ara) amb una alçada màxima de 50vh i scroll. Peu: «Obre la conversa»
  (quan hi ha fil) i «Continua l'última» (quan no n'hi ha i n'existeix alguna), amb el títol de l'última.
- **Conversa nova a cada obertura:** el fil es crea en enviar el primer missatge, no en obrir; obrir i tancar sense
  escriure no deixa converses buides.
- **Modal gran:** `<dialog>` de 64rem × 85dvh; columna esquerra de 16rem amb «Nova conversa», les 20 converses més
  recents (títol i data relativa, la triada amb `aria-current`) i «Tot l'historial» (`/assistant`). Sota `sm`, pantalla
  sencera i la llista en un desplegable a la capçalera. Obre el fil que hi havia (`threadId`) o, si no n'hi ha cap, una
  conversa nova.
- **Estat compartit:** `useAssistant()` passa d'un `open: boolean` a `mode: 'closed' | 'quick' | 'full'` i manté
  `threadId`. «Obre la conversa» canvia `quick → full` amb el mateix `threadId`, sense tancar i obrir dos diàlegs a la
  vegada (el focus va al camp del modal gran).
- **Resposta que continua:** l'enviament (el `fetch` amb SSE) viu al composable, no al component: tancar la barra no
  l'avorta; el servidor acaba el torn i el desa. En tornar a obrir la conversa, es recarrega del servidor.
- **Drecera:** `Ctrl/⌘ + J` des de qualsevol lloc, també dins d'un camp de text (és la drecera de l'assistent des de la
  v0.21.0); amb la barra oberta la tanca; amb el modal gran obert, el tanca. L'ajuda de dreceres (`?`) ho explica.
- **Sense assistent:** la barra mostra el mateix missatge que el panell (desactivat, sense via o avís pendent) amb
  l'acció corresponent; l'avís de dades s'accepta al modal gran.

## Tickets (OR-*)

### OR-1 — Modal gran
- Substitueix `AssistantPanel` per un modal centrat amb llista de converses, «Nova conversa» i historial; mòbil a
  pantalla sencera. `useAssistant` amb `mode`.
- **Fet quan:** el botó de la capçalera obre el modal, la llista canvia de fil, «Nova conversa» en comença una, Esc
  torna el focus al botó.

### OR-2 — Barra ràpida `Ctrl/⌘ + J`
- Barra amb conversa nova per obertura, resposta en directe, targetes de confirmació, «Obre la conversa» i «Continua
  l'última»; l'enviament al composable (R5).
- **Fet quan:** `⌘ + J`, pregunta, resposta i Esc tornen on era; «Obre la conversa» la continua al modal; tancar a mitja
  resposta i reobrir mostra la resposta sencera.

### OR-3 — Accessibilitat, e2e i docs
- `e2e/assistant.spec.ts` i `e2e/a11y.spec.ts` (barra buida, amb resposta i targeta; modal amb llista; mòbil) amb el
  model fals; recorregut només amb teclat. `docs/product-spec.md` i `docs/verification.md`.
- **Fet quan:** 0 violacions d'axe a la matriu i el recorregut amb teclat en verd.
