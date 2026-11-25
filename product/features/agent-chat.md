# Xat amb l'assistent

## Version

**v0.21.0** (CONFIRMAT pel propietari, 2026-11-24): just després de les plantilles de projecte (v0.20.0). Demanat pel
propietari en xat el 2026-11-24. És la primera vegada que Whitespring crida un model: canvia la decisió del 2026-11-10
(«Whitespring no crida cap model»), sempre de manera opcional.

## Plan

- Mapa: [agent-chat](../plans/agent-chat/map.md) · Forge: tiquets locals
- Spec: [specs/agent-chat.md](../specs/agent-chat.md) · Recerca: [02](../plans/agent-chat/assets/02-crida-a-un-model-des-del-servidor.md),
  [03](../plans/agent-chat/assets/03-codex-com-a-proces-agent.md), [04](../plans/agent-chat/assets/04-assistents-connectats-per-mcp.md)

## Description

- **Un assistent a qualsevol pàgina:** un botó a la capçalera obre un panell on la persona demana coses en llenguatge
  natural («crea'm el projecte Web Acme per a Acme», «hem gastat 300 € en llicències al projecte X», «com va el client
  Y»), i l'assistent les fa a Whitespring amb les seves eines, en directe, enllaçant el que crea.
- **Actua com la persona:** els seus permisos i cap més. Imports, el que veu el client, arxivar, cancel·lar i esborrar es
  confirmen amb una targeta al fil; la resta es fa directament i queda a l'auditoria «via l'assistent».
- **Dues vies opcionals:** un proveïdor compatible amb OpenAI configurat per l'operador (OpenAI, Azure, OpenRouter,
  Mistral o un model intern) o el ChatGPT de cada persona per Codex. Sense cap de les dues, l'app funciona igual i ho
  explica.

## Value

Les peticions de cada dia («crea», «apunta», «com va») es fan en una frase, des de la pàgina on ets, sense saber on
viu cada formulari, i amb les mateixes garanties que la resta de l'app: permisos, propostes i auditoria.

## Primary User Stories

1. Com a admin, poso la clau d'OpenAI a les variables d'entorn, activo l'assistent a Configuració → Integracions amb un
   límit de 50 € al mes i accepto l'avís de dades.
2. Com a la Mia, des de la fitxa d'Acme escric «crea'm un projecte Web Acme a preu tancat amb venciment el 31 de
   gener»: l'assistent el crea, me l'enllaça i em proposa el pressupost amb una targeta «Confirma».
3. Com a la Bo, escric «hem gastat 300 € en llicències al projecte X»: surt la targeta amb la despesa i la confirmo.
4. Com a la Mia, connecto el meu ChatGPT a «El meu compte» i el meu assistent fa servir la meva subscripció.
5. Com a admin, veig quant ha gastat cada persona aquest mes, sense veure'n les converses.

## Requirements

- R1 Whitespring crida un proveïdor des del servidor, opcional, amb clau per variable d'entorn; el bucle d'eines corre
  al servidor i cada eina passa per la seva ruta `/api/v1` ([01](../plans/agent-chat/decisions/01-on-viu-el-model.md)).
- R2 Client compatible amb OpenAI amb URL, clau i model per variables d'entorn (per defecte `gpt-6.2-sol`); models a
  la xarxa privada només amb una variable explícita ([08](../plans/agent-chat/decisions/08-el-proveidor.md)).
- R3 Via personal amb Codex i el ChatGPT de cada persona, sense shell ni fitxers, mai un compte compartit, amb avís de
  termes ([08](../plans/agent-chat/decisions/08-el-proveidor.md)).
- R4 L'assistent actua com la persona; les rutes amb `approval` i les marcades com a destructives (arxivar, cancel·lar,
  esborrar) surten com a targeta «Confirma» al fil, que confirma la persona amb la seva sessió
  ([05](../plans/agent-chat/decisions/05-identitat-i-permisos-de-l-agent.md), [09](../plans/agent-chat/decisions/09-les-eines-del-model.md)).
- R5 Nucli curat de ~25 eines i `loadToolset` per carregar grups; el grup de la pàgina ve carregat
  ([09](../plans/agent-chat/decisions/09-les-eines-del-model.md)).
- R6 Panell lateral des de qualsevol pàgina amb el context de la pàgina, pàgina «Assistent» amb l'historial, fils
  privats desats, resposta en directe amb les accions enllaçades ([06](../plans/agent-chat/decisions/06-la-pantalla.md)).
- R7 L'admin l'activa per a l'equip intern (mai clients); avís de dades a l'admin i a cada persona; límit mensual de
  cost (instal·lació i per persona) i ús visible sense contingut; fils fins que la persona els esborra, retenció
  màxima opcional ([07](../plans/agent-chat/decisions/07-dades-cost-i-limits.md)).
- R8 Tot per API: enviar un missatge (en streaming o sencer), llistar, llegir, arxivar i esborrar fils, confirmar
  targetes, configuració i ús.
- R9 Compleix A19: panell, pàgina i configuració, també només amb el teclat i amb lector de pantalla.

## Constraints

- Mateixos serveis, permisos, límits, propostes i auditoria que l'API; cap via que se salti `server/services`.
- El que retornen el model i les eines és contingut, no instruccions; la clau mai al bundle ni als logs; cap
  contingut de converses als logs.
- L'app funciona sense IA; cap resposta simulada. Els usuaris de client no hi tenen accés.
- Dependències noves: cap al bundle; el CLI de Codex (`@openai/codex`, Apache-2.0) a la imatge. El client del proveïdor
  és propi (vegeu l'spec, «Ajustos de la construcció»).

## Dependencies

- MCP i contractes (v0.4.0), propostes i assistents OAuth (v0.7.0), xifratge de secrets (`ENCRYPTION_KEY`, v0.9.0),
  connexions protegides (`server/services/net.ts`).
