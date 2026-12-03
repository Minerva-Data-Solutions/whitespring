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
  - **Actius:** taules `assets` i `asset_revisions` (amb les columnes de baixa i d'origen des del principi); registrar un
    actiu nou o un que ja era en ús (amortització anterior fins a final d'un mes) amb el número d'inventari següent de la
    societat, consecutiu encara que se'n registrin dos alhora; fitxa amb el quadre calculat en llegir-la, l'estat
    (en amortització, amortitzat, donat de baixa, arxivat), l'acumulat i el valor net d'avui i la persona que el té;
    llista amb filtres, cursor i totals dels actius en ús per moneda; editar amb `version` (els camps fiscals no canvien
    en un actiu donat de baixa); arxivar un error amb motiu i restaurar-lo (`GET|POST /assets`, `GET|PATCH /assets/{id}`,
    `POST /assets/{id}/archive|restore`). Pestanya «Actius» a Comptabilitat, fitxa amb la vista prèvia del quadre mentre
    s'escriu i «Nou actiu» a la paleta d'ordres.
  - **Des d'una despesa:** `POST /expenses/{id}/assets` converteix una despesa registrada, activa, completa i sense
    projecte en 1–20 actius (adquirits el dia del document i enllaçats amb la despesa) en una transacció i amb
    `Idempotency-Key`; els actius d'una despesa mai sumen més que el seu cost, ni amb dues conversions alhora
    (`409 asset_cost_exceeds_expense` amb `available`). Fitxa de despesa amb «Actius» (enllaços, «Converteix en actiu» i
    l'avís quan supera el llindar de la societat) i el diàleg `ConvertToAssetsDialog` (cost repartit a parts iguals).

### Changed

- `Expense` porta `assets`, `capitalizedCost` i `assetSuggested`; la llista de despeses filtra per `capitalized`. Una
  despesa amb actius no s'imputa a un projecte ni s'arxiva (`409 expense_has_assets`) i el seu cost no baixa del que
  ja són actius (`409 asset_cost_exceeds_expense`); pujar el cost d'un actiu o restaurar-ne un d'arxivat també ha de
  cabre a la despesa.
- `GET /expenses/summary`: el `cost` de les categories, del total i de les atencions treu la part convertida en actius,
  que surt a `investments`; `depreciation` suma l'amortització dels actius de la societat als mesos del període per
  categoria d'actiu (amb `unknownCount`). «Per categoria» ho mostra («Inversions» i «Amortització del període»).
- `SearchPicker` també tria persones de l'equip (`/users`), filtrades al navegador.
