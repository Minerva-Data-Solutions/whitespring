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

### OR-2 — Comptes de tresoreria

- **Goal:** els comptes tenen tipus i saldo inicial, per API i a Configuració.
- **Scope:** migració `0050` (columnes de `bank_accounts`; `treasury_movements` ja hi pot ser per no regenerar-la);
  `config.ts` (validació d'IBAN segons el tipus); contractes i respostes; selector de compte de les factures (només
  bancs); Configuració › «Comptes» (tipus, saldo i data inicial).
- **Deps:** cap.
- **Done means:** creo un compte de caixa sense IBAN i una targeta amb saldo inicial; un banc sense IBAN respon `400`;
  els comptes existents són bancs amb saldo 0.
- **Checklist:** `tests/treasury-accounts.test.ts`; `contracts.test`; proves existents de comptes bancaris.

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

### OR-4 — Servei de l'inici

- **Goal:** `GET /accounting/dashboard` dona tot l'inici pels dos criteris.
- **Scope:** `dashboard.ts` reutilitzant `paymentState`, el resum de despeses, `depreciationOf` i `treasury.ts`;
  contracte i resposta.
- **Deps:** OR-3.
- **Done means:** amb un joc de factures, rectificatives, cobraments, despeses (pagades, vençudes, incompletes, amb
  actius), ajustos i transferències, cada xifra coincideix al cèntim amb el càlcul a mà, per meritació i per caixa.
- **Checklist:** `tests/accounting-dashboard.test.ts` (cada xifra, monedes, períodes, límits, permisos).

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

### OR-6 — Exportacions de vendes

- **Goal:** el registre de factures emeses i el de cobraments surten en CSV i JSON.
- **Scope:** `sales-exports.ts`; rutes; «Exporta» a Vendes › Factures.
- **Deps:** cap.
- **Done means:** el registre d'un trimestre quadra amb les factures i els cobraments del trimestre; CSV = JSON.
- **Checklist:** `tests/sales-exports.test.ts`.

### OR-7 — Agents i assistent

- **Goal:** tot el nou es fa per MCP i l'assistent el troba.
- **Scope:** resums i errors dels contractes; sinònims; llistes tancades (`assistant`, `proposals`,
  `assistant-coverage`, `route-runner`).
- **Deps:** OR-3, OR-4, OR-6.
- **Done means:** un agent llegeix l'inici, els saldos i els registres en JSON, anota una transferència i l'assistent
  deixa pendent esborrar-la.
- **Checklist:** `tests/treasury-agents.test.ts`; `assistant-coverage`.

### OR-8 — Accessibilitat, teclat i mòbil

- **Goal:** les pàgines noves passen la matriu d'axe i es fan amb teclat.
- **Scope:** `e2e/accounting-treasury.spec.ts` (navegació nova, Inici, compte, transferència i ajust, exportar, només
  amb el teclat, escriptori i 375 px); vistes noves a `e2e/a11y.spec.ts`; dades a `e2e/seed.ts`.
- **Deps:** OR-1–OR-6.
- **Done means:** 0 violacions i cap scroll horitzontal a les vistes noves; els recorreguts amb teclat passen.
- **Checklist:** `bun run build && bun run test:e2e` (projectes nous i matriu).

### OR-9 — Docs i verificació

- **Goal:** la documentació viva diu el que fa la v0.29.0.
- **Scope:** `product-spec`, `data-model` (0050), `permissions`, `integrations`, `deployment` («Upgrading to
  v0.29.0»), `verification`, `decisions`, `roadmap`, AGENTS.md (stack si hi ha dependència nova), changelog, mapa.
- **Deps:** la resta.
- **Done means:** cada comportament de dalt té la seva prova a `docs/verification.md`.
- **Checklist:** suite completa i tipus.
