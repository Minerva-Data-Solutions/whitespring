# Changelog — v0.12.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-18).

## [0.12.0] — sense publicar

### Added

- Editor de blocs: descripcions de tasques i projectes tipus Notion, fitxa de tasca amb URL i «Demana a un agent» amb suggeriments revisables ([brief](../features/block-editor.md)).
- Format de les descripcions (OR-1): les descripcions de tasques i projectes porten `descriptionFormat`. Les d'abans de la v0.12.0 es queden `plain` i es veuen exactament igual que abans. El que s'escriu a partir d'ara és `markdown` (CommonMark + GFM), on un salt de línia simple ja no és un salt visible. La fitxa d'una tasca i la d'un projecte tornen `descriptionHtml`. Les llistes de tasques (`- [ ]`, `- [x]`) es mostren com a caselles desactivades a tot arreu. Migració 0035, no destructiva.
- Fitxa de tasca (OR-2): el títol d'una tasca obre un panell al costat (pantalla completa al mòbil) amb una adreça pròpia (`?task=`). Des d'aquí s'editen el títol, l'estat, la prioritat, la persona responsable, l'estimació, el venciment, la fita, l'objectiu i la descripció. També s'hi veuen les subtasques, les hores registrades contra l'estimació i els propers blocs, i hi ha els botons del temporitzador i de planificar. S'obre des de Tasques, el projecte (llista i tauler), Avui, Planificació, la paleta i l'avís de tasca assignada. Esc i el botó enrere la tanquen i el focus torna on era. `GET /api/v1/tasks/{id}` porta `subtasks`, `loggedMinutes` i `upcomingBlocks`.
