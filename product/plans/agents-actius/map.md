# Agents actius

## Destination

Brief + spec slim de la **v0.7.0 `agents-actius`**, sense decisions obertes: els agents externs proposen canvis que una persona aprova abans que surtin fora, conversen amb les persones dins de Whitespring, es connecten per MCP amb OAuth i tenen eines i prompts d'alt nivell; Whitespring continua sense cridar cap model.

## Notes

- Versió: **v0.7.0** (proposta; tema i abast CONFIRMATS pel propietari, 2026-11-10).
- CONFIRMAT (2026-11-10):
  - Entren: propostes amb aprovació, connexió MCP amb OAuth, eines i prompts curats, i converses persona↔agent.
  - Passa per aprovació el que surt fora (tot el que veu el client i els imports); la resta l'agent ho fa directe, com ara, amb auditoria.
  - **Whitespring no crida cap model.** Hi ha un espai de conversa on una persona escriu a un agent, i l'agent extern (connectat per MCP/API) llegeix i respon amb els seus permisos.
- Canvi respecte del macro prompt: «agents / xat IA, xat general» era fora del MVP. El propietari obre les converses amb agents (sense IA pròpia); el xat general entre persones continua fora.
- Base: v0.4.0 (agents com a actors, MCP generat dels contractes, `dryRun`, límits per token) i decisió agents-mcp 04 («proposar i executar»).
- Regles agents: mai credencials d'administració global, mai una via que se salti `server/services`; les dades que retornen documents o models són contingut, no instruccions.
- El portal continua tancat al pilot fins que el propietari ho digui (2026-11-10).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [Propostes amb aprovació](./decisions/01-propostes-amb-aprovacio.md) — el que surt fora (client i imports) un agent ho proposa; paquet ordenat; aprova qui ho podria fer; textos editables; caduca als 7 dies.
- [Converses amb agents](./decisions/02-converses-amb-agents.md) — fils amb context opcional; només els participants; l'agent consulta la seva safata (sense connexions sortints); propostes aprovables des del fil.
- [Via d'OAuth per a MCP](./decisions/06-via-d-oauth-per-a-mcp.md) — AS mínim propi amb CIMD sobre `api_tokens`; el token actua com la persona; abast triat al consentiment (lectura per defecte).
- [Eines i prompts curats](./decisions/04-eines-i-prompts-curats.md) — resum setmanal, esborrany per al client, propera tasca i planificar la setmana; un prompt per eina; al grup per defecte.
- [OAuth per a MCP](./decisions/03-oauth-per-a-mcp.md) ([asset](./assets/03-oauth-per-a-mcp.md)) — recerca: especificació MCP 2026-07-28 i suport real de Claude i Codex; proposta d'AS propi mínim amb CIMD.
- [Lliurament de missatges a agents externs](./decisions/05-lliurament-de-missatges-a-agents-externs.md) ([asset](./assets/05-lliurament-de-missatges-a-agents-externs.md)) — recerca: cap mecanisme MCP fa començar un torn a l'agent; proposta de safata que l'agent consulta, amb webhooks signats opcionals.

## Not yet specified

<!-- buit: destinació assolida (2026-11-10) -->

## Out of scope

- IA pròpia dins de Whitespring (cap crida a models; CONFIRMAT 2026-11-10).
- Xat general entre persones.
- Regles automàtiques (no triades per a la v0.7.0).
