# Clients i pipeline — spec

## Version & scope

**v0.10.0** · brief [features/clients-pipeline.md](../features/clients-pipeline.md) · mapa [clients-pipeline](../plans/clients-pipeline/map.md).

**Dins:** R1–R6 del brief.

**Fora:**
- Connectar correu (IMAP, Gmail) o calendari de reunions; adjunts a l'activitat.
- Etapes configurables, probabilitat i previsió de vendes, puntuació, seqüències de correu.
- Sector, mida, xarxes i etiquetes a la fitxa; vista de calendari dels propers passos; importador nou (el CSV actual crea clients a «Potencial»).
- Res al portal.

## Decisions locked

Tiquets:
- [01 CRM lleuger en eines comparables](../plans/clients-pipeline/decisions/01-crm-lleuger-en-eines-comparables.md) ([asset](../plans/clients-pipeline/assets/01-crm-lleuger-en-eines-comparables.md)): la targeta és el client; kanban accessible amb «Mou…».
- [02 Etapes i moviment](../plans/clients-pipeline/decisions/02-etapes-i-moviment-al-kanban.md): 6 etapes fixes; només guanyar mou sol; Perdut amb motiu; migració segons projectes.
- [03 Fitxa i activitat](../plans/clients-pipeline/decisions/03-fitxa-i-activitat-del-client.md): responsable, origen, web; reunió, trucada, nota, correu; editable per autor i admin; arxivar.
- [04 Propers passos](../plans/clients-pipeline/decisions/04-propers-passos-i-avisos.md): data i hora opcional; avís el dia i l'endemà; Avui, targeta i llista; fet amb nota.
- [05 Projectes plantejats](../plans/clients-pipeline/decisions/05-projectes-plantejats-i-valor.md): Idea, Enviada, Guanyada, Perduda; import (permís), hores, data; conversió; sumes per moneda.
- [06 API, agents i automatitzacions](../plans/clients-pipeline/decisions/06-api-agents-i-automatitzacions.md): grup `Pipeline`; agents directes excepte imports; cinc esdeveniments nous.
- Mapa (Notes): CRM lleuger dins l'abast; tot l'equip intern; un responsable comercial per client.

## User stories & flows

1. **Kanban:** menú → Clients → vista «Kanban» (o «Llista»). Columnes amb comptador i, amb permís, el total per moneda i «N sense import». Targeta: nom, responsable, proper pas (Endarrerit / Avui / Sense proper pas), dies a l'etapa, projectes oberts i, amb permís, suma de propostes. Moure: arrossegar, «Mou…» (menú d'etapes; a Perdut, demana el motiu en un diàleg), o el camp de la fitxa. Anunci a regió viva i focus a la targeta.
2. **Després d'una reunió:** fitxa del client → «Registra» → tipus, data, assistents (equip i contactes; «+ contacte nou»), resum → «i ara què?» (proper pas opcional) → desa.
3. **Proper pas:** Avui mostra els meus; avís a les 08:00 o a l'hora; «Fet» amb nota opcional i «crea el següent»; «Converteix en tasca».
4. **Proposta:** fitxa → «Nou projecte plantejat» (nom, descripció, hores, data, import si hi ha permís) → «Enviada» (si el client és abans de Proposta enviada, botó «Mou el client») → «Guanyat: crea el projecte» (àrea, responsable) o «Perdut» (motiu).
5. **Agent:** llegeix el kanban i la fitxa per MCP (grup `Pipeline`), registra activitat i passos; per a imports rep `approval_required` i ho proposa.

## Architecture touchpoints

- **`server/database/schema/pipeline.ts`** (migració 0027): camps nous a `client_accounts` i taules `client_activities`, `client_next_steps`, `planned_projects`; migració de dades no destructiva per a l'etapa inicial i el responsable.
- **`server/services/pipeline/`:** `board.ts` (kanban, llista, sumes), `stages.ts` (moviment, motius, migració), `activities.ts`, `next-steps.ts` (+ avisos al planificador), `planned-projects.ts` (estats, conversió en transacció amb `createProject`/pressupost), `export.ts`.
- **Automatitzacions:** `catalog.ts` amb 5 tipus nous i marcadors; `emitEvent` als serveis; `schedule.ts` per a `client.next_step_due` / `overdue` (marques `nstep:`).
- **Avisos:** tipus nou `next_step` (equip).
- **Contractes:** tag `Pipeline`; `approval: 'finance'` amb `approvalIf` quan el cos porta `estimatedAmount`, i a «guanyar» quan el plantejat té import.
- **UI:** `app/pages/clients/index.vue` amb kanban i llista; components `PipelineBoard`, `ClientCard` («Mou…»), `ClientTimeline`, `NextSteps`, `PlannedProjects`; targeta «Propers passos» a Avui; llista de l'equip a la zona de clients.

## API

Tag `Pipeline`, `auth: 'any'`, internes (un usuari de client rep 403):
- `GET /pipeline` → columnes amb clients (targeta) i, amb permís, totals per moneda i `withoutAmount`; filtres `ownerId`, `includeInactive`.
- `POST /clients/{id}/stage` (`{ stage, lostReason?, lostNote?, resumeOn?, version }`).
- `PATCH /clients/{id}/sales` (`{ salesOwnerId?, source?, website?, version }`).
- `GET|POST /clients/{id}/activities` · `PATCH /activities/{id}` · `POST /activities/{id}/archive`.
- `GET /next-steps?assigneeId&from&to&status` (llista de l'equip) · `GET|POST /clients/{id}/next-steps` · `PATCH /next-steps/{id}` · `POST /next-steps/{id}/done` (`{ note?, next? }`) · `/cancel` · `/convert` (`{ projectId }`).
- `GET|POST /clients/{id}/planned-projects` · `PATCH /planned-projects/{id}` · `POST /planned-projects/{id}/send` · `/lose` · `/win` (`{ areaId, ownerId? }`) · `/archive`.
- `GET /exports/pipeline.csv`.

**Errors nous:** `lost_reason_required`, `invalid_stage`, `sales_owner_invalid`, `planned_project_closed`, `next_step_closed`, `activity_archived`. Sense permís d'imports, els camps d'import no surten a la resposta ni s'accepten (`finance_forbidden`).

## Schema

- **`client_accounts`** (nous): `stage` (`prospect` · `talking` · `proposal_sent` · `active` · `on_hold` · `lost`), `stage_changed_at`, `lost_reason`, `lost_note`, `sales_owner_id`, `source` (`referral` · `website` · `social` · `event` · `other`), `website`, `version` (si no en té).
- **`client_activities`:** id, client_id, kind (`meeting` · `call` · `note` · `email`), occurred_at, subject, body, email_direction, user_ids (text[]), contact_ids (uuid[]), planned_project_id, author_id, archived_at, archived_by, version, timestamps.
- **`client_next_steps`:** id, client_id, planned_project_id, title, assignee_id, due_date, due_time, status (`open` · `done` · `cancelled`), done_at, done_by, activity_id, task_id, cancel_reason, created_by, version, timestamps; índex per (assignee, status, due_date).
- **`planned_projects`:** id, client_id, name, description, status (`idea` · `sent` · `won` · `lost`), estimated_amount numeric(14,2), currency char(3), estimated_minutes, expected_on, sent_on, lost_reason, lost_note, project_id, archived_at, created_by, version, timestamps; checks (`won` ⇔ `project_id`, `lost` ⇒ motiu).
- Avisos: `next_step` a `TEAM_NOTIFICATION_KINDS`.

## Behaviors

Per ordre de risc:
1. **Mai al portal:** cap ruta, resposta ni avís de la zona comercial és accessible per a un usuari de client; el portal no en canvia res.
2. **Imports:** l'import estimat i les sumes només amb permís d'imports (API, UI, CSV); sense permís no es veuen ni s'accepten; buit ≠ 0 a les sumes («N sense import»); decimal exacte, per moneda.
3. **Conversió atòmica:** guanyar crea el projecte (esborrany, client, nom, moneda, àrea, responsable; amb permís, import i hores com a pressupost inicial), marca el plantejat `won` amb l'enllaç i passa el client a Client actiu, tot en una transacció auditada; repetir-la no duplica (idempotència).
4. **Etapes:** Perdut sense motiu → 400; cada canvi a l'auditoria amb origen, destinació i motiu; `stage_changed_at` al dia; `version` (409 `stale`). Cap moviment automàtic excepte guanyar.
5. **Migració:** etapa inicial segons projectes (actius o en espera → Client actiu; tots tancats → En pausa; només esborranys → En conversa; cap → Potencial); responsable = responsable del projecte obert més recent; inactius fora del kanban; no esborra ni canvia res més.
6. **Propers passos:** avís el dia (08:00 o a l'hora) i l'endemà si és obert, un cop per pas i data; «Fet» amb nota crea l'entrada d'activitat a la mateixa transacció; convertir crea la tasca i tanca el pas.
7. **Activitat:** editar només l'autor o l'administració (auditat sense el text); arxivar la treu de la línia de temps i la conserva; el Markdown es renderitza sense HTML cru ni imatges.
8. **Agents:** directes excepte imports (proposta `finance`); mai responsables comercials ni de passos; identitat pròpia a l'auditoria.
9. **Esdeveniments:** `client.stage_changed`, `client.next_step_due`, `client.next_step_overdue`, `planned_project.status_changed`, `client.activity_logged`, sense imports ni text; només a regles d'instal·lació.
10. **Accessibilitat:** el kanban es pot fer servir sense arrossegar (menú «Mou…», camp de la fitxa, llista), amb anunci i focus restituït; estats del proper pas amb text i icona.

## Build tickets

### OR-1 — Kanban i etapes

- **Goal:** veure i moure tots els clients per etapa.
- **Scope:** migració 0027 (camps de `client_accounts` + col·locació inicial i responsable); `GET /pipeline`, moure d'etapa amb motius i data per reprendre (sense crear encara el pas, OR-3), fitxa comercial (responsable, origen, web); clients nous a «Potencial»; UI kanban/llista a Clients amb «Mou…», arrossegar, regió viva; filtre d'inactius; CSV.
- **Deps:** cap.
- **Done means:** a Clients es veuen tots els clients en sis columnes, col·locats segons els seus projectes, i es poden moure amb el ratolí i només amb teclat (Perdut demana motiu), quedant a l'auditoria.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - La pàgina Clients és el kanban (amb vista de llista); el filtre d'estat antic és ara «mostra els inactius».
  - «Data per reprendre» d'En pausa arriba amb els propers passos (OR-3).
  - Projectes oberts a la targeta = esborrany, actiu o en espera que qui mira pot veure (mai un recompte que reveli àrees privades).
  - Migració de dades dins de la 0027: un projecte només en esborrany compta com a «En conversa»; amb esborranys i tancats sense cap d'actiu, «En conversa» també.
  - La web del client ha de començar per `http(s)://`.

### OR-2 — Fitxa i activitat

- **Goal:** l'evolució del client en una línia de temps.
- **Scope:** `client_activities`; crear, editar (autor i admin), arxivar; assistents de l'equip i contactes amb alta ràpida; línia de temps amb canvis d'etapa i filtre per tipus; Markdown segur.
- **Deps:** OR-1.
- **Done means:** després d'una reunió s'hi apunta el resum amb assistents, es veu a la línia de temps del client, i qui no n'és l'autor ni admin no la pot editar.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - L'historial d'etapes no té taula pròpia: surt de l'auditoria `client.stage`.
  - Un agent és autor de les seves entrades i les pot editar; un admin ho és només si és persona.
  - Assistents: persones actives de l'equip (mai agents) i contactes d'aquest client; l'alta ràpida crea el contacte a la fitxa.
  - L'auditoria d'una edició guarda quins camps han canviat, mai el text.
  - El seguiment va al final de la fitxa, a tota l'amplada.

### OR-3 — Propers passos i avisos

- **Goal:** cap client sense el següent pas controlat.
- **Scope:** `client_next_steps`; crear (des de la fitxa, d'una activitat, en tancar-ne un, en posar En pausa amb data); fer amb nota (activitat), cancel·lar, convertir en tasca; avisos `next_step` al planificador; targeta a Avui; proper pas a la targeta del kanban; llista de l'equip.
- **Deps:** OR-1, OR-2.
- **Done means:** un pas amb data d'avui surt a Avui i avisa, l'endemà avisa d'endarrerit si és obert, i en fer-lo la nota queda a la línia de temps.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - Dos tipus d'avís, `next_step` (el dia) i `next_step_overdue` (l'endemà), perquè cadascú triï el correu de cada un; el text porta el pas i el client.
  - Un pas endarrerit avisa un sol cop per data, no cada dia.
  - `done_at` també marca el moment de cancel·lar-lo (tancat ⇔ té data).
  - «Data per reprendre» crea un pas «Reprendre el contacte» en el mateix moviment d'etapa; qualsevol moviment o registre pot portar `nextStep`.
  - La llista de l'equip és una tercera vista de Clients («Propers passos»), amb filtres per persona i dates.
  - La targeta del kanban mostra el pas més proper; «Sense proper pas» només a Potencial, En conversa, Proposta enviada i Client actiu.
  - Convertir en tasca: un projecte obert del client; el pas queda fet amb l'enllaç.
  - Els tipus de Nitro per a `$fetch` ja no inclouen les rutes sense GET (més de 190 camins superaven la profunditat de TypeScript); les crides d'escriptura posen el tipus elles mateixes.

### OR-4 — Projectes plantejats, valor i conversió

- **Goal:** les propostes, el seu valor i el pas a projecte real.
- **Scope:** `planned_projects`; estats, motius, import amb permís; sumes per moneda a targetes i columnes («N sense import»); suggeriment de moure en enviar; conversió atòmica i idempotent amb pressupost inicial; client a Client actiu.
- **Deps:** OR-1.
- **Done means:** guanyar una proposta amb 10 h i 1.000 € crea el projecte en esborrany amb aquest pressupost, el client passa a Client actiu, i sense permís d'imports cap pantalla, resposta ni CSV mostra l'import.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - Buidar l'import o canviar-ne la moneda també demana permís d'imports (i proposta `finance` per als agents); la moneda per defecte és la de la instal·lació.
  - Guanyar: només àrees d'empresa a la UI; el responsable per defecte és el comercial del client, i si no n'hi ha cal triar-lo (un agent sense comercial rep `validation_error`). Sense permís d'imports, el projecte neix amb l'import desconegut.
  - `createProject` té ara una variant transaccional (`insertProject`) perquè la conversió sigui una sola transacció.
  - Els plantejats guanyats no s'arxiven (són l'enllaç al projecte); els altres sí.
  - El valor obert compta Idea i Enviada, sense ponderar; el CSV hi afegeix `open_planned` i, amb permís, `planned_value` i `planned_without_amount`.
  - La marca `approval: 'finance'` en guanyar un plantejat amb import arriba amb l'OR-5 (ara un agent el converteix sense import).

### OR-5 — Agents, MCP i automatitzacions

- **Goal:** la zona comercial és operable per agents i dispara regles.
- **Scope:** `approval: 'finance'` amb `approvalIf` (import) i a guanyar amb import; llista tancada de `tests/proposals.test.ts`; grup MCP `Pipeline` fora dels per defecte; 5 esdeveniments al catàleg amb marcadors, emissió transaccional i avaluació temporal dels passos; editor de regles amb els nous tipus.
- **Deps:** OR-1–OR-4.
- **Done means:** un agent registra una trucada i un pas directament, proposa un import que una persona aprova, i una regla d'instal·lació «client a Perdut → avisa l'admin» funciona.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - Contracte nou `approvalWhen` (asíncron, llegeix dades desades) per a «guanyar un plantejat amb import»; s'aplica a l'API, a MCP i en calcular el permís d'una proposta.
  - Rol de destinatari nou `sales_owner` (responsable comercial); en esdeveniments de client, els rols vàlids són el responsable del pas (passos), el comercial i qui ho ha fet. El catàleg en publica `roles` i `installationOnly` per esdeveniment.
  - En marcar un pas com a fet amb nota també es dispara `client.activity_logged`; guanyar un plantejat dispara `planned_project.status_changed` i, si mou el client, `client.stage_changed`.
  - Els passos fan servir les mateixes marques que els venciments de tasques (`nstep:<pas>:<data>`), a les 08:00.
  - Etiquetes de camp més generals a l'editor («Tipus», «Responsable», «Motiu de pèrdua») perquè serveixen a més d'un esdeveniment.
  - El grup MCP `Pipeline` surt sol del `tag` dels contractes i no és als grups per defecte.

### OR-6 — Accessibilitat

- **Scope:** matriu A19 amb kanban (amb i sense permís d'imports), llista, fitxa amb línia de temps, formularis d'activitat, de pas i de proposta, diàleg de Perdut, Avui amb passos i llista de l'equip; recorregut amb teclat: moure un client amb «Mou…», registrar una reunió amb un pas i marcar-lo fet.
- **Deps:** OR-1–OR-5.
- **Done means:** zero violacions a escriptori i 375 px, clar i fosc, i el recorregut passa.
- **Fet (2026-11-17).** 12 vistes noves a la matriu i `e2e/keyboard-pipeline.spec.ts` (escriptori i 375 px); e2e 380/380. Decisions de construcció, INICIALS:
  - Els botons repetits per element porten el nom complet a `aria-label` («Fet: <pas> · <client>») en lloc d'un `sr-only` dins del botó, perquè el nom no quedi enganxat.
  - La graella de Planificació és una regió amb nom i `tabindex="0"`: a 375 px pot no tenir cap bloc enfocable i s'ha de poder desplaçar amb el teclat.

### OR-7 — Docs i verificació

- **Done means:** `docs/product-spec.md`, `data-model.md`, `permissions.md`, `integrations.md`, `roadmap.md` (la línia de «Fora del producte» diu CRM complet) i `decisions.md` al dia; `docs/verification.md` amb les proves i els criteris A04, A12–A14 (res al portal), A17, A19 i A20 revisats; changelog de la v0.10.0.
- **Fet (2026-11-17).** Docs al dia; criteris A04, A12–A14, A17, A19 i A20 revisats a `docs/verification.md`; el full de ruta enllaça la v0.11.0 i el backlog del propietari.
