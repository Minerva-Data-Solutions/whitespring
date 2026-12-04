# Changelog — v0.31.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **no publicada** (planificada).

## [Unreleased]

### Added

- **Avui nou:** Ara (temporitzador, bloc, reunió o suggerència, amb les hores del dia), Necessita atenció, el dia en una
  línia del temps amb conflictes, tasques per urgència, la meva llista, la setmana i, per a l'admin, l'equip avui
  ([brief](../features/today-cockpit.md)).
- **Replanificar des d'Avui:** arrossegar, teclat o diàleg per moure blocs, canviar-ne la durada, programar tasques,
  passar-les a demà o a un altre dia, moure el restant d'un bloc començat i desfer.
- **API:** `GET /today` ampliat, `GET /today/team`, `dryRun` als blocs i `POST /planned-blocks/{id}/remaining`.
