# Changelog — v0.6.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **unreleased** (en planificació).

## [Unreleased]

### Added

- Aprovació de versions i projectes acabats (OR-1): el client aprova o demana canvis (amb comentari, que va al fil del client) de la darrera versió publicada d'un lliurable, i pot canviar la resposta mentre la versió és publicada; historial només d'afegir (`version_decisions`, migració 0016, amb disparador que impedeix canvis); l'equip veu l'estat a cada versió i l'historial, i el responsable i qui ha publicat reben l'avís (`version_approved`, `version_changes_requested`). Els projectes acabats surten a «Projectes acabats» en només lectura (409 `project_closed`). API: `POST /api/v1/portal/deliverable-versions/{id}/decision`, `GET /api/v1/deliverables/{id}/decisions`.
- Sol·licituds del client (OR-2): el client obre dubtes, canvis o incidències en un projecte i hi conversa; l'equip les veu a la safata «Sol·licituds» i a la pestanya del projecte, parla en dos fils separats (amb el client / intern), en canvia l'estat (nova, en curs, resolta, descartada amb motiu; `version`) i en crea o enllaça tasques sense que l'estat canviï sol. També pot registrar-ne una en nom del client. El responsable rep l'avís de les noves i de les respostes (`client_request`, `client_request_reply`). Migració 0017 (`client_requests`, `client_request_tasks`). API i MCP: `/api/v1/requests…` i `/api/v1/portal/…/requests`.
- Pujades segures (OR-3): els fitxers d'un client només poden ser PDF, imatges, ofimàtica OOXML/ODF real i text `txt`/`md`/`csv` (cap ZIP genèric ni HTML com a text); ningú pot pujar Office amb macros; antivirus ClamAV **opcional** (`CLAMD_HOST`, perfil `antivirus` de Compose amb `clamav/clamav-debian:1.4.6_base`), fail-closed, que analitza totes les pujades abans de desar-les i audita els infectats; veredicte a `files.scan_status`; quota per compte de client (1 GB per defecte, valor general a Configuració i propi per client, `GET|PUT /api/v1/clients/{id}/file-quota`), 30 pujades per hora i usuari client, i comprovació d'espai lliure. Migració 0018. Integracions mostra l'estat de l'antivirus.
- Portal de client: resta en construcció ([mapa](../plans/portal-client/map.md), [spec](../specs/portal-client.md)).
