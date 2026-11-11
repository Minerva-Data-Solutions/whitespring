# Changelog — v0.8.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-11).

## [0.8.1] — 2026-11-11

### Changed

- Aspecte neobrutalista calmat amb la paleta de Minerva: vores de tinta de 2 px, ombres dures, botons que s'enfonsen en prémer-los, insígnies i blocs amb tons pastel, files de taula amb línia discontínua, ocupació del calendari ratllada i focus corall de 3 px. Mode fosc amb vores clares. Proposta i captures a `product/design/neobrutalisme/`.
- Navegació: menú lateral en tres grups amb icones; al mòbil, barra inferior amb Avui, Tasques, Planificació, Temps i «Més».
- Avui: bloc «Ara» (què fas o què toca), «Planificat per avui», «Després», «Necessita una decisió», venciments i tasques bloquejades.
- Temporitzador i campana redissenyats; botó de cerca amb text visible i drecera `⌘K`.

### Fixed

- El color primari per defecte de la base de dades era `#2563eb` en lloc de `#4d5575` (migració 0024; només canvia instal·lacions que mantenien el blau antic).

### Notes

- Sense canvis d'API. Una migració no destructiva (0024).
- `bun run test` 283/283, `bun run test:e2e` 221/221 (A19 sense violacions), tipus nets.
