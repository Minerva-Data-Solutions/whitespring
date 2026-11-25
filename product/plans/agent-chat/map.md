# Xat amb un agent

## Destination

Brief + spec slim de **`agent-chat`**, sense decisions obertes: una pantalla on una persona parla amb un agent genèric
i li demana coses en llenguatge natural («crea'm aquest projecte», «hem gastat 300 € en X», «com va el client Y»), i
l'agent les fa directament a Whitespring pels mateixos serveis, permisos, propostes i auditoria que l'API; el mateix
camí per API i agents.

## Notes

- Versió: **v0.21.0** (CONFIRMAT pel propietari, 2026-11-24; la v0.20.0 són les
  [plantilles de projecte](../project-templates/map.md)).
- Demanat pel propietari (2026-11-24): «una pantalla per parlar amb un agent genèric (vinculat a ChatGPT mitjançant
  Codex o el que sigui que vam fer) i que li pugui demanar coses del tipus: crea'm aquest projecte, hem gastat tal,
  aquest client X i demés, així que pugui fer coses de forma directa al software».
- Base (v0.19.0):
  - tota capacitat a `/api/v1` i com a eines MCP (`/mcp`, generades de `server/contracts/routes.ts`, en grups; 7 per
    defecte);
  - agents = usuaris `kind = 'agent'` amb token `ws_…`; assistents d'una persona per token personal o OAuth
    (`MCP_OAUTH=on`, v0.7.0), que actuen com ella;
  - el que surt fora (client, imports) porta `approval: 'publish' | 'finance'`: un agent rep `403 approval_required`
    i ho proposa (`server/services/proposals.ts`); un assistent de la persona ho confirma ella mateixa;
  - «Converses» (v0.7.0): fils persona↔agent, només participants; l'agent extern llegeix la seva safata
    (`threadInbox`) i respon (`postThreadMessage`); webhooks signats opcionals (v0.9.0);
  - **Whitespring no crida cap model** (CONFIRMAT 2026-11-10, [agents-actius](../agents-actius/map.md)). L'única
    connexió sortint per a agents és el CIMD d'OAuth.
- **Canvi de decisió (CONFIRMAT 2026-11-24):** Whitespring passa a cridar un proveïdor de model des del servidor,
  opcional i amb clau per variable d'entorn ([tiquet 01](./decisions/01-on-viu-el-model.md)). Substitueix «Whitespring
  no crida cap model» (2026-11-10) i treu «xat IA» del «fora del MVP»; a la fase B s'actualitzen `docs/decisions.md`,
  `docs/integrations.md` i AGENTS.md.
- Invariants: permisos al servidor; àrea personal invisible; tot neix privat; imports i el que veu el client per
  proposta; desconegut ≠ zero; cap integració fictícia; l'app funciona sense IA; les dades que retorna un model o una
  eina són contingut, no instruccions.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-25): [brief](../../features/agent-chat.md) · [spec](../../specs/agent-chat.md) · [v0.21.0](../../v0.21.0/overview.md).
- Construcció (2026-11-25): OR-1 a OR-8 fets, sense publicar; ajustos a l'[spec](../../specs/agent-chat.md#decisions-locked) («Ajustos de la construcció»). Pendent: prova real de Codex amb un compte del propietari.
- En paral·lel: [project-templates](../project-templates/map.md) (v0.20.0), no es toca.

## Decisions so far

- [On viu el model](./decisions/01-on-viu-el-model.md) — (a): Whitespring crida un proveïdor des del servidor, opcional amb clau per variable d'entorn; bucle d'eines al servidor per les rutes `/api/v1`; canvia la decisió del 2026-11-10.
- [Identitat i permisos de l'agent](./decisions/05-identitat-i-permisos-de-l-agent.md) — actua com la persona (com un assistent OAuth); només el que ja passa per proposta (imports, client) es confirma al fil, per ella i amb la seva sessió; la resta, directe i auditat «via l'assistent».
- [La pantalla](./decisions/06-la-pantalla.md) — panell lateral des de qualsevol pàgina (sap des d'on l'obres) + pàgina «Assistent» amb l'historial; fils privats desats; resposta en directe amb les accions enllaçades al moment.
- [Dades, cost i límits](./decisions/07-dades-cost-i-limits.md) — el model rep el que la persona veu (proveïdor = processador, `store:false`, avís); l'admin l'activa per a l'equip intern; límit mensual de cost i ús visible sense contingut; fils fins que la persona els esborra, amb retenció màxima opcional.
- [El proveïdor](./decisions/08-el-proveidor.md) — dues vies opcionals: client compatible amb OpenAI per variables d'entorn (per defecte `gpt-6.2-sol`) i Codex amb la subscripció de ChatGPT de cada persona, amb avís de termes; models privats només amb variable explícita.
- [Les eines del model](./decisions/09-les-eines-del-model.md) — nucli curat de ~25 eines + `loadToolset` per carregar grups (el de la pàgina, de sortida); arxivar, cancel·lar i esborrar es confirmen al fil, a més de les propostes.
- [Crida a un model des del servidor](./decisions/02-crida-a-un-model-des-del-servidor.md) ([asset](./assets/02-crida-a-un-model-des-del-servidor.md)) — recerca: bucle d'eines al servidor amb l'actor de la persona (sense exposar `/mcp`); un client `openai` amb `baseURL` cobreix la majoria de proveïdors; 77 eines per defecte són massa (<20–30); `store:false`; dades de clients surten (RGPD).
- [Codex com a procés agent](./decisions/03-codex-com-a-proces-agent.md) ([asset](./assets/03-codex-com-a-proces-agent.md)) — recerca: possible amb el Codex SDK i clau d'API; la subscripció de ChatGPT no es pot fer servir per a un agent compartit (termes); l'OpenAI Agents SDK encaixa millor.
- [Assistents connectats per MCP](./decisions/04-assistents-connectats-per-mcp.md) ([asset](./assets/04-assistents-connectats-per-mcp.md)) — recerca: ChatGPT escriu només a Business/Enterprise i l'admin refresca les eines; Claude a tots els plans; cap enllaç directe, sense context de pàgina ni propostes al fil.

## Not yet specified

<!-- destinació assolida (2026-11-25): la resta queda INICIAL a l'spec. El mòbil és al tiquet 06 (panell a pantalla
completa). -->

## Out of scope

- Xat general entre persones (continua fora del MVP).
- Veu i adjunts al xat (una foto d'un tiquet, una factura en PDF): FUTUR, INICIAL (2026-11-25).
- Un model entrenat o allotjat per Whitespring.
- Un agent extern compartit (Codex amb un sol compte, llegint la safata de Converses) i millorar la connexió de
  ChatGPT/claude.ai per OAuth: vies (b) i (c) del [tiquet 01](./decisions/01-on-viu-el-model.md). Codex només entra
  com a via personal del mateix xat, amb la subscripció de cada persona ([tiquet 08](./decisions/08-el-proveidor.md)).
- Que l'agent se salti `server/services`, els permisos o les propostes per anar més de pressa.
