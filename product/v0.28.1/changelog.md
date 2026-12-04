# Changelog — v0.28.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-04).

## [0.28.1] — 2026-12-04

### Added

- **Adreça de la instal·lació i web del producte:** `LANDING=off` fa que `/` obri l'app; `LANDING_HOSTS` llista altres
  noms del servidor que ensenyen la landing de Whitespring i redirigeixen la resta de camins a `APP_URL` (301; 308 per a
  les escriptures), de manera que els enllaços ja enviats continuen funcionant.

### Changed

- **Landing nova:** què és i per a qui, captures reals de l'app (Avui, planificació, portal del client i projectes,
  amb dades de mostra), funcions en tres grups, agents i API amb els límits d'aprovació, i com s'instal·la. Al web del
  producte no hi ha «Entra» ni res a instal·lar. Revisada pel nasty judge fins a UI 9 i UX 9.
- Les captures són WebP a les amplades que es mostren (abans, PNG de la v0.1.0).

### Notes

- Sense migracions. Instal·lació de Minerva: `APP_URL=https://whitespring.minerva-ds.com`, `LANDING=off`,
  `LANDING_HOSTS=whitespring.app` (vegeu `docs/deployment.md` → *Moving to a new address*).
