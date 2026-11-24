# v0.19.0 — Previsió de capacitat

**Tema:** per persona i per a les properes setmanes, les hores disponibles (jornada, festius, absències) contra les
compromeses (blocs i estimació pendent), amb una vista a Planificació i un avís de sobrecàrrega; el mateix per API i
agents. No és control de presència.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `capacity` | [mapa](../plans/capacity/map.md) | [brief](../features/capacity.md) | [spec](../specs/capacity.md) |

## Constraints

- No és control de presència; el motiu d'una absència és privat. Cap dependència nova.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Planificació i blocs (v0.5.0, v0.15.0), estimacions de tasques, planificador d'avisos.
