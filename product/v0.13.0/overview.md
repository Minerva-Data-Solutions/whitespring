# v0.13.0 — Tauler de tasques per estat

**Tema:** les tasques en un tauler per estat al projecte i a Tasques. Es mouen arrossegant-les o amb «Mou…», s'obren a la fitxa de tasca, i un minimapa desplaça el tauler sense trackpad (al mòbil, pestanyes).

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `task-board` | [mapa](../plans/task-board/map.md) | [brief](../features/task-board.md) | [spec](../specs/task-board.md) |

## Constraints

- Permisos al servidor (l'àrea personal només la veu el seu propietari). Res al portal.
- Moure és el `PATCH /tasks/{id}` de sempre, amb `version`. Sense ordre manual.
- Alternativa d'un clic a l'arrossegament (WCAG 2.5.7). Cap biblioteca nova.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.12.0 fitxa de tasca i editor de blocs, v0.10.0 kanban de clients, v0.11.0 objectius.
