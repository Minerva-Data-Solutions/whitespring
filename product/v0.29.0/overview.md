# v0.29.0 — Comptabilitat 3: inici, tresoreria i navegació

**Tema:** obrir Comptabilitat i entendre-ho tot d'un cop d'ull. Una pàgina d'Inici com la d'Akaunting (ingressos,
despeses, resultat, per cobrar i per pagar, flux de caixa, despeses per categoria, saldos), Comptabilitat com a grup
propi del menú, comptes de tresoreria amb saldo i els registres de vendes per al gestor. Fase 3 del mòdul
([mapa](../plans/accounting/map.md)).

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `accounting-treasury` | [mapa](../plans/accounting/map.md) | [brief](../features/accounting-treasury.md) | [spec](../specs/accounting-treasury.md) |

## Constraints

- Tots els números del servidor; totals per moneda, sense conversió; desconegut ≠ zero.
- Sense connexió bancària, extractes ni conciliació.
- Una dependència nova com a molt (gràfics), amb llicència compatible.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- `accounting-invoicing`, `accounting-expenses` i `accounting-assets`, publicades.
- Després: nòmines; la salut dels projectes passa a la v0.30.0.
