# Changelog — v0.26.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-02).

## [0.26.0] — 2026-12-02

### Added

- Comptabilitat, només amb la marca de comptabilitat (admins per defecte; comptable = membre amb la marca; agents un
  per un): dades fiscals, logotip i comptes bancaris de la societat, dades fiscals del client, impostos, motius de
  «sense impost», sèries de numeració i catàleg; factures amb línies, descomptes i impostos calculats pel servidor,
  número consecutiu en emetre, PDF amb Typst desat amb el seu hash, rectificatives, cobraments parcials i estat de
  cobrament derivat amb avís de venciment; pressupostos amb revisions, acceptar-los guanyant el projecte plantejat i pla
  de facturació per fites; enviament per correu amb el PDF adjunt o per enllaç signat que caduca; l'esborrany de
  factura des del tancament del mes; per API, MCP (grup `Accounting`) i l'assistent, amb propostes `accounting` per al
  que surt fora, «Proposa línies» i un enllaç de pujada d'un sol ús per al document de la proposta
  ([brief](../features/accounting-invoicing.md), [spec](../specs/accounting-invoicing.md)).
- Imatge Docker amb el CLI de Typst 0.15.1 fixat i comprovat; variables `TYPST_BIN`, `PDF_ASSETS_DIR`, `PDF_TIMEOUT_MS`.

### Changed

- El tancament del mes, amb una factura emesa viva, ja no es pot reobrir ni desfer «enviat»; emetre-la el marca enviat
  amb el número.
