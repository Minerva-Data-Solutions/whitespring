# Comptabilitat 3: inici, tresoreria i navegació — spec

## Version & scope

**v0.29.0** · brief [features/accounting-treasury.md](../features/accounting-treasury.md) · mapa
[accounting](../plans/accounting/map.md).

**Dins:** R1–R6 del brief.

**Fora:** conciliació bancària, importació d'extractes i connexió bancària; conversió de moneda; personalitzar l'inici
per persona; categories d'ingrés; nòmines (fase posterior); pressupost vs real; previsions; avisos nous; res al portal.

## Decisions locked

Tiquets:
- [13 Tresoreria, gràfics i exportacions](../plans/accounting/decisions/13-tresoreria-grafics-i-exportacions.md)
  (CONFIRMAT 2026-12-01): comptes manuals amb moviments derivats; panell com el d'Akaunting pels dos criteris; ordre de
  biblioteques; registres en CSV i JSON.
- [19 Biblioteca de gràfics i inici d'Akaunting](../plans/accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md)
  (recerca): la biblioteca que entra al build i què ensenya Akaunting.
- [20 Detall de la fase de tresoreria i inici](../plans/accounting/decisions/20-detall-de-la-fase-de-tresoreria-i-inici.md):
  les 19 respostes, INICIALS per encàrrec del propietari (2026-12-03); aquí, «preg. N».
- [14 Permisos](../plans/accounting/decisions/14-permisos-de-comptabilitat.md): `canManageAccounting`.

Decisions de spec, INICIALS (el propietari va demanar que es prenguessin «pensant com penso jo», 2026-12-03):

- **Accés.** Tot passa per `requireAccounting(actor)`. Crear i editar comptes continua sent `requireAccountingAdmin` +
  `adminOnly` + `personOnly` (com avui els comptes bancaris). Moviments manuals: qualsevol amb la marca, agents inclosos,
  sense `approval` (no mouen diners: anoten); esborrar-ne un porta `confirm: 'destructive'`. Cap ruta toca projectes.
- **Navegació** (preg. 2–3). `app/layouts/default.vue`: grup nou `nav.groupAccounting` entre «Feina» i «Administració»,
  només amb `canManageAccounting`, amb Inici `/accounting` (icona pròpia), Vendes `/accounting/sales`, Despeses
  `/accounting/expenses` i Configuració `/accounting/settings`; «Comptabilitat» surt del grup d'administració. Una
  entrada és activa també a les seves fitxes (`/accounting/invoices/…` i `/accounting/quotes/…` → Vendes;
  `/accounting/expenses/…` i `/accounting/assets/…` → Despeses; `/accounting/accounts/…` → Inici). Pestanyes:
  Vendes = `invoices` · `quotes` · `catalog`; Despeses = `expenses` · `suppliers` · `recurring` · `assets`;
  Configuració = la secció d'avui sense canvis. `?tab=` i `?clientId=` funcionen igual que avui a cada pàgina.
  `/accounting?tab=X` redirigeix (`replace`) a la pàgina que té X, mantenint `clientId`; `tab=config` →
  `/accounting/settings`. Els enllaços interns (fitxes, client, paleta d'ordres, avisos, assistent) apunten a les
  adreces noves.
- **Comptes de tresoreria** (preg. 9). Es fa servir `bank_accounts` (sense reanomenar la taula ni les rutes
  `/bank-accounts`): `kind` (`bank` | `cash` | `card`, per defecte `bank`), `iban` nullable amb `CHECK` (obligatori i
  vàlid si `kind = 'bank'`), `opening_balance` (numeric(16,2), amb signe, per defecte 0) i `opening_date` (date). La
  migració posa `kind = 'bank'`, saldo 0 i `opening_date = created_at::date` als existents. A les factures només
  s'ofereixen els comptes `bank` (l'IBAN surt al PDF).
- **Moviments** (preg. 10–12). Taula nova `treasury_movements`: `legal_entity_id`, `kind` (`transfer` | `adjustment`),
  `account_id`, `to_account_id` (només transferència, diferent d'`account_id`, mateixa societat i moneda; si no,
  `400 invalid_account`), `moved_on` (date), `amount` (numeric(16,2): > 0 en una transferència; ≠ 0 i amb signe en un
  ajust), `concept` (obligatori en un ajust), `created_by`, `created_at`. Sense edició: s'esborra i es torna a crear.
  Els moviments d'un compte són, en ordre de data i de creació: cobraments (`invoice_payments.bank_account_id`, +),
  despeses pagades (`expenses.bank_account_id`, −`charged_amount` si n'hi ha, si no −`payable`; només registrades, no
  arxivades), transferències (− a l'origen, + al destí) i ajustos. Un moviment anterior a `opening_date` no compta i el
  compte en dona el nombre (`beforeOpening`). Un compte arxivat (`active = false`) conserva saldo i moviments, però no
  s'ofereix per a moviments nous (`400 invalid_account`).
- **Saldo** (preg. 11): `opening_balance` + moviments des d'`opening_date` fins a la data demanada (per defecte avui),
  a la moneda del compte. Un cobrament d'una factura en una altra moneda que el compte no hi suma i es compta a part
  (`currencyMismatch`): no es converteix.
- **Inici** (preg. 4–8), un sol endpoint, tot calculat al servidor en una lectura `REPEATABLE READ`:
  - Entrada: `legalEntityId` (per defecte la primera activa), `from` i `to` (`YYYY-MM`, com a molt 36 mesos; si no,
    `400 invalid_month_range`; per defecte de gener al mes actual), `basis` (`accrual` | `cash`, per defecte `accrual`) i
    `currency` (per defecte la de la societat).
  - **Meritació:** ingressos = `net_total` de les factures i rectificatives emeses (no anul·lades) per `issue_date`
    (les rectificatives resten); despeses = `cost` de les despeses registrades i no arxivades per `issue_date`, sense la
    part convertida en actius (com el resum de despeses) + amortització del període (`depreciationOf`); resultat =
    ingressos − despeses.
  - **Caixa:** ingressos = cobraments per `paid_on` + ajustos positius; despeses = despeses pagades per `paid_on`
    (carregat o a pagar) + ajustos negatius; les transferències no compten.
  - Les despeses només existeixen a la moneda de la societat: amb una altra moneda triada, les despeses són 0 i
    `expensesApply = false` (la UI ho diu, no ho pinta com a zero). Les despeses incompletes del període (sense canvi) no
    sumen: `incompleteExpenses` en dona el nombre.
  - Xifres: `income`, `expenses`, `result`, i a meritació `depreciation` (inclosa a `expenses`) i `investments` (part
    convertida en actius del període, informativa).
  - `months[]`: per mes, `income`, `expenses`, `result` (del criteri) i `cashIn`, `cashOut`, `net` (sempre caixa: el
    gràfic de flux de caixa).
  - `receivables` i `payables` (foto d'avui, preg. 8): `open` i `openCount`, `overdue` i `overdueCount`. Per cobrar =
    pendent de les factures emeses (`paymentState`); per pagar = `payable` de les despeses registrades, no arxivades i
    sense pagar (vençuda si `due_date` < avui). Totes dues porten `aging` (vençut de 1–30, 31–60, 61–90 i més de 90
    dies, import i nombre), com Akaunting.
  - `expensesByCategory[]` (del criteri, totes les categories amb import, de més a menys) i `incomeByClient[]` (del
    criteri, els 5 primers + «altres» com a `clientId: null`).
  - `accounts[]`: tots els comptes actius de la societat (qualsevol moneda) amb `kind`, `currency` i `balance` d'avui;
    `unassigned`: nombre de cobraments i despeses pagades del període sense compte.
  - `latest`: les 5 últimes factures emeses, les 5 últimes despeses registrades i els 5 últims cobraments (amb id, número,
    data, nom, import i estat), de la moneda triada.
  - `currencies[]`: les monedes amb alguna factura o cobrament de la societat, més la seva.
- **Gràfics** (preg. 15): **Unovis 1.8.1** (`@unovis/ts` i `@unovis/vue`, Apache-2.0), per la
  [recerca 19](../plans/accounting/decisions/19-biblioteca-de-grafics-i-inici-d-akaunting.md): components només de
  client (`*.client.vue` o `Lazy`, mai importats al servidor), carregats només a l'Inici; un connector de Vite treu el
  `maplibre-gl-worker` que no fa servir res; llicència a `NOTICE`; `--vis-*` lligades als colors del tema. Cada gràfic té títol, un resum en una frase
  (`aria-describedby`) i una taula amb les mateixes dades («Mostra les dades»); colors del tema (variables CSS) en clar i
  fosc; l'estat no és només color (llegenda amb text).
- **Exportacions** (preg. 14): `GET /invoices/register` (factures i rectificatives emeses o anul·lades d'un interval per
  data de factura: número, tipus, dates, client i NRT, base i impost per tipus, total, cobrat, pendent i estat) i
  `GET /invoice-payments/register` (cobraments d'un interval: data, factura, client, import, moneda, mètode i compte),
  totes dues amb `legalEntityId`, `from`, `to` (dates, com a molt 366 dies; si no, `400 invalid_date_range`) i
  `format=csv|json`; i `GET /bank-accounts/{id}/movements` (JSON, interval de dates, saldo corrent) amb
  `GET /bank-accounts/{id}/movements/export` (`csv|json`). Fórmules neutralitzades al CSV, com la resta.
- **Agents** (preg. 16): les rutes de lectura en JSON són eines MCP (`Accounting`); `createTreasuryMovement` és directa;
  `deleteTreasuryMovement`, `confirm: 'destructive'`. Sinònims de l'assistent: «com anem», «resum de comptabilitat»,
  «pendent de cobrar», «saldo», «transferència», «comissió del banc».
- **Auditoria:** `treasury_movement.create|delete` (tipus i compte; mai l'import ni el concepte) i
  `bank_account.update` amb els noms de camps nous.

## User stories & flows

1. **Inici.** Menú › Comptabilitat › Inici: capçalera amb societat, període (Aquest any · Aquest mes · Aquest trimestre ·
   Trimestre passat · Últims 12 mesos · Any passat · Interval), moneda i el commutador Meritació | Caixa. A sota: tres
   targetes (Ingressos, Despeses, Resultat), dues targetes (Per cobrar, Per pagar, amb el vençut destacat amb text),
   «Flux de caixa» (barres d'entrades i sortides per mes i línia del net), «Ingressos i despeses» (barres per mes i
   resultat), «Despeses per categoria» (barres horitzontals), «Ingressos per client», «Comptes» (saldo de cada compte, amb
   enllaç a la seva fitxa) i «Últims moviments» (factures, despeses, cobraments). Cada xifra porta a la llista filtrada
   (p. ex. Per cobrar vençut → Vendes › Factures amb `paymentStatus=overdue`).
2. **Compte.** Inici › un compte: saldo d'avui, saldo inicial, moviments del període amb saldo corrent, «Transferència» i
   «Ajust» (diàlegs), esborrar un moviment manual amb confirmació, «Exporta». Configuració › Comptes: crear i editar amb
   tipus i saldo inicial.
3. **Vendes i Despeses.** Les pestanyes d'avui, cadascuna a la seva entrada del menú; Vendes › Factures porta «Exporta»
   (registre de factures emeses i de cobraments).

## Architecture touchpoints

- Serveis: `server/services/accounting/treasury.ts` (comptes: saldo, moviments derivats i manuals),
  `dashboard.ts` (l'inici), `sales-exports.ts` (registres de factures i cobraments); canvis a `config.ts` (comptes) i
  als selectors de compte de cobraments i despeses.
- Contractes a `routes.ts` i `responses.ts`; handlers prims a `server/api/v1/{accounting,bank-accounts,…}`.
- UI: `app/layouts/default.vue`; pàgines `app/pages/accounting/{index,sales,settings}.vue`,
  `expenses/index.vue`, `accounts/[id].vue`; components `AccountingDashboard*`, gràfics; `AccountingSettings` (comptes).
- MCP i assistent: automàtic des dels contractes; sinònims a `server/assistant/tools.ts`.

## API

| Mètode i ruta | Què |
|---|---|
| `GET /accounting/dashboard` | L'inici (vegeu Decisions) |
| `GET /legal-entities/{id}/bank-accounts` | + `kind`, `openingBalance`, `openingDate`, `balance` |
| `POST /legal-entities/{id}/bank-accounts`, `PATCH /bank-accounts/{id}` | + `kind`, `openingBalance`, `openingDate`; IBAN opcional fora de `bank` |
| `GET /bank-accounts/{id}` | Un compte amb el saldo d'avui i `beforeOpening` |
| `GET /bank-accounts/{id}/movements` | Moviments d'un interval amb saldo corrent (JSON) |
| `GET /bank-accounts/{id}/movements/export` | El mateix, CSV o JSON |
| `POST /legal-entities/{id}/treasury-movements` | Transferència o ajust (`Idempotency-Key`) |
| `DELETE /treasury-movements/{id}` | Esborra un moviment manual (`confirm: 'destructive'`) |
| `GET /invoices/register` | Registre de factures emeses (CSV o JSON) |
| `GET /invoice-payments/register` | Registre de cobraments (CSV o JSON) |

Errors nous: `invalid_account`, `invalid_month_range` (ja existeix), `invalid_date_range` (si no existeix),
`movement_not_found` (404 com la resta).

## Schema

- `bank_accounts`: `kind`, `opening_balance`, `opening_date`; `iban` nullable amb `CHECK (kind <> 'bank' or iban is not
  null)`.
- `treasury_movements` (nova), amb `CHECK`: tipus conegut; transferència ⇔ `to_account_id` no nul i diferent, import >
  0; ajust ⇔ `to_account_id` nul, import ≠ 0 i concepte. Índexs per compte i data.
- Migració `0050_accounting_treasury` (els existents → `bank`, saldo 0, `opening_date = created_at::date`).

## Behaviors

Per ordre de risc:

1. Sense la marca, `403` a totes les rutes noves (també amb `canViewFinance` o un agent sense la marca); la pàgina és
   `404` i el menú no en té el grup.
2. L'inici quadra al cèntim amb les llistes: ingressos a meritació = suma de la base de les factures emeses del període
   (rectificatives restant, anul·lades fora); despeses = el resum de despeses del període (cost + amortització); caixa =
   cobraments + pagaments + ajustos, sense transferències.
3. Moneda: res no es converteix; amb una altra moneda les despeses no s'apliquen (i es diu), una factura en una altra
   moneda no suma a la de la societat, les despeses incompletes es compten apart.
4. Per cobrar i per pagar són d'avui i coincideixen amb els filtres `overdue` de les llistes.
5. Saldo: saldo inicial + moviments des de la data inicial; un moviment anterior no compta i es compta; una transferència
   resta a l'origen i suma al destí; esborrar-la ho desfà; cap moviment entre societats o monedes diferents.
6. Un compte de caixa o targeta no demana IBAN; un banc sí; les factures només ofereixen bancs.
7. Les adreces antigues `/accounting?tab=…` porten a la pàgina nova amb la pestanya i el client.
8. Exportacions: CSV = JSON, fórmules neutralitzades, una sola lectura, intervals limitats.
9. Agents: l'inici, els comptes, els moviments i els registres són eines; crear un moviment és directe i auditat;
   esborrar-lo l'assistent el deixa pendent.
10. Accessibilitat: cada gràfic té la taula de dades; teclat a tot arreu; 0 violacions d'axe a escriptori i 375 px, clar
    i fosc; cap scroll horitzontal.

## Build tickets

### OR-1 — Navegació

- **Goal:** Comptabilitat és un grup del menú amb quatre entrades i cada entrada és la seva pàgina.
- **Scope:** `default.vue` (grup, actiu a les fitxes, icona); pàgines `sales.vue`, `expenses/index.vue`,
  `settings.vue`; `index.vue` provisional (fins a l'OR-5) amb la redirecció de `?tab=`; enllaços interns (fitxes, client,
  paleta, avisos, assistent, e2e existents) a les adreces noves; i18n.
- **Deps:** cap.
- **Done means:** amb la marca, el menú té Comptabilitat › Inici, Vendes, Despeses, Configuració; cada pestanya d'avui
  és a la seva entrada i els enllaços antics hi porten.
- **Checklist:** prova de les redireccions (e2e); `bun run build`; e2e de comptabilitat existents adaptats.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Menú: grup «Comptabilitat» (`nav.groupAccounting`) entre «Projectes i clients» i «Empresa», només amb la marca.
    Icones noves al joc propi (`app/utils/icons.ts`): `pie` (Inici), `wallet` (Despeses) i `sliders` (Configuració, per
    no repetir l'engranatge de la Configuració de l'empresa); Vendes manté `invoice`. Cada entrada pot ser `exact`
    (Inici, només `/accounting`) i portar `also` (prefixos que també la fan activa: fitxes de factura i pressupost →
    Vendes; despeses i actius → Despeses; `/accounting/accounts` → Inici). Al carril reduït, el rètol de les quatre diu
    «Comptabilitat · …» perquè «Inici» o «Configuració» sols no s'entenen; el nom accessible és el de sempre (el grup ja
    el situa).
  - Pestanyes: un composable petit, `usePageTab(key, tabs)`, fa el que feia `/accounting`: pestanya recordada per
    navegador (`accounting.salesTab`, `accounting.expensesTab`; la clau antiga `accounting.tab` es deixa de llegir),
    `?tab=` i `?clientId=` aplicats i després fora de l'adreça. Les etiquetes de pestanya i els ids
    (`accounting-tab-…`) no canvien. Configuració és una pàgina sense pestanyes amb `AccountingSettings`.
  - `/accounting` és un Inici provisional (capçalera i «L'inici arriba aviat» amb enllaços a Vendes i Despeses) fins a
    l'OR-5. La redirecció de `?tab=` és un middleware de la pàgina (també al servidor: un enllaç antic respon amb una
    redirecció i no pinta l'Inici): manté la resta de l'adreça (`clientId`) i treu `tab` només per a `config`.
  - Enllaços: les tornades de les fitxes de despesa i d'actiu (i dels formularis nous) van a
    `/accounting/expenses?tab=…`; les de factura i pressupost, i esborrar-ne un esborrany, a `/accounting/sales?tab=…`;
    la targeta del client, a `/accounting/sales?tab=…&clientId=…`. Els avisos de despeses recurrents apunten a
    `/accounting/expenses?tab=recurring` (`recurring.ts`; els avisos ja enviats amb l'adreça antiga hi arriben per la
    redirecció). La paleta d'ordres té les quatre entrades («Comptabilitat · Inici», …). L'assistent i l'MCP no tenien
    cap adreça de pàgina.
  - i18n: `nav.groupAccounting`, `nav.accounting{Home,Sales,Expenses,Settings}` i `accounting.pages.*`; surten
    `nav.accounting`, `accounting.subtitle` i `accounting.tabs.config`, que ja no feia servir ningú.
  - e2e: `a11y.spec` visita `/accounting/sales`, `/accounting/expenses` i `/accounting/settings`; `navigation.spec` busca
    la Configuració de l'empresa dins el seu grup (n'hi ha dues); `accounting.spec` prova el grup del menú, l'entrada
    activa i les redireccions (amb `clientId`, `recurring`, `assets`, `catalog` i `config`). No s'han executat (OR-8).

### OR-2 — Comptes de tresoreria

- **Goal:** els comptes tenen tipus i saldo inicial, per API i a Configuració.
- **Scope:** migració `0050` (columnes de `bank_accounts`; `treasury_movements` ja hi pot ser per no regenerar-la);
  `config.ts` (validació d'IBAN segons el tipus); contractes i respostes; selector de compte de les factures (només
  bancs); Configuració › «Comptes» (tipus, saldo i data inicial).
- **Deps:** cap.
- **Done means:** creo un compte de caixa sense IBAN i una targeta amb saldo inicial; un banc sense IBAN respon `400`;
  els comptes existents són bancs amb saldo 0.
- **Checklist:** `tests/treasury-accounts.test.ts`; `contracts.test`; proves existents de comptes bancaris.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - Migració `0050_accounting_treasury`: `bank_accounts.kind` (per defecte `bank`), `iban` nullable,
    `opening_balance` (per defecte 0) i `opening_date` amb `DEFAULT current_date` perquè l'`ADD COLUMN … NOT NULL` passi
    amb files existents (el servei sempre la posa); al final, una sentència a mà posa `opening_date` = el dia de
    `created_at` **a la zona horària de la instància** (no `created_at::date`, que depèn de la sessió). La taula
    `treasury_movements` ja hi és (amb els `CHECK` de transferència i ajust i els índexs per compte, compte de destí i
    societat amb data), sense servei: l'OR-3 no ha de regenerar la migració si no canvia l'esquema. La prova executa la
    sentència de dades tal com surt del fitxer, com la 0049.
  - `CHECK`s nous: tipus conegut, banc ⇒ IBAN, i **només un banc pot ser el compte per defecte**
    (`bank_accounts_default_bank`): demanar `isDefault` en una caixa o una targeta és `400 validation_error`
    (`path: isDefault`, `code: bank_only`), i un compte per defecte que deixa de ser banc deixa de ser-ho (com en arxivar).
  - Un banc sense IBAN (en crear, en canviar el tipus a banc o en buidar-li l'IBAN) és `400 validation_error` amb
    `path: iban`, `code: required`: el mateix codi que un IBAN mal format, comprovat al servei perquè depèn del tipus desat.
    Caixa i targeta accepten IBAN (comprovat si n'hi ha).
  - `openingBalance` és un import amb signe (`signedMoney`, nou a `server/utils/schemas.ts`, el reutilitzarà l'ajust de
    l'OR-3); `openingDate` per defecte avui a la zona de la instància. Tots dos s'editen amb `PATCH`. L'auditoria de
    crear porta `legalEntityId`, `kind` i els noms dels camps; la d'editar, els noms dels camps (mai l'import ni l'IBAN).
  - Factures i pressupostos: `checkBankAccount` (compartit) exigeix `kind = 'bank'` (`400 invalid_bank_account`, el codi
    d'abans, amb el text ampliat) i el compte per defecte que proposen és un banc; el PDF no imprimeix un compte que ja no
    és banc (només afecta esborranys: els emesos tenen el PDF desat). Els selectors de cobraments i de pagar despeses
    continuen oferint tots els comptes actius.
  - La resposta encara no porta `balance` (ho diu l'API de la spec): arriba amb `treasury.ts` a l'OR-3.
  - Configuració › «Comptes»: tipus, IBAN obligatori només per a un banc, saldo inicial (moneda del compte) i data; la
    llista mostra el tipus i el saldo inicial; «Edita» obre el mateix formulari (abans no es podia editar un compte des de
    la UI) i només envia els camps canviats.

### OR-3 — Moviments i saldo

- **Goal:** cada compte té moviments i saldo, i es poden anotar transferències i ajustos.
- **Scope:** `treasury.ts` (moviments derivats i manuals, saldo a una data, saldo corrent, `beforeOpening`,
  `currencyMismatch`); rutes `GET /bank-accounts/{id}`, `…/movements`, `…/movements/export`, `POST
  /legal-entities/{id}/treasury-movements`, `DELETE /treasury-movements/{id}`; auditoria; pàgina
  `/accounting/accounts/[id]` amb els diàlegs.
- **Deps:** OR-2.
- **Done means:** un cobrament i una despesa pagada al compte en mouen el saldo; una transferència el mou als dos; un
  ajust negatiu el baixa; esborrar-los ho desfà; l'exportació quadra amb la llista.
- **Checklist:** `tests/treasury-movements.test.ts` (saldo, ordre, abans de l'obertura, monedes, societats, comptes
  arxivats, idempotència, permisos, agent); `contracts.test`, `assistant.test` (destructiu).
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - `server/services/accounting/treasury.ts` és l'amo dels saldos. Els moviments es llegeixen de les seves files en
    **una consulta SQL** (`UNION ALL`, mai fila per fila): cobraments (`invoice_payments.bank_account_id`, +), despeses
    `recorded` no arxivades pagades des del compte (−`charged_amount` si n'hi ha, si no −`payable`), transferències (−
    a l'origen, + al destí) i ajustos (amb signe). Saldo a un dia = `opening_balance` + els que compten des
    d'`opening_date` fins a aquell dia (abans de la data inicial: el saldo inicial); la suma la fa PostgreSQL en
    `numeric` i el saldo corrent es porta en `BigInt` cèntims. Ordre: dia, després `created_at`, després id.
  - **Moneda:** `charged_amount` i `payable` són a la moneda de la societat (spec de despeses), així que una despesa
    pagada des d'un compte en una altra moneda **no hi suma** i es compta a `currencyMismatch`; també una despesa
    incompleta (sense canvi) i sense import carregat, perquè no se'n sap l'import. Un cobrament ja exigeix la moneda de
    la factura (`currency_mismatch` en registrar-lo), així que només hi cau si després es canvia la moneda del compte.
    Els moviments manuals sempre compten (es creen a la moneda del compte).
  - `beforeOpening` i `currencyMismatch` compten **tots** els moviments del compte (no només els del període), sense
    repetir-ne cap (un d'abans de la data inicial només és `beforeOpening`). La llista de moviments només porta els que
    compten; els altres es diuen amb aquests dos números.
  - Interfície per a l'OR-4 (totes dins d'una lectura que ja tingui la transacció, p. ex. `snapshot`):
    `accountBalances(db, legalEntityId, on)` → `[{ id, name, kind, currency, balance }]` dels comptes **actius** de la
    societat per nom (qualsevol moneda, saldo a `on` a la del compte); `companyBalances(db, legalEntityId, on)` →
    `Map<id, { id, balance, beforeOpening, currencyMismatch }>` de tots els comptes (arxivats inclosos), una consulta;
    `accountMovements(db, accountId, from, to)` → `{ balanceBefore, balanceAfter, movements }` (cada moviment: `type`
    `payment | expense | transfer_out | transfer_in | adjustment`, `id`, `date`, `amount` amb signe, `balance` després,
    `concept`, `document` `{ kind, id, number }` o null, `counterAccount` `{ id, name }` o null, `createdAt`). El
    `unassigned` de l'inici (cobraments i pagaments sense compte) no hi és: és de l'OR-4.
  - Rutes: `GET /bank-accounts/{id}` (`getBankAccount`: el compte + `balance` d'avui + els dos comptadors),
    `GET /bank-accounts/{id}/movements` (`listAccountMovements`) i `…/movements/export` (`exportAccountMovements`,
    `produces: 'text/csv'` amb `response`: eina MCP en JSON) amb `from`/`to` opcionals: **per defecte els últims 90
    dies fins avui** (`to` = avui, `from` = `to` − 89), com a molt 366 (`400 invalid_date_range`, el codi de l'OR-6).
    La resposta porta el compte, el saldo i la data inicials, el període resolt, `balanceBefore` (final del dia abans de
    `from`), `balanceAfter`, els comptadors i els moviments; tot en una lectura `REPEATABLE READ`. CSV: `date, type,
    concept, document, counter_account, amount, balance, currency`. La llista de comptes (`listBankAccounts`) porta
    `balance` d'avui (`R.TreasuryAccount`, una consulta per a tots); crear i editar un compte continuen tornant
    `R.BankAccount`, sense saldo.
  - `POST /legal-entities/{id}/treasury-movements` (`createTreasuryMovement`): cos **pla**, no una unió (és el que
    millor entenen l'MCP i l'assistent), validat per `kind`: `accountId` (el compte d'un ajust o l'origen d'una
    transferència, com la columna), `toAccountId` (només transferència), `movedOn` (per defecte avui; **mai futur**:
    `400 moved_on_future`, codi nou, com els cobraments i els pagaments), `amount` (`signedMoney`; > 0 en una
    transferència, ≠ 0 en un ajust) i `concept` (obligatori en un ajust). Comptes actius de la societat, dos de diferents
    i de la mateixa moneda: si no, `400 invalid_account` (codi nou); es llegeixen `FOR SHARE`. Una data anterior a la
    inicial s'accepta i queda a `beforeOpening`. `Idempotency-Key`. Sense `approval` (és a `NOT_OUTWARD` de
    `proposals.test` perquè el cos té `amount`).
  - `DELETE /treasury-movements/{id}` (`deleteTreasuryMovement`): `confirm: 'destructive'`, `404 not_found` (el codi de
    sempre; no cal `movement_not_found`), també si el compte està arxivat (corregir un error no hi afegeix res).
  - Auditoria: `treasury_movement.create|delete` amb `legalEntityId`, `kind`, `accountId`, `toAccountId` i `movedOn`;
    mai l'import ni el concepte.
  - UI: `/accounting/accounts/[id]` (404 sense la marca): capçalera amb nom, tipus, moneda, IBAN i «Arxivat»; targeta
    «Saldo» (d'avui i inicial amb la data) amb els avisos en paraules; «Moviments» amb període (Últims 90 dies per
    defecte · Aquest mes · Aquest trimestre · Trimestre passat · Aquest any · Any passat · Interval) i una taula (data,
    moviment amb el document enllaçat, import amb signe i «Entrada/Sortida» per a lectors de pantalla, saldo), entre
    «Saldo anterior» i «Saldo al final del període»; la taula es desplaça dins la seva regió, mai la pàgina.
    «Transferència» i «Ajust» obren `TreasuryMovementDialog` (només amb el compte actiu; l'ajust tria el sentit amb
    «Entrada / Sortida» en lloc d'escriure el signe); esborrar demana confirmació. «Exporta» baixa el CSV del període.
    Configuració › Comptes enllaça cada compte a la seva pàgina i en mostra el saldo d'avui (fins a l'OR-5).
  - Risc per a més endavant: `PATCH /bank-accounts/{id}` encara deixa canviar la moneda d'un compte amb moviments (els
    cobraments passen a `currencyMismatch` i les transferències queden en una moneda que ja no és la del compte).

### OR-4 — Servei de l'inici

- **Goal:** `GET /accounting/dashboard` dona tot l'inici pels dos criteris.
- **Scope:** `dashboard.ts` reutilitzant `paymentState`, el resum de despeses, `depreciationOf` i `treasury.ts`;
  contracte i resposta.
- **Deps:** OR-3.
- **Done means:** amb un joc de factures, rectificatives, cobraments, despeses (pagades, vençudes, incompletes, amb
  actius), ajustos i transferències, cada xifra coincideix al cèntim amb el càlcul a mà, per meritació i per caixa.
- **Checklist:** `tests/accounting-dashboard.test.ts` (cada xifra, monedes, períodes, límits, permisos).
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - `server/services/accounting/dashboard.ts` (`accountingDashboard`): una lectura `REPEATABLE READ` de només lectura
    (`snapshot`); les sumes les fa PostgreSQL agrupant per mes, categoria o client (una sola consulta `UNION ALL` per a
    tots els fluxos mensuals); en JS només se sumen els mesos, en `BigInt` cèntims. Reutilitza, sense copiar: de
    `expense-exports.ts`, `countedExpenses` (registrades, no arxivades i completes per data de document),
    `expenseCostSql` (cost menys la part en actius) i `investmentsOf`, que ara fa servir també el resum de despeses;
    d'`assets.ts`, `depreciationByMonth` (nova, comparteix amb `depreciationOf` la lectura dels actius i els quadres:
    els mesos sumen al cèntim el total del resum); `paymentState` i `overdueOn` (les mateixes regles que les llistes);
    `accountBalances` de `treasury.ts`.
  - **Una factura anul·lada sí que compta a meritació.** A Whitespring una factura només s'anul·la amb la seva
    rectificativa sencera, que ja la resta el mes que s'emet: deixar fora també la factura la restaria dues vegades
    (l'any donaria −base). Així la factura suma el seu mes i la rectificativa la treu el seu, i els ingressos del període
    són exactament la base del registre de factures emeses (OR-6). Els esborranys mai. Les rectificatives ja tenen
    `net_total` negatiu (comprovat).
  - **Caixa:** cobraments de qualsevol factura de la moneda (també d'una anul·lada: els diners van entrar) i ajustos de
    qualsevol data (també d'abans de la data inicial del compte: són diners que es van moure; el saldo, en canvi, no els
    compta). Amb una altra moneda a caixa, les despeses són només els ajustos negatius dels comptes d'aquella moneda (una
    comissió en dòlars és una sortida en dòlars); a meritació, 0. `expensesApply` diu si s'apliquen els registres de
    despesa.
  - `incompleteExpenses` depèn del criteri: a meritació, les registrades sense total amb data de document al període;
    a caixa, les pagades al període sense import carregat ni a pagar. Amb una altra moneda, 0. `unknownDepreciation`:
    actius amb part de l'amortització del període desconeguda (història d'abans de Whitespring), com `unknownCount`.
  - Per cobrar i per pagar porten també `total` i `count` (obert + vençut) perquè la UI no sumi. Per pagar és sempre a
    la moneda de la societat i compta a part les despeses sense pagar d'import desconegut (`incompleteCount`). L'edat és
    dies des del venciment fins avui.
  - `expensesByCategory` són els registres de despesa (sense amortització ni ajustos, que són a `figures`): a meritació,
    categories + `depreciation` = `expenses`; a caixa, categories + `adjustmentsOut` = `expenses`. Categories amb import 0
    fora. `incomeByClient`: el nom actual del client; «altres» només si n'hi ha més de cinc.
  - `latest`: factures i rectificatives emeses o anul·lades per data de factura; despeses per data de document (només a
    la moneda de la societat; l'import és `null` si és incompleta, mai 0); cobraments per data de cobrament. `unassigned`
    compta els de tota la societat al període, de qualsevol moneda. `currencies`: les de les factures no esborrany, les
    dels comptes actius (perquè es puguin veure els ajustos d'un compte en dòlars) i la de la societat.
  - Societat per defecte: la primera activa per nom (l'ordre del selector); sense cap d'activa, la primera; cap ni una o
    un id desconegut, `404 not_found`. Una societat arxivada es pot llegir donant-ne l'id.
  - Ruta `GET /accounting/dashboard` (`accountingDashboard`, eina MCP `Accounting` automàtica). Assistent: sinònims
    `comptabilitat`, `anem`, `saldo(s)`, `pendent`, `cobrar`, `compte(s)` i paraules buides (`del`, `dels`, `les`, `com`,
    `per`, `aquest`, `tinc`…): «com anem aquest trimestre», «resum de comptabilitat», «quant tinc pendent de cobrar» i
    «saldo dels comptes» porten primer l'inici, i «cobraments del trimestre» ja porta primer el registre de cobraments.
  - Guarda de l'OR-3: `PATCH /bank-accounts/{id}` no canvia la moneda d'un compte amb algun moviment (cobrament,
    despesa —també arxivada o per confirmar—, transferència d'entrada o sortida, ajust): `409 currency_in_use` (el codi
    de la moneda de la societat; el text ara serveix per a tots dos). Registrar un cobrament i pagar una despesa llegeixen
    el compte `FOR SHARE`, perquè un canvi de moneda simultani esperi.
  - **Forma de la resposta** (per a l'OR-5b; imports en strings decimals):
    ```
    { legalEntity: { id, name, currency }, from: 'YYYY-MM', to: 'YYYY-MM', basis: 'accrual' | 'cash', currency, today,
      expensesApply: boolean,
      figures: { income, expenses, result, depreciation (null a caixa), investments (null a caixa),
                 adjustmentsIn (null a meritació), adjustmentsOut (null a meritació) },
      incompleteExpenses: int, unknownDepreciation: int,
      months: [{ month, income, expenses, result, cashIn, cashOut, net }],      // tots els mesos, 0 on no n'hi ha
      receivables: { currency, total, count, open, openCount, overdue, overdueCount,
                     aging: [{ fromDays: 1|31|61|91, toDays: 30|60|90|null, amount, count }] },
      payables: { …el mateix…, currency: la de la societat, incompleteCount },
      expensesByCategory: [{ category: { id, name }, amount }],                 // de més a menys
      incomeByClient: [{ clientId | null, name | null, amount }],               // 5 + «altres» (null)
      accounts: [{ id, name, kind, currency, balance }],                        // actius, per nom, saldo d'avui
      unassigned: { payments, expenses },
      latest: { invoices: [{ id, kind, number, date, name, amount, state: unpaid|partial|paid|overdue|cancelled|issued }],
                expenses: [{ id, number, date, name, amount | null, state: pending|paid|overdue }],
                payments: [{ id, invoiceId, number, date, name, amount, method }] },
      currencies: ['EUR', …] }
    ```
    Enllaços per a la UI: per cobrar vençut → `/accounting/sales?tab=invoices&paymentStatus=overdue`; per pagar vençut →
    despeses amb `payment=overdue`; incompletes → despeses amb `incomplete=true`.

### OR-5 — Gràfics i pàgina d'Inici

- **Goal:** la pàgina d'Inici pinta el servei amb gràfics accessibles.
- **Scope:** `@unovis/ts` i `@unovis/vue` 1.8.1 exactes (amb les quatre condicions de la recerca 19, comprovades al
  build: res d'`elkjs`, Leaflet ni MapLibre al client ni a `.output/server`; AGENTS.md › Stack); components de gràfic (barres, línia,
  barres horitzontals) amb taula de dades; `AccountingDashboard` (selectors, targetes, gràfics, comptes, últims) i
  enllaços a les llistes filtrades (les llistes accepten els filtres per l'adreça); el criteri es recorda.
- **Deps:** OR-1, OR-4.
- **Done means:** l'Inici ensenya totes les peces de la decisió 20 amb dades reals, a escriptori i a 375 px, en clar i
  fosc, i cada xifra porta a la seva llista.
- **Checklist:** `bun run build`; prova de components si cal; captura per a la revisió.
- **Fet (2026-12-03), OR-5a: gràfics.** La biblioteca i els components; la pàgina d'Inici és l'OR-5b. Decisions de
  construcció, INICIALS:
  - `@unovis/ts` i `@unovis/vue` 1.8.1 exactes (`bun.lock`), llicències a `NOTICE` (Unovis, d3, d3-ease, stylis,
    striptags, throttle-debounce; `elkjs` EPL-2.0 com a excepció de build) i fila a AGENTS.md › Stack. Només imports
    directes per subcamí (`@unovis/vue/components/grouped-bar`…, com recomana el paquet), mai els barrils: així MapLibre,
    Leaflet, three i elkjs ni tan sols entren al graf de Vite. El connector `drop-orphan-maplibre-worker` de la recerca
    queda a `nuxt.config.ts` com a xarxa per si un import futur el torna a portar.
  - Components (dades d'entrada, res de crides): `ChartMonthlyBars` (`months`, 1–3 `bars`, `line` opcional, `currency`),
    `ChartHorizontalBars` (`items` amb `label`, `amount` i `to` opcional; de més a menys en cèntims, o `keepOrder` per a
    «altres» al final) i `ChartCard` (marc comú). El marc, el resum, la llegenda i la taula es pinten també al servidor;
    el dibuix és `Chart*Plot.client.vue`, carregat amb `Lazy…`: un fragment propi (Unovis, ~138 kB min / 46 kB gzip,
    compartit) més un de cada dibuix (42 kB i 1,6 kB), que només demana la pàgina que en fa servir un. Fins que arriba,
    i a l'HTML del servidor, un espai de la mateixa alçada amb unes ratlles suaus (cap salt de maquetació).
  - Imports com a strings decimals; `app/utils/charts.ts` els passa a número només per dibuixar, i sumes, màxims i
    ordre van en cèntims (`#shared/utils/money`). Desconegut (`null`) no és 0: el mes no té barra (opacitat 0, perquè
    Unovis dibuixaria la seva barra mínima de 2 px), la línia hi deixa un buit, la taula diu «—» i el resum diu quants
    mesos no tenen dada. La línia és recta (`CurveType.Linear`): una corba suavitzada inventaria valors entre mesos.
  - Accessibilitat: títol (`h2` per defecte, `headingLevel`), resum d'una frase calculat de les dades (`summary` el
    pot substituir) lligat amb `aria-describedby` al dibuix (`role="img"` amb el títol com a nom), llegenda en text amb
    marca de barra o de línia, i «Mostra les dades» (`aria-expanded`, `aria-controls`) obre una taula real
    (`caption`, `th scope`, total) dins d'una regió amb focus que es desplaça sola si cal. El tooltip és un extra de
    ratolí, fet amb nodes de text (mai HTML: els noms són text de persones).
  - Estil «brutalisme suau»: cada sèrie és un to de la paleta (`--tone-*`: cel, rosa, sorra… o el que es demani) amb
    contorn de tinta d'1,5 px, com els blocs de la planificació (el contorn dona el 3:1 sobre el paper en clar i en
    fosc); la línia és tinta amb punts de paper. Les `--vis-*` apunten als tokens del tema a `.chart-plot` (main.css):
    el canvi de tema no redibuixa. Amb `prefers-reduced-motion` Unovis rep `duration: 0` i el tooltip no fa transició.
  - Responsiu: el dibuix omple l'amplada (ResizeObserver); amb poc espai es mostra una etiqueta de mes de cada _n_
    (44 px per etiqueta), menys marques a l'eix d'imports i noms més curts a les barres horitzontals (14 caràcters per
    sota de 480 px, 26 si no). Sense desplaçament lateral a 375 px. Mesos en català curt («gen.», «febr.»); si el
    període travessa un any, el primer mes i cada gener porten l'any.
  - Comprovat al build de producció amb els dos gràfics posats a una pàgina de prova (retirada després): cap fitxer de
    `.output/public/_nuxt` conté `elk`, `maplibre`, `topojson`, `dagre`, `graphlib` ni `three`; `leaflet` només com a
    selector CSS de l'estil global d'`@unovis/vue`; cap `maplibre-gl-worker`. A `.output/server` no hi ha cap línia de
    codi d'Unovis ni de les seves dependències: només en surten els `package.json` (cap altre fitxer), perquè la
    telemetria de Better Auth llegeix el `package.json` de cada dependència i el traçador de Nitro els copia tots (passa
    igual amb qualsevol dependència; no és cosa dels gràfics).
  - `vitest.config.ts` resol `#shared` com Nuxt, perquè les utilitats de l'app que en depenen es puguin provar.
- **Fet (2026-12-03), OR-5b: pàgina d'Inici.** Decisions de construcció, INICIALS:
  - `app/pages/accounting/index.vue` conserva el middleware de `?tab=` i pinta `AccountingDashboard` (més
    `AccountingDashboardFigure`, `…Outstanding`, `…Accounts` i `…Latest`). Només crida `GET /accounting/dashboard` i
    `GET /legal-entities` (el selector). `app/utils/dashboard.ts` només calcula els mesos de cada període i les adreces
    de les llistes (prova `tests/dashboard-period.test.ts`); cap import es suma al navegador. Per això els comptes no
    porten un total: són monedes diferents i el servidor no en dona cap.
  - Controls: societat (només amb més d'una), període (Aquest any per defecte; «Aquest any» i «Aquest trimestre»
    acaben al mes actual, com el servidor), moneda (només si `currencies` en té més d'una) i «Meritació | Caixa» com
    dos botons de ràdio natius dins un `fieldset` (fletxes, focus al control, el triat en tinta: no depèn del color),
    amb una frase sota que diu què vol dir el criteri triat (mai un tooltip, que al mòbil no es veu). L'interval és de
    mes a mes amb dos `select` (l'`input type=month` no existeix al Safari d'escriptori, i l'equip fa servir Mac),
    dels últims 6 anys; fora d'1–36 mesos ho diu i no pregunta. El criteri, el període i la societat es recorden
    (`accounting.home`, `accounting.homeEntity`); tot va a l'adreça (`period`, `from`/`to`, `basis`, `legalEntityId`,
    `currency`, només el que no és per defecte), i una adreça mana sobre el que es recordava.
  - Colors de les sèries iguals a tot arreu: entrades i ingressos = sàlvia, sortides i despeses = sorra, el resultat
    i el net en tinta; el vençut, rosa ratllat (el to d'incidència), sempre amb el text «Vençut» i la icona.
  - **A caixa, «Ingressos i despeses» és el mateix gràfic que el flux de caixa** (el servidor dona els mateixos números),
    així que només surt el flux de caixa, a tota l'amplada. Un gràfic sense cap moviment al període diu «No hi ha dades»
    en lloc de dibuixar eixos buits. Amb una altra moneda a meritació, les despeses i el resultat mensual són «—» a la
    taula (no s'apliquen), mai 0; la targeta de despeses diu «No s'hi apliquen» i per què.
  - Enllaços: per cobrar → Factures amb `paymentStatus=unpaid,partial` (opció nova «Pendents (també les vençudes)») i
    vençut amb `paymentStatus=overdue`; per pagar → Despeses amb `payment=pending` i `payment=overdue`; despeses sense
    canvi → `incomplete=true`; tot amb `legalEntityId`. A meritació, ingressos → Factures amb
    `status=issued,cancelled` (opció nova «Emeses i anul·lades») i les dates del període; despeses i cada categoria →
    Despeses amb el període (i `categoryId`); cada client → Factures del client al període. **A caixa** les llistes no
    filtren per data de cobrament o pagament: ingressos i despeses porten al flux de caixa de la mateixa pàgina, i una
    categoria o un client obren la llista sense dates (categoria amb `payment=paid`). L'antiguitat no enllaça (les
    llistes no filtren per dies de retard). Comprovat amb el build: el vençut i la categoria «Lloguer» obren la llista
    filtrada, amb «Filtres» obert, i l'adreça queda neta.
  - Llistes: `useDocumentList` aplica qualsevol filtre de la llista que vingui a l'adreça (abans només `clientId`), i
    `AccountingExpenses` igual (`useLinkFilters`), amb la resta buits i «Filtres» obert; `usePageTab` rep les claus que
    ha de treure de l'adreça. `new=1` obre «Nova factura» (botó de la capçalera de l'Inici i dels primers passos).
  - Estats: esquelets de la mateixa forma (blocs del color de les línies; el `skeleton` de DaisyUI és tinta en aquest
    tema) mentre arriba la primera resposta; en canviar un control, la vista anterior queda atenuada amb `aria-busy`
    fins que arriba la nova; un error és `LoadError` amb «Torna-ho a provar» i cap xifra; una societat sense cap factura,
    despesa ni cobrament (a la seva moneda) ensenya tres passos (comptes, primera factura, primera despesa) i els comptes
    només si en té. Una societat recordada que ja no existeix (404) torna a la per defecte.
  - `ChartCard` i les targetes de l'Inici treuen el `flex-grow` que DaisyUI dona a tots els `<p>` d'un `card-body` (feia
    que el resum d'un gràfic baix ocupés l'espai i baixés el dibuix).
  - Dades de prova (`e2e/seed.ts`): Exemple Serveis té ara un any i escaig d'activitat fictícia — 17 factures més a tres
    clients nous amb dades fiscals (cobrades, en part, pendents i vençudes de 1–30, 31–60, 61–90 i més de 90 dies; un
    cobrament a la caixa i un sense compte), despeses de cada mes (lloguer, telèfon, programari), trimestrals i puntuals
    pagades des del banc, la targeta o la caixa, una de vençuda i una per vèncer, una transferència i tres ajustos, i
    una caixa en dòlars (perquè surti el selector de moneda). Les factures s'emeten abans de la d'avui (els números
    segueixen les dates) i les despeses abans de tancar el període. L'OR-8 ha de confirmar que les proves e2e existents
    (llistes, a11y) continuen passant amb aquestes dades.
  - Captures de la revisió (escriptori 1280 i 375 px, clar i fosc, caixa, USD, any passat, interval, carregant, error,
    societat buida i els dos enllaços) a l'scratchpad de la sessió, `ui-treasury/final-*.png`.

- **Revisió UI/UX (ronda 1, 2026-12-03).** Decisions del líder sobre l'informe del jutge, INICIALS:
  - **Ordre i àmbits.** Tres seccions amb títol: «Resultat del període» (rang · societat · moneda · criteri), «Situació
    avui · 3 de desembre» (no depèn del període: «Vençut», «Per cobrar», «Per pagar», «Comptes») i «Detall del període»
    (gràfics i desglossos), i al final «Últims moviments». El resultat mana (import amb signe i una paraula: «Benefici»,
    «Pèrdua», «Saldo positiu», «Sense activitat en USD», «Només ingressos»); ingressos i despeses al costat, com a
    enllaços. «Vençut» és una targeta pròpia, la primera de «Situació avui», amb cobrar i pagar. Al mòbil el mateix
    ordre del DOM; ingressos i despeses són files compactes.
  - **Criteri i noms.** El control és «Calcula segons» amb una frase per criteri; a caixa les xifres es diuen «Entrades
    · Sortides · Saldo del període». La moneda va als títols quan una part no és la de la pàgina («Per pagar · EUR»,
    «Comptes · totes les monedes»); amb una moneda sense despeses: «—» i «No hi ha despeses registrades en USD.».
  - **API.** `GET /accounting/dashboard` afegeix `hasActivity` (el període té cap moviment a la moneda: si no, la
    societat buida ensenya els primers passos encara que tingui pendents d'abans) i `figures.recordedExpenses` (el
    total de les categories, perquè la línia de conciliació sota «Despeses per categoria» —«Despeses registrades: X.
    Amortització, a part: Y.» o els ajustos a caixa— surti del servidor). Proves a `tests/accounting-dashboard.test.ts`.
  - **Gràfics.** Cada gràfic comença amb una frase curta (el millor i el pitjor mes, o el mes que destaca) i la frase
    llarga va dins «Mostra les dades». Eix y amb valors rodons que sempre inclouen el 0 (i els negatius), una línia de
    zero marcada i etiquetes de mes alineades al trimestre (gen., abr., jul., oct.). Les categories i els clients són
    una llista HTML (nom sencer, import, barra a sota; «10 categories», «4 clients»): fora `ChartHorizontalBars`.
  - **Targetes.** Mida segons el contingut (cap `h-full`). «Dies de retard» és una taula amb columnes amb títol
    («Import pendent», «Factures»/«Despeses»); les franges buides després de l'última amb import es pleguen en una
    línia («Res amb més de 30 dies de retard»). Les xifres que enllacen (`AccountingDashboardFigureLink`) porten una
    línia «Mostra …» amb fletxa, fons en passar-hi i anell de focus. «Gestiona els comptes» és un botó; al mòbil cada
    compte és una fila (nom a l'esquerra, saldo a la dreta).
  - **Mòbil.** Els controls es pleguen en una línia de resum («Exemple Serveis · Aquest any · EUR · Meritació») amb
    «Canvia» (botó de desplegar, `aria-expanded`).
  - **Llistes.** Una llista filtrada des de l'Inici diu el seu abast («Factures vençudes · Exemple Serveis — 4 factures
    …») en lloc de l'ajuda general. Estats: error «No hem pogut carregar el resum.»; societat buida, tres punts de
    partida sense numerar (primera factura, primera despesa, comptes).
  - **Refactor de la UI.** `useDashboardQuery` (estat de la consulta fora d'`AccountingDashboard.vue`), `dayPeriod` i
    `DAY_PRESETS` (`app/utils/periods.ts`), `DayRangeFields` i `ExportMenu` (factures, despeses, actius i compte), els
    filtres de cada llista definits un cop (`app/utils/list-filters.ts`, `useAddressFilters`), i els mesos amb
    `isMonth`, `monthCount`, `lastDayOf` i `dayRangeOk` de `shared/utils/tz.ts`. Captures a l'scratchpad de la sessió,
    `ui-treasury/r2/final-*.png`.

- **Revisió UI/UX (ronda 2, 2026-12-04).** Decisions del líder sobre el segon informe (UI 7, UX 6), INICIALS; canvien
  part de la ronda 1:
  - **Moneda sense despeses.** Amb una moneda que no és la de la societat no hi ha resultat: mana «Ingressos en USD»
    («Entrades en USD» a «Cobrat i pagat»), amb «Sense ingressos en aquest període» si és 0, i «Resultat» diu
    «Resultat no disponible: les despeses es registren en EUR.». Mai un resultat de 0,00 ni un que només compti
    ingressos. Sota els controls: «La moneda filtra les factures i els cobraments. Les despeses es registren en EUR;
    els comptes mostren la seva moneda.». Totes les parts diuen la moneda: «Per cobrar · USD», «Per pagar · EUR»,
    «Factures vençudes · USD», «Despeses vençudes · EUR».
  - **Estat d'avui sota el resultat.** La targeta del resultat acaba amb una línia «Avui · Pendent de cobrar X · Vençut
    Y · Pendent de pagar X · Vençut Y» (cada part enllaça a la seva llista; «Cap import vençut» si no n'hi ha). Fora la
    targeta «Vençut»: «Per cobrar» i «Per pagar» porten la part vençuda com a crida (import, enllaç i nombre) i el
    «Desglossament per dies de retard» sense caixa pròpia (plegat al mòbil, obert des de `md`). Un costat sense res
    pendent és una línia; si només en queda un, ocupa la fila amb el desglossament al costat.
  - **Vores.** Quatre targetes amb la vora forta (resultat, «Situació d'avui», «Detall del període», «Activitat
    recent»); a dins, espai i línies fines (`ChartCard`, `AccountingDashboardBreakdown` i `AccountingDashboardAccounts`
    accepten `bare`). Les llistes de categories i clients ensenyen les sis primeres files i «Mostra'n N més».
  - **Criteri.** «Calcula segons: Facturat | Cobrat i pagat»; l'ajuda diu el nom tècnic: «Facturat (meritació):
    factures emeses i despeses per la data del document.» / «Cobrat i pagat (caixa): entrades i sortides per la data
    del cobrament o del pagament.». El resultat es diu «Resultat positiu» / «Resultat negatiu» (amb el signe).
  - **Gràfics.** Barres positives soles (ingressos/entrades amb el to fort `chartFill(…, true)`, despeses/sortides
    sorra) i, a sota, alineat (mateixos mesos, marges fixos i domini x), un gràfic petit del resultat o saldo net en
    barres amb signe i línia de zero. Un mes triat (l'últim amb moviment; «‹ ›», el desplegable de mesos o un clic a la
    barra) queda ombrejat i la llegenda en diu els valors (regió `aria-live`), així es llegeix amb teclat i amb el dit.
    Per sota de 480 px el flux de caixa només dibuixa el saldo net (les entrades i sortides, a la llegenda i a la
    taula). La taula diu la moneda a cada columna. Els dos gràfics van un sota l'altre fins a `2xl`.
  - **Comptes.** Cada compte és un sol enllaç amb «Mostra els moviments ›»; el botó és «Configura els comptes».
  - **Vocabulari.** «Activitat recent» (abans «Últims moviments»); sota les categories, «Despeses del període: X.»
    (Facturat) o «Despeses pagades: X.» (Cobrat i pagat); «Moviments» només per als del compte. «Situació d'avui»,
    «Import pendent de cobrament/pagament de …».
  - **Estats.** Mentre arriba una vista nova, «S'està actualitzant…» (visible) en lloc del rang que ja no és; l'error
    conserva tots els controls, moneda inclosa (les monedes de l'última resposta); una societat sense res només
    ensenya el selector de societat i els tres punts de partida. Els esquelets tenen la forma nova.
  - **Dates.** `DateRangeText` diu en paraules l'interval de dates natives («Del 6 de setembre al 4 de desembre del
    2026») a la pàgina del compte, a les exportacions (`DayRangeFields`) i als filtres de factures i despeses; el camp
    natiu segueix l'idioma del navegador. `<html lang="ca">` ja hi era.
  - **Compte al mòbil.** El saldo anterior i el final sempre amb import (a la columna de l'import); cada moviment diu
    «Saldo: X» sota l'import i la data sobre el concepte, sense desplaçament lateral.
  - **Concurrència.** `createTreasuryMovement` bloqueja la societat (`FOR SHARE`) abans dels comptes, el mateix ordre
    que la configuració: registrar un moviment mentre s'edita el compte ja no fa un deadlock (prova a
    `tests/treasury-movements.test.ts`). Cobrar una factura o pagar una despesa no toca la fila de la societat.

- **Revisió UI/UX (ronda 3, 2026-12-04).** Decisions del líder sobre el tercer informe (UI 7, UX 6) i la revisió de
  codi, INICIALS; canvien part de la ronda 2:
  - **Enllaços compartits.** Una adreça amb algun paràmetre de l'Inici és una vista sencera: el que no diu és el
    valor per defecte, no el que el navegador recordava (`dashboardViewFromQuery`). L'adreça que escriu la pàgina diu
    sempre la societat efectiva, el període (amb `from` i `to` si és un interval) i el criteri; la moneda, si no és la
    de la societat (`dashboardQueryOf`; proves a `tests/dashboard-period.test.ts`).
  - **Resultat.** L'etiqueta continua sent «Resultat»; just sota l'import, «Ingressos menys despeses, amortització
    inclosa.» (Facturat) o «Entrades menys sortides.» (Cobrat i pagat). Les despeses sense import (falta el canvi) i
    l'amortització desconeguda s'avisen al costat del resultat, amb l'enllaç.
  - **Sense la línia «Avui».** Fora de la targeta del resultat (repetia «Situació d'avui», que ve just després).
  - **Dies de retard.** El «Desglossament per dies de retard» queda plegat també a l'escriptori; el vençut, el seu
    import i l'enllaç sempre es veuen. Si només hi ha un costat pendent, la part vençuda va a la seva dreta.
  - **Mes triat.** Una frase pròpia sota «‹ mes ›»: «Desembre del 2026: ingressos 3.510,00 € · despeses 11.403,86 € ·
    resultat −7.893,86 €» (a caixa, «entrades … · sortides … · variació …»), regió `aria-live`; la llegenda només té
    noms i colors. El mes triat té una banda més fosca i l'etiqueta de l'eix en negreta.
  - **Gràfic del resultat.** Més alt (≈ 40 % del principal), amb títol propi «Resultat mensual» («Variació de caixa
    mensual · Entrades menys sortides» al flux de caixa) i marques només al mínim, al 0 i al màxim. Sense agregar per
    trimestres: els gràfics són per mes; amb molts mesos les barres s'estrenyen (menys espai entre grups), mai amb
    desplaçament lateral. Al mòbil, el flux de caixa només dibuixa la variació, amb el títol i «Entrades menys
    sortides» a sobre; les entrades i les sortides del mes són a la frase del mes.
  - **Categories.** «Despeses per categoria» amb el subtítol «Sense amortització» (a caixa, «Sense comissions ni ajustos
    dels comptes», si n'hi ha) i, a sota, la conciliació amb el total: «Per categoria 27.012,97 € + amortització
    1.091,25 € = despeses 28.104,22 €» (tot del servidor: `recordedExpenses`, `depreciation` o `adjustmentsOut`,
    `expenses`; cap camp nou). Sense categories però amb amortització: «No hi ha despeses registrades per categoria. El
    total del període és amortització.».
  - **Activitat recent.** Subtítol «Els últims documents, sigui quin sigui el període.» amb la societat i la moneda.
  - **Sense activitat al període** (típicament en una altra moneda): tot el «Detall del període» és una línia, «No hi
    ha ingressos ni cobraments en USD en aquest període. Les despeses es registren en EUR.»; «Situació d'avui», els
    comptes i l'activitat recent es queden.
  - **Càrrega.** Només s'atenuen el resultat i el detall del període («Situació d'avui» i l'activitat recent, només si
    canvia la societat o la moneda); al costat del títol, «S'està actualitzant… Es mostren les dades anteriors.».
  - **Compte al mòbil.** Una llista en lloc de la taula: la data, la descripció i el document a tota l'amplada, una
    línia «Import −268,50 € · Saldo 21.436,88 €» i el botó d'esborrar a part, al final de la fila.
  - **Vocabulari i accions.** «Variació de caixa» (el net d'entrades i sortides del període o del mes) en lloc de
    «Saldo net» i «Saldo del període»; «Saldo» només per als comptes. Ajuda del criteri: «Facturat: segons la data de
    les factures i les despeses.» / «Cobrat i pagat: segons la data dels cobraments i els pagaments.». «Nova factura» és
    el botó principal i «Nova despesa» el secundari, com a les llistes.
- **Revisió UI/UX (ronda 4, 2026-12-04).** Decisions del líder sobre el quart informe (UI 7, UX 6) i la revisió de
  codi, INICIALS; canvien part de la ronda 3:
  - **Primers passos.** Només quan la societat no té cap document, res pendent, cap activitat al període i cap compte
    amb saldo (`isFirstSteps` a `app/utils/dashboard.ts`, amb proves a `tests/dashboard-period.test.ts`). Un compte amb
    saldo ja ensenya l'Inici sencer, amb tots els controls; sense saldo, els primers passos ensenyen els comptes que hi
    hagi.
  - **Comptes.** Files planes, sense targetes dins la targeta: icona, nom, «Caixa · EUR», el saldo a la dreta i una
    fletxa; tota la fila és l'enllaç als moviments. Se'n veuen tres i «Mostra els N comptes» (botó de desplegar) la
    resta; un compte en negatiu es veu sempre, també plegat, amb «En negatiu».
  - **Resultat.** Sota l'import: «Ingressos menys despeses del període, amb amortització. No és el saldo dels
    comptes.» (a caixa, «Entrades menys sortides del període. No és el saldo dels comptes.»). El control es diu
    «Criteri de càlcul»; l'ajuda, «Facturat: segons la data dels documents.» / «Cobrat i pagat: segons la data dels
    cobraments i els pagaments.».
  - **Flux de caixa al mòbil.** Un commutador «Entrades i sortides | Variació neta» (dos botons de ràdio; per defecte
    la variació); la frase del mes i la taula tenen totes les sèries en tots dos casos.
  - **Gràfic del resultat.** Marques regulars d'un pas rodó amb el 0 (com a molt quatre), la línia del 0 més gruixuda
    i, al mòbil, 40 px més d'alçada (que treu al principal). El mes triat també es veu a les barres (contorn més
    gruixut), no només a la banda. Cada mes té etiqueta si hi cap («gen.» o, estret, la inicial «g f m a…»); si no, un
    de cada dos (`chartMonthAxis`).
  - **Intervals de més de 12 mesos.** El dibuix ensenya 12 mesos (per defecte, els últims) amb «‹ Gràfic: gener –
    desembre del 2026 ›»; el mes triat hi és sempre (`chartWindowStart`). Les xifres de dalt, la frase i la taula són
    de tot l'interval.
  - **Jerarquia.** Només el resultat i «Situació d'avui» tenen la vora forta; «Detall del període» i «Activitat
    recent» són targetes discretes (una línia fina, `.card-quiet`).
  - **Categories i clients.** Cada fila és un sol enllaç (nom, import, barra i fletxa), amb `hover` i focus visible; el
    nom accessible comença per «Mostra les despeses de Lloguer» / «Mostra les factures de Client Exemple» i acaba amb
    l'import.
  - **Activitat recent.** L'import d'una factura diu «Total 627,00 €» i, si encara en queda part per cobrar, «Pendent
    429,30 €» a sota: `latest.invoices[].pending` és un camp nou de `GET /accounting/dashboard` (compatible), calculat
    com a la llista de factures (`paymentState`; 0 si està cobrada o anul·lada, `null` en una rectificativa).
  - **Càrrega.** Mentre arriba la resposta, els subtítols del bloc que es manté diuen «Dades anteriors: gener –
    desembre del 2025» i l'estat, «Carregant el trimestre passat…» (el període que s'ha demanat). «Situació d'avui» es
    manté sencera si no canvien la societat ni la moneda.
  - **Textos.** «Falta una part de l'amortització d'1 actiu; el resultat no la inclou.» (plural: «de 3 actius»);
    «700,00 € corresponen a compres registrades com a actius; la despesa es reconeix a poc a poc amb l'amortització.»;
    sota els gràfics, «Mostra la taula mensual».
- **Revisió UI/UX (ronda 5, 2026-12-04).** Decisions del líder sobre el cinquè informe (UI 7, UX 7) i la revisió de
  codi, INICIALS; l'última ronda abans de publicar. Canvien part de la ronda 4:
  - **Primers passos, del servidor.** `GET /accounting/dashboard` torna `firstSteps` (camp nou, compatible): la societat
    no té cap factura (esborranys inclosos), despesa, cobrament ni moviment de tresoreria, de cap moneda, ni cap compte
    amb saldo inicial. No depèn del període ni de la moneda: uns ajustos d'anys enrere que es compensen ja no amaguen
    els controls. La UI només el llegeix (fora `isFirstSteps`).
  - **Activitat per registres.** `hasActivity` compta els registres del període (els recomptes de `monthlyFlows`), no
    els imports: una factura de 100 € i la rectificativa de −100 € del mateix mes són activitat. Cada mes porta
    `accrualCount` (factures, rectificatives i despeses) i `cashCount` (cobraments, despeses pagades i ajustos).
    Proves a `tests/accounting-dashboard.test.ts`.
  - **Resultat.** Sense la insígnia «Resultat positiu / negatiu» (el signe ja ho diu). Just sota l'explicació, només si
    n'hi ha: «Vençut: 6.569,00 € per cobrar · 355,30 € per pagar», cada part un enllaç a la llista de vençudes.
  - **Comptes.** El servidor els ordena: el compte per defecte, els que estan en negatiu, els de la moneda triada i
    després els altres, cadascun pel saldo més gran (en valor absolut), i pel nom si empaten. Plegats, tres i els
    negatius; el botó diu «Mostra'n N més».
  - **Mòbil.** Ingressos i despeses en una fila de dues columnes sota el resultat; el que compten va darrere «Com es
    calcula?» (els avisos es veuen sempre). Fora del mòbil hi són sempre. Al mòbil no surten les explicacions que
    repeteixen els blocs (la de «Situació d'avui», la de per cobrar i per pagar i la dels comptes).
  - **Criteri de caixa.** «Pagaments per categoria» i «Cobraments per client» (els enllaços de les categories, «Mostra
    les despeses pagades de Lloguer»); ajuda: «Cobrat i pagat: segons la data en què has cobrat o pagat.».
  - **Commutador del flux de caixa al mòbil.** Cada opció dibuixa només el seu gràfic: «Entrades i sortides», les
    barres; «Variació neta», la variació.
  - **Eix dels mesos.** Sense inicials: si no hi cap cada mes, un de cada dos del calendari («gen., març, maig, jul.,
    set., nov.»), o cada trimestre o semestre; totes les barres hi són (`chartMonthAxis`).
  - **Frase dels gràfics.** Només compten els mesos amb moviment (els recomptes del servidor; l'amortització, pel seu
    import): un mes sense res mai és «el pitjor». Els empats es diuen («el pitjor, 3 mesos amb 0,00 €»); el mateix
    import a tots, una frase («2 mesos amb +7,00 €»); un sol mes, «Només hi ha moviment un mes, novembre: …».
  - **Error.** L'Inici és una sola petició: «No hem pogut carregar l'Inici.» i «Torna-ho a provar. Els filtres es
    queden com estan.», amb el botó i els controls.
- **Polit final (ronda 6, 2026-12-04).** Decisions del líder sobre el sisè informe (codi sense trobades; UI 7, UX 7),
  INICIALS:
  - **Resultat provisional.** Si el resultat deixa fora alguna cosa (despeses sense canvi de moneda, o amortització
    desconeguda a meritació), el títol és «Resultat provisional» («Variació de caixa provisional» a caixa) i just sota
    l'import, per a cada buit: «Falta amortització per incloure; el resultat pot disminuir.» amb «Revisa els actius»
    (la llista d'actius filtrada per la societat: no hi ha filtre d'«amortització desconeguda»), i «Falta el canvi de
    moneda de N despeses; el resultat pot disminuir.» amb «Revisa les despeses» (les incompletes).
  - **Eix dels mesos.** El mes triat sempre té etiqueta; la del costat que hi toparia s'amaga
    (`chartMonthTicks(…, selected)`). El mateix als dos gràfics.
  - **Cobraments sense compte.** L'avís diu l'abast de moneda: «Hi ha 2 cobraments en EUR del període sense compte
    assignat.», o «En totes les monedes, …» si n'hi ha de més d'una. `unassigned.currencies` (camp nou, compatible):
    les monedes d'aquests cobraments (la de la factura) i despeses pagades (la del document).
  - **Llistes obertes des de l'Inici.** El període del subtítol porta l'any: «1 de gener – 31 de desembre del 2026», i
    els dos anys si n'abasta dos.
  - **Esborrar un moviment.** El nom del botó d'una transferència diu l'altre compte («Esborra la transferència a Caixa
    de l'oficina del 15 d'oct.»). La confirmació d'una transferència diu els dos comptes («Comptes: Compte principal →
    Caixa de l'oficina») i que canvien els dos saldos; la d'un ajust, que canvia el saldo del compte.
  - **Fitxa del compte.** Esborrar és un botó amb vora (44 px al mòbil, al final de la fila, al costat de l'import;
    «Esborra», amb text, a l'escriptori), amb el nom «Esborra l'ajust del 4 de des.: Comissió» / «Esborra la
    transferència del 4 de des.: Transferència a Caixa».
  - **Llistes obertes des d'una xifra.** Si els filtres vénen d'un enllaç, el títol de la targeta és el que mostra
    («Factures vençudes», «Factures de Botiga», «Despeses de Lloguer») i a sota la societat, les dates i quantes n'hi
    ha; les llistes sense enllaç no canvien.

### OR-6 — Exportacions de vendes

- **Goal:** el registre de factures emeses i el de cobraments surten en CSV i JSON.
- **Scope:** `sales-exports.ts`; rutes; «Exporta» a Vendes › Factures.
- **Deps:** cap.
- **Done means:** el registre d'un trimestre quadra amb les factures i els cobraments del trimestre; CSV = JSON.
- **Checklist:** `tests/sales-exports.test.ts`.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - `server/services/accounting/sales-exports.ts`: `invoiceRegister` i `paymentRegister`, cadascun en una lectura
    `REPEATABLE READ` de només lectura (el `snapshot` de les despeses) i amb `requireAccounting`. `from` i `to` són
    obligatoris; l'interval compta tots dos dies i fa com a molt 366 (un any de traspàs sencer); si no, o si `to` és
    anterior, `400 invalid_date_range` (codi nou: no n'hi havia cap de dates civils).
  - **Registre de factures:** factures i rectificatives `issued` o `cancelled` de la societat amb `issue_date` dins
    l'interval; primer les factures i després les rectificatives, cadascuna per número (`collate "C"`). Una fila per
    grup d'impost del document (tipus i percentatge, o motiu d'exempció), en l'ordre en què apareixen, com al document:
    la suma de `base` i `tax` de les línies desades, que ja porten el descompte global i l'impost repartit. El total, el
    cobrat i el pendent d'avui (`paymentState`, el mateix que la llista) només van a la primera fila de cada document,
    perquè una columna sumi (com el llibre de rebudes); l'estat de cobrament i `overdue`, a totes. El client (nom, raó
    social, NRT, país) és el congelat en emetre; la rectificativa porta el número de la factura que corregeix. Imports a
    la moneda del document, sense convertir.
  - **Forma del JSON:** `{ legalEntityId, from, to, rows, totals }`; `totals` és per moneda (documents, base, impost,
    total, cobrat, pendent i `taxGroups` amb base i impost de cada tipus o motiu entre tots els documents). El CSV són
    les `rows` (columnes `snake_case`); l'eina MCP i l'assistent reben el JSON sencer.
  - **Registre de cobraments:** cobraments de factures de la societat amb `paid_on` dins l'interval, per data i ordre
    d'entrada; client del document emès, mètode i nom del compte (buit si no es va dir). La nota interna del cobrament
    no hi surt. `totals` per moneda (nombre i import).
  - Rutes `GET /invoices/register` (`exportInvoiceRegister`) i `GET /invoice-payments/register`
    (`exportPaymentRegister`), `produces: 'text/csv'` amb `response`: eines MCP que demanen `format=json`. Nitro
    prefereix el segment fix, i `tests/route-runner.ts` ordena per especificitat: `/invoices/register` no és cap id.
  - `toCsv` (`server/services/exports.ts`) ja no neutralitza un número negatiu sencer (`-209.00`): una rectificativa
    és tota negativa i l'apòstrof la convertia en text. Qualsevol altre valor que comenci per `=`, `+`, `-`, `@`,
    tabulador o retorn es continua neutralitzant (també a les altres exportacions).
  - UI: «Exporta» a Vendes › Factures (`AccountingInvoices.vue`), com a Despeses: la societat filtrada (o l'única),
    un selector de període (Aquest trimestre per defecte · Trimestre passat · Aquest any · Any passat · Interval) i les
    dates; tocar una data passa a «Interval». Fora de 366 dies, els enllaços no surten i es diu per què.
  - Assistent: sinònims `trimestre` → quarter i `emeses`/`emesa` → issued, invoice; els resums de les rutes diuen «a
    quarter, a year». «registre de factures» i «registre de cobraments» porten primer la seva eina; «cobraments del
    trimestre» la troba, però no primera: «del» puntua com a «delete» (paraules buides: per a l'OR-7).

### OR-7 — Agents i assistent

- **Goal:** tot el nou es fa per MCP i l'assistent el troba.
- **Scope:** resums i errors dels contractes; sinònims; llistes tancades (`assistant`, `proposals`,
  `assistant-coverage`, `route-runner`).
- **Deps:** OR-3, OR-4, OR-6.
- **Done means:** un agent llegeix l'inici, els saldos i els registres en JSON, anota una transferència i l'assistent
  deixa pendent esborrar-la.
- **Checklist:** `tests/treasury-agents.test.ts`; `assistant-coverage`.
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - **Contractes** (el que llegeix el model): `accountingDashboard` diu què compta cada criteri (meritació: base de les
    factures emeses menys rectificatives per data de factura i cost de les despeses per data del document +
    amortització; caixa: cobraments + ajustos positius i pagaments + ajustos negatius pel dia que es van moure; les
    transferències mai), que els mesos porten sempre entrades i sortides de caixa i que per cobrar i per pagar són
    d'avui. `createTreasuryMovement` diu que anota i no mou diners (directa, sense proposta) i que els cobraments i les
    despeses pagades ja compten al seu compte (no s'hi tornen a anotar); `listAccountMovements` i
    `deleteTreasuryMovement`, d'on surt l'`id` per esborrar; `listBankAccounts`, que crear i editar comptes és d'un
    administrador a l'app. Els errors ja eren els que llancen els serveis; no n'ha calgut cap de nou.
  - **MCP:** les nou rutes (`accountingDashboard`, `listBankAccounts`, `getBankAccount`, `listAccountMovements`,
    `exportAccountMovements`, `createTreasuryMovement`, `deleteTreasuryMovement`, `exportInvoiceRegister`,
    `exportPaymentRegister`) són eines `Accounting` automàtiques; les tres exportacions no tenen `format` (sempre JSON).
    `createBankAccount` i `updateBankAccount` no hi són (`personOnly`): un agent rep `403 agent_not_allowed`. Les
    instruccions del servidor hi afegeixen una frase (l'inici, els comptes i moviments, la transferència o l'ajust
    directes i els registres de vendes). Per MCP un agent pot esborrar un moviment directament (com qualsevol ruta
    `confirm: 'destructive'`: la confirmació és de l'assistent intern, que té un fil on demanar-la).
  - **Assistent:** sinònims `transferencia`, `traspas`, `traspassa`, `comissio`, `ajust`… → `transfer`/`adjustment` +
    `treasury` + `movement` (porten primer `createTreasuryMovement`); `moviments` → `movement` + `list` (primer
    `listAccountMovements`); `caixa` → `cash`, `targeta` → `card`, `tresoreria` → `treasury`; `passa` → `transfer`
    («passa 500 € del banc a la targeta» la troba entre les primeres). **`banc` → `bank`** (abans `hour` + `bank`): el
    banc d'hores es continua trobant primer amb «banc d'hores» o «bossa d'hores», perquè «hores» ja és `hour`.
  - `tests/route-runner.ts` serveix també `listBankAccounts`. Detall per a l'MCP: el filtre `active` de les llistes és
    l'string `"true"`/`"false"` (com a la resta de llistes amb aquest filtre), no un booleà.

### OR-8 — Accessibilitat, teclat i mòbil

- **Goal:** les pàgines noves passen la matriu d'axe i es fan amb teclat.
- **Scope:** `e2e/accounting-treasury.spec.ts` (navegació nova, Inici, compte, transferència i ajust, exportar, només
  amb el teclat, escriptori i 375 px); vistes noves a `e2e/a11y.spec.ts`; dades a `e2e/seed.ts`.
- **Deps:** OR-1–OR-6.
- **Done means:** 0 violacions i cap scroll horitzontal a les vistes noves; els recorreguts amb teclat passen.
- **Checklist:** `bun run build && bun run test:e2e` (projectes nous i matriu).
- **Fet (2026-12-03).** Decisions de construcció, INICIALS:
  - `e2e/accounting-treasury.spec.ts`, projectes `accounting-treasury` (1280×900) i `accounting-treasury-mobile`
    (375×812): **6 proves × 2 = 12**. (1) El grup «Comptabilitat» té les quatre entrades i marca la seva a l'Inici, la
    fitxa d'un compte, Vendes, una factura, un pressupost, una despesa, «Nova despesa», un actiu i Configuració; des
    d'«Avui» el teclat arriba a l'entrada (al mòbil, darrere «Més»). Les redireccions de `?tab=` ja eren a
    `accounting.spec` i no es repeteixen. (2) Inici: període («Any passat» escrit al `select`), moneda (USD: les despeses
    «No s'hi apliquen») i «Meritació | Caixa» amb les fletxes; després de cada canvi, ingressos, despeses, resultat i
    per cobrar són els de `GET /accounting/dashboard` llegit per la prova i formatats com la pàgina (Intl, `ca`). (3)
    «Mostra la taula mensual» del flux de caixa obre una taula d'una fila per mes; la categoria més gran, des de la taula del
    seu gràfic, obre Despeses amb «Filtres» obert i la categoria triada; «Per cobrar › Mostra les vençudes» obre
    Factures amb `overdue` i tantes files com diu l'API. (4) Dos comptes de caixa per execució (fets per API), un obert
    des d'Inici › Comptes: transferència i ajust per diàleg (Esc tanca i torna el focus, 12 tabulacions no en surten),
    els dos saldos canvien, l'ajust s'esborra amb confirmació (el focus va a «Moviments»), «Exporta» porta els últims 90
    dies i el CSV té la transferència. (5) Configuració › Comptes: una caixa sense IBAN amb saldo inicial, i editada. (6)
    Vendes › Factures › «Exporta»: els dos registres porten la societat i el trimestre, i «Any passat» els canvia.
  - Les proves de l'Inici busquen per rol i nom (regions amb el nom de la xifra, ràdios, botons, enllaços) i comparen
    amb l'API, mai per l'ordre de les targetes: el redisseny de l'Inici no les ha de trencar si conserva els controls,
    els noms de les xifres, els enllaços i les taules.
  - `e2e/a11y.spec.ts`: **13 vistes noves × 4** (escriptori i 375 px, clar i fosc): Inici a meritació, a caixa, en USD
    i amb totes les taules obertes; una societat sense res i una càrrega fallida (l'API la respon la prova i s'hi arriba
    des del navegador: no cal una segona societat a les dades, que hauria amagat «Exporta» de les llistes); la fitxa
    d'un compte i els seus diàlegs de transferència i d'ajust; Configuració › Comptes editant la caixa; Vendes amb
    «Exporta» obert; i les dues llistes que obre una xifra, amb els filtres oberts. Despeses i Configuració ja hi eren.
  - Dades: `e2e/seed.ts` només afegeix `mainAccountId` a l'estat; les de l'OR-5b no han trencat cap prova existent.
  - Errors trobats i arreglats: (a) a 375 px la **fitxa d'un compte** es desplaçava 81 px de costat: l'`sr-only`
    («Accions») de la capçalera de la taula sortia de la regió desplaçable; ara la regió és `relative`. (b) Amb «Mostra les
    dades» obert, una taula ampla eixamplava la targeta del gràfic dins la graella i la pàgina es desplaçava 98 px:
    `ChartCard` posa la regió de la taula `w-0 min-w-full` (no compta per a l'amplada de la targeta) i `relative`. (c) Els
    botons d'esborrar dos moviments del mateix dia tenien el mateix nom («Esborra el moviment del …»): ara hi diuen quin
    és (`… : Ajust · Comissió …`).
  - Comprovació del build a `e2e/global-setup.ts` (corre amb qualsevol execució de Playwright, també `test:e2e`): falla
    si algun fitxer de `.output/public/_nuxt` conté `elkjs`, `maplibre` o `leaflet`, tret dels selectors CSS
    `[data-vis-leaflet-…]` de l'estil global d'`@unovis/vue`; sense build també falla, amb el missatge de construir-la.
  - Execucions (base `whitespring_e2e_treasury`, port 3330): projectes nous 15/15 (amb el `setup`); matriu d'axe de
    totes les vistes de comptabilitat (73 vistes × 4) 286/292 a la primera passada (les 6 que fallaven: la vista en USD
    esperava un gràfic dibuixat i no n'hi ha cap, i l'error (b) a 375 px), i després de l'arreglament les 13 vistes noves
    × 4 i els projectes nous 67/67 (amb el `setup`); `accounting`, `accounting-expenses`, `accounting-assets`, `navigation` i `accounting-treasury` (cada
    un a escriptori i mòbil) 103/103. Per encàrrec del coordinador, la suite completa no s'ha executat en aquest tiquet:
    es fa una sola vegada després del redisseny de l'Inici.

### OR-9 — Docs i verificació

- **Goal:** la documentació viva diu el que fa la v0.29.0.
- **Scope:** `product-spec`, `data-model` (0050), `permissions`, `integrations`, `deployment` («Upgrading to
  v0.29.0»), `verification`, `decisions`, `roadmap`, AGENTS.md (stack si hi ha dependència nova), changelog, mapa.
- **Deps:** la resta.
- **Done means:** cada comportament de dalt té la seva prova a `docs/verification.md`.
- **Checklist:** suite completa i tipus.
