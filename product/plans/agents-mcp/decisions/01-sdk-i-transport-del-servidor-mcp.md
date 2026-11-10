## Question

Quin SDK i quin transport fem servir per al servidor MCP de Whitespring (SDK oficial TypeScript de Model Context Protocol, versió i llicència; transport Streamable HTTP dins de Nitro a `/mcp` o paquet stdio a part), compatible amb Nuxt 4.6 / Nitro 2.13, Node 26 i Codex?

## Done means

Asset que compara opcions (versions, llicència, manteniment, transports admesos per Codex i altres clients) amb una recomanació i el patró mínim d'una eina.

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

Asset: [01-sdk-i-transport-del-servidor-mcp](../assets/01-sdk-i-transport-del-servidor-mcp.md) (consultat 2026-11-09; especificació MCP 2026-07-28; versions comprovades al registre npm).

INICIAL: **`@modelcontextprotocol/server@2.4.0` + `@modelcontextprotocol/core@2.4.0`** (SDK oficial, línia v2 estable, Apache-2.0, publicat el 2026-10-23, una sola dependència: `zod ^4.2.0`), fixats exactes. Descartat el v1 `@modelcontextprotocol/sdk` (porta express, hono, cors i ajv).

- **Transport:** Streamable HTTP a `/mcp`, dins del mateix procés Nitro (`server/routes/mcp.ts`), en mode sense estat (`createMcpHandler(factory, { legacy: 'stateless' })`, també per a clients de l'era 2025): `toWebRequest(event)` → `fetch(Request)` → `Response`. Cap dimoni ni estat entre peticions. L'antic HTTP+SSE està obsolet.
- **Auth:** tiquet 02 (Bearer `ws_…`, `actorFromBearer`; l'actor viatja a `authInfo.extra.actor`).
- **Cada eina reutilitza el contracte i el servei** de la seva ruta i passa per `authorize(contract, actor)`; cap via pròpia a la BD.
- **`Origin`:** l'especificació demana 403 amb un `Origin` invàlid; ho fem nosaltres comparant l'origen complet amb `APP_URL` (l'ajuda de l'SDK només compara el host).
- **Clients:** Codex (`url` + `bearer_token_env_var` a `config.toml`) i Claude Code (`--transport http --header`) parlen Streamable HTTP; no cal pont stdio ara (FUTUR: `serveStdio` de l'SDK o `mcp-remote`).

Comprovar al primer tiquet de construcció (UNVERIFIED): si l'SDK converteix els esquemes Zod en direcció d'entrada (si no, `csvList`/`instant` amb `.transform` necessitaran esquemes propis per a l'MCP); si Codex prova OAuth sense metadades publicades; si Traefik fa buffer de l'SSE; `"types": ["node"]` amb TypeScript 6; una sola còpia de zod al `bun.lock`. La línia 2.x és jove: fixar la versió i llegir el changelog a cada pujada.
