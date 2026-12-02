# Comptabilitat 2: despeses, proveïdors i recurrents — spec

## Version & scope

**v0.27.0** · brief [features/accounting-expenses.md](../features/accounting-expenses.md) · mapa
[accounting](../plans/accounting/map.md).

**Dins:** R1–R15 del brief.

**Fora** (del [mapa](../plans/accounting/map.md), Out of scope i fases següents):
- comptes de tresoreria, moviments, panell amb gràfics i el ZIP de justificants (fase 3); actius i nòmines (fase 4);
- pagaments parcials de despeses, consulta automàtica de tipus de canvi, presentació de models (111, 115, 303…),
  factura electrònica B2B rebuda (acceptar o rebutjar, 2028), digitalització certificada;
- OCR i visió; correu entrant; enllaçar un proveïdor amb un client.

## Decisions locked

Tiquets:
- [11 Despeses, proveïdors, subscripcions i avisos](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md):
  una sola entitat; només amb la marca; amb projecte alimenta el cost directe; recurrents; push.
- [16 Detall de la fase de despeses](../plans/accounting/decisions/16-detall-de-la-fase-de-despeses.md): les 24
  respostes (CONFIRMAT 2026-12-02); aquí, «preg. N».
- [10 Agents i IA](../plans/accounting/decisions/10-agents-i-ia.md): despeses directes per als agents; foto a l'agent
  extern; justificant per enllaç d'un sol ús.
- [14 Permisos](../plans/accounting/decisions/14-permisos-de-comptabilitat.md): `canManageAccounting`.
- Recerca: [15 Despeses rebudes a Espanya i Andorra](../plans/accounting/decisions/15-despeses-rebudes-a-espanya-i-andorra.md),
  [04 Eines comparables](../plans/accounting/decisions/04-la-comptabilitat-lleugera-en-eines-comparables.md),
  [05 Fitxers i avisos](../plans/accounting/decisions/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md).

Decisions de spec, INICIALS:
- **Accés.** Tot el mòdul passa per `requireAccounting(actor)`; la configuració (retencions, període tancat) per
  `requireAccountingAdmin` + `adminOnly`/`personOnly`. Categories i proveïdors els gestiona qualsevol amb la marca,
  agents inclosos. Cap ruta retorna contingut de projectes: del projecte, només id i nom.
- **Moneda de la societat.** «Base en EUR» és la moneda de la societat que rep la despesa (`legal_entities.currency`).
  Tots els totals, el cost directe i les exportacions hi van. La moneda original es conserva.
- **Categories** (`expense_categories`, comunes a la instal·lació): `name`, `tax_deductible_percent` (0–100, 2
  decimals, per defecte 100), `kind` (`general` | `entertainment`), `position`, `active`, `version`. La migració crea
  les 16 de la preg. 12 (dades editables, sense res d'un país); «Atencions a clients» amb `kind = 'entertainment'` i
  0 %. Arxivar, no esborrar; una categoria arxivada no s'ofereix però les despeses la conserven.
- **Proveïdors** (`suppliers`): `name`, `legal_name`, `tax_id`, `country` (char 2), adreça (mateixos camps que el
  client), `email`, `phone`, `default_category_id`, `default_withholding_type_id`, `notes`, `active`, `version`. Crear-ne
  un amb un NIF que ja té un altre proveïdor actiu el desa igual i torna `warnings: [{ code: 'supplier_tax_id_exists',
  supplierId }]`. Cerca per nom, raó social i NIF.
- **Retencions** (`withholding_types`, per societat, res sembrat): `name`, `kind` (`professional` | `rent` |
  `non_resident` | `other`), `percent` (numeric(6,3)), `active`, `version`. Admin de comptabilitat.
- **Despesa** (`expenses`):
  - Identitat: `legal_entity_id`, `register_number` (vegeu sota), `supplier_id` (opcional), `category_id`,
    `description`, `document_kind` (`full` | `simplified_qualified` | `simplified` | `ticket` | `none`),
    `document_number` (opcional), `issue_date` (data del document), `operation_date` (opcional), `notes`.
  - Moneda: `currency` (la del document), `exchange_rate` (numeric(18,8); nul si coincideix amb la de la societat),
    `rate_source` (`ecb` | `central_bank` | `customs` | `bank` | `manual`), `rate_date`. Si la moneda és una altra i no
    hi ha canvi, la despesa és **incompleta**: es desa, però no té imports a la moneda de la societat i no compta als
    totals (que diuen quantes n'hi ha d'incompletes).
  - Totals calculats pel servidor i desats (a la moneda de la societat): `base_total`, `tax_total` (només l'impost
    pagat al proveïdor), `self_assessed_tax` (inversió), `deductible_tax`, `non_deductible_tax`, `withholding_amount`,
    `total` (base + impost pagat), `payable` (total − retenció), `cost` (base + impost no deduïble). Els imports del
    document (`document_total`, a la moneda original) també.
  - Estat: `status` (`to_confirm` | `recorded`), `needs_review` + `reviewed_by`/`reviewed_at`, `archived_at`/
    `archived_by`/`archive_reason`.
  - Pagament: `due_date`, `paid_on`, `payment_method` (els de `PAYMENT_METHODS`), `bank_account_id` (de la mateixa
    societat), `charged_amount` (opcional, a la moneda de la societat: el que ha carregat el banc). Pagada ⇔ `paid_on`.
  - Vincles: `project_id`, `rebillable`, `direct_cost_id`, `recurring_expense_id`; `created_by`, `version`.
- **Línies d'impost** (`expense_tax_lines`, 1..N, en la moneda del document): `position`, `base`, `tax_rate_id`
  (opcional, de la societat) o `percent` lliure, `tax`, `regime` (`normal` | `reverse_charge` | `exempt` |
  `not_subject`), `deductible_percent`. Regles:
  - `tax`: si no arriba, `round(base × percent)`; si arriba, s'accepta amb una diferència de fins a 0,02 respecte al
    càlcul (el que diu el tiquet mana), si no `400 tax_mismatch`.
  - `exempt` i `not_subject`: percentatge 0 i sense impost.
  - `reverse_charge`: el servidor calcula la quota amb el percentatge de la línia o, si no n'hi ha, amb el tipus per
    defecte de la societat (sense tipus, `409 tax_rate_required`); no es paga al proveïdor (va a `self_assessed_tax`)
    i és deduïble com una completa.
  - `deductible_percent`: per defecte el de la categoria; editable per línia.
  - **Deduïble** = `tax × deductible_percent` només si el justificant és `full` o `simplified_qualified` o la línia és
    `reverse_charge`; si no, tot l'impost és no deduïble i la resposta ho diu (`deductibleReason: 'document_kind'`).
  - Conversió: cada import de línia × `exchange_rate`, arrodonit al cèntim (meitat lluny de zero); els totals són la
    suma de les línies convertides. Funcions pures a `server/services/accounting/expense-totals.ts`, sobre cèntims `BigInt`.
- **Retenció** (una per despesa, INICIAL): `withholding_type_id`, `withholding_base` (per defecte la suma de bases),
  `withholding_percent` (còpia), `withholding_amount` calculat. Redueix `payable`, no `cost`. Per defecte, la del
  proveïdor.
- **Número de registre.** Cada despesa registrada rep un número correlatiu per societat (llibre de rebudes): sèrie nova
  `number_series.kind = 'expense'`, patró per defecte `D-{YYYY}-{N:4}` amb `reset_yearly`, creada per la migració per
  a cada societat i en crear-ne una. S'assigna en el moment de registrar-la (`recorded`), amb el mateix
  `SELECT … FOR UPDATE` de les factures; una despesa «per confirmar» no en té. Arxivar no allibera el número.
- **Duplicats.** Índex únic parcial `(legal_entity_id, supplier_id, lower(document_number))` on hi ha proveïdor i número
  i no està arxivada → `409 duplicate_expense` amb `data.expenseId`. Sense número: mateixa societat, proveïdor (o cap),
  data i total → es desa amb `warnings: [{ code: 'possible_duplicate', expenseId }]`.
- **Revisió.** Una despesa creada per un actor `kind = 'agent'` (també amb OAuth) neix `needs_review = true`.
  `POST /expenses/{id}/review` (persona) la marca revisada; editar-la no la torna a «per revisar». L'assistent intern
  actua en nom d'una persona: les seves no neixen per revisar.
- **Pagament i venciment.** `POST /expenses/{id}/pay` (`paidOn`, `method`, `bankAccountId`, `chargedAmount`) i
  `DELETE /expenses/{id}/pay` (confirmació). `overdue` derivat: pendent i `due_date` < avui. Avís
  `expense_payable_overdue` des de les 08:00 del dia següent al venciment, un cop per despesa, a qui té la marca.
- **Justificants.** `files.owner_type = 'expense'` i columna nova `files.origin` (`photo` | `scan` |
  `electronic_original`, nul a la resta de fitxers). Diversos per despesa. L'original electrònic es desa tal com arriba
  (`files` ja desa el SHA-256). Retirar un justificant (`DELETE /expense-files/{id}`, confirmació) el desvincula
  (`detached_at`) i el deixa al disc i a l'auditoria; no s'esborra. `hasReceipt` derivat a la llista i filtre
  `noReceipt`. Tipus: la política de l'equip (PDF, JPEG, PNG…); HEIC no és a `files.ts` (Safari el converteix a JPEG en
  pujar-lo des del navegador; per API, `415 file_type_not_allowed`).
- **Pujada.** Tres camins, un sol servei:
  - UI: `POST /expenses/{id}/files` (multipart, `origin`), amb `accept="image/*,application/pdf"` perquè el mòbil
    ofereixi la càmera.
  - Per API amb token (el bot): la mateixa ruta; és `auth: 'any'` i multipart, per això no és eina MCP.
  - Per MCP: `POST /expenses/{id}/upload-links` torna `APP_URL/u/<token>` (la taula `upload_links` admet
    `owner_type = 'expense'`); la pàgina `/u/` existent desa el fitxer amb `origin = 'photo'` si és imatge.
- **Projecte i cost directe.** Una despesa `recorded`, no arxivada i no incompleta, amb `project_id`, té una fila de
  `direct_costs` (columna nova `expense_id`, única): `amount = cost`, `currency` = la de la societat, `incurred_on =
  issue_date`, `rebillable`, descripció = categoria · proveïdor. El servei de despeses la crea, l'actualitza i la retira
  (`deleted_at`) en la mateixa transacció, amb `assertProjectOpen` per a la data antiga i la nova (`409 period_locked`).
  Moneda del projecte diferent → `409 currency_mismatch`. Editar o esborrar aquest cost des del projecte →
  `409 managed_by_expense`. El selector de projecte de comptabilitat és `GET /accounting/projects?q=` (id, nom, client,
  moneda; cap altre camp). La marca d'economia del projecte no hi intervé: la marca de comptabilitat ho autoritza i
  l'auditoria ho diu (`expense.direct_cost`).
- **Arxivar.** `POST /expenses/{id}/archive` (`reason`, `confirm: 'destructive'`): treu el cost directe (amb el
  bloqueig del mes) i la despesa surt dels totals i de les exportacions, que la poden incloure marcada (`archived`).
  `POST /expenses/{id}/restore` la torna.
- **Recurrents** (`recurring_expenses`): `legal_entity_id`, `supplier_id`, `category_id`, `description`, `currency`,
  plantilla de línies (jsonb: base estimada, tipus, règim), `withholding_type_id`, `document_kind`, `period_unit`
  (`month` | `quarter` | `year`), `every` (1–24; «cada N mesos» = `month` amb `every = N`), `next_on`,
  `notice_days` (0–30, per defecte 3), `project_id`, `rebillable`, `active`, `version`. El planificador:
  - `notice_days` abans de `next_on`, des de les 08:00, avís `expense_recurring_due` (un cop per renovació);
  - el dia de `next_on`, crea la despesa `to_confirm` amb la plantilla (`issue_date = next_on`) i avança `next_on`
    (el 31 cau a l'últim dia del mes). Idempotent per `(recurring_expense_id, renewal_date)` (índex únic): una caiguda o
    dues instàncies no en creen dues.
  - Una despesa `to_confirm` no compta als totals, no té número ni cost directe i no surt a l'exportació.
    `POST /expenses/{id}/confirm` (amb `version` i, opcionalment, els valors reals) la passa a `recorded`.
- **Període tancat.** `legal_entities.expenses_closed_until` (date, nul = obert). `PUT /legal-entities/{id}/expenses-period`
  (admin de comptabilitat, persona, motiu, auditat). Amb `issue_date` ≤ aquesta data, crear, confirmar, arxivar,
  restaurar o canviar camps fiscals (data, proveïdor, justificant, número, categoria, línies, retenció, moneda, canvi,
  projecte) → `409 period_closed`. Es pot continuar canviant pagament, notes, revisió i justificants.
- **Avisos.** Tipus nous a `TEAM_NOTIFICATION_KINDS`: `expense_recurring_due`, `expense_to_confirm` (el dia que es
  crea) i `expense_payable_overdue`, tots tres a `PUSH_DEFAULT_KINDS`. Destinataris: persones actives amb la marca. Al
  títol, només el proveïdor o el concepte; mai imports.
- **Exportacions** (`produces: 'text/csv'`, i JSON amb `format=json`; `toCsv` neutralitza fórmules):
  - `GET /expenses/register?legalEntityId&from&to`: llibre de factures rebudes (asset 15 §4): número de registre,
    data del document i de l'operació, proveïdor (nom, NIF, país), número del document, tipus de justificant, una fila
    per línia d'impost (base, tipus, quota, règim, deduïble), retenció, total, moneda original i canvi, `incomplete`.
    Només `recorded`; arxivades amb `includeArchived=true`.
  - `GET /expenses/withholdings?legalEntityId&year&quarter`: per perceptor (proveïdor, NIF), tipus de retenció, base,
    percentatge i import.
  - `GET /expenses/summary?legalEntityId&from&to`: totals per categoria (base, impost deduïble i no deduïble, cost) i
    el total anual de les categories `entertainment`, amb el recompte d'incompletes i de per confirmar.
- **Agents i assistent.** Totes les rutes, etiqueta `Accounting`, directes per a un agent amb la marca (registrar no mou
  diners): crear, editar, pagar, confirmar, proveïdors, categories i recurrents. `confirm: 'destructive'`: arxivar
  despeses, proveïdors, categories i recurrents, desfer un pagament i retirar un justificant. Cap ruta nova a
  `approval`. L'assistent porta `createExpense` i `listExpenses` al nucli; la resta, per `searchTools`, amb frases
  noves a `tests/assistant-coverage.test.ts` («registra una despesa», «he pagat la factura de…», «subscripció»,
  «tiquet del dinar»). Els resums de les eines diuen que les dades del tiquet les llegeix l'agent i que el justificant
  va per `createExpenseUploadLink`.
- **Auditoria.** `expense.create`, `expense.update` (camps, no valors), `expense.confirm`, `expense.review`,
  `expense.pay`, `expense.unpay`, `expense.archive`, `expense.restore`, `expense.file_add`, `expense.file_detach`,
  `expense.direct_cost`, `expenses_period.update`, `supplier.*`, `expense_category.*`, `withholding_type.*`,
  `recurring_expense.*`. Sense imports ni proveïdors als `console.error`.
- **Navegació.** Pestanyes de Comptabilitat: Factures · Pressupostos · **Despeses** · **Proveïdors** · **Recurrents** ·
  Catàleg · Configuració (amb **Categories**, **Retencions** i **Període tancat**). Botó «Nova despesa» a la paleta
  d'ordres. Al mòbil, `/accounting/expenses/new` és un formulari curt: justificant (càmera), proveïdor, data, total,
  categoria i «Desglossa l'impost» per a les línies.

## User stories & flows

1. **Dinar amb un client (agent).** L'agent llegeix la foto → `createExpense` (proveïdor nou o existent, tiquet,
   una línia amb l'IGI, «Atencions a clients») → la despesa neix per revisar, amb l'impost no deduïble →
   `createExpenseUploadLink` → el propietari obre l'enllaç al telèfon i hi puja la foto → la revisa a Despeses.
2. **Factura en USD.** Comptable → Nova despesa: proveïdor, `full`, USD, línia en inversió del subjecte passiu, canvi
   i font → hi posa el projecte i «repercutible» → «Marca com a pagada» amb el compte i l'import carregat.
3. **Recurrent.** Recurrents → nova (proveïdor, import estimat, mensual, avís 3 dies) → avís push → el dia, despesa
   «per confirmar» → «Confirma» amb l'import real → rep el número de registre.
4. **Professional amb retenció.** Proveïdor amb retenció del 15 % per defecte → la despesa mostra total, retenció i
   import a pagar.
5. **Gestor.** Despeses → «Exporta» → llibre de rebudes del trimestre (CSV) i retencions → Configuració → Període
   tancat fins al final del trimestre.

## Architecture touchpoints

- `server/database/schema/accounting.ts` (taules noves) i una migració `0048_accounting_expenses.sql` (categories
  inicials i sèrie `expense` per societat com a dades).
- `server/services/accounting/`: `expense-totals.ts` (pur), `expenses.ts`, `expense-files.ts`, `suppliers.ts`,
  `expense-categories.ts`, `withholdings.ts`, `recurring.ts`, `expense-notices.ts`, `expense-exports.ts`; `series.ts`
  (tipus `expense`), `upload-links.ts` (propietari `expense`), `config.ts` (període tancat).
- `server/services/rates.ts` (costos directes: `managed_by_expense`), `month-lock.ts` (reutilitzat), `files.ts`
  (`owner_type`, `origin`), `notifications.ts` i `schema/core.ts` (tipus i push), `server/plugins/scheduler.ts`.
- `server/contracts/routes.ts` i `responses.ts`, `server/assistant/tools.ts`, `services/assistant/hold.ts`.
- `app/pages/accounting/` (`expenses/index`, `expenses/[id]`, `expenses/new`, `suppliers`, `recurring`), components
  `ExpenseForm`, `TaxLinesEditor`, `ReceiptList`, `SupplierPicker`, `ProjectPicker`, `PayExpenseDialog`; i18n `ca.json`.

## API

Totes sota `/api/v1`, etiqueta `Accounting`, `auth: 'any'` i `requireAccounting`, llevat que s'indiqui.

| Ruta | Què |
|---|---|
| `GET` `POST /expense-categories`, `PATCH /expense-categories/{id}` | categories (arxivar amb `active`) |
| `GET` `POST /suppliers`, `GET` `PATCH /suppliers/{id}` | proveïdors |
| `GET` `POST /legal-entities/{id}/withholding-types`, `PATCH /withholding-types/{id}` | retencions (admin, persona) |
| `PUT /legal-entities/{id}/expenses-period` | període tancat (admin, persona) |
| `POST /accounting/expense-preview` | totals d'una despesa sense desar |
| `GET` `POST /expenses`, `GET` `PATCH /expenses/{id}` | despeses |
| `POST /expenses/{id}/confirm` · `/review` · `/archive` · `/restore` | cicle |
| `POST` `DELETE /expenses/{id}/pay` | pagament |
| `GET` `POST /expenses/{id}/files`, `GET` `DELETE /expense-files/{id}`, `POST /expenses/{id}/upload-links` | justificants |
| `GET /accounting/projects` | selector de projecte (id, nom, client, moneda) |
| `GET` `POST /recurring-expenses`, `GET` `PATCH /recurring-expenses/{id}` | recurrents (arxivar amb `active`) |
| `GET /expenses/register`, `GET /expenses/withholdings`, `GET /expenses/summary` | exportacions i resum |

Llista de despeses amb `legalEntityId`, `supplierId`, `categoryId`, `projectId`, `status`, `payment` (`pending` |
`paid` | `overdue`), `needsReview`, `noReceipt`, `incomplete`, `includeArchived`, `from`, `to`, `q`, `limit` i cursor.
Edicions amb `version` (`409 stale`); ordres amb `Idempotency-Key`. Codis d'error nous: `duplicate_expense`,
`tax_mismatch`, `tax_rate_required`, `period_closed`, `managed_by_expense`, `not_to_confirm`, `already_paid`,
`not_paid`, `expense_archived`, `invalid_bank_account`, `invalid_category`, `invalid_supplier`.

## Schema

- `expense_categories`, `suppliers`, `withholding_types`, `expenses`, `expense_tax_lines`, `recurring_expenses` (camps a
  «Decisions locked»).
- `legal_entities` + `expenses_closed_until`.
- `direct_costs` + `expense_id` (únic, FK).
- `files` + `origin`, `detached_at`; `files.owner_type` + `expense`.
- `upload_links.owner_type` + `expense` (el `CHECK` canvia).
- `number_series.kind` + `expense`; `SERIES_KINDS` també.
- Restriccions: únic parcial de duplicats; únic `(recurring_expense_id, renewal_date)` (ronda 3); únic
  `(legal_entity_id, register_number)` on no és nul; `CHECK` `register_number` ⇔ `recorded`; `CHECK` pagada ⇔
  `paid_on` amb mètode; percentatges 0–100; `every` 1–24.

## Behaviors

Per ordre de risc:

1. Sense `canManageAccounting`, totes les rutes de despeses responen `403`, també amb `canViewFinance` o un token
   d'agent sense la marca; `GET /accounting/projects` no retorna cap camp de contingut.
2. L'impost d'un tiquet o d'una simplificada no qualificada no és deduïble; el d'una completa ho és amb el % de la
   categoria; la inversió del subjecte passiu calcula la quota, no la paga i la dedueix.
3. Els totals (diverses línies, conversió de moneda, retenció, arrodoniments) els calcula el servidor en cèntims i
   tenen prova; una despesa en una altra moneda sense canvi és incompleta i no compta com a zero.
4. Dos registres simultanis d'una societat reben números de registre consecutius; una despesa per confirmar no en té.
5. El mateix proveïdor i número de document es rebutja (`409 duplicate_expense`); sense número, avisa.
6. Amb projecte, el cost directe neix, canvia i desapareix amb la despesa en la mateixa transacció; amb el mes tancat,
   `409 period_locked`; des del projecte no es pot tocar.
7. Amb el període tancat, els camps fiscals no es poden canviar (`409 period_closed`) i el pagament sí.
8. El planificador crea una sola despesa per renovació encara que corri dues vegades, avança la data i avisa abans.
9. Una despesa creada per un agent neix per revisar; la de l'assistent, no.
10. Un justificant retirat no s'esborra del disc; l'original electrònic manté el hash; l'enllaç de pujada d'una despesa
    funciona un sol cop i amb les mateixes respostes 404 que el del plantejat.
11. Pagar i desfer el pagament canvien l'estat derivat; una despesa pendent vençuda avisa un cop.
12. El llibre de rebudes té una fila per línia d'impost, només despeses registrades, i neutralitza fórmules; les
    retencions es sumen per perceptor i trimestre.
13. Arxivar treu la despesa dels totals i el cost directe; restaurar-la el torna.
14. El NIF repetit d'un proveïdor avisa sense bloquejar.
15. L'alta ràpida al mòbil, les línies d'impost, pagar, confirmar i exportar es fan només amb el teclat, sense errors
    d'axe (A19).

## Build tickets

### OR-1 — Categories, proveïdors i retencions

- **Goal:** la configuració de despeses existeix i es pot gestionar per API i UI.
- **Scope:** migració (`expense_categories` amb les 16 inicials, `suppliers`, `withholding_types`, sèrie `expense` de
  cada societat, `expenses_closed_until`); serveis i rutes; pestanya «Proveïdors» i, a Configuració, «Categories» i
  «Retencions»; `SupplierPicker`.
- **Deps:** cap (v0.26.0 publicada).
- **Done means:** amb la marca creo un proveïdor amb categoria i retenció per defecte, edito i arxivo categories, i un
  admin crea un tipus de retenció; sense la marca, `403`.
- **Checklist:** `tests/accounting-suppliers.test.ts` (NIF repetit avisa, arxivar, permisos, agent); `contracts.test`;
  tipus; i18n.
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Migració `0048_accounting_expenses` (taules `expense_categories`, `suppliers`, `withholding_types`,
    `legal_entities.expenses_closed_until`, `CHECK` de `number_series.kind`) amb dues sentències de dades afegides a mà:
    les 16 categories (`position` 1–16) i la sèrie `expense` (`D-{YYYY}-{N:4}`, `reset_yearly`) de cada societat. Les
    OR següents hi afegeixen les seves taules. Com que les proves buiden les taules, la prova executa les sentències de
    dades tal com surten del fitxer.
  - `createDefaultSeries` crea també la sèrie `expense` (amb `reset_yearly`) en crear una societat; surt a Configuració ›
    Sèries com a «Despeses (llibre de rebudes)». `expensesClosedUntil` ja és a la resposta de `LegalEntity` (només
    lectura fins a l'OR-7).
  - Categories: `tax_deductible_percent` és `numeric(5,2)` (resposta `"100.00"`); una nova va després de les altres
    (`max(position) + 1`) i la llista s'ordena per `position` i nom. Cap nom únic.
  - NIF repetit: es compara sense espais, punts ni guions i en majúscules (índex d'expressió); un avís per cada altre
    proveïdor actiu (fins a 10). També avisa en editar-lo si el NIF canvia o en restaurar-lo. El NIF es desa tal com
    s'escriu.
  - La retenció per defecte d'un proveïdor pot ser de qualsevol societat (el selector les agrupa per societat); l'OR-2
    decideix què passa si la despesa és d'una altra. La categoria i la retenció per defecte han d'existir i estar actives
    (`400 invalid_category` / `invalid_withholding_type`, codi nou), però només es comproven si canvien: una arxivada que
    ja hi era no impedeix editar el telèfon.
  - Arxivar retencions no porta `confirm: 'destructive'` (com els impostos: són `personOnly`, cap agent ni assistent les
    toca). Categories i proveïdors sí, només quan el cos porta `active: false`.
  - Auditoria: `.create`, `.update`, `.archive` i `.restore`; dels proveïdors només els noms dels camps (mai dades
    fiscals); de categories i retencions, el percentatge abans i després.
  - UI: la pestanya «Proveïdors» va entre Pressupostos i Catàleg (Despeses i Recurrents arriben amb l'OR-2 i l'OR-6). A
    Configuració, «Retencions» de la societat triada després de les sèries i «Categories» al final, visibles encara que
    no hi hagi societat i editables per tothom amb la marca. `SupplierPicker` (còpia de `ClientPicker`) cerca per nom,
    raó social i NIF, mostra el NIF i només ofereix arxivats en mode filtre (`anyLabel`); encara no el fa servir cap
    pantalla (l'OR-2).

### OR-2 — Despesa i càlcul

- **Goal:** una despesa es registra amb línies d'impost, retenció i moneda, i el servidor en calcula els totals.
- **Scope:** `expenses`, `expense_tax_lines`; `expense-totals.ts`; `POST /accounting/expense-preview`; crear, editar,
  llegir, llistar; número de registre; duplicats; incompleta; arxivar i restaurar; pestanya «Despeses» (llista amb
  filtres i peu de totals) i fitxa amb `ExpenseForm` i `TaxLinesEditor`.
- **Deps:** OR-1.
- **Done means:** per API i per UI registro una completa amb dos tipus, un tiquet, una en USD amb inversió i una amb
  retenció, i els totals, el deduïble i l'import a pagar surten com diu la regla.
- **Checklist:** `tests/expense-totals.test.ts` (pur: deduïble per justificant, inversió, conversió, arrodoniments,
  tolerància de la quota); `tests/expenses.test.ts` (número concurrent, duplicats, incompleta, arxivar, `stale`).
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Migració `0048_accounting_expenses` regenerada amb `expenses` i `expense_tax_lines` (les sentències de dades de l'OR-1
    continuen al final). Ja hi són les columnes de pagament (`due_date`, `paid_on`, `payment_method`, `bank_account_id`,
    `charged_amount`, amb el `CHECK` pagada ⇔ data i mètode), de projecte (`project_id`, `rebillable`, `direct_cost_id` amb
    FK a `direct_costs`) i `recurring_expense_id` **sense FK** (l'afegeix l'OR-6 amb la taula), i els índexs únics de
    duplicats, de número de registre i `(recurring_expense_id, issue_date)`. Una BD local que ja tenia la 0048 de l'OR-1
    s'ha de recrear.
  - Imports de les línies sempre ≥ 0 (cap despesa rectificativa de proveïdor en aquesta fase). `description` és opcional
    (un tiquet ràpid no en té). `documentKind` és obligatori a l'API; la UI proposa «Tiquet».
  - Línia `normal` sense percentatge: la quota tal com arriba (sense comprovació possible) o cap. És el «total sense
    desglossar» del formulari curt: una línia amb el total com a base. Exempta i no subjecta amb `taxRateId` → `400
    invalid_tax_rate`; amb quota ≠ 0 → `400 tax_mismatch`. La inversió també accepta una quota donada dins la tolerància.
  - La part no deduïble d'una línia en inversió (si el % deduïble és < 100) compta com a cost. Conversió: base, quota i
    deduïble de cada línia × canvi; el no deduïble convertit és quota − deduïble convertits (sempre quadra).
  - Retenció: la base és a la moneda del document; l'import es calcula en aquesta moneda i després es converteix. En
    editar sense `withholdingBase`, la base explícita es conserva si no canvien ni el tipus ni les línies; si no, torna
    a la suma de bases. La retenció per defecte del proveïdor només s'aplica en crear i si el tipus és de la mateixa
    societat i actiu; si és d'una altra, la despesa queda sense retenció (sense avís).
  - Categoria: per defecte la del proveïdor en crear; sense cap, `400 category_required` (codi nou). Canviar la categoria
    sense enviar `lines` no canvia el % deduïble de les línies desades (cal reenviar-les; la UI ho fa sempre).
  - Número de registre: l'any del patró és el del dia en què es registra (zona de la instal·lació), no el del document,
    perquè el llibre és per ordre d'entrada i una factura de desembre entrada al gener no topa amb `date_before_last`.
  - Duplicats: comprovació prèvia dins la transacció (amb la sèrie bloquejada) i l'índex únic com a xarxa, dins un
    *savepoint* perquè la carrera perduda també torni `409 duplicate_expense` amb `expenseId`. Restaurar o editar cap a un
    número ja actiu → el mateix 409. `possible_duplicate` compara societat, proveïdor (o cap), data, moneda i
    `document_total`, només sense número; surt en crear i en editar si canvien aquests camps o les línies.
  - `needs_review = true` si l'actor és `kind = 'agent'` **o** un assistent OAuth (`actor.oauth`), com diu «Revisió»;
    l'assistent intern (`actor.assistant`), no. Codis nous: `invalid_supplier`, `category_required`, `tax_mismatch`,
    `tax_rate_required`, `duplicate_expense`, `expense_archived`, `not_archived`.
  - Llista per data de creació (cursor com factures). `summary` suma totes les pàgines que compleixen els filtres, només
    registrades, actives i completes, per moneda de la societat, i compta les incompletes. Filtres `payment`,
    `noReceipt` i `projectId` arriben amb les OR-3/4/5.
  - Auditoria: `expense.create` (societat, estat, número, revisió, avisos), `expense.update` (noms de camps i `lines`),
    `expense.archive|restore` (número); mai imports ni dades del proveïdor. `dueDate` ja és editable (el pagament, a
    l'OR-3).
  - UI: pestanya «Despeses» entre Pressupostos i Proveïdors; `/accounting/expenses/new` és el formulari curt (proveïdor,
    data, categoria, justificant, total) amb «Desglossa l'impost» (`TaxLinesEditor`) i «Altres dades»; la fitxa
    `/accounting/expenses/[id]` és el mateix `ExpenseForm`, amb «Arxiva» (diàleg amb motiu) i «Restaura»; arxivada és de
    només lectura. Totals de `POST /accounting/expense-preview` (debounce, respostes tardanes descartades); conflicte
    `409 stale` camp per camp com els documents (les línies, un sol camp). Encara no hi ha «Nova despesa» a la paleta
    d'ordres (OR-10).

### OR-3 — Pagament i venciment

- **Goal:** se sap què queda per pagar i avisa quan venç.
- **Scope:** `pay` i desfer; estat derivat i filtre `payment`; `expense_payable_overdue` al planificador i a
  `PUSH_DEFAULT_KINDS`; `PayExpenseDialog`.
- **Deps:** OR-2.
- **Done means:** marco una despesa pagada amb compte i import carregat i la desfaig; una de pendent vençuda avisa un
  cop a cada persona amb la marca, també per push.
- **Checklist:** `tests/expense-payments.test.ts` (compte d'una altra societat, doble pagament, avís un sol cop).
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Sense migració: les columnes de pagament ja hi eren (OR-2) i `notifications.kind` no té `CHECK`.
  - `POST /expenses/{id}/pay`: `paidOn` opcional (per defecte avui, mai futur: `400 paid_on_future`, el mateix codi que
    els cobraments, amb el text ampliat), `method`, `bankAccountId` (actiu i de la mateixa societat; qualsevol moneda,
    perquè una factura en USD es pot pagar des del compte en EUR), `chargedAmount` (> 0, moneda de la societat,
    informatiu: no toca els totals), `version` al cos i `Idempotency-Key`. Ordre de les comprovacions: arxivada
    (`expense_archived`), estat (`already_paid` / `not_paid`), `version` (`stale`). Pagar i desfer pugen la `version`.
  - `DELETE /expenses/{id}/pay` porta `version` a la query (obligatòria, com `unmarkMonthCloseSent`) i
    `confirm: 'destructive'`. Cap de les dues és `approval` (registrar un pagament no mou diners): `payExpense` és a
    `NOT_OUTWARD` de `tests/proposals.test.ts` perquè el cos té un import.
  - Una despesa «per confirmar» també es pot marcar pagada (una subscripció es cobra abans de confirmar-la); l'avís, no.
  - Estat derivat `paymentStatus` (`pending` | `paid` | `overdue`) a la fitxa i a la llista (amb `dueDate` i `paidOn`);
    la fitxa porta també `paymentMethod`, `bankAccount` (id i nom) i `chargedAmount`. Filtre `payment` (llista separada
    per comes): `pending` = totes les no pagades, vençudes incloses; `overdue` = no pagades amb venciment anterior a avui
    (zona de la instal·lació). Una definició SQL (`overdueOn`) per a la llista, el filtre i l'avís.
  - Avís `expense_payable_overdue` (`server/services/accounting/expense-notices.ts`, al planificador després del de
    factures): només `recorded` i no arxivades; títol = proveïdor, si no el concepte, si no la categoria; `dedupeKey`
    `expense-overdue:<id>` (un cop per despesa i persona, encara que es desfaci el pagament). Destinataris i hora
    compartits amb el de factures (`accountingPeople`, `morningOf` a `overdue-notices.ts`). Push per defecte (deu tipus a
    `PUSH_DEFAULT_KINDS`), al grup «La teva feina» de les preferències.
  - Auditoria: `expense.pay` (número, dia, mètode, compte) i `expense.unpay` (número, dia i mètode que tenia); mai
    imports.
  - UI: a la fitxa, secció «Pagament» entre els avisos i el formulari (estat en text, venciment, com s'ha pagat) amb
    «Marca com a pagada» (`PayExpenseDialog`, compte per defecte de la societat preseleccionat) o «Desfés el pagament»
    (confirmació); el focus torna al botó i les edicions sense desar del formulari es conserven. A la llista,
    `ExpensePaymentBadge` (no a les arxivades), «Venciment: …» mentre no està pagada i el filtre «Pagament».

### OR-4 — Justificants

- **Goal:** cada despesa té els seus justificants, pujats des del mòbil, per API o per enllaç.
- **Scope:** `files.owner_type = 'expense'`, `origin`, `detached_at`; rutes de fitxers; `upload_links` per a despeses i
  `origin` a la pàgina `/u/`; `ReceiptList` amb càmera; filtre `noReceipt`.
- **Deps:** OR-2.
- **Done means:** pujo una foto des del mòbil, un PDF original per API amb un token i un fitxer per enllaç d'un sol ús;
  retirar-ne un el desvincula sense esborrar-lo.
- **Checklist:** `tests/expense-files.test.ts` (hash, origen, retirar, enllaç usat o caducat → 404, permisos).
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Migració `0048_accounting_expenses` regenerada: `files.origin` (`CHECK` amb els tres valors, nul a la resta de
    fitxers), `files.detached_at` + `detached_by` (`CHECK` tots dos o cap) i el `CHECK` d'`upload_links.owner_type` amb
    `expense`. `files.owner_type` no té `CHECK` (només l'enum de Drizzle). Una BD local amb la 0048 anterior s'ha de
    recrear.
  - Servei `server/services/accounting/expense-files.ts`; la lectura multipart (fitxer + camps curts, en qualsevol ordre;
    un cos tallat no deixa res al disc) és ara `server/services/multipart.ts`, compartida amb la pàgina `/u/`.
  - `POST /expenses/{id}/files`: política de tipus de l'equip (la mateixa que els lliurables), antivirus i 50 MB; no és
    eina MCP (multipart). `origin` per defecte: `photo` si és una imatge, `electronic_original` per a qualsevol altre
    tipus (PDF, ofimàtica, text); un valor desconegut → `400 validation_error` i no es desa res. No toca la `version` de
    la despesa ni cal enviar-la.
  - Retirar (`DELETE /expense-files/{id}`, `confirm: 'destructive'`) un ja retirat no canvia res (sense auditoria nova).
    Una despesa arxivada no admet justificants nous, ni enllaços nous, ni retirar-ne (`409 expense_archived`); un enllaç
    creat abans d'arxivar-la respon el 404 de sempre. La baixada (`GET /expense-files/{id}`) serveix també els retirats;
    la ruta genèrica `/files/{id}` no serveix justificants (404).
  - `GET /expenses/{id}/files` porta `detachedAt` i `scanStatus` a més dels camps demanats; els retirats, amb
    `includeDetached=true`. `hasReceipt` és un `exists` (justificant no retirat) a la fitxa i a la llista; `noReceipt`
    filtra en tots dos sentits.
  - Enllaç (`createExpenseUploadLink`, directe per als agents): mateix servei, 30 minuts, un fitxer, mateixos 404 i límit
    per IP; la pàgina diu «Puja el justificant», `accept="image/*,application/pdf"` i el consell de conservar l'original
    (la del plantejat no canvia). Hi continua la política estricta (de client) perquè la pujada no té sessió. Origen:
    imatge → `photo`, la resta → `electronic_original`.
  - Auditoria: `expense.file_add` (`fileId`, `origin`; per enllaç, també `via: 'upload_link'`, a més de
    `upload_link.use`) i `expense.file_detach` (`fileId`, `origin`); mai el nom del fitxer.
  - UI: `ReceiptList` a la fitxa, després de «Pagament» (només lectura si està arxivada): llista amb l'origen en text,
    baixada, «Retira» amb confirmació, «Mostra els retirats», i «Afegeix» amb el selector d'origen («Automàtic» per
    defecte), barra de progrés (XMLHttpRequest) i l'error en text; «Sense justificant» (text i icona) al títol si no en
    té. A la llista, la marca «Sense justificant» (no a les arxivades) i el filtre «Només sense justificant». El
    formulari curt de `/accounting/expenses/new` encara no porta el camp de càmera (es puja des de la fitxa).

### OR-5 — Projecte i cost directe

- **Goal:** una despesa imputada a un projecte n'és el cost directe, sense entrar-la dos cops.
- **Scope:** `direct_costs.expense_id`; sincronització al servei; `managed_by_expense` a `rates.ts`;
  `GET /accounting/projects`; `ProjectPicker`; la marca «repercutible».
- **Deps:** OR-2.
- **Done means:** imputar, canviar l'import, moure de projecte o de mes, arxivar i restaurar mantenen el cost directe;
  amb el mes tancat, `409 period_locked`; el projecte en mostra el cost i el tancament del mes el repercuteix.
- **Checklist:** `tests/expense-direct-costs.test.ts` (transaccionalitat, bloqueig del mes, moneda, comptable sense
  accés al contingut del projecte).
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Migració `0048_accounting_expenses` regenerada: `direct_costs.expense_id` (FK a `expenses`) amb un índex únic
    **parcial** (`expense_id` no nul i `deleted_at` nul): com a màxim un cost viu per despesa; els retirats queden a la
    taula. Una BD local amb la 0048 anterior s'ha de recrear.
  - Servei `server/services/accounting/expense-direct-costs.ts` (`syncExpenseDirectCost`), cridat dins la transacció de
    crear, editar, arxivar i restaurar (l'OR-6 l'ha de cridar en confirmar). Compara el cost viu amb el que toca (import =
    `cost`, moneda de la societat, `incurred_on = issue_date`, `rebillable`, descripció «categoria · proveïdor», si no
    «categoria · concepte», si no la categoria; 300 caràcters): si no canvia res no escriu ni bloqueja (canviar les
    notes amb el mes tancat funciona). Mateix projecte → actualitza la mateixa fila; un altre projecte → retira
    (`deleted_at`/`deleted_by`) i en crea una de nova; sense cost → retira. `expenses.direct_cost_id` apunta al viu o és nul.
  - Bloqueig: `assertProjectsOpen` (nou a `month-lock.ts`) pren tots els bloquejos de mes del cost antic i del nou alhora,
    en l'ordre global, abans de mirar res (`409 period_locked` amb `month`). La fila de la despesa ja està presa (`FOR
    UPDATE`); dues edicions alhora: una `409 stale` i un sol cost viu.
  - Projecte vàlid: d'una àrea d'empresa (personal o inexistent → `400 invalid_project`, el mateix codi i resposta) i
    en la moneda de la societat (`409 currency_mismatch` amb `projectCurrency` i `companyCurrency`; `addDirectCost` hi
    respon 400, el codi és el mateix). Es comprova en posar-lo o canviar-lo, encara que la despesa sigui incompleta o per
    confirmar. L'estat del projecte no compta (com `addDirectCost`, que no el mira): es pot imputar a un projecte
    completat o arxivat; el selector només amaga els arxivats.
  - `rebillable` sense projecte es desa `false` (sense error); treure el projecte el posa a `false`.
  - Autorització: només la marca de comptabilitat; ni `canViewFinance` ni la visibilitat del projecte (spec). Cap ruta
    nova a `approval` (afegir un cost des del projecte sí que és `approval: 'finance'`; per la despesa, no).
  - Des del projecte: `PATCH`/`DELETE /projects/{id}/direct-costs/{costId}` d'un cost amb `expense_id` → `409
    managed_by_expense` (amb `expenseId`), abans del bloqueig del mes. `DirectCost` porta `expenseId` a totes les
    respostes. La UI hi posa «Ve d'una despesa», «Repercutible» com a text i «Obre la despesa» només amb la marca.
  - `GET /accounting/projects` (`q` per nom de projecte o client, `clientId`, `includeArchived`, `limit` 1–500, 50 per
    defecte): id, nom, client (id i nom), moneda i estat; mai projectes d'àrees personals. Inclou els d'àrees d'empresa
    privades (només el nom): **revisar amb el propietari** si cal amagar-los a qui no n'és membre.
  - Despesa: `project` (id i nom), `rebillable` i `directCostId` a la fitxa; `project` i `rebillable` a la llista, amb el
    filtre `projectId`. Codis a les rutes: `invalid_project`, `currency_mismatch`, `period_locked` a crear, editar i
    restaurar; `period_locked` a arxivar; `managed_by_expense` (nou) als costos directes.
  - Auditoria `expense.direct_cost` (recurs `expense`): `action` (`create` | `update` | `retire`), `directCostId` i
    `projectId`; mai imports.
  - UI: `ProjectPicker` (combobox com `ClientPicker`, opció «Cap projecte» i botó per treure'l, client al costat del nom)
    i «Repercutible al client» (desactivat sense projecte) a «Altres dades»; el resum en diu el projecte. Els errors del
    cost van sota el camp i «Altres dades» s'obre; prop del botó, «mira el camp Projecte». La fitxa diu «Imputada al
    projecte X» (text: el comptable pot no veure el projecte). La llista de despeses encara no mostra el projecte.
  - **Privadesa (corregit el 2026-12-02, abans de l'OR-6).** Un projecte d'una àrea d'empresa només per a membres
    s'ofereix (`GET /accounting/projects`) i s'accepta (crear, editar, confirmar o una recurrent que el posa o el canvia)
    només a qui el veu (`projectVisible` de `access/scope.ts`: membre de l'àrea o participant del projecte; l'admin no és
    especial); si no, `400 invalid_project`, la mateixa resposta que un que no existeix. Mantenir el cost d'un projecte
    que la despesa ja tenia (confirmar, restaurar, el canvi que la completa, la plantilla d'una recurrent) no ho torna a
    mirar. A qui no el veu, la despesa (fitxa i llista) i la recurrent diuen `project: { id, name: null }`; la UI hi
    escriu «(d'una àrea privada)». Proves a `tests/expense-direct-costs.test.ts`. El text d'error `currency_mismatch`
    estava dues vegades a `errors` de `ca.json`: ara és un de neutre.

### OR-6 — Recurrents

- **Goal:** subscripcions i lloguers generen les despeses i avisen abans.
- **Scope:** `recurring_expenses`; rutes; planificador (avís, creació idempotent, avançar la data); `confirm`;
  `expense_recurring_due` i `expense_to_confirm`; pestanya «Recurrents» i filtre «Per confirmar».
- **Deps:** OR-2, OR-3.
- **Done means:** una recurrent mensual avisa 3 dies abans, crea la despesa per confirmar el dia (una sola encara que el
  planificador corri dues vegades) i en confirmar-la rep el número.
- **Checklist:** `tests/recurring-expenses.test.ts` (31 del mes, trimestral, cada N mesos, idempotència, arxivar).
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Migració `0048_accounting_expenses` regenerada: `recurring_expenses` i la FK `expenses.recurring_expense_id` (l'índex
    únic `(recurring_expense_id, issue_date)` ja hi era). Columnes de més: `anchor_day` (el dia de `next_on` quan una
    persona el posa; l'avançament el conserva: 31 de gener → 28 o 29 de febrer → 31 de març) i `estimated_total` (la
    plantilla calculada en desar-la, moneda del document; és l'«estimat» de la llista). La plantilla de línies (jsonb) és
    base, règim i tipus o percentatge (sense quota ni % deduïble: els posa la categoria en crear la despesa). Una BD local
    amb la 0048 anterior s'ha de recrear.
  - Servei `server/services/accounting/recurring.ts`; rutes `GET`/`POST /recurring-expenses`, `GET`/`PATCH
    /recurring-expenses/{id}` (arxivar amb `active: false`, `confirm: 'destructive'`) i `POST /expenses/{id}/confirm`
    (`Idempotency-Key`). La plantilla es resol amb les mateixes regles que una despesa (`resolveExpenseTemplate`: categoria
    i retenció per defecte del proveïdor, tipus de la societat), també en editar-la si canvia un camp de la plantilla;
    arxivar no la torna a validar. La societat no es canvia després de crear-la.
  - `nextOn` ha de ser avui o més endavant en crear-la i en canviar-lo (`400 next_on_past`, codi nou). Recuperada amb un
    `nextOn` passat, salta a la primera renovació des d'avui (no fa les del temps arxivada).
  - Planificador (`runRecurringExpenses`, després dels avisos de despeses vençudes): tot des de les 08:00. Primer crea:
    cada renovació en una transacció pròpia amb la fila presa `FOR UPDATE SKIP LOCKED` (dues execucions alhora: una la
    fa, l'altra se la salta) i l'índex únic com a xarxa; si ja hi ha la despesa d'aquella data només avança. Si el
    planificador ha estat aturat, fa **totes** les renovacions perdudes (fins a 24 per recurrent i execució), cadascuna
    amb la seva data. Després avisa les que tenen `next_on` d'aquí a `notice_days` dies o menys (`notice_days = 0`: cap
    avís previ). Una plantilla que ja no es resol (categoria arxivada, tipus fora de vigència…) se salta, es registra
    només el codi a `console.error` i es torna a provar a la propera execució.
  - La despesa creada: `created_by` = qui va crear la recurrent; auditoria `expense.create` sense actor amb
    `recurringExpenseId`; mai «per revisar» (la confirma una persona o un agent). El projecte de la plantilla no es torna
    a comprovar contra qui la va crear (ja es va comprovar en posar-lo). Auditoria `recurring_expense.create|update|
    archive|restore` (noms de camps) i `recurring_expense.renew` (sense actor: data, propera data i despesa).
  - Avisos: `expense_recurring_due` (recurs `recurring_expense`, enllaç `/accounting?tab=recurring`, `dedupeKey` per
    recurrent i data: un cop per renovació) i `expense_to_confirm` (recurs `expense`, un cop per despesa). Títol =
    proveïdor, si no el concepte, si no la categoria. Tots dos a `PUSH_DEFAULT_KINDS` (12) i al grup «La teva feina».
  - Confirmar: mateix cos que editar (tot opcional, amb `version`); ordre de comprovacions arxivada → `not_to_confirm` →
    `stale`. Pren el número (any del dia que es confirma), duplicats (409 o avís, sempre es miren) i neix el cost directe
    (amb el bloqueig del mes). Una despesa confirmada per un agent queda «per revisar», com la que registra. Auditoria
    `expense.confirm` (número, camps, avisos).
  - UI: pestanya «Recurrents» entre Proveïdors i Catàleg (`AccountingRecurring`: llista amb periodicitat, propera data,
    estimat i projecte; formulari amb `SupplierPicker`, categoria, línies estimades, retenció, periodicitat i «cada N»,
    propera data, dies d'avís i `ProjectPicker`). A Despeses, filtre «Només per confirmar» (la marca de la fila ja hi
    era). A la fitxa, la marca i un avís amb «Ves a «Confirma»»; el botó principal del formulari és «Confirma» (envia el
    formulari encara que no hagi canviat). Una despesa per confirmar no es pot desar sense confirmar-la des de la UI (per
    API, `PATCH` sí).

### OR-7 — Període tancat

- **Goal:** el que el gestor ja ha liquidat no es pot tocar.
- **Scope:** `PUT /legal-entities/{id}/expenses-period`; comprovació a tots els camins d'escriptura; Configuració ›
  Període tancat; la fitxa explica per què un camp és de només lectura.
- **Deps:** OR-2, OR-5, OR-6.
- **Done means:** amb el període tancat, crear, confirmar, arxivar o canviar un camp fiscal d'una despesa anterior
  respon `409 period_closed`, i pagar-la i afegir-hi justificants funciona.
- **Checklist:** `tests/expenses-period.test.ts`.
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Sense migració (la columna `expenses_closed_until` ja hi era). Servei `server/services/accounting/expenses-period.ts`:
    `GET` i `PUT /legal-entities/{id}/expenses-period` (`closedUntil` o `null`, `reason` obligatori; el `PUT` és
    `adminOnly` + `personOnly` + `requireAccountingAdmin`, el `GET` és de qualsevol amb la marca, agents inclosos). Les
    societats no tenen `version`: com `PUT /legal-entities/{id}`, sense; dues persones alhora queden totes dues a
    l'auditoria. Una data futura → `400 closed_until_future` (codi nou): no es pot haver liquidat el que no ha passat.
    Resposta `ExpensesPeriod` amb `lastChange` (qui, quan, motiu) llegit de l'auditoria `expenses_period.update`
    (`from`, `to`, `reason`).
  - Bloqueig: tota escriptura de despeses llegeix la data amb la fila de la societat `FOR SHARE` i el `PUT` la pren
    `FOR UPDATE`: un tancament espera que acabi l'escriptura en curs (prova). `409 period_closed` porta `closedUntil`.
  - Camps fiscals = els que surten al llibre o canvien l'impost deduïble: proveïdor, categoria, justificant, número,
    data del document i de l'operació, moneda, canvi i font i dia del canvi, retenció, projecte i «repercutible», i les
    línies. Es comparen els **valors calculats** (columnes i línies desades) amb els que hi havia: reenviar el mateix
    formulari (la UI envia sempre les línies) no és un canvi. Concepte, venciment i notes no són fiscals. La comprovació
    va abans de prendre el número i del cost directe (mai `period_locked` en lloc de `period_closed`). Data antiga i
    nova; la societat d'una despesa no es pot canviar (només en crear-la).
  - Confirmar una despesa del període tancat → `409` sempre (encara que el cos en canviï la data). Arxivar i restaurar
    només es bloquegen si és `recorded`: una «per confirmar» no és a cap llibre i es pot arxivar (p. ex. una renovació
    que no arribarà) o restaurar.
  - Planificador: una renovació amb data dins el període tancat **no es crea** (el període no rep res de nou, ni «per
    confirmar»): avança la data, auditoria `recurring_expense.renew` amb `expenseId: null` i `skipped: 'period_closed'`,
    i avís. Avís nou `expense_recurring_failed` (a `TEAM_NOTIFICATION_KINDS`, preferències i i18n; **no** a
    `PUSH_DEFAULT_KINDS`, que continuen sent 12), un cop per renovació (`dedupeKey` per recurrent i data), també quan una
    plantilla ja no es resol: aquesta es continua reintentant cada execució, però el primer cop de cada renovació deixa
    `recurring_expense.renew_failed` (només el codi) i és l'únic que escriu a `console.error`.
  - `Expense.periodClosedUntil` (fitxa): el dia de tancament si la despesa hi cau, si no `null`.
  - UI: Configuració › «Període tancat» (`AccountingExpensesPeriod`, després de Retencions; índex de seccions): estat
    en text, últim canvi (qui, quan, motiu) i, per a l'admin, data (com a molt avui) + motiu amb «Tanca fins a aquesta
    data» i «Obre-ho tot». A la fitxa, avís amb el cadenat; el formulari deixa els camps fiscals desactivats i en desar
    envia només concepte, venciment i notes; «Arxiva» / «Restaura» no surten en una registrada; una «per confirmar» del
    període és de només lectura i l'avís diu d'arxivar-la o reobrir el període. Pagament i justificants, igual.
  - De passada: `app/components/ProjectPicker.vue` estava tallat des de l'OR-5 (al commit li faltaven les últimes línies
    de la plantilla; Vite donava 500 a la fitxa de despesa i al formulari). S'ha completat com `SupplierPicker` (missatges,
    «n'hi ha més», ajuda, error i anunci).

### OR-8 — Exportacions i resum

- **Goal:** el gestor rep el llibre de rebudes i les retencions sense refer-los.
- **Scope:** `register`, `withholdings` i `summary` (CSV i JSON); botó «Exporta» i resum per categoria a la pestanya.
- **Deps:** OR-2, OR-4.
- **Done means:** baixo el llibre del trimestre amb una fila per línia d'impost i les retencions per perceptor, i el
  resum mostra el total anual d'atencions.
- **Checklist:** `tests/expense-exports.test.ts` (columnes, fórmules neutralitzades, incompletes, arxivades).
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Servei `server/services/accounting/expense-exports.ts`; rutes `GET /expenses/register`, `/expenses/withholdings`
    (`produces: 'text/csv'`, JSON amb `format=json`, `Content-Disposition` amb `expense-register-<from>-<to>.csv` i
    `expense-withholdings-<any>[-q<n>].csv`) i `/expenses/summary` (JSON; per tant, també eina MCP). Lectura amb la marca,
    agents amb token de lectura inclosos. Les dues de fitxer no són eines MCP (com totes les `produces`); l'OpenAPI
    documenta les dues respostes quan una ruta de fitxer té esquema.
  - Període per **data del document** (com la llista i el període tancat), no per data d'entrada. Ordre del llibre: número
    de registre (`collate "C"`; amb el patró per defecte és l'ordre d'entrada), després la línia.
  - Llibre: una fila per línia d'impost amb les columnes de l'asset 15 §4 + categoria, % i import de la retenció, total,
    moneda de la societat i l'original (base i quota del document), canvi, font i dia, `incomplete` i `archived`. Cada
    línia es converteix com els totals desats (`computeExpenseTotals`). La retenció (import) i el total són de la despesa:
    només a la primera línia (una suma de la columna quadra); el nom i el % de la retenció, a totes. Incompleta: imports
    de la societat buits (mai 0). Capçaleres CSV en anglès `snake_case`, claus JSON en `camelCase`.
  - Retencions: per proveïdor, tipus i percentatge (si el % d'un tipus ha canviat, surten dues files), base convertida
    despesa per despesa, `count` i `incompleteCount` (les que no tenen canvi no sumen). `quarter` opcional (sense, l'any
    sencer, útil per als resums anuals). Per data del document: **punt per al gestor** (la retenció es merita en pagar).
  - Resum: per categoria (només registrades, actives i completes), totals, total anual de les `entertainment` (any de
    `to`, si no l'actual) i recomptes d'incompletes i per confirmar del període.
  - UI: a Despeses, menú «Exporta» (desplegable `<details>`, enllaços de baixada amb la sessió) amb el llibre de la
    societat i les dates dels filtres (i les arxivades si el filtre les inclou) i les retencions del trimestre on cau la
    data «fins a» (o «des de», o avui); amb diverses societats i cap al filtre, demana triar-ne una. Sota els totals,
    «Per categoria» (`ExpenseCategorySummary`, plegat; es carrega en obrir-lo): taula amb el total, el d'atencions de
    l'any amb la nota que el límit de l'1 % l'aplica el gestor, i les incompletes i per confirmar.

### OR-9 — Agents i assistent

- **Goal:** el camí de la foto a l'agent funciona de punta a punta.
- **Scope:** `needs_review` i `review`; resums i errors de les eines; nucli i frases de l'assistent;
  `confirm: 'destructive'` a `tests/assistant.test.ts`; prova del recorregut MCP.
- **Deps:** OR-4.
- **Done means:** un agent amb la marca crea el proveïdor i la despesa per revisar i rep l'enllaç; l'assistent troba les
  eines amb les frases típiques i deixa pendent arxivar.
- **Checklist:** `tests/expenses-agents.test.ts`, `assistant-coverage.test.ts`, `assistant.test.ts`, `contracts.test`.
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Sense migració (les columnes de revisió ja hi eren). `POST /expenses/{id}/review` (`reviewExpense`): `personOnly`
    (agent → `403 agent_not_allowed`, assistent intern o OAuth → `403 assistant_not_allowed`; el servei ho torna a
    comprovar), `version` al cos (puja), sense `Idempotency-Key` (marcar-la dos cops ja és `409`). Ordre: arxivada
    (`expense_archived`) → no és per revisar (`409 not_needing_review`, codi nou) → `stale`. No és camp fiscal: funciona
    amb el període tancat. Auditoria `expense.review` (només el número de registre). Cap `approval` ni `confirm`.
  - Una despesa d'una persona mai és per revisar; editar-la (també un agent) no la hi torna; confirmar-la un agent sí
    (OR-6). Com que `reviewExpense` és `personOnly`, no és eina MCP ni de l'assistent.
  - Eines: `createExpense` diu que les dades les llegeix l'agent (sense OCR), que els imports són cadenes decimals, quins
    justificants dedueixen, que neix «per revisar» i que el justificant va per `createExpenseUploadLink` o, amb un token
    HTTP, per `POST /expenses/{id}/files`; `lines` explica la inversió del subjecte passiu; `payExpense` diu que no mou
    diners; `listExpenses`, el filtre `needsReview`; `uploadExpenseFile`, que per MCP cal l'enllaç. Les instruccions del
    servidor MCP hi afegeixen el recorregut de la foto.
  - Assistent: nucli de 38 (`createExpense`, `listExpenses`; sense la marca, 32 com abans; el límit d'eines d'un torn
    amb pàgina de client passa de 40 a 42). Sinònims: «despesa» → `expense` (i `cost`), proveïdor, tiquet, justificant,
    subscripció/recurrent, confirma, retenció, categoria, llibre/rebudes/exporta/resum, i «pagat/pagada» → també
    `expense` («he pagat la factura» és `payExpense`; «cobrada» continua sent `createInvoicePayment`). El llibre i les
    retencions són fitxers (no eines): «exporta el llibre de rebudes» troba `expenseSummary`.
  - Proves: `tests/expenses-agents.test.ts` (recorregut MCP sencer amb l'enllaç `/u/`, revisió, permisos, cap
    `approval`, assistent intern); el client MCP de proves és ara `tests/mcp-client.ts` (el fa servir també
    `accounting-mcp.test.ts`); `route-runner.ts` porta les rutes de despeses que fan servir.
  - UI: a la fitxa, avís «L'ha registrada un agent…» amb «Marca com a revisada» (manté les edicions del formulari com
    pagar) i, un cop revisada, «revisada el …» a la capçalera, on va el focus. El filtre «Només per revisar» i la marca
    «Per revisar» (text) de la llista ja hi eren des de l'OR-2.

### OR-10 — Accessibilitat, teclat i mòbil

- **Goal:** A19 als recorreguts nous.
- **Scope:** `e2e/accounting-expenses.spec.ts` (alta ràpida al mòbil, línies d'impost amb el teclat, pagar, confirmar,
  exportar) i les vistes noves a `e2e/a11y.spec.ts`.
- **Deps:** OR-1–OR-9.
- **Done means:** els recorreguts passen només amb el teclat, a 390 i 1440 px, en clar i fosc, sense errors d'axe.
- **Checklist:** `bun run build && bun run test:e2e` (suite completa un cop, al final de la versió).
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Forats de UI tancats: el formulari curt de `/accounting/expenses/new` porta, el primer, «Foto o PDF del justificant»
    (opcional, `accept="image/*,application/pdf"`, slot `first` d'`ExpenseForm`); es puja amb `POST /expenses/{id}/files`
    (origen automàtic) un cop creada la despesa. Si la pujada falla, la despesa queda registrada i la fitxa ho diu amb un
    `role="alert"` sobre «Justificants» (amb el motiu) fins que se n'afegeix un. La llista de despeses diu «Projecte: …»
    («(d'una àrea privada)» si no es veu) i té el filtre «Projecte» (`ProjectPicker`, «Qualsevol projecte»). «Nova
    despesa» és a la paleta d'ordres (Accions, amb la marca; també es troba escrivint).
  - A11y corregit: Esc al menú «Exporta» el tanca i torna el focus al botó (abans el perdia); la taula de «Per categoria»
    desplaça dins una regió amb nom i focus. La resta de vistes noves no tenia cap error d'axe.
  - E2E: `e2e/accounting-expenses.spec.ts` (11 recorreguts, projectes `accounting-expenses` 1280×900 i
    `accounting-expenses-mobile` 390×844): alta ràpida amb justificant triat amb el teclat, justificant refusat, línies
    d'impost (segona línia, exempta, inversió, treure), resposta tardana del càlcul, pagar i desfer, confirmar, revisar,
    «Exporta», període tancat i la paleta. 17 vistes noves a `e2e/a11y.spec.ts` × 4 (clar/fosc, escriptori/375 px).
    `e2e/seed.ts`: dos proveïdors, una retenció, una recurrent i despeses per a cada estat (per confirmar, per revisar i
    del període tancat, una per projecte de teclat i una per a la matriu); el període es tanca 60 dies enrere.
  - Execució: `accounting-expenses*` 22/22; matriu a11y de les vistes noves 68/68; suite completa 1054 passades,
    5 fallades, 5 saltades. Les fallades no són d'aquesta OR: `hour-bank` (3, `409` en crear temps de la Mia el dia 1) i
    `project-move` (1) fallen igual amb el seed de `HEAD`; `templates` (1) passa sola. `bun run test` 973 passades (2
    saltades); `bun run typecheck` net.

### OR-11 — Docs i verificació

- **Goal:** la documentació diu el que fa el producte.
- **Scope:** `docs/product-spec.md`, `data-model.md`, `permissions.md`, `integrations.md` (enllaç de pujada i API amb
  token), `verification.md`, `roadmap.md`, `decisions.md`; changelog de la v0.27.0.
- **Deps:** OR-10.
- **Done means:** cada comportament de la llista té la seva prova anotada a `docs/verification.md`.
- **Checklist:** `bun run test`, `bun run typecheck`.
- **Fet (2026-12-02).** Decisions de construcció, INICIALS:
  - Al dia: `docs/product-spec.md` (secció «Comptabilitat: despeses, proveïdors i recurrents», la marca a «Qui l'usa»,
    les pestanyes, propostes i «Fora del producte»; la capçalera de la v0.26.0 ja no diu «sense publicar»),
    `data-model.md` (secció «Despeses», columnes noves de `legal_entities`, `direct_costs`, `files`, `number_series` i
    `upload_links`, restriccions, dades de la 0048), `permissions.md` (matriu i secció «Despeses»), `integrations.md`
    (foto → despesa → enllaç per MCP, bot amb token, exportacions com a fitxers, codis d'error), `deployment.md`
    («Upgrading to v0.27.0», `WHITESPRING_SCHEDULER`), `verification.md` (els 15 comportaments, A04, A07, A10, A11, A17,
    A19, A20; la secció de la v0.26.0 passa a «publicada»), `roadmap.md`, `decisions.md` (fila de decisions de
    construcció), el mapa (Notes), AGENTS.md (despeses directes per als agents i projectes d'àrees només per a membres)
    i el changelog.
  - Les 5 fallades de la suite e2e de l'OR-10 són anteriors a aquesta versió: també fallen a `main` (`db9e342`) i,
    repetides aquí, `hour-bank`, `project-move` i `templates` fallen igual (4 de 15). Causes a `docs/verification.md`;
    no es corregeixen en aquesta versió.
  - `ca.json` tenia `assistant.close` i `errors.lost_reason_required` repetides dins el mateix objecte: es queda el text
    que ja es mostrava (l'últim: «Tanca l'assistent», «Per marcar-lo com a perdut cal dir-ne el motiu.»), que serveix
    per al client, el plantejat i la transcripció.
  - Discrepància amb l'spec: un tipus de fitxer no admès (HEIC inclòs) respon `400 file_type_not_allowed`, no `415`
    (és el codi de `files.ts` per a tothom); els docs diuen 400.

### Revisió del nasty judge (ronda 1, 2026-12-02)

- **La moneda d'una societat amb documents no canvia** (`PUT /legal-entities/{id}`: `409 currency_in_use`): si té
  alguna despesa, recurrent, factura o pressupost (arxivats inclosos). Abans, canviar-la deixava «incompleta» una
  despesa de 100 EUR al detall mentre la llista i el resum en sumaven els 100 amb l'etiqueta nova, també en períodes
  tancats. El desament agafa la fila de la societat `FOR UPDATE`; cada escriptura de despesa la llegeix `FOR SHARE`
  abans de mirar-ne la moneda (també en crear-ne). La UI ho diu al costat del camp «Moneda» de Configuració.
- **Un projecte amb despeses no va a una àrea personal** (bloqueig `has_expenses` de `moveProject`, `409 move_blocked`):
  una despesa no arxivada o una recurrent activa imputades. Abans es movia i qualsevol amb la marca podia canviar o
  retirar-ne el cost directe des de la despesa, i les respostes en donaven l'id. `checkExpenseProject` agafa el projecte
  `FOR SHARE`, de manera que una imputació i un moviment simultanis no es creuen.
- **Defensa en profunditat:** la despesa i la recurrent responen `project: null` (sense id) per a un projecte que és a
  una àrea personal, per a tothom (també el propietari, com els pressupostos); en una àrea d'empresa només per a
  membres, `{ id, name: null }` com fins ara. Restaurar una despesa arxivada d'un projecte que ja és personal respon
  `400 invalid_project`.

### Revisió del nasty judge (ronda 2, 2026-12-02)

- **Conflicte `409 stale` amb la retenció:** el tipus i la base de la retenció són un sol element del conflicte
  («Retenció»), com les línies i el total. Abans, agafar el tipus nou que havia desat una altra persona sobreescrivia en
  silenci la base que s'estava editant, i «Mantén el meu» no la recuperava. Ara, si l'altre canvia el tipus i tu la
  base, es pregunta; «Mantén el meu» desa el teu tipus i la teva base, «Agafa el nou» els de la versió nova (prova e2e
  a `accounting-expenses.spec.ts`, escriptori i 390 px).
- **El text del cost directe no depèn del mes tancat:** reanomenar el proveïdor o la categoria canvia el text
  («categoria · proveïdor») que en surt, i una edició posterior de la despesa (notes, venciment) fallava amb
  `409 period_locked` encara que no canviés cap xifra. Ara només demanen el mes obert l'import, la moneda, la data, el
  projecte, «repercutible» i que el cost visqui o es retiri; el text s'actualitza sense el bloqueig, com el nom d'un
  projecte o d'una tasca en un mes tancat: el tancament en conserva la seva còpia (`month_close_lines`), de manera que
  el mes tancat no canvia (`expense-direct-costs.test.ts`).

### Revisió del nasty judge (ronda 3, 2026-12-02)

- **Una renovació és la seva data, no la de la despesa:** el planificador mirava si ja existia la despesa d'una renovació
  per `issue_date`, que `PATCH` i `confirm` deixen canviar. Moure la data d'una despesa generada sobre la renovació
  següent (la factura real arriba amb aquella data) feia que aquesta se saltés en silenci (i el comptador en sumava una
  de creada), i l'índex únic impedia posar dues despeses de la mateixa recurrent el mateix dia. Ara `expenses.renewal_date`
  (date, nul·la): la posa només el planificador en crear-la (= `next_on`), no ve mai de l'entrada ni surt a la resposta
  (tampoc no hi surt `recurring_expense_id`), i l'índex `expenses_recurring_date` és `(recurring_expense_id,
  renewal_date)`. La migració `0048` (no desplegada) s'ha ampliat i omple `renewal_date = issue_date` de les files que
  ja tinguessin recurrent (BD locals). Prova a `recurring-expenses.test.ts`.
- **Cada exportació llegeix un sol moment:** el llibre llegia capçaleres i línies d'impost en dues consultes; una edició
  confirmada entre totes dues barrejava el total antic amb les línies noves. Ara el llibre, les retencions i el resum
  llegeixen dins una transacció `REPEATABLE READ` de només lectura. Prova determinista a `expense-exports.test.ts`: una
  altra connexió bloqueja la taula (`ACCESS EXCLUSIVE`) perquè l'exportació llegeixi la primera part i s'esperi; mentre
  espera, l'edita i confirma. Sense el canvi, el llibre donava línies de 200 amb el total de 121 i el resum no
  comptava una despesa que s'havia arxivat després de començar; amb el canvi, tot és d'abans de l'edició. Les retencions
  (una consulta i la moneda de la societat, que ja no canvia) entren a la mateixa transacció sense prova pròpia.
