# v0.15.0 — Calendari de planificació

**Tema:** Planificació amb un calendari més clar (setmana i dia, blocs amb títol, hora i projecte, sessions reals, venciments i línia d'ara) on arrossegar sobre una franja buida crea un bloc, com a Google Calendar, també amb un clic, amb el teclat i al mòbil.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `planning-calendar` | [mapa](../plans/planning-calendar/map.md) | [brief](../features/planning-calendar.md) | [spec](../specs/planning-calendar.md) |

## Constraints

- Graella pròpia, cap dependència nova; el teclat, el mòbil, l'ocupació i la càrrega d'ara es mantenen.
- Venciment ≠ bloc ≠ sessió. Permisos al servidor; res al portal.
- Alternativa d'un sol punter a l'arrossegament (WCAG 2.5.7).
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Calendari connectat (v0.8.0), fitxa de tasca (v0.12.0), inici de jornada (v0.14.0).
