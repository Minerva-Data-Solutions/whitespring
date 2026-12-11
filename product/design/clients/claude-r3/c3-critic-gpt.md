Scores: UI 9,2 · UX 8,5 · Claredat 9,0 · Llegibilitat 9,1 · Global 8,9

## Mantenir

- Al Kanban, conservar el nom com a enllaç, l’acció sobre el pas urgent i els dies a l’etapa. A 390 px té sentit rebutjar el salt vertical forçat en canviar de columna. El paginador ja identifica l’etapa.
- Conservar el filtre de servei visible quan està aplicat, els recomptes filtrats i la llista mòbil amb etapa i dies llegibles.
- Conservar el resultat del pas a Activitat, la separació entre ofertes obertes i guanyades pendents de projecte, i l’agrupació del cap de setmana dins la setmana en curs. Són correccions concretes de la ronda 2.

## Defectes (per impacte)

1. **Planificar permet desar un pas sense data i el classifica com a endarrerit.** En Chromium, a «Planifica», he escrit «Visita», he buidat «Quan» i el formulari ha desat el pas amb la data buida. La classificació el situa abans d’avui i el càlcul de dies rep una data invàlida. Fer «Quan» obligatori en planificar, mantenir el diàleg obert i enfocar el camp si falta. En completar un pas, aplicar la mateixa validació si s’ha escrit un pas següent. Ara aquest segon recorregut assigna el 18 de desembre si s’esborra la data.
2. **Tornar de la fitxa perd el lloc al Kanban mòbil.** A 390 px he passat de Potencial a En conversa, he obert una fitxa i he tornat al Kanban. El paginador i el tauler m’han retornat a Potencial, «1 de 6». Desar l’etapa i la targeta en obrir la fitxa. En tornar, recuperar la columna i el focus sobre el nom del client, mantenint el desplaçament vertical.
3. **«Accions» d’un proper pas anuncia opcions que no es poden triar.** El botó dels tres punts només mostra un avís amb «Edita · Converteix en tasca · Cancel·la el pas». Això impedeix revisar fins i tot una reprogramació ordinària. Obrir un menú ancorat a la fila, permetre seleccionar «Edita», canviar «Quan» i mostrar el pas al grup corresponent. Escape ha de retornar el focus al botó de la fila.
