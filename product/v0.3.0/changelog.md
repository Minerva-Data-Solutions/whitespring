# Changelog — v0.3.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-09).

## [0.3.0] — 2026-11-09

### Added

- Exportació portable (OR-9): `GET /api/v1/exports/data.json` amb tot el que l'actor veu, documentada i amb referències a fitxers (camí al volum i SHA-256); enllaç a Configuració → Calendari → Descàrregues.
- Comentaris sobre lliurables (OR-8): fils «equip» i «client» separats, només d'afegir (disparador de BD), Markdown sanititzat al portal; `/api/v1/deliverables/:id/comments` i `/api/v1/portal/deliverables/:id/comments`.
- Lliurables, versions i fitxers (OR-7): pujada multipart amb validació per contingut i límit de 50 MB, emmagatzematge privat a `FILES_DIR` amb clau generada i SHA-256, versions esborrany → publicada → retirada (auditades), descàrrega interna (`/api/v1/files/:id`) i del portal (`/api/v1/portal/deliverable-versions/:id/file`) sempre com a adjunt; pestanya Lliurables i secció al portal.
- Actualitzacions per al client (OR-6): esborrany → publicada → retirada amb autor, data i auditoria (`/api/v1/projects/:id/updates`, `/api/v1/updates/:id/publish|withdraw`), Markdown renderitzat i sanititzat al servidor; pestanya Actualitzacions al projecte i secció al portal (`GET /api/v1/portal/projects/:id/updates`).
- Portal: projectes i seguiment (OR-5): activació per projecte, objectiu i estat per al client amb esborrany i publicació explícita, fites compartides (`/api/v1/projects/:id/portal`, `/portal/publish`, `/milestones/:mid/sharing`); `GET /api/v1/portal/projects` i `/portal/projects/:id` amb projeccions explícites; pàgines del portal amb la llista i el seguiment.
- Accés de client (OR-4): rol `client`, invitacions de client amb abast fix (tot el compte o projectes), concessions revocables (`/api/v1/clients/:id/access`), targeta «Accés al portal» a la fitxa del client i portal mínim a `/portal` (`GET /api/v1/portal/me`). Cada contracte declara `audience`.
- Resum econòmic (OR-3): `GET /api/v1/projects/:id/finance-summary` i `GET /api/v1/finance/summary` amb cost de treball i directe, marge estimat, tarifa efectiva, hores amb tarifa general i cost incomplet amb motius; pestanya Economia al projecte i pàgina «Resum econòmic» a la navegació, només amb permís d'imports.
- Tarifes internes per períodes i costos directes (OR-2): `/api/v1/cost-rates` (llistar, crear, corregir, `impact`) amb restricció de BD contra solapaments i correcció retroactiva amb previsualització, motiu i auditoria; `/api/v1/projects/:id/direct-costs` en la moneda del projecte; pestanya Configuració → Tarifes i targeta de costos a la fitxa del projecte.
- Revisions de pressupost (OR-1): `POST/GET /api/v1/projects/:id/budget-revisions` amb motiu obligatori, `version` i `Idempotency-Key`; historial a la fitxa del projecte; el resum d'hores afegeix la desviació respecte del pressupost inicial (`initialDeviationSeconds`, `revisions`).


### Fixed

- Sessió caducada o accés revocat: la UI torna a l'inici de sessió en lloc de quedar-se amb errors.
- Pàgina d'error pròpia en català; el portal ara mostra avisos d'error.
- Tots els codis d'error tenen missatge en català (comprovat per prova).

### Verified

- Restauració de BD + volum de fitxers en una instal·lació neta amb dades de la v0.3.0: 18 vistes idèntiques (A18, P22). Criteris A01–A20 a [verification.md](../../docs/verification.md); A19 continua parcial (sense auditoria d'accessibilitat automatitzada).

### Notes

- Migracions noves `0004`–`0009`, totes additives (taules i columnes noves; `0009` afegeix un disparador que fa els comentaris només d'afegir).
- Dependència nova: `markdown-it` 15.0.3 (MIT).
- Al registre de git, el segon commit etiquetat «or-5» conté l'OR-6 (actualitzacions).
