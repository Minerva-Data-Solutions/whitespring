## Question

Com s'autentica un client MCP remot: amb els mateixos tokens `ws_…` en `Authorization: Bearer` o amb el flux OAuth 2.1 que descriu l'especificació MCP per a servidors remots? Què exigeixen Codex i els clients habituals avui?

## Done means

Asset amb el que demana l'especificació vigent i els clients principals, i recomanació que reutilitzi `api_tokens` si és viable.

## Type

research

## Status

closed

## Claimed by

Claude (agent de recerca, 2026-11-09)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Asset: [02-autenticacio-dels-clients-mcp](../assets/02-autenticacio-dels-clients-mcp.md) (consultat 2026-11-09; especificació MCP 2026-07-28 i 2025-11-25).

INICIAL: **tokens `ws_…` en `Authorization: Bearer` per a `/mcp` ara; OAuth 2.1 queda FUTUR sobre la mateixa taula `api_tokens`.** Per a HTTP, l'especificació fa l'autorització OPTIONAL i el flux OAuth un SHOULD. Els MUST que apliquen igualment (Bearer a cada petició i mai a la URL, 401 amb token invàlid o caducat, cap token de tercers acceptat ni reenviat) ja els compleixen els tokens actuals. Codex, Claude Code, Cursor i VS Code accepten un Bearer estàtic llegit de l'entorn. claude.ai i Claude Desktop només ho admeten amb la beta de capçaleres; si no, cal OAuth, i aquest és el motiu per fer-lo més endavant.

Regles per a la implementació:
- `/mcp` només admet Bearer (cap cookie) i resol l'actor amb el mateix `actorFromBearer` a cada petició; agents i persones igual.
- 401 sense credencial: `WWW-Authenticate: Bearer realm="whitespring"`; amb token invàlid, `error="invalid_token"` afegit.
- Cap `resource_metadata` ni `/.well-known/oauth-protected-resource` mentre no hi hagi servidor d'autorització (404): si no, els clients intentarien un OAuth inexistent.
- Un token `read` no veu les eines d'escriptura a `tools/list`; si en crida una, rep un error d'eina `insufficient_scope`.
- No fer servir `verifyBearerToken` de l'SDK (rebutja tokens sense caducitat, com els d'agent); només, si cal, l'ajuda per construir `WWW-Authenticate`.
- Descartat ara: `@better-auth/mcp` (trencaria «Better Auth sense plugins» i afegiria una segona taula de tokens).

UNVERIFIED que no bloqueja: com reacciona cada client a `insufficient_scope`, si l'organització té la beta de capçaleres de claude.ai, i si els connectors de ChatGPT accepten un token estàtic.
