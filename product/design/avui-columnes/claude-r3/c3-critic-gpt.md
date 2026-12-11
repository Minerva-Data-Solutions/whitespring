Scores: UI 9.2 · UX 8.4 · Claredat 8.8 · Llegibilitat 9.2 · Global 8.8

## Mantenir

- Les zones independents i el recompte específic de cada grup. He repetit la prova de teclat i de «N més» a 390, 1024, 1180 i 1440 px. Passa en dia normal i carregat. A 390 × 844 el peu acaba a la vora superior de la barra inferior i el focus queda visible als 251 passos de teclat del cas carregat.
- Té sentit reservar una fila sencera del dia vinent encara que calgui anunciar «1 tasca d’avui més». Mantindria també els noms de projecte llegibles i els formats de progrés acordats.
- El selector conserva el canvi al registre de mostra i el diàleg reinicia el resultat quan s’obre. Cal preservar aquestes correccions de la ronda anterior.

## Defectes (per impacte)

1. **Una tasca feta encara demana feina.** Marca una vençuda que ofereixi «Programa». El títol queda ratllat però la fila encara mostra l’estat anterior, compta com a vençuda i permet programar-la. En completar-la, elimina-la del recompte pendent, mostra «Feta» i retira «Programa» mentre sigui visible per poder desfer l’acció. En reobrir-la, recupera i anuncia l’estat real desat.
2. **«Programa» pot assignar una hora ocupada.** El calendari de la mostra marca «Ocupat» de 15 a 16 h, però la segona programació assigna les 15 h. Després d’esgotar la llista, totes reben les 18 h. Calcula el primer interval lliure d’una hora a partir dels blocs de la mostra, reserva’l i actualitza la franja del dia. Quan no hi quedi cap hora, indica-ho a la fila.
3. **Les dues accions principals dels objectius quantitatius no completen el recorregut.** A «Tancar tres clients nous», «+1» deixa el progrés a 1 / 3. A «Formació en accessibilitat», «Tanca l’objectiu…» apunta a l’inici de pàgina. Fes que «+1» actualitzi valor i barra i anunciï el resultat. Obre el tancament de la mostra amb opcions de confirmar i cancel·lar i actualitza la llista després de confirmar.
