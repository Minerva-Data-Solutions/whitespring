Scores: UI 8.3 · UX 6.8 · Claredat 7.7 · Llegibilitat 7.6 · Global 7.5

## Mantenir

- Les dues columnes de la mateixa alçada, els objectius a tota l’amplada i els dos gràfics al final. L’ordre també es manté a 390 px.
- La pedra càlida, els contorns fins i l’ús del corall amb text i icona per als venciments. La composició encaixa amb el tema fosc real.
- Els recomptes de continuació als dos peus, el text dels estats i les equivalències textuals dels gràfics per al lector de pantalla.

## Defectes (per impacte)

1. **En un matí carregat es perd la visió de la feina immediata.** Amb `?busy=1` es pleguen automàticament cinc vençudes. En obrir-les a 390 px, «Avui» passa a començar fora de la zona visible. A 1440 px en queda el títol al límit inferior, sense tasques visibles. Mantén les dues capçaleres i les primeres files visibles per defecte, amb un límit propi per a cada grup immediat quan calgui. Fes que cada continuació indiqui quantes files queden dins del grup i que el seu control desplaci només aquell grup. Aplica el mateix comportament als passos amb clients.
2. **La continuació falla amb teclat.** A 390 px, activacions repetides de «més avall» deixen el botó encallat a «9 tasques més avall» en el cas carregat i amb moviment reduït. A 1440 px, el focus cau al document quan l’última activació amaga el botó. Desplaça fins a mostrar completament la primera fila pendent, mesura l’espai real sota la capçalera i porta el focus al títol de la fila revelada. Si desapareix el control del peu, conserva aquest focus a la llista.
3. **A 390 px es talla la dada que identifica el projecte.** «Vall Fosca · Estud…» i «Intern · Administra…» comparteixen l’espai amb l’hora i el selector. Posa client i projecte en una línia pròpia a tota l’amplada útil de la fila i permet que ocupin dues línies. Mantén el selector al costat de les dades operatives.
4. **Les accions principals no permeten validar el recorregut al prototip.** En clicar la casella, `aria-checked` continua a `false`. «Programa», «Completa…» i el menú de passos tampoc obren cap flux. Simula la resposta amb les dades de mostra i verifica el focus després de completar o moure una fila. Per a la casella, amplia l’àrea activa de 22 × 22 px a un mínim de 24 × 24 px al mòbil.
5. **El progrés dels objectius canvia de convenció i perd etiquetes a 390 px.** «3 de 4», «1 / 3» i «4 de 7» exigeixen relectura, i la capçalera desapareix també per al lector de pantalla. Unifica el format «n de m», fes explícita la unitat quan el títol no la dona i conserva les capçaleres semàntiques en la vista estreta. Per a l’objectiu binari, mostra «Pendent» com a estat i «Marca com a fet» com a acció.
