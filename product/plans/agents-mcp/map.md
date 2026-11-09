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

- (cap encara)

## Not yet specified

- Política d'obsolescència de `/api/v1` quan hi hagi `/api/v2`.
- Pujades de fitxers grans en streaming amb límit (avui es llegeixen senceres si no hi ha `Content-Length`).
- Auditoria d'accessibilitat automatitzada (A19).

## Out of scope

- Executar models dins de Whitespring (xat d'IA, runtime d'agents): el model viu fora; Whitespring dona identitat, API i MCP.
- OAuth per a aplicacions de tercers en general i webhooks sortints, si el tiquet 02 no els fa imprescindibles.
