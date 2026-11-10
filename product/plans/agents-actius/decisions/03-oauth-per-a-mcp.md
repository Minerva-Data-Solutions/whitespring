## Question

Què demana l'especificació MCP vigent per a l'autorització (OAuth 2.1, PKCE, metadades del recurs protegit, registre dinàmic de clients, indicadors de recurs), què suporten de debò Claude (Code/Desktop) i Codex avui, i com ho podem implementar sense plugins de Better Auth i sense dependència externa obligatòria (servidor d'autorització propi sobre `api_tokens`)?

## Done means

Asset amb el que demana l'especificació, què suporten els clients i opcions d'implementació amb la seva complexitat, a punt per decidir.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [03-oauth-per-a-mcp](../assets/03-oauth-per-a-mcp.md)

## Answer

Recerca feta (2026-11-10), vegeu l'asset. La tria la fa el propietari al tiquet [Via d'OAuth per a MCP](./06-via-d-oauth-per-a-mcp.md). Resum:
- Especificació MCP vigent (2026-07-28): metadades del recurs protegit (RFC 9728) obligatòries; PKCE S256 i `resource` (RFC 8707) obligatoris, amb validació de l'audiència; registre per document de metadades del client (CIMD) recomanat i registre dinàmic (DCR) opcional i en retirada; rotació dels refresh tokens dels clients públics.
- Clients: Claude Code i Codex accepten tant el bearer `ws_…` d'avui com OAuth (CIMD o DCR, callback loopback). claude.ai i Desktop fan servir OAuth com a camí principal i demanen servidor i AS públics en HTTPS.
- Opcions: (1, recomanada) servidor d'autorització mínim propi sobre `api_tokens`, sense dependències ni plugins: CIMD, clients públics, PKCE, tokens opacs d'1 h i refresh rotat; (2) el mateix amb DCR des del principi; (3) `@better-auth/mcp` (MIT), que obligaria a revocar la regla «sense plugins».
