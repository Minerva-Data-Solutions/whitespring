# La pàgina d'inici d'Akaunting (3.x)

Recerca per a la pàgina d'inici del mòdul de comptabilitat. Font: codi d'`akaunting/akaunting` a `master` (última versió publicada: 3.3.2, 2026-11-20) i el centre d'ajuda. Data: 2026-12-03.

## Resum

- La pàgina d'inici és un **tauler de widgets** per usuari (`Dashboard`), amb una tira de pestanyes si l'usuari en té més d'un. Si no en té cap, se'n crea un amb els widgets `core`.
- **Set widgets per defecte, en aquest ordre:** Receivables, Payables, Cash Flow, Profit & Loss, Expenses By Category, Account Balance i Connect Bank Accounts (publicitat de l'app de pagament Bank Feeds). Currencies existeix, però surt de la llista per defecte.
- **Receivables / Payables:** el que falta cobrar o pagar **a final d'avui** (no depèn del rang de dates), separat en *Open* (no vençut o venç avui) i *Overdue*, amb barra de proporció i un desplegable d'antiguitat (1-30, 31-60, 61-90, >90 dies).
- **Cash Flow:** criteri de **caixa**. Transaccions d'entrada i de sortida per data de cobrament o pagament, sense traspassos, agrupades per mes: columnes d'entrades i de sortides, línia de benefici i tres xifres resum.
- **Profit & Loss:** criteri de **meritament**. Factures i factures de proveïdor per data d'emissió (sense esborranys ni cancel·lades), més transaccions sense document; columnes d'ingressos i de despeses per mes.
- **Expenses By Category:** gràfic de donut amb les 6 categories de despesa més grans (transaccions pagades dins el rang).
- **Account Balance:** saldo actual de 5 comptes bancaris, cadascun **en la seva moneda** (és l'únic widget que no converteix). No depèn del rang.
- **Rang de dates** global a la capçalera (per defecte, l'exercici en curs), amb 9 dreceres: setmana, mes, trimestre i exercici actuals, exercici fins avui, i setmana, mes, trimestre i exercici anteriors.
- **Moneda:** tots els widgets de diners, excepte Account Balance, **converteixen a la moneda per defecte** amb el tipus de canvi desat a cada document o transacció. Whitespring no converteix: els totals han d'anar per moneda.
- Cada widget té el títol, una descripció d'una línia i **«View Report»**, que porta a un informe sencer, no a una llista filtrada. Afegir, editar (nom, amplada 25/33/50/100 %, ordre, límit) i esborrar widgets depèn de permisos.

## 1. Widgets per defecte

**Quin conjunt.** `Utilities\Widgets::$core_widgets` = Receivables, Payables, CashFlow, ProfitLoss, ExpensesByCategory, AccountBalance i Currencies. Quan es crea un tauler amb `default_widgets = 'core'`, `optimizeCoreWidgets()` treu l'últim (Currencies) i hi posa `BankFeeds`. El seeder `database/seeds/Dashboards.php` crea exactament la mateixa llista de 7. El centre d'ajuda hi coincideix i hi compta el selector de dates com a vuitena «secció». L'ordre és el camp `sort` (1..7). Les amplades per defecte són del 50 %, menys Cash Flow (100 %). Per tant, a escriptori surten de dos en dos: Receivables | Payables, Cash Flow a tota l'amplada, Profit & Loss | Expenses by Category, Account Balance | Bank Feeds.

| # | Widget (`App\Widgets\…`) | Què mostra | Com es calcula | Criteri | Període |
|---|---|---|---|---|---|
| 1 | **Receivables** | «Total unpaid invoices: X», barra *Open* vs *Overdue* (taronja/vermell), imports *Open* i *Overdue*. *Overdue* és un botó que obre el desglossament 1-30 / 31-60 / 61-90 / >90 dies | Factures de client `accrued()` (excloses `draft` i `cancelled`) no pagades, o pagades amb algun cobrament posterior a avui. Saldo = import − cobraments amb data fins avui, calculat en la moneda del document i després convertit. Dies de retard = `due_at` → avui; ≤ 0 = *Open*, la resta = *Overdue* per trams | Pendent de cobrament (documents) | **A final d'avui; ignora el rang** (canvi del 2026-09, commit `00236e0`) |
| 2 | **Payables** | El mateix, per a factures de proveïdor («Total unpaid bills») | Igual, amb `Document::bill()` | Pendent de pagament | A final d'avui; ignora el rang |
| 3 | **Cash Flow** | Gràfic ApexCharts: columnes *Incoming* (verd) i *Outgoing* (rosa, en negatiu) apilades i una línia *Profit* (lila). Al costat, tres xifres abreujades (p. ex. «12,5K») amb l'import exacte en un tooltip: Incoming − Outgoing = Profit | `Transaction::income()` / `expense()` amb `paid_at` dins el rang, `isNotTransfer()`. Cada import es converteix amb `getAmountConvertedToDefault()`. Benefici del mes = entrades − \|sortides\| | **Caixa** | Rang del tauler, per mesos (`period=month`; el codi també accepta trimestres) |
| 4 | **Profit & Loss** | Gràfic de barres, *Income* vs *Expense* per mes. Descripció: «inclou factures i factures de proveïdor no pagades» | Ingressos = factures `accrued()` per `issued_at` + transaccions d'ingrés sense document (`isNotDocument`, sense traspassos) per `paid_at`. Despeses = el mateix amb factures de proveïdor. `Recurring::reflect` hi afegeix les repeticions futures de documents i transaccions recurrents dins el rang | **Meritament** (documents per data d'emissió) | Rang del tauler, per mesos |
| 5 | **Expenses By Category** | Donut amb llegenda a la dreta, les `limit` = 6 categories més grans, ordenades per import. Si tot és zero, mostra repartiments iguals | Per a cada categoria de despesa (amb subcategories): suma de les seves transaccions de despesa amb `paid_at` dins el rang, convertides | Caixa | Rang del tauler |
| 6 | **Account Balance** | Llista «nom del compte … saldo» | `opening_balance` + Σ transaccions d'ingrés − Σ de despesa (traspassos inclosos) dels comptes actius, `limit` = 5. Format amb `money($balance, $account->currency_code)`: **sense conversió** | Saldo bancari | Sempre l'actual; ignora el rang |
| 7 | **Connect Bank Accounts** (BankFeeds) | Text, il·lustració i «Learn more». Si l'app Bank Feeds està instal·lada, mostra el seu widget | Cap càlcul | — | — |
| (–) | Currencies | Les 5 primeres monedes actives | — | — | No és al tauler per defecte |

Altres detalls del codi:

- Tots els widgets de diners, excepte Account Balance, sumen en la **moneda per defecte**: cada fila es converteix amb el seu `currency_rate` desat. No hi ha cap desglossament per moneda.
- Els textos de les descripcions (`resources/lang/en-GB/widgets.php`): Receivables «Amount that you're yet to receive from your customers», Cash Flow «Cash coming in and going out of your business», Profit & Loss «Income and expenses including unpaid invoices and bills», Account Balance «Current balance of your bank accounts».
- **Divergència entre docs i codi:** el centre d'ajuda diu que Payables mostra les factures no pagades «del rang seleccionat». El codi actual les calcula a final d'avui, sigui quin sigui el rang. Mana el codi.
- Per API (`request_is_api()`), `Widget::view()` retorna les dades en brut en lloc de l'HTML. Les dades dels widgets són accessibles per `Widgets@getData`, limitat al mètode `show`.

## 2. Selector de dates i moneda

- Un sol `el-date-picker` de tipus `daterange` a la capçalera del tauler (`common/dashboards/show.blade.php`). Envia `start_date` i `end_date`, que tots els widgets llegeixen de la petició (`scopeDateFilter`, `setFilter`).
- **Per defecte:** si no hi ha `start_date`, el controlador hi posa l'interval «This Year», és a dir, l'**exercici fiscal** en curs segons `localisation.financial_start`, que no ha de coincidir amb l'any natural.
- **Dreceres** (`Traits\DateTime::getDatePickerShortcuts`), totes relatives a l'exercici fiscal: This Week, This Month, This Quarter, This Year, Year To Date, Previous Week, Previous Month, Previous Quarter, Previous Year.
- Els eixos dels gràfics van per mes (format `M Y`), de l'inici al final del rang.
- **Moneda:** Akaunting té una moneda per defecte de la societat, i cada document o transacció desa `currency_code` i `currency_rate`. El tauler converteix amb aquest tipus històric i mostra un sol total. **A Whitespring no hi ha conversió:** cada xifra (pendent, entrades, sortides, resultat) s'ha de donar per moneda, una fila o una sèrie per moneda. Mai una suma de monedes diferents.

## 3. Menú lateral (`app/Listeners/Menu/ShowInAdmin.php`)

Ordre i permisos del menú principal (cada entrada només surt si l'usuari en té el permís `read-*`):

1. **Dashboard** (10, icona `speed`)
2. **Items** (20, `inventory_2`)
3. **Sales** (30, `payments`) → Invoices, Customers
4. **Purchases** (40, `shopping_cart`) → Bills, Vendors
5. **Banking** (50, `account_balance`) → Accounts, Transactions, Transfers, Reconciliations (Transactions va abans que Transfers)
6. **Reports** (60, `donut_small`)
7. **Apps** (80, `rocket_launch`, la botiga)

Les apps hi afegeixen entrades: HR (Employees, Payroll, Expense Claims) i Calendar, segons el centre d'ajuda. **Settings no és al menú principal.** És una icona de la barra vertical d'icones (`components/layouts/admin/menu.blade.php`), amb Profile, Notifications, Search, **New** (creació ràpida), Settings i Help. Al mòbil, la capçalera ofereix «New Income» i «New Expense».

## 4. Notes d'UX

- **Personalitzable per usuari:** cada tauler té una llista d'usuaris (`dashboard_user`). Es poden crear taulers amb nom i usuaris, que surten com a pestanyes, i commutar-los. Al tauler, «Add Widget» obre un modal amb nom, tipus (els del nucli i els de les apps actives), amplada (25/33/50/100 %), ordre i límit. El menú de tres punts de cada widget permet editar-lo o esborrar-lo. Tot depèn dels permisos `*-common-widgets` i `*-common-dashboards`, i un client amb accés al portal no rep tauler.
- **Gràfics:** ApexCharts (`akaunting/laravel-apexcharts`): columnes + línia (Cash Flow), barres agrupades (P&L) i donut (categories). Les xifres de Cash Flow van abreujades (`formatForHumans`) i l'exacta surt en un tooltip.
- **Enllaços:** cap targeta enllaça a una llista filtrada (p. ex. «factures vençudes»). L'únic enllaç és «View Report», que porta a un informe: Aged Receivables/Payables i Cash Flow Statement són **apps de pagament**, i si no hi són, l'enllaç va a la botiga. P&L va a l'informe Profit & Loss, Expenses by Category a Expense Summary i Account Balance a Income & Expenses. Els usuaris del fòrum ho han demanat com a millora («dashboard widget items need links»).
- **Accessibilitat:** la barra de progrés és `aria-hidden`. Open i Overdue es distingeixen per color i per text. El desglossament d'antiguitat només és accessible obrint el botó d'Overdue.
- **Per a Whitespring:** el patró que val la pena copiar és «pendent a avui (obert / vençut / antiguitat) + flux de caixa per mesos + resultat meritat + despesa per categoria + saldos», amb el rang al capdamunt. Cal canviar-hi tres coses: totals **per moneda**, cada targeta **enllaçada a la llista filtrada** corresponent, i el criteri de cada xifra (caixa o meritament) escrit a la targeta.

## Fonts

- Widgets: https://github.com/akaunting/akaunting/tree/master/app/Widgets (`Receivables.php`, `Payables.php`, `CashFlow.php`, `ProfitLoss.php`, `ExpensesByCategory.php`, `AccountBalance.php`, `BankFeeds.php`, `Currencies.php`)
- Lògica comuna (obert/vençut, antiguitat, conversió): https://github.com/akaunting/akaunting/blob/master/app/Abstracts/Widget.php · canvi «a final d'avui»: https://github.com/akaunting/akaunting/commit/00236e0ea19636966e917e78f37269ef30deea1f
- Llista per defecte: https://github.com/akaunting/akaunting/blob/master/app/Utilities/Widgets.php · https://github.com/akaunting/akaunting/blob/master/database/seeds/Dashboards.php · https://github.com/akaunting/akaunting/blob/master/app/Jobs/Common/CreateDashboard.php
- Controlador i vista del tauler: https://github.com/akaunting/akaunting/blob/master/app/Http/Controllers/Common/Dashboards.php · https://github.com/akaunting/akaunting/blob/master/resources/views/common/dashboards/show.blade.php
- Vistes: https://github.com/akaunting/akaunting/tree/master/resources/views/widgets · capçalera: https://github.com/akaunting/akaunting/blob/master/resources/views/components/widgets/header.blade.php
- Dates i dreceres: https://github.com/akaunting/akaunting/blob/master/app/Traits/DateTime.php
- Amplades: https://github.com/akaunting/akaunting/blob/master/app/Models/Common/Widget.php · donut: https://github.com/akaunting/akaunting/blob/master/app/Traits/Charts.php
- Estats no meritats: https://github.com/akaunting/akaunting/blob/master/app/Models/Document/Document.php
- Textos: https://github.com/akaunting/akaunting/blob/master/resources/lang/en-GB/widgets.php
- Menú: https://github.com/akaunting/akaunting/blob/master/app/Listeners/Menu/ShowInAdmin.php · https://github.com/akaunting/akaunting/blob/master/resources/views/components/layouts/admin/menu.blade.php
- Docs: https://akaunting.com/hc/docs/the-user-interface/the-company-dashboard/ · https://akaunting.com/hc/docs/the-user-interface/adding-a-widget/ · https://akaunting.com/hc/docs/the-user-interface/creating-a-dashboard/ · https://akaunting.com/hc/docs/the-user-interface/navigation-menu/
- Fòrum: https://akaunting.com/forum/discussion/ideas/dashboard-widget-items-need-links
- Versions: https://github.com/akaunting/akaunting/releases (3.3.2; 2.1.24 «Format currencies on cash flow widget»; 3.1.12 «Multi-dashboard feature styling»)
