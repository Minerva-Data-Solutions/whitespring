# Bosses d'hores — spec

## Version & scope

**v0.18.0** · brief [features/hour-bank.md](../features/hour-bank.md) · mapa [hour-bank](../plans/hour-bank/map.md).

**Dins:** R1–R9 del brief.

**Fora** (del [mapa](../plans/hour-bank/map.md), Out of scope): facturació i cobraments; bosses en unitats que no són
hores; una bossa compartida entre projectes; res al portal del client.

## Decisions locked

Tiquets:
- [01 Bosses d'hores en eines comparables](../plans/hour-bank/decisions/01-bosses-d-hores-en-eines-comparables.md) ([asset](../plans/hour-bank/assets/01-bosses-d-hores-en-eines-comparables.md)): al projecte; mes natural sense prorrateig; sobrants arrossegats o perduts; excés descomptat o facturat.
- [02 Què és una bossa](../plans/hour-bank/decisions/02-que-es-una-bossa.md): tipus de contracte del projecte; hores, quota, vigència, arrodoniment; condicions per mesos.
- [03 Sobrants i excés](../plans/hour-bank/decisions/03-sobrants-i-exces.md): sobrants un mes i primer; excés al preu per hora del projecte; consumeixen les facturables arrodonides.
- [04 La bossa al tancament del mes](../plans/hour-bank/decisions/04-la-bossa-al-tancament-del-mes.md): quota automàtica amb resum; excés com a hores; en ordre; sense prorrateig.
- [05 Consum, avisos i client](../plans/hour-bank/decisions/05-consum-avisos-i-client.md): fitxa, Economia, temporitzador; avisos al responsable; el client no en veu res.

Decisions de spec, INICIALS:
- **Tipus de contracte** `hour_bank` al costat de `fixed_price` i `hourly` (`projects.contract_type`; és un valor nou de
  l'enum a `/api/v1`, additiu). Es tria amb `PATCH /projects/{id}/billing`, com els altres, amb les mateixes regles de
  bloqueig (`period_locked` si el projecte té feina en un mes tancat). Només en àrees d'empresa (com `hourly`).
- **Arrodoniment** = `billing_increment_minutes` del projecte (ja existeix i ja queda bloquejat pels mesos tancats).
- **Preu de les hores de més** = `project_hourly_rates` del projecte (ja existeix). Una bossa sense preu vigent un dia
  amb excés: excés incomplet i bloqueig `unpriced` del tancament, com els projectes per hores.
- **Condicions:** taula `hour_bank_terms` (`project_id`, `valid_from` mes, `included_minutes`, `monthly_fee`,
  `reason`, autor). Les d'un mes M són la fila amb el `valid_from` més gran ≤ M. Vigència: des del `valid_from` més
  antic fins a `projects.hour_bank_end_month` (inclòs; nul = sense fi). Crear o canviar una fila amb `valid_from` en un
  mes tancat, o posar la fi abans d'un mes tancat, respon `period_locked`.
- **Saldo** (funció pura `bankLedger`), per a cada mes vigent M, en minuts facturats:
  `carried(M) = min(unused_included(M−1), included(M−1))` (només el mes següent; zero el primer mes);
  la feina de M gasta primer `carried`, després `included(M)`; `expired(M) = carried(M) − gastat de carried`;
  `unused_included(M) = included(M) − gastat de included`; `over(M) = feina − carried − included` si és positiu.
  Les hores de més del mes no es descompten del següent.
- **Excés valorat per sessió:** les sessions del mes s'ordenen per inici; les que fan passar el saldo (o la part que
  el passa) són «de més» i es valoren al preu del seu dia. Una sessió partida compta el tram de més.
- **Tancament del mes:** un projecte `hour_bank` vigent aporta al seu grup una línia nova `hour_bank` (la quota del mes,
  amb `bank` jsonb: incloses, arrossegades, gastades, caducades, de més, en segons) i, si n'hi ha, línies `hours` amb
  l'excés. Fora de la vigència, les sessions facturables del projecte es comporten com un projecte per hores.
  - **Ordre:** tancar M un grup amb una bossa vigent a M−1 demana que M−1 sigui tancat per a aquell grup
    (`409 previous_month_open`); reobrir M amb M+1 tancat respon `409 next_month_closed`.
  - Un mes tancat guarda el seu saldo a la línia: el mes següent n'arrossega el sobrant congelat.
  - CSV de detall: columna `hour_bank` (`included` | `carried` | `over`) a cada sessió d'una bossa.
- **Consum per a l'equip:** `GET /projects/{id}/hour-bank` torna les condicions i els mesos (el vigent i els 6
  anteriors) amb el saldo en segons; `monthlyFee` i els imports de l'excés, només amb permís financer. El temporitzador
  (`GET /timer`) porta `hourBank: { month, remainingSeconds }` del projecte de la sessió en marxa, o `null`.
- **Avisos:** `hour_bank_threshold` des del planificador (cada 5 minuts), al responsable del projecte, quan el gastat
  del mes arriba al 80 % o al 100 % de les hores disponibles (incloses + arrossegades), una vegada per llindar i mes
  (`dedupeKey`). Títol: «Suport Acme: 80 % d'octubre». Sense imports.
- **Auditoria:** `hour_bank.terms` (crear o canviar, amb el motiu), `hour_bank.end`.

## User stories & flows

1. **Configurar:** a la pestanya Economia del projecte, «Tipus de contracte» ofereix «Bossa d'hores». Triar-la obre el
   formulari de condicions: des de (mes), hores al mes, quota, motiu. Es poden afegir condicions noves des d'un mes i
   posar una fi.
2. **Consum:** a la fitxa, la targeta «Bossa d'hores» mostra el mes (incloses, arrossegades, gastades, queden; de més si
   n'hi ha) amb una barra i el text, i una llista plegable dels mesos anteriors; la quota i l'import de l'excés, només
   amb permís financer.
3. **Temporitzador:** en engegar-lo en una tasca d'un projecte amb bossa, la barra diu «Queden 3 h 30 min a la bossa
   d'aquest mes» (o «Bossa esgotada: 1 h 15 min de més»).
4. **Economia:** el resum mostra, per a cada projecte amb bossa, el consum del mes i la quota.
5. **Tancament:** la fila del client inclou la quota i l'excés; el detall mostra la línia de quota amb el resum d'hores.

## Architecture touchpoints

- **Servei:** `server/services/hour-bank.ts` (condicions, `bankLedger` pur, saldo per mesos, temporitzador) i
  `server/services/hour-bank-notices.ts`; el tancament (`month-close.ts`) hi delega per a les línies de bossa; el
  bloqueig (`month-lock.ts`) per a condicions i fi.
- **Contracte:** rutes noves a `routes.ts` (grup `Economics`), `R.HourBank*`; `BillingBody` i les respostes de projecte
  admeten `hour_bank`.
- **UI:** `HourBankCard.vue` (fitxa), formulari a `HourlyBilling.vue` o component propi a la pestanya Economia,
  `TimerBar.vue`, `finance.vue`.
- **Proves:** `tests/hour-bank.test.ts`, `month-close.test.ts` (línies i ordre), `contracts.test`, `proposals.test`;
  e2e `e2e/hour-bank.spec.ts` i vistes d'axe.

## API

- `GET /api/v1/projects/{id}/hour-bank` → `{ terms: [{ id, validFrom, includedMinutes, monthlyFee?, reason, createdAt }],
  endMonth, months: [{ month, includedSeconds, carriedSeconds, usedSeconds, expiredSeconds, overSeconds,
  remainingSeconds, closed, fee?, overAmount?, complete }] }` (404 si no és una bossa; imports només amb permís).
- `POST /api/v1/projects/{id}/hour-bank/terms` `{ validFrom, includedMinutes, monthlyFee, reason }` (`approval:
  'finance'`, `Idempotency-Key`): crea o substitueix les condicions des d'aquell mes. Errors `period_locked`,
  `not_hour_bank`, `reason_required`.
- `PATCH /api/v1/projects/{id}/hour-bank` `{ endMonth: string | null, version }` (`approval: 'finance'`).
- `PATCH /api/v1/projects/{id}/billing` accepta `contractType: 'hour_bank'`.
- `GET /api/v1/timer`: camp nou `hourBank`.
- Tancament: línies `hour_bank` al grup (`MonthCloseGroup.bank: [...]`), errors `previous_month_open`,
  `next_month_closed`.

## Schema

Migració nova, no destructiva: `hour_bank_terms`; `projects.hour_bank_end_month char(7)` nul·lable;
`month_close_lines.kind` admet `hour_bank` i una columna `bank jsonb` nul·lable. `contract_type` és text (sense
restricció de BD).

## Behaviors

Per ordre de risc:
1. **Un mes tancat no canvia:** ni condicions, ni fi, ni saldo arrossegat; tancar i reobrir en ordre.
2. **Saldo exacte:** sobrants només un mes i primer; caducats registrats; excés per sessió al preu del seu dia; sense
   preu, incomplet.
3. **Permisos:** hores per a qui veu el projecte; imports només amb permís financer; res al portal; avisos sense
   imports.
4. **Condicions per mesos:** canviar-les no toca els mesos anteriors; auditat; agents proposen.
5. **Accessibilitat:** barra amb text (no només color), formulari amb etiquetes, avís del temporitzador llegible.

## Build tickets

### OR-1 — Tipus de contracte i condicions

- **Goal:** configurar una bossa per API.
- **Scope:** migració; `hour_bank` a `contractType` (`setBilling`, esquemes); `hour_bank_terms` (crear/substituir des
  d'un mes, motiu, auditoria) i fi; bloqueig de mesos tancats; rutes `POST …/hour-bank/terms`, `PATCH …/hour-bank`;
  i18n d'errors.
- **Deps:** cap.
- **Done means:** per API puc fer d'un projecte una bossa, posar-hi condicions des d'un mes i una fi, i un mes tancat
  no es pot tocar; un agent només ho pot proposar.
- **Checklist:** `tests/hour-bank.test.ts` (condicions per mesos, vigència, personal no, bloqueig, permís financer,
  aprovació); `contracts.test`; `proposals.test`; tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - `CONTRACT_TYPES` (`server/database/schema/work.ts`) és l'única llista de tipus; els contractes i la UI la fan
    servir. Crear un projecte encara només admet `fixed_price` i `hourly`: es fa bossa amb
    `PATCH /projects/{id}/billing`, com canviar de tipus.
  - Una bossa pot tenir preus per hora (són els de les hores de més): `createHourlyRate` ja no és només dels
    projectes per hores.
  - `hour_bank_terms`: un mes ja existent es substitueix (auditat amb l'abans); unes condicions afecten des del seu mes
    fins a la fila següent, i aquell tram no pot tocar cap mes tancat. La fi (`projects.hour_bank_end_month`) no pot ser
    abans del primer mes ni deixar condicions al darrere (`before_start`, `terms_after_end`); els mesos que canvien de
    banda no poden ser tancats. Errors nous: `not_hour_bank`, `after_end`, `before_start`, `terms_after_end`.
  - Sense permís financer, les condicions es veuen sense la quota (lectura a l'OR-2).
  - Migració `0039_hour_bank.sql`: `hour_bank_terms`, `projects.hour_bank_end_month`, `month_close_lines.bank`.
  - `tests/calendar-pull.test.ts › moving the event…` falla una de cada dues o tres vegades també sense aquests canvis
    (vegeu la v0.17.0): no és d'aquesta feature.

### OR-2 — Saldo i consum

- **Goal:** saber quantes hores queden.
- **Scope:** `bankLedger` pur (arrossegar, ordre, caducar, excés per sessió), `GET /projects/{id}/hour-bank`, camp
  `hourBank` del temporitzador; projecció segons el permís financer.
- **Deps:** OR-1.
- **Done means:** per API veig el saldo de cada mes d'una bossa, exacte, i el temporitzador diu quantes en queden.
- **Checklist:** proves pures del llibre (casos de la decisió 03), arrodoniment, mitjanit, canvi de condicions, sense
  preu; projecció sense imports; tipus.
- **Fet (2026-11-23).** `bankMonth` (pur) calcula un mes; `bankLedger` encadena els mesos des del primer de la bossa
  fins al demanat: un mes tancat fa servir el saldo congelat de la seva línia de tancament i el mes següent n'arrossega
  el que hi quedava de les hores pròpies (`unusedIncluded`). `GET /projects/{id}/hour-bank` dona les condicions, la fi
  i els 7 darrers mesos (el més nou primer); la quota, l'import de l'excés i `complete`, només amb permís financer.
  `GET /timer` porta `hourBank` (`remainingSeconds`, `overSeconds`) amb les sessions tancades: el navegador hi resta la
  que corre.

### OR-3 — Al tancament del mes

- **Goal:** que la bossa entri sola al tancament.
- **Scope:** línia `hour_bank` amb el resum, excés com a `hours`; ordre en tancar i reobrir; saldo congelat; CSV de
  detall amb la columna `hour_bank`; bloquejos (`unpriced` per a l'excés).
- **Deps:** OR-2.
- **Done means:** el tancament d'un client amb una bossa porta la quota i l'excés correctes, i els mesos només es tanquen
  i es reobren en ordre.
- **Checklist:** `tests/month-close.test.ts` (quota sense feina, excés, arrossegat congelat, ordre, reobrir), CSV; tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - El càlcul del mes carrega el saldo de cada bossa vigent (`bankLedger`) i en fa una línia `bank` del grup (quota i
    saldo en segons) i línies `hours` amb l'excés agrupat pel preu del dia (sense `rateId`). Un excés sense preu és un
    bloqueig `unpriced`. Fora dels mesos de la bossa, el projecte es factura com un de per hores.
  - En tancar, la línia `hour_bank` guarda la quota a `amount` i el saldo a `bank` (jsonb); el mes següent n'arrossega
    les hores.
  - Ordre: tancar un mes amb una bossa que ja corria el mes anterior demana l'anterior tancat
    (`409 previous_month_open`); reobrir-lo amb el següent tancat respon `409 next_month_closed`.
  - `lines.csv`: una fila `hour_bank` amb la quota i el resum d'hores a la descripció. `detail.csv`: columna nova
    `hour_bank` (`bank`, `over`, `bank+over`) i, de les sessions de la bossa, només l'import de la part de més.
  - Les proves de l'OR-1 tanquen ara els mesos en ordre (agost, setembre, octubre): la quota sola ja es pot tancar.

### OR-4 — Pantalles

- **Goal:** fer-ho tot des de la UI.
- **Scope:** «Bossa d'hores» al tipus de contracte i formulari de condicions (pestanya Economia del projecte); targeta de
  consum a la fitxa; avís al temporitzador; consum al resum d'Economia; detall del tancament amb el resum de la bossa.
- **Deps:** OR-2, OR-3.
- **Done means:** des de la UI puc configurar una bossa, veure'n el consum a la fitxa, a Economia i al temporitzador, i
  la quota surt al tancament.
- **Checklist:** e2e `e2e/hour-bank.spec.ts` (escriptori i 375 px), navegador, tipus.
- **Fet (2026-11-23).** Decisions de construcció, INICIALS:
  - «Bossa d'hores» al selector de tipus de contracte (`HourlyBilling.vue`), amb arrodoniment i preus per hora (titulats
    «Preu per hora de les hores de més»). Les condicions i el darrer mes són a `HourBankTerms.vue`, a la pestanya
    «Edita» (amb permís financer); el mes es tria amb `<input type="month">`.
  - La targeta `HourBankCard.vue` és a la pestanya «Hores» per a tothom qui veu el projecte: barra (amb text i
    `aria-label`), incloses, del mes anterior, gastades, quota (només amb permís) i els mesos anteriors plegats.
  - Temporitzador: «Queden 3 h 30 min a la bossa d'aquest mes», restant la sessió en marxa a les hores que dona el
    servidor; en passar-se'n, «… esgotada: X de més».
  - Economia: `ProjectFinance.hourBank` (el servidor) i una línia sota el nom del projecte. Tancament: secció «Bossa
    d'hores» al detall amb la quota i el saldo.
  - Seed de l'e2e: «Suport Beta», 10 h per 600 € des del mes anterior, amb hores d'aquell mes i d'aquest.

### OR-5 — Avisos

- **Goal:** que el responsable ho sàpiga abans d'acabar-les.
- **Scope:** `hour_bank_threshold` al planificador (80 % i 100 %, una vegada per llindar i mes), preferències, i18n.
- **Deps:** OR-2.
- **Done means:** el responsable rep, una sola vegada, l'avís del 80 % i el del 100 % de cada mes, sense imports.
- **Checklist:** proves del planificador (llindars, idempotència, sense responsable, bossa no vigent); tipus.
- **Fet (2026-11-23).** `server/services/hour-bank-notices.ts`, cridat pel planificador cada 5 minuts: per a cada bossa
  vigent aquest mes, el llindar més alt assolit (80 o 100 % de les incloses més les arrossegades) avisa el responsable
  una sola vegada (`hour-bank:<projecte>:<mes>:<llindar>`). Si passa del 80 al 100 % d'un cop, només arriba el del 100 %.
  Títol: «Suport: 80 % · octubre del 2026»; enllaça a la pestanya «Hores». A Configuració → Avisos, grup «Feina».

### OR-6 — Accessibilitat

- **Goal:** complir A19.
- **Scope:** vistes d'axe (targeta, formulari, temporitzador amb bossa, detall del tancament amb bossa) a escriptori i
  375 px, clar i fosc; recorregut només amb teclat.
- **Deps:** OR-4.
- **Done means:** 0 violacions d'axe a les vistes noves i el recorregut es fa amb el teclat i el focus visible.
- **Checklist:** `e2e/a11y.spec.ts`, `e2e/hour-bank.spec.ts › keyboard only`.
- **Fet (2026-11-23).** 3 vistes noves d'axe (`hour-bank-card` com a admin i com a membre, `hour-bank-terms`) ×
  escriptori i 375 px × clar i fosc: 0 violacions, i les de tancament i Economia continuen netes. Recorregut només amb
  teclat a `e2e/hour-bank.spec.ts › keyboard only` (escriptori i 375 px). La taula de mesos anteriors, que es desplaça
  al mòbil, és focusable.

### OR-7 — Docs i verificació

- **Goal:** `docs/` al dia.
- **Scope:** product-spec (Projectes i Economia), permissions, integrations, data-model, decisions, deployment
  («Upgrading to v0.18.0»), verification (secció v0.18.0; A10, A11, A19, A20); e2e complet de la versió.
- **Deps:** OR-1–OR-6.
- **Done means:** els docs descriuen les bosses d'hores tal com funcionen i l'e2e complet passa.
- **Checklist:** `bun run test`, `bun run typecheck`, `bun run build && bun run test:e2e`, recompte de camins.
- **Fet (2026-11-23).** Docs al dia (product-spec, permissions, integrations, data-model, decisions, deployment,
  verification amb A10, A11, A19 i A20). 457/457, tipus nets, 237 camins. E2E complet: 578 en verd i 1 fallada d'una
  prova de la v0.15.0 (`planning-create › keyboard walk`, cursa amb la recàrrega després d'allargar un bloc), corregida
  a la prova i tornada a passar.
- **Revisió de refactorització (2026-11-23)**, sense canvi de comportament:
  - `formatMonth` (`app/utils/format.ts`) substitueix quatre còpies del nom del mes (tancament, targeta i condicions de
    la bossa, objectius).
  - `isMonth` (`shared/utils/tz.ts`) substitueix les expressions regulars repetides de mes a `month-close.ts` i
    `hour-bank.ts`; el darrer dia d'un mes es calcula amb `addDays`.
  - `priceOn` (`hourly.ts`) és l'única cerca del preu vigent un dia: la fan servir la valoració per hores i la bossa.
  - Candidat no aplicat: el saldo de cada bossa (`bankLedger`) es calcula projecte a projecte al tancament, a Economia
    i als avisos. Amb poques bosses no cal agrupar-ho; si n'hi ha moltes, és el primer lloc on mirar.

