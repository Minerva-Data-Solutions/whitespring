# Changelog — v0.6.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-10).

## [0.6.0] — 2026-11-10

### Added

- Aprovació de versions i projectes acabats (OR-1): el client aprova o demana canvis (amb comentari, que va al fil del client) de la darrera versió publicada d'un lliurable, i pot canviar la resposta mentre la versió és publicada; historial només d'afegir (`version_decisions`, migració 0016, amb disparador que impedeix canvis); l'equip veu l'estat a cada versió i l'historial, i el responsable i qui ha publicat reben l'avís (`version_approved`, `version_changes_requested`). Els projectes acabats surten a «Projectes acabats» en només lectura (409 `project_closed`). API: `POST /api/v1/portal/deliverable-versions/{id}/decision`, `GET /api/v1/deliverables/{id}/decisions`.
- Sol·licituds del client (OR-2): el client obre dubtes, canvis o incidències en un projecte i hi conversa; l'equip les veu a la safata «Sol·licituds» i a la pestanya del projecte, parla en dos fils separats (amb el client / intern), en canvia l'estat (nova, en curs, resolta, descartada amb motiu; `version`) i en crea o enllaça tasques sense que l'estat canviï sol. També pot registrar-ne una en nom del client. El responsable rep l'avís de les noves i de les respostes (`client_request`, `client_request_reply`). Migració 0017 (`client_requests`, `client_request_tasks`). API i MCP: `/api/v1/requests…` i `/api/v1/portal/…/requests`.
- Pujades segures (OR-3): els fitxers d'un client només poden ser PDF, imatges, ofimàtica OOXML/ODF real i text `txt`/`md`/`csv` (cap ZIP genèric ni HTML com a text); ningú pot pujar Office amb macros; antivirus ClamAV **opcional** (`CLAMD_HOST`, perfil `antivirus` de Compose amb `clamav/clamav-debian:1.4.6_base`), fail-closed, que analitza totes les pujades abans de desar-les i audita els infectats; veredicte a `files.scan_status`; quota per compte de client (1 GB per defecte, valor general a Configuració i propi per client, `GET|PUT /api/v1/clients/{id}/file-quota`), 30 pujades per hora i usuari client, i comprovació d'espai lliure. Migració 0018. Integracions mostra l'estat de l'antivirus.
- Documents del client (OR-4): el client puja fitxers a «Documents del client» de cada projecte o els adjunta a una sol·licitud oberta, en streaming i amb la política estricta, l'antivirus si n'hi ha, la quota del compte i el límit de ritme; tothom del compte els veu i el que els ha pujat els pot retirar (s'arxiven). L'equip els veu a la pestanya «Documents del client», amb l'estat de revisió i el veredicte de l'antivirus; els marca com a revisats, els enllaça a tasques o els arxiva. El responsable rep un sol avís per tanda (`client_files`). Migració 0019 (`client_documents`, `client_document_tasks`). API i MCP: `/api/v1/projects/{id}/client-documents`, `/api/v1/client-documents/…` i `/api/v1/portal/…/documents`.
- Avisos del client (OR-5): campaneta al portal i pàgina «Avisos» amb el correu desactivable per tipus (actualitzacions publicades, versions noves, respostes de l'equip); el correu de resposta de l'equip arriba a qui va obrir la sol·licitud i als usuaris client que hi han respost (també en resoldre o descartar amb missatge); els correus de publicació de la v0.5.0 ara respecten aquestes preferències. Cada públic només veu i configura els seus tipus. API: `/api/v1/portal/notifications…`, `/api/v1/portal/notification-preferences…`.

### Fixed

- Els tipus d'avís nous de l'equip de la v0.6.0 (versió aprovada, canvis demanats, sol·licitud, resposta, fitxers) no es podien desactivar per correu: la ruta només acceptava els quatre tipus de la v0.5.0.
- Accessibilitat de les vistes noves (OR-6): la matriu A19 inclou ara 39 vistes (afegides la safata i la fitxa de sol·licitud, les pestanyes «Sol·licituds» i «Documents del client», el projecte del portal amb el formulari de petició de canvis i de sol·licitud nova, la fitxa de sol·licitud del portal, els avisos i la campaneta del portal) × escriptori/375 px × clar/fosc, sense cap violació; nou recorregut amb teclat del client (aprovar, obrir una sol·licitud, adjuntar un fitxer) a escriptori i 375 px. La base de dades e2e porta una sol·licitud i documents del client, i el recorregut de l'admin espera que el layout estigui muntat (abans fallava de tant en tant).

### Security

- Els fitxers dels clients passen per una llista estricta, cap fitxer d'Office amb macros entra (tampoc de l'equip) i, amb l'antivirus activat, res sense analitzar queda desat (fail-closed).
- Quota per compte de client i límit de pujades per hora; tot es comprova abans de llegir el cos.
- El portal continua sent projeccions explícites: el fil intern, les tasques enllaçades, la revisió i el veredicte de l'antivirus no hi surten mai.

### Docs

- Docs i verificació (OR-7): criteris A12–A15 revisats amb l'evidència nova, permisos del portal, decisions d'implementació, guia d'actualització a la v0.6.0 i perfil `antivirus` a `docs/deployment.md`.

### Migrations

- 0016 decisions de versió · 0017 sol·licituds · 0018 seguretat de pujades (quotes, `scan_status`) · 0019 documents del client. Totes additives.

### Notes

- Dependències noves: cap al bundle. ClamAV és opcional i va en un contenidor separat (`clamav/clamav-debian:1.4.6_base`, GPL-2.0, fora del bundle).
- Obrir el portal al client pilot continua sent decisió del propietari; aquesta versió no l'obre.
- L'antivirus demana 3–4 GiB de RAM; sense `CLAMD_HOST` tot funciona i els fitxers es marquen «no analitzat».
