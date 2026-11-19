# Afegir temps fet repartit per dies — spec

## Version & scope

**v0.14.0** · brief [features/task-hours-by-day.md](../features/task-hours-by-day.md) · mapa [task-hours-by-day](../plans/task-hours-by-day/map.md).

**Dins:** R1–R6 del brief.

**Fora** (del [mapa](../plans/task-hours-by-day/map.md), Out of scope):
- planificar hores per dia (el primer enfocament, invalidat);
- corregir una sessió que es va quedar oberta (ja té el seu camí);
- data de bloqueig per a períodes tancats (FUTUR).

## Decisions locked

Tiquets:
- [05 Registre de temps oblidat en eines comparables](../plans/task-hours-by-day/decisions/05-registre-de-temps-oblidat-en-eines-comparables.md) ([asset](../plans/task-hours-by-day/assets/05-registre-de-temps-oblidat-en-eines-comparables.md)): cap eina reparteix un total entre dies; les de sessions donen hora a una durada amb un forat o una hora d'inici de jornada; cap documenta vista prèvia ni tot o res.
- [06 Flux d'afegir temps repartit](../plans/task-hours-by-day/decisions/06-flux-d-afegir-temps-repartit.md): fitxa de tasca i Temps; total opcional i files; manen les files; s'obre amb avui.
- [07 Hora d'inici per defecte i forats](../plans/task-hours-by-day/decisions/07-hora-d-inici-per-defecte-i-forats.md): final de l'última sessió o primer forat; dia buit a l'inici de jornada de la persona; error si no hi cap; avui fins a ara; mai travessant mitjanit.
- [08 Regles de desament](../plans/task-hours-by-day/decisions/08-regles-de-desament.md): vista prèvia i tot o res; per a altri com ara; sense límit enrere; `manual`.

Decisions de spec, INICIALS:
- **Una ruta en lot**, `POST /time-entries/batch`, amb `preview: true` per a la vista prèvia (no escriu res) i sense per desar. Desar torna a calcular les hores dins de la transacció, perquè el temps pot haver canviat des de la vista prèvia.
- **La col·locació la calcula el servidor**, amb una funció pura (`placeRows`) que rep les sessions del dia (les obertes compten fins ara), l'inici de jornada, la zona i l'hora actual, i que es prova a part.
- **Ordre de cerca de l'hora:** (1) al final de l'última sessió del dia; (2) avui, acabant ara; (3) el primer forat del dia a partir de l'inici de jornada. Les files del mateix dia s'encadenen en l'ordre en què s'han escrit. Una hora escrita a mà es respecta i, si se solapa o és futura, la fila falla.
- **Inici de jornada:** `instance_settings.workday_start` (`HH:MM`, per defecte `09:00`) i `user.workday_start` (opcional). Migració 0037.
- **Repartir el total** és una ajuda del formulari: per igual en trams de 15 minuts, la resta a la primera fila, amb un botó «Reparteix». La durada s'escriu lliure (`2h`, `2:30`, `1.5`, `90m`), amb un analitzador a `shared/utils`.

## User stories & flows

1. **Fitxa de tasca → «Afegeix temps fet»:**
   - S'obre un diàleg amb la tasca triada, un camp «Total (opcional)» i una fila amb avui (dia, durada, hora buida).
   - «Afegeix un dia» afegeix una fila amb el dia laborable anterior a l'últim. Cada fila es pot treure.
   - Amb un total, «Reparteix» omple les durades de les files.
   - Si les files no sumen el total, el diàleg ho diu en text («les files sumen 8 h, el total era 6 h»).
   - «Revisa» (o qualsevol canvi, amb un petit retard) demana la vista prèvia: cada fila mostra «10:00–12:00» o el seu error.
   - «Desa» (Ctrl/⌘+Retorn) desa totes les files o cap. Després, avís «S'han afegit 3 sessions (7 h)» i les hores de la fitxa es refresquen.
2. **Temps → «Afegeix temps fet»:** el mateix diàleg, amb un selector de tasca al principi. Qui té permís pot triar una altra persona, i aleshores el motiu és obligatori.
3. **Configuració:** l'admin canvia l'hora d'inici de jornada de la instal·lació; cada persona pot posar-ne una de pròpia (o deixar la de la instal·lació).
4. **API i agents:** `POST /time-entries/batch` amb `preview: true`, després sense, amb `Idempotency-Key`.

## Architecture touchpoints

- **`server/services/time.ts`** (o `time-batch.ts`): `addWorkedTime(actor, input, now)`; reaprofita `assertInterval`, `requireVisibleTask`, `assertTaskForPerson`, `requireInternalUser` i l'auditoria de l'entrada manual.
- **`server/services/time-placement.ts`:** `placeRows(rows, busyByDay, workdayStart, tz, now)`, pura.
- **Contractes:** `addWorkedTime` al tag `Time` (grup MCP per defecte), resposta `R.WorkedTimeBatch`. `settings` i `me` amb `workdayStart`.
- **Esquema:** `instance_settings.workday_start`, `user.workday_start`; migració 0037.
- **UI:** `app/components/AddWorkedTime.vue` (diàleg, files, total, vista prèvia, errors), a `TaskSheet.vue` i `app/pages/time.vue`; camp d'inici de jornada a Configuració (instal·lació i persona).
- **`shared/utils/duration.ts`:** analitzar i formatar durades, repartir un total en trams de 15 minuts.

## API

- `POST /time-entries/batch`
  - Cos: `{ taskId, userId?, reason?, note?, billable?, preview?: boolean, rows: [{ date: 'YYYY-MM-DD', minutes: int > 0, startTime?: 'HH:MM' }] }`, d'1 a 31 files, `minutes` fins a 1.440.
  - Resposta (vista prèvia o desat): `{ preview, totalMinutes, rows: [{ index, date, minutes, startedAt, endedAt, error: { code, largestGapMinutes? } | null }], entries?: TimeEntry[] }`.
  - Desar amb alguna fila amb error respon 409 `batch_rejected` amb les files a `data.rows`; no s'escriu res.
  - Codis per fila: `no_gap` (amb el forat més gran), `crosses_midnight`, `future_interval`, `overlap`, `invalid_interval`.
  - Errors de la petició: `forbidden` (altri sense permís, agent), `reason_required`, 404 per una tasca invisible, `too_many_rows`.
  - `Idempotency-Key`: la mateixa clau torna el mateix resultat sense duplicar.
- `GET`/`PATCH /settings`: `workdayStart`. `GET /me` i `PATCH /me/preferences` (`personOnly`): `workdayStart` propi o `null`.

## Schema

- `instance_settings.workday_start text not null default '09:00'` (check `HH:MM`).
- `user.workday_start text null` (check `HH:MM`).
- Migració 0037, no destructiva. Les sessions no canvien: `source = 'manual'`.

## Behaviors

Per ordre de risc:
1. **Sense solapaments ni temps futur:** cap sessió nova se solapa amb una altra de la persona (tampoc amb una d'oberta) ni acaba després d'ara; si el temps ha canviat entre la vista prèvia i desar, desar torna a calcular i, si ja no hi cap, respon `batch_rejected` sense escriure res. Dues peticions alhora no poden crear solapaments (restricció de BD).
2. **Tot o res i idempotent:** una sola transacció; la mateixa `Idempotency-Key` no duplica.
3. **Permisos:** per a una altra persona cal el permís d'editar temps d'altri i un motiu, i queda a l'auditoria (un esdeveniment per lot); un agent rep 403; una tasca que no es veu, 404; un usuari de client, 403.
4. **Hora per defecte:** final de l'última sessió; avui acabant ara; primer forat des de l'inici de jornada; dia buit a l'inici de jornada de la persona o de la instal·lació; files del mateix dia encadenades; mai travessant mitjanit; una hora escrita a mà es respecta.
5. **Dies i zona:** les dates són dies civils a la zona de la instal·lació, també amb canvis d'hora (23 i 25 hores).
6. **Desconegut ≠ zero:** les hores de la tasca s'actualitzen; sense estimació, no hi ha percentatge.
7. **Accessibilitat:** diàleg que atrapa el focus i el torna; ordre de Tab dia → durada → hora; errors per fila amb text, associats al camp (`aria-describedby`) i anunciats; res depèn d'arrossegar; objectius de 24 px.

## Build tickets

### OR-1 — Inici de jornada

- **Goal:** que hi hagi una hora d'inici de jornada per proposar hores.
- **Scope:**
  - migració 0037 (`instance_settings.workday_start`, `user.workday_start`);
  - `workdayStart` a `GET`/`PATCH /settings` i a `GET /me`; `PATCH /me/preferences` (`personOnly`);
  - el camp a Configuració (instal·lació, admin) i a la configuració pròpia de la persona.
- **Deps:** cap.
- **Done means:** l'admin canvia l'inici de jornada de la instal·lació, una persona en posa un de propi o torna al de la instal·lació, i l'API ho reflecteix.
- **Checklist:**
  - format `HH:MM` validat (400);
  - només l'admin canvia el de la instal·lació;
  - un agent no té preferències (403);
  - `contracts.test`.
- **Fet (2026-11-19).** Decisions de construcció, INICIALS:
  - Migració 0037: `instance_settings.workday_start` (`09:00`) i `user.workday_start` (nul·la), amb una restricció
    `HH:MM` a la BD a totes dues. Cap dada existent no canvia.
  - El contracte valida `HH:MM` (`clockTime`) a `PATCH /settings` i a `PATCH /me/preferences`.
  - `PATCH /me/preferences` (`updateMyPreferences`, `personOnly`) torna el `Me`; `GET /me` passa per un servei nou,
    `getMe`, i porta `workdayStart` (el propi o `null`). Ara `contracts.test` també comprova la forma de `/me`.
  - Configuració: el camp «Inici de la jornada» és a General → Regió (admin). Una secció pròpia nova, «Temps», té
    «Inici de la meva jornada» amb dues opcions: «El de l'empresa (09:00)» o «Un de propi».
  - Proves: `tests/workday-start.test.ts` (per defecte i només l'admin, propi i tornar al de l'empresa, agent 403
    `agent_not_allowed`, client 403, format al contracte i a la BD) i `contracts.test.ts`. Navegador: tots dos camps
    desen, i a 375 px la secció no té scroll horitzontal. La secció `time` s'afegeix a la matriu d'axe i a la prova
    d'amplades de Configuració.

### OR-2 — Servei i API del lot

- **Goal:** col·locar i desar el temps oblidat al servidor, amb vista prèvia i tot o res.
- **Scope:**
  - `placeRows` (pura) i `addWorkedTime`;
  - `POST /time-entries/batch`, contracte, resposta i codis d'error amb català a `errors`;
  - `Idempotency-Key`, transacció, permisos per a altri i auditoria;
  - `shared/utils/duration.ts` (analitzar, formatar, repartir).
- **Deps:** OR-1.
- **Done means:** amb `preview` torno les sessions calculades i els errors per fila sense escriure res; sense, s'afegeixen totes les sessions o cap, sense solapaments, i un agent ho veu com a eina MCP.
- **Checklist:**
  - proves de `placeRows`: dia amb temps (final de l'última), forat, dia buit amb l'inici de la persona i de la instal·lació, avui acabant ara, sessió oberta, files encadenades, hora a mà, `no_gap`, `crosses_midnight`, canvi d'hora;
  - tot o res amb una fila dolenta; temps canviat entre vista prèvia i desar; dues peticions alhora;
  - altri amb i sense permís i motiu; agent 403; tasca invisible 404; client 403;
  - idempotència; `contracts.test`.
- **Fet (2026-11-19).** Decisions de construcció, INICIALS:
  - `placeRows` (`server/services/time-placement.ts`) és pura. Ordre de cerca d'una fila sense hora:
    - dia amb temps: al final de l'última sessió; avui, acabant ara; el primer forat a partir de l'inici de jornada;
    - dia buit: a l'inici de jornada; avui, acabant ara;
    - en tots dos casos, com a últim recurs, just abans de l'inici de jornada, acabant on acaba el forat anterior
      (mai a les 00:00 d'un dia buit).
  - Les sessions de la persona ocupen el seu temps encara que siguin de tasques que qui afegeix no veu: només se'n
    fan servir les hores. Una sessió oberta ocupa fins ara.
  - `addWorkedTime` (`server/services/time.ts`) torna a col·locar les files dins de la transacció en desar. Si una
    altra petició ha afegit temps entremig (restricció `EXCLUDE`), les torna a col·locar i respon `batch_rejected` amb
    les files noves, perquè la persona vegi les hores abans de desar-les. Mai no les mou en silenci.
  - Auditoria: cada sessió queda com a `time.create` amb `batch: true` (i el motiu, si és d'una altra persona), com
    l'entrada manual. No hi ha cap esdeveniment de lot a part.
  - La ruta és `addWorkedTime` al tag `Time` (grup MCP per defecte). Sense `personOnly`, com l'entrada manual: per a
    un mateix cal ser persona (`agent_not_allowed`), i un usuari de client rep 403.
  - Codis nous amb català a `errors`: `batch_rejected`, `no_gap` (amb `{gap}`) i `crosses_midnight`.
  - `shared/utils/duration.ts`: `parseDuration` (`2h`, `2:30`, `1.5`, `1,5`, `90m`, `1h 30m`; un número sol són
    hores) i `spreadMinutes` (la resta va a la primera fila).
  - Proves: `tests/time-batch.test.ts` (17: col·locació, durades i repartiment, vista prèvia sense escriure, tot o res,
    inici de jornada propi o de l'empresa, temps afegit entre vista prèvia i desar, temporitzador obert, idempotència,
    dues peticions alhora sense solapaments, altri amb permís i motiu i auditat, agent, client i tasca invisible) i
    `contracts.test.ts` (vista prèvia amb una fila que falla, i desar).
  - `tests/calendar-pull.test.ts › moving the event…` falla de tant en tant quan algun altre fitxer de proves s'executa
    abans (una feina `publish_block` encara pendent): a la suite sencera, 4 de 7 execucions. Ja passava abans
    d'aquest tiquet: a `HEAD`, amb un fitxer de proves buit al davant, 1 de 5. Aïllada passa sempre. No s'ha
    corregit aquí.

### OR-3 — Diàleg «Afegeix temps fet»

- **Goal:** registrar el temps oblidat des de la fitxa de tasca i des de Temps.
- **Scope:**
  - `AddWorkedTime.vue`: total opcional, files, «Afegeix un dia», «Reparteix», avís si no quadra, vista prèvia, errors per fila, desar;
  - a la fitxa de tasca (tasca triada) i a Temps (selector de tasca; persona i motiu amb permís);
  - refrescar les hores de la fitxa i la llista de Temps.
- **Deps:** OR-2.
- **Done means:** des de la fitxa afegeixo 3 h dilluns i 2 h dimarts, veig les hores proposades, deso i les sessions surten a Temps; una fila que no hi cap es veu abans de desar.
- **Checklist:**
  - el text de «no quadra»;
  - errors del servidor per fila;
  - 375 px sense scroll de pàgina;
  - teclat bàsic (Tab, Ctrl/⌘+Retorn, Esc).
- **Fet (2026-11-19).** Decisions de construcció, INICIALS:
  - `AddWorkedTime.vue` és un diàleg propi, enviat a `<body>`. Així no és dins de la fitxa (que també és un
    `<dialog>`), i Esc només el tanca a ell.
  - **Fitxa de tasca:** «Afegeix temps fet» és a la secció «Temps». En desar, la fitxa es torna a carregar, les hores
    s'actualitzen i la pàgina de sota també.
  - **Temps:** «Afegeix temps fet» va al costat d'«Afegeix una sessió», amb un selector de tasca. Si s'està mirant una
    altra persona (amb permís), és el seu temps, amb «Temps de X.» i el motiu obligatori.
  - **Files:**
    - cada fila té el dia, la durada i l'inici opcional;
    - «Afegeix un dia» afegeix el dia laborable anterior a l'últim i hi porta el focus;
    - cada fila es pot treure (menys l'única), amb un nom que diu quin dia;
    - «Reparteix» posa les durades en format `H:MM`.
  - **Vista prèvia:**
    - es demana sola 350 ms després de l'últim canvi, quan totes les files tenen dia i durada; una resposta antiga mai
      sobreescriu una de nova;
    - sota cada fila surt «Anirà de 10:00 a 12:00.» o el motiu en vermell, amb una icona, lligat als camps
      (`aria-describedby`, `aria-invalid`);
    - una regió `status` diu «Calculant…», «Les 3 files estan a punt.» o «Una fila no hi cap».
  - **Desar** («Afegeix 6 h») només s'activa quan totes les files hi caben. També es desa amb Ctrl/⌘+Retorn, i cada
    obertura porta la seva `Idempotency-Key`. Si el servidor respon `batch_rejected`, les files mostren la col·locació
    nova i la clau es renova.
  - Si el total no quadra, un avís amb icona ho diu en text («Les files sumen 2 h i el total era 5 h. Es desarà el que
    diuen les files.»).
  - Comprovat al navegador:
    - **Temps a escriptori:** total 6 h, dos dies afegits, «Reparteix» → 2 h per fila. Avui acaba ara, ahir comença a
      l'inici de jornada i dimarts va just després de la sessió que ja hi havia. Desa i la setmana suma 6 h més.
    - **Fitxa a 375 px:** una fila a les 23:30 surt amb «Passaria de mitjanit» i el botó de desar no s'activa. L'avís de
      total s'hi veu i no hi ha scroll horitzontal. Esc tanca només el diàleg i el focus torna al botó. Ctrl+Retorn
      desa 1 h 30 min i la fitxa passa de 8 h 30 min a 10 h.

### OR-4 — Accessibilitat

- **Goal:** que el diàleg compleixi A19.
- **Scope:**
  - vistes noves a la matriu d'axe: el diàleg buit, amb files i vista prèvia, i amb errors; el camp d'inici de jornada;
  - recorregut amb teclat: obrir des de la fitxa, total, «Afegeix un dia», «Reparteix», corregir una fila amb error, desar, i el focus torna.
- **Deps:** OR-3.
- **Done means:** axe no troba cap violació a les vistes noves, i tot el recorregut es pot fer només amb el teclat, amb el focus visible.
- **Checklist:** `bun run build && bun run test:e2e` en verd.
- **Fet (2026-11-19).** Decisions de construcció, INICIALS:
  - Vistes noves a la matriu d'axe, a escriptori i a 375 px, en clar i en fosc:
    - `worked-empty`: el diàleg obert des de Temps;
    - `worked-preview`: des de la fitxa de tasca, amb un total, dos dies i «Reparteix», les dues files a punt;
    - `worked-errors`: des de Temps, amb una fila que travessa mitjanit i un total que no quadra.

    L'inici de jornada ja hi era des de l'OR-1 (`settings-time` i `settings-general`).
  - Recorregut amb teclat a `e2e/keyboard-worked-time.spec.ts` (projectes `keyboard-worked-time` i
    `keyboard-worked-time-mobile`, cadascun amb una tasca pròpia al seed i dies diferents, perquè la persona és la
    mateixa):
    - des de la fitxa, Tab fins a «Afegeix temps fet» i Retorn;
    - total, «Afegeix un dia» (el focus va a la durada nova), «Reparteix»;
    - una hora que travessa mitjanit: la fila ho diu (lligat al camp amb `aria-describedby`) i el botó de desar no
      s'activa; buidar-la ho arregla;
    - Ctrl/⌘+Retorn desa, el focus torna a «Afegeix temps fet» i la fitxa diu «3 h registrades»; Esc tanca la fitxa.

    El focus és visible a cada pas. Les dates i les hores s'omplen sobre el camp que té el focus, com a
    `keyboard-pipeline`, perquè l'ordre de les parts d'una data escrita a Chromium no segueix l'idioma de la pàgina.
  - Els camps de dia i d'inici tenen `id` (`worked-date-…`, `worked-start-…`).
  - `bun run test:e2e`: 513 en verd (5 omeses a propòsit per amplada), sense haver de corregir res d'accessibilitat.

### OR-5 — Docs i verificació

- **Goal:** que `docs/` ho reculli.
- **Scope:**
  - `product-spec`, `data-model` (0037), `permissions`, `integrations`, `decisions`, `verification` (A04, A07, A08, A09, A19);
  - `deployment.md`: «Upgrading to v0.14.0»;
  - el changelog;
  - una nota «Fet» a cada OR.
- **Deps:** OR-1 a OR-4.
- **Done means:** `docs/` descriu el comportament real de la v0.14.0 i la verificació cita proves que s'han executat.
- **Checklist:**
  - proves, tipus i e2e en verd;
  - el recompte de camins de l'OpenAPI coincideix amb el codi.
- **Fet (2026-11-19).**
  - `docs/product-spec.md` explica «Afegeix temps fet» i l'inici de jornada a la secció de temps. També s'han
    actualitzat `data-model.md` (0037), `permissions.md`, `integrations.md`, `decisions.md`, `deployment.md`
    («Upgrading to v0.14.0») i `verification.md` (v0.14.0, A04, A07, A08, A09 i A19).
  - L'OpenAPI té 226 camins (224 + `/me/preferences` + `/time-entries/batch`).
