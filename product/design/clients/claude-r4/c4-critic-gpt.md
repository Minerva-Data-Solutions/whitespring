Scores: UI 9,3 · UX 8,8 · Claredat 9,1 · Llegibilitat 9,2 · Global 9,0

## Mantenir

- A 390 px, la columna sencera i el paginador identifiquen l’etapa sense mostrar un fragment de l’import veí. És encertat conservar el desplaçament vertical quan es canvia d’etapa i recuperar la columna en tornar de la fitxa.
- A Comercial, «Per preparar» i «Obertes» tenen recomptes propis. Guanyar una oferta deixa clar quin projecte cal preparar.
- Planificar proposa el proper dia laborable. Completar deixa el següent pas en blanc i, si se n’escriu un, exigeix una data. El menú de cada pas ja permet editar-lo.

## Defectes (per impacte)

1. **Reprogramar una trucada esborra l’hora.** «Trucar al Pere» té hora, 12.30 h. «Edita el pas» mostra només el dia i, si es canvia, elimina l’hora. Incloure un camp «Hora (opcional)» amb les 12.30 h carregades. Conservar-les en canviar de dia i permetre modificar-les o buidar-les explícitament.
2. **Completar un pas trenca el recorregut de teclat.** En Chromium, després de confirmar «Marca’l com a fet» des de Propers passos, el focus queda al cos de la pàgina. En tancar el diàleg, enfocar l’acció principal del pas següent de la llista, o el títol de la secció si queda buida. A la fitxa, enfocar el nou proper pas o «Planifica’n un».
3. **«Etapa següent» perd el focus al primer salt.** A 390 px, passar de Potencial a En conversa deixa el focus al selector central «2 de 6». Prémer Retorn una altra vegada obre el menú en comptes d’avançar a Proposta. Després d’actualitzar el paginador, enfocar primer la mateixa fletxa si continua habilitada. Reservar el selector central per a l’extrem on la fletxa es desactiva.
