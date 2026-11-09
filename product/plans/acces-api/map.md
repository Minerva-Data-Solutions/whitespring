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
- Objectiu del propietari: aixecar i retirar agents interns fàcilment i, després, connectar-hi Codex i altres models perquè la gent treballi de manera autònoma.
- Pla, no fer: aquest mapa no produeix codi.

## Decisions so far

- [Cicle de vida dels tokens](./decisions/01-cicle-de-vida-dels-tokens.md) — 90 dies per defecte, màx. 365; sense caducitat només per a agents (admin); desactivar el propietari revoca tots els tokens; un token no gestiona tokens.
- [Abast dels tokens](./decisions/02-abast-dels-tokens.md) — `read` o `write`, mai més que el propietari; tokens, usuaris i configuració només amb sessió.
- [Encaix del plugin apiKey de Better Auth](./decisions/04-encaix-del-plugin-apikey-de-better-auth.md) — taula pròpia `api_tokens` (hash, prefix, abasts, caducitat, revocació sense esborrar); el plugin exposa massa superfície.
- [Comptes de servei per a agents](./decisions/03-comptes-de-servei-per-a-agents.md) — usuari de tipus `agent` només amb tokens, gestionat per l'admin, mateixa pertinença i auditoria; opera i pot ser responsable de tasques, però no imputa hores; permisos sensibles explícits.
- [Generació de l'OpenAPI](./decisions/05-generacio-de-l-openapi.md) — `zod-openapi` 6.0.2: un contracte Zod per endpoint que valida i documenta; `/api/v1/openapi.json`.
- [Publicació de la documentació](./decisions/06-publicacio-de-la-documentacio-de-l-api.md) — `/api/v1/openapi.json` i `/api/docs` públics a cada instal·lació, només contracte.

## Not yet specified

- Límits de peticions per token i com es comuniquen (capçaleres `RateLimit-*`).
- Política de versionat i obsolescència de `/api/v1` quan hi hagi `/api/v2`.

## Out of scope

- Servidor MCP — es pot construir després sobre la mateixa API i tokens.
- OAuth per a aplicacions de tercers, webhooks i esdeveniments sortints — fins que hi hagi una integració concreta que ho demani.
