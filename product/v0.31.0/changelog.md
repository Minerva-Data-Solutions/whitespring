# Changelog — v0.31.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-07).

## [0.31.0] — 2026-12-07

### Added

- **Avui nou:** Ara (temporitzador, bloc, reunió o suggerència, amb les hores del dia), Necessita atenció, el dia en una
  línia del temps amb conflictes, tasques per urgència, la meva llista, la setmana i, per a l'admin, l'equip avui
  ([brief](../features/today-cockpit.md)).
- **Replanificar des d'Avui:** arrossegar, teclat o diàleg per moure blocs, canviar-ne la durada, programar tasques,
  passar-les a demà o a un altre dia, moure el restant d'un bloc començat i desfer.
- **API:** `GET /today` ampliat (additiu: `serverNow`, `now`, `next`, `hours`, `attention`, `timeline`, `conflicts`,
  `tasks`, `toSchedule`, `week`), `GET /today/team` (admin), `GET /planned-blocks/conflicts` (amb què xocaria un bloc,
  sense desar) i `POST /planned-blocks/{id}/remaining` (el restant d'un bloc començat, atòmic i idempotent). Les tres
  noves, també eines MCP i de l'assistent.
- `DELETE /planned-blocks/{id}?version=N` (additiu): esborra només si el bloc encara és aquesta versió (`409 stale` si
  algú l'ha canviat). Desfer des d'Avui el fa servir: mai esborra la feina d'una altra persona.
- **Dependències:** `@unovis/ts` i `@unovis/vue` 1.8.1 (Apache-2.0), només al client i carregades a part (com al PR #6).

### Changed

- L'Avui antic (xips, «Feina a prioritzar», agenda en llista, «Necessita una decisió», bloquejades) queda substituït:
  les vençudes són a Tasques d'avui, les decisions i les bloquejades a Necessita atenció, l'agenda a El dia.
