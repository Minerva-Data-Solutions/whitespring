# Agents i MCP

## Destination

Brief + spec slim de la **v0.4.0 `agents-mcp`**, sense decisions obertes: un servidor MCP perquè Codex i altres models operin Whitespring de manera autònoma amb els mateixos permisos, tokens i auditoria que l'API (C17, C20).

## Notes

- Versió: **v0.4.0** (CONFIRMAT, 2026-11-09, C20).
- Base: v0.2.0 (tokens personals i d'agent, contractes per ruta, OpenAPI) i v0.3.0 (economia i portal).
- Objectiu del propietari: aixecar i retirar agents interns fàcilment i que la gent hi treballi de manera molt autònoma.
- INICIAL sense tiquet: l'MCP no té cap via pròpia a la BD; cada eina crida els serveis de `server/services` amb l'actor del token. Les eines no poden fer res que l'API no permeti.
- INICIAL sense tiquet: completar els esquemes de resposta de l'OpenAPI (avui molts són objectes oberts) perquè l'MCP i els clients en puguin dependre.
- Pla, no fer: aquest mapa no produeix codi.

## Decisions so far

- [SDK i transport](./decisions/01-sdk-i-transport-del-servidor-mcp.md) — `@modelcontextprotocol/server@2.4.0` (Apache-2.0, només zod 4), Streamable HTTP sense estat a `/mcp` dins de Nitro; cada eina reutilitza contracte, `authorize` i servei.
- [Autenticació dels clients](./decisions/02-autenticacio-dels-clients-mcp.md) — Bearer `ws_…` ara (Codex, Claude Code, Cursor i VS Code ho admeten); OAuth 2.1 FUTUR sobre `api_tokens`; 401 amb `WWW-Authenticate: Bearer`, sense metadades OAuth.

- [Quines eines exposa](./decisions/03-quines-eines-exposa-l-mcp.md) — una per ruta, generades des dels contractes; grups per etiqueta triats a l'URL (per defecte Projects, Tasks, Planning, Time); mai rutes de sessió, portal ni binàries.
- [Proposar i executar](./decisions/04-proposar-i-executar.md) — execució directa amb els permisos i l'abast del token; `dryRun` opcional; cap cua de propostes.
- [Límits per token](./decisions/05-limits-de-peticions-per-token.md) — 600 lectures i 120 escriptures per minut i token, a PostgreSQL; 429 + `Retry-After` + `RateLimit-*`.

## Not yet specified

- Política d'obsolescència de `/api/v1` quan hi hagi `/api/v2`.
- Pujades de fitxers grans en streaming amb límit (avui es llegeixen senceres si no hi ha `Content-Length`).
- Auditoria d'accessibilitat automatitzada (A19).

## Out of scope

- Executar models dins de Whitespring (xat d'IA, runtime d'agents): el model viu fora; Whitespring dona identitat, API i MCP.
- OAuth per a aplicacions de tercers en general i webhooks sortints, si el tiquet 02 no els fa imprescindibles.
