## Question

Què compta com a «a punt per facturar» d'un mes? Projectes per hores: sessions facturables arrodonides a la tarifa vigent (com ara a l'economia). Preu tancat: res, l'import sencer en tancar el projecte, terminis manuals (percentatges o imports amb data) o fites amb import? Costos directes: cal una marca «repercutible» (amb o sense marge)? Quina és la unitat: client, client × societat emissora, projecte?

## Done means

Està decidit què entra al tancament per a cada tipus de projecte i de cost, i com s'agrupa.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [El tancament del mes en eines comparables](./01-el-tancament-del-mes-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **Projectes per hores:** les sessions tancades i facturables del mes (per la data local d'inici, com a l'economia),
  arrodonides a l'increment del projecte i valorades amb la tarifa vigent el dia de cada sessió. Sense tarifa, la línia
  queda **incompleta**, no a zero. Les sessions no facturables no hi entren (es mostren a part per revisar).
- **Preu tancat: import del mes a mà.** El tancament mostra l'import acordat (revisió vigent), el ja enviat en tancaments
  anteriors i el pendent; una persona amb permís financer posa quant es factura aquest mes i un motiu (pot ser 0 o
  res). Cap dada nova al projecte: ni terminis ni imports a les fites.
- **Costos directes: marca «repercutible».** Cada cost diu si es passa al client; els marcats entren al mes en què es
  van produir (`incurred_on`), pel seu import i sense recàrrec. Per defecte, no repercutible.
- **Agrupació: client × societat emissora × moneda × mes.** Un tancament és el que acabaria sent una factura a
  Akaunting. Els projectes sense client o sense societat queden visibles a part com a «sense client» / «sense societat»
  (INICIAL: el detall a la pantalla, tiquet 05).

