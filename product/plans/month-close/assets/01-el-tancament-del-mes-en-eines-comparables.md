# 01 — El tancament del mes en eines comparables

> Recerca per al pla `month-close` («Tancament del mes»). Data: 2026-11-23. Fonts primàries (centres d'ajuda oficials i codi d'Akaunting 3.3.2, `master`). Algunes pàgines de suport (Harvest, Scoro) retornen 403 a la lectura automàtica: les afirmacions d'aquestes eines surten dels fragments indexats de les mateixes pàgines oficials i es marquen així. El que no s'ha pogut comprovar porta **UNVERIFIED**.

## Resum

- **«Pendent de facturar» = hores facturables valorades + import fix pendent + despeses facturables.** Harvest i Productive són les referències: el preu tancat entra com a *import acordat menys el ja facturat*, mai com a hores × tarifa.
- **El preu tancat es factura de tres maneres:** sencer, per percentatge (terminis) o a mesura que s'imputen hores (Productive). Harvest només resta el ja facturat de l'import del projecte.
- **Les despeses repercutibles són un flag per despesa** (Harvest, Clockify, Kimai, Invoice Ninja «Should be invoiced»). El recàrrec (*markup*) només el documenta clarament Productive (% o import fix).
- **El bloqueig hi és a dos nivells:** (1) per data, per a tota l'empresa (Harvest, Toggl, Clockify, Kimai, Productive «Financial Month Closing»); (2) per entrada, perquè està aprovada o facturada (Harvest, Teamwork, Accelo, Kimai «exported»). Desbloquejar és cosa de l'administrador o d'un permís dedicat.
- **«Facturat» és un estat de cada entrada, que es pot desfer:** «Mark as uninvoiced» (Harvest, Clockify), reobrir la factura (Teamwork), esborrar-la (Accelo torna l'entrada a *Approved*). Kimai és l'excepció: cancel·lar no reverteix res i no guarda quines entrades hi havia.
- **Una referència externa de factura** només la guarden les eines que s'integren amb comptabilitat (Teamwork amb QuickBooks; Accelo enllaça la factura). Marcar «facturat» sense factura (Productive, Clockify) no desa cap número.
- **Akaunting (core) importa factures de venda**, però només en un XLSX/XLS de sis fulls i amb `invoice_number` obligatori i únic. Això vol dir que el número fiscal l'hauria de posar algú abans d'importar, cosa que xoca amb la frontera «Whitespring no numera».
- **Proposta:** un tancament per (client, entitat emissora, moneda, mes) amb línies derivades al servidor, un bloqueig de període per a tota l'empresa amb excepcions auditades, una marca «enviat a comptabilitat» amb referència externa opcional i dues exportacions: un CSV/JSON neutre i, com a opció, un XLSX amb la plantilla d'Akaunting en estat `draft`.

## Taula comparativa

| Eina | Preu tancat | Despeses / recàrrec | Agrupació | Bloqueig de període | Marca «facturat» / desfer | Exportació |
|---|---|---|---|---|---|---|
| Harvest | Import del projecte − ja facturat; les hores no el redueixen | Despeses facturables; recàrrec UNVERIFIED | Client; totals per moneda | Lock date a tota l'empresa (manual o automàtic) + entrades aprovades o facturades | Factura pròpia; «mark as uninvoiced» desbloqueja | CSV/Excel, API (`uninvoiced` report), QuickBooks/Xero |
| Productive | Sencer / restant, % del total, o per hores imputades | Recàrrec en % o import fix, % per defecte | Servei, pressupost, projecte, tasca; filial (*subsidiary*); moneda del pressupost | Financial Month Closing per mes a tota l'organització | Factura pròpia o «Mark as invoiced» (100 %, auditat, sense número) | Integracions; e-factura |
| Teamwork.com | Factura «Fixed price» amb preu final | Despeses del projecte | Projecte | Sense data; temps facturat no editable | Factura amb número, data i moneda; reobrir per editar | PDF, HTML, Excel, QuickBooks, Xero (número extern) |
| Toggl Track | — (no en té) | — | Filtres d'informe | Lock date al workspace (Premium/Enterprise); l'admin pot editar | Factura PDF des d'un informe; sense estat a l'entrada (UNVERIFIED) | Informes, PDF, QuickBooks |
| Clockify | No documentat | Despeses que es poden marcar | Client a la factura | Lock date al workspace, fixa o automàtica (setmanal/mensual); admin i owner exempts | «Mark as (un)invoiced» en bloc; una entrada només es factura un cop | Informes, factura |
| Scoro | No verificat | Costos externs enllaçables | Client (informe de feina) | Time locking (Enterprise); detall UNVERIFIED | Les activitats facturades queden marcades | — |
| Accelo | Facturació progressiva del temps aprovat | No verificat | Objecte de feina | Període tancat + bloqueig per aprovació | Les activitats facturades queden bloquejades i enllaçades a la factura; esborrar-la les torna a *Approved* | Xero/QuickBooks (UNVERIFIED) |
| Kimai (OSS) | Tarifa fixa per registre; preu tancat de projecte no documentat | Despeses facturables (plugin) | Plantilla («Grouping of invoice lines») | `Lockdown period` relatiu + gràcia + permisos | Flag `exported` compartit amb les exportacions; cancel·lar no el reverteix | PDF, HTML, XLSX, CSV, DOCX/ODS |
| Invoice Ninja | — | «Should be invoiced», conversió de moneda | Client | — | Factura pròpia | — |

## 1a. Què entra a «pendent de facturar»

- **Temps per hores:** a totes, només les entrades facturables. Kimai: «Non-billable records are excluded from invoices». Productive i Accelo poden limitar-ho a temps **aprovat**.
- **Preu tancat:**
  - Harvest: l'import pendent «is based on your project's fee amount, not billable rates». Facturar-ne una part el redueix (1.000 − 400 = 600). Les hores d'un projecte de preu tancat surten com a hores pendents fins que es marquen, però marcar-les no redueix l'import.
  - Productive: tres mètodes. *Uninvoiced time & expenses* (factura a mesura que s'imputa i n'admet de parcials), *Total or remaining amount* (tot per avançat, només per a serveis fixos) i *Percentage of total* (terminis, p. ex. un 30 %). L'excés d'hores apareix com a línies negatives «Unrecognized».
  - Teamwork: el preu final s'introdueix a la factura. Accelo: es factura el temps aprovat.
- **Despeses:** flag de facturable a cada despesa (Harvest, Clockify, Kimai, Invoice Ninja). Recàrrec: Productive (% per defecte o import fix, també despeses de cost zero). Harvest: no s'ha trobat un recàrrec documentat (UNVERIFIED).

## 1b. Agrupació

- **Client:** l'eix bàsic a totes (una factura = un client).
- **Projecte / pressupost:** com a línies dins la factura (Productive: servei, pressupost, projecte, tasca o personalitzat).
- **Entitat emissora:** Productive té *subsidiaries* (pla Ultimate). Si una factura barreja pressupostos de filials diferents, agafa la primera per ordre alfabètic. Cap altra eina ho documenta.
- **Moneda:** Harvest mostra l'import en la moneda del client i suma per moneda, sense convertir res. A Productive la moneda ve del pressupost.

## 1c. Bloqueig de període

| Eina | Què | Àmbit | Qui bloqueja / desbloqueja | Auditoria |
|---|---|---|---|---|
| Harvest | Temps i despeses abans de la data | Empresa | Admins amb permís d'escriptura d'empresa; automàtic o manual; «Disable and unlock» | No documentada |
| Productive | Temps, despeses, serveis amb imputacions, reserves amb Auto Tracking | Organització, mes a mes | Admin o permís «Financial Month Closing»; es pot desbloquejar temporalment | No documentada; els canvis de reconeixement d'ingressos recalculen igualment |
| Toggl | Entrades fins a la data | Workspace | Admins (i poden editar dins) | No |
| Clockify | Temps i despeses abans de la data | Workspace | Admin i owner (exempts del bloqueig) | No |
| Kimai | Registres anteriors a `Lockdown period start` | Instal·lació | Permisos `lockdown_grace_timesheet` i `lockdown_override_timesheet`; editar els exportats requereix `edit_exported_timesheet` | No documentada |
| Accelo | Activitats enviades, aprovades o facturades + períodes tancats | Full d'hores per persona | Revisors (rebutjar desbloqueja); l'admin té accés complet | Historial del full d'hores |

Patró: un bloqueig per data a tota l'empresa, més un de per entrada (aprovada o facturada) que guanya sobre el període. Cap eina documenta un bloqueig per projecte.

## 1d. Marcar com a facturat

- **Referència externa:** Teamwork (amb QuickBooks) fa servir números de factura externs. Accelo mostra el nom, l'enllaç i la data de la factura a cada activitat. Productive registra «Marked as Manually Invoiced» i un import, però cap número.
- **Desfer:** Harvest «mark as uninvoiced» (només admins), Clockify «Mark as uninvoiced», Teamwork reobrir la factura, Accelo esborrar la factura. Kimai: cancel·lar no restableix el flag i no recorda quines entrades hi havia.
- **Editar el que està bloquejat:** a totes cal treure primer l'entrada de l'estat facturat o tenir un permís de superusuari. Clockify impedeix facturar dues vegades la mateixa entrada.

## 1e. Exportació

Kimai: PDF, XLSX, CSV (separador configurable), HTML, amb plantilles de columnes desades. Harvest: informes CSV/Excel i l'API `reports/uninvoiced` (`client_id`, `project_id`, `currency`, `total_hours`, `uninvoiced_hours`, `uninvoiced_expenses`, `uninvoiced_amount`, paràmetre `include_fixed_fee`). Teamwork: PDF, HTML, Excel, QuickBooks i Xero. Cap eina documenta un format d'exportació orientat a Akaunting.

## 2. Akaunting 3: formats d'importació (sense API)

Verificat al codi (`akaunting/akaunting`, `master`, release 3.3.2, 2026-11-20) i al centre d'ajuda.

- **Formats:** `config/excel.php` → `'extensions' => env('EXCEL_IMPORTS_EXTENSIONS', 'xls,xlsx')`. El centre d'ajuda diu que XLS i XLSX són «the only allowed file types» i que el límit és de 500 files. El CSV no està habilitat per defecte. Habilitar-lo amb la variable d'entorn i que funcioni amb una importació de diversos fulls: UNVERIFIED (probablement no, perquè la factura necessita sis fulls).
- **Què importa el core** (`app/Imports`): factures de venda (`Sales/Invoices`), factures recurrents, clients (`Sales/Customers`), proveïdors, factures de compra (`Purchases/Bills`), articles (`Common/Items`), transaccions, transferències, categories i impostos. Les plantilles són a `public/files/import/*.xlsx`. **Sí, la importació de factures és al core.** La llista del centre d'ajuda no té cap pàgina específica per a factures. «Import Pro» és una app a part que accepta fitxers sense plantilla (preu UNVERIFIED).
- **Comportament:** cada fila es valida amb la regla de la petició de documents (`app/Http/Requests/Document/Document.php`). Si no existeixen, l'import **crea** el client (per `contact_email` o `contact_name`), la categoria, l'article (per `item_name`), la moneda i l'impost. Les dates admeten el número de sèrie d'Excel o un text interpretat segons la configuració regional (`app/Abstracts/Import.php`). La importació va per cua (`ShouldQueue`) i avisa per notificació quan acaba.

**Plantilla `invoices.xlsx`: sis fulls; la clau entre fulls és `invoice_number`:**

| Full | Columnes (ordre de la plantilla) |
|---|---|
| `invoices` | `invoice_number`, `order_number`, `status`, `invoiced_at`, `due_at`, `amount`, `discount_type`, `discount_rate`, `currency_code`, `currency_rate`, `category_name`, `contact_name`, `contact_email`, `contact_tax_number`, `contact_phone`, `contact_address`, `contact_country`, `contact_state`, `contact_zip_code`, `contact_city`, `title`, `subheading`, `notes`, `footer`, `template`, `color` |
| `invoice_items` | `invoice_number`, `item_name`, `item_description`, `item_type`, `quantity`, `discount_type`, `discount_rate`, `price`, `total`, `tax` |
| `invoice_item_taxes` | `invoice_number`, `item_name`, `tax_name`, `tax_rate`, `amount` |
| `invoice_histories` | `invoice_number`, `status`, `notify`, `description` |
| `invoice_totals` | `invoice_number`, `code` (`sub_total`, `discount`, `tax`, `total`…), `name`, `amount`, `sort_order` |
| `invoice_transactions` | `invoice_number`, `transaction_number`, `paid_at`, `amount`, `currency_code`, `currency_rate`, `account_name`, `contact_email`, `category_name`, `description`, `payment_method`, `reference`, `reconciled` |

**Obligatoris (full `invoices`):** `invoice_number` (únic per empresa i tipus), `status`, `invoiced_at` ≤ `due_at`, `amount`, `currency_code` (moneda vàlida), `currency_rate` > 0, `contact_name`, la categoria (es resol des de `category_name`). **Línies:** `invoice_number`, nom de l'article, `price` (i `quantity`). Fora d'aquests, els fulls d'impostos, historial, totals i cobraments no s'han de reomplir obligatòriament (UNVERIFIED: si Akaunting recalcula `invoice_totals` quan aquest full no hi és; el codi d'importació desa les files tal com venen, sense recalcular).

**Altres plantilles útils:** `customers.xlsx` → `name`, `email`, `tax_number`, `phone`, `address`, `country`, `state`, `zip_code`, `city`, `website`, `currency_code`, `reference`, `enabled`, `user_id` (+ full `customer_contact_persons`). `items.xlsx` → `name`, `type`, `description`, `sale_price`, `purchase_price`, `category_name`, `enabled` (+ `item_taxes`: `item_name`, `tax_rate`).

**Implicació:** importar factures a Akaunting vol dir lliurar documents amb número, impostos i totals. Si Whitespring omple `invoice_number`, `tax_*` o `invoice_totals`, numera i calcula impostos, i això travessa la frontera del producte.

## Proposta per a Whitespring

Tot INICIAL fins que ho confirmi el propietari. No hi ha numeració, impostos, cobraments ni documents fiscals.

1. **Què entra, per tipus de contracte** (calculat en un servei `server/services/month-close`, exposat a `/api/v1`):
   - `hourly`: sessions del mes amb `billable = true`, arrodonides segons l'increment del projecte i valorades amb la tarifa vigent a la data de cada sessió. Les sessions amb `needs_review` **bloquegen** el tancament o surten a part com a «pendents de revisar»: no es compten en silenci. Sense tarifa → línia *incompleta*, no 0.
   - `fixed_price`: com que no hi ha calendari de facturació, el tancament no inventa cap import. Mostra l'import acordat vigent, el ja marcat com a enviat en tancaments anteriors i el pendent (patró Harvest). La persona hi posa l'import d'aquest mes (sencer, % o import, patró Productive) amb un motiu. Les hores es mostren com a context, mai com a import. Fites amb import o calendari: FUTUR.
   - Costos directes: avui no tenen flag de «repercutible», així que no entren. Afegir `rebillable` (i, més endavant, recàrrec) és una decisió a part; proposta: flag sí i recàrrec FUTUR.
2. **Agrupació:** un tancament per **(client, entitat emissora, moneda, mes)**, amb una línia per projecte i un detall per tipus. Mai barrejar entitats ni monedes (Productive mostra el risc). Projecte sense entitat → grup «sense entitat».
3. **Bloqueig:** un **període tancat per a tota l'empresa** (data de tancament, com Harvest, Clockify o Productive) més el bloqueig de les entrades incloses en un tancament revisat. Editar o crear temps dins d'un període tancat → `409 period_locked`, també per als agents. Reobrir: només persones amb permís de finances (`personOnly`), amb motiu obligatori, auditat a `audit_events`, i el tancament afectat torna a «cal revisar». Els agents poden proposar reobrir (`approval: 'finance'`), però no executar-ho.
4. **Marca d'enviat:** estat `draft → reviewed → exported/sent` al tancament, amb `external_reference` (número de factura d'Akaunting, text lliure i opcional) i `external_date`, que escriu una persona després de facturar a Akaunting. Es pot desfer amb motiu i queda auditat (patró Clockify/Harvest, no Kimai). Whitespring no genera cap número.
5. **Exportació (endpoints):**
   - **CSV i JSON neutres**, una fila per línia: `close_id`, `period` (`YYYY-MM`), `client_name`, `client_tax_id`, `legal_entity`, `currency`, `project_code`, `project_name`, `contract_type`, `line_kind` (`time` | `fixed` | `cost`), `description`, `quantity`, `unit` (`hour` | `unit`), `unit_price`, `amount` (string decimal, **sense impostos**), `external_reference`.
   - **Opcional: XLSX amb la plantilla d'Akaunting** (fulls `invoices` i `invoice_items`; la resta s'ometen), `status = draft`, sense impostos ni `invoice_totals`. **PENDENT del propietari:** `invoice_number` és obligatori i únic a Akaunting. Opcions: (a) el posa la persona en exportar; (b) un identificador provisional del tancament que el comptable reanomena; (c) no oferir l'XLSX i deixar que la persona creï la factura a mà amb el CSV. Recomanació: (c) al MVP i (a) després, perquè (b) s'assembla a numerar.
6. **Agents:** poden llegir i preparar el tancament (`dryRun`). Revisar, bloquejar, reobrir i marcar com a enviat requereixen una persona amb permís de finances.

## Fonts

- Harvest — Uninvoiced report: https://support.getharvest.com/hc/en-us/articles/360048687231 · How project type affects reports: https://support.getharvest.com/hc/en-us/articles/360048181472 · Multi-currency: https://support.getharvest.com/hc/en-us/articles/360055384512 · Understanding Timesheet Lock: https://support.getharvest.com/hc/en-us/articles/46563687732877-Understanding-Timesheet-Lock · Auto/manual lock Q&A: https://support.getharvest.com/hc/en-us/articles/46563806657421 · Unlocking time and expenses: https://support.getharvest.com/hc/en-us/articles/360048687491 · Unlocking invoiced time: https://support.getharvest.com/hc/en-us/articles/4408204890381 · Invoicing tracked time/fixed fee: https://support.getharvest.com/hc/en-us/articles/360048686371 · API Uninvoiced report: https://help.getharvest.com/api-v2/reports-api/reports/uninvoiced-report
- Productive — Create an invoice: https://help.productive.io/en/articles/4656350-create-an-invoice-in-productive · Marking a budget as invoiced: https://help.productive.io/en/articles/10175039-marking-a-budget-as-invoiced · Financial month closing: https://help.productive.io/en/articles/10289783-financial-month-closing-closing-and-securing-financial-periods · Subsidiaries: https://help.productive.io/en/articles/2179665-multiple-subsidiaries · Multiple currencies: https://help.productive.io/en/articles/6197486-invoices-in-multiple-currencies · Zero-cost billable expense (markup): https://help.productive.io/en/articles/15435148-how-to-log-a-zero-cost-billable-expense
- Teamwork.com — Adding an invoice: https://support.teamwork.com/projects/billing/adding-an-invoice · Edit and export invoices: https://support.teamwork.com/projects/billing/edit-and-export-invoices · Fixed fee budgets: https://support.teamwork.com/projects/project-budgets/fixed-fee-budgets
- Toggl Track — Locking time entries: https://support.toggl.com/locking-time-entries · Creating invoices: https://support.toggl.com/en/articles/8282354-creating-invoices-in-toggl-track
- Clockify — Lock timesheets: https://clockify.me/help/extra-features/lock-timesheets · Invoicing: https://clockify.me/help/projects/invoicing · Invoicing tracked time/expenses: https://clockify.me/help/projects/invoicing-tracked-time-expenses
- Scoro — Time locking: https://support.scoro.com/hc/en-us/articles/12404798473997 · Linking time and external costs to invoices: https://support.scoro.com/hc/en-us/articles/41137292611853
- Accelo — Timesheet approvals: https://help.accelo.com/guides/user/timers-timesheets-and-scheduling/timesheet-approvals/
- Kimai — Invoices: https://www.kimai.org/documentation/invoices.html · Timesheet/lockdown: https://www.kimai.org/documentation/timesheet.html · Export: https://www.kimai.org/documentation/export.html · Configurations: https://kimai.org/documentation/configurations.html
- Invoice Ninja — Expenses: https://invoiceninja.github.io/en/user-guide/expenses
- Akaunting — Importing data: https://akaunting.com/hc/docs/import-export/importing-data/ · Import Pro: https://akaunting.com/hc/docs/import-export/import-pro/ · Codi: https://github.com/akaunting/akaunting/tree/master/app/Imports/Sales/Invoices · Plantilla: https://github.com/akaunting/akaunting/blob/master/public/files/import/invoices.xlsx · Regles: https://github.com/akaunting/akaunting/blob/master/app/Http/Requests/Document/Document.php · Formats: https://github.com/akaunting/akaunting/blob/master/config/excel.php
