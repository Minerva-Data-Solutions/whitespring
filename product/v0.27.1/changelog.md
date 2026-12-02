# Changelog — v0.27.1

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, sense publicar** (2026-12-02).

## [0.27.1] — sense publicar

Ordre del propietari (xat, 2026-12-02): que un agent pugui llegir el llibre de rebudes i les retencions per MCP.

### Added

- **Exportacions de despeses com a eines:** `exportExpenseRegister` (llibre de factures rebudes) i
  `exportExpenseWithholdings` (retencions per trimestre o any) són eines MCP del grup `Accounting` i eines de
  l'assistent, i responen sempre les files en JSON, les mateixes que porta el CSV. Les instruccions del servidor MCP les
  anomenen al costat d'`expenseSummary`.

### Changed

- Generador d'eines (`server/mcp/tools.ts`): una ruta de fitxer amb esquema de resposta (que respon JSON amb
  `format=json`) és eina; l'eina hi afegeix `format=json` i `format` no forma part de la seva entrada. Les altres rutes de
  fitxer (CSV sense JSON, binaris i pujades) continuen fora.

### Notes

- Sense migracions, rutes noves ni variables noves; `/api/v1` no canvia (només el resum de les dues rutes).
- Proves: el corredor de rutes de les proves (`tests/route-runner.ts`) prefereix un segment fix a un paràmetre, com
  Nitro (`GET /expenses/register` no és `GET /expenses/{id}`).
