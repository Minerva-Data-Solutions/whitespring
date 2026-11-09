## Question

Com generem una especificació OpenAPI 3.1 fiable de `/api/v1` a partir dels esquemes Zod 4 que ja validen les peticions (Zod `toJSONSchema`, Nitro `experimental.openAPI`, `zod-openapi` o similars), incloent respostes, errors `data.code` i autenticació per Bearer, sense duplicar contractes a mà?

## Done means

Hi ha un asset que compara les opcions (versions, llicència, manteniment, encaix amb Nuxt 4.6/Nitro 2.13 i Zod 4.6), amb una recomanació i el patró de codi mínim per a un endpoint.

## Type

research

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Asset: [05-generacio-de-l-openapi](../assets/05-generacio-de-l-openapi.md) (consultat 2026-11-09).

INICIAL: **`zod-openapi` 6.0.2** (MIT, sense dependències, peer `zod ^4`, publicat el 31/08/2026; verificat al registre npm). Fa servir el `z.toJSONSchema` del mateix Zod que valida. Cada endpoint declara un **contracte** únic (mètode, ruta, cos, query, paràmetres, respostes, errors): el handler valida amb aquest contracte i l'OpenAPI 3.1 es construeix a partir d'ell. Es serveix a `/api/v1/openapi.json` (construït un cop i en memòria cau), amb una prova que cada ruta té contracte i una comprovació a CI contra una còpia desada. Els esquemes de resposta s'escriuen amb Zod.

Descartats: Nitro `experimental.openAPI` (només literals, no llegeix Zod), `@asteasolutions/zod-to-openapi` (motor propi, pot desviar-se de la validació) i `hono-openapi` (requereix Hono).

Forats que cal tancar a la implementació: els errors de validació de Zod tornen 400 sense `data.code` (cal un `validation_error` estable amb detall de camps), i `csvList` perd els valors permesos a l'esquema (cal reescriure'l perquè es pugui documentar).
