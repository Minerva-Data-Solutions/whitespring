# Changelog — v0.6.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **unreleased** (en planificació).

## [Unreleased]

### Added

- Aprovació de versions i projectes acabats (OR-1): el client aprova o demana canvis (amb comentari, que va al fil del client) de la darrera versió publicada d'un lliurable, i pot canviar la resposta mentre la versió és publicada; historial només d'afegir (`version_decisions`, migració 0016, amb disparador que impedeix canvis); l'equip veu l'estat a cada versió i l'historial, i el responsable i qui ha publicat reben l'avís (`version_approved`, `version_changes_requested`). Els projectes acabats surten a «Projectes acabats» en només lectura (409 `project_closed`). API: `POST /api/v1/portal/deliverable-versions/{id}/decision`, `GET /api/v1/deliverables/{id}/decisions`.
- Portal de client: resta en construcció ([mapa](../plans/portal-client/map.md), [spec](../specs/portal-client.md)).
