# Redisseny visual: Projectes, Tasques, Avui, economia del projecte i Clients — spec

## Version & scope

**v0.38.0** · brief [features/visual-redesign.md](../features/visual-redesign.md) · mapa
[plans/visual-redesign](../plans/visual-redesign/map.md). Les maquetes validades són la referència visual (composició,
textos, estats); les dades de les maquetes són il·lustratives i mana aquesta spec.

**Dins:** R1–R9 del brief. **Fora:** estimació del que queda i previsions; marge i cost intern fora del Resum econòmic;
fases i dependències de la v0.37.0 a la línia de temps (quan existeixin); arrossegar barres de la línia de temps;
avisos del portal.

## Decisions locked

Del propietari, CONFIRMAT (2026-12-11):
- Vista visual ([01](../plans/visual-redesign/decisions/01-vista-visual-de-projectes-i-tasques.md)): Projectes › «Línia
  de temps» i Tasques › «Equip»; avenç dins la barra (fetes / total sense cancel·lades, mai hores); camp «revisor»
  opcional; en revisió, la tasca surt a la fila del revisor (sense revisor, a la del responsable).
- Avui ([02](../plans/visual-redesign/decisions/02-avui-en-dues-columnes.md)): dues columnes de la mateixa alçada
  (Tasques · Propers passos), vençudes → avui → 14 dies per dia; objectius a tota l'amplada; setmana | equip a baix.
- Economia i risc ([03](../plans/visual-redesign/decisions/03-economia-i-risc-del-projecte.md)): pressupost = hores ×
  preu/h; preu heretat empresa → client → projecte; quatre senyals; una pestanya «Seguiment».
- Clients ([04](../plans/visual-redesign/decisions/04-clients-kanban-i-fitxa.md)): Kanban amb proper pas, llista,
  propers passos, fitxa amb pestanyes.

Valors per defecte dels tiquets (INICIAL, als tiquets 01–04) i decisions de spec (INICIAL, 2026-12-11):
- **Mode del pressupost = tipus de contracte.** `hourly` → «Per hores» (hores × preu/h = import; el preu és el del
  projecte, `project_hourly_rates`); `fixed_price` → «Preu tancat» (import tancat + límit intern d'hores);
  `hour_bank` → «Bossa d'hores» (hores al mes, quota, preu de les hores de més). Canviar entre per hores i preu tancat
  des de «Canvia el pressupost» canvia el tipus de contracte amb les regles de sempre (`setBilling`).
- **Preus per hora** (`hourly_prices`): un de l'empresa i un opcional per client, cadascun amb historial (`valid_from`);
  canviar-lo obre una fila nova des d'avui (el mateix dia, la reemplaça). Moneda: la de la instal·lació. Un projecte
  per hores o una bossa que es crea sense preu propi rep un període de `project_hourly_rates` des del seu inici (o avui)
  amb el preu del client o, si no n'hi ha, el de l'empresa, i en desa l'origen (`inherited_from`). Mai es recalcula: si
  l'origen canvia després, el Seguiment ho diu en una línia («L'empresa ara és 50 €/h; aquest projecte segueix a 48 €/h»)
  i «Canvia el pressupost» ofereix «Aplica 50 €/h». Si la moneda del projecte no és la de la instal·lació, no hereta res.
- **Pressupost lliure fins a la primera sessió:** sense cap sessió del projecte, «Canvia el pressupost» corregeix la
  revisió vigent (auditat); amb sessions, crea una revisió nova amb motiu obligatori. Si el que s'envia és idèntic al
  vigent, no es desa res (`unchanged: true`).
- **Senyals de risc** (es manté `GET /projects/{id}/health`, codis estables): `hours_budget` (nou; hores tancades +
  sessions obertes / hores pressupostades; només amb pressupost d'hores > 0; `at_risk` ≥ 80 %, `off_track` ≥ 100 %);
  `project_due` (només passat amb feina oberta, `off_track`; ja no hi ha «a prop del venciment» amb estimació);
  `milestone_overdue`, `tasks_blocked`, `requests_unanswered` (`at_risk`); `inactive` (14 dies sense hores —sessions tancades o en marxa—, `at_risk`). Deixen de
  sortir `budget_ahead`, `cost_incomplete` i `hour_bank_exhausted` (els codis queden a l'enum per l'historial). Bossa
  d'hores: el comptador del mes avisa al 80 % i al 100 % al Seguiment, sense risc.
- **Nivells a la UI:** `at_risk` es diu «Avís», `off_track` «En risc», `on_track` «Va bé» (els codis de l'API no canvien).
- **«Ho sé…»:** data fins a quan + **nota opcional**; la nota només la retorna l'API a qui té `canViewFinance`; la resta
  rep qui, fins quan i `hasNote`.
- **Seguiment** (`GET /projects/{id}/tracking`): una sola resposta amb comptador, setmanes (les 26 darreres com a
  molt), persones, pressupost i historial; els imports només amb economia. La bossa d'hores continua amb el seu endpoint
  (`GET /projects/{id}/hour-bank`), que la pestanya també llegeix (INICIAL, OR-3). Per hores, l'import del pressupost és
  sempre hores × preu del projecte avui (encara que una revisió antiga no el porti desat). El gràfic és SVG propi (sense Unovis) amb alternativa textual.
- **Pestanyes:** Feina · Fites · Client · **Seguiment** · (Automatitzacions) · Configuració. «Hores», «Economia» i
  «Pressupost i contracte» desapareixen; les adreces velles (`?tab=summary|finance|budget|hours|economics|contract`)
  porten a Seguiment. El marge i el cost intern del projecte, l'arrodoniment, els preus per període i els costos directes
  passen a Configuració › «Contracte i economia» (només amb economia).
- **Línia de temps** (`GET /projects/timeline`): projectes visibles en esborrany, actius i en espera, agrupats «En
  marxa» → «En espera» → «Esborranys»; cada un amb inici, entrega, avenç (fetes/total), dies de retard, tasques
  bloquejades i nivell de salut. La finestra (5 mesos, ‹ Avui ›) és de la UI.
- **Equip** (`GET /tasks/team`): una fila per persona interna amb feina oberta (jo primer) i «Sense responsable»;
  columnes «Per fer» (`pending`, `ready`) i «En marxa» (`in_progress`, `blocked`, `in_review`); `in_review` va a la fila
  del revisor; ordre: vençudes → per data → sense data, projectes en espera o esborrany després; 3 per cel·la a la UI i
  «Mostra'n N més»; «N fetes aquesta setmana» per persona; filtre «Només incidències» (vençudes o bloquejades).
- **Avui:** `GET /today` afegeix (additiu) `upcoming` (les meves tasques obertes que vencen els propers 14 dies, sense
  les d'avui) i `stepDays` (els meus propers passos oberts fins a 14 dies: vençuts, d'avui i dels dies que vénen, fins a 50 de
  cada; `summary.upcomingTotal`, `stepDaysTotal` i `stepDaysAheadTotal` en diuen el total). Les columnes tenen alçada màxima 600 px i
  desplaçament normal (el límit retalla els dies que vénen: vençudes i avui es veuen sempre senceres, encara que la
  columna passi de 600 px, INICIAL; una fila en ús —focus, formulari obert o més alta que la zona— mai s'amaga); **regla simple (INICIAL):** «Vençudes» i «Avui» queden a dalt (mai desplaçades), els dies que
  vénen fan scroll dins la seva zona; cada títol de dia és enganxós dins el seu propi grup (mai sol sense la seva fila);
  la zona té alçada mínima d'un títol + una fila; a baix, un peu opac d'alçada fixa amb «↓ N … més avall · dies» tapa i
  desactiva el tros de fila tallat. Cada nom enllaça el seu detall. «L'equip avui» enllaça «Capacitat de l'equip · Avui».
- **Avisos:** cada avís no llegit té un botó ✓ «Marca com a llegit» (44 px al dit); al tàctil, lliscar a l'esquerra més
  de 80 px el marca (amb la mateixa crida). Només a l'app interna (`base=/api/v1`), mai al portal.

## User stories & flows

1. **Seguiment.** Obrir el projecte › Seguiment: comptador «31 h de 60 h · 53 %» (+ «42 min en marxa»), barra amb la
   marca de 48 h (avís) i el límit; acumulat setmanal amb «Avui» i «Entrega»; qui hi ha posat hores; pressupost; amb
   economia, «1.743,50 € de 3.300 €». Sense pressupost: «Sense pressupost» i «Posa pressupost».
2. **Canvia el pressupost.** Per hores | Preu tancat; hores; preu (Mantén X · Aplica Y de l'empresa/client · Un altre);
   import calculat; motiu (si ja hi ha sessions); «Desa la revisió N». Decimals amb coma o punt; «2.400» es rebutja.
3. **Risc.** A la capçalera del projecte, una franja amb el nivell («Avís» / «En risc») i una línia per causa amb la seva
   acció (Canvia el pressupost · Obre les tasques · Obre la tasca · Obre la sol·licitud) i «Ho sé…».
4. **Preus.** Configuració › Preus per hora: el de l'empresa (Canvia), i la taula de clients (Canvia · Posa'n un · Treu).
5. **Línia de temps.** Projectes › Línia de temps | Llista; ‹ Avui ›; cada fila desplega les seves tasques obertes.
6. **Equip.** Tasques › Llista | Tauler | Equip; «Només incidències».
7. **Avui** i **avisos** com a la maqueta.
8. **Agent.** `GET /projects/{id}/tracking`, `GET /projects/timeline`, `GET /tasks/team`, `GET /hourly-prices`; proposa
   `PUT /projects/{id}/budget` i `PUT /hourly-prices/...` (aprovació `finance`).

## Architecture touchpoints

- `server/database/schema/finance.ts`: `hourly_prices`; `project_hourly_rates.inherited_from`. `work.ts`:
  `tasks.reviewer_id`. `health.ts`: `hours_budget` a l'enum; `project_health_acks.reason` passa a opcional.
- `server/services/prices.ts` (preus i herència), `server/services/tracking.ts` (Seguiment i canvi de pressupost),
  `server/services/health/signals.ts` (senyals nous), `server/services/projects-timeline.ts`, `server/services/task-team.ts`,
  `server/services/today.ts` (`upcoming`, `stepDays`), `server/services/projects.ts` (herència en crear).
- Contractes i respostes a `server/contracts/routes.ts` / `responses.ts`; `tests/proposals.test.ts` (aprovacions).
- UI: `ProjectTracking.vue` (+ `TrackingChart.vue`, `BudgetEditor.vue`, `HealthBand.vue`), `HourlyPrices.vue` a
  Configuració, `ProjectsTimeline.vue`, `TaskTeam.vue`, `TodayColumn.vue`, `NotificationBell.vue`.

## API

| Mètode i ruta | Auth | Què |
|---|---|---|
| `GET /api/v1/hourly-prices` | economia | Preu de l'empresa (vigent + anterior) i, per client actiu, el seu preu i els projectes oberts. |
| `PUT /api/v1/hourly-prices/company` | economia · `approval: finance` | `{ hourlyAmount, version }` des d'avui; idèntic = `unchanged`; `version` vella = `409 stale`. |
| `PUT /api/v1/clients/{id}/hourly-price` | economia · `approval: finance` | `{ hourlyAmount, version }`, `hourlyAmount` `null` torna al de l'empresa; `version` vella = `409 stale`. |
| `GET /api/v1/projects/{id}/tracking` | interna | Seguiment del projecte (imports i motius només amb economia). |
| `PUT /api/v1/projects/{id}/budget` | economia · `approval: finance` | `{ version, mode?, budgetMinutes, hourlyAmount?, agreedAmount?, reason? }` → `{ unchanged, revision, version }`. |
| `GET /api/v1/projects/timeline` | interna | Projectes per a la línia de temps. |
| `GET /api/v1/tasks/team` | interna | Feina per persona (`issues=true` només incidències). |
| `GET /api/v1/today` | qualsevol | + `upcoming`, `stepDays` (additiu). |
| Tasques | — | `reviewerId` (opcional, persona o agent intern) a crear, editar i a les respostes. |
| `POST /api/v1/projects/{id}/health/acks` | — | `reason` passa a opcional (nota); la resposta de salut amaga la nota sense economia (`hasNote`). |

Errors nous: `invalid_amount` (400, import ambigu o negatiu), `reason_required` (400, ja existeix), `not_hourly` (409, ja
existeix). Un revisor que no és intern reutilitza `invalid_user` (400).

## Schema

- `hourly_prices (id, client_id null → client_accounts, hourly_amount numeric(12,2) null, currency char(3), valid_from
  date, created_by, stamps)`, únic `(client_id, valid_from)` amb `nulls not distinct`; `hourly_amount` null només per a
  un client (= torna al de l'empresa); `check >= 0`.
- `project_hourly_rates.inherited_from text null` (`company` | `client`).
- `tasks.reviewer_id text null → user`, índex.
- `project_health_acks.reason` nullable.

## Behaviors

- B1 Un projecte per hores creat per a un client amb preu propi rep aquest preu des del seu inici; sense preu de client,
  el de l'empresa; sense cap, cap preu (import absent, mai 0).
- B2 Canviar el preu de l'empresa o d'un client no canvia cap `project_hourly_rates` existent.
- B3 `hours_budget`: 47 h de 60 → ok; 48 h → `at_risk` (Avís); 60 h → `off_track` (En risc); sense pressupost d'hores,
  `not_evaluable` (`no_budget`). Les sessions obertes compten.
- B4 `budget_ahead`, `cost_incomplete` i `hour_bank_exhausted` no surten mai en una lectura nova.
- B5 `project_due` només s'activa amb el venciment passat i feina oberta.
- B6 «Ho sé…» sense nota funciona; la nota no surt a qui no té economia (`hasNote: true`).
- B7 `PUT budget` idèntic → `unchanged: true` i cap revisió nova; sense sessions → corregeix la revisió vigent; amb
  sessions i sense motiu → `400 reason_required`; amb motiu → revisió N+1; `version` vella → `409 stale`.
- B8 `GET tracking` sense economia no porta cap import, preu, quota ni motiu.
- B9 L'avenç de la línia de temps és fetes / (total − cancel·lades); un projecte sense tasques té `total = 0` (sense
  percentatge, mai 0 %); mai surt d'hores.
- B10 A l'equip, una tasca `in_review` amb revisor surt a la fila del revisor i no a la del responsable.
- B11 `upcoming` porta només tasques meves obertes que vencen de demà a 14 dies, ordenades per data.
- B12 Res d'això surt al portal; àrees personals mai en vistes d'altres.

## Build tickets

### OR-1 — Preus per hora de l'empresa i dels clients

- **Goal:** preus heretats per als projectes nous.
- **Scope:** taula, servei `prices.ts`, rutes, herència a `insertProject`, Configuració › «Preus per hora».
- **Deps:** cap.
- **Done means:** B1, B2 amb proves; la pestanya de Configuració desa i mostra l'historial curt («abans 48 €/h»).
- **Checklist:** `tests/hourly-prices.test.ts`; contracte i resposta; `tests/proposals.test.ts`.

### OR-2 — Senyals de risc nous i «Ho sé…» amb nota opcional

- **Goal:** risc que només salta quan cal.
- **Scope:** `signals.ts`, `evaluate.ts`, acks, llindars (els antics queden acceptats però sense ús), i18n de nivells.
- **Deps:** cap.
- **Done means:** B3–B6 amb proves; les proves de salut existents adaptades.
- **Checklist:** `tests/health*.test.ts`.

### OR-3 — Seguiment: servei i canvi de pressupost

- **Goal:** `GET /projects/{id}/tracking` i `PUT /projects/{id}/budget`.
- **Scope:** `tracking.ts` (comptador, setmanes, persones, pressupost, historial, bossa), revisió lliure o amb motiu.
- **Deps:** OR-1.
- **Done means:** B7, B8 amb proves; contractes.
- **Checklist:** `tests/tracking.test.ts`.

### OR-4 — Pestanya Seguiment i franja de risc

- **Goal:** la maqueta d'economia amb dades reals.
- **Scope:** `ProjectTracking.vue`, `TrackingChart.vue`, `BudgetEditor.vue`, `HealthBand.vue`; pestanyes; Configuració ›
  «Contracte i economia».
- **Deps:** OR-2, OR-3.
- **Done means:** casos a–g de la maqueta reproduïbles amb dades; teclat i 390 px.
- **Checklist:** e2e `e2e/project-tracking.spec.ts`.

### OR-5 — Revisor de la tasca

- **Goal:** camp opcional `reviewerId`.
- **Scope:** esquema, servei, contracte, full de la tasca.
- **Deps:** cap.
- **Done means:** crear i editar amb revisor; revisor que no és intern → `400 invalid_user`.
- **Checklist:** `tests/tasks*.test.ts`.

### OR-6 — Projectes › Línia de temps

- **Goal:** la vista de la maqueta.
- **Scope:** `GET /projects/timeline`, `ProjectsTimeline.vue`, selector Línia de temps | Llista, desplegar tasques.
- **Deps:** cap.
- **Done means:** B9; la vista amb ‹ Avui ›, grups i llegenda; teclat i 390 px.
- **Checklist:** `tests/projects-timeline.test.ts`; e2e.

### OR-7 — Tasques › Equip

- **Goal:** què li toca a cadascú.
- **Scope:** `GET /tasks/team`, `TaskTeam.vue`, «Només incidències».
- **Deps:** OR-5.
- **Done means:** B10; la vista amb «Mostra'n N més» i «N fetes aquesta setmana».
- **Checklist:** `tests/task-team.test.ts`; e2e.

### OR-8 — Avui en dues columnes

- **Goal:** la maqueta d'Avui (ronda 6) amb els punts dels crítics resolts.
- **Scope:** `upcoming`, `stepDays`; `TodayColumn.vue`; objectius a tota l'amplada; setmana | equip a baix.
- **Deps:** cap.
- **Done means:** B11; mai una fila tallada clicable a la vora de sota, un títol de dia mai sol, enllaços reals.
- **Checklist:** `tests/today.test.ts`; e2e d'Avui.

### OR-9 — Avisos: ✓ i lliscar

- **Goal:** marcar un avís com a llegit sense obrir-lo.
- **Scope:** `NotificationBell.vue`.
- **Deps:** cap.
- **Done means:** ✓ marca i treu el punt; lliscar al tàctil fa el mateix; el portal no canvia.
- **Checklist:** e2e.

### OR-10 — Docs, verificació i revisió

- **Goal:** tancar la part construïble.
- **Scope:** `docs/` (product-spec, decisions, data-model, permissions, verification, roadmap); release-refactor-review.
- **Deps:** OR-1–OR-9.
- **Done means:** proves i tipus en verd, docs al dia; e2e sencer pendent del coordinador.

### OR-11 — Clients: Kanban i llista (després de fusionar la v0.37.0)

- **Goal:** la maqueta de [clients](../design/clients/claude-final.html) (`view=kanban|list|steps`).
- **Scope:** Kanban amb proper pas a cada targeta, dies a l'etapa, «Perdut» plegat, valor de columna (ofertes obertes,
  només amb economia), «Projecte per preparar»; llista; propers passos; mòbil amb paginador d'etapes.
- **Deps:** v0.37.0 fusionada («Oferta»).
- **Done means:** les tres vistes amb dades reals, per API (el valor de columna el calcula el servidor).

### OR-12 — Fitxa del client (després de fusionar la v0.37.0)

- **Goal:** la fitxa de la maqueta (`view=client`).
- **Scope:** pestanyes Comercial (oberta per defecte) · Projectes · Facturació · Dades; ofertes «Per preparar» i
  «Obertes»; passos amb hora opcional (07:00–21:45, quarts), completar / moure / guanyar / perdre amb línia a Activitat
  i «Desfés»; accés al portal a Dades, només admins.
- **Deps:** OR-11.
- **Done means:** la fitxa amb dades reals; imports només amb permís; e2e.
