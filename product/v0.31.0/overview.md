# v0.31.0 — Avui: el dia d'un cop d'ull

**Tema:** en entrar, cada persona veu què fa ara, què necessita atenció, el dia en una línia del temps, les tasques,
la seva llista i la setmana; l'admin, també l'equip. Des d'Avui es replanifica (avui i altres dies) i es desfà. Tot
calculat al servidor i per API i agents.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `today-cockpit` | [mapa](../plans/today-cockpit/map.md) | [brief](../features/today-cockpit.md) | [spec](../specs/today-cockpit.md) |

**Estat:** planificada (decisions i prototip tancats el 2026-12-04); sense construir. Prototip de referència:
[06-prototip](../plans/today-cockpit/assets/06-prototip/index.html).

## Constraints

- Venciment ≠ bloc ≠ sessió: replanificar mai toca el temps registrat. Desconegut ≠ 0.
- Permisos al servidor; llista ràpida i àrea personal privades; imports mai a Avui; res al portal.
- Unovis només per a la setmana i l'equip (depèn del PR #6). Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Fora

- Rituals de planificar i tancar el dia, franges de jornada, moure esdeveniments del calendari extern, reordenar
  blocs d'Avui (FUTUR); temps real; control de presència.
