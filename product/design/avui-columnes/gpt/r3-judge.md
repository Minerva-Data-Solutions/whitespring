**UI: 6/10 · UX: 4/10 · Claredat: 6/10 · Llegibilitat: 6/10 · Global: 5/10.**

L’estructura funciona; el recorregut de planificació encara genera dubtes. Contrastat amb el CSS i els gestors d’interacció de `../gpt.html`, sense exigir integració de producció.

**Compleix:** dues columnes de **520 px d’alçada**, vençudes/avui separats del futur desplaçable, futur agrupat per dia, columnes completes consecutives a 390 px, objectius en taula ampla i setmana/equip en paral·lel a escriptori. Prioritats i metacontingut obligatoris presents; registre desplegable i canvi de tema implementats.

Defectes, per impacte:

1. **Programar una tasca futura proposa avui.** El formulari sempre arrenca el 14/12 a les 10.30, independentment del grup. **Correcció:** inicialitzar la data amb el dia de la tasca, conservar-ne el venciment i mostrar el bloc resultant amb data i interval complet.

2. **Les tasques ja planificades no es poden reprogramar.** Les que neixen amb «Bloc 10.30» no tenen botó; els blocs de la cronologia només ofereixen un `title`. **Correcció:** conservar «Reprograma» en totes les tasques amb bloc i obrir el mateix editor des de la cronologia, amb clic i teclat.

3. **La cronologia mòbil deixa de ser una eina útil.** «Revi…», «O…» i «11…» no permeten decidir. A més, ocultar hores amb `display:none` redistribueix les etiquetes: el 18 acaba sobre l’extrem corresponent a les 19. **Correcció:** mantenir les coordenades temporals, donar una amplada mínima al conjunt i desplaçament horitzontal sincronitzat; detall accessible en tocar cada bloc.

4. **«Ara» no permet començar.** Mostra una tasca sense temporitzador, mentre «Reprèn» no identifica què reprendrà i no té gestor. **Correcció:** «Inicia aquesta tasca» i estat local coherent de temporitzador actiu/aturat. És un recorregut demostrable de maqueta.

5. **L’atenció queda desactualitzada.** Completar elements modifica els comptadors de columna, però «Necessita atenció · 3» continua igual. **Correcció:** recalcular-lo i dirigir l’enllaç als pendents que el justifiquen.

6. **Massa soroll uniforme.** «Normal» repetit, controls amb el mateix pes i noms genèrics fan olor de mostra artificial. **Correcció:** mantenir totes les prioritats, però en una posició constant i discreta; destacar l’alta i donar més pes al títol que als controls. Fer coherents els exemples d’«Ara», tasques i cronologia.

**No l’aprovaria encara:** la composició està resolta; falta que planificar i començar la jornada siguin inequívocs.