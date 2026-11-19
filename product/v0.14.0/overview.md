# v0.14.0 — Afegir temps fet repartit per dies

**Tema:** quan algú s'ha oblidat del temporitzador, afegeix de cop el temps fet en una tasca repartit en dies, des de la fitxa de tasca o des de Temps. L'hora d'inici de cada tros es proposa sola (al final de l'última sessió del dia, al primer forat o a l'inici de jornada), i es desa tot o res després d'una vista prèvia.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `task-hours-by-day` | [mapa](../plans/task-hours-by-day/map.md) | [brief](../features/task-hours-by-day.md) | [spec](../specs/task-hours-by-day.md) |

## Constraints

- Sense solapaments ni sessions futures; transaccional i idempotent.
- Per a altri, permís, motiu i auditoria; els agents no tenen temps. Res al portal.
- L'inici de jornada només proposa hores: no és un horari. Cap dependència nova.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Sessions i entrada manual (v0.1), pàgina Temps (v0.5), fitxa de tasca (v0.12.0).
