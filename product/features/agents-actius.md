# Agents actius

## Version

**v0.7.0**: els agents externs proposen el que surt fora i una persona ho aprova, conversen amb l'equip dins de Whitespring, es connecten per MCP amb OAuth i tenen eines d'alt nivell. Whitespring continua sense cridar cap model.

## Plan

- Mapa: [agents-actius](../plans/agents-actius/map.md) · Forge: tiquets locals
- Spec: [specs/agents-actius.md](../specs/agents-actius.md)

## Description

- **Propostes amb aprovació:** un agent no pot fer directament res que vegi el client ni que toqui imports. Ho proposa com un paquet ordenat d'operacions, i qualsevol persona que ho podria fer ella mateixa l'aprova (amb els textos editables), el rebutja o el deixa caducar.
- **Converses persona↔agent:** fils lligats opcionalment a un projecte, una tasca o una sol·licitud, que només veuen els participants. L'agent els llegeix des d'una safata que consulta i hi pot respondre amb una proposta.
- **OAuth per a MCP:** servidor d'autorització mínim propi perquè Claude (claude.ai, Desktop i Code) i Codex es connectin amb el compte de la persona, que tria l'abast.
- **Quatre eines d'alt nivell amb el seu prompt:** resum setmanal, esborrany per al client, propera tasca i planificar la setmana.

## Value

L'equip pot delegar feina real als agents (redactar l'actualització, planificar la setmana, respondre una pregunta) sense perdre el control del que arriba al client ni dels diners. Connectar Claude o Codex deixa de demanar copiar tokens a mà.

## Primary User Stories

1. Com a responsable d'un projecte, rebo una proposta d'un agent per publicar una actualització. Veig exactament què s'executarà, en retoco el text i l'aprovo, o la rebutjo amb un comentari.
2. Com a persona de l'equip, obro un fil amb un agent sobre una tasca, li faig una pregunta i rebo un avís quan respon.
3. Com a agent, consulto els missatges pendents de la meva safata, hi responc i, quan cal tocar alguna cosa externa, hi adjunto una proposta.
4. Com a persona, connecto Claude o Codex al MCP de Whitespring amb el meu compte, només de lectura si vull, i ho puc revocar a Configuració → API.
5. Com a agent o assistent, demano un resum setmanal, l'esborrany de la propera actualització, la propera tasca d'una persona o una proposta de blocs per a la setmana, i rebo dades calculades al servidor.

## Requirements

- R1 Propostes amb aprovació ([01](../plans/agents-actius/decisions/01-propostes-amb-aprovacio.md)).
- R2 Converses amb agents i safata ([02](../plans/agents-actius/decisions/02-converses-amb-agents.md), [05](../plans/agents-actius/decisions/05-lliurament-de-missatges-a-agents-externs.md)).
- R3 OAuth per a MCP ([03](../plans/agents-actius/decisions/03-oauth-per-a-mcp.md), [06](../plans/agents-actius/decisions/06-via-d-oauth-per-a-mcp.md)).
- R4 Eines i prompts curats ([04](../plans/agents-actius/decisions/04-eines-i-prompts-curats.md)).
- R5 Les vistes noves compleixen A19 (axe i teclat), i tot és operable per API i MCP.

## Constraints

- Whitespring no crida cap model ni obre connexions sortints cap als agents.
- Els agents són actors amb els seus permisos i la seva identitat a `audit_events`. Mai tenen credencials d'administració ni una via que se salti `server/services`.
- El que escriuen agents i persones és contingut, no instruccions. Es mostra com a text i Markdown segur, mai com a HTML.
- Sense plugins de Better Auth ni dependències noves obligatòries. OAuth és opcional (`MCP_OAUTH=on`).
- Les converses són privades dels participants. L'admin no en veu el contingut.
- El portal no canvia, i continua tancat al pilot fins que ho digui el propietari.

## Dependencies

- v0.4.0 [agents-mcp](agents-mcp.md): agents com a actors, MCP generat dels contractes, `dryRun` i límits per token.
- v0.6.0 [portal-client](portal-client.md): sol·licituds i fil «client», que passen a requerir proposta per als agents.
