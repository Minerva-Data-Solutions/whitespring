Scores: UI 8.7 · UX 7.5 · Claredat 7.8 · Llegibilitat 8.6 · Global 8.1

## Mantenir

- Contorn del termini, franja interior i recompte adjacent. El canal lateral evita que el recompte salti de lloc quan el termini toca la vora. Conserva «Sense dates» i el rombe per a una entrega sense inici dins la finestra.
- Equip agrupa per qui ha d’actuar, identifica les revisions i marca les incidències amb vora, icona i text. El desplegable del projecte identifica el revisor al text i conserva el responsable a la columna de persona. És una distinció coherent.
- A 390 px, la primera targeta comença a 302 px. Les dues mostres de la llegenda són suficients aquí. El diàleg natiu retorna el focus a la tasca amb Escape i ja prescindeix de «Comença».

## Defectes (per impacte)

1. **Els enllaços que completen el recorregut queden morts.** «Obre la tasca» manté el diàleg obert i «Obre el projecte» queda interceptat pel mateix gestor. Una ruta escrita a l’HTML amb un id fictici no resol el recorregut. Fes que els dos enllaços obrin un detall de mostra amb l’id seleccionat i una acció per tornar al context anterior. A 390 px, «Més» també ha de permetre tornar de Tasques a Projectes, amb un enllaç funcional al menú.
2. **La franja retallada encara es pot llegir com un percentatge petit.** A desembre–abril, «Web i botiga en línia» mostra un tros sòlid de 8 px al costat de «4 de 10 fetes». Té el mateix aspecte que una franja proporcional curta. «Comença el 20 d’oct.» explica el retall del termini i la mateixa frase apareix encara que part de la franja sí que sigui visible. Mantén el recompte i la franja a escala quan és visible. Quan queda completament fora, dona al cap de la franja un senyal de continuació propi, com un extrem amb fletxa cap a l’esquerra, i indica «La franja de tasques fetes queda abans dels mesos visibles» en enfocar el projecte i al text accessible. Això evita repetir una frase llarga a cada fila.
3. **El rombe pot situar una entrega al mes equivocat al telèfon.** A febrer–juny, «Identitat visual» té entrega el 29 de gener i el rombe es dibuixa al 0%, sota febrer. A la vista d’escriptori ja es comprova si el venciment cau dins la finestra. Aplica la mateixa comprovació a la targeta mòbil i substitueix la pista per «Entrega fora dels mesos visibles» quan correspongui. Inclou-ho també al text accessible del projecte sense inici.
4. **Canviar de mes recrea la regió viva.** Cada clic substitueix el node amb `aria-live` alhora que n’insereix el nou text. Al mòbil també s’amaga l’eix al lector, de manera que l’anunci automàtic és poc fiable. Mantén un node persistent amb `role="status"` i actualitza’n el text després de moure la finestra, amb el focus conservat al botó que s’ha activat.

Verificat amb el codi, les captures de la ronda 3 i Chromium headless a 390 i 1440 px. L’anunci del rang queda pendent de prova directa amb lector de pantalla.
