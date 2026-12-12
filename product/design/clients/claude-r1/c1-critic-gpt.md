Scores: UI 8,4 · UX 6,4 · Claredat 7,6 · Llegibilitat 8,5 · Global 7,4

## Mantenir

- A les targetes, el nom i el proper pas es poden llegir d’una ullada. «Endarrerit» combina text, data i icona, i «Planifica’n un» és just on es detecta el buit.
- Conservar el menú «Mou a» amb selecció per teclat, a més de l’arrossegament.
- Conservar l’entrada a Comercial i les pestanyes de la fitxa. Permeten passar del seguiment als projectes sense recórrer tota la pàgina.

## Defectes (per impacte)

1. **La fitxa canvia de client.** A 390 px he obert «Bodegues Ferrer» i la capçalera de destinació deia «Forn Sant Pere». El Kanban, la llista i els propers passos comparteixen una fitxa fixada al primer registre. Resoldre el client per l’identificador seleccionat, inclòs el clic al cos de la targeta. Filtrar també projectes, factures i accions per aquest identificador. Verificar-ho amb dos clients diferents, un sense dades comercials.
2. **«Perdut» és inaccessible al Kanban de mòbil.** El selector permet marcar l’etapa, però la columna plegada i el seu únic botó d’obertura tenen display:none. En tocar «Perdut», desplegar la columna abans de desplaçar-s’hi. Sincronitzar el selector amb l’etapa visible també quan es llisca amb el dit. Verificar que una targeta moguda a «Perdut» es pot tornar a trobar.
3. **L’oferta enviada sembla guanyada abans de decidir-ho.** El botó «Guanyada: prepara el projecte» barreja un resultat comercial i una acció posterior. El recorregut gràfic acaba sempre en «Guanyada». Mostrar l’estat vigent una vegada, oferir «Marca com a guanyada» i «Marca com a perduda» quan està enviada, i presentar «Prepara el projecte» quan ja està guanyada. Fer visible el canvi d’estat al prototip.
4. **El botó «+» queda sense nom accessible al telèfon.** La regla mòbil amaga el text «Nou client» amb display:none. Posar el nom accessible al botó o ocultar el text només visualment. Comprovar que la llista de botons del lector de pantalla anuncia «Nou client».
5. **«10 dies» al peu de la targeta sembla una dada del responsable o del venciment.** Escriure «10 dies en etapa» al mateix lloc. Així es distingeix de la data del proper pas fins i tot en llegir una targeta aïllada.
