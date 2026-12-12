# De l'oferta al projecte: plantilles de servei — spec

## Version & scope

**v0.37.0** · brief [features/offer-to-project.md](../features/offer-to-project.md) · mapa
[plans/offer-to-project](../plans/offer-to-project/map.md) · prototip de referència
[08-prototip-r2-claude.html](../plans/offer-to-project/assets/08-prototip-r2-claude.html) (composició i llenguatge
visual; les dades són il·lustratives, mana aquesta spec).

**Dins:** R1–R8 del brief. **Fora:** el menú lateral (tiquet 09, publicat a la v0.36.5); text o condicions comercials a
la plantilla; aplicar una plantilla a un projecte existent; diverses predecessores per tasca; facturar sol; signatura;
passarel·les; el redisseny visual de les pàgines (v0.38.0).

## Decisions locked

Del propietari, CONFIRMAT (2026-12-11):
- [01](../plans/offer-to-project/decisions/01-ofertes-plantilles-i-projectes-en-eines-comparables.md): el servei és la
  plantilla i es tria a l'oferta; marge mínim/màxim (nul = obert); proposar i no moure; cobraments en % = «a punt per
  facturar»; cap bloqueig per cobrament.
- [02](../plans/offer-to-project/decisions/02-que-es-una-oferta-i-com-es-diu.md): oferta = projecte plantejat, «Oferta»
  a la UI, API igual; tipus = plantilla; bloc «Origen».
- [03](../plans/offer-to-project/decisions/03-que-afegeix-una-plantilla-de-servei.md): fites → fases; «després de» amb
  marge en dies laborables des del venciment de la predecessora; pla en % amb moment; línies de pressupost opcionals.
- [04](../plans/offer-to-project/decisions/04-dependencies-entre-tasques-al-projecte.md): dependències reals al
  projecte; «Reprograma les N següents» amb `preview`; tancades no es mouen; marge obert = «per programar».
- [05](../plans/offer-to-project/decisions/05-prepara-el-projecte-en-guanyar.md): pantalla «Prepara el projecte», tot o
  res, actiu si té data d'inici; pressupost i oferta s'ofereixen l'un a l'altre, mai sols.
- [06](../plans/offer-to-project/decisions/06-cobraments-i-execucio.md): l'espera avisa i no bloqueja; fase acabada →
  «a punt per facturar» + avís; «en guanyar» a punt en crear el projecte.
- [07](../plans/offer-to-project/decisions/07-api-agents-i-abast.md): tot per API/MCP/assistent amb `preview`.
- [08](../plans/offer-to-project/decisions/08-prototip-del-flux.md): cadena vertical; cobraments a la franja de fases;
  segon carril per a tasques en paral·lel i sense conflicte a Avui; casella del pressupost desmarcada; guanyar sense
  preparar demana la data; tons de l'app.

Decisions de spec, INICIALS (2026-12-11, preses pel lead amb l'autonomia que el propietari va donar per a la nit):
- **Una predecessora per tasca** (`after`), final → inici. Les branques són dues tasques després de la mateixa. Subtasques
  sense `after` (l'encadenament és de tasques de primer nivell): una tasca que en segueix una altra o que en tenen
  altres darrere no pot passar a subtasca (`400 invalid_relation`). Les escriptures de la cadena i del pla de cobrament
  d'un projecte van d'una en una (bloqueig per projecte): dues dependències alhora no tanquen un cicle.
- **Càlcul de dates** (una sola funció pura per a la plantilla, «Prepara el projecte» i reprogramar,
  `server/services/templates/schedule.ts`): tasca sense predecessora → `inici + dueOffsetDays` passat al laborable
  següent (com a la v0.23.0); amb predecessora → venciment de la predecessora + `lagMinDays` dies **laborables**
  (0 = el mateix dia); predecessora sense data → «per programar» (`after_unscheduled`); `lagMinDays` nul → «per
  programar» (`open_lag`). Una data posada a mà es manté (també en dia no laborable, amb avís `non_working_day`) i
  avisa si queda abans del mínim (`lag_too_short`) o després del màxim (`lag_exceeded`). Un cicle és `400
  dependency_cycle`.
- **Data d'una fase** = el seu `offsetDays` (com a la v0.23.0); si no en té, el venciment més tardà de les seves tasques
  amb data.
- **Reprogramar** (`POST /projects/{id}/reschedule`): opcionalment mou la tasca a `dueDate` i recalcula les següents
  (totes les descendents per `after`, en ordre). Una tasca tancada no es mou però les seves següents es calculen des del
  seu venciment. Fix (sense màxim, o màxim = mínim): exactament el mínim, també si la següent s'havia mogut més enllà a mà (i una data a mà més tardana avisa `lag_exceeded`). Rang: es manté la distància anterior (en laborables) si hi cap; si no,
  s'ajusta al límit més proper. Obert: no es mou. Sense `preview` aplica tot en una transacció (`Idempotency-Key`,
  auditat `task.reschedule`); amb `expectedChanges` (els `changes` de la vista prèvia) refusa amb `409 stale` i els
  canvis nous si el càlcul ja no dona el mateix (algú ha tocat la cadena entremig): la UI els torna a ensenyar. «N» = quantes tasques canviaria la crida sense `dueDate`; `GET /projects/{id}/chain` la
  dona per a cada tasca.
- **En paral·lel** és una marca de la tasca. Dos blocs pendents que se solapen a Avui no fan conflicte si **totes dues**
  tasques la porten. Les sessions de temps no canvien.
- **Pla de cobrament de la plantilla:** `payments[]` amb `key`, `label`, `percent` (3 decimals, suma exacta 100),
  `moment` `on_win` | `phase_end` (amb `milestoneKey`) | `project_end` | `date` (amb `offsetDays` des de l'inici).
  Una tasca pot esperar un cobrament (`paymentKey`). Els percentatges els veu qualsevol intern.
- **Cobraments del projecte** (`project_payments`, nous): còpia del pla en crear el projecte, amb la fase, la data
  prevista (`date`: inici + dies), estat `pending` | `ready` i enllaç opcional a una fita del pla de facturació del
  pressupost (`quote_milestone_id`, per posició quan el pressupost acceptat té el mateix nombre de fites). `on_win` neix
  `ready`. Quan una tasca o subtasca es tanca (feta o cancel·lada) i deixa la seva fase sense tasques obertes (amb almenys una
  feta; les subtasques compten), els cobraments `phase_end` d'aquella fase passen a `ready`; quan no queda cap tasca oberta al projecte, els
  `project_end`. `date` queda pendent amb la data prevista (comptabilitat la factura quan toca). Mai torna enrere sol.
  Passar a `ready` avisa (`payment_ready`) qui té la marca de comptabilitat; no s'envia per push per defecte.
- **Projecció:** l'equip veu de cada cobrament etiqueta, %, moment, fase i `received` (cobrat del tot); amb la marca de
  comptabilitat, a més, `status`, la factura (número, estat, cobrat) i l'import de la fita del pressupost.
- **Espera d'un cobrament** (`tasks.payment_id`): la tasca diu «Cobrament pendent» o «rebut» i es pot començar igual.
  Treure-la (`paymentId: null`) la pot fer qui pot editar la tasca i queda a l'auditoria (`task.payment_wait_lifted`).
- **Línies de pressupost de la plantilla:** `quoteLines` (la mateixa forma que les línies d'un pressupost) en `jsonb`;
  només es veuen i es desen amb la marca de comptabilitat (`403 accounting_forbidden`; omeses = es conserven). Són un
  esborrany: cap aprovació. `POST /quotes` amb `fromTemplate: true` i una oferta amb servei omple les línies (si el cos
  no en porta) i el pla de facturació en %.
- **Guanyar:** amb servei triat a l'oferta, `startDate` és obligatori (`400 start_date_required`). Tres camins:
  1) `template` amb `tasks`/`milestones` (el que surt de «Prepara el projecte») → projecte sencer, **actiu** si té data;
  2) sense `template` → projecte en esborrany amb data d'inici, client, servei, fases i cobraments, sense tasques, i
  «Prepara el projecte» pendent (`projects.needs_preparation`); 3) oferta sense servei → com abans (`startDate`
  opcional). `acceptQuote: { id, version }` accepta aquell pressupost enviat de l'oferta en la mateixa transacció
  (marca de comptabilitat; desmarcat a la UI). Acceptar un pressupost amb `winPlanned` d'una oferta amb servei demana
  `startDate` i fa el camí 2.
- **«Prepara el projecte» més tard** (`POST /projects/{id}/prepare`): només amb `needs_preparation`; crea les tasques,
  posa dates a les fases, desa la data d'inici i passa a actiu; tot o res; `preview`. Cada cobrament del servei troba
  el del projecte (creat en guanyar) per etiqueta i moment, mai només per posició; una tasca que espera un cobrament que
  el projecte no té es crea sense l'espera i l'avís `payment_wait_omitted` ho diu (també a la vista prèvia). La pendent surt a Avui del
  responsable (atenció `prepare_project`) des de 14 dies abans de l'inici.
- **Origen** (`GET /projects/{id}/origin`): oferta (nom, estat), client, servei (nom si el veig) i, només amb la marca de
  comptabilitat, els pressupostos lligats a l'oferta o al projecte.
- **Tons de fase:** `sky`, `sage`, `sand`, `rose`, `lilac`, `teal` (`--tone-*`); nul = per posició. Mai l'únic senyal:
  la fase sempre porta nom.
- **Plantilla d'exemple «Formació»** (`POST /project-templates/example`): crea una plantilla privada del qui la crida
  amb el cas del propietari (dos cobraments del 50 %, cinc tasques encadenades); textos d'i18n; mai al seed ni a
  l'arrencada. La UI l'ofereix a la pestanya «Plantilles» (INICIAL: substitueix crear-la a producció, tiquet 07).
- **Noms a la UI:** «Projecte plantejat» → «Oferta»; «Fites» d'una plantilla → «Fases».

## User stories & flows

1. **Oferta:** a la fitxa del client, «Nova oferta» → nom + servei (targetes amb la franja de fases i cobraments) →
   desa. Al pipeline, filtre per servei.
2. **Guanyar:** «Guanyada» → diàleg amb data d'arrencada (obligatòria amb servei), àrea, responsable i, si hi ha un
   pressupost enviat i tinc la marca, «Marca el pressupost com a acceptat» (desmarcat) → «Prepara el projecte» (pantalla)
   o «Guanya i prepara més tard».
3. **Prepara el projecte:** cadena vertical (fases amb el seu color, marges amb alçada en dies, rang suau, obert
   ratllat), franja de fases amb els cobraments; clicar un marge el canvia (Fix/Rang/Obert, − +); una tasca obre les
   opcions (data, títol, persona, treure); ‹ › mou un dia laborable; «Desfés»; «Crea el projecte» a la barra de baix.
4. **Projecte:** bloc «Origen»; «Cadena» amb «Ara toca», per programar i «Reprograma les N següents» (vista prèvia
   abans → després, aplicar); esperes de cobrament a les tasques; «Cobraments» (amb la marca: estat, import, esborrany
   de factura).
5. **Agent:** `createPlannedProject` amb `templateId` → `instantiateProjectTemplate` amb `preview` i `tasks` →
   `winPlannedProject` (proposta si hi ha imports) → `rescheduleProject` amb `preview`.

## Architecture touchpoints

- `server/services/templates/`: `schedule.ts` (nou, pur), `templates.ts` (cos ampliat), `instantiate.ts` (edicions,
  dependències, cobraments, fases), `example.ts` (nou), `workdays.ts` (`add`).
- `server/services/chain.ts` (nou): cadena, reprogramar, cobraments, origen i preparar.
- `server/services/tasks.ts` (`changeTask`): camps nous, cicles, espera auditada, fase acabada → cobraments.
- `server/services/pipeline/planned-projects.ts`: `templateId`, guanyar amb data i preparar més tard, `acceptQuote`.
- `server/services/accounting/quote-actions.ts` i `quotes.ts`: `startDate` en acceptar, `fromTemplate`.
- `server/services/today-day.ts` (`dayConflicts` amb paral·lel) i `today.ts` (atenció `prepare_project`).
- Contractes i respostes; avisos (`payment_ready`).
- UI: `PlannedProjects`/pipeline (Oferta, servei, guanyar), `pages/projects/[id]/prepare.vue` i
  `pages/planned-projects/[id]/prepare.vue` amb un component `PrepareChain.vue`, fitxa del projecte (`ProjectOrigin`,
  `ProjectChain`, `ProjectPayments`), editor de plantilla (fases, després de, paral·lel, pla, línies).

## API

| Ruta | Què |
|---|---|
| `POST/PUT /project-templates[/{id}]` | Cos ampliat: `milestones[].tone`, `tasks[].afterKey/lagMinDays/lagMaxDays/parallel/paymentKey`, `payments[]`, `quoteLines` (marca de comptabilitat). |
| `POST /project-templates/example` | Crea la plantilla d'exemple «Formació» (privada). `Idempotency-Key`. |
| `POST /project-templates/{id}/instantiate` | + `milestones?`, `tasks?` (estructura editada, amb `dueDate` fixada a mà). La vista prèvia dona dates, motius «per programar», avisos per tasca i cobraments. |
| `POST/PATCH /clients/{id}/planned-projects`, `/planned-projects/{id}` | + `templateId` (plantilla visible; nul = cap). La resposta porta `templateId` i `templateName`. |
| `GET /pipeline` | + filtre `templateId`. |
| `POST /planned-projects/{id}/win` | + `startDate`, `template.milestones/tasks`, `acceptQuote`. Errors `start_date_required`, `quote_not_sendable`. |
| `POST /quotes/{id}/accept` | + `startDate` (amb `winPlanned` d'una oferta amb servei). |
| `POST /quotes` | + `fromTemplate`. |
| `GET /projects/{id}/origin` | Origen del projecte. |
| `GET /projects/{id}/chain` | Fases, tasques amb dependència, «per programar», avisos, N per reprogramar i cobraments (projecció). |
| `POST /projects/{id}/reschedule` | `{ taskId, dueDate?, preview?, expectedChanges? }` → canvis abans → després. `Idempotency-Key`; `409 stale` si `expectedChanges` ja no coincideix. |
| `POST /planned-projects/{id}/plan` | `{ areaId, startDate?, roles, milestones?, tasks? }` → el que crearia guanyar-la amb el seu servei (vista prèvia de «Prepara el projecte» abans de guanyar; el servei de l'oferta encara que no el vegi o s'hagi arxivat, com guanyar). No escriu res. `400 no_service`, `409 planned_project_closed`. |
| `POST /projects/{id}/prepare` | `{ startDate, roles, milestones?, tasks?, preview? }`; `409 already_prepared`. |
| `POST/PATCH /projects/{id}/tasks`, `/tasks/{id}` | + `afterTaskId`, `lagMinDays`, `lagMaxDays`, `parallel`, `paymentId`. Errors `dependency_cycle`, `invalid_relation`. |

Errors nous: `no_service`, `dependency_cycle`, `start_date_required`, `already_prepared`, `payment_plan_mismatch` (els % no sumen 100),
`invalid_payment`, `quote_not_sendable`.

## Schema

Migració nova, no destructiva (columnes nul·lables o amb valor per defecte; taules noves):
- `project_template_milestones.tone`; `project_template_tasks.after_key`, `lag_min_days`, `lag_max_days`, `parallel`,
  `payment_key`; `project_templates.quote_lines jsonb`; taula `project_template_payments` (`template_id`, `key`,
  `label`, `percent`, `moment`, `milestone_key`, `offset_days`, `position`).
- `planned_projects.template_id` → `project_templates`.
- `milestones.tone`; `projects.needs_preparation boolean default false`.
- Taula `project_payments` (`project_id`, `position`, `label`, `percent`, `moment`, `milestone_id` set null, `due_date`,
  `status`, `ready_at`, `quote_milestone_id` set null).
- `tasks.after_task_id` (FK composta `(after_task_id, project_id)` → `tasks` amb `SET NULL (after_task_id)` a una
  migració `--custom`), `lag_min_days`, `lag_max_days`, `parallel`, `payment_id` → `project_payments` set null. Checks:
  marges ≥ 0 i màxim ≥ mínim.

## Behaviors

Per ordre de risc:
- B1 Permisos: una plantilla privada d'una altra persona no es pot triar en una oferta (404); `quoteLines` només amb la
  marca; imports dels cobraments només amb la marca; res al portal.
- B2 Tot o res: guanyar amb «Prepara el projecte», preparar més tard i reprogramar no deixen res a mitges; una
  `Idempotency-Key` repetida no duplica.
- B3 Dates: «Formació» que comença dilluns 2027-01-11 dona les dates esperades saltant caps de setmana i festius; un marge
  obert deixa la tasca i les següents «per programar»; una data a mà fora del rang avisa.
- B4 Cicles: `after` que tancaria un cicle és `400 dependency_cycle` (plantilla i projecte).
- B5 Reprogramar: la vista prèvia no escriu; aplicar mou exactament el que deia; tancades no es mouen; rang manté la
  distància.
- B6 Cobraments: tancar l'última tasca d'una fase passa els seus `phase_end` a `ready` i avisa comptabilitat una sola
  vegada; `on_win` neix `ready`; l'espera no impedeix començar; treure-la queda auditat.
- B7 Avui: dos blocs solapats de tasques paral·leles no fan conflicte; si només n'és una, sí.
- B8 Compatibilitat: una plantilla de la v0.23.0 i guanyar una oferta sense servei funcionen com abans.
- B9 Agents: les rutes noves són eines MCP; guanyar amb imports o amb `acceptQuote` és una proposta.
- B10 Accessibilitat: «Prepara el projecte» i la cadena amb teclat, focus visible, 390 px, estats amb text.

## Build tickets

### OR-1 — Model i càlcul de dates

- **Goal:** les columnes i taules noves i la funció pura de dates.
- **Scope:** esquema i migració (+ `--custom` per a la FK composta); `schedule.ts`; `Workdays.add`.
- **Deps:** cap.
- **Done means:** la migració s'aplica sobre una base amb dades, i les proves de `schedule` cobreixen B3 i B4 sense BD.
- **Checklist:** `tests/offer-schedule.test.ts`; tipus.

### OR-2 — Plantilles de servei per API

- **Goal:** desar i llegir fases amb to, «després de», paral·lel, pla de cobrament i línies.
- **Scope:** `TemplateBody` ampliat i validat (claus, cicles, suma 100, fases i cobraments que existeixen), lectura,
  plantilla d'exemple; contractes i respostes.
- **Deps:** OR-1.
- **Done means:** per API es desa «Formació» amb el seu pla i marges, una persona sense la marca no en veu les línies, i
  l'exemple es crea amb una crida.
- **Checklist:** `tests/offer-templates.test.ts`, `contracts.test`; tipus.

### OR-3 — Crear des d'un servei amb edicions

- **Goal:** `instantiate` amb l'estructura editada, dependències, fases i cobraments.
- **Scope:** `plan()` amb `schedule`; edicions `tasks`/`milestones`; vista prèvia ampliada; còpia de dependències,
  tons, cobraments (`on_win` a punt) i esperes.
- **Deps:** OR-2.
- **Done means:** B3 i B8 amb proves; el projecte creat té les dependències, fases i cobraments de la plantilla.
- **Checklist:** proves; tipus.

### OR-4 — Oferta, guanyar i preparar

- **Goal:** el recorregut oferta → projecte per API.
- **Scope:** `templateId` a l'oferta i filtre; guanyar amb data, preparar ara o més tard, `acceptQuote`; acceptar el
  pressupost amb `startDate`; `POST /projects/{id}/prepare`; `GET /projects/{id}/origin`; `fromTemplate` a `POST
  /quotes`; enllaç cobraments ↔ fites del pressupost; atenció `prepare_project` a Avui.
- **Deps:** OR-3.
- **Done means:** B1, B2 i B9 per al recorregut: guanyar sense preparar deixa un esborrany amb fases i cobraments, i
  preparar-lo el fa actiu amb tasques.
- **Checklist:** `tests/offer-win.test.ts`; `proposals.test`; tipus.

### OR-5 — Dependències, reprogramar i cobraments al projecte

- **Goal:** la cadena viva al projecte.
- **Scope:** camps de tasca, cicles, espera auditada; `GET /projects/{id}/chain`; `POST /projects/{id}/reschedule`;
  fase acabada → cobraments a punt + avís; Avui amb paral·lel.
- **Deps:** OR-1, OR-3.
- **Done means:** B4–B7 amb proves.
- **Checklist:** `tests/offer-chain.test.ts`, `today-day.test`; tipus.

### OR-6 — UI: Oferta i guanyar

- **Goal:** l'oferta a la UI.
- **Scope:** «Oferta» a tota la UI; servei en targetes al formulari; filtre al pipeline; diàleg de guanyar (data,
  casella desmarcada, preparar ara o més tard); «Crea el pressupost» omplert.
- **Deps:** OR-4.
- **Done means:** des de la UI es crea una oferta amb servei i es guanya sense preparar.
- **Checklist:** i18n; tipus.

### OR-7 — UI: «Prepara el projecte»

- **Goal:** la pantalla del prototip.
- **Scope:** `PrepareChain` (cadena, marges, franja de fases i cobraments, edició amb botons, desfer, barra de baix),
  rutes des de l'oferta i des del projecte pendent.
- **Deps:** OR-4.
- **Done means:** amb teclat i a 390 px es prepara i es crea un projecte des d'una oferta, igual que al prototip.
- **Checklist:** `e2e/offer-to-project.spec.ts`; tipus.

### OR-8 — UI: projecte i editor de plantilla

- **Goal:** origen, cadena, cobraments i el servei editable.
- **Scope:** `ProjectOrigin`, `ProjectChain` (ara toca, per programar, reprogramar amb vista prèvia), `ProjectPayments`
  (amb i sense marca), esperes a les tasques; editor de plantilla amb fases i tons, «després de», paral·lel, pla i
  línies; «Afegeix l'exemple».
- **Deps:** OR-5, OR-7.
- **Done means:** des de la UI es reprograma una cadena i comptabilitat veu el cobrament a punt.
- **Checklist:** e2e; tipus.

### OR-9 — Docs, versió i verificació

- **Goal:** `docs/` i la versió al dia.
- **Scope:** `product-spec`, `decisions`, `data-model`, `permissions`, `verification`, `roadmap`; `package.json`
  0.37.0; `product/v0.37.0/`.
- **Deps:** OR-1–OR-8.
- **Done means:** els docs descriuen el que funciona i les proves executades; l'e2e sencer queda pendent per al
  coordinador.
- **Checklist:** `bun run test`, `bun run typecheck`, `bun run check:docs`.
