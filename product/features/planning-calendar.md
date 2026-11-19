# Calendari de planificació

## Version

**v0.15.0** (CONFIRMAT pel propietari, 2026-11-19): són els punts 3 i 4 del backlog. Es construeix sobre la graella pròpia de Planificació, l'inici de jornada de la v0.14.0 i la fitxa de tasca de la v0.12.0.

## Plan

- Mapa: [planning-calendar](../plans/planning-calendar/map.md) · Forge: tiquets locals
- Spec: [specs/planning-calendar.md](../specs/planning-calendar.md) · Prototip: [05-prototip-calendari.html](../plans/planning-calendar/assets/05-prototip-calendari.html)

## Description

- **Un calendari més clar:** vistes de setmana i de dia, blocs amb el títol, l'hora i el projecte, més aire (60 px per hora), la línia d'ara, les hores abans de l'inici de jornada apagades, i s'obre a l'inici de jornada.
- **Pla i realitat junts:** les sessions reals en una franja ratllada al costat dels blocs, i els venciments del dia a dalt de la columna.
- **Crear arrossegant**, com a Google Calendar: en deixar anar surt una finestreta per triar (o crear) la tasca i desar. També amb un clic, amb un cursor de franja al teclat i mantenint premut al mòbil.

## Value

Planificar la setmana costa menys gestos i es llegeix d'un cop d'ull: on va cada hora, què s'ha fet de debò i què venç, sense obrir formularis per a cada bloc.

## Primary User Stories

1. Com a persona de l'equip, arrossego de 10:00 a 12:00 el dijous, escric «pres», trio «Pressupost cuina» i ja tinc el bloc.
2. Com a persona, veig al costat de cada bloc el que vaig fer de debò, i a dalt de cada dia què venç.
3. Com a persona que fa servir el teclat, vaig amb les fletxes fins a dimarts a les 13:00, allargo amb Maj+↓ i creo el bloc amb Retorn.
4. Com a persona al mòbil, mantinc premut sobre una hora per crear un bloc, o la toco i trio la tasca.
5. Com a responsable, canvio a la vista de dia per veure amb detall el dia d'una persona.

## Requirements

- R1 Graella pròpia millorada, sense biblioteca nova; es mantenen el teclat d'ara, un dia alhora al mòbil, l'ocupació i la càrrega ([02](../plans/planning-calendar/decisions/02-biblioteca-o-graella-propia.md), [01](../plans/planning-calendar/decisions/01-calendaris-lliures-i-patrons-de-planificacio.md)).
- R2 Vistes de setmana i de dia; sessions reals, venciments i línia d'ara; s'obre a l'inici de jornada, desplaçable per les 24 h ([03](../plans/planning-calendar/decisions/03-vistes-i-que-mostra.md)).
- R3 Crear arrossegant amb una finestreta (cercador de tasques, crear la tasca, «Més opcions»); sempre un bloc de tasca; els solapaments avisen ([04](../plans/planning-calendar/decisions/04-crear-arrossegant.md)).
- R4 Alternatives sense arrossegar: un clic, el cursor de franja amb el teclat i mantenir premut al tàctil (WCAG 2.5.7) ([04](../plans/planning-calendar/decisions/04-crear-arrossegant.md)).
- R5 Aspecte del prototip: colors per projecte, títol, hora i durada, projecte, 60 px per hora ([05](../plans/planning-calendar/decisions/05-aspecte-i-facilitat.md)).
- R6 Tot operable per API i MCP: el que veu el calendari surt d'endpoints, i crear és el `POST /planned-blocks` (i `POST /projects/{id}/tasks`) de sempre.
- R7 Compleix A19 (axe, teclat, focus visible i mai tapat, 24 px, estats no només per color).

## Constraints

- Venciment ≠ bloc ≠ sessió: les sessions no es mouen des del calendari i un venciment no compta a la càrrega.
- Permisos al servidor: blocs, sessions i venciments només del que qui mira veu; l'àrea personal només la veu el seu propietari; l'ocupació del calendari només intervals. Res al portal.
- Cap dependència nova.

## Dependencies

- Planificació i blocs (v0.1–v0.5), calendari connectat (v0.8.0), fitxa de tasca (v0.12.0), inici de jornada (v0.14.0).
