# Changelog — v0.36.3

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (PR #24, desplegada el 2026-12-09).

## [0.36.3] — 2026-12-09

### Fixed

- **La campana d'avisos s'obre a l'iPhone i a Safari.** El panell depenia que el botó tingués el focus (el desplegable
  de DaisyUI), i Safari no el dona a un botó quan s'hi toca o s'hi clica: el número hi era, però no s'obria res.
  Ara el panell es mostra quan està obert i es tanca tocant fora, amb Esc (el focus torna a la campana) o si el focus en
  surt amb el teclat. A l'escriptori, després de clicar fora ja no calen dos clics per tornar-lo a obrir.
- Al mòbil, el panell és un full de l'amplada de la pantalla, sota la capçalera i per sobre de la barra de pestanyes.

### Added

- **Selector «Recents / No llegits primer»** a la campana de l'equip i del portal. Amb «No llegits primer», els avisos
  llegits queden a sota de «Ja llegits». La tria es recorda per persona en aquell navegador.
- **«Avisos» al menú «Més» del mòbil**, amb el nombre de no llegits: tanca el menú i obre el panell.
- **API:** `GET /api/v1/me/notifications` i `GET /api/v1/portal/notifications` accepten `order=recent|unread_first`
  (opcional; per defecte, `recent`, l'ordre d'abans). L'eina MCP corresponent l'obté del contracte.
