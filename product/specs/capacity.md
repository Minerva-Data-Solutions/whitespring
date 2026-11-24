# Previsió de capacitat — spec

## Version & scope

**v0.19.0** · brief [features/capacity.md](../features/capacity.md) · mapa [capacity](../plans/capacity/map.md).

**Dins:** R1–R9 del brief.

**Fora** (del [mapa](../plans/capacity/map.md), Out of scope): control de presència; assignar feina automàticament;
capacitat per equips o àrees; l'ocupació dels calendaris connectats.

## Decisions locked

Tiquets:
- [01 La capacitat en eines comparables](../plans/capacity/decisions/01-la-capacitat-en-eines-comparables.md) ([asset](../plans/capacity/assets/01-la-capacitat-en-eines-comparables.md)): disponible = jornada − festius − absències; estimació repartida fins al venciment; sobrecàrrega amb «+X h».
- [02 La disponibilitat](../plans/capacity/decisions/02-la-disponibilitat.md): jornada per dia de la setmana amb data d'efecte; un calendari de festius; absències sense tipus, nota privada.
- [03 El compromís](../plans/capacity/decisions/03-el-compromis.md): blocs + estimació pendent repartida per disponibilitat; vençudes a la setmana en curs; sense dades, a part.
- [04 La vista i els avisos](../plans/capacity/decisions/04-la-vista-i-els-avisos.md): vista a Planificació; 6 setmanes; Lliure/Ple/Sobrecarregat; tot l'equip; avís a la persona.

Decisions de spec, INICIALS:
- **Jornada** (`work_schedules`): `user_id` (nul = l'empresa), `valid_from` (data), `minutes` (7 enters, de dilluns a
  diumenge, 0–1440). La d'una persona un dia és la seva fila amb el `valid_from` més gran ≤ dia; si no en té, la de
  l'empresa; si tampoc, **desconeguda**. Sense jornada de l'empresa, la vista diu com posar-la.
- **Festius** (`holidays`): `date` única i `name`. Un festiu deixa la disponibilitat del dia a 0 per a tothom.
- **Absències** (`absences`): `user_id`, `starts_on`, `ends_on` (inclosos), `minutes_per_day` (nul = dies sencers),
  `note` (només la veu la persona; l'admin tampoc), autor. Una absència de minuts resta aquells minuts de la jornada de
  cada dia (mai per sota de 0). Les solapades no es sumen: compta la més gran de cada dia.
- **Disponible(dia)** = jornada(dia) − absència(dia), 0 en festius. **Desconegut** si no hi ha jornada.
- **Compromès(dia)** = minuts de blocs de la persona aquell dia (tallats a mitjanit, al fus de la instal·lació) +
  estimació repartida.
- **Estimació pendent** de cada tasca oberta (`pending`…`in_review`) amb responsable, estimació i venciment:
  `max(0, estimate − segons registrats per qualsevol − segons de blocs futurs de la tasca)`. Es reparteix entre demà i
  el venciment (inclòs) en proporció a la disponibilitat de cada dia del responsable; si la suma és 0, tot al dia del
  venciment; si el venciment ja ha passat, tot a la setmana en curs (repartit en els dies que en queden, o el dia
  d'avui). Tasques de projectes arxivats o completats no compten.
- **Setmana:** dilluns–diumenge. Estat: `unknown` (sense jornada), `unavailable` (disponible 0), `free` (< 85 %),
  `full` (85–100 %), `over` (> 100 %, amb `overSeconds`).
- **Sense dades:** per persona, `noDue` i `noEstimate` (tasques obertes assignades) amb el recompte, sense hores.
- **Visibilitat:** qualsevol usuari intern pot llegir la capacitat de tothom (hores); el detall per dia només nomena
  tasques que qui mira veu; la resta surt com «altres projectes» amb les hores. Les absències dels altres surten com
  «No disponible» (sense nota). Els agents hi accedeixen com qualsevol actor intern.
- **Gestió:** jornada de l'empresa i festius, només admin; jornada pròpia i absències pròpies, la persona; les de
  qualsevol, admin. Auditat (`work_schedule.*`, `holiday.*`, `absence.*`, sense la nota).
- **Avisos:** `capacity_overload` des del planificador (cada 5 minuts, fins a 6 setmanes endavant), a la persona, quan
  una setmana passa a `over`; `dedupeKey` per persona i setmana. Títol: «Setmana del 7 de desembre: +6 h».

## User stories & flows

1. **Configurar l'empresa:** Configuració → Temps: «Jornada de l'empresa» (7 camps d'hores, des de quan) i «Festius»
   (data i nom, afegir i treure; importar CSV `date,name`).
2. **La persona:** a les preferències, «La meva jornada» (opcional, sinó la de l'empresa) i «Quan no hi soc» (des de,
   fins a, dia sencer o unes hores, nota privada). L'admin ho pot fer des de la fitxa de la persona a Configuració.
3. **Vista:** Planificació → «Capacitat»: selector 4/6/8 setmanes; taula persones × setmanes amb, a cada cel·la, les
   hores compromeses / disponibles i l'estat en text («Sobrecarregat +6 h»). Obrir una cel·la mostra els dies: jornada,
   festiu o absència, blocs i estimacions per tasca. A cada persona, «N tasques sense venciment · M sense estimació».
4. **Avís:** «Setmana del 7 de desembre: +6 h», enllaça a la vista amb aquella setmana.

## Architecture touchpoints

- **Servei:** `server/services/capacity/` — `availability.ts` (jornades, festius, absències; CRUD), `forecast.ts`
  (funcions pures de repartiment i estat; lectura), `notices.ts`.
- **Contracte:** rutes noves a `routes.ts` (grup `Planning`), respostes a `responses.ts`.
- **UI:** `app/pages/planning.vue` (vista `capacity` al grup Setmana/Dia) o component `CapacityView.vue`;
  `app/pages/settings.vue` (Temps) i preferències pròpies.
- **Proves:** `tests/capacity.test.ts`; e2e `e2e/capacity.spec.ts` i vistes d'axe.

## API

- `GET /api/v1/capacity?weeks=6&from=YYYY-MM-DD` (dilluns; per defecte el d'aquesta setmana) → `{ weeks: [weekStart],
  people: [{ userId, name, weeks: [{ weekStart, availableSeconds | null, committedSeconds, blockSeconds,
  estimateSeconds, state, overSeconds }], noDue, noEstimate }] }`.
- `GET /api/v1/capacity/{userId}?week=YYYY-MM-DD` → els dies: `{ date, scheduleSeconds | null, holiday?: name,
  absent: boolean, availableSeconds | null, blocks: [{ taskId?, taskTitle?, projectName?, seconds }], estimates: [...] }`.
- `GET|PUT /api/v1/work-schedules` (empresa, PUT admin), `GET|PUT /api/v1/users/{id}/work-schedules` (la persona o
  admin): `{ validFrom, minutes: [7] }`; `DELETE …/{scheduleId}`.
- `GET|POST /api/v1/holidays`, `DELETE /api/v1/holidays/{id}` (admin), `POST /api/v1/holidays/import` (CSV).
- `GET /api/v1/absences?userId&from&to`, `POST`, `PATCH /{id}`, `DELETE /{id}` (la persona o admin; la nota només a la
  persona).

## Schema

Migració nova, no destructiva: `work_schedules`, `holidays`, `absences` (amb `ends_on ≥ starts_on`, `minutes_per_day`
nul o 1–1440). Cap canvi a taules existents.

## Behaviors

Per ordre de risc:
1. **Privacitat:** la nota d'una absència només a la persona; la feina que qui mira no veu, sense detall; l'àrea
   personal d'una altra persona, sense detall.
2. **Desconegut ≠ zero:** sense jornada, `unknown`; sense venciment o estimació, a part.
3. **Sense dobles comptes:** l'estimació resta el registrat i els blocs futurs de la tasca.
4. **Repartiment:** proporcional a la disponibilitat, festius i absències a 0; vençudes a la setmana en curs.
5. **No és presència:** cap comparació amb hores reals ni informe d'absències.
6. **Accessibilitat:** estats en text; taula amb capçaleres; detall per teclat.

## Build tickets

### OR-1 — Jornades, festius i absències

- **Goal:** tenir les dades de disponibilitat per API.
- **Scope:** migració; serveis i rutes de jornades (empresa i persona, amb data d'efecte), festius (i importació CSV) i
  absències (nota privada); permisos; auditoria; i18n.
- **Deps:** cap.
- **Done means:** per API puc posar la jornada de l'empresa i d'una persona, els festius i absències, amb els permisos i
  la privacitat decidits.
- **Checklist:** `tests/capacity.test.ts` (data d'efecte, permisos, nota privada, solapaments, CSV); `contracts.test`;
  tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - Esquema a `server/database/schema/capacity.ts` (migració `0040_capacity.sql`): `work_schedules` (`minutes` és un
    `integer[]` de 7, comprovat a la BD; únic per persona —o l'empresa— i data), `holidays` (data única) i `absences`.
  - Rutes més planes que a l'esborrany de l'API: `GET|PUT /work-schedules` amb `userId` opcional (sense = l'empresa) i
    `DELETE /work-schedules/{id}`; `GET|POST /holidays`, `DELETE /holidays/{id}`, `POST /holidays/import` (`{ csv }`,
    `date,name` o `date;name`, una capçalera opcional, tot o res); `GET|POST /absences`, `PATCH|DELETE /absences/{id}`.
  - Llegir és de qualsevol usuari intern; els clients reben 403. Jornada i absències d'una persona: ella o l'admin, i
    la persona ha de ser una persona (no un agent). Errors nous: `invalid_schedule`, `holiday_exists`, `invalid_csv`.
  - La nota d'una absència només surt a la seva persona; l'admin pot moure l'absència però no en llegeix ni en canvia
    la nota; l'auditoria no la guarda mai.

### OR-2 — Càlcul de la capacitat

- **Goal:** saber qui té marge les properes setmanes.
- **Scope:** funcions pures (disponible per dia, estimació pendent, repartiment, estat setmanal); `GET /capacity` i
  `GET /capacity/{userId}`; visibilitat.
- **Deps:** OR-1.
- **Done means:** per API veig, per persona i setmana, disponible, compromès i estat, i el detall dels dies, sense
  dobles comptes ni fugues.
- **Checklist:** proves pures (repartiment, festius, absències parcials, vençudes, sense dades), visibilitat, mitjanit;
  tipus.
- **Fet (2026-11-23).** `server/services/capacity/forecast.ts`: funcions pures (`scheduledMinutes`,
  `availableMinutes`, `spread`, `spreadDays`, `weekState`) i la lectura (`capacity`, `capacityWeek`). Decisions de
  construcció, INICIALS:
  - Persones: les internes actives (com a la càrrega de l'equip). Tasques obertes de projectes que no són ni completats
    ni arxivats. Treballat = totes les sessions de la tasca, també la que corre; blocs futurs = la part de cada bloc que
    encara no ha passat.
  - El repartiment acaba com a molt un any endavant; els segons sobrants de l'arrodoniment van al darrer dia amb pes.
    Una persona sense jornada (desconeguda) rep l'estimació sencera el dia del venciment.
  - Una setmana amb 0 disponible i feina compromesa és `over` (tot és de més).
  - Detall del dia: blocs i estimacions agrupats per tasca; el que qui mira no veu surt en una sola línia sense nom.

### OR-3 — Configuració

- **Goal:** posar jornades, festius i absències des de la UI.
- **Scope:** Configuració → Temps (jornada de l'empresa, festius, importar CSV); preferències (la meva jornada, quan no
  hi soc); admin per persona.
- **Deps:** OR-1.
- **Done means:** des de la UI es poden mantenir les dades de disponibilitat, cadascú les seves i l'admin les de tothom.
- **Checklist:** e2e (escriptori i 375 px), navegador; tipus.
- **Fet (2026-11-23).** Configuració → Temps (la secció pròpia de cadascú): «La meva jornada» (`WeeklySchedule.vue`),
  «Quan no hi soc» (`AbsenceList.vue`; la nota només surt al formulari de la mateixa persona), «Jornada de l'empresa»
  (editable només per l'admin) i «Festius de l'empresa» (`HolidayList.vue`, amb importació d'una llista enganxada).
  L'admin hi té un selector de persona per portar la jornada i les absències de qualsevol.

### OR-4 — La vista «Capacitat»

- **Goal:** veure la previsió a Planificació.
- **Scope:** vista `capacity`, selector de setmanes, taula, detall per dia, sense dades, estat sense jornada.
- **Deps:** OR-2.
- **Done means:** des de Planificació veig qui va sobrecarregat i qui té marge, i el detall d'una setmana.
- **Checklist:** e2e `e2e/capacity.spec.ts` (escriptori i 375 px); tipus.
- **Fet (2026-11-23).** «Capacitat» és un tercer botó del grup Setmana/Dia (`?view=capacity`, també al mòbil, on Setmana
  i Dia no hi són); amaga la barra de setmana, «Nou bloc», l'ajuda i la càrrega de l'equip. `CapacityView.vue`: selector
  de 4/6/8 setmanes (recordat), una cel·la-botó per persona i setmana amb l'estat en text i «compromeses / disponibles»,
  i el detall de la setmana a sota amb el focus al títol. Un dia sencer d'absència diu «No disponible».
  Seed: jornada de l'empresa 8 h de dilluns a divendres, la Mia 6 h els divendres, un festiu d'aquí a dues setmanes i
  dos dies d'absència de la Mia la setmana que ve.

### OR-5 — Avisos

- **Goal:** que la persona sàpiga que una setmana seva es desborda.
- **Scope:** `capacity_overload` al planificador, preferències, i18n.
- **Deps:** OR-2.
- **Done means:** quan una setmana d'una persona passa a sobrecarregada, la persona en rep un avís, una sola vegada.
- **Checklist:** proves del planificador; tipus.
- **Fet (2026-11-23).** `server/services/capacity/notices.ts`, cridat pel planificador cada 5 minuts: calcula les 6
  setmanes de tothom (amb la mirada d'un admin actiu: només en surten hores) i avisa cada persona d'una setmana seva
  `over`, una vegada per setmana (`capacity:<dilluns>`). Text: «Vas sobrecarregat la setmana del 30 de novembre: +5 h»;
  enllaça a la vista. A Configuració → Avisos, grup «Feina». Sense cap admin actiu, no avisa.

### OR-6 — Accessibilitat

- **Goal:** complir A19.
- **Scope:** vistes d'axe (Capacitat, detall, configuració, absències) a escriptori i 375 px, clar i fosc; recorregut
  només amb teclat.
- **Deps:** OR-3, OR-4.
- **Done means:** 0 violacions d'axe a les vistes noves i el recorregut es fa amb el teclat i el focus visible.
- **Checklist:** `e2e/a11y.spec.ts`, `e2e/capacity.spec.ts › keyboard only`.
- **Fet (2026-11-23).** 3 vistes noves d'axe (`capacity` com a admin i com a membre, `capacity-week`) i la de
  Configuració → Temps ja existent, × escriptori i 375 px × clar i fosc: 0 violacions. Correcció: el nom accessible de
  cada cel·la és el seu text visible amb la persona i la setmana davant (`label-content-name-mismatch`). Recorregut
  només amb teclat a `e2e/capacity.spec.ts › keyboard only`.

### OR-7 — Docs i verificació

- **Goal:** `docs/` al dia.
- **Scope:** product-spec, permissions, integrations, data-model, decisions, deployment, verification; e2e complet.
- **Deps:** OR-1–OR-6.
- **Done means:** els docs descriuen la previsió de capacitat tal com funciona i l'e2e complet passa.
- **Checklist:** `bun run test`, `bun run typecheck`, `bun run build && bun run test:e2e`, recompte de camins.
- **Fet (2026-11-23).** Docs al dia; 466/466, tipus nets, 246 camins. E2E complet: 596 en verd i 1 fallada intermitent
  aliena (`planning-create › drag or click…`), que passa en repetir-la.
- **Revisió de refactorització (2026-11-23)**, sense canvi de comportament:
  - `requireInternal` i `activePeople()` (`server/services/access/actor.ts`) substitueixen tres còpies idèntiques de
    «només interns» (propostes, converses, suggeriments de descripció) i tres de la consulta de persones actives
    (càrrega de la planificació, resum de venciments, previsió).
  - L'avís de sobrecàrrega escriu les hores amb `formatDuration`, com la resta de l'app («+5 h 00 min»).
- **Ronda del jutge (2026-11-23)**, 6 troballes corregides:
  1. `noDue` i `noEstimate` només compten tasques que qui mira veu (un recompte delatava feina personal d'altri).
  2. Crear una absència accepta `Idempotency-Key`: un reintent no la duplica.
  3. Les jornades tenen `version`: substituir la fila d'una data demana la seva versió (`409 stale` si algú l'ha
     canviada mentrestant). Migració 0040 regenerada (no publicada).
  4. La jornada es torna a mostrar amb dos decimals com a màxim (abans, 7,33 h tornava com 7.333… i el formulari no es
     podia desar).
  5. Jornada, absències i festius mostren l'error de lectura (i amaguen el formulari) en lloc de dir que no n'hi ha.
  6. La importació de festius rebutja dates inexistents (`2026-02-30`) amb el número de línia.
- **Revisió del PR (Greptile, 2026-11-23):** el formulari de jornada mostra les hores de la fila que substituiria (en
  triar una data que ja en té, les d'aquella fila amb la seva versió; si no, el que s'hi ha escrit); els formularis de
  jornada, absències i festius fan servir `v-submit` (un sol enviament alhora, camps bloquejats mentre s'envia).

