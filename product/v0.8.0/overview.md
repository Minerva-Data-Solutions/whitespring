# v0.8.0 — Calendari real

**Tema:** cada persona connecta el seu calendari (Google o iCloud/CalDAV); Whitespring en llegeix l'ocupació, hi publica els blocs i manté tots dos costats alineats, sense tocar mai venciments ni hores reals.

| Feature | Mapa | Brief | Spec |
|---|---|---|---|
| `calendari-real` | [mapa](../plans/calendari-real/map.md) | [brief](../features/calendari-real.md) | [spec](../specs/calendari-real.md) |

## Constraints

- Tot operable per API i MCP, excepte el consentiment de Google (pantalla del proveïdor).
- Cap dependència obligatòria: sense `GOOGLE_*` ni `CALENDAR_ENCRYPTION_KEY`, l'app funciona igual.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- Planificació i ICS (v0.1–v0.5) i eines d'assistència de la v0.7.0.
