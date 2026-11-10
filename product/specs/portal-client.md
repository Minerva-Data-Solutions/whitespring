# Portal de client — spec

## Version & scope

**v0.6.0** · brief [features/portal-client.md](../features/portal-client.md) · mapa [portal-client](../plans/portal-client/map.md).

Dins: R1–R6 del brief. Fora: hores, informes i imports al portal; usuaris del client que conviden companys; exportació per al client i contacte de suport; xat general, CRM, signatura i factures.

## Decisions locked

Tiquets [01](../plans/portal-client/decisions/01-aprovacio-de-versions.md), [02](../plans/portal-client/decisions/02-sollicituds-del-client.md), [03](../plans/portal-client/decisions/03-pujades-del-client.md), [04](../plans/portal-client/decisions/04-seguretat-dels-fitxers-del-client.md) ([asset](../plans/portal-client/assets/04-seguretat-dels-fitxers-del-client.md)), [05](../plans/portal-client/decisions/05-avisos-del-portal.md), [06](../plans/portal-client/decisions/06-projectes-acabats-retencio-i-pujades-de-l-equip.md).

INICIAL fixades aquí:
- Totes les rutes del client viuen a `/api/v1/portal/*` i passen per `server/services/portal.ts` o per serveis nous del portal amb projeccions pròpies. La prova que impedeix fer servir serveis interns des del portal s'amplia als nous.
- Un projecte `completed` o `archived` respon `409 project_closed` a qualsevol escriptura del client.
- Comentaris de les sol·licituds: el model `comments` existent amb `resource_type = 'client_request'` i les audiències `internal` / `client`, amb el mateix disparador que prohibeix canviar d'audiència.
- Fitxers del client: la taula `files` existent amb `owner_type` nou (`client_document`, `client_request`) i metadades de revisió i d'antivirus en una taula pròpia; quota calculada sobre `files` per compte.
- ClamAV: client INSTREAM propi a `server/services/antivirus.ts` (`node:net`, sense dependència nova), activat per `CLAMD_HOST` / `CLAMD_PORT`, amb un temps d'espera; servei `clamav` al perfil `antivirus` de `compose.yaml` amb imatge LTS fixada.
- Avisos nous: tipus `version_approved` i `version_changes_requested` (dos tipus en lloc de `version_decision`, perquè el missatge i la preferència siguin clars; OR-1), `client_request`, `client_request_reply`, `client_files` (equip) i `request_reply`, `update_published`, `version_published` (client). Les preferències del client fan servir la mateixa taula que les de l'equip.

## User stories & flows

1. **Aprovar:** portal → projecte → lliurable → darrera versió publicada → «Aprova» o «Demana canvis» (amb comentari obligatori). L'estat es veu al portal i a la UI interna; l'historial, a l'equip.
2. **Sol·licitud:** portal → projecte → «Nova sol·licitud» (tipus, títol, descripció, adjunts) → conversa amb l'equip → l'equip canvia l'estat i crea tasques enllaçades → resolta o descartada (amb motiu).
3. **Documents:** portal → projecte → «Documents del client» → puja (llista estricta, quota, antivirus si n'hi ha) → pendent de revisió → l'equip el revisa, l'enllaça a tasques o l'arxiva.
4. **Avisos:** campaneta al portal i a dins; correus segons les preferències de cadascú.

## Architecture touchpoints

- `server/database/schema/portal.ts`: decisions de versió, sol·licituds, enllaç sol·licitud↔tasca, revisió de fitxers del client, quota per client (`client_accounts.file_quota_bytes`, valor general a `instance_settings`).
- `server/services/`: `approvals.ts`, `client-requests.ts`, `client-files.ts`, `antivirus.ts`; ampliació de `files.ts` (llista estricta, macros), `notifications.ts`, `client-mail.ts`, `portal.ts`.
- `server/contracts/routes.ts` i `responses.ts`: rutes i esquemes nous; MCP: les rutes internes noves apareixen com a eines (les del portal no, com ara).
- UI: pàgines del portal (lliurable, sol·licituds, documents, campaneta, preferències) i a dins (estat d'aprovació al lliurable, safata de sol·licituds, documents del client a la fitxa del projecte).

## API

Portal (client):
- `POST /portal/versions/{id}/decision` — `{ decision: 'approved' | 'changes_requested', comment? }`.
- `GET|POST /portal/projects/{id}/requests`, `GET /portal/requests/{id}`, `POST /portal/requests/{id}/replies`.
- `GET|POST /portal/projects/{id}/documents` (multipart), `POST /portal/documents/{id}/withdraw`, `GET /portal/documents/{id}/file`.
- `GET /portal/notifications`, `POST /portal/notifications/read`, `GET|PUT /portal/notification-preferences[/{kind}]`.

Internes (equip i agents):
- `GET /deliverables/{id}/decisions` (historial).
- `GET /requests` (safata, filtres d'estat, tipus i projecte), `GET /projects/{id}/requests`, `GET|PATCH /requests/{id}` (estat amb `version`), `POST /requests` (en nom del client), `POST /requests/{id}/comments` (audiència), `POST|DELETE /requests/{id}/tasks/{taskId}`.
- `GET /projects/{id}/client-documents`, `POST /client-documents/{id}/review`, `POST /client-documents/{id}/archive`, `POST|DELETE /client-documents/{id}/tasks/{taskId}`.
- `PATCH /clients/{id}` amb `fileQuotaBytes`, i `PATCH /settings` amb `clientFileQuotaBytes` (admin).

Errors nous: `project_closed`, `not_latest_version`, `comment_required`, `request_closed`, `quota_exceeded`, `scan_unavailable`, `file_infected`, `file_type_not_allowed` (ja existeix), `disk_full`.

## Schema

- `version_decisions` (id, version_id, decision, comment_id, decided_by, decided_at) — només afegir; l'estat vigent és el darrer.
- `client_requests` (id, project_id, kind, title, body, status, created_by, created_by_team, closed_reason, version, timestamps) + `client_request_tasks` (request_id, task_id).
- `client_documents` (file_id, project_id, request_id?, uploaded_by, review_status, reviewed_by/at, scan_status `clean|infected|not_scanned`, archived_at/by).
- Migració additiva; cap dada existent canvia.

## Behaviors

Per ordre de risc:
1. Un client només pot decidir, obrir, respondre, pujar i baixar en projectes que veu al portal; un id d'un altre client o d'un projecte no concedit respon 404, i un de tancat, 409.
2. Cap resposta del portal conté tasques enllaçades, comentaris interns, hores, imports, noms de l'equip que no han parlat al client ni ids interns que no calguin.
3. Antivirus activat i `clamd` sense resposta → la pujada es rebutja (`scan_unavailable`) i no queda cap resta a disc; fitxer infectat → 400 `file_infected`, auditat, sense restes.
4. La quota per compte no es pot superar, tampoc amb pujades concurrents; el límit de ritme i l'espai lliure es comproven abans d'escriure.
5. Una decisió nova sobre una versió en substitueix l'estat però no l'historial; sobre una versió retirada o que no és la darrera publicada → 409.
6. Les transicions d'estat d'una sol·licitud les fa només l'equip, amb `version` (409 `stale`); descartar demana motiu; una sol·licitud tancada no admet respostes del client.
7. Els avisos només arriben a qui pot veure el recurs i mai porten contingut; les tandes de fitxers es fusionen; les preferències del client es respecten al correu, i la safata els mostra sempre.
8. Tot el que fa el client queda a `audit_events` amb la seva identitat; els agents ho veuen i ho gestionen per l'API interna, però no poden decidir en nom del client.

## Build tickets

### OR-1 — Aprovació de versions i projectes acabats

- **Scope:** `version_decisions`, decisió al portal (darrera versió publicada, comentari obligatori per demanar canvis, reversible), estat i historial a dins, guarda `project_closed` per a les escriptures del client i secció «Acabats» al portal, avís `version_decision` a l'equip.
- **Done means:** un client aprova o demana canvis d'una versió i l'equip ho veu i en rep l'avís; en un projecte acabat, el portal és de només lectura.

### OR-2 — Sol·licituds del client

- **Scope:** `client_requests`, conversa amb audiències, estats amb `version`, tasques enllaçades, sol·licitud creada per l'equip, safata interna i llista per projecte, pàgines del portal, avisos `client_request` i `client_request_reply`.
- **Done means:** un client obre una sol·licitud i hi conversa; l'equip la porta fins a resolta o descartada i en crea tasques enllaçades, sense que el client vegi res intern.

### OR-3 — Pujades segures i antivirus opcional

- **Scope:** llista estricta per al client, macros fora per a tothom, `antivirus.ts` (INSTREAM, fail-closed, temps d'espera), perfil `antivirus` a Compose i docs, quota per compte (general i per client), límit de ritme de pujades del portal, comprovació d'espai lliure, auditoria del veredicte.
- **Done means:** amb ClamAV activat, un fitxer EICAR es rebutja i un de net entra; amb `clamd` aturat, la pujada es rebutja; sense ClamAV tot funciona i l'equip veu «no analitzat».

### OR-4 — Documents del client

- **Scope:** `client_documents` al projecte i adjunts de sol·licituds (portal), revisió, enllaç a tasques, arxivat per l'equip i retirada pel client, documents del client a la fitxa interna del projecte, avís agrupat `client_files`.
- **Done means:** un client puja documents a un projecte i a una sol·licitud; l'equip els revisa, els enllaça a tasques o els arxiva, i el client veu l'estat de revisió.

### OR-5 — Avisos del client

- **Scope:** campaneta al portal, preferències per tipus al portal, correu de resposta de l'equip, preferències també per als correus de publicació de la v0.5.0.
- **Done means:** un client rep a la campaneta i per correu una resposta de l'equip, i en desactivar aquell tipus de correu deixa de rebre'l però el continua veient a la campaneta.

### OR-6 — Accessibilitat de les vistes noves

- **Scope:** ampliar `e2e/` amb les vistes noves del portal i de dins (aprovació, sol·licitud, documents, campaneta, preferències) a tota la matriu, i un recorregut amb teclat del client (aprovar, obrir sol·licitud, pujar).
- **Done means:** la matriu A19 continua a zero violacions amb les vistes noves i el recorregut del client passa amb teclat a escriptori i 375 px.

### OR-7 — Docs i verificació

- **Done means:** `docs/` (permisos del portal, desplegament amb el perfil `antivirus`), `docs/verification.md`, decisions i changelog al dia; criteris A12–A15 revisats amb l'evidència nova.
