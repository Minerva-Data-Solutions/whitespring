# Changelog — v0.5.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-10).

## [0.5.1] — 2026-11-10

### Fixed

- Contrast del text sobre el color de marca (A19): el text dels botons i insígnies primaris es tria clar o fosc segons el color configurat a Configuració → General, sempre el de més contrast. Amb una marca taronja com `#e16c50`, el text clar donava 2,99:1; ara el fosc dona 5,39:1. El dia d'avui a Planificació es marca amb un subratllat i `aria-current`, no només amb el color.

### Notes

- Sense migracions ni canvis d'API.
- La suite e2e fa servir ara una marca taronja, de manera que la matriu A19 també comprova un color de marca real (125/125); `tests/contrast.test.ts` cobreix la tria del color del text.
