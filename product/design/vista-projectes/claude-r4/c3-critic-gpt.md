Scores: UI 9.2 · UX 8.6 · Claredat 8.8 · Llegibilitat 9.1 · Global 8.9

## Mantenir

- El contorn del termini, la franja interior i el recompte tenen funcions diferenciades. La punta de continuació resol el retall sense repetir una llegenda a cada fila. Al mòbil, les dues mostres deixen lloc a la primera targeta a 302 px.
- A Equip, la persona que ha de revisar troba la tasca a la seva fila. És encertat conservar el responsable al desplegable del projecte. Els segments del telèfon ja avisen de les incidències que hi ha a l’altre estat.
- Les fitxes de mostra permeten seguir els enllaços i tornar al context. Cal preservar el focus de retorn, el rombe només dins la finestra i l’anunci persistent quan canvien els mesos.

## Defectes (per impacte)

1. **Un projecte amb inici conegut i entrega pendent apareix com a «Sense dates».** El model admet les dues dates per separat. La targeta, el nom accessible i el detall descarten l’inici quan falta l’entrega. Mostra «Inici el 12 de des. · sense data d’entrega» allà on es resumeix el termini i conserva el recompte sense dibuixar una durada. Inclou aquest cas a la mostra.
2. **El menú mòbil pot deixar tota la pàgina inoperable.** Reproduït amb Chromium: obrir «Més» a 390 px i ampliar a 1440 px deixa la pàgina principal amb l’atribut inert mentre desapareix el botó «Tanca». Aplica el comportament del layout real: en passar al menú d’escriptori, tanca el calaix, reactiva la pàgina i deixa el focus a l’enllaç actiu visible.
3. **Al mòbil, el desplegable del projecte amaga les tasques fetes sense indicar com consultar-les.** A «Web i botiga en línia» anuncia quatre fetes i llista sis obertes. Per identificar les quatre cal abandonar la línia de temps. Incorpora el mateix botó «Mostra les 4 fetes» que ja ofereix l’escriptori, amb la llista plegada d’entrada.
