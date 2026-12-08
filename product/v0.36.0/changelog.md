# Changelog — v0.36.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-08).

## [0.36.0] — 2026-12-08

### Added

- **Tasques:** grups per horitzó, prioritat alta/urgent amb paraula, hores registrades / estimació amb «per sobre»,
  subtasques fetes, «Selecciona», «Nova tasca» amb projecte, filtre de prioritat i filtres plegats al mòbil.
- **Tasques per pàgines:** «N de M tasques» i «Carrega'n N més»; `GET /api/v1/tasks/page` (`items`, `total`,
  `nextCursor`), també eina MCP.
- **Tauler:** els filtres de la llista (prioritat inclosa), «Ves a la columna» amb la columna a la vista marcada i, al
  mòbil, «N'hi ha a:» quan la columna a la vista és buida.
- **Projecte:** insígnia de salut a la capçalera, resum compacte amb «N bloquejades» com a enllaç, filtres a l'adreça.
- **API:** `loggedMinutes`, `subtasks` i `overEstimate` a `GET /tasks`; `overEstimate` a `GET /tasks/{id}` i al
  tauler; `healthLevel` i `healthSignal` a `GET /projects/{id}`; `sort` a `GET /projects`; `priority` a la llista,
  al tauler i al CSV; `set=board` al CSV.

### Changed

- La fitxa de tasca: un sol títol, propietats en graella, «Més propietats», descripció d'una línia quan és buida i
  «Temps» amb «Edita l'estimació» i «per sobre».
- La cerca del títol (llista, tauler, CSV) troba les paraules en qualsevol ordre, sense accents ni majúscules.
- La llista de Projectes i la capçalera del projecte fan servir la mateixa lectura de salut que la cartera; la cartera
  compta tots els projectes, no només la pàgina.
- Un canvi fet a la fitxa, amb lletres o amb ⌘K rellegeix la llista o el tauler de sota quan cal, sense tancar la fitxa.
- Els enllaços d'Avui obren el conjunt exacte: una prioritat recordada no el retalla; «Al tauler» obre el tauler.

### Fixed

- Un esborrany de descripció en conflicte amb el d'una altra persona ja no es desa sol: la persona tria.
