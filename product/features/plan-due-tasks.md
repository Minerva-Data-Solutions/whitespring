# Arrossegar venciments al calendari — brief

## Version

**v0.40.0**: funció nova i petita, només d'interfície, sobre el calendari de Planificació (v0.15.0). No canvia l'API ni
el model de dades.

## Plan

Fast path de pathfinder (sense mapa): el propietari va respondre els dubtes al xat el 2026-12-15. Les decisions són a la
[spec](../specs/plan-due-tasks.md#decisions-locked).

## Description

A Planificació, les tasques obertes que vencen cada dia surten a dalt de la columna, a la fila «Vencen», amb un
triangle. Ara es poden **arrossegar d'aquesta fila al calendari**: en deixar-les anar es crea al moment un bloc d'una
hora d'aquella tasca, a l'hora on cauen. També hi ha un botó «Planifica» al costat de cada venciment, perquè també es
pugui fer sense arrossegar.

## Value

La feina que venç avui és la primera que s'ha de posar a una hora. Ara cal obrir «Nou bloc» i buscar la tasca, que ja
és a la pantalla. Amb arrossegar, planificar el dia són pocs segons i es veu de seguida si encara hi cap.

## Primary User Stories

1. Al matí, arrossego «P1-1 · Revisar…» de la fila «Vencen» d'avui a les 10:00, i queda un bloc de 10:00 a 11:00.
2. Allargo el bloc fins a les 11:30 com qualsevol altre bloc. El triangle continua a dalt i ara hi diu «10:00».
3. Una tasca que venç dijous la deixo dimecres a les 16:00: es planifica dimecres, i continua vencent dijous.
4. Amb el teclat, faig Tab fins al «Planifica» d'un venciment i s'obre «Nou bloc» amb la tasca, el dia i una hora lliure.
5. Al mòbil, mantinc premut un venciment i l'arrossego a l'hora que vull del dia que veig.

## Requirements

- R1 Tots els venciments de la fila «Vencen» es poden arrossegar a qualsevol franja visible del calendari: els de
  qualsevol dia de la setmana i també els endarrerits. També surten els que s'obren amb «+N més».
- R2 En deixar anar, es crea directament un bloc d'**1 h** de la tasca, que comença al tram de 15 min on cau (fins a
  mitjanit, com un clic). Res de finestreta. Si se solapa amb un altre bloc o amb una hora ocupada del calendari
  connectat, surten els avisos de sempre, però el bloc es crea igual.
- R3 Deixar anar fora del calendari, o prémer Esc mentre s'arrossega, no crea res. Un clic sense arrossegar continua
  obrint la fitxa de la tasca.
- R4 El bloc és de la persona que es mira a Planificació, amb els permisos de crear un bloc d'ara.
- R5 El venciment de la tasca **no canvia mai**, encara que el bloc caigui un altre dia. El triangle es queda i hi diu
  l'hora del primer bloc d'aquella tasca a la setmana (amb el dia, si no és el del venciment).
- R6 Cada venciment té un botó «Planifica» que obre «Nou bloc» amb la tasca, el dia del venciment i la primera hora
  lliure de la jornada.
- R7 Al tàctil, l'arrossegament comença després de mantenir premut, com amb els blocs; abans d'això, el dit fa
  desplaçar la pàgina.
- R8 Compleix A19: el botó «Planifica» fa com a mínim 24 px i té el focus visible i un nom accessible amb el títol de
  la tasca. El bloc nou s'anuncia i rep el focus. 0 violacions d'axe a escriptori i a 375 px, en clar i en fosc.

## Constraints

- Només canvia la interfície. El bloc es crea amb `POST /api/v1/planned-blocks`, la ruta que ja fan servir la UI, l'API
  i l'MCP. La regla del venciment (un venciment ≠ un bloc ≠ una sessió) no canvia.
- La fila «Vencen» continua mostrant només el que l'API de tasques deixa veure a qui mira: res de l'àrea personal
  d'una altra persona.

## Dependencies

- Calendari de planificació (v0.15.0): fila «Vencen», crear arrossegant, cursor de franja i «Nou bloc».
