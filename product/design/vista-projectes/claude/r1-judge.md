SCORES: UI 7 · UX 5 · Clarity 5 · Readability 7 · Overall 6

Té coherència visual i no fa olor d’IA. Però la decisió central és equivocada: **barrejar calendari i progrés dins la mateixa barra obliga a interpretar allò que hauria de ser immediat.** La llegenda ho explica perquè el gràfic, tot sol, no ho resol.

1. **La barra converteix tasques fetes en una falsa data de progrés.**  
   El límit del farciment sembla una posició temporal comparable amb «Avui». Convida a llegir «anem tard» o «anem bé», encara que les tasques tinguin dimensions molt diferents. A més, dos projectes al 50% mostren quantitats de tinta diferents segons la durada.  
   **Canvi:** deixa la barra temporal sense farciment de progrés. A «Tasques fetes», posa una barra curta d’amplada fixa amb «4/6 fetes». Al mòbil, situa aquest indicador al costat del nom. Elimina la llegenda explicativa del farciment.

2. **La línia temporal no es pot governar.**  
   Mostres quatre mesos, però no queda clar com veure un projecte que dura més, anar al mes següent o tornar al present. Les barres tallades a l’esquerra semblen començar al límit del gràfic.  
   **Canvi:** sobre l’eix, afegeix controls compactes «Anterior», «Avui», «Següent» i el rang visible. Marca qualsevol tram fora de pantalla amb un extrem de continuació inequívoc. Les dates exactes han d’aparèixer en enfocar o desplegar el projecte.

3. **«Sense dates» barreja qualitat de dades amb estat del projecte.**  
   Un projecte pot estar en marxa i no tenir dates. Aquí desapareix del grup on l’usuari el buscaria.  
   **Canvi:** mantén-lo dins del seu estat, amb «Sense dates» a la zona temporal. Elimina aquest grup independent. Replega «Esborranys» per defecte: no ha de competir amb la feina activa.

4. **El desplegable colonitza la pantalla.**  
   Obrir un projecte introdueix fites, responsables, estats, dates, punts i una segona navegació. Un sol desplegable gairebé duplica l’alçada de la taula. Els punts de venciment aporten poca informació que no doni ja la data escrita.  
   **Canvi:** mostra una llista compacta de tasques obertes: estat, títol, responsable i venciment. Treu-ne l’eix temporal i la fila de fites. Conserva «Mostra les fetes» i «Obre el projecte». Fes explícit el control de desplegament; el nom pot obrir el projecte.

5. **La vista Equip dedica massa superfície a massa poca feina.**  
   «Fet aquesta setmana» ocupa gairebé un quart de la taula per mostrar tres elements. Mentrestant, amagues feina pendent darrere de «+1 més». És una mala priorització per a un equip ocupat.  
   **Canvi:** dona més amplada a «Per fer» i «En curs»; converteix les fetes en un resum desplegable per persona. Substitueix «+2 més» per «Mostra les 5 pendents». Ordena explícitament per incidència i venciment.

6. **Al mòbil, la vista temporal perd la seva referència.**  
   Els mesos queden molt lluny després de desplaçar-se. Les petites ratlles i la línia d’avui deixen de tenir una lectura segura. A Tasques, «Fet» també perd el significat «aquesta setmana».  
   **Canvi:** fixa l’eix de mesos sota la capçalera mentre es recorre la cronologia. Mantén «Fet aquesta setmana» com a etiqueta visible del contingut seleccionat.

7. **Hi ha jerarquia visual, però falta demostrar la interacció.**  
   En fosc, vores de targetes i quadrícula tenen poca separació. Les captures tampoc demostren focus, expansió accessible ni equivalència textual.  
   **Canvi:** reforça els límits dels controls i presenta una variant amb focus índigo visible. Especifica botons amb `aria-expanded` i un resum accessible per projecte: dates, tasques fetes i incidències. Sense això, l’accessibilitat és una promesa.