# Changelog — v0.13.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-18).

## [0.13.0] — sense publicar

### Added

- Tauler de tasques per estat: al projecte i a Tasques, amb filtres, moure arrossegant o amb «Mou…», i un minimapa per desplaçar-lo ([brief](../features/task-board.md)).
- Servei i API del tauler (OR-1): `GET /api/v1/task-board` torna les set columnes per estat, cadascuna amb el seu comptador i fins a 200 targetes ordenades per prioritat, venciment i última actualització. Feta i Cancel·lada porten les dels últims 14 dies. Cada targeta porta la persona, el venciment i si està vençuda, el projecte, les hores contra l'estimació, les subtasques fetes del total i l'objectiu (si qui consulta el veu). Fa servir els mateixos permisos que la llista, i amb el filtre `mine` es veuen només les tasques pròpies.
