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
- Moviments i saldo dels comptes (OR-3): el saldo d'un compte és el saldo inicial més els cobraments rebuts, les
  despeses pagades des d'ell (el que va carregar el banc, si no el que calia pagar), les transferències i els ajustos
  des de la data inicial, a la moneda del compte (res no es converteix: el que és d'una altra moneda o d'abans de la
  data inicial no compta i es diu quants n'hi ha). `GET /bank-accounts/{id}` (amb el saldo d'avui),
  `GET /bank-accounts/{id}/movements` (un període, per defecte els últims 90 dies, com a molt 366, amb el saldo després
  de cada moviment) i `…/movements/export` (CSV o JSON); la llista de comptes porta el saldo d'avui.
  `POST /legal-entities/{id}/treasury-movements` anota una **transferència** entre dos comptes de la societat i la
  mateixa moneda o un **ajust** (comissions, aportacions, correccions) d'un compte (`400 invalid_account`,
  `400 moved_on_future`); `DELETE /treasury-movements/{id}` l'esborra. Els agents amb la marca els anoten directament
  (no mouen diners); l'assistent deixa pendent esborrar-los. Auditat sense imports. Pàgina nova
  `/accounting/accounts/{id}` amb el saldo, els moviments del període, «Transferència», «Ajust» i «Exporta»;
  Configuració › Comptes hi enllaça cada compte amb el seu saldo d'avui.
- Inici de comptabilitat, per API (OR-4): `GET /accounting/dashboard` dona en una sola lectura el resum d'una societat
  per a un període de mesos (per defecte, de gener al mes actual; com a molt 36, `400 invalid_month_range`), a una
  moneda (per defecte la de la societat; res no es converteix) i per **meritació** (factures emeses menys rectificatives
  per data de factura; cost de les despeses sense la part en actius, més l'amortització) o per **caixa** (cobraments i
  despeses pagades pel dia que es van moure, més els ajustos dels comptes; les transferències mai): ingressos, despeses
  i resultat, cada mes (amb les entrades i sortides de caixa), el que queda per cobrar i per pagar avui (obert, vençut i
  vençut per antiguitat: 1–30, 31–60, 61–90 i més de 90 dies, igual que els filtres de vençudes de les llistes), despeses
  per categoria, ingressos per client (els cinc primers i la resta), el saldo de cada compte, els cobraments i pagaments
  sense compte, les últimes factures, despeses i cobraments, i les monedes que té. Les despeses incompletes es compten,
  no se sumen; amb una altra moneda, les despeses no s'apliquen i ho diu (`expensesApply`). És l'eina MCP
  `accountingDashboard`; l'assistent la troba amb «com anem», «resum de comptabilitat», «pendent de cobrar» o «saldo».
- Gràfics (OR-5a): biblioteca **Unovis** 1.8.1 (`@unovis/ts`, `@unovis/vue`, Apache-2.0) i tres components de dades:
  `ChartMonthlyBars` (barres per mes d'una a tres sèries i una línia opcional, com ingressos, despeses i resultat),
  `ChartHorizontalBars` (una barra per categoria o client, de més a menys) i `ChartCard` (títol, resum en una frase,
  llegenda amb text, el dibuix com a imatge amb nom i «Mostra les dades» amb una taula de les mateixes xifres). Un mes
  sense dada no té barra ni punt i a la taula surt «—», mai 0. Colors del tema en clar i fosc, sense animació si la
  persona en demana menys, i sense desplaçament lateral a 375 px. La biblioteca només es carrega al navegador, en un
  fragment a part, a les pàgines que dibuixen un gràfic (encara cap: l'Inici arriba amb l'OR-5b).

### Changed

- Comptabilitat és un grup del menú amb quatre entrades: Inici (`/accounting`, provisional fins que arribi el resum),
  Vendes (`/accounting/sales`: factures, pressupostos i catàleg), Despeses (`/accounting/expenses`: despeses,
  proveïdors, recurrents i actius) i Configuració (`/accounting/settings`). Cada entrada queda marcada també a les
  fitxes que en depenen. Els enllaços antics `/accounting?tab=…` (també amb `clientId`) porten a la pàgina nova; les
  tornades de les fitxes, la targeta del client, la paleta d'ordres i els avisos de despeses recurrents apunten a les
  adreces noves (OR-1).
- Les exportacions CSV ja no posen un apòstrof davant d'un número negatiu (`-209.00`): només un text que comença per
  `=`, `+`, `-` o `@` i que no és un número es neutralitza (OR-6).
- La moneda d'un compte ja no es pot canviar quan hi ha passat algun cobrament, despesa pagada, transferència o ajust
  (`409 currency_in_use`, OR-4).
- La cerca d'eines de l'assistent ignora paraules buides («del», «les», «com», «aquest»…): «del» ja no puntua com a
  «delete» (OR-4).
- Els comptes que ja existien passen a ser bancs amb saldo inicial 0 el dia que es van crear. Les factures i els
  pressupostos només accepten i ofereixen comptes de tipus banc (`400 invalid_bank_account`), i només un banc pot ser el
  compte per defecte; un banc sense IBAN és `400 validation_error` (OR-2).
