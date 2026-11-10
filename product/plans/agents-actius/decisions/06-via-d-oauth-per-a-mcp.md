## Question

Quina via d'OAuth per a MCP: servidor d'autorització propi amb CIMD (opció 1), el mateix amb DCR (opció 2) o el plugin `@better-auth/mcp` (opció 3, que revoca la regla «sense plugins»)? I quan una persona autoritza Claude o Codex, el token actua com aquella persona (amb el client a l'auditoria) o com un agent propi?

## Done means

Via d'implementació, identitat del token OAuth i abast (lectura / escriptura) decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [OAuth per a MCP](./03-oauth-per-a-mcp.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Opció 1 de l'[asset](../assets/03-oauth-per-a-mcp.md):** servidor d'autorització mínim propi sobre `api_tokens`, sense dependències noves ni plugins de Better Auth.
  - Només CIMD (document de metadades del client) i clients públics, sense registre dinàmic. DCR es podrà afegir més endavant si cal.
  - PKCE S256 i `resource` obligatori i igual a `APP_URL/mcp`.
  - Tokens opacs d'1 h i refresh rotat amb detecció de reutilització; `iss` a la resposta.
- **Identitat:** el token actua com la persona que autoritza, amb els seus permisos. El client («Claude», «Codex») queda a l'auditoria. Els agents autònoms continuen amb el seu token `ws_…`.
- **Abast:** el tria la persona a la pantalla de consentiment. Per defecte, només lectura; opcionalment, lectura i escriptura.

INICIAL (ajustable):
- **El que surt fora també es confirma:** amb un token OAuth (un assistent que actua per la persona), les rutes que demanen [aprovació](./01-propostes-amb-aprovacio.md) es converteixen en una proposta que la mateixa persona confirma a la UI. Un assistent no pot publicar ni tocar imports sense que la persona ho vegi.
- **Redireccions admeses:** `https://claude.ai/api/mcp/auth_callback`, *loopback* (`localhost` i `127.0.0.1`, qualsevol port) i les que declari el CIMD del client.
- **Refresh:** 30 dies.
- **Gestió:** les autoritzacions es veuen i es revoquen a Configuració → API, al costat dels tokens.
- **Activació:** amb `MCP_OAUTH=on`. Apagat, es manté el 404 actual a la descoberta d'OAuth. claude.ai només hi pot connectar si la instal·lació és pública per HTTPS.
