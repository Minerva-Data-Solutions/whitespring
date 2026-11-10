## Question

Com funciona un projecte de «serveis» que el client paga per hores, sense límit d'hores ni pressupost: com es valora l'hora, com s'arrodoneix, com afecta el resum econòmic i què en veu el client?

## Done means

Model de preu, arrodoniment i efecte a l'economia confirmats.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- Nou tipus de contracte `hourly` (al costat de `fixed_price`). Sense import acordat ni pressupost d'hores obligatoris.
- **Un preu per hora per projecte** (net, en la moneda del projecte), amb períodes de vigència com les tarifes: canviar-lo no recalcula el passat en silenci (mateixa política que el tiquet 06 del primer llançament).
- **Arrodoniment configurable per projecte**: al minut, 6, 15 o 30 minuts, a l'alça per sessió.
- Import meritat = suma de sessions tancades i facturables (`billable`) arrodonides × preu vigent el dia d'inici de cada sessió. El resum econòmic mostra meritat, cost i marge; sense preu → «sense preu», mai 0.

INICIAL:
- Només amb permís «Imports». Whitespring no factura: és la xifra per portar a Akaunting.
- El portal no mostra hores ni imports (invariant: hores detallades i imports mai al portal). Exposar-los al client seria una decisió del propietari a part.
