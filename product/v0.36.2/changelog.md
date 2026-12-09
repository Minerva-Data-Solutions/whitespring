# Changelog — v0.36.2

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (PR #23, desplegada el 2026-12-09).

## [0.36.2] — 2026-12-08

### Changed

- **Incidències en carmí:** a Whitespring clar, fosc i Automàtic, «tard», els errors i el to rosa que omple les
  incidències passen del corall a un carmí i un rosa (`#aa2e4a`, `#b83c55`, `#f9c0c4`; fosc `#f08695`, `#e37a89`,
  `#673c40`), a més de 20° de to del corall de marca. Contrast ≥ 4,5:1.
- **«Enganxa una llista»:** fins a 500 tasques d'un cop (abans es tallava en silenci a 200), com ja deia el contracte de
  `POST /projects/{id}/tasks/bulk`. Amb més de 500, el formulari ho diu i no les crea.

### Fixed

- Al mòbil, el selector de persona de Planificació i Temps té una fila pròpia: el nom ja no queda tallat sota la
  fletxa.
- Al mòbil, obrir un diàleg o el menú ja no deixa una franja clara a la dreta: la vora de la barra de desplaçament pren
  el color de la pàgina sota el vel.

### Added

- **Guarda de documents:** `bun run check:docs` (i una prova dins `bun run test`) falla si un canvi fa desaparèixer o
  retalla de cop (≥ 40 % i ≥ 30 línies) un document de `docs/`, `product/`, les skills, `AGENTS.md` o `README.md`.
  Les skills de revisió i de publicació la fan passar abans de cada commit.
