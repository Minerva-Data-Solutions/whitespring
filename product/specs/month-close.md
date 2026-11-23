# Tancament del mes — spec

## Version & scope

**v0.17.0** · brief [features/month-close.md](../features/month-close.md) · mapa [month-close](../plans/month-close/map.md).

**Dins:** R1–R10 del brief.

**Fora** (del [mapa](../plans/month-close/map.md), Out of scope):
- emetre factures, numeració, impostos, cobraments; l'API d'Akaunting;
- l'XLSX d'importació d'Akaunting i el PDF de resum;
- res al portal del client;
- bosses d'hores (punt 8 del backlog) i disparadors d'automatització pel tancament.

## Decisions locked

Tiquets:
- [01 El tancament del mes en eines comparables](../plans/month-close/decisions/01-el-tancament-del-mes-en-eines-comparables.md) ([asset](../plans/month-close/assets/01-el-tancament-del-mes-en-eines-comparables.md)): tothom agrupa per client; preu tancat com a acordat menys facturat; bloqueig per data i per entrada facturada; l'XLSX d'Akaunting obliga a numerar.
- [02 Què entra al tancament](../plans/month-close/decisions/02-que-entra-al-tancament.md): sessions facturables arrodonides a la tarifa del dia; preu tancat a mà; costos «repercutibles»; client × societat × moneda × mes.
- [03 Tancar i reobrir el període](../plans/month-close/decisions/03-tancar-i-reobrir-el-periode.md): bloqueja el que hi ha dins; permís financer; bloquegen sessions per revisar, temporitzador i falta de tarifa; agents proposen.
- [04 Facturat i exportació](../plans/month-close/decisions/04-facturat-i-exportacio.md): esborrany → tancat → enviat amb referència opcional; CSV i JSON; per projecte més detall; res al client.
- [05 La pantalla del tancament](../plans/month-close/decisions/05-la-pantalla-del-tancament.md): pestanya a Economia; candau sense imports; tres avisos; sense prototip.

Decisions de spec, INICIALS:
- **Mes** = `YYYY-MM` al fus de la instal·lació; una sessió és del mes de la seva data local d'inici (com a
  `hourly.ts › billableSessions`). Un cost, del mes del seu `incurred_on`.
- **Grup** = `(month, client_id, legal_entity_id, currency)`. Només hi entren projectes **amb client** (no personals).
  `legal_entity_id` nul és un grup vàlid («Sense societat»: instal·lacions d'una sola societat). Els projectes sense
  client amb alguna cosa facturable al mes surten en una llista d'avís «Sense client», sense tancament.
- **Esborrany calculat, tancat congelat.** Mentre és esborrany, el grup es calcula en llegir (no cal fila). Tancar desa
  una fila `month_closes` i les seves línies (`month_close_lines`) com a fotografia: els imports d'un tancament tancat o
  enviat no canvien encara que canviï una tarifa, un pressupost o un cost. Reobrir esborra les línies (l'auditoria en
  guarda els totals) i torna a esborrany.
- **Línies** (una per concepte i projecte): `hours` (segons facturats, tarifa, import; una per tarifa diferent dins el
  mes), `fixed` (import del mes i motiu), `cost` (un cost repercutible). El detall per tasca i sessió es calcula de les
  sessions bloquejades, que no poden canviar mentre és tancat.
- **Import del mes de preu tancat:** fila `month_close_fixed_amounts (project_id, month, amount, reason)`, editable
  mentre el grup és esborrany. «Ja enviat» = suma de les línies `fixed` del projecte en tancaments tancats o enviats
  d'altres mesos. «Pendent» = import acordat vigent − ja enviat (sense import acordat: desconegut, no 0). Un import més
  gran que el pendent es permet amb el motiu (avís, no error).
- **Bloqueig** (`409 period_locked`, amb `data.month`): un tancament tancat o enviat bloqueja, per als projectes del grup
  i el seu mes:
  - crear, editar o esborrar sessions (també `start`/`switch` del temporitzador, entrada manual, temps afegit de cop i
    les edicions alienes); aturar un temporitzador mai falla;
  - afegir, esborrar o canviar «repercutible» d'un cost del mes;
  - crear o canviar un preu per hora d'un projecte del grup el període del qual cobreixi el mes, i canviar l'increment
    de facturació d'aquest projecte;
  - canviar el client, la societat, la moneda o el tipus de contracte d'un projecte amb algun mes tancat;
  - canviar l'import del mes de preu tancat.

  Les tarifes de cost (internes) i les revisions de pressupost no queden bloquejades: no surten a la factura.
- **Bloquejos per tancar** (`409 close_blocked`, amb `data.blockers`): `needs_review` (sessions per revisar),
  `timer_running` (sessió oberta d'un projecte del grup que va començar dins el mes) i `unpriced` (sessions facturables
  sense tarifa). La vista prèvia en dona el detall (persona, tasca, comptadors) només a qui té permís financer.
- **Aprovació:** `approval: 'finance'` a tancar (`approvalIf: !preview`), marcar i desfer «enviat» i posar l'import del
  mes; reobrir és `personOnly`. Tot exigeix permís financer (`requireFinance`).
- **Avisos nous:** `month_close_due` (primer dia laborable del mes, dilluns a divendres, al planificador existent,
  idempotent per mes; a qui té permís financer: «Queden N tancaments d'octubre per tancar»; cap import) i
  `month_close_review` (en el mateix pas, a cada persona amb sessions per revisar del mes anterior en projectes amb
  client: «Tens N sessions d'octubre per revisar abans del tancament»). Les propostes ja avisen qui pot aprovar.
- **Auditoria:** `month_close.close`, `month_close.reopen` (amb motiu i totals de la fotografia), `month_close.sent`,
  `month_close.unsent`, `month_close.fixed_amount`; `direct_cost.rebillable`.
- **Sessions bloquejades a l'API:** les sessions porten `locked: boolean` (sense imports), perquè la UI pinti el candau
  per a tothom.

## User stories & flows

1. **Revisar el mes:** Economia → «Tancament», selector de mes (per defecte, l'anterior). Una fila per grup: client,
  societat, moneda, total (o «incomplet»), estat i què impedeix tancar. A sota, «Sense client» si n'hi ha.
2. **Obrir un grup:** detall amb tres blocs (hores per projecte i tarifa, preu tancat amb acordat / ja enviat /
  pendent i un camp «Aquest mes» amb motiu, costos repercutibles) i el total. Si res impedeix tancar, una alerta amb el
  motiu i enllaços a les sessions.
3. **Tancar:** «Tanca el mes per a Acme» demana la vista prèvia al servidor i, sense bloquejos, tanca. El grup passa a
  «Tancat»; «Exporta CSV» (conceptes i detall) i «Marca com a enviat» (referència i data opcionals).
4. **Reobrir:** «Reobre» demana un motiu; torna a esborrany i les sessions es poden tornar a editar.
5. **Membre sense permís financer:** a Temps o a la fitxa d'una tasca, una sessió d'un mes tancat té un candau i
  «Període tancat»; editar-la respon `period_locked` i la UI diu «Aquest període és tancat. Demana a qui porta
  l'economia que el reobri.».
6. **Costos:** a l'economia del projecte, cada cost directe té la casella «Repercutible al client».
7. **Agent:** `GET` del mes i del grup, `POST …/close` amb `preview: true`; sense `preview` rep `403 approval_required`
  i ho proposa.

## Architecture touchpoints

- **Servei:** `server/services/month-close.ts`: `listMonth`, `groupDetail`, `closeGroup`, `reopenClose`, `markSent`,
  `unmarkSent`, `setFixedAmount`, i `assertUnlocked(tx, { projectId, month | instant })`, que criden `time.ts`,
  `time-placement.ts`, `hourly.ts`, `rates.ts` (costos) i `projects.ts`. Reaprofita `billableSessions`, `accrueSession`
  i `requireFinance`.
- **Contracte:** rutes noves a `routes.ts` (grup `Finance`), `R.MonthClose*` a `responses.ts`, errors a
  `i18n/locales/ca.json`.
- **Planificador:** un pas més a `server/plugins/scheduler.ts` (idempotent per mes).
- **UI:** pestanya «Tancament» a `app/pages/finance.vue` (o component `MonthClose*.vue`), casella a la llista de costos,
  candau a les llistes de sessions.
- **Proves:** `tests/month-close.test.ts` (càlcul, grups, bloquejos, bloqueig per ruta, concurrència), `proposals.test`,
  `contracts.test`; e2e `e2e/month-close.spec.ts` i vistes d'axe.

## API

Totes `auth: 'any'`, grup `Finance`, permís financer (`403 forbidden` sense).

- `GET /api/v1/month-closes?month=YYYY-MM` → `{ month, groups: [{ key, client, legalEntity, currency, status, id?,
  total: string | null, incomplete, blockers: { needsReview, timerRunning, unpriced } }], withoutClient: [{ project,
  billableSeconds, rebillableCosts }] }`.
- `GET /api/v1/month-closes/group?month&clientId&legalEntityId&currency` → `MonthCloseGroup`: `{ key, status, id?,
  version?, lines: { hours: [...], fixed: [{ project, agreed, sent, pending, amount, reason }], costs: [...] }, total,
  blockers: [{ code, userId?, name?, taskId?, taskTitle?, count }], closedAt?, closedBy?, sentAt?, externalRef?,
  externalDate? }`.
- `PUT /api/v1/month-closes/fixed-amounts` `{ month, projectId, amount: string | null, reason? }` → l'entrada
  (`approval: 'finance'`, `Idempotency-Key`). Errors `400 not_fixed_price`, `409 period_locked`.
- `POST /api/v1/month-closes/close` `{ month, clientId, legalEntityId, currency, preview? }` → `MonthCloseGroup`
  (`approval: 'finance'` si no és `preview`, `Idempotency-Key`). Errors `409 close_blocked`, `409 already_closed`,
  `400 empty_group`.
- `POST /api/v1/month-closes/{id}/reopen` `{ version, reason }` (`personOnly`). Errors `409 stale`, `400 reason_required`.
- `POST /api/v1/month-closes/{id}/sent` `{ version, externalRef?, externalDate? }` i
  `DELETE /api/v1/month-closes/{id}/sent` `{ version }` (`approval: 'finance'`).
- `GET /api/v1/exports/month-closes/{id}/lines.csv` i `…/detail.csv` (`text/csv`, només tancats o enviats). Fórmules
  neutralitzades com a les altres exportacions.
- `PATCH /api/v1/projects/{id}/direct-costs/{costId}` `{ rebillable }`; `POST …/direct-costs` accepta `rebillable`.
- Sessions (`GET /time-entries`, fitxa de tasca): camp nou `locked`.
- Errors de bloqueig a totes les rutes d'escriptura afectades: `409 period_locked`.

## Schema

Migració nova, no destructiva:
- `direct_costs.rebillable boolean not null default false`;
- `month_closes`: `id`, `month char(7)`, `client_id` (FK), `legal_entity_id` (FK, nul·lable), `currency char(3)`,
  `status` (`closed` | `sent`), `closed_at`, `closed_by`, `sent_at`, `sent_by`, `external_ref`, `external_date`,
  `version`, timestamps; índex únic sobre `(month, client_id, coalesce(legal_entity_id, …), currency)`;
- `month_close_lines`: `close_id` (FK cascade), `project_id`, `kind` (`hours` | `fixed` | `cost`), `description`,
  `billed_seconds`, `unit_amount`, `amount numeric(14,2)`, `source_id` (cost o tarifa), `position`;
- `month_close_fixed_amounts`: `project_id`, `month`, `amount numeric(14,2)`, `reason`, `updated_by`, timestamps;
  únic `(project_id, month)`.

Reobrir esborra la fila de `month_closes` (i les línies en cascada); l'auditoria en conserva els totals.

## Behaviors

Per ordre de risc:
1. **Imports només amb permís financer:** cap ruta, avís, exportació ni camp de sessió revela imports a qui no en té;
   res al portal.
2. **Un tancament tancat no canvia:** la fotografia es manté encara que canviïn tarifes, pressupostos o costos; i cap
   via (UI, API, agent, proposta aprovada, temps afegit de cop, importador) toca les dades bloquejades.
3. **Càlcul exacte:** decimals exactes; arrodoniment per sessió a l'increment; tarifa del dia; sense tarifa → incomplet
   i bloqueja; sense import acordat → pendent desconegut.
4. **Concurrència:** dues ordres de tancar alhora → un tancament; tancar mentre algú edita una sessió del grup → o
   l'edició entra abans i es compta, o falla amb `period_locked`; `Idempotency-Key` a les ordres.
5. **Bloquejos per tancar** comprovats dins la transacció.
6. **Reobrir** només persones, amb motiu, auditat; deixa editar de nou.
7. **Accessibilitat:** taula amb capçaleres, estats en text (no només color), alertes amb el motiu, diàlegs amb focus
   inicial, Esc i retorn del focus.

## Build tickets

### OR-1 — Esquema, càlcul i lectura

- **Goal:** veure per API què s'hauria de facturar d'un mes.
- **Scope:** migració (`direct_costs.rebillable`, `month_closes`, `month_close_lines`, `month_close_fixed_amounts`);
  `listMonth` i `groupDetail` (grups, línies d'hores per tarifa, preu tancat amb acordat / enviat / pendent, costos
  repercutibles, «Sense client», bloquejos); `PUT /month-closes/fixed-amounts`; `rebillable` als costos (`POST` i
  `PATCH`); contractes, respostes, errors i i18n.
- **Deps:** cap.
- **Done means:** per API, amb permís financer, puc llegir els grups d'un mes amb els imports i el que impedeix tancar-los,
  i posar l'import del mes d'un projecte de preu tancat; sense permís, `403`.
- **Checklist:** `tests/month-close.test.ts` (data local, arrodoniment, canvi de tarifa dins el mes, sense tarifa,
  no facturables fora, costos repercutibles, grups per societat i moneda, sense client, àrea personal fora, permís
  financer); `proposals.test`; `contracts.test`; tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - Servei `server/services/month-close.ts`: carrega el mes un sol cop (`loadMonth`) i en calcula els esborranys amb
    funcions pures (`draftGroups`, `frozenGroup`); `computeMonth` és el que faran servir tancar, exportar i avisar.
  - Línies d'hores: una per projecte i preu; l'import és la suma de l'import de cada sessió (arrodonida al cèntim,
    com a l'economia), no hores × preu.
  - Un projecte de preu tancat surt al mes si té import del mes, si s'hi ha treballat aquell mes o si és actiu o en
    pausa amb pendent > 0. Sense import acordat, el pendent és desconegut.
  - Projectes d'empresa amb el client del grup que qui mira no veu: bloqueig `hidden_projects` amb el recompte, mai
    el nom (un tancament no pot deixar fora feina que no es veu).
  - L'import del mes demana motiu (`reason_required`), és només de projectes de preu tancat amb client
    (`not_fixed_price`, `no_client`) i respon `overPending` quan supera el pendent.
  - Migració `0038_month_close.sql`: `direct_costs.rebillable` i les tres taules; el grup és únic amb
    `NULLS NOT DISTINCT` (sense societat també compta).

### OR-2 — Tancar, reobrir, enviat i bloqueig

- **Goal:** que un mes tancat no canviï.
- **Scope:** `closeGroup` (vista prèvia, bloquejos, fotografia, auditoria), `reopenClose`, `markSent` / `unmarkSent`;
  `assertUnlocked` a sessions (manual, temporitzador, temps afegit de cop, edicions alienes, importador), costos, preus
  per hora, increment i camps del projecte; `locked` a les sessions; `409 period_locked` i `close_blocked`.
- **Deps:** OR-1.
- **Done means:** per API puc tancar, reobrir i marcar enviat un tancament, i cap ruta deixa tocar el que hi ha dins
  mentre és tancat; un agent només ho pot proposar.
- **Checklist:** proves de cada ruta bloquejada, fotografia estable després de canviar una tarifa, concurrència
  (tancar contra editar, dos tancaments), idempotència, reobrir sense motiu, agents i propostes; tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - El bloqueig viu a `server/services/month-lock.ts` (sense dependències de serveis, per evitar cicles): el grup d'un
    projecte es llegeix en el moment (client, societat, moneda, àrea d'empresa), i tancar i escriure prenen el mateix
    bloqueig consultiu per grup i mes. Així una edició o entra abans del tancament (i es compta) o falla després.
  - Queden bloquejats: sessions (manual, temporitzador en engegar o canviar, temps afegit de cop, editar, moure-la
    d'on és i cap a on va, esborrar), tots els costos del mes (no només els repercutibles), els períodes de preu que
    toquen un mes tancat del grup, el tipus de contracte i l'increment d'un projecte amb línies tancades, i canviar-ne
    el client, la societat o la moneda, o portar-lo a una àrea personal. Aturar un temporitzador mai falla.
  - Tancar sense res (ni hores, ni import del mes, ni costos) respon `400 empty_group`; un tancament enviat s'ha de
    desfer abans de reobrir-lo (`409 close_sent`); desfer «enviat» esborra la referència (queda a l'auditoria).
  - Les sessions porten `locked` (calculat en SQL amb el fus de la instal·lació).
  - `tests/proposals.test.ts`: les rutes `personOnly` no necessiten proposta (cap agent no hi arriba).

### OR-3 — Exportació

- **Goal:** treure el tancament per fer la factura a Akaunting.
- **Scope:** `lines.csv` (una línia per concepte i projecte) i `detail.csv` (per tasca i sessió), només tancats o
  enviats; columnes documentades; fórmules neutralitzades.
- **Deps:** OR-2.
- **Done means:** d'un tancament tancat puc descarregar els dos CSV i els totals coincideixen amb el JSON.
- **Checklist:** proves de columnes, totals, neutralització i permís; tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - `lines.csv`: `month, client, legal_entity, currency, project, kind, description, sessions, billed_hours,
    hourly_amount_net, amount_net` (hores amb dos decimals; la descripció del preu tancat és el motiu).
  - `detail.csv`: una fila per sessió facturable dels projectes per hores del tancament, amb el seu arrodoniment, el
    preu i l'import; la suma dona les línies d'hores.
  - Només de tancaments tancats o enviats (un esborrany no té id: 404). Una línia d'un projecte que qui exporta no veu
    porta l'import però no el nom (ni la tasca ni la persona al detall).

### OR-4 — La pestanya «Tancament»

- **Goal:** fer tot el recorregut des de la UI.
- **Scope:** pestanya a Economia (selector de mes, taula de grups, «Sense client»); detall del grup amb l'import del
  mes de preu tancat; diàlegs de tancar (vista prèvia, bloquejos), reobrir (motiu) i enviat (referència i data);
  exportacions; casella «Repercutible al client»; candau i «Període tancat» a les sessions; missatge de `period_locked`.
- **Deps:** OR-2, OR-3.
- **Done means:** des de la UI puc revisar un mes, tancar-lo, exportar-lo, marcar-lo enviat i reobrir-lo, i qui no té
  permís financer veu les seves sessions tancades sense imports.
- **Checklist:** e2e `e2e/month-close.spec.ts` (escriptori i 375 px), navegador, tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - Economia té dues pestanyes, «Resum» i «Tancament» (`?tab=close`, recordada); el mes per defecte és l'anterior
    (`?month=`). `MonthClose.vue` (llista) i `MonthCloseGroup.vue` (detall a sota de la taula, amb el focus al títol
    quan s'obre i després de cada canvi d'estat, perquè el botó premut desapareix).
  - El servidor diu si un grup es pot tancar (`canClose`: esborrany amb alguna cosa per facturar i sense bloquejos);
    la UI no ho dedueix.
  - «Tanca el mes» demana primer la vista prèvia al servidor i, si no hi ha bloquejos, confirma amb el total.
    «Reobre» demana el motiu al mateix diàleg de confirmació. «Marca com a enviat» té un diàleg propi.
  - Temps: les sessions d'un mes tancat porten el candau i «Període tancat» (amb l'explicació per a lectors de
    pantalla) i no ofereixen editar ni esborrar.
  - Costos directes: casella «Repercutible al client» a cada cost i en afegir-ne un.
  - Vista prèvia amb el seed de l'e2e (`month-close-dev` a `.claude/launch.json`): «Beta Serveis» amb un esborrany i
    «Gamma Fictícia» ja tancada el mes anterior.

### OR-5 — Avisos

- **Goal:** que el mes no es quedi sense tancar.
- **Scope:** `month_close_due` i `month_close_review` al planificador (primer dia laborable, idempotent per mes),
  preferències d'avís, i18n.
- **Deps:** OR-1.
- **Done means:** el primer dia laborable del mes arriben, una sola vegada, l'avís dels tancaments pendents a qui té
  permís financer i el de sessions per revisar a cada persona afectada.
- **Checklist:** proves del planificador (dia laborable, idempotència, sense imports, només persones afectades); tipus.
- **Fet (2026-11-23).** `server/services/month-close-notices.ts`, cridat pel planificador cada 5 minuts: des de les
  08:00 del primer dia laborable (dilluns a divendres, sense calendari de festius) i fins a final de mes, una sola
  vegada per mes (clau de duplicat). «Queden tancaments per fer: octubre del 2026 (N)» compta, amb la visibilitat de
  cada persona amb permís financer, els esborranys amb alguna cosa per facturar o amb bloquejos; «Revisa les teves
  sessions…» va a cada persona amb sessions per revisar en projectes amb client. Cap import. Tots dos tipus són a
  Configuració → Avisos (grup «Feina»).

### OR-6 — Accessibilitat

- **Goal:** complir A19.
- **Scope:** vistes d'axe (pestanya amb grups, detall, bloquejat, diàlegs de tancar, reobrir i enviat) a escriptori i
  375 px, clar i fosc; recorregut només amb teclat.
- **Deps:** OR-4.
- **Done means:** 0 violacions d'axe a les vistes noves i tot el recorregut es fa amb el teclat i el focus visible.
- **Checklist:** `e2e/a11y.spec.ts`, `e2e/month-close.spec.ts › keyboard only`.
- **Fet (2026-11-23).** 5 vistes noves d'axe (`month-close`, `-draft`, `-confirm`, `-closed`, `-sent`) × escriptori i
  375 px × clar i fosc: 0 violacions. Recorregut només amb teclat a `e2e/month-close.spec.ts › keyboard only`
  (escriptori i 375 px). Correccions trobades: la taula d'hores, que es desplaça al mòbil, és focusable
  (`scrollable-region-focusable`); el botó de confirmar es diu «Tanca el mes» (abans «Tanca», igual que el botó del
  fons del diàleg); «Tanca el mes» ja no es desactiva mentre pregunta, perquè el focus hi pugui tornar amb Esc.

### OR-7 — Docs i verificació

- **Goal:** `docs/` al dia.
- **Scope:** product-spec (Economia), permissions, integrations (rutes noves), data-model, decisions, deployment
  («Upgrading to v0.17.0»: migració nova), verification (secció v0.17.0; A19, A20 i els criteris econòmics); e2e complet
  de la versió.
- **Deps:** OR-1–OR-6.
- **Done means:** els docs descriuen el tancament del mes tal com funciona i l'e2e complet passa.
- **Checklist:** `bun run test`, `bun run typecheck`, `bun run build && bun run test:e2e`, recompte de camins de
  l'OpenAPI.
- **Fet (2026-11-23).** Docs al dia (product-spec, permissions, integrations, data-model, decisions, deployment,
  verification amb A04, A07, A11, A17, A19 i A20). 445/445, tipus nets, 235 camins. E2E complet: 562 en verd i 1 fallada
  pròpia (text ocult repetit a la casella «Repercutible»), corregida i tornada a passar.
- **Revisió de refactorització (2026-11-23)**, sense canvi de comportament:
  - `accrueSession` (`hourly.ts`) torna també el preu que ha fet servir: el càlcul del mes i el detall CSV ja no el
    tornen a buscar.
  - `addMonths` a `shared/utils/tz.ts` substitueix quatre còpies de l'aritmètica de mesos (servei, avisos, pantalla i
    seed); `monthBounds` dona el primer dia del mes següent en lloc de l'últim d'aquest.
  - `month-lock.ts`: una sola condició de grup (`ofGroup`) i les dates locals amb `toZoned`.
  - L'import del mes fa servir `projectGroup` i `assertMonthsOpen` en lloc d'una consulta pròpia; un sol esquelet de
    grup (`emptyGroup`) per a l'esborrany, el tancat i el reobert buit; un sol esquema `Month` als contractes.
- **Ronda del jutge (2026-11-23)**, 9 troballes corregides:
  1. D'un mes tancat, un projecte que qui llegeix no veu porta l'import però cap text: ni nom, ni motiu, ni descripció
     del cost (tampoc al CSV).
  2. Tancar pren el bloqueig del grup i el del mes; els canvis de preu, de facturació i de grup prenen el del grup.
     Abans només consultaven i podien entrar just després de tancar.
  3. Moure un projecte entre una àrea personal i una d'empresa (en tots dos sentits) comprova el grup d'origen i el de
     destí.
  4. Un projecte no pot sortir d'un mes tancat del seu grup si hi té sessions, costos o import del mes, encara que no
     hi tingui cap línia.
  5. El tancament desa els instants que cobria i el fus (`starts_at`, `ends_at`, `timezone`): canviar després el fus
     de la instal·lació no mou cap sessió dins o fora d'un mes tancat, ni canvia el CSV de detall.
  6. Una escriptura de sessions pren tots els bloquejos de mes alhora i en un ordre global (moure sessions creuades
     entre dos grups ja no pot fer un interbloqueig).
  7. Qualsevol sessió del mes (també una de no facturable per revisar) fa que el projecte compti per als bloquejos.
  8. `period_locked` consta als errors de totes les rutes que el poden respondre (OpenAPI i MCP).
  9. Tancar el detall torna el focus al «Revisa» de la seva fila.

