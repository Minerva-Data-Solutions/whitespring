# Changelog — v0.28.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **en construcció** (2026-12-03).

## [0.28.0] — sense publicar

### Added

- Actius i amortitzacions, només amb la marca de comptabilitat ([brief](../features/accounting-assets.md),
  [spec](../specs/accounting-assets.md)). El detall s'escriu a mesura que es construeix.
  - **Configuració:** sis categories d'actiu inicials editables (material o intangible, vida per defecte en mesos i rang
    opcional en anys) per a qualsevol persona o agent amb la marca; a cada societat, l'«Amortització» (primer mes per dies
    o sencer, i llindar per suggerir convertir una despesa en actiu), que només canvia un admin; sèrie d'inventari
    `A-{N:4}` per a cada societat, també per a les noves.
  - **Quadre:** càlcul lineal mensual al servidor, exacte al cèntim (acumulat objectiu arrodonit), amb inici a mig mes,
    revisions de vida i residual, actius que ja eren en ús i baixa a mig mes; vista prèvia sense desar
    (`POST /accounting/asset-preview`) amb avís de vida fora del rang de la categoria.
