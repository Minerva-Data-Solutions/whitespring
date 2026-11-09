# Accés per API i agents

## Destination

Brief + spec slim de la **v0.2.0 `acces-api`**, sense decisions obertes, llestos per a fire-in-the-hole: tokens personals, comptes de servei per a agents i una especificació OpenAPI de `/api/v1`, de manera que tot el que fa la UI es pugui fer sense navegador (C17).

## Notes

- Origen: decisió C17 (integrabilitat obligatòria) i els forats escrits a [AGENTS.md](../../../AGENTS.md#integrabilitat-api-i-agents-must).
- Versió: **v0.2.0** (CONFIRMAT, 2026-11-09). Economia i portal passen a v0.3.0.
- Identitats: **persones i agents** (CONFIRMAT): tokens personals que actuen com la persona i comptes de servei amb identitat pròpia.
- Abast: **REST + OpenAPI**; MCP queda fora d'aquesta versió (CONFIRMAT).
- Forge: Gitea `minerva` + GitHub `origin` (privats). Tiquets locals; sincronització amb la forja quan es demani.
- INICIAL sense tiquet: les peticions amb `Authorization: Bearer` no porten cookies i queden fora del CSRF; el token es mostra un sol cop i es desa com a hash; cada petició amb token queda atribuïda a l'actor del token a `audit_events`.
- Pla, no fer: aquest mapa no produeix codi.

## Decisions so far

- [Encaix del plugin apiKey de Better Auth](./decisions/04-encaix-del-plugin-apikey-de-better-auth.md) — taula pròpia `api_tokens` (hash, prefix, abasts, caducitat, revocació sense esborrar); el plugin exposa massa superfície.
- [Generació de l'OpenAPI](./decisions/05-generacio-de-l-openapi.md) — `zod-openapi` 6.0.2: un contracte Zod per endpoint que valida i documenta; `/api/v1/openapi.json`.

## Not yet specified

- Pantalles per gestionar tokens i comptes de servei (Configuració → API) — es concreten quan es tanquin 01–03.
- Límits de peticions per token i com es comuniquen (capçaleres `RateLimit-*`).
- Política de versionat i obsolescència de `/api/v1` quan hi hagi `/api/v2`.
- Format estable dels errors de validació (`validation_error` amb camps).

## Out of scope

- Servidor MCP — es pot construir després sobre la mateixa API i tokens.
- OAuth per a aplicacions de tercers, webhooks i esdeveniments sortints — fins que hi hagi una integració concreta que ho demani.
