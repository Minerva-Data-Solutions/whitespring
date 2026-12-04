## Question

Nasty judge (Codex) de la pantalla Avui actual, amb dades del seed i captures d'escriptori i mòbil, clar i fosc, des de la pregunta del propietari: «només entrar, sé què he de fer avui?». Què falta, què sobra, què és poc visual, quina informació no es veu (planificació del dia, urgents, estats, capacitat).

## Done means

Hi ha un asset amb el judici prioritzat (amb fitxer/línia i captures) que les decisions següents poden fer servir.

## Type

research

## Status

closed

## Claimed by

Claude amb Codex (2026-12-04)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Judici fet (2026-12-04): [asset](../assets/02-judici-de-l-avui-actual.md), 8 captures (admin i treballadora, 1440 i
375 px, clar i fosc). **UI 5/10 · UX 4/10** amb el criteri del propietari: «una pàgina de pendents amb un suggeriment
dominant, encara no una vista del dia».

- **P0:** agenda real (línia del temps proporcional amb «ara», durades, solapaments i ocupació del calendari); «Ara»
  decidit al servidor (avui la UI tria el bloc i pot contradir la tasca suggerida); disponible, planificat i registrat
  per separat (desconegut = `null`, sense anells «fet/jornada»); el proper compromís visible sense desplaçar al mòbil;
  la llista ràpida fora del final.
- **P1:** urgències prioritzades al servidor en lloc de sis xips iguals; estat i prioritat a la tasca suggerida; treure
  «Motiu no informat»; objectius compactes; menys repeticions (el conflicte surt en 5 llocs); «Dia de l'equip» a part
  per a l'admin; àrees tàctils de 44 px; ordre del DOM (les decisions arriben massa tard al teclat).
- **Dades que falten:** estat de la tasca als blocs, projecció d'urgències amb àmbit i acció, franges de jornada (avui
  només minuts per dia) i una projecció diària d'equip.
