# Changelog — v0.44.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-23).

## [0.44.0] — 2026-12-23

### Added

- **Cinc espècies d'arbre:** Alzina, Bonsai, Avet, Pi pinyoner i Cirerer, a Configuració › Temps. Canviar d'espècie no
  canvia les hores ni el nivell.
- **Arbres a Tasques › Equip:** cada fila porta l'arbre i el nivell de la persona («Nivell 7 · Arbre gran»), mai les hores.
- **El bosc de l'equip:** un botó a Equip obre tots els arbres de costat, a la mateixa escala, de més a menys hores.
- **«Mostra el meu arbre a l'equip»** a Configuració › Temps: per defecte sí; amagat, l'equip no en veu ni el nivell.
- `GET /api/v1/team/trees` (també com a eina MCP), `tree` a cada fila de `GET /tasks/team`, `species` a `GET /me/tree`, i
  `treeSpecies` i `shareWorkTree` a `PATCH /me/preferences`.
- Migració `0062_tree_species`, només additiva (`user.tree_species`, `user.share_work_tree`); cap variable nova.

### Changed

- **Dibuix de l'arbre:** copes d'una sola forma suau, ombra i llum del sol, gespa arrodonida; les fulles d'avui són més
  rodones, d'un verd més suau i proporcionades a l'arbre. Continua sense biblioteques.
- **Avatars:** la inicial del nom i la del cognom, a tot arreu; els agents, en un quadrat a Equip i a Converses.
- **Landing:** l'arbre nou a la portada i a les captures d'Avui; les últimes versions, al dia.
