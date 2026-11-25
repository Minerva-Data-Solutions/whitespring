## Question

Què permeten avui ChatGPT i claude.ai / Claude Desktop / mòbil com a clients del `/mcp` de Whitespring amb OAuth
(opció c): escriptures i confirmacions, plans i activació per l'admin, requisits d'OAuth, límits amb moltes eines, com
s'hi connecta una persona no tècnica (enllaços directes), i què hi falta respecte d'un xat dins de Whitespring
(context de pàgina, propostes, privadesa). Actualitza la recerca [OAuth per a MCP](../../agents-actius/assets/03-oauth-per-a-mcp.md)
del 2026-11-10.

## Done means

Asset amb què es pot fer avui des de cada assistent i les bretxes, a punt per decidir el tiquet 01.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-24)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [04-assistents-connectats-per-mcp](../assets/04-assistents-connectats-per-mcp.md)

## Answer

Recerca feta (2026-11-24), vegeu l'asset. Context de la via (c), no triada al tiquet [On viu el model](./01-on-viu-el-model.md); la connexió per OAuth continua com està. Resum:
- **ChatGPT:** servidor propi a Plugins (només web); escriptures només a Business i Enterprise/Edu (Plus UNVERIFIED, Pro només lectura); a Business només l'admin el publica i ha de refrescar la «instantània» d'eines a cada canvi. CIMD + PKCE: el nostre AS hi encaixa.
- **Claude:** connectors propis a tots els plans (web, Desktop, mòbil), instal·lació pública per 443; confirmacions per eina.
- **Bretxes:** cap enllaç «Afegeix a…» documentat; el client no sap la pàgina; les propostes es confirmen en una altra finestra; el text de la conversa no arriba a Whitespring; a ChatGPT personal les dades poden servir per entrenar.
- **Risc a revisar a part:** `?toolsets=` a la URL i el `resource` del PRM sense query (UNVERIFIED); si els clients no ho accepten, només hi ha els grups per defecte (sense Economics).
