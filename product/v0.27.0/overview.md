# v0.27.0 — Comptabilitat 2: despeses, proveïdors i recurrents

**Tema:** Whitespring registra el que es gasta. Factures de proveïdor, tiquets i subscripcions amb justificant,
impostos deduïbles ben calculats, retencions i moneda original; des del mòbil o des d'un agent que llegeix la foto; amb
el llibre de rebudes per al gestor. Segona de quatre versions del mòdul ([mapa](../plans/accounting/map.md)).

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `accounting-expenses` | [mapa](../plans/accounting/map.md) | [brief](../features/accounting-expenses.md) | [spec](../specs/accounting-expenses.md) |

## Constraints

- Registre de gestió, no comptabilitat formal: ni models d'impostos ni llibres oficials; el gestor treballa amb
  l'exportació.
- Sense OCR ni visió; sense consulta automàtica de tipus de canvi; res d'un país al codi ni al seed.
- Res s'esborra: despeses, proveïdors i justificants s'arxiven.
- Cap dependència nova.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- `accounting-invoicing` (v0.26.0), costos directes i tancament del mes (v0.17.0), push (v0.25.0), assistent (v0.21.0).
- Després vénen `accounting-treasury` i `accounting-assets-payroll`; la salut dels projectes passa a la v0.28.0.
