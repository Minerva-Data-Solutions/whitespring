# Avui: el dia d'un cop d'ull

## Version

**v0.31.0** (CONFIRMAT pel propietari, 2026-12-04), després de la tresoreria (v0.29.0, PR #6 obert) i la salut dels
projectes (v0.30.0, planificada). Els gràfics de la setmana i de l'equip depenen que el PR #6 (Unovis) es fusioni.

## Plan

- Mapa: [plans/today-cockpit/map.md](../plans/today-cockpit/map.md) (decisions 01–06 tancades, 2026-12-04). Forge: TBD.
- Prototip: [assets/06-prototip](../plans/today-cockpit/assets/06-prototip/index.html), set rondes del jutge (UI 8,8 · UX
  8,5; l'Avui actual, 5 i 4).
- Spec: [specs/today-cockpit.md](../specs/today-cockpit.md).

## Description

Avui passa de ser una pàgina de pendents a la vista del dia. En entrar, cada persona veu què fa **ara** (temporitzador,
bloc en curs o una suggerència, i el pròxim compromís), **què necessita atenció** (projectes en risc, propostes,
sol·licituds, bloquejades), **el dia** en una línia del temps proporcional (blocs, temps fet i calendari, amb
conflictes), les **tasques d'avui** per urgència amb estat i prioritat, **la seva llista ràpida**, els objectius, els
clients i **la setmana**; l'admin, a més, **l'equip avui**. Des d'Avui es replanifica: es mouen i s'allarguen blocs,
es programen tasques sense bloc i es passen a demà o a un altre dia, amb ratolí, teclat o un diàleg, i es desfà.
Tot ho calcula el servidor i ho pot fer servir un agent.

## Value

Avui calen tres pàgines i una mica de memòria per saber què toca fer i si el dia s'aguanta. Amb Avui nou, una mirada
diu què fer ara, què crema i com es reparteix el dia, i un canvi d'última hora (una reunió que s'allarga, un client que
truca) es resol arrossegant un bloc sense anar a Planificació. Per a l'admin, saber qui va sobrecarregat avui sense
obrir la capacitat.

## Primary User Stories

1. Com a treballadora, entro a Avui i, sense desplaçar al mòbil, veig què faig ara, quan és el pròxim compromís i el
   primer que necessita atenció.
2. Com a treballador, una reunió s'allarga: arrossego el bloc de la tarda una hora, veig a l'acte que ja no xoca i, si
   m'equivoco, ho desfaig.
3. Com a treballadora, a les 15:00 veig que no arribaré a «Textos legals»: el passo a demà a les 9:00 i el diàleg em
   diu si demà xoca amb res.
4. Com a admin, veig a L'equip avui qui va sobrecarregat i quins projectes estan en risc, i ho resolc des d'allà.
5. Com a agent, crido `GET /api/v1/today` i reprogramo un bloc amb `PATCH /planned-blocks/{id}`, amb els mateixos
   conflictes i permisos que una persona.

## Requirements

- R1 Ordre: Ara | Atenció → El dia (amplada completa) → columnes amb alçada natural; mòbil en una columna amb salts.
- R2 Ara decidit al servidor: temporitzador → bloc en curs → ocupat al calendari → suggerència; pròxim compromís;
  hores del dia (jornada, planificat, registrat, blocs pendents); desconegut ≠ 0.
- R3 Atenció sense repeticions: risc, propostes, sol·licituds i bloquejades, amb motiu i una acció; vençudes a Tasques.
- R4 El dia: línia del temps proporcional amb carrils dinàmics, temps fet, calendari, «ara», conflictes calculats al
  servidor i vista Llista equivalent; agenda textual al mòbil.
- R5 Replanificar des d'Avui: moure, canviar durada, programar, passar a un altre dia, treure del dia, reprogramar el
  passat i moure el restant d'un bloc començat; arrossegar, teclat i diàleg equivalents; desfer.
- R6 Tasques d'avui per urgència amb estat i prioritat editables; llista ràpida, objectius i clients.
- R7 La teva setmana i L'equip avui (admin) amb Unovis i alternativa textual completa.
- R8 Tot per API i MCP: `GET /today` ampliat, `GET /today/team`, l'acció atòmica sobre el restant d'un bloc.

## Constraints

- Permisos al servidor; àrea personal i llista ràpida invisibles per a altres; imports només amb economia; res al portal.
- Venciment ≠ bloc ≠ sessió: replanificar mai toca el temps registrat ni el temporitzador.
- El comptador del navegador només pinta l'hora del servidor; cap estat del dia es calcula només al navegador.
- Els esdeveniments del calendari extern no es mouen des d'Avui. Sense control de presència.
- Sense dependències noves més enllà d'Unovis (ja aprovada a la v0.29.0).

## Dependencies

- Planificació amb blocs i `version` (v0.15.0), calendari ocupat (v0.8.0), temporitzador, capacitat i jornada
  (v0.19.0), llista ràpida i objectius, propostes (v0.7.0), sol·licituds, pipeline, assistent (v0.21.0–v0.24.0),
  salut dels projectes (v0.30.0) per a «en risc», Unovis (PR #6, v0.29.0).
