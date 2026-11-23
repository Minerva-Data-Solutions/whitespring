# v0.18.0 — Bosses d'hores

**Tema:** un tercer tipus de contracte, la bossa d'hores mensual: hores incloses per una quota, sobrants que passen un
mes, hores de més al preu per hora, avisos al 80 % i al 100 %, i tot sol al tancament del mes; el mateix per API i
agents.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `hour-bank` | [mapa](../plans/hour-bank/map.md) | [brief](../features/hour-bank.md) | [spec](../specs/hour-bank.md) |

## Constraints

- No és facturació; imports només amb permís financer; res al portal. Cap dependència nova.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Projectes per hores (v0.5.0), propostes amb aprovació (v0.7.0), tancament del mes (v0.17.0).
