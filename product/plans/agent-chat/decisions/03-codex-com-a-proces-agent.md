## Question

Es pot fer córrer Codex (o un equivalent: Claude Agent SDK, OpenAI Agents SDK) com un procés agent en un servidor que
llegeix la safata de Converses i actua per MCP (opció b): modes no interactius (`codex exec`, SDK, `app-server`),
autenticació amb la subscripció de ChatGPT o amb clau d'API i què en diuen els termes per a un ús compartit i desatès,
configuració de l'MCP amb Bearer, com deixar-lo només amb eines MCP (sense shell), desplegament al costat de l'app,
cost i riscos.

## Done means

Asset amb el que funciona avui i amb quines condicions, a punt per decidir el tiquet 01.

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

Asset: [03-codex-com-a-proces-agent](../assets/03-codex-com-a-proces-agent.md)

## Answer

Recerca feta (2026-11-24), vegeu l'asset. Context de la via (b), descartada al tiquet [On viu el model](./01-on-viu-el-model.md). Resum:
- Tècnicament possible amb el Codex SDK (Apache-2.0) o `codex exec --json` dins d'un procés embolcall (sense mode dimoni; `app-server` experimental). MCP remot amb Bearer suportat; shell i fitxers es poden tancar (alguns detalls UNVERIFIED).
- **La subscripció de ChatGPT no serveix per a un agent compartit de l'empresa:** la doc recomana clau d'API per a automatització, prohibeix l'autenticació d'app-server en serveis comercials o allotjats, i els termes limiten cada compte a un usuari. Un agent compartit vol clau d'API (cost per tokens).
- L'OpenAI Agents SDK (MIT, sense shell ni fitxers) és el que encaixa millor amb un xat que actua a l'app; el Claude Agent SDK també exigeix clau d'API.
