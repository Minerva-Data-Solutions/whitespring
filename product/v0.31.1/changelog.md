# Changelog — v0.31.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-07).

## [0.31.1] — 2026-12-07

### Added

- **Versió a Configuració:** al peu de Configuració, «Whitespring v0.31.1», igual per a tothom.
- **API:** `GET /settings` i `PATCH /settings` retornen `appVersion` (additiu), el `version` del `package.json` amb
  què s'ha construït la instal·lació. A partir d'ara es puja amb cada versió.
