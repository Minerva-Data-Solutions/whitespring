## Question

Com es registren els actius amb la seva amortització i les nòmines?

## Done means

Actius i nòmines tenen un model que no depèn de la llei de cap país i queda clar què alimenten.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (xat, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Respostes del propietari (xat, 2026-12-01), preguntes 29–30.

- **Actius** (CONFIRMAT, «molt flexible perquè es pugui adaptar a la llei de qualsevol país»): fitxa amb nom,
  categoria, data d'adquisició, cost, valor residual, vida útil, data d'inici i despesa d'origen opcional. Quadre
  d'amortització **lineal i informatiu**, calculat pel servidor. Les categories són configurables (nom, anys mínims i
  màxims): cap taula legal al codi. Baixa amb data.
- **Nòmines** (CONFIRMAT: només registrar): per persona i mes, brut, cost social de l'empresa, net, cost total, data
  de pagament, compte i el PDF de la gestoria. La persona pot ser un usuari o algú de fora. Whitespring no calcula
  nòmines.
- **Tarifes de cost** (CONFIRMAT que les alimenten; forma INICIAL): a partir d'una nòmina, el servidor proposa una
  tarifa de cost per hora (cost total del mes ÷ hores de jornada del mes) i la persona la confirma, que crea una
  tarifa nova des d'una data. Mai en silenci: canviar una tarifa no recalcula l'històric.
- **Permís propi** per a nòmines ([permisos](./14-permisos-de-comptabilitat.md)).
