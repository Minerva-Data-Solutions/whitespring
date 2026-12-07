# Changelog — v0.33.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-07).

## [0.33.0] — 2026-12-07

### Added

- **Tot amb el teclat** ([brief](../features/keyboard-first.md)): ⌘K i lletres (`S`, `A`, `I`, `D`, `P`, `E`, `T`,
  `L`) que actuen sobre la tasca actual amb un selector; fila activa amb J/K a Tasques, al projecte, a Avui i al
  tauler; selecció amb X i canvis en bloc; J/K dins del full; desfer amb un avís o ⌘Z; ajuda amb `?`.
- **API:** `PATCH /api/v1/tasks` per canviar estat, persona, venciment o prioritat de moltes tasques alhora (també
  eina MCP) i `GET /api/v1/search/suggestions`.
- **Preferència:** «Dreceres d'una tecla», per apagar-les.

### Changed

- La cerca no distingeix accents i ensenya l'estat, la persona i el venciment de cada tasca.
- Les llistes de tasques (Tasques, projecte, Avui) són una graella amb una sola parada de Tab; el tauler també.
- Crear i canviar tasques queda a l'auditoria (només els noms dels camps).

### Fixed

- A la línia del temps d'Avui, els blocs passats i fets ja no perden contrast al text.

### Upgrade notes

- Dues migracions: 0051 instal·la l'extensió `unaccent` (ve amb la imatge oficial de PostgreSQL; si la base de dades no
  la té, la migració s'atura i ho diu) i 0052 afegeix la preferència de dreceres.
