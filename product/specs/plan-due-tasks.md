# Arrossegar venciments al calendari — spec

## Version & scope

**v0.40.0** · brief [features/plan-due-tasks.md](../features/plan-due-tasks.md).

**Dins:** R1–R8 del brief, a `app/pages/planning.vue` (vistes de setmana i de dia, escriptori i mòbil).
**Fora:** arrossegar des d'Avui, des de Tasques o des de la fitxa d'una tasca; tasques sense venciment; canviar el
venciment en deixar anar; tasques que es repeteixen (no existeixen: només es repeteixen els elements de la Llista
ràpida, que no són tasques); canvis a l'API, a l'MCP o al model de dades.

## Decisions locked

Del propietari (xat, 2026-12-15), CONFIRMAT:
- Versió **v0.40.0**, pel camí ràpid.
- Es poden arrossegar **tots els venciments de la fila «Vencen»**, de qualsevol dia visible, també els endarrerits.
- En deixar anar, **es crea el bloc directament, d'1 h**, sense finestreta. La durada es canvia després, sobre el bloc.
  Al xat també es va acceptar la proposta de fer servir l'estimació restant, però la resposta concreta sobre la
  durada (1 h) mana.
- El triangle **es queda** i hi surt l'hora planificada. Deixar-lo anar un altre dia **no canvia el venciment**.
- Alternativa sense arrossegar: un botó **«Planifica»** a cada venciment, que obre «Nou bloc» amb la tasca, el dia i la
  primera hora lliure.
- Mòbil: **mantenir premut i arrossegar**, com els blocs.
- El bloc és de **la persona que es mira**, amb els permisos de crear un bloc d'ara.
- Arrossegar des d'Avui o des de Tasques queda **fora** d'aquesta versió.

Decisions de spec, INICIALS:
- **Arrossegar amb esdeveniments de punter**, no amb l'HTML5 drag-and-drop, que no funciona al tàctil. Ratolí: comença
  quan el punter es mou més de 4 px (si no, el clic obre la fitxa com ara). Tàctil: comença en mantenir premut `HOLD_MS`
  (350 ms) sense moure's més de 8 px; abans d'això, el dit desplaça la pàgina.
- **Mentre s'arrossega:** una còpia del venciment segueix el punter i, sobre una columna, un esborrany discontinu d'1 h
  marca on quedarà el bloc, en trams de 15 min (`slotAt`, `clickRange`: com a molt fins a mitjanit). La columna surt
  de la geometria de la graella (`columnAt`: amplada, columnes que es veuen i la primera). Prop de la vora de dalt o de baix de la zona desplaçable del
  calendari, s'hi desplaça sola. Fora d'una columna no hi ha esborrany i, en deixar anar, no passa res. Esc cancel·la.
  Mentre s'arrossega no es pot moure ni dibuixar cap altre bloc.
- **Desar:** el `save()` de la pàgina, amb `{ taskId, startsAt, endsAt }` i `userId` quan es mira una altra persona.
  Els avisos `hasOverlap` i `overlapsBusy` surten com a toasts, com ara. En acabar, recarrega i posa el focus al bloc
  nou (`data-block`), com `onQuickSaved`. Un error surt com a toast i no crea res.
- **Marca d'hora al triangle:** el primer bloc (pel començament) d'aquella tasca entre els blocs carregats de la setmana
  i de la persona que es mira. Mostra `10:00` si és el dia del venciment, i `dc 10:00` si és un altre dia. Va a la
  dreta, sense retallar-se (el títol es retalla abans). El `title` i el text per a lectors de pantalla diuen «planificada
  dimecres a les 10:00». Sense bloc a la setmana, cap marca. És només presentació: els blocs ja són a la pàgina.
- **Botó «Planifica»:** icona de rellotge de 24 × 24 px al costat del venciment, amb el nom «Planifica «títol»».
  Obre `usePlanTask().plan()` amb `taskId`, `title`, `userId` (quan es mira una altra persona), `date` = el dia del
  venciment (avui, si està endarrerit), `duration` 60 i `time` = la primera hora lliure (`firstFree` d'`app/utils/today.ts`
  amb els blocs i l'ocupació d'aquell dia): des de l'inici de jornada o, si és avui, des d'ara arrodonit al quart
  següent. Si no hi cap, l'inici de jornada.
- **El venciment continua sent un enllaç:** Retorn i un clic obren la fitxa, com ara. El venciment no és una parada de
  teclat nova a part de l'enllaç i el botó.
- **Lògica pura a `app/utils/planning-grid.ts`:** la columna i el tram sota el punter, i la marca d'hora del triangle.
  Tenen proves unitàries a `tests/planning-grid.test.ts`.

## User stories & flows

1. **Arrossegar (ratolí):** pressiono el venciment, el moc (4 px o més), apareix l'esborrany sobre la columna i el tram
   que hi ha sota, deixo anar i surt el bloc 10:00–11:00 amb el focus. Si se solapa, surt un toast d'avís.
2. **Arrossegar (tàctil):** mantinc premut 350 ms, arrossego, deixo anar: el mateix. Un toc ràpid obre la fitxa.
3. **Cancel·lar:** Esc, o deixar anar sobre la fila «Vencen», les hores o fora del calendari, i no es crea res.
4. **Planifica:** Tab fins al botó, Retorn, i s'obre «Nou bloc» amb la tasca, el dia i l'hora lliure. «Desa» crea el
   bloc, com sempre.

## Architecture touchpoints

- `app/pages/planning.vue`: estat de l'arrossegament del venciment, esborrany, autodesplaçament, desar, botó i marca.
- `app/utils/planning-grid.ts`: funcions pures noves (columna i tram sota el punter, marca d'hora).
- `app/assets/css/main.css`: `.plan-due` (cursor i estat d'arrossegar), la còpia que segueix el punter i la marca d'hora.
- `i18n/locales/*.json`: `planning.planDue`, `planning.plannedAt` i la frase d'ajuda (`planning.dueDragHint`).
- Cap canvi a `server/`.

## Behaviors

1. Deixar anar un venciment sobre una franja crea un bloc d'1 h de la tasca, que comença en aquell tram de 15 min,
   per a la persona que es mira.
2. Deixar anar a les 23:30 crea un bloc 23:30–24:00 (com un clic).
3. Deixar anar un altre dia de la setmana no canvia el `dueDate` de la tasca.
4. Deixar anar fora d'una columna, o Esc, no fa cap petició.
5. Un clic o un toc sense arrossegar obre la fitxa de la tasca, com ara.
6. Un solapament amb un bloc o amb l'ocupació del calendari connectat avisa, i el bloc es crea igual.
7. Després de desar, el triangle es queda i mostra l'hora del primer bloc de la tasca a la setmana (amb el dia si és
   un altre).
8. «Planifica» obre «Nou bloc» amb la tasca, el dia del venciment (o avui si està endarrerit) i la primera hora lliure
   d'1 h.
9. Mirant una altra persona, el bloc és seu. Si no s'hi pot planificar, l'error del servidor surt com a toast i no es
   crea res.
10. Al tàctil, desplaçar la pàgina amb el dit sobre un venciment no l'arrossega.
11. A19: «Planifica» té 24 px, focus visible i un nom amb el títol; el bloc nou rep el focus; 0 violacions d'axe.

## Build tickets

### OR-1 — Arrossegar un venciment al calendari
- **Objectiu:** R1–R5 i R7: arrossegar amb ratolí i tàctil, esborrany, autodesplaçament, Esc, desar d'1 h i marca d'hora.
- **Abast:** `planning.vue`, `planning-grid.ts` (funcions pures i proves), `main.css`, i18n.
- **Dependències:** cap.
- **Fet quan:** un venciment arrossegat a una franja crea un bloc d'1 h a la persona que es mira, el venciment no
  canvia i el triangle hi diu l'hora; un clic encara obre la fitxa.
- [ ] Proves unitàries de les funcions pures (columna i tram, marca d'hora amb el mateix dia i un altre dia).
- [ ] `e2e/planning-create.spec.ts`: arrossegar amb el ratolí crea el bloc; Esc i deixar anar fora no creen res; el
  clic obre la fitxa; el venciment no canvia.
- [ ] Prova de tàctil a 390 px: mantenir premut i arrossegar crea el bloc; lliscar desplaça la pàgina.

### OR-2 — «Planifica» i accessibilitat
- **Objectiu:** R6 i R8: botó «Planifica», hora lliure, focus i anuncis.
- **Abast:** `planning.vue` (botó i `firstFree`), i18n, `e2e/a11y.spec.ts`.
- **Dependències:** OR-1 (marca i estils compartits).
- **Fet quan:** amb el teclat sol es pot planificar un venciment, i axe dona 0 violacions a Planificació amb venciments
  a escriptori i a 375 px, en clar i en fosc.
- [ ] e2e: Tab fins a «Planifica», Retorn, «Nou bloc» amb la tasca i l'hora lliure, «Desa».
- [ ] `docs/product-spec.md` (Planificació), `docs/decisions.md` i `docs/verification.md`.
