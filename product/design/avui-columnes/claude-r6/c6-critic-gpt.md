Scores: UI 9.2 · UX 8.4 · Claredat 8.9 · Llegibilitat 9.1 · Global 8.8

## Mantenir

- La banda opaca cobreix el projecte i els botons de la fila tallada. Mantindria el desplaçament lliure, els recomptes amb direcció i dates i el focus que deixa la fila sencera. Els límits d’alçada acordats són raonables.
- «Tots els objectius» i «Capacitat de l’equip» ja tenen destinació i retorn. El resultat de tancar un objectiu és breu i la nota es conserva al detall.
- «Propers dies amb hores lliures» descriu bé les dates disponibles a banda i banda del cap de setmana.

## Defectes (per impacte)

1. **Un moviment de 2 px deixa «Vençudes» pràcticament buida.** En Chromium, a 390 × 844 amb el matí carregat, la banda ocupa 94 dels 96 px de la zona quan el desplaçament arriba a 2 px. Hi ha cinc tasques vençudes i només queden 2 px per llegir-les. Conserva la banda opaca i reserva al repartiment d’alçades espai per a la banda màxima i una fila llegible a sota. Comprova aquest primer moviment i el retorn cap amunt dins del límit global acordat.
2. **Els títols semblen enllaços de detall però fan perdre el punt de lectura.** Al mòbil, prémer el primer objectiu m’ha portat de 1.872 px al capdamunt. Els títols de tasca i de pas, els projectes i els clients també tenen com a destinació `#`. Enllaça cada objectiu amb la ruta existent `#/objectius?goal=…`. Per als altres recursos, posa la destinació corresponent o presenta el nom com a text fins que el detall es pugui obrir.
3. **El detall de capacitat barreja setmana i dia.** Sota «Setmana del 7 de desembre», la fila de cada persona calcula «Ple», «Lliure» o «Sobrecarregat» amb hores d’avui. Qui vol redistribuir feina pot llegir-ho com a disponibilitat setmanal. Amb les dades que mostra la maqueta, titula el grup «Avui, 10 de desembre» i expressa les xifres com a hores planificades avui sobre la jornada.
