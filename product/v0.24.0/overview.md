# v0.24.0 — Comptabilitat 1: pressupostos i factures

**Tema:** Whitespring passa a facturar. D'un client i la seva proposta en surten el pressupost i la factura, amb
impostos, número, PDF, enviament i cobraments, per a qui té la marca de comptabilitat; el mateix per API, MCP i
assistent. Primera de quatre versions del mòdul ([mapa](../plans/accounting/map.md)).

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `accounting-invoicing` | [mapa](../plans/accounting/map.md) | [brief](../features/accounting-invoicing.md) | [spec](../specs/accounting-invoicing.md) |

## Constraints

- Registre de gestió, no comptabilitat formal. Res d'un país al codi ni al seed. Res al portal.
- Una factura emesa és immutable; el número és consecutiu també amb concurrència.
- Dependència nova: binari Typst CLI 0.15.1 (Apache-2.0) a la imatge, mai al bundle.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Clients i plantejats (v0.10.0), tancament del mes (v0.17.0), propostes (v0.7.0), assistent (v0.21.0).
- Després vénen `accounting-expenses`, `accounting-treasury` i `accounting-assets-payroll`, cadascuna amb la seva versió.
