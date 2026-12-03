# Changelog — v0.29.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **en construcció** (2026-12-03).

## [0.29.0] — sense publicar

### Added

- Registres de vendes per al gestor (OR-6): `GET /invoices/register` (factures i rectificatives emeses d'un interval
  per data de factura, una fila per tipus d'impost amb base i impost, client i NRT tal com es van emetre, i cobrat i
  pendent d'avui; les anul·lades hi són marcades, els esborranys mai) i `GET /invoice-payments/register` (cobraments
  d'un interval: data, factura, client, import, moneda, mètode i compte), en CSV o JSON (amb totals per moneda i per
  tipus), com a molt 366 dies (`400 invalid_date_range`). Són eines MCP en JSON. A Vendes › Factures, «Exporta» els
  descarrega per al període triat (per defecte, el trimestre actual).
- Comptes de tresoreria (OR-2): cada compte d'una societat és un **banc**, una **caixa** o una **targeta** (`kind`), amb
  un saldo inicial amb signe (`openingBalance`) a una data (`openingDate`, per defecte avui). L'IBAN només és obligatori
  per a un banc. Configuració › «Comptes» permet crear-los i editar-los (tipus, saldo i data inicial). Migració
  `0050_accounting_treasury` (també la taula `treasury_movements` per a l'OR-3).

### Changed

- Comptabilitat és un grup del menú amb quatre entrades: Inici (`/accounting`, provisional fins que arribi el resum),
  Vendes (`/accounting/sales`: factures, pressupostos i catàleg), Despeses (`/accounting/expenses`: despeses,
  proveïdors, recurrents i actius) i Configuració (`/accounting/settings`). Cada entrada queda marcada també a les
  fitxes que en depenen. Els enllaços antics `/accounting?tab=…` (també amb `clientId`) porten a la pàgina nova; les
  tornades de les fitxes, la targeta del client, la paleta d'ordres i els avisos de despeses recurrents apunten a les
  adreces noves (OR-1).
- Les exportacions CSV ja no posen un apòstrof davant d'un número negatiu (`-209.00`): només un text que comença per
  `=`, `+`, `-` o `@` i que no és un número es neutralitza (OR-6).
- Els comptes que ja existien passen a ser bancs amb saldo inicial 0 el dia que es van crear. Les factures i els
  pressupostos només accepten i ofereixen comptes de tipus banc (`400 invalid_bank_account`), i només un banc pot ser el
  compte per defecte; un banc sense IBAN és `400 validation_error` (OR-2).
