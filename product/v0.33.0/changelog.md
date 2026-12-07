# Changelog — v0.33.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada**.

## [0.33.0] — sense publicar

### Added

- **Tot amb el teclat** ([brief](../features/keyboard-first.md)): ⌘K i lletres (`S`, `A`, `I`, `D`, `P`, `E`, `T`,
  `L`) que actuen sobre la tasca actual amb un selector; fila activa amb J/K a Tasques, al projecte, a Avui i al
  tauler; selecció amb X i canvis en bloc; J/K dins del full; desfer amb un avís o ⌘Z; ajuda amb `?`.
- **API:** `PATCH /api/v1/tasks` per canviar estat, persona, venciment o prioritat de moltes tasques alhora (també
  eina MCP) i `GET /api/v1/search/suggestions`.
- **Preferència:** «Dreceres d'una tecla», per apagar-les.

### Changed

- La cerca no distingeix accents i ensenya l'estat, la persona i el venciment de cada tasca.
