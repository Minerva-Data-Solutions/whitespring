# Comptabilitat 4a: actius i amortitzacions — spec

## Version & scope

**v0.28.0** · brief [features/accounting-assets.md](../features/accounting-assets.md) · mapa
[accounting](../plans/accounting/map.md).

**Dins:** R1–R14 del brief.

**Fora** (del [mapa](../plans/accounting/map.md), Out of scope i fases següents):
- nòmines i tarifes de cost (fase posterior); tresoreria (fase 3);
- altres mètodes (degressiu, per unitats), deteriorament, revaloració, quadre fiscal apart de l'informatiu, càlcul de
  la regularització de l'IVA/IGI, lliure amortització automàtica;
- assentaments comptables, llibre oficial de béns d'inversió, presentació d'impostos;
- imputar un actiu a un projecte; avisos nous.

## Decisions locked

Tiquets:
- [12 Actius, amortitzacions i nòmines](../plans/accounting/decisions/12-actius-amortitzacions-i-nomines.md): lineal i
  informatiu, categories configurables, baixa amb data.
- [18 Detall de la fase d'actius](../plans/accounting/decisions/18-detall-de-la-fase-d-actius.md): les 24 respostes
  (CONFIRMAT 2026-12-03); aquí, «preg. N».
- [14 Permisos](../plans/accounting/decisions/14-permisos-de-comptabilitat.md): `canManageAccounting`.
- Recerca: [17 Actius i amortitzacions a Andorra i Espanya](../plans/accounting/decisions/17-actius-i-amortitzacions-a-andorra-i-espanya.md).

Decisions de spec, INICIALS (el propietari va demanar que es prenguessin «pensant com penso jo», 2026-12-03):
- **Accés.** Tot passa per `requireAccounting(actor)`; la configuració de la societat (prorrata i llindar) per
  `requireAccountingAdmin` + `personOnly`. Categories d'actiu: qualsevol amb la marca, agents inclosos (com les de
  despesa). Cap ruta toca projectes.
- **Moneda.** Un actiu és a la moneda de la seva societat (`legal_entities.currency`); el cost d'una despesa en una
  altra moneda ja és convertit (`expenses.cost`). Sense conversions noves.
- **Categories d'actiu** (`asset_categories`, comunes a la instal·lació): `name`, `kind` (`tangible` | `intangible`),
  `default_life_months` (1–1200), `min_years` i `max_years` (enters opcionals, 1–100, mín ≤ màx), `position`,
  `active`, `version`. La migració en crea sis (dades editables, sense res d'un país): Equips informàtics (material,
  48 mesos), Programari (intangible, 60), Mobiliari (material, 72), Instal·lacions (material, 96), Vehicles (material,
  72), Altres (material, 60), sense rangs. Arxivar amb `active: false`, mai esborrar.
- **Configuració de la societat** (`legal_entities`): `asset_proration` (`daily` | `whole_month`, per defecte
  `daily`) i `asset_suggest_threshold` (numeric(14,2), nul = sense suggeriment). Ruta pròpia
  `GET|PUT /legal-entities/{id}/asset-settings`; canviar la prorrata recalcula els quadres (que no es desen): per això
  amb el període tancat de la societat posat, canviar-la respon `409 period_closed` si la societat té actius que
  amortitzen en un mes tancat.
- **Actiu** (`assets`):
  - Identitat: `legal_entity_id`, `inventory_number` (sèrie nova `number_series.kind = 'asset'`, patró `A-{N:4}`, sense
    reinici anual, creada per la migració per a cada societat i en crear-ne una; s'assigna en crear l'actiu, amb el
    mateix `SELECT … FOR UPDATE`; arxivar no l'allibera), `name`, `category_id`, `expense_id` (opcional, FK).
  - Amortització: `acquired_on`, `in_service_on` (inici; per defecte `acquired_on`), `cost` (numeric(14,2), > 0),
    `residual_value` (≥ 0 i < cost, per defecte 0), `life_months` (1–1200; per defecte el de la categoria). Són els
    valors inicials; les revisions els canvien cap endavant.
  - Actius anteriors (preg. 18): `opening_accumulated` (≥ 0 i ≤ cost − residual) i `opening_as_of` (l'últim dia d'un
    mes, ≥ `in_service_on`), tots dos o cap.
  - Fitxa: `assigned_user_id` (una persona interna activa; si no, `400 invalid_user`), `serial_number`, `location`,
    `notes`, `investment_good` (bool) i `regularization_until` (date, opcional).
  - Baixa: `disposed_on`, `disposal_kind` (`sale` | `scrap` | `loss` | `donation`), `disposal_proceeds` (opcional),
    `disposal_invoice_id` (opcional: una factura emesa de la mateixa societat; si no, `400 invalid_invoice`),
    `disposal_notes`, `disposed_by`.
  - `archived_at`/`archived_by`/`archive_reason`, `created_by`, `version`, timestamps.
  - Estat derivat: `archived` > `disposed` > `fully_depreciated` (acumulat = cost − residual vigent) > `active`.
- **Revisions** (`asset_revisions`, preg. 14): `asset_id`, `effective_month` (date, primer dia d'un mes), `life_months`
  (vida total nova, comptada des de l'inici), `residual_value`, `reason` (obligatori), `created_by`, `created_at`;
  única per `(asset_id, effective_month)`. Han de ser posteriors a l'inici, a l'última revisió i a la data de tall, i
  anteriors a la baixa (si no, `400 invalid_revision`). No s'editen ni s'esborren: un error es corregeix amb una altra.
- **Quadre** (funcions pures a `server/services/accounting/asset-schedule.ts`, cèntims `BigInt`, preg. 10–11 i 16):
  - Unitat: el mes civil. Fracció d'un mes: amb `daily`, el primer mes compta els dies des de `in_service_on`
    (inclòs) fins a final de mes ÷ dies del mes, i el mes de la baixa, els dies fins a `disposed_on` (inclòs) ÷ dies
    del mes; amb `whole_month`, tots dos compten sencers. La resta de mesos, 1.
  - Tram: amortitzable = cost − residual vigent; vida en mesos L. La vida «consumida» és la suma de fraccions des de
    l'inici. L'acumulat objectiu al final de cada mes és `round(amortitzable × consumida ÷ L)` (meitat lluny de zero),
    limitat a l'amortitzable; la quota del mes és la diferència amb el mes anterior. Així el total és exacte i el mes
    següent a l'últim sencer absorbeix el que queda (amb `daily` i un inici a mig mes, L + 1 mesos amb quota).
  - Revisió al mes E: l'acumulat fins al mes anterior es manté; queda `(cost − residual nou) − acumulat` per repartir
    en `L nova − consumida` mesos, amb la mateixa regla d'acumulat objectiu des d'E. Si no queden mesos, tot va al mes
    E; si queda un import negatiu, quota 0 (mai amortització negativa).
  - Actiu anterior: la vida consumida a `opening_as_of` es calcula com si s'hagués amortitzat des de l'inici; a partir
    del mes següent es reparteix `(cost − residual) − opening_accumulated` com en una revisió.
  - Valor net a una data = cost − acumulat fins a aquell mes (o fins a la data de baixa). Resultat de la baixa =
    `disposal_proceeds` (o 0) − valor net a `disposed_on`.
  - Mai es desa: la fitxa, la llista, el resum i les exportacions el calculen.
- **Avís de rang** (preg. 8): crear o editar amb una vida (en anys, `life_months ÷ 12`) fora de `min_years`–`max_years`
  de la categoria desa igual i torna `warnings: [{ code: 'life_out_of_range', minYears, maxYears }]`; també una revisió.
- **Des d'una despesa** (preg. 2–6): `POST /expenses/{id}/assets` amb `assets: [{ name, categoryId, cost?, inServiceOn?,
  lifeMonths?, residualValue?, assignedUserId?, serialNumber?, location? }]` (1–20), en una transacció i amb
  `Idempotency-Key`. Cada actiu hereta la societat, `acquired_on = issue_date`, `in_service_on` (per defecte
  `issue_date`) i `expense_id`. `cost` per defecte, si només n'hi ha un: el cost de la despesa menys el ja convertit;
  amb diversos, obligatori. La suma dels actius no arxivats de la despesa no pot passar de `expenses.cost` →
  `409 asset_cost_exceeds_expense` amb `available`. La despesa ha de ser registrada (`409 expense_not_recorded`), no
  arxivada (`409 expense_archived`), completa (`409 expense_incomplete`) i sense projecte (`409 expense_has_project`).
  A l'altra banda: posar projecte a una despesa amb actius no arxivats, o arxivar-la, `409 expense_has_assets`; reduir
  el seu cost per sota del convertit, `409 asset_cost_exceeds_expense`.
- **Despesa i resum** (preg. 5): `Expense` porta `assets` (`id`, `inventoryNumber`, `name`), `capitalizedCost` i
  `assetSuggested` (llindar de la societat posat, despesa registrada i completa, sense projecte ni actius, cost ≥
  llindar). La despesa continua igual al llibre de rebudes. `GET /expenses/summary` afegeix `investments` (cost
  convertit de les despeses del període) i `depreciation` (`total` i `byCategory` de categories d'actiu: suma de les
  quotes dels actius no arxivats de la societat als mesos que toquen el període), i el `cost` de cada categoria de
  despesa i del total exclou la part convertida.
- **Edició i període tancat** (preg. 15): camps fiscals d'un actiu = `cost`, `residual_value`, `life_months`,
  `acquired_on`, `in_service_on`, `opening_*`. Amb `legal_entities.expenses_closed_until` posat:
  - crear, arxivar, restaurar o canviar un camp fiscal amb l'inici de l'amortització a Whitespring (`in_service_on`, o
    el dia després d'`opening_as_of`) ≤ la data de tancament (abans o després del canvi) → `409 period_closed`;
  - una revisió amb `effective_month` ≤ la data, o donar de baixa o desfer-la amb `disposed_on` ≤ la data → el mateix.
  - La resta de camps (nom, categoria, persona, sèrie, ubicació, notes, bé d'inversió, fitxers) sempre.
  - Corregir els valors inicials és una edició mentre cap mes afectat no és tancat; canviar una estimació un cop
    començada és una revisió. Un actiu donat de baixa no accepta canvis fiscals ni revisions (`409 asset_disposed`).
- **Baixa** (preg. 17): `POST /assets/{id}/disposal` (`disposedOn` ≥ inici, `kind`, `proceeds?`, `invoiceId?`,
  `notes?`, `version`) i `DELETE /assets/{id}/disposal` (desfer; `version`). Totes dues porten `confirm: 'destructive'`
  per a l'assistent. `409 already_disposed` / `not_disposed`.
- **Arxivar** un error: `POST /assets/{id}/archive` (`reason`, `version`, `confirm: 'destructive'`) i `/restore`; un
  arxivat surt de tot (llistes per defecte, resum, exportacions) i no compta al límit de la despesa.
- **Fitxers** (preg. 19): `files.owner_type = 'asset'` (la garantia, una foto del número de sèrie). Mateix servei que
  els justificants: `POST /assets/{id}/files` (multipart), `GET /assets/{id}/files`, `GET` i `DELETE /asset-files/{id}`
  (retirar = desvincular, `confirm: 'destructive'`). Els justificants de compra són els de la despesa i la fitxa hi
  enllaça.
- **Exportacions** (`produces: 'text/csv'` + `response`, JSON amb `format=json`, i per tant eines MCP des de la
  v0.27.1; `toCsv` neutralitza fórmules):
  - `GET /assets/register?legalEntityId&year`: un actiu per fila, els que han amortitzat o s'han donat de baixa dins
    l'any o tenen valor net a l'inici: número d'inventari, nom, categoria, adquisició, inici, cost, residual i vida
    vigents, acumulat a l'inici de l'any, amortització de l'any, acumulat i valor net a final d'any (o a la baixa),
    baixa (data, tipus, import, resultat), bé d'inversió i fi de la regularització, número de registre de la despesa i
    proveïdor.
  - `GET /assets/schedule?legalEntityId&from&to` (mesos `YYYY-MM`): una fila per actiu i mes amb quota, acumulat i
    valor net.
- **Agents i assistent** (preg. 22): etiqueta `Accounting`, tot directe per a un agent amb la marca (no mou diners), cap
  `approval`. `confirm: 'destructive'`: baixa, desfer-la, arxivar, retirar un fitxer i arxivar una categoria
  (`confirmIf`). Res al nucli de l'assistent; `searchTools` amb frases («registra un actiu», «converteix la despesa en
  actiu», «dona de baixa el portàtil», «quadre d'amortització», «registre d'actius»). Les instruccions del servidor MCP
  hi afegeixen una frase.
- **Avisos** (preg. 23): cap.
- **Auditoria.** `asset.create` (inventari, societat, origen), `asset.update` (noms de camps), `asset.revise`,
  `asset.dispose`, `asset.undispose`, `asset.archive`, `asset.restore`, `asset.file_add`, `asset.file_detach`,
  `asset_category.*`, `asset_settings.update`. Mai imports ni noms de persones als `console.error`.
- **Navegació** (preg. 24). Pestanyes de Comptabilitat: Factures · Pressupostos · Despeses · Proveïdors · Recurrents ·
  **Actius** · Catàleg · Configuració (amb **Categories d'actiu** i, a la societat, **Amortització**: prorrata i
  llindar). Fitxa de despesa: «Converteix en actiu» (diàleg amb una fila per actiu, el cost repartit a parts iguals
  per defecte, cèntims a la primera), un avís quan `assetSuggested` i la llista d'actius que en surten. «Nou actiu» a
  la paleta d'ordres.

## User stories & flows

1. **Tres portàtils.** Despesa registrada (3.600 €) → «Converteix en actiu» → tres files (1.200 € cadascuna, Equips
   informàtics, persona) → tres actius `A-0001…0003` amb quota de 25 € al mes (48 mesos, inici a mig mes: el primer
   mes, per dies).
2. **Actius d'abans.** Actius → Nou actiu: dades d'adquisició, cost, vida, «Ja estava en ús» amb l'acumulat a
   31/12/2026 → el quadre comença al gener de 2027.
3. **Venda.** Fitxa → «Dona de baixa»: venda, data, import, factura emesa → resultat i valor net a zero; «Desfés la
   baixa» si s'ha equivocat.
4. **Canvi d'estimació.** Fitxa → «Revisa la vida útil»: des del mes, vida nova, motiu → el quadre canvia d'aquell
   mes endavant.
5. **Gestor.** Actius → «Exporta» → registre de l'any (CSV) i quadre; Configuració → Període tancat.
6. **Agent.** `createExpense` d'un equip → `convertExpenseToAssets` (o el nom que doni el contracte) → actiu.

## Architecture touchpoints

- `server/database/schema/accounting.ts` (taules noves, `SERIES_KINDS` + `asset`), `core.ts` (`legal_entities`),
  `portal.ts` (`files.owner_type`), migració `0049_accounting_assets.sql` (categories inicials i sèrie `asset` de
  cada societat com a dades afegides a mà).
- `server/services/accounting/`: `asset-schedule.ts` (pur), `asset-categories.ts`, `assets.ts`, `asset-files.ts`
  (o el servei de justificants generalitzat), `asset-exports.ts`, `asset-settings.ts`; `expenses.ts` (guardes i camps
  nous), `expense-exports.ts` (resum), `series.ts` (`asset`).
- `server/contracts/routes.ts` i `responses.ts`, `server/mcp/server.ts` (instruccions), `server/assistant/tools.ts`
  (sinònims).
- `app/pages/accounting/assets/` (`index`, `new`, `[id]`), components `AssetForm`, `AssetSchedule`,
  `DisposeAssetDialog`, `ReviseAssetDialog`, `ConvertToAssetsDialog`, `AccountingAssetCategories`,
  `AccountingAssetSettings`; `SearchPicker` (reutilitzat); i18n `ca.json`.

## API

Totes sota `/api/v1`, etiqueta `Accounting`, `auth: 'any'` i `requireAccounting`, llevat que s'indiqui.

| Ruta | Què |
|---|---|
| `GET` `POST /asset-categories`, `PATCH /asset-categories/{id}` | categories (arxivar amb `active`) |
| `GET` `PUT /legal-entities/{id}/asset-settings` | prorrata i llindar (el `PUT`, admin de comptabilitat, persona) |
| `POST /accounting/asset-preview` | quadre d'un actiu sense desar |
| `GET` `POST /assets`, `GET` `PATCH /assets/{id}` | actius (el `GET` d'un porta el quadre) |
| `POST /expenses/{id}/assets` | convertir una despesa en actius |
| `POST /assets/{id}/revisions` | revisió de vida útil o residual |
| `POST` `DELETE /assets/{id}/disposal` | baixa i desfer-la |
| `POST /assets/{id}/archive` · `/restore` | arxivar un error |
| `GET` `POST /assets/{id}/files`, `GET` `DELETE /asset-files/{id}` | fitxers de l'actiu |
| `GET /assets/register`, `GET /assets/schedule` | exportacions |

Llista d'actius amb `legalEntityId`, `categoryId`, `status`, `assignedUserId`, `expenseId`, `q` (nom, inventari,
sèrie), `includeArchived`, `limit` i cursor, i un `summary` (cost, acumulat, valor net i quota del mes en curs per
moneda). Edicions amb `version` (`409 stale`); creacions amb `Idempotency-Key`. Codis nous: `asset_cost_exceeds_expense`,
`expense_not_recorded`, `expense_incomplete`, `expense_has_project`, `expense_has_assets`, `asset_disposed`,
`already_disposed`, `not_disposed`, `asset_archived`, `invalid_opening`, `invalid_revision`, `invalid_user`,
`invalid_invoice` (si no existeix ja); reutilitzats: `period_closed`, `invalid_category`, `not_archived`,
`expense_archived`.

## Schema

- `asset_categories`, `assets`, `asset_revisions` (camps a «Decisions locked»).
- `legal_entities` + `asset_proration`, `asset_suggest_threshold`.
- `number_series.kind` + `asset`; `files.owner_type` + `asset`.
- Restriccions: únic `(legal_entity_id, inventory_number)`; `CHECK` cost > 0, 0 ≤ residual < cost, vida 1–1200,
  `opening_*` tots dos o cap, baixa (`disposed_on` ⇔ `disposal_kind`), proceeds ≥ 0; únic `(asset_id,
  effective_month)` i `CHECK` dia 1; FK de `expense_id` i `disposal_invoice_id`.

## Behaviors

Per ordre de risc:

1. Sense `canManageAccounting`, totes les rutes d'actius responen `403`, també amb `canViewFinance` o un agent sense la
   marca.
2. El quadre és exacte: la suma de quotes és cost − residual al cèntim, amb inici a mig mes (`daily` i
   `whole_month`), revisions, actius anteriors i baixa a mig mes; mai negatiu; prova pura.
3. Convertir una despesa no pot passar del seu cost (dues conversions alhora tampoc); mai amb projecte, incompleta,
   arxivada o per confirmar; després, la despesa no pot agafar projecte, arxivar-se ni baixar de cost.
4. Amb el període tancat, res que canviï una quota d'un mes tancat (crear, editar, revisar, baixa, arxivar, prorrata)
   passa (`409 period_closed`); els camps no fiscals, sí.
5. Dues altes alhora d'una societat reben números d'inventari consecutius.
6. El resum de despeses treu del cost la part convertida, la posa a `investments` i hi suma l'amortització del
   període.
7. La baixa calcula el resultat i para el quadre; desfer-la el torna.
8. Una vida fora de rang avisa sense bloquejar.
9. El registre de l'any té l'acumulat inicial, l'amortització de l'any i el valor net que quadren entre si i amb el
   quadre; JSON i CSV iguals; neutralitza fórmules; també per MCP.
10. Un agent amb la marca ho pot fer tot sense proposta; l'assistent deixa pendent la baixa i arxivar.
11. Un fitxer retirat no s'esborra del disc.
12. Les pantalles d'actius i el diàleg de conversió es fan només amb el teclat i al mòbil, sense errors d'axe (A19).

## Build tickets

### OR-1 — Categories i configuració

- **Goal:** les categories d'actiu i l'ajust d'amortització de cada societat existeixen per API i UI.
- **Scope:** migració `0049` (`asset_categories` amb les sis inicials, `legal_entities.asset_proration` i
  `asset_suggest_threshold`, `number_series.kind` + `asset` i la sèrie de cada societat, `files.owner_type` + `asset`);
  `createDefaultSeries` amb `asset`; serveis i rutes de categories i `asset-settings`; Configuració › «Categories
  d'actiu» i, a la societat, «Amortització».
- **Deps:** cap (v0.27.1 publicada).
- **Done means:** amb la marca creo, edito i arxivo categories; un admin de comptabilitat canvia la prorrata i el
  llindar; sense la marca, `403`.
- **Checklist:** `tests/asset-categories.test.ts` (rangs, arxivar, permisos, agent, sèrie de les societats noves i
  existents); `contracts.test`; tipus; i18n.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Migració `0049_accounting_assets` (taula `asset_categories`, `legal_entities.asset_proration` i
    `asset_suggest_threshold` amb `CHECK` —prorrata coneguda, llindar > 0—, `CHECK` de `number_series.kind` amb `asset`)
    amb dues sentències de dades afegides a mà: les sis categories (`position` 1–6, sense rangs) i la sèrie `asset`
    (`A-{N:4}`, sense reinici anual, `ON CONFLICT DO NOTHING`) de cada societat. `files.owner_type` + `asset` només és
    al tipus de Drizzle (la columna no té `CHECK`). `assets` i `asset_revisions` no hi són: les crea l'OR-3 regenerant la
    0049 (les sentències de dades continuen al final). La prova executa les sentències de dades tal com surten del fitxer.
  - `createDefaultSeries` crea també la sèrie `asset`; surt a Configuració › Sèries com a «Actius (número d'inventari)».
    `LegalEntity` porta `assetProration` i `assetSuggestThreshold` (lectura; es canvien només per `asset-settings`).
  - Categories: `defaultLifeMonths` obligatori en crear (1–1200), `kind` per defecte `tangible`, `minYears`/`maxYears`
    opcionals (1–100). Mínim > màxim → `400 invalid_year_range` (codi nou), comprovat també contra el valor desat quan
    el `PATCH` en canvia només un extrem. Auditoria `asset_category.create|update|archive|restore` (tipus o noms de
    camps). Arxivar porta `confirmIf` destructiu (afegit a la llista tancada de `tests/assistant.test.ts`).
  - `GET|PUT /legal-entities/{id}/asset-settings`: resposta `{ legalEntityId, currency, proration, suggestThreshold }`.
    El `PUT` porta els dos camps (llindar `null` = sense suggeriment), sense `version` (com el període tancat), agafa la
    fila de la societat `FOR UPDATE` i, si no canvia res, no audita. Auditoria `asset_settings.update` amb la prorrata
    (de/a) i els noms de camps, mai l'import del llindar.
  - **Pendent per a l'OR-6:** el `409 period_closed` en canviar la prorrata amb actius que amortitzen en un mes tancat
    (encara no hi ha actius); hi ha un `TODO(accounting-assets OR-6)` a `setAssetSettings`.
  - UI: `AccountingAssetSettings` («Amortització», a la societat triada, després de «Període tancat»: ràdios de prorrata i
    llindar en la moneda de la societat; qui no és admin en veu el resum) i `AccountingAssetCategories` («Categories
    d'actiu», comunes, després de les de despesa; vida en mesos i anys, rang, arxivar amb confirmació). Totes dues a
    l'índex de seccions de Configuració.

### OR-2 — Quadre

- **Goal:** el servidor calcula el quadre mensual de qualsevol actiu.
- **Scope:** `asset-schedule.ts` (pur: fraccions, acumulat objectiu, revisions, anteriors, baixa, estat, valor net a
  una data, resultat); `POST /accounting/asset-preview`.
- **Deps:** OR-1.
- **Done means:** per a un inici a mig mes amb `daily` i `whole_month`, una revisió, un actiu anterior i una baixa, les
  quotes i el valor net surten com diu la regla i la suma és exacta.
- **Checklist:** `tests/asset-schedule.test.ts` (pur, taula de casos; 1 mes de vida; residual; febrer de traspàs;
  revisió que deixa 0 mesos; residual pujat per sobre del valor net → 0).
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - `asset-schedule.ts`: `assetSchedule({ cost, residualValue, lifeMonths, inServiceOn, proration, openingAccumulated?,
    openingAsOf?, revisions?, disposedOn? })` (cèntims `BigInt`) retorna `rows` (`month`, `quota`, `accumulated`,
    `netBookValue`), `endMonth`, `nominalMonthlyQuota` i les funcions `accumulatedAt(mes)`, `quotaIn(mes)`,
    `depreciationBetween(de, a)`, `residualAt(mes)`, `netBookValueAt(data)`, `statusAt(data)` i
    `disposalResult(import)`. Fraccions exactes (racionals `BigInt`), sense cap float.
  - Les files van del primer mes que amortitza Whitespring (l'inici, o el mes següent a `openingAsOf`) fins al final de
    la vida o la baixa. Un tram sense res per repartir (residual pujat per sobre del valor net, o un actiu anterior ja
    amortitzat del tot) deixa una fila amb quota 0 al seu primer mes i s'acaba. Una revisió posterior al final de la
    vida obre un tram nou (amb files a 0 entremig).
  - Valors a una data: l'acumulat d'un mes compta la quota del mes sencer; abans de l'inici és 0, però abans
    d'`openingAsOf` d'un actiu anterior és `null` (desconegut ≠ 0). Després de la data de baixa el valor net és 0 (l'actiu
    ja no hi és); el resultat de la baixa fa servir el valor net del dia de la baixa. `statusAt`: `disposed` si la
    baixa és ≤ la data, `fully_depreciated` si l'acumulat ≥ cost − residual vigent; l'arxivat el posa el servei.
  - Una revisió que no és posterior al mes d'inici (o al d'`openingAsOf`) o a l'anterior llança `RangeError`: els serveis
    (OR-5) han de validar abans i respondre `400 invalid_revision`.
  - `POST /accounting/asset-preview`: `legalEntityId` (activa, si no `400 invalid_legal_entity`), `cost` > 0,
    `residualValue?`, `lifeMonths`, `inServiceOn`, `opening? { accumulated, asOf }`, `categoryId?`; la prorrata és la
    de la societat. Respon `currency`, `proration`, `depreciable`, `monthlyQuota` (la nominal, arrodonida al cèntim),
    `endMonth`, `rows` i `warnings`. Codis nous: `invalid_residual` (residual ≥ cost) i `invalid_opening` (data que no
    és final de mes o anterior a l'inici, o acumulat > cost − residual); categoria inexistent → `invalid_category`.
    `lifeWarnings` (a `asset-categories.ts`) i `assertOpening`/`scheduleRows` (a `asset-preview.ts`) són per a l'OR-3.
    Sense `approval` ni `confirm`: surt com a eina MCP.

### OR-3 — Actiu

- **Goal:** un actiu es registra a mà, es llista, s'edita i s'arxiva.
- **Scope:** `assets` i `asset_revisions` (taula; les rutes de revisió a l'OR-5); crear (número d'inventari, avís de
  rang, actius anteriors), llegir (amb quadre), llistar (filtres, cursor, `summary`), editar (`version`), arxivar i
  restaurar; pestanya «Actius» (llista amb peu de totals) i fitxa amb `AssetForm` i `AssetSchedule`; «Nou actiu» a la
  paleta.
- **Deps:** OR-2.
- **Done means:** per API i UI registro un actiu nou i un d'anterior, veig la quota i el valor net, l'assigno a una
  persona, l'edito i l'arxivo.
- **Checklist:** `tests/assets.test.ts` (inventari concurrent, `invalid_user`, `invalid_opening`, avís de rang, estats,
  `stale`, arxivar).
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Esquema: `assets` i `asset_revisions` amb totes les columnes de «Decisions locked» (també les de baixa, `expense_id`
    i `disposal_invoice_id`) i els `CHECK` de l'apartat Schema; `opening_as_of ≥ in_service_on` i l'acumulat ≤ cost −
    residual també a la BD. `cost`, residual i acumulat `numeric(14,2)`. La 0049 s'ha regenerat (les dues sentències de
    dades continuen al final, tal com eren).
  - `server/services/accounting/assets.ts`: crear (`Idempotency-Key`; la fila de la societat `FOR SHARE`; el número es
    pren amb `seriesOf(…, 'asset', true)` + `takeNumber` a la mateixa transacció; per defecte, inici = adquisició, vida =
    la de la categoria, residual 0), llegir (quadre amb les revisions i la prorrata de la societat, i els derivats
    d'avui: `status`, `currentLifeMonths`, `currentResidualValue`, `depreciable`, `monthlyQuota` —la nominal de l'inici—,
    `currentMonthDepreciation`, `accumulated`, `netBookValue`, `endMonth`; vistes de despesa, categoria, persona i baixa
    amb el resultat), llistar, editar, arxivar i restaurar. `assetScheduleOf` és exportada per a l'OR-4 i l'OR-8;
    `insertAsset(tx, actor, input, { expenseId })` és el punt d'entrada de la conversió (OR-4).
  - Categoria: activa en crear; en editar, la que ja tenia s'accepta encara que s'hagi arxivat (com a despeses). Persona:
    `requireInternalUser(…, { personOnly: true })` (agents, desactivats o desconeguts → `400 invalid_user`); en editar,
    la que ja tenia es manté encara que s'hagi desactivat.
  - `regularization_until` només es desa amb `investmentGood` (si no, `null`, com `rebillable` sense projecte).
  - Edició: camps fiscals = `FISCAL_FIELDS` (`cost`, `residualValue`, `lifeMonths`, `acquiredOn`, `inServiceOn`,
    `opening*`); enviar els mateixos valors no és un canvi. Un canvi fiscal en un actiu donat de baixa → `409
    asset_disposed`; si deixa una revisió abans del nou inici → `400 invalid_revision`. Avís de rang en crear i en editar
    quan el `PATCH` porta `lifeMonths` o `categoryId`. Un arxivat no canvia (`409 asset_archived`).
  - **Per a l'OR-6:** totes les escriptures que mouen una quota (crear, canvi fiscal, arxivar, restaurar) passen per
    `assertScheduleWritable(entity, abans, després)` amb la societat `FOR SHARE`; ara és buida amb un
    `TODO(accounting-assets OR-6)`.
  - Llista: l'estat és derivat, així que els filtres de BD s'apliquen primer, es calculen els quadres de tot el que
    coincideix una vegada (resum i filtre d'estat) i la pàgina es llegeix per id amb el cursor de sempre. Arxivats només
    amb `includeArchived` o `status=archived`. `summary.totals` per moneda només dels no arxivats ni donats de baixa (cost,
    acumulat, valor net i quota del mes); un actiu anterior amb `opening_as_of` encara per arribar no té valor conegut avui
    (`null`) i només compta a `summary.unknownCount`.
  - Auditoria: `asset.create` (inventari, societat, `origin: manual|expense`), `asset.update` (inventari i noms de camps
    enviats), `asset.archive`, `asset.restore` (inventari). Codis nous: `asset_archived`, `asset_disposed`,
    `invalid_revision` (traduïts).
  - UI: pestanya «Actius» (després de «Recurrents»; `AccountingAssets`: cerca, filtres de categoria, estat, persona,
    societat i arxivats; files amb l'estat en text —`AssetStatusBadge`—, el valor net d'avui i la quota del mes; peu amb
    els totals del servidor i l'avís dels desconeguts). `AssetForm` (dades amb vida en anys + mesos, «Ja estava en ús»,
    fitxa; vista prèvia del servidor mentre s'escriu, i el quadre del mateix actiu mentre no es toca res fiscal) i
    `AssetSchedule` (anys plegables amb `<details>`, l'any en curs obert, taula per mesos amb el total de l'any). En una
    fitxa desada, «Desa» envia només els camps canviats: després d'un `409 stale` la pàgina recarrega l'actiu, el
    formulari manté les edicions i avisa (sense el panell de conflictes de despeses). `SearchPicker` té la font `people`
    (`/users`, filtrada al navegador perquè la ruta no cerca; als formularis, només persones actives). «Nou actiu» a la
    paleta. Sense botons de conversió, revisions, baixa ni fitxers (tiquets posteriors).

### OR-4 — Des d'una despesa

- **Goal:** una despesa es converteix en un o més actius i el resum de despeses ho reflecteix.
- **Scope:** `POST /expenses/{id}/assets`; guardes a `expenses.ts` (projecte, arxivar, cost); camps nous d'`Expense`;
  `assetSuggested`; resum amb `investments` i `depreciation`; diàleg «Converteix en actiu» i avís a la fitxa de
  despesa.
- **Deps:** OR-3.
- **Done means:** converteixo una despesa en tres actius, no puc passar del cost ni posar-li projecte, i el resum treu
  el cost convertit i hi suma l'amortització.
- **Checklist:** `tests/asset-from-expense.test.ts` (límit concurrent, guardes, idempotència, resum, suggeriment).
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Servei `expense-assets.ts` (`convertExpenseToAssets`, ruta `convertExpenseToAssets`, sense `approval` ni `confirm`:
    surt com a eina MCP). Agafa la despesa `FOR UPDATE` abans de llegir el que ja és actiu i d'inserir; guardes en aquest
    ordre: `404`, `expense_archived`, `expense_not_recorded`, `expense_incomplete` (cost desconegut), `expense_has_project`.
    Diverses files sense cost → `400 asset_cost_required` (codi nou). Res disponible o la suma de les files per sobre →
    `409 asset_cost_exceeds_expense` amb `available` (mai negatiu). Cada fila passa per `insertAsset` (números consecutius
    en l'ordre enviat; auditoria `asset.create` amb `origin: expense`). Resposta `{ expense, assets }` (`ExpenseAssets`).
    Convertir no canvia la `version` de la despesa ni s'audita a part.
  - La regla dels dos costats viu a `asset-links.ts` (sense dependències d'`expenses.ts` ni d'`assets.ts`): «convertit» =
    suma dels actius no arxivats de la despesa. Editar la despesa (amb la fila ja `FOR UPDATE`): posar-li projecte amb
    actius → `409 expense_has_assets`; un cost per sota del convertit, o desconegut (una moneda sense canvi) →
    `409 asset_cost_exceeds_expense` amb `capitalizedCost`. Arxivar-la amb actius → `409 expense_has_assets`.
  - Fora de l'abast escrit però de la mateixa regla: **pujar el cost d'un actiu** d'una despesa i **restaurar-ne un
    d'arxivat** agafen la despesa `FOR UPDATE` i han de cabre-hi (`409 asset_cost_exceeds_expense` amb `available`); i
    restaurar-lo amb la despesa arxivada o amb projecte → `409 expense_archived` / `expense_has_project`. Ordre de
    bloquejos: actiu → despesa; cap escriptura agafa la despesa i després un actiu.
  - `Expense`: `assets` (només els no arxivats, per número), `capitalizedCost` (`"0.00"` sense) i `assetSuggested`
    (llindar posat, registrada, activa, completa, sense projecte ni actius, cost ≥ llindar). La llista no porta aquests
    camps (només el filtre `capitalized`, una subconsulta).
  - Resum: `cost` = suma de (cost − convertit) per despesa, també a `totals` i `entertainment`; `investments`
    `{ count (actius), cost }` dels actius no arxivats de les despeses comptades del període. `depreciation` = `total`,
    `byCategory` (`category`, `count` d'actius amb quota, `amount`; només les que en tenen, per `position`) i
    `unknownCount` (actius anteriors amb part del període entre l'inici d'ús i `opening_as_of`: desconegut ≠ 0). Mesos
    sencers del mes de `from` (o des del principi) al de `to`; **sense `to`, fins al mes en curs** (no amortització
    futura). Actius donats de baixa hi compten fins a la baixa. Tot dins la mateixa lectura REPEATABLE READ.
  - UI: secció «Actius» a la fitxa de despesa només quan en té o es pot convertir (registrada, activa, completa, sense
    projecte i amb disponible); si no, res (cap botó mort). El botó és primari quan `assetSuggested`, amb l'avís. Diàleg
    `ConvertToAssetsDialog`: files en `fieldset` (nom, categoria activa, cost, inici d'ús —per defecte la data del
    document—, persona), afegir i treure (el focus va a la fila que en pren el lloc), el disponible repartit a parts
    iguals amb els cèntims a la primera fins que s'escriu un cost, i el que queda o sobra en text (`aria-live`). La fitxa
    d'actiu ja enllaçava la despesa. «Per categoria» afegeix la nota del cost, «Inversions» i la taula «Amortització del
    període».

### OR-5 — Revisions i baixa

- **Goal:** la vida útil i el residual es revisen cap endavant, i un actiu es dona de baixa i es pot desfer.
- **Scope:** `POST /assets/{id}/revisions`; `POST` i `DELETE /assets/{id}/disposal`; resultat; factura de venda;
  `ReviseAssetDialog`, `DisposeAssetDialog`.
- **Deps:** OR-3.
- **Done means:** una revisió canvia el quadre només d'aquell mes endavant; una venda amb factura mostra el resultat i
  desfer-la torna l'actiu actiu.
- **Checklist:** `tests/asset-disposal.test.ts` (revisions invàlides, `asset_disposed`, factura d'una altra societat,
  desfer).
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Serveis a `assets.ts` (`reviseAsset`, `disposeAsset`, `undisposeAsset`); rutes `reviseAsset`, `disposeAsset` i
    `undisposeAsset` (el `DELETE` porta `version` a la query, com desfer un pagament). Revisió i baixa amb
    `Idempotency-Key` i `version`; cap `approval`. `confirm: 'destructive'` a la baixa i a desfer-la (llista tancada de
    `tests/assistant.test.ts`).
  - Revisió: `effectiveMonth` `YYYY-MM`, `lifeMonths` i/o `residualValue` (Zod demana almenys un), `reason`. El que no
    s'envia és el vigent aquell mes (l'última revisió o l'inicial). Ordre de comprovacions: `404`, `asset_archived`,
    `stale`, `asset_disposed`, mes no posterior al de l'inici (o al d'`opening_as_of`) ni a l'última revisió → `400
    invalid_revision`, residual ≥ cost → `400 invalid_residual` (el mateix codi que en crear), un mes tan llunyà que el
    quadre no hi arriba (el `RangeError` de l'OR-2) → `invalid_revision`, i després el període tancat. Avís de rang només
    quan s'envia `lifeMonths`. Auditoria `asset.revise` (inventari, mes, noms de camps). Una revisió que no canvia res no
    es refusa al servidor; el diàleg no l'envia.
  - Baixa: `disposedOn` ≥ inici de l'amortització a Whitespring (`in_service_on` o el dia després d'`opening_as_of`: abans
    el valor net és desconegut) i no d'un mes anterior a l'última revisió → `400 invalid_disposal_date` (codi nou). Una
    data futura s'accepta (l'estat és `disposed` a partir d'aquell dia). Factura: una `invoice` (no una rectificativa)
    `issued` de la mateixa societat; si no, `400 invalid_invoice` (codi nou). El resultat surt a `disposal.result` de la
    resposta. Auditoria `asset.dispose` (inventari, data, tipus i si hi ha factura; mai l'import) i `asset.undispose` (la
    data i el tipus que tenia). Codis nous traduïts: `already_disposed`, `not_disposed`, `invalid_disposal_date`,
    `invalid_invoice`.
  - UI: a la capçalera de la fitxa, «Revisa la vida útil» i «Dona de baixa» (si no està donat de baixa). `ReviseAssetDialog`
    (mes amb `type="month"` i el mínim acceptat, vida total en mesos i residual amb els vigents, motiu; envia només el que
    canvia). `DisposeAssetDialog` (data amb el mínim acceptat, tipus, import, factura de venda amb `SearchPicker` font
    `invoices` —`GET /invoices?status=issued&legalEntityId`, cerca del servidor, sense rectificatives—, notes). Targeta
    «Baixa» (tipus i data, import, valor net el dia, resultat en paraules «Benefici/Pèrdua de…», enllaç a la factura,
    notes, «Desfés la baixa» amb confirmació) i llista «Revisions de la vida útil» sota el formulari.

### OR-6 — Període tancat

- **Goal:** el període tancat de la societat protegeix també l'amortització.
- **Scope:** la regla de «Edició i període tancat» a crear, editar, revisar, baixa, desfer, arxivar, restaurar i a la
  prorrata de la societat.
- **Deps:** OR-4, OR-5.
- **Done means:** amb el període tancat, cap canvi que mogui una quota d'un mes tancat passa i els camps no fiscals sí;
  un tancament i una edició alhora no es creuen.
- **Checklist:** `tests/assets-period.test.ts`.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - `assertScheduleWritable` (`assets.ts`) fa servir `assertPeriodOpen` de les despeses amb l'inici de l'amortització a
    Whitespring (`depreciationStart`: `in_service_on`, o el dia després d'`opening_as_of`) d'abans i de després: crear (a
    mà i des d'una despesa, per `insertAsset`), canviar un camp fiscal, arxivar i restaurar. Les quotes d'abans
    d'`opening_as_of` no són de Whitespring: un actiu anterior amb la data de tall dins el període però l'inici a
    Whitespring després no queda bloquejat. Enviar els mateixos valors fiscals no és un canvi, així que passa.
  - Revisió: `effectiveMonth` (el dia 1) ≤ data de tancament → `409`; amb un tancament a mig mes, aquell mes ja no admet
    revisions. Baixa i desfer-la: `disposedOn` ≤ data → `409` (la regla de l'spec; una baixa posterior en un mes tancat
    a mig mes canviaria la quota d'aquell mes, però els tancaments són de final de mes o de trimestre).
  - Prorrata: amb el període posat, canviar-la respon `409 period_closed` si la societat té algun actiu no arxivat amb
    l'inici a Whitespring ≤ la data (una consulta, amb la fila de la societat ja `FOR UPDATE`); el llindar sol sempre
    canvia. Sense `TODO`.
  - Concurrència: totes les escriptures d'actius (també revisió i baixa) llegeixen la societat amb `entityFor` (`FOR
    SHARE`) i tancar el període (`setExpensesPeriod`) o canviar la prorrata la prenen `FOR UPDATE`; una escriptura que
    arriba mentre es tanca espera i veu la data nova (prova amb un tancament retingut).
  - `Asset` porta `periodClosedUntil` (la data de la societat, o `null`). La fitxa: una nota quan hi ha període tancat
    (què ha de ser posterior), el formulari amb els camps fiscals de només lectura i el motiu quan l'actiu hi amortitza, i
    no ofereix arxivar, restaurar ni desfer una baixa dins el període; els diàlegs posen el mínim de mes i de data. El
    servidor és qui ho comprova. El missatge de `period_closed` ara parla de despeses i d'actius.
  - **Addenda (2026-12-03), INICIAL:** convertir una despesa datada (`issue_date`) el dia de tancament o abans respon
    `409 period_closed`, encara que l'inici d'ús dels actius sigui posterior: la conversió mouria el seu cost dels
    costos del període tancat a les seves `investments` al resum. Es comprova a `convertExpenseToAssets` després de les
    altres guardes de la despesa, amb la fila de la societat `FOR SHARE` (bloquejos: despesa → societat, com les altres
    escriptures de despeses). Prova a `tests/assets-period.test.ts`.

### OR-7 — Fitxers

- **Goal:** un actiu té els seus fitxers i enllaça els justificants de la despesa.
- **Scope:** `files.owner_type = 'asset'`; pujar, llistar, baixar i retirar (reutilitzant el servei de justificants);
  llista de fitxers a la fitxa.
- **Deps:** OR-3.
- **Done means:** pujo la garantia d'un actiu, la baixo i la retiro sense que s'esborri del disc.
- **Checklist:** `tests/asset-files.test.ts`.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - El servei de justificants es generalitza a `owned-files.ts` (`FileOwner`: tipus, `open` —404 i 409 si l'arxivat no
    accepta fitxers—, `exists`, `insert`, `view`); `expense-files.ts` i `asset-files.ts` en són la configuració. Els
    justificants no canvien (mateixes rutes, codis, auditoria i proves).
  - Rutes `uploadAssetFile`, `listAssetFiles` (`includeDetached`), `downloadAssetFile` (`application/octet-stream`) i
    `detachAssetFile` (`confirm: 'destructive'`, afegida a la llista tancada de `tests/assistant.test.ts`). Sense
    `approval`. Pujar i baixar no són eines MCP (multipart i binari, com els justificants); llistar i retirar sí.
  - Un fitxer d'actiu no té origen (`files.origin` nul; `AssetFile` = `ExpenseFile` sense `origin`): un camp `origin` al
    formulari s'ignora. Mateixa política de tipus, mida (50 MB) i antivirus. No toca la `version` de l'actiu ni el període
    tancat (els fitxers no són fiscals). Un actiu arxivat no n'accepta ni en deixa retirar (`409 asset_archived`); es
    poden llistar i baixar. Auditoria `asset.file_add|file_detach` només amb `fileId` (mai el nom del fitxer).
  - La ruta genèrica `/files/{id}` no serveix fitxers d'actiu (404), i cada ruta només arriba als seus (un justificant no
    és un fitxer d'actiu ni a l'inrevés).
  - UI: `ReceiptList` amb `assetId` fa «Fitxers» a la fitxa d'actiu (sense origen ni avís de «sense justificant»; només
    lectura si està arxivat), i la línia «Ve de la despesa» hi afegeix «Justificants de compra» (enllaç a la secció de
    la despesa).

### OR-8 — Exportacions

- **Goal:** el gestor baixa el registre d'actius i el quadre.
- **Scope:** `GET /assets/register` i `GET /assets/schedule` (CSV i JSON, una sola lectura coherent com les de
  despeses); «Exporta» a la llista.
- **Deps:** OR-5.
- **Done means:** el registre de l'any quadra amb el quadre i el resum; CSV i JSON diuen el mateix; per MCP surten com
  a eines en JSON.
- **Checklist:** `tests/asset-exports.test.ts`.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Servei `asset-exports.ts` (`assetRegister`, `assetScheduleExport` i els seus CSV), una sola lectura REPEATABLE READ
    de només lectura (`snapshot`, ara exportat d'`expense-exports.ts`). Rutes `exportAssetRegister` i
    `exportAssetSchedule` (`produces: 'text/csv'` + `response`): eines MCP i de l'assistent en JSON, sense `format` a
    l'entrada. CSV `asset-register-<any>.csv` i `asset-schedule-<de>-<a>.csv`, capçaleres snake_case, `toCsv`.
  - Registre: els actius no arxivats de la societat, en ordre d'inventari. Hi entra un actiu que era en ús abans de
    l'any amb valor net a l'inici, que amortitza o es dona de baixa dins l'any, **o que s'ha comprat o comença dins
    l'any** (afegit a l'spec: si no, un actiu comprat al desembre i en ús al gener no sortiria al balanç de l'any; surt
    amb zeros i valor net = cost). En surten els donats de baixa abans de l'any i els amortitzats del tot a 0 abans.
  - Columnes: les de l'spec més `currency`, `opening_accumulated`/`opening_as_of` i `unknown`. Residual i vida vigents
    a final d'any (o el dia de la baixa). La baixa només si és dins l'any (una baixa posterior no surt al registre
    d'aquest any); el valor net final d'un actiu donat de baixa a l'any és el del dia de la baixa (no 0), així
    `accumulated_start + depreciation = accumulated_end` i `net_book_value_end = cost − accumulated_end`.
  - Desconegut: un actiu anterior en ús abans de l'any amb `opening_as_of` dins l'any o després té l'acumulat inicial
    i l'amortització de l'any buits (mai 0) i `unknown: true`; l'acumulat final és el conegut (l'anterior més les quotes
    de Whitespring). El resum de despeses del mateix any suma l'amortització coneguda més la part de Whitespring
    d'aquests actius (`accumulated_end − opening_accumulated`) i en compta tants a `unknownCount` com files marcades
    (prova).
  - Quadre: `from` i `to` obligatoris (`YYYY-MM`), com a molt 120 mesos i `to ≥ from` (si no, `400 invalid_month_range`,
    codi nou traduït). Una fila per actiu i mes de les files del seu quadre dins el rang (de l'inici a Whitespring fins
    al final de la vida o la baixa), amb `assetId`, inventari, nom, categoria, quota, acumulat, valor net i moneda.
  - UI: «Exporta» a la llista d'actius (com a despeses): any del registre (per defecte l'actual) i mesos des de / fins a
    del quadre (per defecte gener–desembre de l'any actual), enllaços de baixada CSV; un any o rang invàlid es diu en
    text en lloc de l'enllaç; amb diverses societats cal triar-ne una als filtres.

### OR-9 — Agents i assistent

- **Goal:** un agent amb la marca gestiona actius per MCP i l'assistent els troba.
- **Scope:** resums de les eines, `confirm`, instruccions MCP, sinònims de `searchTools` i frases a
  `tests/assistant-coverage.test.ts`; llistes tancades (`assistant.test`, `proposals.test`, `route-runner`).
- **Deps:** OR-8.
- **Done means:** per MCP, un agent converteix una despesa en actiu, el revisa i el dona de baixa sense proposta;
  l'assistent deixa pendent la baixa.
- **Checklist:** `tests/assets-agents.test.ts`.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Sense migració ni rutes noves. Eines MCP d'actius per a un agent amb la marca: 19 de les 22 rutes de la fase; no hi
    són `setAssetSettings` (admin i persona) ni `uploadAssetFile`/`downloadAssetFile` (multipart i binari). Cap ruta
    d'actius porta `approval` (prova sobre les 22): convertir, revisar, donar de baixa o desfer-la no mou diners.
  - Resums revisats tal com els llegeix un model: `createAsset` diu que els imports són cadenes decimals i que
    l'equip d'una despesa va per `convertExpenseToAssets`; `convertExpenseToAssets`, «capitalize», «right after
    createExpense» i el cost com a cadena decimal (també a la descripció de la fila); `reviseAsset`, `effectiveMonth`
    `YYYY-MM`; `disposeAsset`, que registra la baixa i no mou diners (la factura de venda va a part); `listAssetFiles`,
    que els fitxers s'afegeixen a l'app o amb un token HTTP (`POST /assets/{id}/files`) perquè MCP no porta fitxers;
    `exportAssetRegister`, «for the tax adviser». La resta ja deia el que calia (`version`, `YYYY-MM`, JSON com a eina).
  - Les instruccions del servidor MCP hi afegeixen el paràgraf d'actius (`convertExpenseToAssets` després de
    `createExpense` per a un equip, `createAsset` per a un d'abans, `reviseAsset`, `disposeAsset` o arxivar si és un
    error, `exportAssetRegister` i `exportAssetSchedule` per al gestor, fitxers a l'app).
  - **Canvi transversal:** un error d'una eina MCP porta també els detalls escalars de `data` (p. ex. `available`
    d'`asset_cost_exceeds_expense`, `month` de `period_locked`), que els resums prometen i abans es perdien; els
    registres i llistes (`current` de `stale`, `conflicts`) continuen fora.
  - Assistent: nucli igual (38; 32 sense la marca). Sinònims nous: actiu/actius → `asset` i `active` (també és
    l'adjectiu), immobilitzat, inventari, equip(s), portàtil(s), converteix/convertir, capitalitza(r)/capitalize/
    capitalise → `convert` + `asset`, baixa → `dispose`/`disposal`, venut/venuda, amortització(ns)/amortitza →
    `depreciation`/`schedule`, quadre → `schedule`, registre → `register`, revisa → `revise`, vida/útil → `life`,
    desfés/desfer → `undo`, fitxer(s), garantia, nou/nova → `create`; «registra» també → `register` (així «registra un
    actiu» porta `createAsset` primer). Les frases típiques porten la seva eina en primer lloc; la configuració i la
    pujada de fitxers no surten mai.
  - Proves: `tests/assets-agents.test.ts` (eines i resums, recorregut MCP sencer —despesa de l'agent, conversió amb
    reintent idempotent i límit del cost, revisió amb `stale` i avís de rang, baixa amb resultat, desfer-la, registre i
    quadre en JSON—, cap proposta i auditoria de l'agent, sense la marca `403`, i l'assistent intern que deixa pendents
    una baixa i un arxivament: confirmar-ne una l'executa com la persona, rebutjar l'altra no fa res); frases noves a
    `tests/assistant-coverage.test.ts`; `route-runner.ts` porta les rutes d'actius que s'hi fan servir. Les dates de la
    prova són passades perquè l'estat derivat d'avui (`disposed`, vida vigent) no depengui del dia d'execució.

### OR-10 — Accessibilitat, teclat i mòbil

- **Goal:** A19 per a les pantalles noves.
- **Scope:** `e2e/accounting-assets.spec.ts` (recorregut amb teclat: convertir una despesa, revisar, donar de baixa,
  exportar), vistes noves a `e2e/a11y.spec.ts`, dades a `e2e/seed.ts`, projectes a `playwright.config.ts`.
- **Deps:** OR-9.
- **Done means:** els recorreguts es fan només amb el teclat a escriptori i a 375 px, sense errors d'axe ni scroll
  horitzontal; tota la suite e2e passa (o només falla el que ja fallava a `main`).
- **Checklist:** build de producció + Playwright.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Defectes de UI corregits: a 375 px, el quadre d'una fitxa amb imports de milers feia scroll horitzontal (4 px) →
    cada fila diu només el mes (l'any és el del grup; `monthName`) i la taula de cada any desplaça dins una regió amb
    nom i focus si encara no hi cap. «Afegeix una categoria» era el mateix nom de botó a les categories de despesa i
    d'actiu de la mateixa pàgina → el d'actius diu «Afegeix una categoria d'actiu». Els avisos (toasts, compartits)
    apareixien amb un fos des d'opacitat 0 de daisyUI i el text a mig fos no tenia contrast (l'OR-3 ho va veure) → ara
    només canvien de mida, i amb moviment reduït apareixen sense animació. Res més: la resta de pantalles d'actius no
    tenia cap error d'axe, i el focus ja tornava on tocava (Esc dels diàlegs al botó que els obre, la conversió a la
    llista d'actius, la baixa a la targeta «Baixa», desfer-la a «Dona de baixa»).
  - E2E: `e2e/accounting-assets.spec.ts` (5 recorreguts, projectes `accounting-assets` 1280×900 i
    `accounting-assets-mobile` 375×812): una despesa de 3.600 € en tres actius al diàleg (afegir files, cost repartit,
    Esc torna el focus) fins a la fitxa de l'actiu; revisar la vida útil des d'aquest mes; donar de baixa amb factura de
    venda triada amb el teclat i desfer-la; filtres i «Exporta» de la llista (Esc torna el focus, el CSV es baixa); «Nou
    actiu» des de la paleta, registrat amb el teclat. 13 vistes noves a `e2e/a11y.spec.ts` × 4 (clar/fosc,
    escriptori/375 px). `e2e/seed.ts`: Exemple Serveis suggereix actius a partir de 500 €, un proveïdor d'informàtica i
    actius en cada estat (un portàtil de la Mia amb la garantia, que amortitza en el període tancat; mobiliari en ús
    d'abans amb l'acumulat al 31/12/2025; una tauleta venuda fa 20 dies amb factura; programari amortitzat del tot; dos
    monitors d'una despesa, per a les inversions del resum), i per a cada recorregut de teclat un actiu per revisar i
    una despesa per convertir (la matriu en té una que no converteix mai). Es creen abans de tancar el període.
    `insertAssetFile` (a `asset-files.ts`) és per al seed.
  - Execució: `accounting-assets*` 10/10; vistes noves de la matriu 52/52 (amb les de despeses i configuració que
    toquen, 68/68); suite completa (41,9 min) 1124 passades, 1 fallada, 5 saltades. L'única fallada és anterior a aquesta
    versió i no és d'actius: `project-move-mobile` (`409` en crear temps de la Mia que se solapa amb el del seed segons
    l'hora; la mateixa fallada que a la v0.27.0). Cap fallada nova. `bun run test` 1089 passades, 2 saltades
    (`client-documents` va fallar per temps d'espera mentre la suite e2e corria alhora; sola passa 4/4); `bun run
    typecheck` net.

### OR-11 — Docs i verificació

- **Goal:** els docs diuen el que fa la v0.28.0.
- **Scope:** `docs/product-spec.md`, `data-model.md`, `permissions.md`, `integrations.md`, `deployment.md` («Upgrading
  to v0.28.0»), `verification.md`, `decisions.md`, `roadmap.md`, AGENTS.md, changelog.
- **Deps:** OR-10.
- **Done means:** cada comportament nou té el seu lloc als docs i la verificació diu quines proves l'han cobert.
- **Checklist:** `bun run test`, `bun run typecheck`.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Docs: `product-spec.md` (secció «Comptabilitat: actius i amortitzacions (v0.28.0, construïda, sense publicar)», el
    comptable i la pestanya a «Qui» i «Comptabilitat», i «Fora del producte»: altres mètodes, deteriorament, revaloració,
    lliure amortització, regularització calculada, assentaments, llibre oficial i imputar un actiu a un projecte),
    `data-model.md` (secció «Actius» amb les tres taules, les restriccions i les dues sentències de dades de la 0049;
    `legal_entities`, `number_series`, `files` i la taula de dades), `permissions.md` (files de la taula i secció
    «Actius»), `integrations.md` (secció «Actius»: recorregut MCP, fitxers per HTTP, codis; i, a «Què poden fer», els
    detalls escalars dels errors de les eines MCP), `deployment.md` («Upgrading to v0.28.0»: migració, cap variable, què
    comprovar), `verification.md` (secció de la v0.28.0 amb un tiquet per fila i els 12 comportaments; A04, A07, A10,
    A11, A17, A19 i A20), `decisions.md` (fila de construcció de la v0.28.0), `roadmap.md`, AGENTS.md (actius directes,
    `confirm` i període tancat a la línia de comptabilitat; actius al «Fora del MVP»), changelog (Added/Changed/Notes) i
    el mapa (fase 4a construïda).
  - Afegit a criteris que la v0.27.0 també va estendre (A11, A17, A20), a més dels demanats.
  - Execució: `bun run test` (2026-12-03): 1089 correctes, 2 omeses, 1 fallada aliena, 110 fitxers. La fallada és `calendar-pull › moving the event moves the block…` (troba una feina `publish_block` pendent que no espera; depèn de l'hora, com ja deia la v0.26.0 de les proves de calendari; cap codi de calendari ha canviat en aquesta versió); sola, 7/7. `bun run typecheck` sense errors.

### Revisió del nasty judge (ronda 1, 2026-12-03)

- **L'actiu d'una despesa del període tancat no mou les inversions** (`409 period_closed`): arxivar, restaurar o
  canviar el cost d'un actiu fet d'una despesa datada dins el període tancat es refusa encara que l'actiu comenci a
  amortitzar després. Abans, arxivar-lo treia el seu cost del `capitalizedSql` i el resum del període tancat passava
  part de les inversions a cost. `assertExpensePeriodOpen` (`asset-links.ts`) mira la data de la despesa amb la fila de
  la societat `FOR SHARE` (`companyForShare`) i la de la despesa `FOR UPDATE`; la vida, el residual i els camps no
  fiscals continuen canviant si l'amortització comença al període obert.
- **La moneda d'una societat amb actius no canvia** (`409 currency_in_use`): `assertCurrencyFree` també compta els
  actius, arxivats inclosos. Abans, una societat amb només actius manuals podia passar d'EUR a USD i en reetiquetava el
  cost, l'amortització i les baixes. Resum del contracte, missatge i docs ho diuen.
- **Un cost més baix no deixa cap revisió sense import amortitzable** (`400 invalid_residual`): editar el cost (o
  qualsevol camp fiscal) comprova el residual de cada revisió desada contra el cost nou, com una revisió nova
  (`revisedSchedule` a `assets.ts`). Abans, un actiu de 1.000 amb una revisió de residual 800 acceptava un cost de 500.
- **La vista prèvia d'una edició és el quadre que quedarà:** `POST /accounting/asset-preview` accepta `assetId`
  opcional (un actiu de la mateixa societat; si no, `400 invalid_asset`) i hi aplica les revisions i la baixa desades,
  amb les mateixes validacions que l'edició (`invalid_residual`, `invalid_revision`); la resposta no canvia de forma i
  `depreciable` és, com a la fitxa, cost − residual vigent avui. `AssetForm` l'envia en editar; sense canvis de quadre
  continua mostrant el quadre desat.
- Proves: `assets-period.test.ts` (actiu d'una despesa del període tancat; moneda amb un actiu arxivat),
  `asset-disposal.test.ts` (cost per sota d'un residual revisat), `asset-preview.test.ts` (`assetId`).

### Revisió del nasty judge (ronda 3, 2026-12-03)

- **El diàleg de revisió parteix dels valors en vigor aquell mes, no dels d'avui.** Una revisió sempre és posterior a
  l'última, així que el que hi ha en vigor el mes que triïs és el de l'última revisió (encara que sigui futura) o els
  valors inicials: el mateix que aplica el servidor a un camp que no s'envia. `revisionBase` i `revisionBody`
  (`app/utils/assets.ts`) en fan el càlcul; el diàleg comença amb aquests valors, els mostra com a «En vigor aquell mes»
  i **envia sempre tots dos camps** (vida i residual), de manera que tornar a un valor anterior (p. ex. el d'avui, si hi
  ha una revisió futura) és un canvi com qualsevol altre. INICIAL: si tots dos coincideixen amb els que ja hi ha en
  vigor, el diàleg no ho envia («tots dos són els que ja hi ha en vigor aquell mes»): la revisió no canviaria res i
  quedaria per sempre a l'historial. L'API la continua acceptant. El servidor, ara que en pot rebre tots dos, només
  audita com a canviats (`fields`) els que difereixen dels valors en vigor, i només avisa d'una vida fora de rang si la
  vida canvia.
- **El consum de vida a la data d'obertura es calcula d'un cop** (`lifeConsumedThrough` a `asset-schedule.ts`): els mesos
  entre el primer i l'últim són sencers (excepte el de la baixa), així que només es calculen les fraccions dels extrems.
  Abans era un bucle mes a mes fora de `MAX_MONTHS` amb fraccions sense simplificar (d'una data del 1900 a una del 9999
  trigava segons). Les fraccions ara es simplifiquen sempre (mcd), també al bucle del quadre.
- **Dates admissibles a l'API** (INICIAL): totes les dates d'un actiu — adquisició, inici d'ús, data d'obertura, baixa i
  mes d'una revisió — han d'estar entre **1900-01-01 i 2199-12-31** (`assetDate`/`ASSET_DATE_MIN`/`ASSET_DATE_MAX` a
  `assets.ts`; també la vista prèvia i la conversió d'una despesa); fora, `400 validation_error` pel contracte Zod. Prou
  ample per a qualsevol actiu real i una obertura dècades després; més enllà és un error d'escriptura. La data de
  regularització (informativa) i la data de la despesa d'on surt un actiu no hi entren.
- Proves: `asset-schedule.test.ts` (consum de vida contra una suma mes a mes per a 500 rangs generats; 1900 → 2199 i
  1900 → 9999 en < 100 ms; vida de 1.200 mesos per dies), `assets.test.ts` (límits de dates a cada ruta),
  `asset-revise-dialog.test.ts` (valors en vigor i cos de la revisió), `asset-disposal.test.ts` (tots dos camps: només
  s'audita el que canvia).
