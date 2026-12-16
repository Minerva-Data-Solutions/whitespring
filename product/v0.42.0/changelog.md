# Changelog — v0.42.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-16).

## [0.42.0] — 2026-12-16

### Added

- **L'arbre de la feina:** a «Ara», un arbre en 3D que creix amb les hores registrades a l'empresa, en deu nivells
  (0 · 5 · 25 · 75 · 200 · 500 · 1.000 · 2.000 · 4.000 · 8.000 h), amb flors, fruits, arrels, pedres i fulles daurades
  als nivells alts. Cada 15 minuts d'avui hi surt una fulla verd llima, i la més nova creix mentre corre el
  temporitzador. Es gira arrossegant-lo o amb les fletxes. Les hores de l'àrea personal no hi compten, i només el veu la
  persona ([brief](../features/work-tree.md)).
- `GET /api/v1/me/tree` (també com a eina MCP) i el camp `tree` a `GET /api/v1/today`.
- Configuració › Temps › «Mostra l'arbre a Avui» (`showWorkTree` a `PATCH /me/preferences`).
- Migració `0061_work_tree`, només additiva (`user.show_work_tree`, per defecte `true`); cap variable nova.
