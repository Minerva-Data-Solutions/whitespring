# Tauler de tasques per estat

## Version

**v0.13.0** (CONFIRMAT pel propietari, 2026-11-18): és el punt 6 del backlog. Es fa servir la fitxa de tasca i l'editor de blocs de la v0.12.0 per obrir les tasques i afegir-hi coses, i el patró de moviment del kanban de clients (v0.10.0).

## Plan

- Mapa: [task-board](../plans/task-board/map.md) · Forge: tiquets locals
- Spec: [specs/task-board.md](../specs/task-board.md)

## Description

- **Un tauler per estat** a la pestanya «Tauler» del projecte i com a vista «Tauler» a Tasques, amb filtres de projecte, persona i «les meves». Hi ha cinc columnes obertes, i Feta i Cancel·lada queden plegades.
- **Moure les tasques** arrossegant-les a una altra columna, o amb el menú «Mou…» des del teclat o el mòbil. Clicar una tasca obre la fitxa.
- **Un minimapa** sota el tauler, quan el tauler no hi cap, per desplaçar-lo sense trackpad: s'arrossega o es clica, i té botons per a cada estat. Al mòbil, una columna alhora amb pestanyes d'estat.

## Value

L'estat de la feina d'un projecte, o de tot l'equip, es veu d'un cop d'ull i es canvia amb un gest. Es pot fer amb el ratolí, amb el teclat i al mòbil, i ningú depèn d'un trackpad per desplaçar un tauler ample.

## Primary User Stories

1. Com a persona de l'equip, a Tasques poso «Tauler» i «les meves», i veig la meva feina per estat amb els venciments i les hores.
2. Com a responsable d'un projecte, arrossego una tasca d'«En curs» a «En revisió» i la resta de l'equip ho veu.
3. Com a persona que fa servir el teclat, moc una tasca amb «Mou…» i sento on ha anat; el focus és a la targeta.
4. Com a persona amb ratolí sense trackpad, arrossego el minimapa per arribar a «En revisió».
5. Com a agent, llegeixo el tauler per API (`GET /task-board`) i moc tasques amb `PATCH /tasks/{id}`, com fins ara.

## Requirements

- R1 Tauler al projecte i a Tasques, amb filtres i permisos al servidor ([02](../plans/task-board/decisions/02-on-viu-el-tauler-i-que-mostra.md)).
- R2 Columnes: cinc obertes, i Feta i Cancel·lada plegades amb les de les 2 últimes setmanes. Targeta amb persona, venciment, prioritat, hores, projecte, subtasques i objectiu ([02](../plans/task-board/decisions/02-on-viu-el-tauler-i-que-mostra.md)).
- R3 Moure arrossegant o amb «Mou…», amb anunci, focus a la targeta, 409 que la torna al seu lloc, ordre fix, i estats especials com ara ([03](../plans/task-board/decisions/03-moure-i-ordenar-targetes.md)).
- R4 Minimapa: miniatures, rectangle de la part visible, botons per estat; només quan el tauler no hi cap; al mòbil, pestanyes ([04](../plans/task-board/decisions/04-minimapa.md), [01](../plans/task-board/decisions/01-taulers-per-estat-en-eines-comparables.md)).
- R5 Tot operable per API i MCP: el tauler és un endpoint, i moure és el `PATCH` de sempre.
- R6 Compleix A19 (axe, teclat, alternativa d'un clic a l'arrossegament segons WCAG 2.5.7, focus no tapat segons 2.4.11, objectius de 24 px).

## Constraints

- Permisos al servidor: el tauler només mostra tasques de projectes visibles, i l'àrea personal només la veu el seu propietari. Res al portal.
- Canvis d'estat amb `version` i els esdeveniments i auditoria d'ara. No hi ha cap ordre manual nou.
- Desconegut ≠ zero: una tasca sense estimació mostra només les hores, mai cap percentatge.
- No es fa servir cap biblioteca nova: arrossegament HTML5 natiu, com al pipeline.

## Dependencies

- Fitxa de tasca i editor de blocs (v0.12.0), kanban de clients (v0.10.0, patró «Mou…»), temporitzador (v0.1), objectius (v0.11.0).
