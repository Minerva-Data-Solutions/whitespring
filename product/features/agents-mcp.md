# Agents i MCP

## Version

**v0.4.0** — Codex i altres models operen Whitespring de manera autònoma amb la mateixa seguretat que una persona (C20).

## Plan

- Mapa: [agents-mcp](../plans/agents-mcp/map.md) · Forge: tiquets locals
- Spec: [specs/agents-mcp.md](../specs/agents-mcp.md)
- Font: C17 i C20 a [docs/decisions.md](../../docs/decisions.md), [AGENTS.md](../../AGENTS.md#integrabilitat-api-i-agents-must)

## Description

Un servidor MCP a `/mcp`, dins de la mateixa aplicació, que exposa com a eines les rutes de `/api/v1` generades des dels contractes i agrupades per àmbit, amb els mateixos tokens `ws_…`, permisos, àmbits i auditoria. A més: límits de peticions per token i esquemes de resposta complets a l'OpenAPI, perquè els models i les integracions puguin confiar en la forma de cada resposta.

## Value

L'equip connecta Codex o Claude Code a Whitespring amb un token i li pot demanar «planifica'm la setmana», «registra dues hores a aquesta tasca» o «resumeix com va el projecte». Els agents interns de l'empresa operen amb identitat pròpia i sense via privilegiada.

## Primary User Stories

1. Com a persona interna, connecto Codex a `https://<instal·lació>/mcp` amb el meu token i opero els meus projectes, tasques, planificació i hores en llenguatge natural.
2. Com a admin, dono un token a un agent intern i el connecto a l'MCP amb només els grups d'eines que necessita.
3. Com a agent, puc provar una ordre amb `dryRun` abans d'executar-la.
4. Com a operador, sé que un token desbocat no pot saturar la instal·lació (429 amb `Retry-After`).
5. Com a integrador, l'OpenAPI descriu exactament els camps de cada resposta.

## Requirements

- R1 Límits per token: 600 lectures i 120 escriptures per minut, a PostgreSQL; 429 `rate_limited` + `Retry-After`; capçaleres `RateLimit-*` ([tiquet 05](../plans/agents-mcp/decisions/05-limits-de-peticions-per-token.md)).
- R2 Esquemes de resposta complets per als recursos de l'API (cap `looseObject` genèric als recursos principals).
- R3 Servidor MCP a `/mcp` amb `@modelcontextprotocol/server` 2.4.0, Streamable HTTP sense estat, Bearer `ws_…` ([tiquets 01, 02](../plans/agents-mcp/map.md)).
- R4 Eines generades des dels contractes, una per ruta, agrupades per etiqueta i triables per URL; mai rutes de sessió, portal o binàries; un token `read` només veu lectures ([tiquet 03](../plans/agents-mcp/decisions/03-quines-eines-exposa-l-mcp.md)).
- R5 Execució directa amb els permisos del token; `dryRun` a les eines amb efectes ([tiquet 04](../plans/agents-mcp/decisions/04-proposar-i-executar.md)).
- R6 Instruccions de connexió a Configuració → API i al README.

## Constraints

- L'MCP no té cap camí propi a la BD: cada eina passa pel contracte, `authorize` i el servei de la ruta.
- Cap credencial de sessió a `/mcp`; mai metadades OAuth mentre no hi hagi servidor d'autorització.
- Dependències noves fixades i compatibles amb Apache-2.0.
- Totes les invariants d'[AGENTS.md](../../AGENTS.md).

## Dependencies

- v0.2.0 [acces-api](acces-api.md) (tokens, agents, contractes) i v0.3.0 [economia-i-portal](economia-i-portal.md).
