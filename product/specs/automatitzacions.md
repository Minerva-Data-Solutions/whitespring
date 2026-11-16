# Automatitzacions — spec

## Version & scope

**v0.9.0** · brief [features/automatitzacions.md](../features/automatitzacions.md) · mapa [automatitzacions](../plans/automatitzacions/map.md).

**Dins:** R1–R7 del brief.

**Fora:**
- Codi o scripts dins d'una regla; condicions amb O o grups; branques.
- Regles que disparen regles (encadenament).
- Accions que publiquen al client.
- Webhooks d'entrada; signatura asimètrica (`v1a`); destinacions creades per responsables o per agents.
- Freqüències lliures (cron, cada hora) i fus horari per persona.
- Crides a models d'IA.

## Decisions locked

Tiquets:
- [01 Webhooks signats sortints](../plans/automatitzacions/decisions/01-webhooks-signats-sortints.md) ([asset](../plans/automatitzacions/assets/01-webhooks-signats-sortints.md)): Standard Webhooks, codi propi sobre `node:crypto`.
- [02 Models de regles](../plans/automatitzacions/decisions/02-models-de-regles-en-eines-comparables.md) ([asset](../plans/automatitzacions/assets/02-models-de-regles-en-eines-comparables.md)): disparador → filtres I → accions; sense cascades.
- [03 Catàleg d'esdeveniments](../plans/automatitzacions/decisions/03-cataleg-d-esdeveniments.md): 14 tipus, sobre comú, ids + camps segurs; la regla veu el que veu el creador.
- [04 Forma d'una regla](../plans/automatitzacions/decisions/04-forma-d-una-regla.md): àmbit, filtres `in`/`not_in`, 1–5 accions, una fallada atura les següents, marcadors, prova en sec, neix desactivada.
- [05 Execució i registre](../plans/automatitzacions/decisions/05-execucio-fiabilitat-i-registre.md): esdeveniment transaccional, cua, revalidació, només webhooks es reintenten, pausa (permisos, 10 fallades, 100/h), registre 90 dies.
- [06 Webhooks](../plans/automatitzacions/decisions/06-webhooks-destinacions-secrets-i-contingut.md): només l'admin, https públic, `whsec_` + rotació 7 dies + capçalera opcional xifrades, sobre sencer, ~10 intents/3 dies, desactivació.
- [07 Programades i llindars](../plans/automatitzacions/decisions/07-regles-programades-i-llindars.md): dia/setmana/mes en el fus de la instal·lació, recuperació de 24 h, venciments a N dies a les 08:00, llindar per revisió.
- Mapa (Notes): qui (admin i responsables), identitat (el creador) i agents (llegeixen i proposen).

## User stories & flows

1. **Crear una regla de projecte:** Projecte → pestanya «Automatitzacions» → «Nova regla» → triar una plantilla o començar de zero → disparador, filtres i accions en un formulari guiat (cada camp ofereix només els valors del catàleg) → «Prova» (mostra què faria amb l'últim esdeveniment real o un de mostra) → «Activa».
2. **Regles d'instal·lació (admin):** Configuració → Automatitzacions, el mateix editor amb l'àmbit «Tota la instal·lació».
3. **Registre:** a cada regla, la llista d'execucions (instant, esdeveniment amb enllaç, resultat per acció). Una regla pausada mostra el motiu i «Reactiva».
4. **Webhooks (admin):** Configuració → Webhooks → «Nova destinació» (nom, URL, capçalera opcional) → es mostra el secret un sol cop → «Envia una prova» → apareix com a opció a l'acció «Webhook» de les regles. «Rota el secret» en mostra un de nou i manté l'antic 7 dies.
5. **Agent:** llegeix el catàleg, les regles i els registres per MCP; per crear-ne o canviar-ne, rep `approval_required` i en fa una proposta; el responsable l'aprova a Propostes i la regla neix desactivada a nom seu.

Plantilles (dades, no codi): «Client demana canvis → tasca de revisió», «Sol·licitud nova → avisa el responsable», «Projecte al 80% d'hores → avisa el responsable», «Tasques que vencen demà → avisa el responsable de cada tasca», «Tasca bloquejada → avisa el responsable del projecte», «Sol·licitud nova → webhook».

## Architecture touchpoints

- **`server/database/schema/automations.ts`** (migració 0025): regles, esdeveniments, execucions, marques, destinacions i lliuraments (vegeu Schema).
- **`server/services/automations/`:**
  - `catalog.ts`: tipus d'esdeveniment, camps per tipus, accions i marcadors (una sola font per validar, per a la UI i per a l'MCP);
  - `events.ts`: `emitEvent(tx, …)` cridat pels serveis dins de la seva transacció; no emet si `actor.via === 'automation'` o si no hi ha canvi real;
  - `rules.ts`: CRUD, validació, permisos (admin / responsable), estat, prova en sec;
  - `runner.ts`: treballador (coincidència, revalidació, condicions, accions, registre, pauses, límit 100/h);
  - `actions.ts`: `task.create`, `task.update`, `notify`, `agent.message`, `webhook` sobre els serveis existents amb l'actor de la regla (`via: automation`, `ruleId`);
  - `schedule.ts`: programades, venciments i llindar (marques per no repetir);
  - `webhooks.ts`: destinacions, secrets, signatura, cua de lliuraments i desactivació.
- **Emissors:** `tasks.ts`, `client-requests.ts`, `client-documents.ts`, `comments.ts`, aprovacions de versions (`deliverables.ts`), `proposals.ts`, `time.ts` i `budgets.ts` (llindar).
- **`server/services/calendar-sync/crypto.ts`** → mòdul de xifrat compartit (`ENCRYPTION_KEY`, i si no, `CALENDAR_ENCRYPTION_KEY`).
- **`server/plugins/scheduler.ts`:** afegeix el treballador d'automatitzacions i el de webhooks (apagats amb `WHITESPRING_SCHEDULER=off` i en proves; les proves els criden directament).
- **Contractes:** tag `Automations` (i `Webhooks`, només admin amb sessió); `approval: 'automation'` a crear, editar i activar regles.
- **Propostes:** nou requisit `automation`: aprova qui podria crear aquella regla (admin, o responsable del projecte de la regla).
- **Avisos:** tipus nous `automation_paused` i `webhook_disabled`.
- **UI:** pestanya «Automatitzacions» al projecte, Configuració → Automatitzacions i → Webhooks, editor guiat amb plantilles, registre, vista de la regla a Propostes.

## API

**Regles** (`auth: 'any'`; escriure demana ser admin o responsable del projecte, i persona: els agents reben `approval_required`):
- `GET /automations/catalog`: tipus d'esdeveniment amb camps i paràmetres, accions amb paràmetres, marcadors, plantilles.
- `GET /automations?projectId&status`: les regles que l'actor pot veure (creador, admin, responsable del projecte).
- `POST /automations` (`{ name, description?, scope, projectId?, trigger, conditions, actions, dryRun? }`), `Idempotency-Key`. Neix `disabled`.
- `GET /automations/{id}` · `PATCH /automations/{id}` (amb `version`) · `POST /automations/{id}/archive`.
- `POST /automations/{id}/enable` · `POST /automations/{id}/disable` (també reactiva una `paused`, revalidant el creador).
- `POST /automations/{id}/test` (`{ eventId? }`): avaluació en sec, sense efectes.
- `GET /automations/{id}/runs?cursor&limit`.

**Webhooks** (admin, `auth: 'session'`, excepte la llista de noms):
- `GET /webhooks`: admin = tot sense secrets; responsable = només `id` i `name` de les actives (per triar-les).
- `POST /webhooks` → retorna el secret **un sol cop**; `PATCH /webhooks/{id}`; `POST /webhooks/{id}/archive`; `POST /webhooks/{id}/enable`.
- `POST /webhooks/{id}/rotate-secret` → secret nou un cop; l'antic signa 7 dies més.
- `POST /webhooks/{id}/test` → `{ status, durationMs }` o `{ errorCode }`.
- `GET /webhooks/{id}/deliveries?cursor&limit`.

**Errors nous:** `automation_invalid` (amb el camí del camp), `automation_paused`, `automation_scope_forbidden`, `webhooks_unavailable` (sense clau), `webhook_destination_disabled`, `webhook_invalid_url`. Cada codi té la seva clau i18n.

## Schema

- **`automation_rules`:** id, name, description, scope (`project` | `installation`), project_id (obligatori ⇔ `project`, check), created_by, status (`disabled` | `enabled` | `paused` | `archived`), paused_reason, trigger (jsonb `{ type, params }`), conditions (jsonb), actions (jsonb), consecutive_failures, version, timestamps.
- **`automation_events`:** id, type, occurred_at, actor_id, actor_kind, origin (`user` | `automation`), rule_id, project_id, client_id, data (jsonb), processed_at; índex de pendents.
- **`automation_runs`:** id, rule_id, event_id, rule_version, status (`succeeded` | `failed` | `throttled`), failed_step, error_code, steps (jsonb: resultat per acció), created_at, finished_at; **únic (rule_id, event_id)**.
- **`automation_marks`:** (rule_id, key) clau primària: `schedule:<data hora local>`, `due:<task>:<date>`, `threshold:<revisió>`. Evita repeticions de programades, venciments i llindars.
- **`webhook_destinations`:** id, name, url, status (`enabled` | `disabled` | `archived`), disabled_reason, secret_enc, previous_secret_enc, previous_secret_expires_at, secret_key_id, header_name, header_value_enc, failing_since, created_by, timestamps.
- **`webhook_deliveries`:** id, destination_id, event_id, rule_id, status (`pending` | `delivered` | `failed`), attempts, next_attempt_at, last_status_code, last_error_code, last_duration_ms, delivered_at, created_at. Mai cos ni capçaleres de resposta.
- Neteja diària: execucions i lliuraments de més de 90 dies; esdeveniments processats de més de 7 dies.

## Behaviors

Per ordre de risc:
1. **Mai més que el creador:** cada acció passa pel servei de sempre amb l'actor de la regla; el creador es revalida abans de cada execució (actiu, admin o responsable, veu el projecte) i, si no, la regla es pausa sense executar res. Cap acció publica al client.
2. **Privacitat:** una regla només rep esdeveniments de projectes que el creador veu en aquell moment (cap àrea personal aliena ni privada on no és). Esdeveniments, marcadors, proves i webhooks només porten els camps del catàleg: mai text del client, comentaris interns, imports ni hores per persona.
3. **Secrets:** el secret de signatura i el valor de la capçalera només existeixen xifrats; es mostren un sol cop; no surten a l'API, a exportacions, a logs, a l'auditoria ni al registre de lliuraments. Sense clau, els webhooks responen `webhooks_unavailable` i la resta funciona.
4. **Sortida protegida:** els webhooks només surten per `safeFetch` (https públic, adreça comprovada en connectar, sense redireccions, 15 s).
5. **Sense bucles:** el que fa una automatització no emet esdeveniments; les escriptures sense canvi no n'emeten; un esdeveniment executa una regla com a molt un cop (únic `rule_id`, `event_id`), i les accions fan servir claus d'idempotència `run:<id>:<pas>`.
6. **Transaccional:** l'esdeveniment s'escriu a la mateixa transacció que el canvi; si el canvi es desfà, no hi ha esdeveniment. Una regla mai fa fallar l'acció de l'usuari.
7. **Fallades i pauses:** una acció que falla atura les següents (les fetes no es desfan). Només els webhooks es reintenten (~10 intents en ~3 dies, `retry-after`, `410` desactiva la destinació; 3 dies fallant també). 10 execucions seguides fallades o més de 100 en una hora → `paused` amb avís al creador i als admins. En reactivar, no hi ha feina endarrerida.
8. **Programades i llindars:** fus de la instal·lació; dia 31 = últim dia; canvi d'hora sense duplicats; una sola recuperació si s'ha perdut en 24 h; venciments un cop per tasca i data; llindar un cop per revisió, mai sense pressupost en hores.
9. **Validació:** desar una regla amb un tipus, camp, valor, marcador o acció que no encaixa amb el catàleg (o una acció de tasca en una programada) respon 400 `automation_invalid` amb el camí.
10. **Agents:** llegeixen catàleg, regles i registres; crear, editar o activar regles els respon `approval_required` i ho proposen; qui aprova ha de poder crear aquella regla i en passa a ser el creador; la regla aprovada neix desactivada.

## Build tickets

### OR-1 — Regles sobre tasques, amb avisos i registre

- **Goal:** el recorregut sencer d'una regla, amb els esdeveniments de tasques.
- **Scope:**
  - migració 0025 (regles, esdeveniments, execucions, marques);
  - `catalog.ts` amb `task.created`, `task.status_changed`, `task.assignee_changed`;
  - `emitEvent` a `tasks.ts` dins de la transacció;
  - CRUD, validació i permisos de regles, `enable`/`disable`/`archive`, `test` en sec;
  - treballador amb revalidació del creador, condicions, accions `task.create`, `task.update` i `notify`, marcadors, sense encadenament, registre;
  - contractes, esquemes de resposta, i18n dels errors;
  - UI: pestanya «Automatitzacions» del projecte i Configuració → Automatitzacions, editor guiat, prova i registre.
- **Deps:** cap.
- **Done means:** un responsable crea a la UI «tasca bloquejada → avisa el responsable del projecte», la prova, l'activa i en veu l'execució al registre; un altre membre no pot crear-ne en aquell projecte, i la regla es pausa si el creador deixa de ser responsable.
- **Fet (2026-11-16).** Canvis respecte d'aquesta spec, tots INICIALS:
  - `POST /automations` no té `dryRun`: la regla neix desactivada i la prova és `POST /automations/{id}/test`.
  - En lloc de claus d'idempotència per pas, una execució es reclama abans de començar i **mai es repeteix**: si el procés s'atura a mig fer, queda fallada (`interrupted`). Cap acció es pot duplicar.
  - El codi en reactivar una regla amb un creador que ja no pot és `automation_creator_not_allowed` (no `automation_paused`).
  - L'importador CSV no emet `task.created` (una importació no ha de disparar centenars de regles); «enganxa una llista» sí.
  - Avisos nous de tipus `automation` (el text el posa la regla), amb preferència de correu com la resta.
  - Escriure regles és `personOnly` fins a l'OR-6, que ho convertirà en propostes.

### OR-2 — Portal i agents com a disparadors; missatge a un agent

- **Goal:** les regles reaccionen al client i a les propostes, i poden parlar amb agents.
- **Scope:**
  - esdeveniments `deliverable.version.*`, `client_request.created|status_changed`, `client_document.uploaded`, `client_comment.created` (només audiència client, escrit per un usuari de client) i `proposal.resolved`;
  - acció `agent.message` (conversa existent o nova amb un agent), amb marcadors escapats;
  - plantilles al catàleg.
- **Deps:** OR-1.
- **Done means:** «client demana canvis → tasca de revisió» i «sol·licitud nova → missatge a l'agent» funcionen des de la UI; cap esdeveniment ni missatge porta text del client.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - El comentari obligatori d'una petició de canvis viatja amb la decisió: no genera també un `client_comment.created`.
  - `client_comment.created` porta el títol del lliurable o de la sol·licitud (`data.resourceTitle`), que l'equip ja veu; mai el text.
  - `proposal.resolved` porta `proposedBy` (filtrable) i el marcador `{proposer.name}`; el comentari de la decisió no hi és. Els esdeveniments de caducar o fallar per interrupció no tenen actor.
  - `agent.message` escriu com a creador de la regla: en una conversa existent on participa, o n'obre una de nova amb l'agent sobre la sol·licitud (o el projecte). Si l'agent no veu el recurs, l'acció falla (`resource_not_visible`) en lloc d'enviar-li una cosa que no pot llegir.

### OR-3 — Programades, venciments i llindar d'hores

- **Goal:** regles que no depenen d'un clic.
- **Scope:**
  - `schedule.fired` (dia, setmana, mes, hora; fus de la instal·lació; dia 31; canvi d'hora; recuperació 24 h);
  - `task.due_soon` (0–14 dies) i `task.overdue` a les 08:00;
  - `project.hours_threshold_crossed` (1–200%, revisió vigent, un cop per revisió) des de `time.ts` i `budgets.ts`;
  - `automation_marks`; validació de les accions de tasca amb programades;
  - UI de freqüència i paràmetres a l'editor.
- **Deps:** OR-1.
- **Done means:** proves amb rellotge controlat cobreixen DST, final de mes, recuperació i no repetició; «projecte al 80%» avisa un cop i torna a avisar després d'una revisió.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - Aquests disparadors depenen dels paràmetres de cada regla: el planificador escriu, per a cada regla, un esdeveniment ja aparellat i la seva execució, amb la marca a `automation_marks` a la mateixa transacció.
  - Una programada no executa mai una franja anterior al darrer canvi de la regla (activar-la a les 10 no dispara les 09:00 d'avui).
  - `task.overdue` salta el primer matí que la tasca és vençuda (venciment = ahir), no per totes les vençudes antigues: activar una regla no inunda d'avisos.
  - El llindar el revisa el treballador cada minut (no cada servei que toca hores): latència d'un minut, i cap ruta de temps ha de recordar cridar-lo. Les hores del text surten en format català (`8,2`).
  - Aquests esdeveniments no tenen actor (`actor.id` buit).

### OR-4 — Aturades, límits i retenció

- **Goal:** cap regla pot descontrolar-se ni quedar-se trencada en silenci.
- **Scope:**
  - pausa per 10 fallades seguides i per més de 100 execucions/hora (`throttled`);
  - avís `automation_paused` al creador i als admins; reactivació amb revalidació i sense feina endarrerida;
  - claus d'idempotència per pas; neteja diària (90 dies, 7 dies);
  - auditoria de creació, edicions, activació, pausa i arxivat.
- **Deps:** OR-1.
- **Done means:** una regla que falla 10 cops o en fa 101 en una hora queda pausada amb el motiu i avís; repetir una execució interrompuda no duplica cap tasca.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - L'avís de pausa arriba al creador i als admins que **veuen** la regla (una admin que no veu el projecte no en sap res), un cop per pausa.
  - El límit per hora compta les execucions acabades de la regla; amb diversos treballadors alhora pot passar d'una o dues (és una vàlvula de seguretat, no una quota exacta).
  - Les marques del llindar d'hores no es netegen mai (impedeixen que una mateixa revisió avisi dos cops); les de programades i venciments, als 90 dies.
  - Quan un esdeveniment s'esborra (7 dies), el registre conserva el tipus però ja no el títol de la tasca.
  - La no-repetició és la de l'OR-1 (una execució es reclama i mai es repeteix), no claus d'idempotència per pas.

### OR-5 — Webhooks signats

- **Goal:** portar esdeveniments a n8n, Zapier, Make o un servidor propi, de manera verificable.
- **Scope:**
  - mòdul de xifrat compartit (`ENCRYPTION_KEY` / `CALENDAR_ENCRYPTION_KEY`);
  - destinacions (admin), secret `whsec_` un cop, rotació 7 dies, capçalera opcional;
  - acció `webhook`; cua `webhook_deliveries`, signatura Standard Webhooks, 15 s, reintents, `410` i 3 dies → desactivació amb avís `webhook_disabled`;
  - `test` i registre de lliuraments;
  - UI: Configuració → Webhooks i opció a l'editor.
- **Deps:** OR-1 (i OR-4 per a la neteja).
- **Done means:** un receptor de prova verifica la signatura amb la llibreria de referència de Standard Webhooks (també durant una rotació); cap secret apareix fora del xifrat; sense clau, `webhooks_unavailable` i la resta funciona.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - El receptor de les proves verifica amb codi propi escrit des de l'especificació (no amb la llibreria `standardwebhooks`, que depèn d'un paquet Unlicense que no és a la llista de llicències).
  - `webhook-id` és l'id del lliurament (estable entre reintents i únic per destinació i regla), no el de l'esdeveniment: dues regles que envien el mateix esdeveniment a la mateixa destinació no es confonen.
  - La capçalera opcional pot ser `Authorization` (n8n); no poden ser les d'HTTP ni les `webhook-*`.
  - Clau: el calendari llegeix `CALENDAR_ENCRYPTION_KEY` i, si no hi és, `ENCRYPTION_KEY`; els webhooks, al revés. Una sola clau serveix per a tot.
  - Integracions mostra si els webhooks estan activats; el missatge de prova (`webhook.test`) porta només el nom de la destinació.
  - Migració pròpia (0026), a més de la 0025.

### OR-6 — Agents i MCP

- **Goal:** els agents entenen i proposen automatitzacions.
- **Scope:**
  - requisit de proposta `automation` (aprova qui podria crear la regla; en passa a ser el creador; neix desactivada);
  - `approval: 'automation'` als contractes d'escriure regles; llista tancada a `tests/proposals.test.ts`;
  - grup d'eines MCP `Automations` (fora dels grups per defecte) amb resums i errors revisats;
  - vista de la regla proposada a Propostes.
- **Deps:** OR-1.
- **Done means:** un agent proposa «sol·licitud nova → avisa el responsable», el responsable l'aprova i la regla existeix desactivada a nom seu; l'agent en llegeix el registre per MCP.
- **Fet (2026-11-16).** Decisions de construcció, INICIALS:
  - Requisit `automation` a les propostes: el projecte de l'operació és el de la regla (el del cos en crear-ne una; el de la regla existent en editar-la o activar-la; cap per a les d'instal·lació). Aprova l'admin, o el responsable d'aquell projecte; les d'instal·lació, només admins.
  - Desactivar i arxivar no es proposen: són només de persones (un agent no pot apagar el que una persona ha activat).
  - Els agents llegeixen només regles de projectes que veuen, mai les d'instal·lació (són d'administració).
  - La vista de la proposta afegeix un resum en paraules de la regla, a sobre de les dades exactes que s'executaran.

### OR-7 — Accessibilitat de les vistes noves

- **Scope:** matriu A19 amb la pestanya del projecte, Configuració → Automatitzacions i → Webhooks, l'editor (buit, amb plantilla, amb errors), la prova, el registre i una regla pausada; recorregut amb teclat: crear una regla des d'una plantilla, provar-la i activar-la, i crear una destinació i copiar-ne el secret.
- **Deps:** OR-1–OR-6.
- **Done means:** zero violacions a escriptori i 375 px, clar i fosc, i els recorreguts passen.
- **Fet (2026-11-16).** 259/259. El seed d'e2e porta regles (activa amb execució, pausada, d'instal·lació), una destinació de webhook mai contactada i una proposta de regla. Nou: `E2E_DB_NAME` i `E2E_PORT` permeten executar la suite al costat d'una altra còpia del repositori (la BD ha de començar per `whitespring_e2e`). La prova de «carregar errors a l'editor» queda coberta per la validació del servidor (tests) i el missatge d'error genèric de la UI; no és una vista pròpia.

### OR-8 — Docs i verificació

- **Done means:**
  - `docs/product-spec.md`, `docs/data-model.md`, `docs/permissions.md`, `docs/integrations.md` i `docs/roadmap.md` al dia;
  - `docs/deployment.md` explica `ENCRYPTION_KEY` i com verificar els webhooks a n8n, Zapier i Make;
  - `docs/verification.md` amb les proves i els criteris A16, A17, A19 i A20 revisats;
  - changelog de la v0.9.0.
