## Question

Com sap un agent extern (Claude, Codex, un procés propi) que té missatges o feina nous a Whitespring: què ofereix MCP (notificacions de recursos, subscripcions, sampling, elicitation) i què suporten els clients reals; alternatives (eina d'"inbox" que l'agent consulta, webhooks cap a un procés de l'usuari) i els seus riscos?

## Done means

Asset amb les opcions reals de lliurament en tots dos sentits i què funciona amb cada client, a punt per decidir el tiquet de converses.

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

Asset: [05-lliurament-de-missatges-a-agents-externs](../assets/05-lliurament-de-missatges-a-agents-externs.md)

## Answer

Recerca feta (2026-11-10), vegeu l'asset. La tria la fa el propietari al tiquet [Converses amb agents](./02-converses-amb-agents.md). Resum:
- MCP 2026-07-28: no hi ha cap mecanisme que faci començar un torn a un agent connectat. Han desaparegut les sessions, el canal GET i `resources/subscribe`; els avisos de canvi passen per `subscriptions/listen` i només porten l'URI; el sampling i l'elicitation ja no els pot iniciar el servidor.
- Clients: Claude Code refresca les llistes però no comença cap torn; els «channels» són una vista prèvia només local per stdio. claude.ai i Desktop no suporten subscripcions ni sampling, i Codex només s'executa quan algú el llança.
- Opcions:
  - (A, funciona avui amb tots) Safata que l'agent consulta per `/api/v1` i MCP, amb cursor, marca de llegit i resposta idempotent; la UI mostra enviat, llegit i respost, i el propietari humà de l'agent rep un avís sense contingut.
  - (B) A més webhooks sortints signats per agent (Standard Webhooks, per la bústia de sortida, amb protecció SSRF). Seria la primera connexió sortint de l'app, i per tant cal la teva aprovació.
  - (C) A més un endpoint de long-poll per a agents propis.
