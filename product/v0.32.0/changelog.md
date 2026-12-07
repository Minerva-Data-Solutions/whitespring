# Changelog — v0.32.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-07): el servidor; l'app es distribueix des de `whitespring-mac`.

## [0.32.0] — 2026-12-07

### Added

- **App d'escriptori per al Mac** ([brief](../features/desktop-app.md), repositori `whitespring-mac` 0.1.0):
  temporitzador a la barra de menús, «Comença la suggerida», «Canvia de tasca», una drecera global per apuntar a la
  llista ràpida i «Obre Whitespring». Entra amb OAuth o amb un token personal; uns 1 MB i 19 MB de memòria.
- **Servidor:** cada instal·lació serveix el client oficial de l'app per a l'inici de sessió OAuth (esquema privat,
  `/api/v1` com a recurs) i la pantalla de consentiment el reconeix.
- **Configuració → Accés per API i landing:** «App de Mac», amb l'enllaç de baixada si `NUXT_PUBLIC_DESKTOP_APP_URL`
  hi és.

### Pending

- Signatura amb Developer ID, notarització i actualitzacions amb Sparkle: quan hi hagi el compte d'Apple.
