## Question

Com es lliguen diners i feina: una tasca que espera un cobrament, una fase acabada que deixa una fita «a punt per facturar», i què en veu qui no té la marca de comptabilitat.

## Done means

Està decidit el lligam entre fites de cobrament i tasques, amb la projecció que veu l'equip.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- [Què afegeix una plantilla de servei](./03-que-afegeix-una-plantilla-de-servei.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer
CONFIRMAT pel propietari (2026-12-11): **una tasca que espera un cobrament avisa i no bloqueja.** Per defecte (CONFIRMAT pel propietari (2026-12-11: «agafar les de per defecte»)):

- Una tasca pot esperar una fita de cobrament; l'equip veu «Cobrament pendent / rebut» sense imports ni factura; es pot
  començar igualment, i treure l'espera (qui té permís) queda a l'auditoria.
- Quan es tanca l'última tasca d'una fase lligada a un cobrament, la fita passa a «a punt per facturar» i avisa qui té
  la marca de comptabilitat. Res es factura sol (emetre continua sent `approval: 'accounting'`).
- La fita «en guanyar» queda «a punt per facturar» en crear el projecte.
- Sense marca de comptabilitat (o sense mòdul) el pla es veu com a percentatges i moments.
