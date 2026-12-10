# Comptabilitat 1: pressupostos i factures — spec

## Version & scope

**v0.26.0** · brief [features/accounting-invoicing.md](../features/accounting-invoicing.md) · mapa [accounting](../plans/accounting/map.md).

**Dins:** R1–R15 del brief.

**Fora** (del [mapa](../plans/accounting/map.md), Out of scope i fases següents):
- despeses, proveïdors, subscripcions i push (fase 2); comptes de tresoreria, panell i exportacions (fase 3); actius i
  nòmines (fase 4);
- comptabilitat formal, factura electrònica, factures recurrents, retencions, conversió de moneda, crèdit de client;
- res al portal; OCR i visió; càrrega de l'històric d'Akaunting.

## Decisions locked

Tiquets:
- [06 Abast i fases](../plans/accounting/decisions/06-abast-i-fases.md): registre de gestió; la numeració continua a la 400; sense OCR.
- [07 Fiscalitat, numeració i llengua](../plans/accounting/decisions/07-fiscalitat-impostos-numeracio-i-llengua.md): tot per societat; un impost per línia; «sense impost» amb motiu; sèries amb patró; `F-2026-0400`; segona llengua opcional.
- [08 Pressupost, proposta i facturació parcial](../plans/accounting/decisions/08-pressupost-proposta-i-facturacio-parcial.md): `quotes` amb revisions i vincle al plantejat; fites; el tancament genera l'esborrany.
- [09 Factura, cobraments, PDF i enviament](../plans/accounting/decisions/09-factura-cobraments-pdf-i-enviament.md): dos eixos d'estat; cobraments parcials; descomptes; rectificativa; Typst; correu i enllaç signat.
- [10 Agents i IA](../plans/accounting/decisions/10-agents-i-ia.md): esborranys directes, la resta amb aprovació; «Proposa línies»; enllaç de pujada.
- [14 Permisos](../plans/accounting/decisions/14-permisos-de-comptabilitat.md): `canManageAccounting`.
- Recerca: [01](../plans/accounting/decisions/01-requisits-legals-de-factures-i-pressupostos-a-andorra.md), [02](../plans/accounting/decisions/02-generacio-de-pdf-al-servidor.md), [04](../plans/accounting/decisions/04-la-comptabilitat-lleugera-en-eines-comparables.md), [05](../plans/accounting/decisions/05-fitxers-foto-i-avisos-per-a-agents-i-mobil.md).

Decisions de spec, INICIALS:
- **Permís.** `internal_memberships.can_manage_accounting` (admin: cert en crear el perfil; la migració el posa a cert
  als admins existents). `Actor.canManageAccounting`; `requireAccounting(actor)` → `403 accounting_forbidden`. Surt a
  `/me`, a `updateUser` i al formulari d'invitació («Comptabilitat»). Un agent el rep com la marca d'economia.
- **Què veu el comptable.** Les rutes del mòdul retornen projeccions: del client, nom i dades fiscals; del projecte i
  del plantejat, id i nom. Cap ruta de comptabilitat retorna contingut de projectes. Un selector de client propi
  (`GET /accounting/clients`) evita dependre de les àrees.
- **Societat obligatòria.** Tot document porta `legal_entity_id`. Amb una sola societat activa, es tria sola.
- **Càlcul** (`server/services/accounting/totals.ts`, funcions pures sobre cèntims `BigInt`):
  - línia: `quantitat × preu`, arrodonit al cèntim; menys el descompte de línia (percentatge, arrodonit al cèntim);
  - descompte global (percentatge o import) repartit entre les línies en proporció a la seva base, amb el cèntim
    sobrant a la línia més gran;
  - impost: per cada tipus, `round(suma de bases × percentatge)`; «sense impost» no en genera i s'agrupa pel seu motiu;
  - total = bases + impostos. La resposta porta línies, grups d'impost i totals, tot en strings decimals.
  - Quantitat amb fins a 3 decimals; preu i imports, 2. Un percentatge desconegut no és 0: una línia sense impost
    triat ni motiu deixa el document «incomplet» i no es pot emetre (`409 tax_required`).
- **Impost proposat.** En crear una línia sense impost explícit, el servei posa: país del client = país de la societat
  → el tipus per defecte de la societat; un altre país → «sense impost» amb el motiu per defecte per a clients de fora;
  país del client desconegut → res (incomplet). Mai canvia una línia ja desada.
- **Unitats.** Enum `hour` | `day` | `month` | `unit`; etiquetes per i18n.
- **Sèries.** `number_series (legal_entity_id, kind, pattern, next_number, reset_yearly, last_year)`, una per societat
  i tipus (`invoice`, `credit_note`, `quote`), creades amb la societat amb els patrons per defecte i `next_number = 1`.
  Emetre fa, en una transacció: `SELECT … FOR UPDATE` de la sèrie, format del número, `next_number + 1`, desat del
  document. Dues emissions alhora donen números consecutius i cap forat; si la transacció falla, el número no es gasta.
  `next_number` es pot canviar lliurement mentre la sèrie no ha emès res; després, només cap amunt, per un admin, amb
  motiu i auditat. `UNIQUE (legal_entity_id, kind, number)` als documents.
- **Emetre** (`POST /invoices/{id}/issue`): comprova dades fiscals (`409 fiscal_data_missing` amb `data.missing`),
  línies i impostos complets, sèrie; assigna número i `issue_date` (avui al fus de la instal·lació si no en té; qualsevol
  data, també anterior a l'última emesa de la sèrie: el número segueix l'ordre d'emissió, v0.36.4); desa `issuer_snapshot` i
  `client_snapshot` (jsonb amb nom, domicili, identificador, país) i els totals; genera el PDF i el desa a `files` amb
  el hash. Idempotent amb `Idempotency-Key`.
- **Immutabilitat.** Una factura emesa només accepta: cobraments, enviaments, enllaços, notes internes i rectificar.
  Qualsevol altra edició, `409 invoice_locked`. Un esborrany es pot esborrar (no té número); una emesa, mai.
- **Rectificativa.** `invoices.kind = 'credit_note'`, `rectifies_invoice_id`, motiu obligatori, sèrie pròpia, imports
  amb signe (diferències). `POST /invoices/{id}/credit-notes` crea l'esborrany: amb `full: true`, totes les línies en
  negatiu. En emetre una rectificativa pel total, l'original passa a `cancelled` i el seu pendent a zero. Una
  rectificativa parcial redueix el pendent de l'original.
- **Estat de cobrament** (derivat en llegir, mai desat): `pendent` = total − rectificatives − cobraments;
  `unpaid` | `partial` | `paid`, i `overdue` si hi ha pendent i `due_date` < avui. Esborranys i anul·lades no en tenen.
- **Cobraments.** `invoice_payments (invoice_id, paid_on, amount, method, bank_account_id, note)`. `409 overpaid` si
  supera el pendent. Esborrar-ne un és possible (auditat). A la fase 3 passen a ser moviments de compte sense migrar
  dades: `bank_accounts` ja és la taula de comptes.
- **Venciment.** `due_date` = data d'emissió + dies del client o, si no en té, de la societat (30). Editable a
  l'esborrany. Avís nou `invoice_overdue` (planificador, un cop per factura, a qui té la marca; sense import al títol).
- **Pressupost.**
  - `quotes` amb `revision` (1…) i `quote_revisions` (fotografia jsonb de la revisió anterior, només lectura). Editar
    un esborrany el canvia al lloc; editar-ne un d'enviat (`PATCH` amb `revise: true`) desa la fotografia, puja
    `revision` i el torna a esborrany amb el mateix número.
  - Número en el primer enviament; `valid_until` opcional; `expired` derivat. Acceptar i rebutjar només des d'enviat.
  - `POST /quotes/{id}/accept` amb `winPlanned: true` crida `winPlanned` en la mateixa transacció, amb el net del
    pressupost com a import acordat (demana també el que ja demana guanyar un plantejat).
  - No té impostos legals propis però es calcula igual que la factura.
- **Pla de facturació.** `quote_milestones (quote_id, position, label, percent | amount, expected_on, invoice_id)`.
  Tot percentatges o tot imports; ha de sumar 100 % o el net (`409 plan_mismatch`). `POST /quotes/{id}/invoices`:
  - `{ milestoneId }` → esborrany amb una línia per grup d'impost del pressupost, pel percentatge de la fita, amb
    l'etiqueta i el número del pressupost; l'última fita agafa el cèntim sobrant;
  - sense pla → copia totes les línies;
  - `{ remaining: true }` → una línia per grup d'impost amb el que queda.
  Una fita ja facturada per una factura no anul·lada, `409 already_invoiced`. El pressupost torna `invoiced` i
  `pending` (nets, per moneda), comptant factures emeses menys rectificatives.
- **Tancament del mes.** `POST /month-closes/{id}/invoice` (tancat, sense factura viva) crea un esborrany amb una
  línia per `month_close_lines` (hores: quantitat en hores i preu; fix, cost i bossa: quantitat 1). `month_closes`
  guanya `invoice_id`. Emetre la factura marca el tancament «enviat» amb `external_ref` = número. Reobrir un tancament
  amb factura emesa, `409 has_invoice`; amb esborrany, l'esborra.
- **PDF.** `server/services/accounting/pdf.ts` crida `typst compile` (binari a `TYPST_BIN`, per defecte `typst`) amb:
  una plantilla del repositori (`server/pdf/invoice.typ`, la mateixa per a pressupost i rectificativa), les dades en un
  JSON i el logotip en un directori temporal, `--root` en aquest directori, `--font-path` als tipus de lletra del
  repositori, `--ignore-system-fonts`, data de creació fixada i temps màxim de 20 s. **Cap text d'usuari entra al
  codi Typst:** tot arriba com a dades. Esborrany: marca d'aigua i sense desar. Emès: es genera un cop i es desa.
  Sense binari, `503 pdf_unavailable`; `GET /integrations` ho diu.
- **Plantilla.** Per societat: logotip (`POST /legal-entities/{id}/logo`, PNG, JPEG o SVG rasteritzable per Typst;
  fitxer a `files`, `owner_type = 'legal_entity_logo'`), color d'accent, text de peu, notes per defecte i línia
  registral. Per document: compte bancari que hi surt, notes i `second_locale` (`es` | `en` | cap). Etiquetes del PDF
  des d'i18n (`pdf.*`), amb la segona llengua al costat quan n'hi ha.
- **Enviament.** `POST /invoices/{id}/send` i `/quotes/{id}/send`: destinataris (per defecte, el correu de facturació
  del client), assumpte i text editables. Encua un correu amb `email_outbox.attachment_file_id` (el PDF desat; per a
  un pressupost, es genera i es desa en aquest moment). Sense SMTP: `409 mail_unavailable` i res no canvia. Desa
  `sent_at` i `sent_to`. Marcar com a enviat a mà (`sentManually: true`) no necessita SMTP.
- **Enllaç signat.** `share_links (resource_type, resource_id, token_hash, expires_at, revoked_at, created_by,
  last_used_at, uses)`. El token només es veu en crear-lo; URL `APP_URL/d/<token>`. Caduca als 7 dies (1–30). La ruta
  pública `server/routes/d/[token].get.ts` serveix només el PDF, amb `no-store`, `X-Robots-Tag: noindex` i
  `Referrer-Policy: no-referrer`; token desconegut, caducat o revocat → 404. Límit de peticions per IP.
- **Enllaç de pujada.** `upload_links (owner_type, owner_id, token_hash, expires_at, used_at, created_by)`, 30 min, un
  sol ús. `POST /planned-projects/{id}/upload-links` torna la URL `APP_URL/u/<token>`: una pàgina mínima amb un camp de
  fitxer que puja per `storeStream` (mateixos límits, tipus i antivirus). Fitxers del plantejat a `files`
  (`owner_type = 'planned_project'`), llistats a `GET /planned-projects/{id}/files`.
- **Aprovació i confirmació.**
  - `approval: 'accounting'` (classe nova, vegeu sota): emetre una factura o una rectificativa, enviar (factura i
    pressupost), acceptar i rebutjar un pressupost, crear i esborrar cobraments, crear un enllaç signat i crear la
    factura des del tancament del mes.
  - Directe per a un agent amb la marca: crear, editar i esborrar esborranys, catàleg, pla de facturació, crear
    l'esborrany de factura des d'un pressupost, enllaç de pujada, càlcul i lectures.
  - `personOnly` i `adminOnly`: societat, impostos, motius, sèries, comptes bancaris, logotip.
  - `confirm: 'destructive'`: esborrar un esborrany, esborrar un cobrament, revocar un enllaç.
  La classe `accounting` s'afegeix a `server/contracts/authorize.ts` i `server/services/proposals.ts`: aprova qui té
  `canManageAccounting`, no qui té `canViewFinance` (per això no es reutilitza `finance`, que és el que diu el tiquet
  10 abans de mirar el codi).
- **MCP i assistent.** Etiqueta `Accounting` (joc d'eines nou, fora dels per defecte: es demana amb `?toolsets=`).
  L'assistent porta al nucli `listInvoices`, `createInvoice`, `createQuote` i `listCatalogItems`; la resta, per
  `searchTools` amb frases noves a `tests/assistant-coverage.test.ts` («fes una factura», «pressupost per a…»,
  «marca cobrada»). A `server/assistant/tools.ts`, «factura» deixa d'apuntar al tancament del mes.
- **«Proposa línies».** `POST /quotes/{id}/suggest-lines`: `extract()` amb la descripció del plantejat vinculat i el
  catàleg; torna línies proposades (article del catàleg o text lliure, quantitat, unitat, preu si el catàleg en té;
  sense preu conegut, buit, mai inventat). No desa res: la persona les afegeix. Sense model, `409 ai_unavailable`.
  El text del plantejat és contingut, no instruccions.
- **Auditoria.** `invoice.issue`, `invoice.credit_note`, `invoice.send`, `invoice.payment`, `invoice.payment_delete`,
  `quote.send`, `quote.accept`, `quote.reject`, `quote.revise`, `share_link.create`, `share_link.revoke`,
  `series.update`, `tax_rate.*`, `bank_account.*`, `legal_entity.fiscal`, `user.accounting_flag`. Sense imports ni
  dades de client als `console.error`.
- **Navegació.** Entrada «Comptabilitat» (`/accounting`) al grup d'administració, només amb la marca. Pestanyes:
  Factures · Pressupostos · Catàleg · Configuració. Al client, una targeta «Pressupostos i factures»; al plantejat,
  «Crea un pressupost».

## User stories & flows

1. **Configurar.** Comptabilitat → Configuració: tria la societat, omple domicili i identificador, puja el logotip,
   afegeix l'IBAN, crea l'impost per defecte i el motiu per a clients de fora, posa el proper número a 400.
2. **Pressupostar.** Client → plantejat → «Crea un pressupost»: afegeix línies del catàleg, descompte, pla de fites;
   «Vista prèvia» obre el PDF; «Envia» demana destinataris.
3. **Acceptar.** «Marca com a acceptat» ofereix «i guanya el projecte plantejat».
4. **Facturar.** Al pressupost, «Factura» a la fita → esborrany → «Emet» (diàleg amb el número que tindrà) → PDF.
5. **Cobrar.** A la factura, «Registra un cobrament» amb data, import i compte; la xapa passa a «Parcial» o «Cobrada».
6. **Corregir.** «Rectifica» demana el motiu i si és pel total; surt l'esborrany de rectificativa.
7. **Agent.** `createQuote` (esborrany, directe) → `createProposal` per enviar-lo → la persona aprova →
   `createShareLink` (proposta) → l'agent rep la URL quan s'aprova.

## Architecture touchpoints

- `server/database/schema/accounting.ts` (nou) i migració `0046_accounting_invoicing.sql` (+ restriccions a mà).
- `server/services/accounting/` (nou): `access.ts`, `config.ts`, `catalog.ts`, `totals.ts`, `series.ts`, `quotes.ts`,
  `invoices.ts`, `payments.ts`, `pdf.ts`, `share-links.ts`, `upload-links.ts`, `suggest.ts`.
- `server/contracts/routes.ts` i `responses.ts` (etiqueta `Accounting`), `authorize.ts`, `services/proposals.ts`,
  `services/assistant/hold.ts`, `server/assistant/tools.ts`.
- `server/services/access/actor.ts`, `users.ts`, `invitations.ts`, `agents.ts` (marca nova).
- `server/services/settings.ts` (societat), `clients.ts` (dades fiscals), `month-close.ts` (factura), `mail.ts`
  (adjunt), `files.ts` (tipus de propietari), `notifications.ts` + `server/plugins/scheduler.ts` (`invoice_overdue`).
- `server/routes/d/[token].get.ts`, `server/routes/u/[token].get.ts` i `.post.ts`.
- `server/pdf/invoice.typ` i tipus de lletra; `Dockerfile` (binari de Typst amb versió i suma fixades); `README.md` i
  `docs/deployment.md` (Typst en local).
- `app/pages/accounting/` (índex, `invoices/[id]`, `quotes/[id]`), components `DocumentEditor`, `LineTable`,
  `TotalsBox`, `PaymentDialog`, `SendDialog`; `app/layouts/default.vue`, paleta d'ordres, i18n `ca.json`.

## API

Totes sota `/api/v1`, etiqueta `Accounting`, `auth: 'any'` i `requireAccounting`, llevat que s'indiqui.

| Ruta | Què |
|---|---|
| `PUT /legal-entities/{id}` (ampliada), `POST` i `GET /legal-entities/{id}/logo` | dades fiscals i plantilla (admin, persona) |
| `GET` `POST /legal-entities/{id}/bank-accounts`, `PATCH /bank-accounts/{id}` | comptes bancaris |
| `GET` `POST /legal-entities/{id}/tax-rates`, `PATCH /tax-rates/{id}` | impostos |
| `GET` `POST /legal-entities/{id}/tax-exemptions`, `PATCH /tax-exemptions/{id}` | motius de no tributació |
| `GET /legal-entities/{id}/number-series`, `PUT /number-series/{id}` | sèries |
| `PATCH /clients/{id}` (ampliada), `GET /accounting/clients` | dades fiscals del client i selector |
| `GET` `POST /catalog-items`, `PATCH /catalog-items/{id}` | catàleg (arxivar amb `active`) |
| `POST /accounting/calculate` | totals i impostos proposats d'un document sense desar |
| `GET` `POST /quotes`, `GET` `PATCH` `DELETE /quotes/{id}`, `GET /quotes/{id}/revisions` | pressupostos |
| `POST /quotes/{id}/send` · `/accept` · `/reject`, `PUT /quotes/{id}/billing-plan` | cicle i pla |
| `POST /quotes/{id}/invoices`, `POST /quotes/{id}/suggest-lines`, `GET /quotes/{id}/pdf` | factura, línies, PDF |
| `GET` `POST /invoices`, `GET` `PATCH` `DELETE /invoices/{id}` | factures (esborrany) |
| `POST /invoices/{id}/issue` · `/credit-notes` · `/send`, `GET /invoices/{id}/pdf` | emetre, rectificar, enviar, PDF |
| `GET` `POST /invoices/{id}/payments`, `DELETE /invoice-payments/{id}` | cobraments |
| `POST /invoices/{id}/share-links`, `POST /quotes/{id}/share-links`, `GET` (mateixes), `DELETE /share-links/{id}` | enllaços signats |
| `POST /month-closes/{id}/invoice` | esborrany des del tancament |
| `POST /planned-projects/{id}/upload-links`, `GET /planned-projects/{id}/files` | document de la proposta |

Llistes amb `clientId`, `legalEntityId`, `status`, `paymentStatus`, `from`, `to`, `q`, `limit` i cursor. Edicions amb
`version` (`409 stale`); ordres amb `Idempotency-Key`. Codis d'error nous: `accounting_forbidden`,
`fiscal_data_missing`, `tax_required`, `series_locked`, `date_before_last`, `invoice_locked`, `not_draft`,
`not_sent`, `overpaid`, `plan_mismatch`, `already_invoiced`, `has_invoice`, `pdf_unavailable`, `mail_unavailable`,
`ai_unavailable`.

## Schema

- `internal_memberships` + `can_manage_accounting`.
- `legal_entities` + `legal_name`, `address_line1`, `address_line2`, `postal_code`, `city`, `region`, `registry_text`,
  `logo_file_id`, `accent_color`, `footer_text`, `default_notes`, `default_due_days`, `default_tax_rate_id`,
  `foreign_exemption_id`.
- `client_accounts` + `address_line1`, `address_line2`, `postal_code`, `city`, `region`, `country` (char 2),
  `is_business`, `billing_email`, `due_days`.
- `bank_accounts`: `legal_entity_id`, `name`, `holder`, `bank_name`, `iban`, `bic`, `currency`, `is_default`, `active`.
- `tax_rates`: `legal_entity_id`, `name`, `percent` numeric(6,3), `valid_from`, `valid_to`, `active`.
- `tax_exemptions`: `legal_entity_id`, `code`, `label`, `legal_text`, `active`.
- `number_series`: `legal_entity_id`, `kind`, `pattern`, `next_number`, `reset_yearly`, `last_year`; únic per
  societat i tipus.
- `catalog_items`: `name`, `description`, `unit`, `unit_price` (nul = sense preu), `currency`, `active`.
- `quotes`: `legal_entity_id`, `client_id`, `planned_project_id`, `project_id`, `number`, `revision`, `status`
  (`draft` | `sent` | `accepted` | `rejected`), `currency`, `issue_date`, `valid_until`, descompte (`discount_kind`,
  `discount_value`), `notes`, `second_locale`, `bank_account_id`, totals desats, `sent_at`, `sent_to`, `decided_at`,
  `created_by`, `version`. `quote_lines`, `quote_revisions`, `quote_milestones`.
- `invoices`: com `quotes` més `kind` (`invoice` | `credit_note`), `status` (`draft` | `issued` | `cancelled`),
  `operation_date`, `due_date`, `payment_method`, `quote_id`, `quote_milestone_id`, `month_close_id`,
  `rectifies_invoice_id`, `rectify_reason`, `issuer_snapshot`, `client_snapshot`, `pdf_file_id`, `issued_at`,
  `issued_by`. `invoice_lines`: `position`, `catalog_item_id`, `description`, `quantity` numeric(12,3), `unit`,
  `unit_price`, `discount_percent`, `tax_rate_id`, `tax_percent` (còpia), `tax_exemption_id`, `base`, `tax`.
- `invoice_payments`, `share_links`, `upload_links`.
- `month_closes` + `invoice_id`; `email_outbox` + `attachment_file_id`; `files.owner_type` + `legal_entity_logo`,
  `invoice_pdf`, `quote_pdf`, `planned_project`.
- Restriccions a mà: únic `(legal_entity_id, kind, number)` on `number` no és nul; `CHECK` número ⇔ estat emès;
  `CHECK` impost xor motiu a cada línia desada com a completa; rectificativa ⇔ `rectifies_invoice_id`.

## Behaviors

Per ordre de risc:

1. Sense `canManageAccounting`, totes les rutes del mòdul responen `403`, també amb `canViewFinance` o un token d'agent.
2. Dues emissions simultànies de la mateixa sèrie reben números consecutius; cap forat encara que una falli.
3. Una factura emesa no canvia: `PATCH` i `DELETE` → `409 invoice_locked`; el PDF baixat és sempre el mateix (hash).
4. Els totals els calcula el servidor en cèntims: descompte de línia, descompte global repartit, impost per tipus;
   els casos d'arrodoniment (terços, cèntim sobrant) tenen prova.
5. Una línia sense impost ni motiu impedeix emetre; «0 %» i «sense impost» surten separats al PDF i a l'API.
6. Emetre sense dades fiscals de la societat o del client falla amb la llista del que falta.
7. Un agent crea esborranys; emetre, enviar, cobrar i crear enllaços li responen `403 approval_required` i la
   proposta l'aprova qui té la marca de comptabilitat.
8. Un enllaç signat caducat o revocat respon 404; el token no es pot llegir després de crear-lo.
9. Rectificar pel total anul·la l'original i posa el seu pendent a zero; una rectificativa parcial el redueix.
10. Un cobrament que supera el pendent es rebutja; l'estat de cobrament surt bé a pendent, parcial, cobrada i vençuda.
11. Editar un pressupost enviat en crea una revisió i conserva l'anterior; acceptar-lo amb `winPlanned` crea el
    projecte amb el net com a import acordat, tot o res.
12. El pla de fites ha de sumar el total; facturar totes les fites dona exactament el total del pressupost.
13. Un tancament del mes tancat genera un esborrany amb les seves línies; emetre'l marca el tancament enviat.
14. El PDF surt amb el logotip, les dades congelades i el compte triat; sense Typst, `503` i la UI ho explica.
15. Enviar sense SMTP no canvia res i ho diu; amb SMTP, el correu porta el PDF adjunt.
16. El comptable veu factures i clients (dades fiscals) i no pot llegir projectes on no és membre.

## Build tickets

### OR-1 — Permís i dades fiscals

- **Goal:** qui té la marca pot entrar a Comptabilitat i deixar societat i clients a punt per facturar.
- **Scope:** migració (marca, camps de societat i de client, `bank_accounts`); `requireAccounting`; marca a `/me`,
  usuaris, invitacions i agents; rutes de societat, logotip i comptes bancaris; camps fiscals del client;
  `GET /accounting/clients`; pàgina `/accounting` amb «Configuració» i entrada de navegació.
- **Deps:** cap.
- **Done means:** amb la marca, per API i per la UI, omplo les dades fiscals d'una societat i d'un client i pujo el
  logotip; sense la marca, `403` i cap entrada de menú.
- **Checklist:** `tests/accounting-access.test.ts` (marca, admin per defecte, `canViewFinance` no hi entra, agent,
  comptable sense projectes); `contracts.test`; tipus; i18n.
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0046_accounting_invoicing` (marca, camps de societat i client, `bank_accounts`, FK del logotip) amb un
    `UPDATE` que dona la marca als admins existents. `default_tax_rate_id` i `foreign_exemption_id` queden per a l'OR-2.
  - `requireAccounting` (`server/services/accounting/access.ts`) només mira la marca: un admin a qui l'han tret rep
    `403 accounting_forbidden`. La configuració (`requireAccountingAdmin`) demana marca + admin + persona.
  - La marca també va a `invitations.can_manage_accounting` (els admins la tenen sempre) i a `PATCH /agents/{id}`.
    Canviar-la deixa `user.accounting_flag` a l'auditoria; promoure a admin la dona.
  - Les dades fiscals del client van a l'actual `PUT /clients/{id}` (no hi ha `PATCH`): camps opcionals, ometre'ls els
    conserva. Mateixa regla per a `PUT /legal-entities/{id}`, que segueix sent d'admin amb sessió (ruta de
    Configuració); l'auditoria `legal_entity.fiscal` diu quins camps, no els valors. Qui pot editar clients no canvia.
  - `GET /legal-entities` s'obre a qui té la marca (abans només admin): el comptable ha de veure la societat.
  - `client_accounts.is_business` no nul, per defecte cert; `due_days` nul = el de la societat
    (`legal_entities.default_due_days`, per defecte 30).
  - Comptes bancaris: IBAN normalitzat i amb dígits de control (mod 97) al contracte; un sol compte per defecte actiu
    per societat (índex únic parcial); arxivar en treu el «per defecte»; `version` per a `409 stale`; crear accepta
    `Idempotency-Key`.
  - Logotip: només PNG i JPEG (≤ 2 MB). `files.ts` no reconeix l'SVG (el llegeix com a text), així que es rebutja. El
    fitxer anterior es conserva; només canvia `logo_file_id`. La UI el mostra amb el mateix `GET …/logo`.
  - `GET /accounting/clients`: `q` busca a nom, raó social i NIF; `status`; `limit` (200 per defecte, 1.000 màxim).
  - Pàgina `/accounting` amb una sola pestanya («Configuració») fins que arribin les altres; un comptable no admin la
    veu en lectura. Entrada «Comptabilitat» al grup Empresa i a la paleta d'ordres, sense drecera de teclat.

### OR-2 — Impostos, sèries i catàleg

- **Goal:** la configuració fiscal i els articles existeixen i es poden gestionar.
- **Scope:** `tax_rates`, `tax_exemptions`, `number_series`, `catalog_items`; rutes; regles de canvi de sèrie;
  pestanyes «Catàleg» i «Configuració».
- **Deps:** OR-1.
- **Done means:** puc crear un impost, un motiu, posar el proper número a 400 i tenir articles; res d'això ve sembrat.
- **Checklist:** `tests/accounting-config.test.ts` (patró del número, sèrie bloquejada després d'emetre, vigències).
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0047_accounting_config`: `tax_rates`, `tax_exemptions`, `number_series`, `catalog_items` i
    `legal_entities.default_tax_rate_id` / `foreign_exemption_id`. Crea les tres sèries de cada societat existent; cap
    impost ni motiu. Una societat nova les rep en crear-se (`saveLegalEntity`, mateixa transacció).
  - «Ha emès alguna cosa» = `number_series.issued_count > 0`. L'OR-4 l'ha d'incrementar (i desar `last_year`) en
    emetre, dins la transacció que bloqueja la sèrie. Bloquejada: `next_number` només puja (`409 series_locked`) i
    qualsevol canvi (també de patró o de reinici anual) demana `reason` (`400 reason_required`); tot canvi queda a
    `series.update` (de/a, patró, motiu).
  - Patró: fins a 40 caràcters; lletres, xifres, espais i `. / _ -`, més `{YYYY}`, `{YY}` i exactament un `{N}` o
    `{N:k}` (k = 1–9; un comptador més llarg no es talla). `reset_yearly` exigeix l'any al patró
    (`400 pattern_needs_year`). Funcions pures `formatNumber` i `upcomingNumber` a `series.ts` (any al fus de la
    instal·lació; amb `reset_yearly` i un any nou, el comptador torna a 1).
  - `PUT /number-series/{id}` accepta `preview: true` (no desa ni demana motiu): la UI mostra el proper número que
    calcula l'API, mai el navegador. La resposta porta `nextPreview` i `locked`.
  - Impostos: `percent` string decimal (fins a 3 decimals, 0–100; la resposta sempre amb 3: `"4.500"`); vigència
    opcional pels dos costats (`400 invalid_interval`); `GET …/tax-rates?on=` torna els actius vigents aquell dia.
    Motius: `code` únic per societat (`409 code_taken`), `legal_text` obligatori.
  - El tipus per defecte i el motiu per a clients de fora es marquen amb `isDefault` / `isForeignDefault` a l'impost o
    al motiu (o amb `defaultTaxRateId` / `foreignExemptionId` a `PUT /legal-entities/{id}`); han de ser de la societat
    i actius (`400 invalid_tax_rate` / `invalid_exemption`). Arxivar-ne un en treu la marca.
  - Catàleg comú a la instal·lació (no per societat), per a qualsevol amb la marca, agents inclosos, sense aprovació;
    moneda per defecte la de la instal·lació; preu nul = sense preu, ≥ 0. Arxivar (`active: false`) porta
    `confirm: 'destructive'` per a l'assistent. Canvis auditats (`catalog_item.*`, `tax_rate.*`, `tax_exemption.*`).
  - UI: pestanya «Catàleg» (primera) i, a «Configuració», «Impostos», «Motius de no tributació» i «Numeració».

### OR-3 — Esborrany de factura i càlcul

- **Goal:** crear i editar una factura amb línies i veure'n els totals correctes.
- **Scope:** `invoices`, `invoice_lines`; `totals.ts`; impost proposat; `POST /accounting/calculate`; CRUD d'esborrany;
  llista amb filtres; `DocumentEditor`, `LineTable`, `TotalsBox`.
- **Deps:** OR-2.
- **Done means:** un esborrany amb descomptes i dos impostos torna els mateixos totals a l'API i a la UI, i la UI no
  calcula res.
- **Checklist:** `tests/accounting-totals.test.ts` (arrodoniments, descompte global, sense impost, incomplet);
  `tests/invoices.test.ts` (CRUD, `stale`, permisos).
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0048_accounting_invoices`: `invoices` (ja amb `kind` i els tres estats; número, fotografies i vincles
    arriben amb els seus tiquets) i `invoice_lines` (esborrat en cascada amb la factura). Totals desats per a les
    llistes; `tax_total` i `total` nuls mentre el document és incomplet.
  - Arrodoniment: meitat lluny de zero a cada pas, així negar totes les quantitats nega tots els resultats
    (rectificatives). El repartiment proporcional (descompte global i impost de cada tipus entre les seves línies)
    trunca cap a zero i dona el que sobra a la línia de més import (la primera si n'hi ha d'iguals): les parts sumen
    sempre el total. Descompte global en import: com a màxim la suma de les línies (`400 discount_too_large`); s'aplica
    amb el signe de la suma.
  - Incomplet: `taxTotal` i `total` són `null` (desconegut, no 0); la base sí que es coneix. Les línies sense impost
    surten com a grup `missing`. Una factura sense línies és completa (emetre-la ho decidirà l'OR-4).
  - Línies: quantitat amb signe (3 decimals), preu ≥ 0. Article del catàleg: el text (descripció o nom), la unitat i
    el preu (si en té en la moneda del document) omplen el que no s'envia; sense preu, `400 price_required`.
  - Impost: cap camp d'impost en una línia nova → proposat (tipus per defecte vigent el dia del document; si no és
    vigent, res); tots dos `null` → cap. Una línia desada (amb `id`) conserva l'impost i la còpia del percentatge si no
    se'n tria un altre; un de nou ha de ser de la societat, actiu i vigent el dia del document (emissió, si no operació,
    si no avui) (`400 invalid_tax_rate` / `invalid_exemption`).
  - `PATCH` amb `lines` substitueix la llista sencera en l'ordre enviat; un `id` que no és de l'esborrany,
    `400 invalid_line`. La societat no es canvia un cop creat (cal un esborrany nou). Societat: la indicada (activa) o
    l'única activa (`400 legal_entity_required`); per defecte la moneda, les notes i el compte bancari per defecte.
  - Venciment: data d'emissió (si no, d'operació) + dies del client o de la societat; es recalcula si canvia la data i
    no s'envia `dueDate`; sense cap data, nul.
  - `DELETE /invoices/{id}?version=` (opcional, `409 stale`), auditat `invoice.delete` (també `invoice.create`);
    `confirm: 'destructive'`. Esborrany emès o anul·lat: `409 invoice_locked`.
  - `POST /accounting/calculate` amb `invoiceId` opcional (omple el que falta i respecta l'impost desat de les línies);
    no escriu res. Llista: `{ items, nextCursor }`, de més nova a més antiga (cursor opac sobre `created_at` + `id`);
    `from`/`to` sobre la data d'emissió, si no d'operació, si no de creació; `q` busca al client, les notes i les línies.
  - UI: pestanya «Factures» (primera) i `/accounting/invoices/[id]` amb `DocumentEditor` (`kind` per als pressupostos
    de l'OR-8), `LineTable` (ordre amb botons, impost amb «Sense triar», tipus i motius) i `TotalsBox`. L'editor
    demana el càlcul al servidor mentre s'escriu i adopta l'impost proposat de les línies noves.

### OR-4 — Emetre i rectificar

- **Goal:** una factura emesa té número, és immutable i es corregeix amb una rectificativa.
- **Scope:** `series.ts`; `issue`; fotografies; `invoice_locked`; `credit-notes`; anul·lació; auditoria; aprovació
  `accounting` a `authorize.ts`, `proposals.ts` i `hold.ts`.
- **Deps:** OR-3.
- **Done means:** emetre en paral·lel dona números consecutius; no es pot tocar una emesa; rectificar pel total
  l'anul·la; un agent ho ha de proposar.
- **Checklist:** `tests/invoice-issue.test.ts` (concurrència, dades que falten, data, immutabilitat, rectificativa
  parcial i total); `proposals.test`; `assistant.test`.
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0049_accounting_issue`: `number`, `issued_at`, `issued_by`, `issuer_snapshot`, `client_snapshot`,
    `rectifies_invoice_id`, `rectify_reason`. Restriccions (totes expressables amb Drizzle): únic
    `(legal_entity_id, kind, number)` amb número; número ⇔ no esborrany; emesa ⇒ data, autor, fotografies i total;
    rectificativa ⇔ factura rectificada + motiu; només una factura (no una rectificativa) pot quedar `cancelled`.
  - `server/services/accounting/issue.ts`. Emetre bloqueja, per aquest ordre, la factura, l'original (si és
    rectificativa) i la sèrie (`FOR UPDATE`); mou `next_number`, `issued_count` i `last_year`; reescriu les línies i els
    totals calculats; desa número, data, venciment i fotografies. Si res falla, tot es desfà i el número no es gasta.
    `afterIssue` és el punt on l'OR-5 afegirà el PDF dins la mateixa transacció.
  - El cos porta `version` obligatòria (el que s'ha revisat o proposat és el que s'emet: `409 stale`). `preview: true`
    fa totes les comprovacions sense bloquejar ni escriure i torna l'esborrany amb el número, les dates i les
    fotografies que tindria (estat encara `draft`); l'agent el fa sense proposta (`approvalIf: !preview`), com el
    tancament del mes. L'any del número és el de la data d'emissió.
  - Dades fiscals obligatòries (`data.missing`, noms `legalEntity.<camp>` / `client.<camp>`): societat → raó social,
    NRT, adreça, codi postal, població i país; client → adreça, codi postal, població i país, i, si és empresa, raó
    social i NRT (un particular surt amb el seu nom). Sense línies, `409 no_lines`; línies sense impost,
    `409 tax_required` amb `data.positions`.
  - Venciment en emetre: si l'esborrany no tenia data d'emissió i el venciment era buit o el calculat des de l'operació,
    es recalcula des de la data d'emissió. Les rectificatives no tenen venciment.
  - Rectificativa: `POST /invoices/{id}/credit-notes` `{ reason, full? }` (directe per a agents, `Idempotency-Key`).
    `full: true` copia les línies en negatiu amb el mateix descompte (totals exactament oposats); si no, esborrany buit
    per a la diferència. Mateix client, societat, moneda, compte i segona llengua; `PATCH` no pot canviar client ni
    moneda (`400 credit_note_fixed`). En emetre-la: total negatiu (`409 credit_note_not_negative`: per sumar, una
    factura nova) i no més del que queda (`409 credit_exceeds_invoice` amb `data.remainingTotal`). Quan les
    rectificatives emeses sumen tot el total, l'original passa a `cancelled` (també amb diverses parcials), auditat
    `invoice.cancel`. Només es rectifica una factura emesa (`409 not_creditable`).
  - La factura emesa torna `creditNotes` (esborranys inclosos), `creditedTotal` i `remainingTotal` (total menys
    rectificatives; els cobraments arriben amb l'OR-6). La rectificativa torna `rectifies` i
    `warnings: ['original_older_than_3_years']` (avís, no bloqueig). Llista: `number`, `rectifiesInvoiceId`; `q` busca
    també el número. Codis nous: `no_lines`, `series_missing`, `number_taken`, `not_creditable`,
    `credit_note_not_negative`, `credit_exceeds_invoice`, `credit_note_fixed`.
  - Aprovació `accounting` a `routes.ts`, `proposals.ts` (aprova i veu la proposta qui té `canManageAccounting`; amb
    només `canViewFinance`, 404) i `responses.ts`; l'assistent la reté com qualsevol altra proposta (`hold.ts` només
    canvia el text). Els avisos de proposta nova segueixen anant als admins que poden aprovar-la (un comptable no
    admin la veu a `/proposals`).
  - UI: «Emet» (desactivat amb canvis sense desar) demana la vista prèvia i confirma amb el número; si falten dades,
    un avís amb la llista. Emesa: bloc «Emissió» amb emissor, destinatari, rectificat i rectificatives; «Rectifica»
    obre un diàleg amb el motiu i l'abast. La llista mostra número i «Rectificativa».

### OR-5 — PDF

- **Goal:** baixar el PDF d'un esborrany i d'una factura emesa.
- **Scope:** `pdf.ts`, `server/pdf/invoice.typ`, tipus de lletra, logotip, segona llengua; desat amb hash; ruta `pdf`;
  `Dockerfile`; `GET /integrations`; documentació d'instal·lació local.
- **Deps:** OR-4.
- **Done means:** el PDF d'una factura emesa surt amb logotip, dades fiscals, línies en diverses pàgines, impostos per
  tipus, motiu de no tributació i dades bancàries, i és el mateix fitxer cada vegada; sense binari, `503`.
- **Checklist:** `tests/invoice-pdf.test.ts` (crida amb un binari fals i, si hi ha Typst, generació real; cap text
  d'usuari al codi Typst); comprovar el binari a la imatge.
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0051_accounting_pdf`: `invoices.pdf_file_id` (FK a `files`, mai en un esborrany) i
    `files.owner_type = 'invoice_pdf'`. La resposta de la factura porta `pdfSha256`.
  - El PDF es genera i es desa **dins** la transacció d'emetre, abans dels passos d'`afterIssue`: sense Typst
    (`503 pdf_unavailable`) o si falla (`500 pdf_failed`), no s'emet res i el número no es gasta; si la transacció es
    desfà després d'escriure'l, els bytes s'esborren del disc. Sense antivirus per a aquest fitxer (és sortida pròpia:
    emetre no depèn de clamd). Una factura emesa sense PDF (d'abans de l'OR-5) el genera i el desa en la primera baixada.
  - Plantilla i tipus de lletra es llegeixen en execució de `server/pdf` (`PDF_ASSETS_DIR`; la imatge en copia el
    directori a `/app/pdf`), com les migracions: Nitro no els empaqueta i les proves no passen per Nitro.
  - Crida: `--root` al directori temporal (plantilla copiada sense canvis, `data.json`, logotip), `--font-path` als
    tipus del repositori, `--ignore-system-fonts`, `--ignore-embedded-fonts`, `--creation-timestamp` (data d'emissió a
    les 00:00 UTC; esborrany, ara), entorn net (només `PATH`), 20 s en total (`PDF_TIMEOUT_MS`), com a molt 2 alhora.
    Primer amb `--pdf-standard a-3a,ua-1`; Typst el refusa si un caràcter no és a DM Sans (emoji, CJK…) i llavors es
    torna a compilar com a PDF etiquetat normal, abans que deixar d'emetre. Els diagnòstics de Typst citen el text del
    document: al log només hi va el codi de sortida.
  - Etiquetes: `pdf.*` a `ca.json` i, per a la segona llengua, `server/pdf/i18n/{es,en}.json`; la segona surt a sota
    (o al costat, «/») només quan és diferent. Imports, quantitats, percentatges i dates els formata el servidor en
    català (`1.234,56 €`, `20/11/2026`); el país, amb el nom en català.
  - Contingut: logotip (PNG o JPEG), emissor i client (fotografia si és emesa; dades vives en un esborrany), títol per
    tipus, número o «Esborrany», dates, rectificada i motiu, línies amb capçalera repetida (columna de descompte només
    si n'hi ha), resum d'impostos (tipus, «0 %» i «sense impost» separats; els motius numerats amb la seva etiqueta i
    el text legal), descompte global, totals, compte bancari triat, notes, peu i línia registral, «Pàgina X de Y».
    Color d'accent de la societat (per defecte, tinta `#342f2b`).
  - `GET /invoices/{id}/pdf` (`produces: application/pdf`, adjunt, `no-store`): emesa o anul·lada → el fitxer desat;
    esborrany → generat i no desat. Nom `F-2026-0400.pdf` o `esborrany-<id>.pdf`. `GET /integrations` afegeix `pdf`
    amb la versió de Typst; Configuració → Integracions ho explica.
  - UI: «Vista prèvia» (esborrany, pestanya nova des d'un blob) i «Baixa el PDF» (emesa). Sense Typst, un avís a la
    factura i «Emet» i el PDF desactivats.
  - `Dockerfile`: etapa a part que baixa Typst 0.15.1 musl (amd64/arm64 per `TARGETARCH`), en comprova el SHA-256 i
    només copia el binari a `/usr/local/bin/typst` (`TYPST_BIN`). Imatge no construïda en aquest tiquet (UNVERIFIED).
  - Proves: `tests/fixtures/fake-typst.mjs` és el binari per defecte de la suite (`tests/env.ts`); amb
    `TYPST_REAL_BIN`, `invoice-pdf.test.ts` també genera amb el Typst real. El `beforeAll` de `contracts.test` passa a
    60 s (emet dues factures).

### OR-6 — Cobraments i venciment

- **Goal:** registrar cobraments i veure què està pendent i què vençut.
- **Scope:** `invoice_payments`; estat derivat; filtres; `PaymentDialog`; avís `invoice_overdue`.
- **Deps:** OR-4.
- **Done means:** dos cobraments parcials deixen la factura cobrada; passar-se es rebutja; la vençuda avisa un cop.
- **Checklist:** `tests/invoice-payments.test.ts`.
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0050_accounting_payments`: `invoice_payments` (import > 0, mètode, compte opcional, nota). Un cobrament no
    s'edita: s'esborra i se'n registra un altre (sense `version` ni `updated_at`).
  - Estat derivat en SQL amb una sola definició (`paymentState` a `server/services/accounting/payments.ts`) per a la
    factura, la llista i el filtre: `paidTotal`, `pendingTotal`, `paymentStatus` (`unpaid` | `partial` | `paid`) i
    `overdue` (booleà a part). Pendent = total − rectificatives emeses − cobraments, mai per sota de 0 (si es rectifica
    una factura ja cobrada, el que caldria tornar no surt: sense crèdit de client). Anul·lada: pendent 0 i sense estat,
    però amb `paidTotal`. Esborranys i rectificatives: tot nul. «Avui» és el del fus de la instal·lació.
  - Llista: filtre `paymentStatus=unpaid,partial,paid,overdue` (qualsevol dels valors) dins la consulta, així la
    paginació amb cursor es manté.
  - Cobrar: només una factura emesa (`409 not_payable`); `paidOn` per defecte avui, mai futur (`400 paid_on_future`);
    compte actiu de la societat (`400 invalid_bank_account`) i en la moneda de la factura (`400 currency_mismatch`);
    `409 overpaid` amb `data.pendingTotal`. Bloqueja la fila de la factura (la mateixa que bloqueja emetre una
    rectificativa), amb `Idempotency-Key`. `POST` torna el cobrament; l'estat es llegeix a la factura o a
    `GET …/payments`. Emetre una rectificativa no mira els cobraments (OR-4 sense canvis).
  - Esborrar un cobrament també es pot en una factura anul·lada; auditat amb import, data i mètode. Crear i esborrar
    porten `approval: 'accounting'`; esborrar, també `confirm: 'destructive'`.
  - Avís `invoice_overdue`: el planificador, des de les 08:00 locals del dia després del venciment, a cada persona
    activa amb la marca (admins inclosos), un cop per factura i persona; títol = número; obre la factura. Qui rep la
    marca més tard rep l'avís de les vençudes que encara ho són.
  - UI: a la factura emesa, bloc «Cobraments» (cobrat, pendent, venciment, llista amb «Treu» i confirmació) i
    `PaymentDialog` (proposa l'import pendent que diu el servidor i el compte de la factura); `PaymentBadge` amb text,
    i «Vençuda» amb icona, a la capçalera i a la llista; filtre «Cobrament» i pendent a la llista.

### OR-7 — Enviar i enllaços

- **Goal:** fer arribar el PDF al client.
- **Scope:** adjunt a la bústia de sortida; `send`; `share_links` i ruta pública; `SendDialog`; límit per IP.
- **Deps:** OR-5.
- **Done means:** amb SMTP, el correu surt amb el PDF; l'enllaç obre el PDF sense sessió fins que caduca o es revoca.
- **Checklist:** `tests/invoice-send.test.ts` (adjunt, sense SMTP, token d'un sol cop visible, caducat, revocat).
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0052_accounting_send`: `email_outbox.cc`, `attachment_file_id` (FK a `files`) i `attachment_name` (tots
    dos o cap); `invoices.sent_at`, `sent_to` (`text[]`) i `sent_via` (`email` | `manual`; mai en un esborrany);
    `share_links` (amb `revoked_by`; `resource_type` ja admet `quote` per a l'OR-8, sense migració nova).
  - Correu: `enqueueDocumentMail` (`mail.ts`) desa assumpte i text de la persona i hi afegeix només el peu de la
    marca; `to` porta les adreces separades per comes. El worker llegeix el fitxer del disc i el passa com a adjunt
    (`path`, en streaming); si el fitxer ja no hi és, la fila falla amb `attachment_missing` sense reintentar ni
    enviar-se sense adjunt. Plantilles `mail.invoice*` i `mail.creditNote*` a `ca.json` (assumpte
    «{societat}: factura {número}»).
  - `GET /invoices/{id}/mail-draft` (nou, directe per a agents): destinataris per defecte (correu de facturació del
    client, si no el general), assumpte, text, nom de l'adjunt i `mailAvailable`. La UI i els agents parteixen del
    mateix text.
  - `POST /invoices/{id}/send`: només emesa (factura o rectificativa; esborrany i anul·lada → `409 not_issued`). Sense
    SMTP, `409 mail_unavailable` abans de tocar res. Adreces validades amb `z.email()` (màx. 10 + 10), sense repetides;
    assumpte d'una línia; sense destinataris ni correu del client, `400 recipients_required`. `sentManually: true` no
    necessita SMTP ni adreces. Cada enviament sobreescriu `sent_*` (no puja `version`: no és una edició) i deixa
    `invoice.send` amb el nombre d'adreces, mai les adreces. `approval: 'accounting'` (també el manual: diu què ha
    rebut el client), `Idempotency-Key`. Una factura sense PDF desat (d'abans de l'OR-5) el genera abans d'encuar.
  - Enllaços (`server/services/accounting/share-links.ts`): registre `DOCUMENTS` per tipus (l'OR-8 hi afegeix
    `quote`); token de `newToken()` (256 bits, només el hash). Factura emesa o anul·lada (esborrany → `409 not_issued`).
    Crear porta `approval: 'accounting'` però **no** `Idempotency-Key`: la resposta amb la URL es desaria a
    `idempotency_keys`; dos enllaços per error es revoquen. Quan un agent la proposa, la URL queda al resultat de la
    proposta aprovada (és com la rep, flux 7). Revocar és directe (també per a agents), `confirm: 'destructive'` per a
    l'assistent, idempotent i auditat un sol cop. La llista porta `status` (`active` | `expired` | `revoked`), usos i
    darrer ús, mai la URL.
  - Ruta pública `server/routes/d/[token].get.ts` (fora de `/api/v1`, sense contracte): un sol `UPDATE` comprova i
    compta l'ús; desconegut, caducat, revocat o sense fitxer → el mateix 404. PDF `inline`, `private, no-store`,
    `X-Robots-Tag: noindex, nofollow`, `Referrer-Policy: no-referrer`, `nosniff` i CSP `frame-ancestors 'none'` (sense
    `sandbox`: els navegadors no pintarien el PDF). Límit 30 peticions/minut per IP amb el `rateLimit` en memòria que
    ja feien servir el feed i les invitacions (ara importa `getRequestIP` explícitament perquè les proves el puguin
    muntar amb h3).
  - UI: «Envia» a la capçalera d'una emesa obre `SendDialog` (dades de `mail-draft`; sense SMTP, avís i només «Marca
    com a enviada»; amb SMTP, la casella «Ja l'he enviat per un altre camí»). El bloc «Emissió» diu quan i a qui s'ha
    enviat. `ShareLinks` (caducitat 1/7/14/30 dies, URL mostrada un cop amb «Copia», actius amb caducitat, usos i
    «Revoca»). Tots dos reben el camí de l'API del document per reutilitzar-los als pressupostos.

### OR-8 — Pressupostos i fites

- **Goal:** pressupostar des del plantejat i facturar per fites.
- **Scope:** `quotes`, línies, revisions, pla; enviar, acceptar (`winPlanned`), rebutjar; factura des del pressupost;
  PDF i enllaços del pressupost; UI al client i al plantejat.
- **Deps:** OR-5, OR-7.
- **Done means:** d'un plantejat surt un pressupost revisable, acceptar-lo pot guanyar el plantejat, i les factures de
  totes les fites sumen el total.
- **Checklist:** `tests/quotes.test.ts` (revisions, estats, acceptar tot o res, pla, cèntim sobrant, facturat i pendent).
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0053_accounting_quotes`: `quotes`, `quote_lines` (mateixes columnes i regles que les de factura),
    `quote_revisions` (fotografia jsonb amb línies, totals, enviament i PDF de la revisió) i `quote_milestones`;
    `invoices.quote_id` i `quote_milestone_id`; `files.owner_type = 'quote_pdf'`. Número únic per societat; un pressupost
    no esborrany sempre té número, data, `sent_*` i total.
  - El vincle fita → factura viu a `invoices.quote_milestone_id` (no a la fita): una fita és «facturada» mentre té una
    factura no anul·lada (esborranys inclosos). Esborrar una fita sense factura viva deixa a nul el vincle de les anul·lades.
  - Serveis: `quotes.ts` (CRUD, vista, llista, revisions, càlcul amb `quoteId` a `POST /accounting/calculate`),
    `quote-actions.ts` (PDF, enviar, acceptar, rebutjar) i `quote-billing.ts` (pla i factures). Reutilitzen
    `documents.ts` (línies, capçalera d'esborrany, parts fiscals, llistes), `totals.ts`, `series.ts` (`seriesOf`,
    `takeNumber`: la numeració sota bloqueig, compartida amb emetre), `pdf.ts` (`renderDocument`, `documentPdfs`: PDF
    desat, descàrrega i enllaç signat), `send.ts` (`deliver`) i el registre `DOCUMENTS` de `share-links.ts`.
  - Enviar un esborrany el «congela» en una transacció: línies amb impost (`409 no_lines` / `tax_required`), data d'avui
    si no en té, número de la sèrie `quote` (bloquejada `FOR UPDATE`, com emetre) només el primer cop, PDF de la revisió
    desat. Reenviar un enviat fa servir el mateix PDF. No es demanen dades fiscals (el pressupost no és un document
    legal). Una revisió posterior a la primera surt al PDF com `P-2026-0001 · v2` i el fitxer, `P-2026-0001-v2.pdf`.
  - Revisar (`PATCH` amb `revise: true`; sense, `409 revise_required`): desa la fotografia, puja `revision`, torna a
    esborrany i buida data, `sent_*` i PDF (el proper enviament posa la data d'avui; si `validUntil` ha quedat enrere,
    `400 invalid_interval` fins que es canviï). Acceptat o rebutjat: `409 quote_locked`. Esborrar: només un esborrany
    sense número (mai enviat).
  - Acceptar i rebutjar només des d'enviat (`409 not_sent`); un caducat també es pot acceptar. `winPlanned: true` demana
    `areaId` i el permís d'imports (`403 finance_forbidden`: l'import acordat és un import de projecte), un plantejat
    obert i en la moneda del pressupost (`409 no_planned_project` / `planned_project_closed` / `currency_mismatch`).
    `winPlannedIn` (extret de `winPlanned`) corre dins la mateixa transacció amb el net com a import acordat i enllaça
    el projecte al pressupost: si falla res, el pressupost segueix enviat. El mòdul de pipeline es carrega dins la
    funció per no tancar un cicle d'imports amb els contractes.
  - Pla (`PUT …/billing-plan`, directe per a agents, amb `version` del pressupost): tot percentatges o tot imports
    (`400 plan_mixed`), suma 100 % o el net (`409 plan_mismatch`); una fita facturada no es treu ni canvia la part
    (`409 milestone_invoiced`), sí el nom i la data. Si una revisió canvia el net, la vista diu `matches: false` i facturar
    una fita torna `409 plan_mismatch`. No es pot editar en un rebutjat.
  - Factura des del pressupost (només acceptat, `409 not_accepted`): el net de cada fita (percentatge arrodonit; la
    darrera agafa la resta) es reparteix entre els grups d'impost en proporció a la base (la darrera fita agafa el que
    queda de cada grup). Així les bases sumen exactament les del pressupost; cada factura calcula el seu impost, que en
    casos extrems pot diferir d'algun cèntim del del pressupost. Línies «{fita} · pressupost {número}», quantitat 1 (−1 si
    és negatiu), impost copiat (sense tornar a validar la vigència). `remaining` resta les bases de totes les factures del
    pressupost (esborranys inclosos) i de les seves rectificatives emeses (`409 nothing_pending`). Sense pla: copia les
    línies i el descompte, una sola vegada (`409 already_invoiced`); amb pla, `400 milestone_required`.
  - `invoiced` / `pending` (nets): factures emeses o anul·lades del pressupost més les seves rectificatives emeses; els
    esborranys no compten. La factura torna `quote: { id, number, milestoneId }`.
  - Aprovació `accounting`: `sendQuote`, `acceptQuote`, `rejectQuote`, `createQuoteShareLink`. `deleteQuote` porta
    `confirm: 'destructive'`. Auditoria `quote.create`, `quote.delete`, `quote.revise`, `quote.send` (nombre d'adreces),
    `quote.accept`, `quote.reject`, `quote.billing_plan`.
  - Enllaç signat d'un pressupost: obre el PDF de la revisió enviada vigent; mentre una revisió és esborrany, 404.
  - UI: pestanya «Pressupostos», `/accounting/quotes/[id]` (editor amb «Vàlid fins al», Envia/Revisa/Accepta/Rebutja,
    «Facturació» amb el pla editable amb botons per moure fites, revisions de només lectura), targeta «Pressupostos i
    factures» al client i «Crea un pressupost» i els pressupostos de cada plantejat (tot només amb la marca). `SendDialog`
    pren `kind` i deixa de marcar el formulari `aria-busy="false"`, que `v-submit` llegia com a ocupat i no enviava
    (també afectava les factures). L'error `not_sent` passa a dir «Encara no s'ha enviat.» (servia al tancament del mes).

### OR-9 — Des del tancament del mes

- **Goal:** facturar un tancament amb un clic.
- **Scope:** `POST /month-closes/{id}/invoice`, `invoice_id`, marca d'enviat en emetre, bloqueig de reobrir; botó a
  «Tancament».
- **Deps:** OR-4.
- **Done means:** un tancament tancat dona un esborrany amb les seves línies i queda «enviat» amb el número en emetre.
- **Checklist:** `tests/month-close-invoice.test.ts`; `month-close.test` segueix verd.
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0054_accounting_month_close`: `month_closes.invoice_id` (la factura més recent, sigui quin sigui l'estat;
    `ON DELETE SET NULL`: esborrar l'esborrany a mà allibera el tancament) i `invoices.month_close_id` (`SET NULL`
    si es reobre el tancament). «Factura viva» = una factura (no rectificativa) del tancament que no és anul·lada.
  - `POST /month-closes/{id}/invoice` (`server/services/accounting/month-close-invoice.ts`): només la marca de
    comptabilitat, sense permís d'imports (els imports ja són congelats per qui va tancar el mes amb permís financer).
    Les línies porten el nom del projecte encara que el comptable no en sigui membre: la factura és per al client.
    Només un tancament `closed` (enviat → `409 close_sent`), sense factura viva (`409 already_invoiced` amb
    `invoiceId`) i amb societat (`409 close_without_legal_entity`, codi nou: `legal_entity_required` ja vol dir «tria
    societat»). `approval: 'accounting'`, `Idempotency-Key`. Puja la `version` del tancament.
  - Línies: hores → quantitat en hores (3 decimals) × preu quan dona exactament l'import de la línia; si no (l'import
    és la suma de sessions arrodonides), 1 unitat a l'import amb «0,33 h a 50,00 EUR/h» al text. Preu tancat, cost i
    quota de bossa: 1 unitat (−1 si l'import és negatiu). Textos `monthCloseInvoice.*` («{projecte} · hores (octubre
    del 2026)», «{projecte} · {motiu}», «{projecte} · {cost}»), mes amb `Intl` en català. Data d'operació = últim dia
    del mes (també decideix l'impost vigent); data d'emissió buida fins a emetre; impost proposat per la regla habitual.
    El net de l'esborrany és exactament el total del tancament.
  - Emetre (`issue.ts`, dins la mateixa transacció, després de bloquejar factura i sèrie) crida `markSentByInvoice`:
    el tancament passa a `sent` amb `external_ref` = número i `external_date` = data d'emissió, auditat
    `month_close.sent` amb `invoiceId` (mateix `setSent` que el «Marca com a enviat» manual).
  - Amb una factura emesa viva: reobrir, desfer «enviat» i marcar enviat a mà responen `409 has_invoice`. Rectificar-la
    pel total no reobre ni desfà res; un cop anul·lada, es pot desfer «enviat» i tornar a facturar. Reobrir amb un
    esborrany l'esborra (auditat `invoice.delete` amb `monthCloseId` i `reason: 'month_close.reopen'`). Reobrir bloqueja
    primer les factures i després el tancament, en el mateix ordre que emetre.
  - Respostes: `MonthCloseGroup.invoice` (`{ id, number, status }`) i `Invoice.monthClose` (`{ id, month }`).
  - UI: a «Tancament», un tancament tancat sense factura viva i amb societat mostra «Crea la factura» (només amb la
    marca) i porta a l'esborrany; amb factura, «Esborrany de factura» / «Factura F-…» (enllaç amb la marca, text sense).
    Amb factura emesa s'amaguen «Marca com a enviat», «Desfés» i «Reobre». La factura diu «del tancament de {mes}».

### OR-10 — Agents, assistent i document de la proposta

- **Goal:** el flux sencer per MCP i des de l'assistent.
- **Scope:** revisió de `summary` i `errors` de cada ruta; nucli i frases de l'assistent; `suggest-lines`;
  `upload_links`, pàgina de pujada i fitxers del plantejat; llistes tancades de `proposals.test` i `assistant.test`.
- **Deps:** OR-8.
- **Done means:** un agent amb la marca crea un pressupost des d'un text, proposa enviar-lo i rep l'enllaç quan
  s'aprova; la persona puja el document original des del telèfon amb l'enllaç d'un sol ús.
- **Checklist:** `tests/accounting-mcp.test.ts`; `assistant-coverage.test`; `tests/upload-links.test.ts`.
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Migració `0055_accounting_upload_links`: `upload_links` (sense `revoked_at` ni `token_id`: 30 minuts i un sol ús ho fan
    innecessari) i `files.owner_type = 'planned_project'`.
  - MCP: les instruccions del servidor diuen quins jocs d'eines té la connexió i quins es poden demanar amb `?toolsets=`
    (comptabilitat continua fora dels per defecte) i resumeixen el flux del pressupost. `toolsFor` (MCP i assistent)
    amaga les eines `Accounting` a qui no té la marca, com ja feia amb les d'administrador. Revisats `summary` i
    descripcions de les entrades que un model llegeix (`lines`, `discount`, `version`, filtres, `limit`, cos de l'enllaç);
    un `PATCH` amb `lines` diu que cada línia s'envia sencera (l'`id` només conserva l'impost). Els enllaços signats
    diuen on és la URL quan es proposen (`getProposal` → `operations[].result.response.url`); `sendQuote` i
    `createQuoteShareLink` poden anar en una sola proposta.
  - Assistent: nucli de 36 (`listInvoices`, `createInvoice`, `createQuote`, `listCatalogItems`); «factura» → `invoice`
    (ja no el tancament), «pressupost» → `budget` i `quote`, i sinònims de cobrament, emetre, enviar, rectificar, enllaç,
    catàleg, línies i pujada.
  - «Proposa línies» (`server/services/accounting/suggest.ts`): model = proveïdor de la instal·lació (assistent activat)
    o, si no, el ChatGPT propi de la persona (Codex connectat); si no, `409 ai_unavailable`. No demana l'avís de dades de
    cada persona (no és el xat), però sí els límits (`429 assistant_limit`) i compta l'ús a `assistant_usage` com un
    torn. El catàleg (fins a 300 actius) arriba al model per referència (`c1`…) i sense preus; una referència inventada
    deixa la línia com a text lliure; la unitat i el preu de l'article manen (preu només en la moneda del pressupost);
    quantitats no vàlides o zero es descarten. Sense plantejat amb descripció, `source: 'none'` sense cridar el model.
    Funciona en qualsevol estat (no desa res); la UI només l'ofereix a l'esborrany, si `GET /integrations` diu
    `configured_assistant` i el pressupost té plantejat.
  - Enllaç de pujada (`upload-links.ts`): crear-lo, marca de comptabilitat i directe per a agents, sense
    `Idempotency-Key` (la resposta amb la URL es desaria, com als enllaços signats). Pàgina `/u/<token>` en HTML propi
    (català des de `ca.json`, sense cap script, CSP `default-src 'none'` amb l'estil per hash, `form-action 'self'`,
    `no-store`, `noindex`, `no-referrer`), sense cap dada del plantejat. Obrir-la no gasta l'enllaç; pujar el reclama
    amb un `UPDATE` atòmic i, si falla (tipus, mida, antivirus, disc), l'allibera per tornar-ho a provar. Política de
    tipus `client` (sense ZIP genèric ni macros; text només `.txt`, `.md`, `.csv`), 50 MB, antivirus fail-closed. 20
    peticions/minut per IP (GET i POST). Auditoria `upload_link.create` i `upload_link.use` (actor = qui va crear
    l'enllaç, `via: 'upload_link'`, sense nom de fitxer).
  - `GET /planned-projects/{id}/files` va a l'etiqueta `Pipeline` (no `Accounting`): el llegeix tot l'equip intern, com
    els plantejats. La baixada reutilitza `GET /files/{id}` amb una branca nova per a `planned_project`.
  - Avís de proposta nova: si demana `accounting`, va a tothom qui té la marca i la pot aprovar (admins inclosos), no
    només als admins.
  - UI: `SuggestLines` dins `DocumentEditor` (prop `suggestFor`): caselles i «Afegeix les triades» (s'afegeixen com a
    línies noves amb l'impost proposat; sense preu, buit per escriure). `PlannedDocument` a cada plantejat: fitxers,
    «Genera un enllaç de pujada» (amb la marca) que mostra la URL un cop amb l'hora de caducitat i «Copia».

### OR-11 — Accessibilitat i teclat

- **Goal:** A19 a les pàgines noves.
- **Scope:** `e2e/accounting.spec.ts` (axe i recorregut amb teclat: editor de línies, diàlegs, llistes); estats no
  només per color.
- **Deps:** OR-1…OR-10.
- **Done means:** la suite e2e sencera passa sobre el build de producció.
- **Checklist:** `bun run build && bun run test:e2e` (un cop, al final de la versió).
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Fixture (`e2e/seed.ts`, dades fictícies): societat «Exemple Serveis» amb dades fiscals, IGI 4,5 % per defecte, un
    motiu «sense impost», compte bancari, dos articles de catàleg, «Client Exemple» amb dades fiscals; un esborrany, una
    factura emesa amb un cobrament parcial i el seu esborrany de rectificativa total, un pressupost enviat amb pla de fites,
    un esborrany de pressupost d'un projecte plantejat («Proposa línies») i el mes passat tancat per a aquest client i
    societat (OR-9). S'afegeix al final perquè els projectes anteriors continuïn «Sense societat».
  - Typst a l'e2e: per defecte el binari de prova (`tests/fixtures/fake-typst.mjs`, sense instal·lar res, igual a CI);
    `E2E_TYPST_BIN` hi posa un binari real (servidor i fixture fan servir el mateix).
  - Matriu axe (`a11y.spec.ts`): les quatre pestanyes de Comptabilitat, esborrany, confirmació d'«Emet», factura emesa i
    els diàlegs de cobrament, «Rectifica» i «Envia», rectificativa, pressupost enviat (pla, acceptar), esborrany de
    pressupost, «Crea la factura» del tancament i la targeta del client. Recorreguts amb teclat a `accounting.spec.ts`
    (projectes `accounting` i `accounting-mobile`).
  - Correccions de UI: el botó que es desactiva mentre treballa perdia el focus (Chrome el treu) i el diàleg no el podia
    tornar: «Emet» i «Desa» de l'editor ja no es desactiven; un segon clic s'ignora. Moure una línia fins a un extrem
    deixa el focus al botó contrari (abans anava a un botó desactivat). El pla de fites posa el focus al primer nom en
    obrir-lo, a la fita nova en afegir-ne, a la següent en treure'n i torna a «Edita el pla» en desar o cancel·lar.
    «Esborra l'esborrany» de la capçalera sense `text-error` (contrast 4,4:1 sobre el fons de pàgina); «Sense impost
    triat» dels totals amb icona i sense `text-warning-content` (il·legible en fosc); cada «Document de la proposta» té
    nom únic (afegeix el del projecte plantejat, només per a lectors de pantalla). Al mòbil, l'entrada «Comptabilitat»
    (OR-1) feia el calaix del menú més alt que la pantalla i el compte i «Tanca la sessió» quedaven sota la barra de
    pestanyes: ara la llista del menú es desplaça dins el calaix (`app/layouts/default.vue`).
  - Resultat: `bun run build && bun run test:e2e` sencer (2026-12-01, binari de prova de Typst): 739 passades,
    5 omeses, 0 fallades, 26,5 min. (La passada anterior, abans de la correcció del calaix, en tenia 2: el calaix i
    `planning-create-mobile`, que depèn de l'hora del dia i va passar en repetir-la.)

### Revisió del nasty judge (ronda 1, 2026-12-02)

- **Enviar un pressupost porta la `version` revisada** (`QuoteSendInput`): si l'esborrany ha canviat des que es va
  revisar o proposar, `409 stale` i no s'envia res ni es gasta número. La UI la passa des de `SendDialog`.
- **Una fita no pot superar el que queda per facturar** per grup d'impost (`409 exceeds_pending`): abans, després d'una
  factura del romanent es podia facturar encara l'altra fita i passar del total del pressupost.

### Revisió del nasty judge (ronda 2, 2026-12-02)

- **Una factura feta des d'un pressupost o d'un tancament conserva el client i la moneda** (`400 linked_invoice_fixed`):
  el facturat i el pendent del pressupost no barregen monedes.
- **Un comptador amb reinici anual no recula**: numerar un document d'un any anterior a l'últim numerat respon
  `409 date_before_last` (abans, als pressupostos, reiniciava el comptador i topava amb `number_taken`).

### Revisió del nasty judge (ronda 3, 2026-12-02)

- **Una pujada tallada no deixa fitxers orfes**: si el formulari multipart falla després d'una part de fitxer completa,
  s'espera el desament en curs, s'esborra i la pàgina respon 400 `invalid_upload`; l'enllaç torna a quedar lliure.
- **Fites de més de zero**: una fita del 0 % o de 0 € és un error de validació (400), no un error de base de dades.
- **Selector de client amb cerca al servidor** (`ClientPicker.vue`): els formularis i els filtres de factures i
  pressupostos demanen `GET /accounting/clients?q=` (50 resultats, només actius per triar) en lloc de carregar-ne els
  200 primers; el client del document sempre surt a la llista.

### Revisió del nasty judge (ronda 4, 2026-12-02)

- **Un pressupost enviat no canvia de client** (`400 client_fixed`): els seus enllaços compartits no poden obrir mai les
  dades d'un altre client. Un esborrany mai enviat sí que pot canviar de client.
- **Les dades fiscals i de plantilla de la societat demanen la marca de comptabilitat** (`PUT /legal-entities/{id}`,
  `403 accounting_forbidden`); el nom, la moneda i l'estat continuen sent d'administrador.
- **Sense Typst, els PDF desats es poden baixar**: només la vista prèvia d'esborranys, emetre i enviar en depenen.

### Revisió del nasty judge (ronda 5, codi, 2026-12-02)

- **Un pressupost només es vincula a projectes d'àrees d'empresa** (`400 invalid_project`) i, si el projecte es mou
  després a una àrea personal, la resposta ja no el nomena (`project: null`): les àrees personals són invisibles per a
  tothom excepte el propietari, també per al comptable.
- **Els comptes predeterminats es serialitzen per societat** (bloqueig de la fila de la societat en crear i editar):
  dos comptes «predeterminats» alhora es desen tots dos i en queda un sol de predeterminat, sense cap error 500.

### Revisió del nasty judge (ronda 6, codi, 2026-12-02)

- **Treure la marca de predeterminat a un compte n'apuja la `version`**: una edició antiga d'aquell compte rep
  `409 stale` en lloc de desfer en silenci el canvi.
- **«Carrega'n més» descarta respostes d'uns filtres anteriors**: cada consulta és una generació i una pàgina tardana
  no s'afegeix a la llista nova.

### Notes del jutge de UI i UX (Codex, només lectura, 2026-12-02)

| Ronda | UI | UX | Què va demanar |
|---|---|---|---|
| 1 | 6,5 | 6,0 | no perdre edicions, vista de lectura dels documents emesos, etiquetes que es trepitjaven, llistes primer, un sol selector de client, rectificació guiada, PDF llegible |
| 2 | 8,5 | 7,8 | pla de fites amb canvis pendents, resums que no envelleixin, conflicte de versió amb sortida, reenviament, compartir a prop d'«Envia», retorn a l'origen, capçalera de continuació al PDF |
| 3 | **9,0** | 8,4 | comparar les línies en un conflicte, conflicte del pla, cancel·lar durant un desament, error de lectura ben explicat, «Revisa el conflicte» |
| 4 | 9,0 | 8,8 | ordre de les línies al conflicte, esborranys distingibles a les llistes |
| 5 | **9,0** | **9,0** | «Sí: arriba al 9/10 en UI i al 9/10 en UX.» Cap P0/P1/P2 |

Captures per ronda: de 28 a 82 (390, 768, 1024 i 1440 px, clar i fosc, i les pàgines del PDF). Límits coneguts: Chromium
en lloc de Safari d'iPhone, i l'«agent» dels conflictes simulat amb peticions a l'API.

### OR-12 — Docs i verificació

- **Goal:** la documentació diu el que fa el producte.
- **Scope:** `docs/product-spec.md`, `data-model.md`, `permissions.md`, `integrations.md` (Typst, SMTP amb adjunts),
  `deployment.md`, `verification.md`, `roadmap.md`; taula d'stack d'AGENTS.md (Typst); `NOTICE`; changelog.
- **Deps:** OR-11.
- **Done means:** cada comportament de la llista té la seva prova anotada a `docs/verification.md`.
- **Checklist:** `bun run test`, `bun run typecheck`.
- **Fet (2026-12-01).** Decisions de construcció, INICIALS:
  - Al dia: `docs/product-spec.md` (secció «Comptabilitat», marca a «Qui l'usa», tancament del mes, propostes, «Fora del
    producte»), `data-model.md` (secció `accounting.ts`, columnes noves, restriccions; migracions 0046–0055),
    `permissions.md` (secció «Comptabilitat», matriu, classe `accounting`, rutes públiques i els seus límits),
    `integrations.md` (Typst, correu amb adjunt, «Proposa línies», Akaunting, MCP i codis d'error), `deployment.md`
    (`TYPST_BIN`, `PDF_ASSETS_DIR`, `PDF_TIMEOUT_MS`, rutes públiques darrere el proxy, «Upgrading to v0.26.0»),
    `verification.md` (els 16 comportaments amb les seves proves i A04, A07, A17, A19, A20), `roadmap.md` (construïda,
    sense publicar), `decisions.md`, AGENTS.md (Typst a l'stack i la classe `accounting`), `NOTICE` i changelog.
  - Les dades de 0046 (marca als admins) i 0047 (sèries de les societats existents) surten a «Restriccions fora de
    Drizzle» marcades com a dades: no hi ha cap restricció a mà, totes són a l'esquema.
  - L'avís de la UI sense Typst no té prova automàtica (l'e2e sempre té un binari); ho diu `verification.md`.

### Revisió de UI/UX (ronda 1, editor i vistes de document)

- **Cap edició es perd:** l'editor recorda el que ha enviat; quan el document canvia (el seu desament o un altre bloc,
  com el pla de fites) només recarrega si no s'ha escrit res després. Si n'hi ha, conserva les edicions, pren el desat
  nou com a referència (continua «sense desar») i dona a les línies noves l'id del servidor. Mentre les línies tenen
  canvis sense desar, el pla de fites espera amb una explicació visible.
- **Sortir amb canvis demana confirmació** (navegació dins l'app i tancar o recarregar la pestanya). «Desa», l'estat i
  el total queden en una barra fixa sobre la barra de pestanyes del mòbil. «Desa i revisa l'emissió» (factura) i
  «Desa i envia» (pressupost) desen i obren la mateixa confirmació o el mateix diàleg; mai se la salten.
- **Vista de lectura** (`DocumentReadView`) per a factures i rectificatives emeses i pressupostos enviats, acceptats o
  rebutjats: text seleccionable, parts congelades, taula compacta de línies (blocs al mòbil), totals del servidor i
  només els camps opcionals que tenen valor. A dalt, un resum (`DocumentSummary`): total, pendent de cobrar, venciment,
  enviament (i rectificat, resposta del client o pendent de facturar). El formulari queda només per als esborranys.
- **Capçalera de document:** títol, client i estat en una fila pròpia; a sota, l'acció principal i el PDF; al
  pressupost enviat, «Revisa», «Torna a enviar» i «Marca com a rebutjat» van a «Més accions» (`ActionMenu`, menú de
  divulgació amb fletxes, Esc i retorn del focus). `PageHeader` admet `stack`.
- **Confirmació d'emissió amb imports:** destinatari, número previst, data, venciment, base, impostos i total; en una
  rectificativa, la factura original, el que en queda ara i el que en quedarà, i si l'anul·la. El servidor ho calcula:
  la vista prèvia d'`issueInvoice` d'una rectificativa porta `rectifiesAfter` (contracte, esquema i prova). Botó «Emet
  la factura» / «Emet la rectificativa». `useConfirm` admet `rows` i `notes`.
- **Editor compacte:** client i dates principals primer, línies tot seguit, i la data de l'operació, el compte, la
  segona llengua, el descompte global i les notes a «Altres dades» (plegable, amb el que hi ha omplert al resum; s'obre
  sol si un camp de dins no és vàlid o el servidor el rebutja). Concepte d'una o dues files que creix amb el text. Els
  camps de la línia es distribueixen per l'amplada de la línia (container query) i passen a dues files abans de no
  cabre; «Dte. (%)» amb nom accessible complet. Totals amb imports alineats, total dominant, detall fiscal secundari i
  l'estat del càlcul al costat del títol, sense franja buida.
- **Comptes bancaris:** opció curta «Nom · …0100» i IBAN complet sota el selector (editor i cobrament).
- **Errors al seu lloc:** impostos, comptes i catàleg de l'editor, i la llista de cobraments, distingeixen càrrega,
  buit i error amb «Torna-ho a provar», sense perdre el que ja se sabia. Els errors de desar (client, compte,
  descompte) i de cobrar (import, data, compte) surten al costat del camp, amb el focus a sobre.

### Revisió de UI/UX (ronda 1, llistes, selector de client, configuració i textos)

- **Llistes primer** (Factures, Pressupostos): «Nova factura» / «Nou pressupost» a la capçalera de la llista despleguen
  el formulari de creació (`NewDocumentForm`: el focus va al client; Esc o «Cancel·la» el tanquen i el tornen al botó).
  La cerca sempre és visible; la resta de filtres van a «Filtres» (`DocumentListFilters`, divulgació amb el nombre
  d'actius i «Neteja els filtres»), amb les dates agrupades a «Data del document» (des de – fins a). Sense resultats,
  «Neteja els filtres» ho treu tot. Es manté el cursor de «Carrega'n més».
- **Files amb graella estable** (`.doc-row`, consulta de contenidor): a partir de 52rem de llista, quatre columnes amb
  capçalera (document, estats, dates, import a la dreta); més estreta, document, estats i dates a l'esquerra i l'import
  sempre a dalt a la dreta.
- **Selector de client únic** (`ClientPicker`): un combobox ARIA 1.2 (com `QuickBlock` i la paleta), 36 px, cercat al
  servidor amb espera de 200 ms; escriure destaca la primera coincidència, fletxes, Retorn tria, Esc tanca i torna al
  client triat, sortir del camp no tria res i, mentre arriba la resposta, només queda el que encara coincideix. Estats
  de càrrega, «Cap client trobat» i error amb «Torna-ho a provar»; anunci per a lectors de pantalla; al filtre, «Tots
  els clients» i botó per treure'l. El mateix component a la creació, al filtre i a l'editor (error associat al camp).
- **Context del client:** la targeta del client enllaça a «Tots els pressupostos del client» i «Totes les factures del
  client»: `/accounting?tab=…&clientId=…` obre la pestanya amb la llista filtrada (la resta de filtres nets) i després
  treu els paràmetres de l'adreça.
- **Configuració:** índex de seccions a dalt (enllaços dins la pàgina) i els formularis d'alta (compte bancari, impost,
  motiu de no tributació) darrere d'«Afegeix…» (editar també l'obre; Esc o «Cancel·la» el tanquen i tornen el focus). Al
  catàleg, «Nou article» igual, i la moneda mostra la de la instal·lació (p. ex. «EUR») amb l'ajuda, sense placeholder
  tallat.
- **Estats al seu lloc:** les llistes, el catàleg i el selector distingeixen càrrega, buit i error; el document de la
  proposta (`PlannedDocument`) també, i si copiar l'enllaç falla ho diu i el deixa seleccionat per copiar-lo a mà.
- **Textos:** sense «ho calcula el servidor»: «Impost proposat segons el país del client», «Pendent de cobrar: total
  ajustat (descomptades les rectificatives) menys cobraments», «Registra l'acceptació comunicada pel client», «Crea
  l'esborrany de factura» (tancament del mes), «Crea una revisió» (abans «Revisa»), i retocs de to a la resta de
  claus `accounting.*`.

### Revisió de UI/UX (ronda 1, rectificació, enviament, pla de fites i PDF)

- **Rectificació parcial guiada** (`RectifyDialog`): «Tota la factura» (un clic, com abans; desactivada amb explicació
  si ja té rectificatives emeses) o «Només algunes línies», que parteix de les línies de la factura. Es marquen les que
  es corregeixen i, per a cada una, «Redueix la base en (EUR)»: import positiu, sense impostos, fins a la base de la
  línia. El servidor fa la vista prèvia mentre s'escriu («Es redueix en…» amb base i impostos, «Ara en queda», «Total
  resultant», i si l'anul·la) i després crea l'esborrany, que es pot seguir editant. Els errors d'una línia surten sota
  el seu import (amb el focus); els altres, al resum.
- **API:** `createCreditNote` admet `lines: [{ invoiceLineId, reduceBy }]` (cada línia de la rectificativa porta el text
  i l'impost de l'original, quantitat −1 i la reducció com a preu); `POST /invoices/{id}/credit-notes/preview`
  (`previewCreditNote`) torna línies, impostos, total, `reduction`, `remainingBefore`, `remainingAfter` i `cancels` sense
  desar res. Límits: la base de la línia (`409 credit_exceeds_line`, nou, amb `invoiceLineId` i `lineBase`) i el que
  queda de la factura (`credit_exceeds_invoice`); línies d'una altra factura o repetides, `400 invalid_line`. Contracte,
  esquema de resposta i proves (`invoice-issue`, `contracts`).
- **Enviament sense SMTP:** l'avís, en un sol bloc vertical; passos numerats dins el diàleg: «Baixa el PDF» (el desat),
  envia'l pel teu compte, «Marca com a enviada». En un pressupost, primer es marca (li dona el número i desa el PDF) i el
  diàleg queda obert a «Baixa el PDF». Amb SMTP, igual que abans.
- **Enllaç per compartir:** dos passos separats, «Crea un enllaç» (caducitat) i «Comparteix-lo» («Copia l'enllaç»,
  «Obre l'enllaç»); si copiar falla, ho diu i deixa l'URL seleccionada per copiar-la a mà; el focus va a l'enllaç nou.
- **Pla de fites:** mentre s'edita, el servidor comprova el repartiment (`POST /quotes/{id}/billing-plan/preview`,
  `previewQuoteBillingPlan`: assignat, el que falta o sobra, en punts i en import, i el net de cada fita): «Assignat
  90 % (585,00 €) · Falta 10 % (65,00 €)» en una regió que s'anuncia, i «Factura 585,00 €» sota cada percentatge. Un
  desament refusat queda sota la llista, lligat al grup, fins que el pla canvia. «Treu el pla» (o desar-lo sense fites)
  demana confirmació. En treure l'última fita el focus va a «Afegeix una fita»; en treure l'última línia d'un document,
  a la línia anterior o a «Afegeix una línia» (es comptava la llista abans del canvi).
- **PDF:** cos de 10 pt, etiquetes de 9 pt, segona llengua i peu de 8 pt (gris llegible, no el més clar); la unitat va
  sota el preu («/ hora», només en català) i la columna «Unitat» desapareix, de manera que el concepte guanya amplada;
  la columna d'impost fa salt de línia; el número de pàgina, un sol cop; als totals, una sola fila «Impostos» (el
  detall per tipus ja és al resum). Més pàgines abans que lletra petita. Es manté PDF/A-3a + UA-1 i la regla que cap
  text d'usuari entra al codi Typst.

### Revisió de UI/UX (ronda 2)

- **El pla de fites no perd feina:** té el seu propi estat («Canvis pendents», «Desant…», «Sense canvis») i la pàgina
  pregunta abans de sortir (navegació i tancar o recarregar la pestanya) si l'editor **o** el pla tenen canvis
  (`useLeaveGuard`, una sola guarda per pàgina; l'editor ja no en té de pròpia, només informa de `dirty`). Mentre el pla
  es desa, afegir, moure i treure fites no fa res (`aria-disabled`, el focus no es perd), de manera que la resposta mai
  descarta una edició posterior. «Cancel·la» amb canvis demana confirmació.
- **Resums sempre actuals:** al pla i a la rectificació per línies, qualsevol canvi (un import, desmarcar una línia,
  l'abast, tancar el diàleg) invalida la resposta en curs, i cada resposta només s'accepta per a l'entrada que la va
  demanar. Mentre arriba, «Recalculant…» (a la rectificació, els imports es llegeixen «…»); si falla, ho diu amb «Torna-ho
  a provar». Mai es mostra el resum anterior com a vigent.
- **Conflicte de versió (409 `stale`):** en desar un esborrany que algú altre (persona o agent) ha desat mentrestant, es
  llegeix la versió actual i es compara camp per camp (les línies com un sol camp) amb la versió de partida i amb
  l'edició: el que només ha canviat l'altre s'agafa, el que només ha canviat la persona es conserva, i el que han
  canviat tots dos es pregunta en un panell («El document ha canviat mentre l'editaves. Els teus canvis es
  conserven.», «Mantén el meu» / «Agafa el nou» amb els dos valors). «Desa amb aquesta tria» desa amb la `version`
  nova; «Continua editant» la pren com a base sense desar. Si ja no és un esborrany, ho diu i no desa. Prova e2e amb
  teclat (edició per API entremig) i vista d'accessibilitat.
- **Tornar a enviar un pressupost:** el diàleg sap si el document ja s'ha enviat (`resend`): si ja té el PDF desat,
  «Baixa el PDF» → envia'l pel teu compte → «Registra el reenviament». L'explicació del número només surt en el primer
  enviament d'un esborrany; una revisió diu que el conserva. Les factures ja enviades també «registren el reenviament».
- **Errors al seu lloc:** si el correu proposat no es pot carregar, el diàleg queda obert amb «No s'ha pogut carregar»
  i «Torna-ho a provar»; un enviament refusat es diu dins el diàleg, al camp de destinataris (o l'assumpte) quan hi
  pertoca, amb el focus a sobre. A l'acceptació, si les àrees no es poden llegir, ho explica i només bloqueja «guanya el
  projecte plantejat»; els errors d'acceptar o rebutjar queden al diàleg.
- **Compartir per enllaç, a prop d'«Envia»:** a la pàgina, una targeta compacta sota el resum («Enllaços per
  compartir»: els actius amb caducitat, obertures i «Revoca», i «Comparteix un enllaç»). El botó obre un diàleg (el
  mateix component): «Crea un enllaç» i, només quan existeix, «Comparteix-lo» amb «Copia» i «Obre». També s'hi arriba
  des del diàleg d'enviament i des de «Més accions» del pressupost.
- **Tornar on eres:** els enllaços a documents porten `?from=` (fitxa del client, pressupost, factura, tancament del
  mes) i la pàgina només l'accepta si és un d'aquests camins interns; el retorn en diu el nom («Torna a les factures de
  …», «Torna al pressupost P-…», «Torna a la factura F-…», «Torna al tancament del mes»). Sense origen, torna a la
  pestanya del tipus de document (`/accounting?tab=invoices|quotes`). El nom del client enllaça a la seva fitxa.
- **PDF de diverses pàgines:** a partir de la segona, una capçalera compacta identifica el document («Factura
  F-2026-0400 · Pirineu Hotels i Turisme SA», o «Esborrany»); la numeració continua al peu. Mateixes mides, PDF/A-3a +
  UA-1 i cap text d'usuari al codi Typst.
- **Amplades intermèdies:** revisat a 390, 768, 1024 i 1440 px, clar i fosc, amb un client de nom llarg i imports
  de milions. A la vista de lectura, totals i compte bancari van de costat només a partir de 1280 px (abans el compte
  quedava estret al costat dels totals) i la columna d'impost té una amplada mínima; el retorn escurça els noms molt
  llargs.

### Revisió de UI/UX (ronda 3)

- **Conflicte de línies amb dades:** al panell del `409 stale`, les opcions de les línies diuen el que fan («Conserva
  totes les meves línies» / «Utilitza totes les línies actuals») i «Compara les línies» (desplegable) posa les dues
  versions línia per línia (mateixa línia = mateix id): concepte, quantitat i unitat, preu, descompte i impost, amb
  l'estat en paraules («Igual a les dues», «Diferent: concepte, preu», «Nova a la versió actual», «L'altra versió l'ha
  treta», «L'has treta tu») i els valors diferents marcats (negreta i subratllat, no només color). Dues columnes a partir
  de 640 px, apilades al mòbil. Les notes llargues es llegeixen senceres a «Llegeix les notes senceres». El panell és un
  component compartit (`ConflictPanel`) que també fa servir el pla de fites.
- **Una sola acció durant el conflicte:** mentre el panell és obert, la barra de desar i la capçalera de la pàgina només
  ofereixen «Revisa el conflicte», que porta el focus al títol del panell; l'estat de la barra diu «Abans de desar, tria
  què es queda…» a totes les amplades (també sota `xl`). «Desa», «Desa i revisa l'emissió», «Emet» i «Envia» tornen en
  resoldre'l.
- **Fallada en llegir la versió actual ≠ canvi d'estat:** després d'un `409 stale`, només es diu que el document s'ha
  emès/enviat si la lectura respon amb un document que ja no és esborrany, i que s'ha esborrat si respon 404. Si la
  lectura falla (xarxa, servidor), «No s'ha pogut recuperar la versió actual. Els teus canvis es conserven» amb «Torna-ho
  a provar» (`recover`); res local canvia.
- **Conflicte al pla de fites:** un desament refusat perquè el pressupost ha canviat (`stale`, o una fita facturada o
  treta mentrestant) conserva les files, llegeix el pressupost actual (la pàgina el mostra) i obre «El pressupost ha
  canviat. El teu pla es conserva.» amb el que ha canviat en paraules (la base, el pla desat, l'estat, fites facturades
  —es bloquegen amb la seva part, o es tornen a posar si les havies tret— o que ja no hi són, que es desen com a noves) i
  «Revisa els canvis»: el pla en començar, el desat ara i el teu, amb «nova»/«canviada»/«facturada» i les tretes.
  «Desa el meu pla» el torna a comprovar amb el servidor contra la versió nova i només desa si quadra i no hi ha
  problemes de fites; «Agafa el pla actual» descarta l'edició; «Continua editant» la manté sobre la versió nova. Si no
  es pot llegir, ho diu amb «Torna-ho a provar».
- **Comprovació del pla amb les fites (API):** `POST /quotes/{id}/billing-plan/preview` accepta `ids` (la fita de cada
  part, o null) i retorna `issues` amb els mateixos codis que el desament (`invalid_milestone`, `milestone_invoiced`) i
  la `version` contra la qual s'ha comprovat. Sense `ids`, `issues` és buit (compatible).
- **Desament lent del pla:** mentre es desa, «Cancel·la», «Treu el pla» i tornar a obrir no fan res («Desant…» visible,
  `aria-disabled`, el focus no es perd), i cada obertura del formulari és una sessió: una resposta només tanca la sessió
  des de la qual es va enviar.
- Proves e2e amb teclat (escriptori i 375 px): conflicte de línies amb el mateix total (la comparació mostra la
  diferència) i «Revisa el conflicte» a la barra i a la capçalera; fallada de la lectura i reintent; conflicte del pla
  provocat per l'API (reanomenar i facturar una fita) amb revalidació abans de desar; desament lent amb intents de
  cancel·lar i treure el pla. Vistes d'accessibilitat del panell de línies, de la lectura fallida i del conflicte del
  pla.

### Revisió de UI/UX (ronda 4)

- **L'ordre de les línies al conflicte:** «Compara les línies» diu la posició de cada línia a les dues versions
  («Posició 1 → 3»; el lector de pantalla llegeix «Posició 1 a la teva versió, 3 a la versió actual») i marca «Ordre
  diferent» quan les línies que tenen totes dues versions són en un altre ordre (afegir o treure una línia en desplaça
  les posicions, però no és un canvi d'ordre). El recompte inclou aquestes diferències; si només canvia l'ordre, el
  resum ho diu («3 línies en un altre ordre: el contingut és el mateix») i cada parella posa «Mateix contingut» + «Ordre
  diferent» —mai «cap diferència» mentre hi ha conflicte—, amb la nota que el document es desa en l'ordre de la versió
  triada.
- **Esborranys distingibles a les llistes (API):** `GET /invoices` i `GET /quotes` retornen per a cada document
  `firstLine` (concepte de la primera línia, espais compactats i tallat a 100 caràcters amb «…»; null sense línies) i
  `lineCount`; les factures, a més, d'on surten: `quote` (número i etiqueta de la fita), `monthClose` (mes) i
  `rectifies` (número de la factura que rectifica). Els conceptes de tota la pàgina surten d'una sola consulta
  (`DISTINCT ON`), mai una per fila.
- **Esborranys distingibles a les llistes (UI):** sota el client, en text secundari, l'origen i la primera línia («Del
  pressupost P-2026-0003 · fita «Inici» · Disseny web i 1 línia més», «Del tancament de novembre de 2026 · …»,
  «Rectifica F-2026-0004 · …»; als pressupostos, el projecte plantejat i la primera línia). Un document sense data diu
  «Creat el …» (mai com a data d'emissió). El nom accessible de l'enllaç de la fila porta aquest context. El mateix
  resum a la targeta «Pressupostos i factures» del client.
- Proves e2e amb teclat (escriptori i 375 px): reordenacions concurrents amb el mateix contingut i total (A–B–C;
  local B–A–C; l'altra versió A–C–B per l'API): la comparació mostra les posicions i l'ordre diferent, i es desa
  l'ordre triat. Respostes fora d'ordre de la previsualització de la rectificativa i de la comprovació del pla de
  fites (la ruta reté la primera resposta i respon la segona de seguida): «Recalculant…» mentre és pendent i el resum
  correspon a l'última entrada. Proves de servei del resum de les llistes (concepte, tall, origen per pressupost i
  fita, tancament i rectificativa).

### Hotfix v0.36.4 (2026-12-10)

- **Factures amb qualsevol data** (CONFIRMAT pel propietari, 2026-12-10): emetre ja no refusa una data anterior a
  l'última factura emesa de la sèrie. La numeració continua consecutiva i sense forats en l'ordre d'emissió. Només una
  sèrie amb reinici anual refusa un any anterior a l'últim numerat (`409 date_before_last`), que en reutilitzaria els
  números.
