# v0.30.0 — Salut dels projectes

**Tema:** cada projecte actiu diu si va en ordre, en risc o fora de pla, i per què; una cartera ordenada per risc,
avisos al responsable i el mateix per API, MCP i l'assistent.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `project-health` | [mapa](../plans/project-health/map.md) | [brief](../features/project-health.md) | [spec](../specs/project-health.md) |

**Estat:** publicada el 2026-12-07 ([PR #14](https://github.com/Minerva-Data-Solutions/whitespring/pull/14), [changelog](changelog.md)).

## Constraints

- Regles explícites al servidor; cap model. No s'infereix l'avanç de les hores; desconegut ≠ sa.
- Qui veu el projecte en veu la salut; imports i cost incomplet només amb economia; res al portal.
- Sense dependències noves. Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Fora

- Estat declarat pel responsable i gràfica de tendència (FUTUR); previsió de facturació.
