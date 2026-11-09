## Question

La documentació de l'API (l'OpenAPI i una pàgina de consulta) és pública a whitespring.app, només per a persones amb sessió, o només dins el repositori?

## Done means

Decisió sobre on es publica i qui la pot veure, coherent amb la llicència pendent i amb no revelar dades d'una instal·lació.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-09)

## Blocked by

- [Generació de l'OpenAPI](./05-generacio-de-l-openapi.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-09).

- `/api/v1/openapi.json` i una pàgina de consulta `/api/docs` són **públiques a cada instal·lació**, sense sessió.
- Només descriuen el contracte (rutes, esquemes, errors, autenticació); mai dades, ni noms, ni configuració de la instal·lació. El `servers[0].url` és la `APP_URL` de la instal·lació.
- La pàgina es renderitza al servidor a partir de l'OpenAPI, sense CDN ni scripts externs (telemetria desactivada).
- Coherent amb la llicència pendent: descriure una API no la llicencia.
