# Changelog — v0.3.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **unreleased**.

## [Unreleased]

### Added

- Tarifes internes per períodes i costos directes (OR-2): `/api/v1/cost-rates` (llistar, crear, corregir, `impact`) amb restricció de BD contra solapaments i correcció retroactiva amb previsualització, motiu i auditoria; `/api/v1/projects/:id/direct-costs` en la moneda del projecte; pestanya Configuració → Tarifes i targeta de costos a la fitxa del projecte.
- Revisions de pressupost (OR-1): `POST/GET /api/v1/projects/:id/budget-revisions` amb motiu obligatori, `version` i `Idempotency-Key`; historial a la fitxa del projecte; el resum d'hores afegeix la desviació respecte del pressupost inicial (`initialDeviationSeconds`, `revisions`).

- [Economia i portal](../features/economia-i-portal.md): revisions de pressupost, tarifes per períodes, costos i resum econòmic; portal de client amb actualitzacions, lliurables versionats i comentaris; exportació portable i restauració en net.
