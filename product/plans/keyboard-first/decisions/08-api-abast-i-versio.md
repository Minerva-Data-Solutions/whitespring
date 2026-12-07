# API, abast i versió

## Question

Què cal a l'API perquè els agents puguin fer el mateix (canvis en bloc), què queda fora d'aquesta versió (moure de projecte, comentaris, subtasques), si cal prototip i quina versió és?

## Done means

Se sap quines rutes noves hi ha, què és FUTUR i amb quina versió surt.

## Type

grilling

## Status

closed

## Claimed by

Claude

## Blocked by

- [Llistes, selecció i accions en bloc](./04-llistes-seleccio-i-accions-en-bloc.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (xat, 2026-12-07: «Tot per defecte», les propostes per defecte de les 22 preguntes).

- **Versió** (P1): **v0.33.0**, després de l'app de Mac (v0.32.0).
- **API** (P20): una ruta nova de canvis en bloc perquè els agents i l'MCP facin el mateix que la selecció: una llista de
  tasques, cadascuna amb la seva `version`, i un sol canvi (estat, persona, venciment o prioritat). Respon per tasca
  (aplicada o `stale`/`forbidden`/`not_found`), accepta `Idempotency-Key` i passa pels mateixos serveis i permisos.
  Desfer en bloc és la mateixa ruta amb els valors d'abans.
- **FUTUR** (P21), al backlog: moure una tasca a un altre projecte, comentaris de tasca, la UI de subtasques, la
  sintaxi en línia en crear i les dreceres personalitzables.
- **Prototip** (P22): no; el jutge d'UI revisa durant la construcció.
