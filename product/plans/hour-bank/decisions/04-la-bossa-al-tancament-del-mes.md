## Question

Com entra la bossa al tancament del mes: la quota fixa com a línia, l'excés com a línia d'hores, el saldo que passa al mes següent; què queda congelat en tancar i què passa si es reobre un mes anterior amb el saldo ja arrossegat.

## Done means

Està decidit com la bossa es reflecteix al tancament i com s'encadena el saldo entre mesos.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [Bosses d'hores en eines comparables](./01-bosses-d-hores-en-eines-comparables.md)
- [Sobrants i excés](./03-sobrants-i-exces.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **Quota:** cada mes vigent hi entra sola una línia «quota de la bossa» amb la quota de les condicions d'aquell mes,
  encara que no s'hi hagi treballat.
- **Excés:** una línia d'hores amb el preu per hora del projecte (tiquet 03).
- **Ordre:** no es pot tancar un mes si el mes anterior de la bossa (dins la vigència) no és tancat, i no es pot
  reobrir un mes si el següent ja és tancat. Així el saldo mai canvia per sota d'un mes tancat.
- **Sense prorrateig:** la vigència va per mesos sencers; per ajustar el primer o l'últim mes es fan servir unes
  condicions pròpies per a aquell mes (tiquet 02).
- **Detall:** la línia de quota porta el resum d'hores (incloses, arrossegades, gastades, caducades i de més); al CSV
  de detall, cada sessió diu si va a la bossa o és de més.

