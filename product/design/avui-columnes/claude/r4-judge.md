SCORES: UI 7 · UX 6 · Clarity 7 · Readability 7 · Overall 6

La composició és sòlida, però encara obliga una persona ocupada a gestionar massa desplaçaments i massa text secundari. El problema principal no és estètic: és haver promès que «Avui» sempre quedarà sencer dins d’una caixa on, al mòbil, no hi cap.

**El layout del propietari es respecta en ordre, amplades i distribució:** dues llistes iguals, objectius a tota l’amplada i setmana/equip al final; al mòbil, tot apilat. **No es pot donar per seguit exactament en comportament.** Les captures no demostren el scroll independent, la fixació de grups, el recompte dinàmic ni l’accessibilitat. A més, la garantia de mantenir tot «Avui» visible falla amb prou tasques, especialment al telèfon.

1. **El matí complicat està resolt només per a l’escriptori.** Cinc tasques com les del mòbil, amb títols llargs i diverses línies de metadades, no caben amb el peu i els 100 px reservats al futur. Plegar «Vençudes» no ho arregla. **Canvi:** definir explícitament el desbordament d’«Avui»: quan supera l’espai disponible, aquesta zona també ha de desplaçar-se amb la capçalera fixa. Això requereix reconèixer una excepció al requisit; no vendre «Avui sempre sencer» com a resolt.

2. **Les dues llistes acumulen zones de desplaçament difícils d’interpretar.** La ratlla abans de «Demà» separa contingut, però no explica prou què queda fix i què es mou. El retall inferior ajuda; no resol l’orientació. **Canvi:** mantenir una vora inequívoca entre la zona fixa i la desplaçable, aplicar el fade només quan queda contingut ocult i fer cada regió desplaçable accessible amb teclat i nom propi. Validar-ho en un prototip, inclòs el focus que travessa la separació.

3. **«10 tasques més» promet revelar contingut, però només desplaça una llista.** No queda clar si són tasques carregables, plegades o fora de pantalla. **Canvi:** al peu esquerre, escriure «10 tasques més avall» i portar la primera fila completament oculta a la vista. Actualitzar el recompte en desplaçar-se i retirar el control quan arriba a zero.

4. **Al mòbil, la informació competeix amb un selector massa ample.** «Fruites Serra · …» i «Vall Fosca · Estu…» deixen context gairebé inútil mentre l’estat ocupa bona part de la fila. **Canvi:** donar al selector amplada segons el contingut, amb una àrea tàctil suficient; posar client/projecte en una línia completa quan no hi càpiga. Reservar l’el·lipsi per a aquesta línia completa. Les notes prometen aquesta baixada de línia, però les captures no l’apliquen consistentment.

5. **«sense bloc · Programa» repeteix la mateixa informació.** És soroll especialment car al telèfon. **Canvi:** conservar «Programa» i eliminar «sense bloc» de la fila; el nom accessible pot ser «Programa un bloc per a [tasca]». Es manté l’acció existent i s’escurça la lectura.

6. **L’estat buit converteix dues caixes en gairebé una pantalla desaprofitada.** L’alçada fixa és una decisió del propietari, per tant no toca eliminar-la. **Canvi:** aprofitar les capçaleres per explicitar l’horitzó: «Propers 14 dies» i el rang de dates. Ara el límit temporal només s’explica quan no hi ha res.

7. **La jerarquia dels contorns és massa uniforme, sobretot en clar.** Targetes, selectors i botons reclamen una atenció semblant. **Canvi:** suavitzar els separadors interiors i els marcs estructurals; reservar el contorn més fort, el focus indigo i l’ombra dura per als controls.

Els gràfics expliquen bé jornada, excés i indisponibilitat sense dependre només del color. No hi veig estilització d’IA significativa dins l’àmbit revisat. El que sobra és microtext i competència visual, no decoració.