# Salut dels projectes — spec

## Version & scope

**v0.30.0** · brief [features/project-health.md](../features/project-health.md) · mapa
[plans/project-health](../plans/project-health/map.md).

**Dins:** R1–R8 del brief. **Fora:** estat declarat pel responsable i gràfica de tendència (FUTUR, tiquet 03);
previsió de facturació; puntuacions fetes per un model; res al portal de client.

## Decisions locked

Del propietari, CONFIRMAT:
- Avanç = estimació feta ÷ estimació total; vuit senyals; llindars per defecte editables per l'admin
  ([02](../plans/project-health/decisions/02-quins-senyals-de-risc-i-amb-quins-llindars.md), 2026-12-01).
- Quatre estats amb motius; greus: pressupost > 100 %, venciment passat amb feina oberta, bossa esgotada; sense estat
  declarat; reconeixement amb motiu i data, que caduca o torna si empitjora; només es desen els canvis d'estat
  ([03](../plans/project-health/decisions/03-com-es-resumeix-l-estat-d-un-projecte.md), 2026-12-02).
- Cartera, insígnia, targeta al Resum i bloc a Avui; visibilitat de qui veu el projecte, imports amb economia; avís al
  responsable com a molt un cop al dia; activador; API, MCP, assistent i resum setmanal
  ([04](../plans/project-health/decisions/04-on-es-veu-qui-ho-veu-i-com-avisa.md), 2026-12-02).

Decisions de spec, INICIALS:
- **Dues lectures.** La salut que veu una persona es calcula amb els seus permisos (els senyals que no pot veure no
  surten, ni com a «ocult»). L'estat que es desa, avisa i activa regles és la **lectura d'equip**: la mateixa, sense
  els senyals d'economia (`budget_ahead` en import, `cost_incomplete`). Així cap avís ni historial revela imports a qui
  no té permís.
- **Pressupost:** primer en minuts (minuts tancats ÷ minuts de la revisió vigent). Només si el projecte no té
  pressupost en minuts i la persona té economia, en import (cost conegut ÷ import acordat). Si no, «no avaluable».
- **Fita vençuda:** fita `open` amb `dueDate` < avui (zona de la instal·lació) que encara té tasques no fetes ni
  cancel·lades. Una fita sense tasques obertes no compta.
- **Inactivitat:** l'última activitat de l'equip és el màxim de: inici o final d'una sessió, `tasks.updatedAt`, un
  comentari intern o de client escrit per l'equip, una actualització publicada o desada. Només projectes `active`.
- **Tasques bloquejades:** cal saber des de quan. Columna nova `tasks.status_changed_at` (migració: valor inicial
  `updated_at`), que actualitza el servei de tasques quan canvia l'estat.
- **Dies laborables** (sol·licituds i bloquejades): els de la jornada de l'empresa menys els festius, amb l'ajuda que
  ja fan servir les plantilles (`server/services/templates/workdays.ts`).
- **Nivell del projecte:** `draft` i `on_hold` → `not_evaluable`; `completed` i `archived` no tenen salut (no surten a
  la cartera). Si algun senyal actiu i no reconegut és greu → `off_track`; si n'hi ha algun → `at_risk`; si cap senyal
  és avaluable → `not_evaluable`; si no, `on_track` amb el nombre de senyals no avaluables.
- **Empitjorar** (avís, activador, fi d'un reconeixement): el nivell puja (`on_track`/`not_evaluable` → `at_risk` →
  `off_track`), o un senyal actiu té un element nou que no hi era (una fita, una sol·licitud, una tasca bloquejada).
- **Reconeixement:** un per senyal i projecte (`unique` parcial sobre els actius). El fan el responsable del projecte o
  un admin, només persones (`personOnly`). Data final de demà a avui + 30, per defecte avui + 14. Desa el nivell i els
  elements del moment; si el senyal empitjora respecte d'això, el reconeixement queda `superseded` sol.
- **Avaluació periòdica:** el `scheduler` existent crida `runHealthCheck()` a cada tic; s'avalua com a molt un cop per
  hora i projecte (`evaluated_at`). També s'avalua en llegir el detall i la cartera (el resultat de la lectura d'equip
  es desa si ha canviat). Idempotent amb diverses rèpliques: el canvi d'estat es desa amb `version` del registre.
- **Avís:** tipus `project_health` (equip) al responsable, `dedupeKey` `health:{projectId}:{data local}`; el títol és
  el nom del projecte i el nivell, mai els imports. Entra a `PUSH_DEFAULT_KINDS`. Sense responsable, no avisa.
- **Activador:** esdeveniment `project.health_worsened` (camps `from`, `to`, `signals`), amb `params.level`
  (`at_risk` | `off_track`, per defecte `at_risk` = qualsevol empitjorament fins a risc o més).
- **On a la UI:** pestanya `?tab=portfolio` a Projectes; insígnia a la columna d'estat de la llista; targeta «Salut» al
  Resum del projecte; bloc «Els teus projectes en risc» a Avui (columna dreta, abans de les bloquejades); secció
  «Salut dels projectes» a Configuració (admin).

## User stories & flows

1. **Cartera.** Projectes → Cartera llista els projectes actius visibles: primer `off_track`, després `at_risk`, després
   `not_evaluable`, després `on_track`; dins de cada grup, des de quan. Cada fila: nom, client, responsable, insígnia
   (text + icona, no només color), els motius en una línia («Fita «Disseny» vençuda fa 4 dies · 3 sol·licituds sense
   resposta») i l'avanç. Filtres: estat i responsable (persistits a la URL).
2. **Resum del projecte.** La targeta «Salut» mostra el nivell, des de quan, l'avanç (o per què no se sap) i la llista
   de senyals amb el valor i el llindar, enllaçats al lloc on es resolen (fita, sol·licitud, tasques bloquejades, Hores).
   Els reconeguts surten a part, amb qui, motiu i fins quan, i «Retira».
3. **Reconèixer.** «Reconeix» al costat d'un senyal actiu obre un formulari: motiu (obligatori) i data (14 dies per
   defecte). En desar, el nivell es recalcula i el senyal passa a «Reconegut fins al 16/12».
4. **Avui.** El responsable veu els seus projectes `at_risk`/`off_track` (fins a 5 i «Veure'ls tots» → Cartera filtrada).
5. **Avís.** En empitjorar, el responsable rep «Web Acme: en risc» que porta al Resum del projecte.

## Architecture touchpoints

- `server/services/health/` (nou): `signals.ts` (un avaluador per senyal), `evaluate.ts` (nivell, lectura de persona i
  d'equip), `acks.ts`, `check.ts` (`runHealthCheck`, transicions, avís, esdeveniment), `thresholds.ts`.
- `server/services/tasks.ts`: `status_changed_at`. `server/services/today.ts`: `projectsAtRisk`.
  `server/services/assist/weekly-summary.ts`: `healthChanges`. `server/services/settings.ts`: `healthThresholds`.
- `server/services/automations/catalog.ts`: `project.health_worsened`. `server/plugins/scheduler.ts`: `runHealthCheck`.
- `server/contracts/routes.ts` i `responses.ts`: rutes i formes noves; `tests/assistant-coverage.test.ts`: frases.
- UI: `app/pages/projects/index.vue` (pestanya i insígnia), `app/components/ProjectHealth*.vue`, `app/pages/today.vue`,
  Configuració, preferències d'avisos; textos a i18n.

## API

| Mètode i ruta | Auth | Què |
|---|---|---|
| `GET /api/v1/projects/health` | any | Cartera: `level`, `ownerId` (o `me`), `limit` (≤ 200), `cursor`. Lectura de la persona. |
| `GET /api/v1/projects/{id}/health` | any | Detall d'un projecte visible. |
| `GET /api/v1/projects/{id}/health/changes` | any | Canvis d'estat (lectura d'equip), més recents primer, amb límit. |
| `POST /api/v1/projects/{id}/health/acknowledgements` | any, `personOnly` | `{ signal, reason, until }`; `Idempotency-Key`; auditat. |
| `DELETE /api/v1/projects/{id}/health/acknowledgements/{signal}` | any, `personOnly` | Retira; auditat. |
| `GET\|PATCH /api/v1/settings` | admin | `healthThresholds` (amb `version`). |

Forma del detall (cada fila de la cartera és la mateixa sense `items`):

```json
{
  "projectId": "…", "name": "Web Acme", "ownerId": "…",
  "level": "at_risk", "since": "2026-11-28T07:05:00Z",
  "progress": { "doneMinutes": 1200, "totalMinutes": 3000, "unestimatedTasks": 2 },
  "notEvaluable": 1,
  "signals": [
    { "code": "milestone_overdue", "state": "active", "level": "at_risk", "since": "2026-11-27",
      "value": "1", "threshold": "1", "items": [{ "type": "milestone", "id": "…", "title": "Disseny", "dueDate": "2026-11-27" }],
      "acknowledgement": null },
    { "code": "budget_ahead", "state": "not_evaluable", "reason": "no_budget", "level": null }
  ]
}
```

- `code`: `budget_ahead` · `milestone_overdue` · `project_due` · `inactive` · `requests_unanswered` · `tasks_blocked` ·
  `hour_bank_exhausted` · `cost_incomplete`. `state`: `active` · `ok` · `not_evaluable` · `acknowledged`.
- `reason` (no avaluable): `no_budget`, `no_progress`, `no_due_date`, `not_active`, `no_requests`, `not_hour_bank`.
- `value` i `threshold` són strings (percentatges amb un decimal, dies enters); `budget_ahead` en import només amb
  economia, amb `basis: "minutes" | "amount"`.
- Errors: `not_found`, `forbidden`, `signal_not_active` (409), `invalid_until` (400), `already_acknowledged` (409),
  `stale` (llindars).
- MCP: les tres lectures surten com a eines; els reconeixements no (`personOnly`). Etiqueta `Projects`.

## Schema

- `tasks.status_changed_at timestamptz not null` (migració: `= updated_at`).
- `project_health` (`project_id` PK → projects, `level`, `signals jsonb` — codis i elements de la lectura d'equip —,
  `since timestamptz`, `evaluated_at timestamptz`, `version int`).
- `project_health_changes` (`id`, `project_id`, `from`, `to`, `signals jsonb`, `at timestamptz`; índex per projecte i
  data).
- `project_health_acks` (`id`, `project_id`, `signal`, `reason text`, `until date`, `level_at`, `items_at jsonb`,
  `created_by`, `created_at`, `ended_at`, `ended_by`, `end_reason` `expired|worsened|withdrawn`; únic parcial
  `(project_id, signal) where ended_at is null`).
- `instance_settings.health_thresholds jsonb` amb els valors per defecte del tiquet 02 (consum + 15 punts; 7 dies i
  20 %; 14 dies; 3 i 5 dies laborables).
- Notificacions: `project_health` a `TEAM_NOTIFICATION_KINDS` i `PUSH_DEFAULT_KINDS`.

## Behaviors

- B1 Sense cap tasca estimada, `progress` és `null` i `budget_ahead` és `not_evaluable/no_progress`; mai `ok`.
- B2 Un projecte amb un senyal greu actiu és `off_track` encara que la resta estigui bé.
- B3 Una persona sense economia mai rep `cost_incomplete` ni un import; la cartera no en revela l'existència (mateix
  nivell que la lectura d'equip si no hi ha senyals d'economia).
- B4 Un projecte que la persona no veu no surt ni compta; una àrea personal aliena, tampoc per a l'admin.
- B5 Reconèixer fa que el senyal no compti; arribar a `until`, o empitjorar, el torna a fer comptar i deixa constància
  (`end_reason`).
- B6 Un canvi d'estat de la lectura d'equip crea una fila a `project_health_changes`; avaluar dues vegades sense canvi
  no en crea cap; dues rèpliques a la vegada en creen una.
- B7 En empitjorar: un avís al responsable com a molt per dia i projecte, i un esdeveniment `project.health_worsened`.
  Millorar no avisa.
- B8 Els llindars canviats per l'admin s'apliquen a la propera avaluació; un llindar invàlid (negatiu, > 100 %) dona
  `validation_error`.
- B9 Les sol·licituds compten dies laborables des de l'última intervenció del client sense resposta posterior de
  l'equip; els festius no compten.
- B10 Res d'això surt a cap ruta del portal.

## Build tickets

### OR-1 — Càlcul de la salut d'un projecte

- **Goal:** el detall d'un projecte amb els vuit senyals i el nivell.
- **Scope:** `server/services/health/` (avaluadors, nivell, dues lectures, llindars per defecte a settings),
  `tasks.status_changed_at`, `GET /projects/{id}/health` amb contracte i resposta.
- **Deps:** cap.
- **Done means:** per a cada senyal hi ha proves de servei d'actiu, ok i no avaluable, i de les dues lectures; la ruta
  passa `tests/contracts.test.ts`.
- **Checklist:** `tests/project-health.test.ts`; migració; tipus.

### OR-2 — Cartera

- **Goal:** veure tots els projectes actius ordenats per risc.
- **Scope:** `GET /projects/health` amb filtres i límit; pestanya Cartera; insígnia a la llista de Projectes.
- **Deps:** OR-1.
- **Done means:** la cartera ordena per nivell i antiguitat, respecta visibilitat i economia, i la pestanya funciona a
  escriptori i a 375 px.
- **Checklist:** proves de servei (ordre, filtres, B3, B4); e2e de la pestanya.

### OR-3 — Targeta al Resum i reconeixements

- **Goal:** entendre i matisar la salut d'un projecte des de la seva fitxa.
- **Scope:** targeta «Salut»; rutes de reconeixement amb auditoria; caducitat i `worsened`.
- **Deps:** OR-1.
- **Done means:** el responsable i l'admin reconeixen i retiren un senyal; un membre no; caducar i empitjorar el tornen a
  fer comptar (B5).
- **Checklist:** proves de servei; e2e (formulari, focus en tancar).

### OR-4 — Canvis d'estat, avisos i activador

- **Goal:** que la salut avisi sense haver-la d'anar a mirar.
- **Scope:** `project_health`, `project_health_changes`, `runHealthCheck` al scheduler, avís `project_health`,
  esdeveniment i activador `project.health_worsened`, ruta de canvis.
- **Deps:** OR-1.
- **Done means:** B6 i B7 amb proves, inclosa la concurrència de dues avaluacions; la regla d'exemple del catàleg
  s'activa amb un projecte que entra en risc.
- **Checklist:** proves de servei i d'automatització; `tests/proposals.test.ts` i `tests/assistant.test.ts` si cal.

### OR-5 — Avui, resum setmanal, assistent i MCP

- **Goal:** la salut on ja es mira cada dia i on pregunten els agents.
- **Scope:** `projectsAtRisk` a Avui; `healthChanges` al resum setmanal; frases a `tests/assistant-coverage.test.ts`
  («com van els projectes?», «quins projectes estan en risc?»); `summary` de les eines.
- **Deps:** OR-2, OR-4.
- **Done means:** Avui mostra els projectes en risc del responsable; el resum setmanal i l'assistent troben la salut.
- **Checklist:** proves de servei; e2e d'Avui.

### OR-6 — Llindars a Configuració

- **Goal:** que l'admin adapti els llindars a l'empresa.
- **Scope:** secció «Salut dels projectes» a Configuració, amb `version` i restaurar valors per defecte.
- **Deps:** OR-1.
- **Done means:** canviar un llindar canvia el resultat de la propera avaluació (B8).
- **Checklist:** proves de servei; e2e.

### OR-7 — Accessibilitat, docs i verificació

- **Goal:** tancar la versió.
- **Scope:** axe i teclat a Cartera, targeta, formulari i Avui (clar, fosc, 375 px); `docs/product-spec`,
  `data-model`, `permissions`, `decisions`, `roadmap`, `verification`; changelog.
- **Deps:** OR-1–OR-6.
- **Done means:** e2e sencer en verd i docs al dia.
- **Checklist:** `bun run build && bun run test:e2e`; `bun run test`; `bun run typecheck`.

## Implementació (v0.30.0) — on difereix del pla

Decisions preses en construir-ho, INICIALS (el detall a [docs/product-spec.md](../../docs/product-spec.md#salut-dels-projectes-v0300-construïda-sense-publicar)):

- **Avui:** els projectes en risc no són un bloc a part sinó ítems `project_health` de «Necessita atenció» (la v0.31.0
  hi va agrupar l'atenció): fora de pla com a alta, en risc com a mitjana, amb el senyal més greu (`signal`). Llegeixen
  la lectura d'equip desada (com a molt d'una hora); fins a 5 i «Veure'ls tots» a `/projects?tab=portfolio&owner=me`.
- **Primera lectura:** es desa com a canvi amb `from: null`, sense avís ni esdeveniment (desplegar no avisa els projectes
  que ja eren en risc); el resum setmanal la deixa fora.
- **Empitjorar:** el nivell puja, un senyal nou compta, un senyal es fa més greu o guanya un element. Avís i esdeveniment
  només si el nivell nou és `at_risk` o `off_track`; el responsable només s'avisa si encara veu el projecte.
- **Avaluar:** llegir el detall o la cartera avalua i desa la lectura d'equip, també amb un token `read`. El scheduler en
  fa fins a 200 per tic, els més antics primer, com a molt un cop per hora i projecte. Les avaluacions d'un mateix
  projecte es fan d'una en una i el registre porta `version`.
- **Senyals:** pressupost en import només en projectes `fixed_price`; per sobre del 100 % sense estimacions continua
  «no avaluable» (`no_progress`); l'avanç compta totes les tasques no cancel·lades, subtasques incloses; sense cap
  activitat, la inactivitat compta des de la creació del projecte. Sol·licituds: l'última paraula del client és la
  creació de la sol·licitud o un comentari seu, i només respon un comentari de l'equip al fil del client. Bossa esgotada
  quan el que queda és ≤ 0 amb hores disponibles o gastades; sense mes de bossa, `not_hour_bank`.
- **Llista i cartera:** la insígnia de la llista és la lectura d'equip desada; la cartera es calcula en viu amb els
  permisos de la persona i inclou els projectes en esborrany, actius i en pausa.
- **Configuració:** `version` opcional als ajustos (migració 0052): un `PATCH /settings` sense `version` funciona com
  abans i una d'antiga dona 409 `stale`. `healthThresholds: null` restaura els valors per defecte.
- **Vocabulari:** a la UI, «Va bé», «En risc», «Fora de pla» (com als tiquets) i «No avaluable»; on el pla deia «En
  ordre», la UI diu «Va bé».
- **Avisos:** `project_health` és a «La teva feina» de les preferències i va per push per defecte.
- **Reconeixements:** es comproven contra la lectura de qui reconeix (amb economia es pot reconèixer `cost_incomplete`);
  la data límit es compta a la zona de la instal·lació i el senyal torna a comptar el mateix dia `until`; l'auditoria
  desa el senyal, la data i l'id, mai el motiu. Un token personal els pot fer (també per MCP); agents i assistents OAuth
  no.
