# Llista ràpida i objectius — spec

## Version & scope

**v0.11.0** · brief [features/quick-list-goals.md](../features/quick-list-goals.md) · mapa [quick-list-goals](../plans/quick-list-goals/map.md).

**Dins:** R1–R9 del brief.

**Fora:**
- Editor de blocs tipus Notion per a la nota (pathfinder separat, [backlog](../backlog.md)); fins llavors, Markdown com la resta de l'app.
- Hora, durada o prioritat als elements; assignar elements a altres persones.
- Regles de repetició lliures (RRULE) i calendari de festius.
- Correu de resum; avisos de la llista ràpida; OKR complets (key results ponderats, alineació en cascada).
- Res al portal.

## Decisions locked

Tiquets:
- [01 Llistes i objectius en eines comparables](../plans/quick-list-goals/decisions/01-llistes-i-objectius-en-eines-comparables.md) ([asset](../plans/quick-list-goals/assets/01-llistes-i-objectius-en-eines-comparables.md)): arrossegament marcat, la trampa és l'acumulació, reordenar amb Alt+fletxes.
- [02 Element de la llista ràpida](../plans/quick-list-goals/decisions/02-element-de-la-llista-rapida.md): privat; títol, dia opcional, nota; vincles a objectiu, client, projecte; s'esborra de debò.
- [03 Dies, arrossegament i ordre](../plans/quick-list-goals/decisions/03-dies-arrossegament-i-ordre.md): passa sol a avui amb «arrossegat N dies»; «Cal decidir» als 5 dies; avui + 7 dies + «Sense dia»; arrossegar, Alt+↑↓, «Mou…»; fets ratllats.
- [04 Objectius](../plans/quick-list-goals/decisions/04-objectius-periode-propietari-i-progres.md): d'empresa o personals; setmana dl–dg o mes; tres mesures; desglossament en elements i tasques (vincular = compartir); tancament a mà i «Porta'l».
- [05 Avui i objectius](../plans/quick-list-goals/decisions/05-avui-i-on-es-veuen-els-objectius.md): temporitzador → franja d'objectius → llista → graella; pàgina «Objectius».
- [06 API, agents, avisos i automatitzacions](../plans/quick-list-goals/decisions/06-api-agents-avisos-i-automatitzacions.md): privat = persona i els seus assistents; agents de l'empresa: objectius d'empresa excepte tancar; dos avisos i dos esdeveniments.
- [07 Recurrència](../plans/quick-list-goals/decisions/07-recurrencia.md): sis patrons amb «cada N»; una repetició oberta alhora; objectius recurrents.
- [08 Resum de període](../plans/quick-list-goals/decisions/08-resum-de-periode.md): resum d'empresa i personal separats; pàgina Objectius i targeta a Avui el primer dia; sense correu.
- Mapa (Notes): entitats separades de les tasques; convertir un element en tasca.

Decisions de spec, INICIALS:
- **Arrossegament sense reescriure.** `day` és el dia de l'element; un obert amb `day` < avui surt a avui amb «arrossegat (avui − `day`) dies»; amb 5 o més, a «Cal decidir». Moure'l a mà canvia `day` (i reinicia el comptador). `planned_on` guarda el primer dia previst, per a l'historial.
- **Resum personal sense esborrats.** Esborrar és de debò: el resum compta fets i no fets (repeticions substituïdes) i els que encara són a «Cal decidir», però no els esborrats (no es guarda rastre de res esborrat).
- **Avui carrega per parts.** La llista (`GET /quick-list`) i els objectius actius (`GET /goals/active`) són rutes pròpies que Avui crida a part de `GET /today`, cadascuna amb el seu estat d'error.
- **Ordre:** `position` enter per dia; moure reescriu les posicions del dia de destinació en la mateixa transacció.

## User stories & flows

1. **Afegir:** Avui → camp «Afegeix a avui» → títol + Retorn. El botó «Més» obre dia, nota, repetició i vincles (objectiu, client, projecte).
2. **Al dia:** marcar fet (queda ratllat al final, «Desfés»), arrossegar, Alt+↑↓, «Mou…» (Avui, Demà, Dilluns vinent, Sense dia, Tria data), obrir per editar, esborrar (en una repetició: «només aquesta» o «tota la sèrie»), «Converteix en tasca» (projecte que veig, persona, venciment).
3. **Cal decidir:** grup a dalt de la llista amb els que porten 5 dies o més; a cada un, «Planifica», «Sense dia» o «Esborra».
4. **Objectiu:** Objectius → «Nou objectiu» → empresa o personal, setmana o mes (aquesta / la vinent), títol, descripció, mesura (comptador amb meta, elements, fet / no fet), responsable (empresa), «es repeteix». A la fitxa: +1 / −1, fet, elements i tasques vinculats, «Afegeix un element» (a la meva llista, vinculat).
5. **Fi de període:** l'objectiu passa a «Per tancar» (avís al responsable) → «Tanca» amb resultat (assolit, parcial, no assolit, descartat) i nota opcional, o «Porta'l al període següent».
6. **Resum:** el dilluns i el dia 1, targeta a Avui («La setmana passada: 2 de 3 objectius assolits · 14 fets») que obre el resum a Objectius.
7. **Assistent:** amb MCP (grups `QuickList` i `Goals`), un assistent OAuth afegeix a la llista de la persona i suma al comptador d'un objectiu.

## Architecture touchpoints

- **`server/database/schema/planning-lists.ts`** (migracions 0031 llista i sèries, 0032 objectius i `tasks.goal_id`).
- **`server/services/quick-list/`:** `items.ts` (vista d'Avui calculada, crear, editar, moure i reordenar, fet i desfer, esborrar, historial), `series.ts` (regles, materialització en llegir, substitució, aturar), `convert.ts` (tasca, patró de `next-steps.convertStep`).
- **`server/services/goals/`:** `goals.ts` (CRUD, visibilitat, mesura i progrés, comptador, tancar, portar, recurrents materialitzats en llegir), `links.ts` (vincular elements i tasques amb les regles de compartir i d'àrea), `summary.ts`, `notices.ts` (planificador: «Per tancar»).
- **Visibilitat:** helper `canSeeGoal(actor, goal)`: empresa → qualsevol usuari intern; personal → només `owner_id = actor.userId` amb `actor.kind = 'person'`. La llista: sempre `owner_id = actor.userId` i `requirePerson(actor)`; mai un `userId` al camí ni al cos.
- **Tasques:** `tasks.goal_id` (FK `set null`); vincular només si l'àrea del projecte és d'empresa i `all_internal`; moure el projecte a una àrea que no ho és desvincula les seves tasques (auditat), al servei de projectes.
- **Avisos:** tipus `goal_to_close`, `goal_closed` a `TEAM_NOTIFICATION_KINDS`.
- **Automatitzacions:** `goal.target_reached`, `goal.closed` al catàleg (grup nou `goals`, `installationOnly`).
- **Contractes:** tags `QuickList` i `Goals`; MCP: dos grups nous, no per defecte. Cap ruta porta `approval`.
- **UI:** `app/pages/today.vue` (franja `GoalStrip`, `QuickList`, targeta de resum), `app/pages/goals/index.vue` i `goals/[id].vue`; components `QuickItem`, `QuickItemFields`, `QuickMoveMenu`, `RepeatFields`, `GoalCard`, `GoalFields`, `GoalCloseDialog`, `PeriodSummary`. Entrada «Objectius» al menú.

## API

Totes `auth: 'any'`, internes (un usuari de client rep 403).

**`QuickList`** (només la persona; una identitat d'agent rep 403 `agent_not_allowed`; un assistent OAuth actua com la persona):
- `GET /quick-list` → `{ today, decide[], days[{ day, items[] }] (avui + 7), noDay[], counts }`; cada element amb `carriedDays`.
- `GET /quick-items?status=done|missed&from&to` (historial).
- `POST /quick-items` (`{ title, day?, note?, goalId?, clientId?, projectId?, repeat? }`) · `PATCH /quick-items/{id}` (`{ …, version }`).
- `POST /quick-items/{id}/move` (`{ day: date | null, position?, version }`) · `/done` · `/undo` · `/convert` (`{ projectId, assigneeId?, dueDate? }`).
- `DELETE /quick-items/{id}?series=true`.
- `PATCH /quick-series/{id}` (`{ title?, note?, repeat?, version }`) · `POST /quick-series/{id}/stop`.
- `GET /exports/quick-list.json` · `.csv` (la llista i els objectius personals de qui exporta).

**`Goals`:**
- `GET /goals?scope=company|personal&period=week|month&start=YYYY-MM-DD&status=open|to_close|closed` · `GET /goals/active` (els que em toquen, per a Avui).
- `POST /goals` (`{ scope, period, startsOn, title, description?, measure, target?, ownerId?, repeats? }`) · `GET /goals/{id}` (amb desglossament visible) · `PATCH /goals/{id}`.
- `POST /goals/{id}/count` (`{ delta: ±1…, version }`) · `/done` · `/undo`.
- `POST /goals/{id}/close` (`{ outcome, note?, version }`) · `/carry` — `personOnly`.
- `POST /goals/{id}/archive` · `/stop-repeat`.
- `GET /goals/summary?period=week|month&start=YYYY-MM-DD&scope=company|personal`.
- `PATCH /tasks/{id}` accepta `goalId`.

**Errors nous:** `quick_item_not_found` (també per a un id aliè), `goal_not_found` (també per a un personal aliè), `goal_closed`, `goal_measure_mismatch` (comptar en un objectiu que no és de comptador, etc.), `goal_link_forbidden` (personal ↔ empresa, àrea no visible a tot l'equip, àrea personal), `invalid_period_start` (no és dilluns o dia 1), `invalid_repeat`.

## Schema

- **`quick_series`:** id, owner_id (persona), title, note, rule jsonb (`freq`: `daily` · `weekdays` · `weekly` · `monthly` · `quarterly` · `yearly`; `interval` ≥ 1; `weekdays` 1–7 per a `weekly`; `monthDay` 1–31 o `last` per a `monthly`/`quarterly`/`yearly`), starts_on, last_on, goal_id, client_id, project_id, stopped_at, version, timestamps.
- **`quick_items`:** id, owner_id, title (≤ 300), note (≤ 20 000), day (date, null = sense dia), planned_on, position int, status (`open` · `done` · `missed`), done_on, done_at, series_id (FK `set null`), occurrence_on (dia de la repetició), goal_id, client_id, project_id, task_id (convertit), version, timestamps. Checks: `done` ⇔ `done_on`; `missed` només amb `series_id`. Únic parcial (series_id) on status = `open`; únic (series_id, occurrence_on). Índex (owner_id, status, day).
- **`goals`:** id, scope (`company` · `personal`), owner_id (responsable o propietari; persona), title, description, period (`week` · `month`), starts_on, measure (`counter` · `items` · `binary`), target int (> 0, només `counter`), count int ≥ 0, done_at (`binary`), status (`open` · `closed`; «Per tancar» es deriva: obert i període acabat), outcome (`achieved` · `partial` · `missed` · `dropped`), close_note, closed_at, closed_by, carried_from_id, repeat_root_id, repeats bool, archived_at, created_by, version, timestamps. Checks: `closed` ⇔ outcome; únic (repeat_root_id, starts_on).
- **`tasks.goal_id`** (FK `set null`).
- Avisos: `goal_to_close`, `goal_closed`.

## Behaviors

Per ordre de risc:
1. **Privacitat:** un element, una sèrie o un objectiu personal d'una altra persona no existeix per a ningú més —ni admin, ni agents de l'empresa, ni cerca, comptadors, exportacions d'admin, esdeveniments o avisos—: les rutes responen 404 igual que per a un id inexistent. Les identitats d'agent reben 403 a `QuickList`; un assistent OAuth hi arriba com la persona.
2. **Compartir per vincle:** un element vinculat a un objectiu d'empresa en mostra títol i estat dins de l'objectiu (fitxa, resum d'empresa) a qualsevol usuari intern; desvincular-lo el torna privat. Res de l'àrea personal ni cap objectiu personal es vincula amb res d'empresa (`goal_link_forbidden`). Una tasca només es vincula si la seva àrea és d'empresa i `all_internal`; si el projecte canvia d'àrea i deixa de complir-ho, es desvincula (auditat).
3. **Arrossegament i «Cal decidir»:** calculats en llegir amb el dia civil de la zona de l'empresa; mai s'arxiva ni s'esborra res sol; moure'l a mà reinicia el comptador.
4. **Repeticions:** una sola oberta per sèrie (restricció de BD); en arribar la següent, l'oberta passa a `missed` i neix la nova en la mateixa transacció; idempotent i segur amb lectures concurrents (únic per `occurrence_on`). Editar la sèrie s'aplica a la següent; aturar-la deixa l'oberta com a element normal.
5. **Progrés sense inventar:** comptador = count / target; elements = fets / vinculats (elements + tasques fetes / totals); binari = fet o no. Sense res vinculat o sense meta → «sense mesura», mai 0 %. Cap veredicte automàtic; un objectiu acabat i obert és «Per tancar».
6. **Objectius recurrents:** en llegir un període posterior, neix el següent (mateix nom, mesura i meta, buit), una sola vegada (únic per arrel i inici); «Porta'l» crea l'enllaçat amb els elements oberts moguts.
7. **Concurrència i idempotència:** `version` a totes les edicions (409 `stale`); `Idempotency-Key` a crear, convertir, comptar i portar; `count` amb delta atòmic.
8. **Convertir en tasca:** crea la tasca (projecte que la persona veu, títol, nota, persona, venciment) i marca l'element fet en una transacció; avisa l'assignada.
9. **Tancar només persones:** `close` i `carry` són `personOnly`; el responsable d'un objectiu d'empresa és sempre una persona; tancar un objectiu d'empresa avisa l'equip i dispara `goal.closed`; arribar a la meta dispara `goal.target_reached` un sol cop.
10. **Accessibilitat:** reordenar i moure de dia sense ratolí (Alt+↑↓ amb focus a l'element i anunci, menú «Mou…»); estats (arrossegat, fet, per tancar) amb text, no només color.

## Build tickets

### OR-1 — Llista ràpida a Avui

- **Goal:** apuntar, fer i moure coses petites per dia, privades.
- **Scope:** migració 0031 (`quick_items`, sense sèries encara); serveis i rutes de la llista (vista d'Avui calculada, crear, editar, moure i reordenar, fet i desfer, esborrar, historial), vincles opcionals a client i projecte visibles; UI: llista a Avui sota el temporitzador (afegir amb Retorn, avui + 7 dies plegats, «Sense dia», «Cal decidir», fets ratllats), arrossegar, Alt+↑↓ i «Mou…», historial «Fets».
- **Deps:** cap.
- **Done means:** a Avui puc apuntar un element amb una línia, demà el veig amb «arrossegat 1 dia» i als 5 dies a «Cal decidir», el puc moure i reordenar només amb teclat, i cap altre usuari (admin inclòs) ni cap agent de l'empresa no el pot veure per cap ruta.
- **Checklist:** proves de privacitat (404 per a id aliè, 403 per a agents, res a exportacions d'admin); arrossegament amb canvi de dia a la zona de l'empresa; posicions coherents amb moviments concurrents; contractes i respostes.
- **Fet (2026-11-17).** Decisions de construcció, INICIALS:
  - Un id aliè respon `not_found` (el mateix codi que un d'inexistent), en lloc d'un `quick_item_not_found` propi; moure un element fet respon 409 `quick_item_done`.
  - Les rutes no són `personOnly` (això deixaria fora els assistents OAuth): el servei exigeix una persona, i els assistents hi arriben com ella.
  - Reordenar amb `beforeId` / `afterId` sobre un ordre global de la persona (posicions renumerades amb un bloqueig per persona); dins d'avui, un element arrossegat conserva el seu dia i només canvia de lloc.
  - La vista porta també `later` (oberts més enllà dels 7 dies), perquè cap element amb data quedi amagat.
  - Res de la llista s'audita: és privada i res no surt fora.
  - Fets: un element fet avui surt a avui encara que fos d'un dia passat o sense dia.

### OR-2 — Repeticions

- **Goal:** elements que es repeteixen sense apilar-se.
- **Scope:** `quick_series` i camps de sèrie a `quick_items`; sis patrons amb «cada N»; materialització en llegir amb substitució (`missed`); editar la sèrie, aturar-la, esborrar «només aquesta» o «tota la sèrie»; la de demà com a «prevista»; UI `RepeatFields`.
- **Deps:** OR-1.
- **Done means:** «revisar correus» cada dia laborable surt cada dia de dl a dv, si un dia no es fa queda «no feta» a l'historial i l'endemà n'hi ha una sola, i dues lectures alhora no en creen dues.
- **Fet (2026-11-17).** Decisions de construcció, INICIALS:
  - La primera repetició es crea en el moment (el primer dia de la regla a partir del dia triat, o d'avui); les següents, en llegir la llista, sota el bloqueig de la persona.
  - Si passen dies sense llegir la llista, només es crea l'última repetició que toca: les dels dies no llegits no queden com a «no fetes».
  - Una repetició oberta d'un dia passat surt a avui amb «arrossegat N dies», però mai a «Cal decidir»: l'espera la següent.
  - Una «no feta» es pot fer més tard; reobrir-la amb una altra d'oberta de la mateixa sèrie respon 409 `quick_series_open`.
  - Canviar la regla compta «cada N» des d'avui; editar la sèrie es fa des de l'edició d'una repetició amb «Aplica-ho també a les repeticions següents».
  - «Previstes»: només la propera de cada sèrie dins dels 7 dies, sense crear-la.
  - Dies laborables amb «cada N setmanes»; sense calendari de festius.

### OR-3 — Objectius

- **Goal:** objectius setmanals o mensuals amb progrés i tancament.
- **Scope:** migració 0032 (`goals`, `tasks.goal_id`); CRUD, visibilitat empresa / personal, tres mesures, comptador, fet, vincular elements i tasques amb les regles de compartir i d'àrea, «Per tancar», tancar, «Porta'l», recurrents; pàgina «Objectius» (setmana i mes, fletxes, filtre, historial) i fitxa; franja a Avui; entrada al menú.
- **Deps:** OR-1.
- **Done means:** creo «Trobar 3 clients» d'empresa per a aquest mes, hi sumo +1 des d'Avui, l'equip el veu i un company no veu cap element privat meu que no hi hagi vinculat; en acabar el mes surt «Per tancar» i el tanco com a parcial, i el mes següent en neix un de nou si es repeteix.
- **Fet (2026-11-17).** Decisions de construcció, INICIALS:
  - Qualsevol persona interna crea un objectiu d'empresa i en tria el responsable (una persona activa); editar-lo, tancar-lo, portar-lo i arxivar-lo és del responsable o d'un admin. Comptar i marcar com a fet ho pot fer tothom qui el veu.
  - Període, mesura i abast no canvien un cop creat; la meta sí.
  - Comptar no demana `version` (és atòmic i concurrent) i accepta `Idempotency-Key`; marcar com a fet un objectiu binari tampoc.
  - `reached_at` guarda la primera vegada que arriba a la meta (comptador ≥ meta, tot el desglossament fet o fet); l'esdeveniment arriba a l'OR-5.
  - Recurrents: el període nou neix en llegir, només per al període actual (no es creen períodes saltats), i el flag `repeats` passa a l'últim de la sèrie; aturar o arxivar talla la sèrie.
  - «Porta'l» es pot fer un cop per objectiu, abans o després de tancar-lo; mou els elements oberts i les tasques no acabades i no compta les fetes.
  - Les sèries de la llista ràpida encara no porten objectiu (només els elements); FUTUR si cal.
  - A la barra inferior del mòbil «Objectius» no hi cap: és al calaix «Més», a la paleta i a `g o`.

### OR-4 — Convertir en tasca i resum de període

- **Goal:** passar un element a projecte i veure com ha anat cada període.
- **Scope:** `POST /quick-items/{id}/convert`; `GET /goals/summary` (empresa i personal); resum a la pàgina Objectius; targeta a Avui el dilluns i el dia 1, que es pot tancar (recordat per persona i període).
- **Deps:** OR-1, OR-3.
- **Done means:** un element es converteix en tasca d'un projecte que veig i queda fet; el dilluns veig a Avui el resum de la setmana passada, i el resum d'empresa no conté res personal.
- **Fet (2026-11-17).** Decisions de construcció, INICIALS:
  - Convertir: la persona per defecte és qui converteix i el venciment, el dia de l'element; l'element queda fet amb `task_id`. Un projecte acabat o arxivat respon 409 `project_closed`. L'objectiu de l'element no passa a la tasca.
  - Resum personal: «esperant una decisió» compta el que hi ha ara a «Cal decidir», no el que hi havia en acabar el període; els esborrats no es compten.
  - Els agents només tenen resum d'empresa.
  - La targeta d'Avui (`GET /goals/summary/due`) no surt si el resum és buit; tancar-la es desa a `summary_dismissals` per persona i període.
  - A Objectius, el resum surt en mirar un període ja acabat.

### OR-5 — Agents, MCP, avisos i automatitzacions

- **Goal:** que els assistents i els agents hi treballin, i que els objectius avisin.
- **Scope:** grups MCP `QuickList` i `Goals` (no per defecte); identitats d'agent: 403 a la llista, objectius d'empresa sense tancar; avisos `goal_to_close` i `goal_closed` (planificador, preferències, correu); esdeveniments `goal.target_reached` i `goal.closed` (només instal·lació, sense títols d'elements); exportació personal JSON i CSV.
- **Deps:** OR-3.
- **Done means:** un assistent OAuth m'afegeix un element i suma +1 a un objectiu; un agent de l'empresa no arriba a la meva llista però crea un objectiu d'empresa i no el pot tancar; una regla «objectiu d'empresa tancat → avisa l'admin» funciona.
- **Fet (2026-11-17).** Decisions de construcció, INICIALS:
  - Rol de destinatari nou `goal_owner` (responsable de l'objectiu); en esdeveniments d'objectius, els rols vàlids són aquest i qui ho ha fet; `{owner.name}` dona el responsable.
  - «Meta assolida» es dispara des de `reached_at` (un sol cop, encara que després baixi); també quan s'hi arriba fent un element o una tasca vinculats.
  - «Per tancar» també avisa el propietari d'un objectiu personal (és seu); dedupe per objectiu.
  - «Objectiu tancat» va a totes les persones internes actives excepte qui el tanca; es pot treure del correu a les preferències.
  - L'exportació personal (`/exports/quick-list.json` i `.csv`) és un document propi com l'exportació de dades, sense esquema tancat; els enllaços són a «Fets».

### OR-6 — Accessibilitat

- **Scope:** matriu A19 amb Avui (llista amb dies, «Cal decidir», fets, franja d'objectius, targeta de resum), formulari d'element amb repetició, menú «Mou…», historial, pàgina i fitxa d'Objectius, diàleg de tancament; recorregut amb teclat: afegir un element, reordenar-lo amb Alt+↑↓, moure'l a demà amb «Mou…», marcar-lo fet; crear un objectiu de comptador i sumar-hi.
- **Deps:** OR-1–OR-5.
- **Done means:** zero violacions a escriptori i 375 px, clar i fosc, i el recorregut passa.
- **Fet (2026-11-17).** 15 vistes noves a la matriu i `e2e/keyboard-goals.spec.ts` (escriptori i 375 px). Decisions de construcció, INICIALS:
  - La franja d'objectius és un desplegable amb l'enllaç «Tots» fora del `summary` (cap control niat).
  - Els enllaços petits d'un element (client, projecte, objectiu, nota) i els botons de «Cal decidir» tenen com a mínim 24 px d'alt (WCAG 2.5.8).
  - El botó que obre els camps de l'element nou es diu «Opcions» (el nom visible és el nom accessible i no es confon amb el «Més» de la barra del mòbil).
  - L'enllaç d'exportació JSON comença el seu nom accessible per «JSON».

### OR-7 — Docs i verificació

- **Done means:** `docs/product-spec.md`, `data-model.md`, `permissions.md` (privacitat de la llista i compartir per vincle), `integrations.md`, `roadmap.md` i `decisions.md` al dia; `docs/verification.md` amb les proves i els criteris A04, A13, A17, A19 i A20 revisats; changelog de la v0.11.0.
- **Fet (2026-11-17).** Docs al dia; criteris A04, A13, A17, A19 i A20 revisats a `docs/verification.md`; el full de ruta marca la v0.11.0 com a construïda.
