# Tauler de tasques per estat — spec

## Version & scope

**v0.13.0** · brief [features/task-board.md](../features/task-board.md) · mapa [task-board](../plans/task-board/map.md).

**Dins:** R1–R6 del brief.

**Fora** (del [mapa](../plans/task-board/map.md), Out of scope):
- ordre manual dins de la columna;
- límits de feina en curs (WIP);
- carrils;
- estats propis per projecte.

## Decisions locked

Tiquets:
- [01 Taulers per estat en eines comparables](../plans/task-board/decisions/01-taulers-per-estat-en-eines-comparables.md) ([asset](../plans/task-board/assets/01-taulers-per-estat-en-eines-comparables.md)): el «minimapa de Jira» no existeix (el model és el de VS Code); WCAG 2.5.7 demana un menú d'un clic; no cal cap biblioteca.
- [02 On viu el tauler i què mostra](../plans/task-board/decisions/02-on-viu-el-tauler-i-que-mostra.md): al projecte i a Tasques; cinc columnes obertes, i Feta i Cancel·lada plegades; què porta la targeta.
- [03 Moure i ordenar targetes](../plans/task-board/decisions/03-moure-i-ordenar-targetes.md): arrossegar i «Mou…»; ordre fix; estats especials com ara.
- [04 Minimapa](../plans/task-board/decisions/04-minimapa.md): miniatures i rectangle; botons per estat dins d'un `nav`; només quan el tauler no hi cap; al mòbil, pestanyes.

Decisions de spec, INICIALS:
- **Un endpoint per al tauler:** `GET /task-board`.
  - Torna les set columnes en ordre, cadascuna amb el seu comptador i les targetes.
  - Feta i Cancel·lada només porten les tasques actualitzades en els últims 14 dies.
  - Cada columna en porta com a màxim 200, i `truncated` ho diu.
  - Les subtasques també són targetes, i la mare porta «fetes/total».
- **Ordre:** prioritat (`urgent` › `high` › `normal` › `low`), després `due_date` (de més aviat a més tard, sense data al final), després `updated_at` (de més recent a més antiga) i, si encara empaten, l'`id`.
- **Moure és el `PATCH /tasks/{id}` d'ara,** amb `{ status, version }`. Per a «Desfés» d'una cancel·lació, la UI torna a fer el `PATCH` amb l'estat d'abans. No hi ha cap ruta nova per moure.
- **L'estat de la vista** (llista o tauler, filtres, columnes desplegades) es desa a l'URL (`?view=board`) i, per a les preferències, al navegador (`usePersistedRef`).

## User stories & flows

1. **Tasques → Tauler:**
   - Un commutador «Llista · Tauler» i els filtres: projecte, persona, i «les meves», que ve activat.
   - Columnes Pendent, Preparada, En curs, Bloquejada i En revisió, més Feta i Cancel·lada plegades («Feta · 12»).
   - Clicar el títol obre la fitxa (`?task=`).
2. **Projecte → Tauler:** el mateix component, filtrat pel projecte i sense columna de projecte a les targetes.
3. **Moure:**
   - Amb el ratolí, arrossegar la targeta a una altra columna, que s'il·lumina mentre s'hi passa per sobre.
   - Amb el teclat o el mòbil, «Mou…» → estat.
   - Després, anunci «Maqueta: de En curs a En revisió.» i el focus a la targeta.
   - Si no s'ha pogut moure, avís d'error i la targeta torna on era.
   - En moure a Feta o Cancel·lada mentre el temporitzador hi corre, s'ofereix aturar-lo. Cancel·lar mostra «Desfés».
4. **Minimapa** (escriptori, només si el tauler no hi cap):
   - Una franja enganxada a sota amb les columnes en miniatura i el rectangle de la part visible.
   - Amb el ratolí, s'arrossega o es clica.
   - Amb el teclat, els botons «Ves a En revisió, 4 tasques» hi desplacen el tauler i hi porten el focus, a la capçalera de la columna.
5. **Mòbil:** una columna alhora, amb pestanyes d'estat («En curs 3») a sota. Per moure, «Mou…».

## Architecture touchpoints

- **`server/services/tasks.ts`:**
  - `taskBoard(actor, filter)`: visibilitat com `listTasks`, una consulta per columna amb un límit, i agregats de subtasques i de minuts (sessions tancades) per les tasques que es tornen.
  - Objectiu: el títol, només si l'actor el veu (`goalVisible`).
- **Contractes:** `getTaskBoard` al tag `Tasks`, que ja és al grup MCP per defecte. Resposta `R.TaskBoard`.
- **UI:**
  - `app/components/TaskBoard.vue` (columnes, targetes, plegar i desplegar, arrossegar, «Mou…», anunci) i `TaskCard.vue`.
  - `BoardMinimap.vue` (franja, rectangle, `nav` de botons; al mòbil, pestanyes).
  - `app/pages/tasks.vue` (commutador i filtres) i `app/pages/projects/[id].vue` (la pestanya «Tauler» fa servir el component).
- Es reaprofita el patró de `PipelineBoard.vue` (anunci, focus, menú «Mou…», arrossegar).

## API

- `GET /task-board?projectId&assigneeId&mine=true&q` → `{ columns: [{ status, count, truncated, tasks: TaskCard[] }] }`.
  - `TaskCard`:
    - `id`, `title`, `status`, `priority`;
    - `dueDate` i `overdue`;
    - `assigneeId` i `assigneeName`;
    - `projectId` i `projectName`;
    - `estimateMinutes` i `loggedMinutes`;
    - `subtasks: { done, total } | null`;
    - `goal: { id, title } | null`;
    - `version`.
  - `overdue` es calcula amb el dia civil de la zona de l'empresa.
  - Errors: els comuns. Un `projectId` invisible respon 404.
- Moure: `PATCH /tasks/{id}`, com ara.

## Schema

Cap canvi. Potser un índex (`tasks (project_id, status)`) si les proves de rendiment el demanen.

## Behaviors

Per ordre de risc:
1. **Permisos:**
   - El tauler només porta tasques de projectes visibles.
   - L'àrea personal només surt al seu propietari.
   - Un `projectId` aliè o invisible respon 404.
   - L'objectiu d'una tasca només es mostra si l'actor el veu.
   - Un usuari de client rep 403.
2. **Moure amb concurrència:** el canvi d'estat va amb `version`. Un 409 torna la targeta al seu lloc i mostra el missatge. Els esdeveniments `task.status_changed` i l'auditoria són els d'ara.
3. **Desconegut ≠ zero:**
   - Sense estimació, només hi surten les hores.
   - Les hores són de sessions tancades.
   - Les subtasques surten a la targeta com a «fetes/total» només si n'hi ha.
4. **Columnes tancades:** porten les tasques dels últims 14 dies. El comptador es refereix al mateix període i ho diu («Feta · 12 en 2 setmanes»).
5. **Accessibilitat:**
   - «Mou…» és un menú de botons, d'un clic, amb un anunci en una regió viva i el focus a la targeta, ja moguda.
   - L'arrossegament només hi és amb el punter del ratolí.
   - El tauler és una regió que rep el focus i té la barra de desplaçament.
   - El minimapa és un `nav` de botons d'almenys 24 px, i el rectangle és `aria-hidden`.
   - Amb `scroll-padding`, la franja no tapa mai el focus.
   - Els estats es diuen amb text, no només amb color.
6. **Ordre estable:** prioritat, venciment i actualització. Una tasca moguda va al lloc que li toca a la columna nova, i el focus la segueix.

## Build tickets

### OR-1 — Servei i API del tauler

- **Goal:** les columnes i les targetes, calculades al servidor amb els permisos.
- **Scope:**
  - `taskBoard`, `GET /task-board` i el contracte;
  - la resposta `TaskBoard`;
  - els agregats (subtasques, minuts, objectiu visible, `overdue`);
  - l'ordre i el límit per columna;
  - la finestra de 14 dies per a les columnes tancades.
- **Deps:** cap.
- **Done means:** `GET /task-board` torna les set columnes amb els comptadors i les targetes en l'ordre fix, només amb el que l'actor veu, i un agent el llegeix per MCP.
- **Checklist:**
  - proves de permisos (àrea personal, àrea tancada, client 403, `projectId` invisible 404);
  - ordre;
  - minuts només de sessions tancades;
  - subtasques;
  - objectiu invisible;
  - finestra de 14 dies;
  - `contracts.test`.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - Servei a part, `server/services/task-board.ts`, que fa una consulta per columna (comptador i 200 targetes) i
    afegeix els agregats de les targetes que es tornen.
  - `mine=true` té prioritat sobre `assigneeId`.
  - `overdue` només és cert en tasques obertes.
  - Les hores compten només sessions tancades, de tothom.
  - Una tasca vinculada a l'objectiu personal d'una altra persona porta `goal: null`.
  - La ruta és `getTaskBoard` al tag `Tasks`, que és al grup MCP per defecte.
  - Proves: `tests/task-board.test.ts` (ordre, targetes, filtres, finestra de 14 dies, visibilitat, 404 i 403) i
    `contracts.test.ts`.

### OR-2 — Component de tauler al projecte i a Tasques

- **Goal:** veure el tauler en tots dos llocs.
- **Scope:**
  - `TaskBoard.vue` i `TaskCard.vue` (columnes, plegades i desplegades, la targeta del tiquet 02, títol que obre la fitxa);
  - Tasques amb el commutador «Llista · Tauler» i els filtres;
  - la pestanya «Tauler» del projecte amb el component, que substitueix el tauler d'ara;
  - per moure, de moment el selector d'estat de cada targeta.
- **Deps:** OR-1.
- **Done means:** a Tasques i al projecte veig les tasques per estat, amb les targetes del tiquet 02, filtres, Feta i Cancel·lada plegades, i un clic obre la fitxa.
- **Checklist:**
  - la vista i els filtres es conserven en recarregar;
  - estat buit i error de càrrega;
  - 375 px sense scroll de pàgina.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - `TaskBoard.vue` fa servir `useFetch` sense `await`, perquè es munta en canviar de vista. El tauler és una
    `region` que rep el focus i té l'scroll horitzontal a dins: la pàgina mai no en té.
  - Feta i Cancel·lada plegades són un botó estret amb el nom i el comptador, i es despleguen amb un clic.
  - Quines columnes estan desplegades es desa al navegador (`board.openClosed`).
  - A Tasques, la vista és a l'URL (`?view=board`) i també es desa. Hi ha filtres nous de projecte i persona, que
    serveixen per a la llista i per al tauler. «Assignades a mi» desactiva el filtre de persona, i el d'estat només
    surt a la llista.
  - Al projecte, la pestanya «Tauler» és el component, i crear tasques també el refresca. «Mostra les acabades» només
    queda a la llista.
  - Correcció d'accessibilitat: el nom accessible del botó d'una columna plegada comença pel text visible
    («Feta 2 en 2 setmanes: desplega la columna»), per `label-content-name-mismatch`.
  - Comprovat al navegador a escriptori i a 375 px, sense scroll de pàgina. Les vistes `tasks` i `project-Tauler` de
    la matriu d'axe passen.

### OR-3 — Moure targetes

- **Goal:** canviar l'estat arrossegant o amb «Mou…».
- **Scope:**
  - arrossegament HTML5 (només amb el ratolí) amb la columna de destinació il·luminada;
  - menú «Mou…» a cada targeta;
  - `PATCH` amb `version`;
  - anunci, focus a la targeta, 409 que la torna al seu lloc;
  - temporitzador en fer o cancel·lar, i «Desfés» en cancel·lar.
- **Deps:** OR-2.
- **Done means:** puc moure una targeta a qualsevol estat amb el ratolí, el teclat o el dit, ho sento anunciat i el focus és a la targeta. Si algú l'ha canviada abans, no es perd res i ho veig.
- **Checklist:**
  - focus després de tornar a carregar;
  - 409;
  - desfer una cancel·lació;
  - el temporitzador;
  - automatitzacions (`task.status_changed`) com ara.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - L'element que s'arrossega és el `li` de la targeta, amb `draggable` només si el punter és fi
    (`(pointer: fine)`). Mentre s'hi passa per sobre, la columna de destinació es veu amb un contorn discontinu.
  - També es pot deixar a Feta o Cancel·lada encara que estiguin plegades.
  - El menú «Mou…», un per targeta, té els altres sis estats. Esc el tanca i torna el focus al botó.
  - Després de moure:
    - l'anunci a la regió viva diu «{títol}: de {estat} a {estat}.»;
    - el focus va a la targeta; si va a parar a una columna plegada, a la columna;
    - si la tasca s'ha mogut a Feta o Cancel·lada, el temporitzador s'ofereix a aturar-se (`afterStatusChange`).
  - Si el canvi no s'accepta (409 o qualsevol error), avís d'error i recàrrega: la targeta surt on és de debò.
  - Cancel·lar mostra un avís visible amb «Desfés», que torna la tasca a l'estat d'abans amb la `version` nova.
  - El selector d'estat de les targetes desapareix: el reemplaça «Mou…».
  - Proves (`e2e/keyboard-task-board.spec.ts`):
    - «Mou…» amb el teclat, a escriptori i a 375 px, amb l'anunci i el focus;
    - desfer una cancel·lació;
    - un moviment amb una versió antiga, que torna la targeta on és de debò;
    - arrossegar a escriptori, disparant els esdeveniments `drag*` amb un `DataTransfer`. En aquest mode Playwright
      no completa l'arrossegament natiu del ratolí, així que no s'ha provat amb un ratolí real.

### OR-4 — Minimapa i mòbil

- **Goal:** desplaçar el tauler sense trackpad, i fer-lo servir al mòbil.
- **Scope:**
  - `BoardMinimap.vue`: miniatures (nom, comptador, ratlletes per targeta, vençudes marcades), rectangle sincronitzat amb el desplaçament, arrossegar i clicar, `nav` de botons «Ves a…» amb el focus a la capçalera de la columna;
  - només quan el tauler no hi cap, enganxat a sota amb `scroll-padding`;
  - al mòbil, una columna alhora i pestanyes d'estat.
- **Deps:** OR-2.
- **Done means:** amb un tauler ample, arrossego o clico el minimapa i el tauler es mou; amb el teclat salto a una columna; al mòbil canvio d'estat amb pestanyes. El focus mai queda tapat.
- **Checklist:**
  - redimensionar la finestra;
  - el rectangle segueix el desplaçament fet amb la roda o el teclat;
  - 375 px.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - `BoardMinimap.vue`:
    - mesura les seccions del tauler (`offsetLeft` i `offsetWidth` respecte de l'`scrollWidth`) amb un
      `ResizeObserver` i l'esdeveniment `scroll`, i el rectangle segueix el desplaçament fet amb la roda, el teclat o la
      barra;
    - arrossegar el rectangle mou el tauler en la mateixa proporció, i un clic al rectangle sense arrossegar salta a
      la columna que hi ha a sota;
    - mostra 30 ratlletes com a màxim per columna. Les vençudes són més altes, rodones i vermelles, de manera que la
      forma ja les distingeix.
  - Quan el minimapa és visible, el document té `scroll-padding-bottom: 7rem` (WCAG 2.4.11).
  - Saltar a una columna plegada (Feta o Cancel·lada) la desplega.
  - Mòbil (menys de 768 px): una columna alhora (`board.current`, desat al navegador), amb un `tablist` de botons per
    estat. Les fletxes, Inici i Fi canvien de pestanya. La pestanya triada es distingeix en negreta i subratllada, no
    només amb color.
  - En moure una targeta des del mòbil, la vista va a l'estat nou i el focus segueix la targeta. Al mòbil, Feta i
    Cancel·lada no es pleguen.
  - Comprovat al navegador: arrossegar el rectangle, botó «Ves a…» amb el focus a la capçalera, i pestanyes amb
    fletxes a 375 px. Prova `e2e/keyboard-task-board.spec.ts › minimap`, a escriptori i a 375 px; l'e2e de
    moviment s'ha adaptat al mode d'una columna.
  - Correcció d'accessibilitat: el nom dels botons del minimapa conté el text visible («Ves a Preparada 0: cap
    tasca»), per `label-content-name-mismatch`.

### OR-5 — Accessibilitat

- **Goal:** que el tauler compleixi A19.
- **Scope:**
  - vistes noves a la matriu d'axe: tauler de Tasques, tauler del projecte, «Mou…» obert, columnes desplegades, minimapa i pestanyes del mòbil;
  - recorregut amb teclat: obrir el tauler, moure una tasca amb «Mou…», saltar amb el minimapa, obrir la fitxa i tancar.
- **Deps:** OR-3, OR-4.
- **Done means:** axe no troba cap violació a les vistes noves, i tot el recorregut es pot fer només amb el teclat, amb el focus visible.
- **Checklist:** `bun run build && bun run test:e2e` en verd.
- **Fet (2026-11-18).** Decisions de construcció, INICIALS:
  - Quatre vistes noves a la matriu d'axe, a escriptori i a 375 px, en clar i en fosc:
    - `board-tasks`: el tauler de Tasques;
    - `board-move-menu`: «Mou…» obert al tauler del projecte;
    - `board-open-done`: Feta desplegada, o la seva pestanya al mòbil;
    - `board-minimap-jump`: un salt amb el minimapa, o una pestanya al mòbil.

    A més, la vista `project-Tauler`, que ja existia. Totes passen sense violacions sense haver de tocar res més.
  - Recorregut amb teclat a `e2e/keyboard-task-board.spec.ts`, a escriptori i a 375 px:
    - Tab fins a «Mou…», tria «Bloquejada» i comprova l'anunci i el focus a la targeta;
    - a escriptori, el botó «Ves a Bloquejada…» del minimapa, amb el focus a la capçalera; al mòbil, la pestanya amb
      les fletxes;
    - Tab fins al títol, Retorn obre la fitxa, i Esc la tanca i torna el focus al títol.

    El focus és visible a cada pas.

### OR-6 — Docs i verificació

- **Goal:** que `docs/` ho reculli.
- **Scope:**
  - `product-spec`, `permissions`, `integrations`, `decisions`, `verification` (A19 i A04);
  - `deployment.md`: «Upgrading to v0.13.0»;
  - el changelog;
  - una nota «Fet» a cada OR.
- **Deps:** OR-1 a OR-5.
- **Done means:** `docs/` descriu el comportament real de la v0.13.0 i la verificació cita proves que s'han executat.
- **Checklist:**
  - proves, tipus i e2e en verd;
  - el recompte de camins de l'OpenAPI coincideix amb el codi.
- **Fet (2026-11-18).**
  - `docs/product-spec.md` té una secció nova, «Tauler de tasques per estat». També s'han actualitzat
    `permissions.md`, `integrations.md`, `decisions.md`, `deployment.md` («Upgrading to v0.13.0») i
    `verification.md` (v0.13.0, A04 i A19).
  - `data-model.md` no canvia, perquè no hi ha cap migració.
  - L'OpenAPI té 224 camins (223 + `/task-board`).
