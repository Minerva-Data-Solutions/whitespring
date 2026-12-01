## Question

Com modelen pressupostos, factures, cobraments parcials, numeració, impostos per línia, catàleg d'articles, proveïdors, despeses amb categories i justificant, subscripcions o despeses recurrents, actius amb amortització, nòmines i el panell de tresoreria les eines comparables (Akaunting, Invoice Ninja, InvoiceShelf/Crater, Holded, FreeAgent, Odoo Facturació, Kimai, Productive)? Quins estats té cada document, com passen de pressupost a factura, què fan amb una factura emesa que cal corregir, i com capturen tiquets (foto, OCR, correu)?

## Done means

Hi ha un asset amb fonts primàries que respon les preguntes amb una taula comparativa i una proposta INICIAL de model per a Whitespring.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-12-01): [asset](../assets/04-la-comptabilitat-lleugera-en-eines-comparables.md). La majoria de
pàgines d'ajuda de Holded i alguns articles de Productive i FreeAgent només s'han vist com a fragments de cerca
(marcats a l'asset).

- **Dos eixos separats:** l'estat del document i l'estat de cobrament; «vençuda» sempre es deriva de la data.
- **Esborranys lliures, emeses bloquejades:** l'esborrany no compta enlloc; un cop emesa, només queden editables camps
  secundaris (Odoo, Productive, Holded).
- **Número en emetre, des d'una sèrie** (Odoo, Productive); Akaunting i Kimai numeren esborranys.
- **Correcció:** abonament enllaçat amb sèrie pròpia; a Productive allibera el temps facturat, a Kimai no.
- **De pressupost a factura:** còpia enllaçada; parcial per percentatge, import restant o bestreta. Cap eina documenta
  versions de pressupost.
- **Cobraments parcials a tot arreu;** el sobrant passa a crèdit del client.
- **Despesa pagada i factura de proveïdor** sovint són una sola entitat (Invoice Ninja, Holded); categories editables
  amb una llista inicial curta.
- **OCR de tiquets:** sempre de tercers i revisat per una persona.
- **Amortització:** FreeAgent, Odoo i Holded. Només Holded registra nòmines sense calcular-les.
- **MCP oficial:** Holded, InvoiceShelf v3 i Productive.
- **Proposta INICIAL de model:** `tax_rates`, `catalog_items`, `number_series`, `quotes`, `invoices` (factura o
  abonament), `accounts`, `account_transactions` (un cobrament és un moviment enllaçat), `suppliers`,
  `expense_categories`, `expenses` (una sola entitat, venciment opcional, repercutible), `recurring_expenses` amb avís
  de renovació, `fixed_assets` (lineal) i `payroll_records`. Pressupost: esborrany → enviat → acceptat/rebutjat, amb
  revisions. Factura: esborrany → emesa → anul·lada, amb l'estat de cobrament derivat. Fora: partida doble, connexió
  bancària, factura electrònica, impostos compostos i retencions, càlcul de nòmines.
