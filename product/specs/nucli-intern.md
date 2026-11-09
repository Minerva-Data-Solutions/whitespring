# Nucli intern — spec

## Version & scope

**v0.1.0** · brief [features/nucli-intern.md](../features/nucli-intern.md) · mapa [primer-llancament](../plans/primer-llancament/map.md).

Dins: increments 0 + 1 del macro prompt, desplegament a Dokploy amb còpies, ICS (descàrrega + feed de blocs), entrada ràpida de tasques.
Fora (v0.2.0): revisions de pressupost a la UI, tarifes i costos, portal i usuaris de client, lliurables, fitxers, comentaris, exportació JSON portable, prova de restauració en entorn net (A18).
Fora del primer llançament: tot el §3.1 del macro prompt i l'importador CSV.

## Decisions locked

- [Talls de versió](../plans/primer-llancament/decisions/01-talls-de-versio-del-primer-llancament.md) — v0.1.0 en ús diari amb dades reals; inclou Dokploy, còpies i ICS.
- [Versions i runtime](../plans/primer-llancament/decisions/02-versions-i-runtime-de-l-stack.md) — versions fixades; Bun per compilar, Node 26 LTS en producció.
- [Better Auth](../plans/primer-llancament/decisions/03-encaix-de-better-auth-amb-acces-per-invitacio.md) — plugin `admin`, sense `organization`; invitacions i bootstrap propis.
- [Estructura](../plans/primer-llancament/decisions/04-estructura-del-repositori.md) — app única; `server/api/v1` → `server/services/<domain>` → `server/database`.
- [Visibilitat admin](../plans/primer-llancament/decisions/05-visibilitat-de-l-administrador-sobre-arees-privades.md) — gestiona àrees d'empresa sense veure'n contingut; àrea personal invisible.
- [Tarifes](../plans/primer-llancament/decisions/06-politica-de-tarifes-internes-i-cost-historic.md) — aquí només afecta: import acordat **net**; tarifes a v0.2.0.
- [Importació](../plans/primer-llancament/decisions/07-importacio-de-dades-pilot.md) — sense importador; «enganxa una llista».
- [Dokploy](../plans/primer-llancament/decisions/08-desplegament-a-dokploy-amb-compose.md) — Compose portable, servei one-shot `migrate`.
- [Feed ICS](../plans/primer-llancament/decisions/09-feed-ics-de-subscripcio-al-mvp.md) — feed només de blocs; sessions només descàrrega.
- [Idioma](../plans/primer-llancament/decisions/10-idioma-de-la-documentacio-i-del-codi.md) — codi en anglès, UI i docs en català.

INICIAL fixades en aquesta spec (ajustables documentant-ho): visibilitat d'àrea d'empresa per defecte «només membres»; pressupost inicial desat ja com a revisió 1; llindar de sessió llarga 10 h configurable; versió optimista a blocs, tasques i projectes; API sota `/api/v1`.

### Desviacions trobades en implementar (2026-11-09)

- Sense plugin `admin` de Better Auth (suplantació d'usuaris) — vegeu el [tiquet 03](../plans/primer-llancament/decisions/03-encaix-de-better-auth-amb-acces-per-invitacio.md).
- `pause` = `POST /timer/stop`; reprendre = `start` sobre la darrera tasca (`GET /timer` retorna `last`). No hi ha `/timer/pause`.
- Errors amb el format de Nitro (`data.code`) — ADR-3 a `docs/decisions.md`.
- Sense SMTP a la v0.1.0: la invitació sempre es lliura copiant l'enllaç; Integracions ho diu.
- Logotip per URL (no hi ha pujada de fitxers fins a la v0.2.0).
- Bootstrap = invitació d'administració d'1 h creada per CLI (`node dist/bootstrap.mjs`), no un formulari amb contrasenya al terminal.

## User stories & flows

1. **Instal·lació.** `cp .env.example .env` → `docker compose up -d` → `migrate` aplica migracions → `app` healthy → `docker compose exec app node dist/bootstrap.mjs` imprimeix un enllaç d'1 h per crear el primer admin; falla si ja n'hi ha cap.
2. **Configuració.** Admin → Configuració: marca, colors, moneda, zona horària, entitats de facturació, àrees, invitacions de membres (enllaç copiable si no hi ha SMTP).
3. **Alta de feina.** Clients → nou client + contactes. Projectes → nou projecte (àrea, client opcional, pressupost opcional) → fites → «enganxa una llista» de tasques.
4. **Planificació.** Planificació → setmana actual (dl–dg) → arrossegar o formulari per crear blocs per tasca; avís si se solapen; subscriure el feed de blocs a Google Calendar.
5. **Treball.** Avui o qualsevol tasca → ▶ inicia; ▶ en una altra tasca → «canviar» tanca i obre; ⏸ / ⏹ des de la barra global. Marcar una tasca feta amb el temporitzador en marxa ofereix aturar-lo.
6. **Correcció.** Temps → afegir sessió manual o editar-ne una; conflicte de solapament → es mostra i no es desa fins a resoldre'l.
7. **Seguiment.** Projecte → resum d'hores: tancades, en curs, pressupostades, consum, desviació, previsió.
8. **Sortides.** Exportar CSV; descarregar ICS de blocs / de sessions; gestionar el token del feed.

## Architecture touchpoints

- `server/api/v1/**` — handlers prims: `requireUser(event)`, validació amb esquema, crida al servei, projecció de resposta. Cap consulta directa a BD.
- `server/services/access` — `requireUser`, `can(actor, action, resource)` i **constructors de consultes amb àmbit** (`visibleProjects(actor)`, `visibleTasks(actor)`…). Llistes, cerques, resums i exportacions passen tots per aquí.
- `server/services/{settings,areas,clients,projects,tasks,planning,time,reports,exports,calendar,audit}`.
- `server/database` — `getDb()`, `schema/<domain>.ts`, `migrations/`; transaccions via Drizzle.
- `server/middleware` — CSRF (Origin / `Sec-Fetch-Site`) per a mutacions pròpies; capçaleres de seguretat.
- `server/routes/health.get.ts`, `server/routes/ready.get.ts` (BD accessible, migracions al dia; sense detalls).
- `app/` — pàgines Avui, Clients, Projectes, Tasques, Planificació, Temps, Configuració; barra de temporitzador global; i18n `ca`.
- Infra: `Dockerfile` (build Bun → runtime `node:26.13.0-trixie-slim`, `USER node`), `compose.yaml` (`db`, `migrate`, `app`, volums `db_data`, `app_files`), `.env.example`.

## API

INICIAL. JSON, `/api/v1`, errors `{ error: { code, message } }` sense detalls interns; col·leccions amb `limit` + cursor; mutacions sensibles amb `If-Match: <version>` → `409` si ha canviat.

| Família | Recursos |
|---|---|
| Auth | `/api/auth/*` (Better Auth), `POST /api/v1/invitations`, `POST /api/v1/invitations/accept`, `DELETE /api/v1/invitations/:id` |
| Settings | `GET/PATCH /settings`, `/legal-entities` |
| Areas | `/areas`, `/areas/:id/members` |
| Clients | `/clients`, `/clients/:id/contacts` |
| Projects | `/projects`, `/projects/:id/members`, `/projects/:id/milestones`, `/projects/:id/summary`, `/projects/:id/external-refs` |
| Tasks | `/tasks`, `POST /projects/:id/tasks/bulk` |
| Planning | `/planned-blocks` (filtre setmana / usuari) |
| Time | `GET /timer`, `POST /timer/start`, `/timer/pause`, `/timer/stop`, `/timer/switch` (amb `Idempotency-Key`), `/time-entries` |
| Today | `GET /today` |
| Exports | `GET /exports/{projects,tasks,time-entries}.csv`, `GET /exports/planned-blocks.ics`, `GET /exports/time-entries.ics`, `/calendar-feed` (token), `GET /feeds/:token.ics` (públic) |

## Schema

INICIAL, a partir del §6. Totes les taules: `id uuid` (excepte taules de Better Auth), `created_at`, `updated_at` `timestamptz`.

| Taula | Camps clau | Invariants |
|---|---|---|
| Better Auth: `user`, `session`, `account`, `verification`, `rate_limit` | `user.role` ∈ `admin`, `member` (`client` a v0.2.0); `banned` | registre desactivat |
| `invitations` | `token_hash`, `email`, `scope` (`internal`), `role`, `expires_at`, `used_at`, `revoked_at`, `created_by` | ús únic per `UPDATE … WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at > now()` |
| `instance_settings` | fila única: nom, marca, logotip, colors, `locale`, `currency`, `timezone`, `week_start`, `long_session_minutes` | — |
| `legal_entities` | nom, dades fiscals, país, moneda, `active` | — |
| `internal_memberships` | `user_id`, `can_view_finance`, `can_publish`, `can_edit_others_time` | únic per usuari |
| `work_areas` | `name`, `kind` (`business`/`personal`), `owner_user_id`, `visibility` (`members`/`all_internal`), `archived_at` | únic `owner_user_id` on `kind='personal'` |
| `work_area_members` | `area_id`, `user_id`, `role` | àrea personal: només el propietari |
| `client_accounts`, `client_contacts` | nom, dades comercials/fiscals opcionals, idioma, estat; contacte: nom, email, telèfon, funció | contacte ≠ usuari |
| `projects` | `area_id`, `client_id?`, `legal_entity_id?`, `name`, `description`, `status`, `owner_id`, `start_date date?`, `due_date date?`, `currency char(3)`, `contract_type` (`fixed_price`), `estimated_remaining_minutes?`, `portal_enabled`, `version` | client i àrea coherents; arxivar abans d'esborrar |
| `budget_revisions` | `project_id`, `revision` (1 = inicial), `agreed_amount numeric(14,2)?` (net), `budget_minutes int?`, `effective_date`, `reason`, `created_by` | `(project_id, revision)` únic; mai s'esborra |
| `project_members` | `project_id`, `user_id`, `role` | — |
| `milestones` | `project_id`, `title`, `due_date date?`, `status`, `position` | — |
| `tasks` | `project_id`, `milestone_id?`, `parent_id?`, `title`, `description`, `status`, `priority`, `assignee_id?`, `estimate_minutes?`, `due_date date?`, `version` | fita i pare del **mateix** projecte (comprovat al servei + FK composta) |
| `planned_blocks` | `user_id`, `task_id`, `starts_at`, `ends_at`, `display_tz`, `note`, `version` | `ends_at > starts_at`; solapament permès però avisat |
| `time_entries` | `user_id`, `task_id`, `started_at`, `ended_at?`, `duration_seconds` (derivat), `source` (`timer`/`manual`), `billable`, `note`, `needs_review` | únic parcial `(user_id) WHERE ended_at IS NULL`; `CHECK (ended_at > started_at)`; `EXCLUDE USING gist (user_id WITH =, tstzrange(started_at, coalesce(ended_at,'infinity'), '[)') WITH &&)` |
| `idempotency_keys` | `user_id`, `key`, `endpoint`, `response`, `expires_at` | únic `(user_id, key)` |
| `calendar_feeds` | `user_id`, `token_hash`, `revoked_at` | un actiu per usuari |
| `external_refs` | `provider`, `resource_type`, `resource_id`, `external_id`, `url` | — |
| `audit_events` | `actor_id`, `action`, `resource_type`, `resource_id`, `at`, `changes jsonb` (redactat) | només afegir |

Unitats: imports `numeric(14,2)` + moneda del projecte; durades en segons (sessions) o minuts (pressupost, estimacions), mai hores decimals desades; instants `timestamptz` UTC; venciments `date`.

## Behaviors

Ordre de risc. Cada línia és una prova.

**Temps (A06–A09)**
- B1 Dues `start` concurrents del mateix usuari → exactament una sessió oberta; l'altra rep l'estat actual.
- B2 Repetir una ordre amb el mateix `Idempotency-Key` → mateixa resposta, cap efecte nou. `stop` duplicat sense clau → la segona no canvia res.
- B3 `switch` tanca l'actual i obre la nova en una transacció; cap segon perdut ni duplicat; si falla, res canvia.
- B4 `pause` tanca la sessió; `resume` en crea una de nova sobre la mateixa tasca.
- B5 `stop` no canvia l'estat de la tasca; marcar-la feta amb el temporitzador obert ofereix aturar-lo, no l'atura sol.
- B6 Una sessió oberta es recupera amb `GET /timer` des de qualsevol dispositiu; el comptador es calcula a partir de `started_at` del servidor.
- B7 Una sessió oberta més llarga que `long_session_minutes` es marca `needs_review` i es demana revisió; no es retalla.
- B8 Una sessió manual amb final ≤ inici → rebutjada. Una que solapa una altra del mateix usuari → `409` amb la sessió en conflicte; dues escriptures concurrents solapades → només una es desa.
- B9 Una sessió que travessa mitjanit o un canvi d'horari d'estiu té la durada real en segons; es presenta a la zona de l'usuari.
- B10 Editar una sessió d'un altre usuari exigeix `can_edit_others_time` i desa motiu + abans/després a `audit_events`.

**Permisos i privacitat (A04, A20)**
- B11 Un membre sense pertinença a una àrea `members` no veu els seus projectes, tasques, blocs ni sessions en llistes, cerca, Avui, resums, exportacions CSV/ICS ni per ID directe (`404`, no `403`).
- B12 L'àrea personal d'un usuari no apareix per a cap altre usuari, admin inclòs, ni en comptadors.
- B13 L'admin veu nom i membres d'una àrea d'empresa on no és membre, en pot gestionar els membres i arxivar-la; afegir-se queda auditat; no en veu contingut fins llavors.
- B14 `agreed_amount` no apareix a cap resposta per a usuaris sense `can_view_finance`.
- B15 Una tasca no es pot vincular a una fita o pare d'un altre projecte, ni un bloc o sessió a una tasca no visible per a l'actor (rebutjat al servidor).
- B16 El navegador no pot fixar `role`, `user_id` aliè ni àmbit: s'ignoren o es rebutgen.

**Accés (A01)**
- B17 Sense usuaris, el bootstrap crea un admin; amb un admin existent, falla. No hi ha credencials per defecte.
- B18 `/sign-up` desactivat. Una invitació caducada, revocada o usada no crea compte i la resposta no revela si l'email existeix.
- B19 Revocar una sessió o desactivar un usuari talla la següent petició.
- B20 Sense SMTP, crear una invitació mostra l'enllaç una sola vegada a l'admin i la UI diu que no s'ha enviat cap correu.

**Planificació (A05, A19)**
- B21 Crear, moure o redimensionar un bloc no canvia el venciment de la tasca ni cap sessió.
- B22 Un bloc que se solapa amb un altre del mateix usuari es desa amb avís; cap altre bloc es mou ni s'esborra.
- B23 Editar un bloc amb una `version` antiga → `409` i la UI ofereix recarregar.
- B24 Tot el que fa el drag-and-drop es pot fer amb el formulari i el teclat.

**Resum d'hores (A10, hores)**
- B25 Hores tancades = suma de sessions tancades; en curs es mostra apart i no entra al total tancat.
- B26 Sense pressupost d'hores (o 0) → consum «sense dades», sense divisió; desviació només amb pressupost.
- B27 Previsió només si hi ha `estimated_remaining_minutes`; si no, «desconeguda». Cap percentatge de progrés derivat d'hores.

**Exportacions i calendari (A16)**
- B28 CSV i ICS només contenen el que l'actor pot veure; sense imports si no té permís financer.
- B29 ICS de blocs i de sessions són fitxers separats; `UID` estable per registre; hores en UTC o amb `TZID` correcte.
- B30 El feed de blocs: només blocs propis de −14 a +60 dies, sense notes privades ni imports; token revocat o inexistent → mateixa resposta `404`; amb rate limiting.
- B31 La UI parla de «descàrrega» i «subscripció», mai de «sincronització».

**Tasques**
- B32 «Enganxa una llista» crea una tasca `pending` per línia no buida, després de previsualitzar; reenviar la mateixa petició no duplica.
- B33 Canviar l'estat d'una tasca no crea ni modifica temps.

**Instal·lació i operació (A01, A02, A17)**
- B34 `docker compose up` en net → `migrate` acaba bé → `app` healthy; reiniciar conserva les dades; arrencar mai no fa seed ni esborra.
- B35 `/ready` falla si la BD no respon o hi ha migracions pendents, sense revelar detalls.
- B36 Canviar nom, marca i colors a Configuració canvia la UI sense recompilar.
- B37 La pàgina d'integracions mostra SMTP, calendari, Akaunting i Minervaly com a «no configurat» quan ho estan; cap botó inoperant.

**Avui i operació real (R10, R13)**
- B38 Avui mostra els blocs del dia de l'actor, venciments dels pròxims 7 dies i tasques `blocked` de projectes visibles, i el temporitzador actiu; iniciar des d'un bloc arrenca la sessió d'aquella tasca.
- B39 Al servidor de Dokploy, una còpia programada de BD i `app_files` es restaura en una instància de prova i l'app hi arrenca amb les dades.

## Build tickets

### OR-1 — Base executable

- **Goal:** app Nuxt + Postgres que arrenca en net amb Compose.
- **Scope:** scaffold amb versions de l'[asset 02](../plans/primer-llancament/assets/02-versions-i-runtime-de-l-stack.md), TS estricte, DaisyUI + Tailwind, i18n `ca`, telemetria off; Drizzle + `getDb()` + primera migració (inclou `CREATE EXTENSION btree_gist`); `Dockerfile`, `compose.yaml`, `.env.example`; `/health`, `/ready`; harness de proves contra Postgres dins Compose.
- **Deps:** none
- **Done means:** `docker compose up` en net deixa `app` healthy amb `btree_gist` creat, i en reiniciar les dades persisteixen.
- **Checklist:**
  - [ ] B34, B35
  - [ ] smoke test `btree_gist` a `postgres:18.6-trixie`; volum a `/var/lib/postgresql`
  - [ ] comprovar que `migrate` fallit no recrea `app`
  - [ ] AGENTS.md: comandes reals

### OR-2 — Accés: bootstrap, sessions i invitacions internes

- **Goal:** entrar a l'app sense credencials predefinides.
- **Scope:** Better Auth configurat segons el [tiquet 03](../plans/primer-llancament/decisions/03-encaix-de-better-auth-amb-acces-per-invitacio.md); bootstrap del primer admin; `invitations` internes; login/logout; middleware CSRF; `audit_events`; `requireUser`.
- **Deps:** OR-1
- **Done means:** en una instal·lació nova es crea el primer admin un sol cop, convida un membre i aquest entra; registre, invitacions reutilitzades i sessions revocades estan tancades.
- **Checklist:**
  - [ ] B17–B20
  - [ ] comprovar el bootstrap dins la imatge de producció

### OR-3 — Configuració, àrees i servei de permisos

- **Goal:** marca configurable i fronteres de privacitat abans de tenir dades.
- **Scope:** `instance_settings`, `legal_entities`, `internal_memberships`, `work_areas` (+ àrea personal automàtica), `work_area_members`; `server/services/access` amb consultes amb àmbit; pantalla Configuració; pàgina d'integracions.
- **Deps:** OR-2
- **Done means:** es pot configurar una segona empresa fictícia sense tocar codi, i les proves d'àrea privada i personal passen per a l'admin i per a un membre.
- **Checklist:**
  - [ ] B12, B13, B16, B36, B37

### OR-4 — Clients, projectes i fites

- **Goal:** registrar compromisos amb pressupost.
- **Scope:** clients + contactes; projectes amb revisió 1 de pressupost; membres de projecte; fites; `external_refs`; projeccions sense imports per a no financers.
- **Deps:** OR-3
- **Done means:** es crea un client, un projecte amb pressupost i una fita; relacions incorrectes i accés sense pertinença són rebutjats al servidor.
- **Checklist:**
  - [ ] B11 (projectes), B14, B15 (àrea/client)

### OR-5 — Tasques: llista, tauler i entrada ràpida

- **Goal:** gestionar el treball d'un projecte.
- **Scope:** CRUD de tasques, llista amb filtres persistents, tauler per estat, «enganxa una llista», concurrència optimista.
- **Deps:** OR-4
- **Done means:** es poden entrar les tasques obertes d'un projecte real per llista i moure-les pel tauler, sense creuar projectes.
- **Checklist:**
  - [ ] B15 (tasques), B32, B33

### OR-6 — Temporitzador

- **Goal:** registrar treball real sense perdre ni duplicar temps.
- **Scope:** `time_entries` amb restriccions, `idempotency_keys`, ordres start/pause/stop/switch, barra global, recuperació, sessió llarga.
- **Deps:** OR-5
- **Done means:** totes les proves de concurrència i idempotència del temporitzador passen contra Postgres real, i el comptador sobreviu a recàrrega i canvi de dispositiu.
- **Checklist:**
  - [ ] B1–B7

### OR-7 — Sessions manuals i correccions

- **Goal:** corregir el registre sense trencar invariants.
- **Scope:** pantalla Temps, alta/edició manual, conflicte de solapament, edició d'hores alienes amb permís i auditoria.
- **Deps:** OR-6
- **Done means:** intervals negatius i solapaments són rebutjats també amb escriptures concurrents, i les edicions alienes queden auditades.
- **Checklist:**
  - [ ] B8–B10

### OR-8 — Planificació setmanal

- **Goal:** planificar una setmana per tasca.
- **Scope:** `planned_blocks`, vista setmanal dl–dg amb drag/resize i formulari, avís de solapament, `If-Match`.
- **Deps:** OR-5
- **Done means:** es planifica una setmana sencera amb ratolí o només amb teclat, i moure blocs no toca venciments ni sessions.
- **Checklist:**
  - [ ] B21–B24

### OR-9 — Avui

- **Goal:** punt d'entrada diari.
- **Scope:** `GET /today` i pàgina: blocs d'avui, venciments pròxims, tasques bloquejades, temporitzador, iniciar des d'un bloc.
- **Deps:** OR-6, OR-8
- **Done means:** la vista Avui mostra només dades visibles per a l'actor i permet iniciar la feina planificada amb un clic.
- **Checklist:**
  - [ ] B11 (Avui), B38

### OR-10 — Resum d'hores del projecte

- **Goal:** veure desviació d'hores.
- **Scope:** `GET /projects/:id/summary` (part d'hores) i bloc a la fitxa del projecte.
- **Deps:** OR-6
- **Done means:** el resum distingeix tancat i en curs i no mostra zeros ni percentatges inventats quan falten dades.
- **Checklist:**
  - [ ] B25–B27

### OR-11 — Exportacions CSV i ICS

- **Goal:** treure les dades i veure els blocs a Google / Notion Calendar.
- **Scope:** CSV de projectes, tasques i sessions; ICS de blocs i de sessions; feed de blocs amb token; textos honestos a la UI.
- **Deps:** OR-8, OR-10
- **Done means:** les exportacions respecten permisos, el feed es pot subscriure des de Google Calendar i revocar-lo talla l'accés.
- **Checklist:**
  - [ ] B11 (exportacions), B28–B31

### OR-12 — Desplegament a Dokploy i còpies

- **Goal:** ús diari amb dades reals sense risc de pèrdua.
- **Scope:** desplegament segons el [tiquet 08](../plans/primer-llancament/decisions/08-desplegament-a-dokploy-amb-compose.md); backup de BD i volum de fitxers programats; una restauració comprovada; `README.md` i `docs/deployment.md` en anglès; `docs/verification.md` amb A01–A20 aplicables.
- **Deps:** OR-1…OR-11 · **requereix l'acord del propietari i accés a Dokploy**
- **Done means:** Whitespring corre a Dokploy amb TLS, hi ha almenys una còpia restaurada amb èxit, i el propietari hi registra hores reals.
- **Checklist:**
  - [x] B39 (còpia de Dokploy restaurada en net)
  - [x] decidir `isolatedDeploymentsVolume` abans del primer deploy (desactivat)
  - [ ] comprovar xifratge de variables i l'opció «Turn off container» (no verificat; les còpies de fitxers no aturen l'app)
  - [ ] registrar com a projecte intern les hores de construir Whitespring (§19)
