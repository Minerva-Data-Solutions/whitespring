# Automatitzacions

## Version

**v0.9.0**: regles «quan passa X, fes Y» dins de Whitespring, amb webhooks signats opcionals cap a fora. Ve després del calendari real (v0.8) perquè en reaprofita la cua i el treballador, i després dels agents actius (v0.7) perquè les regles poden parlar amb agents i els agents en poden proposar.

## Plan

- Mapa: [automatitzacions](../plans/automatitzacions/map.md) · Forge: tiquets locals
- Spec: [specs/automatitzacions.md](../specs/automatitzacions.md)

## Description

- **Regles:** un disparador (un esdeveniment del portal, de tasques, de venciments i hores, d'agents, o una programació), filtres que s'han de complir tots i d'una a cinc accions en ordre. D'un projecte (el responsable) o de tota la instal·lació (l'admin). Actuen com qui les crea, amb els seus permisos, i no en disparen d'altres.
- **Accions:** crear o canviar tasques, avisar persones (app i correu), escriure a una conversa amb un agent i enviar un webhook signat. Cap acció publica res al client.
- **Fiabilitat:** cua sobre PostgreSQL, una execució per regla i esdeveniment, registre de 90 dies i aturada automàtica amb avís si el creador perd permisos, si falla 10 cops seguits o si passa de 100 execucions per hora.
- **Webhooks:** l'admin dona d'alta destinacions https; Standard Webhooks amb secret per destinació, capçalera secreta opcional, reintents ~3 dies i desactivació automàtica.
- **Agents:** llegeixen regles i registres i en proposen; una persona les aprova.

## Value

La feina repetitiva d'operacions (crear la tasca de revisió quan el client demana canvis, avisar el responsable quan el projecte arriba al 80% de les hores, recordar els venciments de demà, passar sol·licituds noves a un agent o a n8n) deixa de dependre que algú se'n recordi, sense obrir cap porta nova: mateixos permisos, mateixa auditoria, res cap al client sense publicar.

## Primary User Stories

1. Com a responsable de projecte, faig que quan el client demani canvis en una versió es creï una tasca de revisió assignada a qui la va fer.
2. Com a responsable, rebo un avís quan el meu projecte creua el 80% del pressupost en hores.
3. Com a admin, cada dilluns a les 9 envio a un agent el resum de sol·licituds noves perquè les classifiqui.
4. Com a admin, connecto n8n amb un webhook signat per portar les sol·licituds noves al nostre canal de suport.
5. Com a agent, proposo una regla i el responsable l'aprova; després en llegeixo el registre per explicar què ha passat.

## Requirements

- R1 Catàleg d'esdeveniments i dades segures ([03](../plans/automatitzacions/decisions/03-cataleg-d-esdeveniments.md)).
- R2 Forma de les regles: disparador, filtres, accions, marcadors, prova en sec, sense encadenament ([04](../plans/automatitzacions/decisions/04-forma-d-una-regla.md), [02](../plans/automatitzacions/decisions/02-models-de-regles-en-eines-comparables.md)).
- R3 Execució, aturades i registre ([05](../plans/automatitzacions/decisions/05-execucio-fiabilitat-i-registre.md)).
- R4 Webhooks signats ([06](../plans/automatitzacions/decisions/06-webhooks-destinacions-secrets-i-contingut.md), [01](../plans/automatitzacions/decisions/01-webhooks-signats-sortints.md)).
- R5 Regles programades, venciments i llindar d'hores ([07](../plans/automatitzacions/decisions/07-regles-programades-i-llindars.md)).
- R6 Agents: lectura i propostes de regles ([mapa](../plans/automatitzacions/map.md#notes)).
- R7 Les vistes noves compleixen A19 (axe i teclat), i tot és operable per API i MCP.

## Constraints

- Una regla mai fa més del que el seu creador podria fer a mà; els permisos es revaliden a cada execució. Res que vegi el client sense publicar.
- Els esdeveniments i els webhooks porten només ids i camps segurs: mai text del client, comentaris interns, imports ni hores per persona.
- Àrees personals i privades: una regla només veu el que el seu creador veu.
- L'app funciona sense cap regla, sense planificador i sense clau de xifrat (sense clau, no hi ha webhooks). Cap dependència nova obligatòria.
- Sortida a internet només pels webhooks, amb la protecció de `net.ts` (v0.8.2). Secrets xifrats, mai a logs ni a l'API.
- Sense codi arbitrari dins les regles ni crides a models d'IA.

## Dependencies

- Avisos i correu (v0.5.0), portal (v0.6.0), propostes i converses (v0.7.0), cua i planificador (v0.8.0), `safeFetch` protegit (v0.8.2).
