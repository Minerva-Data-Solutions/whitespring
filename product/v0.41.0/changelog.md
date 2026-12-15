# Changelog — v0.41.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-12-15).

## [0.41.0] — 2026-12-15

### Added

- **Nòmines:** a Comptabilitat › Personal i socis, els empleats de cada societat (NIA, document, CASS, IBAN, dates i,
  si cal, la persona de l'equip) i les seves nòmines: mes, tipus, brut, CASS del treballador i de l'empresa (6,5 % i
  15,5 % per defecte, editables), retenció d'IRPF i altres deduccions. El servidor en calcula el net i el cost per a
  l'empresa mentre s'escriu i comprova que quadren. Una nòmina pagada treu el net del compte triat
  ([brief](../features/payroll-dividends.md)).
- **Dividends:** els socis (amb la participació, si es vol) i el que se'ls paga: brut, retenció opcional i net, des
  d'un compte o una targeta. Mai és despesa ni resultat ni IGI.
- **Inici de comptabilitat:** el cost de les nòmines (brut + CASS de l'empresa) suma a les despeses del mes, amb una
  línia «Personal (nòmines)» a «Despeses per categoria»; a «Cobrat i pagat», el net pagat. Els dividends del període
  es diuen a part.
- Configuració › Nòmines: els percentatges de la CASS que proposa una nòmina nova.
- Els moviments d'un compte mostren «Nòmina pagada» i «Dividend pagat»; el resum de despeses té un bloc de personal.
- API `/api/v1` (empleats, socis, nòmines, dividends, càlculs i percentatges) i les eines MCP corresponents;
  l'assistent les troba amb «nòmina», «sou», «empleat», «CASS», «IRPF», «dividend» o «soci».
