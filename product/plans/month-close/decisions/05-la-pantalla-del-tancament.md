## Question

On viu el tancament a la UI (Economia, una pàgina pròpia), com es revisa (avisos d'incomplet: sense tarifa, sessions per revisar, sessions no facturables), què veu qui no té permís financer i quins avisos hi ha. Cal prototip?

## Done means

Està decidit on és, com es revisa i qui ho veu, i si cal un prototip.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [Què entra al tancament](./02-que-entra-al-tancament.md)
- [Tancar i reobrir el període](./03-tancar-i-reobrir-el-periode.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **On:** pestanya «Tancament» a Economia. Es tria el mes i surt un tancament per client × societat × moneda, amb
  l'estat, l'import i el que impedeix tancar-lo. Només hi entra qui té permís financer, com a la resta d'Economia.
- **Sense permís financer:** una sessió bloquejada surt amb un candau i «Període tancat»; si s'intenta editar, diu el
  motiu i que ho demani a qui porta l'economia. Cap import.
- **Avisos:** el primer dia laborable del mes, a qui té permís financer, quants tancaments del mes anterior queden per
  tancar; a cada persona amb sessions «per revisar» que impedeixen un tancament; i, com ara, a qui pot aprovar quan un
  agent proposa tancar. Reobrir no avisa (queda a l'auditoria).
- **Sense prototip:** segueix l'estil d'Economia i del diàleg amb vista prèvia del servidor de «Mou a una altra àrea…».

