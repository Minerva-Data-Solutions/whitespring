## Question

Qui fa córrer el model que hi ha darrere la pantalla de xat? Com a mínim:

- **(a) Whitespring crida un proveïdor des del servidor** (OpenAI o un de configurable, compatible amb OpenAI), opcional
  i amb clau per variable d'entorn. El bucle d'eines corre al servidor i cada eina passa per la ruta `/api/v1` amb
  l'actor de la persona. **Canvia la decisió confirmada del 2026-11-10** («Whitespring no crida cap model», «IA pròpia /
  xat IA» fora del MVP) i afegeix una dependència externa opcional i una connexió sortint nova; les dades que llegeix
  el model surten cap al proveïdor.
- **(b) Un procés agent extern** (Codex o similar en un servidor de l'empresa) llegeix la safata de Converses (o rep
  un webhook signat) i actua per MCP amb la seva identitat d'agent; Whitespring guanya una pantalla de xat més
  directa sobre Converses. No canvia la decisió: Whitespring continua sense cridar cap model.
- **(c) Cap xat nou:** millorar i explicar la connexió de ChatGPT / claude.ai per MCP amb OAuth, que ja permet fer
  tot això des de l'assistent de la persona.

En totes, tot passa pels mateixos serveis, permisos, límits i propostes (`approval: 'finance' | 'publish'`).

## Done means

El propietari ha triat l'opció (o una combinació), sabent si canvia la decisió del 2026-11-10 i quina dependència
externa afegeix; el mapa ho reflecteix i els tiquets següents s'ajusten o es tanquen.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-24)

## Blocked by

- none (la recerca [02](./02-crida-a-un-model-des-del-servidor.md), [03](./03-codex-com-a-proces-agent.md) i
  [04](./04-assistents-connectats-per-mcp.md) n'afina els detalls, però no bloqueja la direcció)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-24): **(a) Whitespring crida un proveïdor des del servidor.**

- Opcional, amb clau per variable d'entorn; sense clau, l'app funciona igual i la pantalla explica que no hi ha cap
  model connectat.
- El bucle d'eines corre al servidor i cada eina passa per la seva ruta `/api/v1` (mateixos serveis, permisos, límits,
  propostes `finance`/`publish` i auditoria).
- **Canvia la decisió del 2026-11-10** («Whitespring no crida cap model») i el «fora del MVP» d'«IA pròpia / xat IA»
  d'AGENTS.md: es reflecteix a `docs/decisions.md`, `docs/integrations.md` i AGENTS.md a la fase B. Continua fora un
  model entrenat o allotjat per Whitespring.
- Nova connexió sortint (cap al proveïdor), amb la protecció de `server/services/net.ts`. Les dades que llegeix el
  model surten cap al proveïdor: es decideix què i com s'avisa a [Dades, cost i límits](./07-dades-cost-i-limits.md).
- El proveïdor concret (OpenAI, compatible amb OpenAI configurable, local) es tria amb la recerca
  [Crida a un model des del servidor](./02-crida-a-un-model-des-del-servidor.md).
- Les vies (b) i (c) no es construeixen ara; la connexió de ChatGPT/claude.ai per OAuth continua com està.
