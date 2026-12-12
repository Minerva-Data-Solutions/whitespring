**UI 6,5 · UX 5 · Claredat 6 · Llegibilitat 6,5 · Global 6/10**

Compleix l’estructura exigida: dues columnes de **520 px d’alçada**, vençudes i avui separats del futur, agrupació per dia, controls conservats, objectius en taula ampla, setmana i equip en paral·lel i columnes completes apilades a 390 px. Metacontingut obligatori present. CSS i gestors d’interacció revisats a `../gpt.html`.

Defectes, per impacte:

1. **Planificar pot ocultar la mateixa planificació.** Admet blocs fora de les 08–19 h, que queden retallats, i solapaments que se sobreposen a la mateixa pista. **Correcció:** ampliar l’interval visible segons els blocs i distribuir coincidències en subfiles; advertir del solapament abans de desar.

2. **El futur mòbil queda reduït a una escletxa.** Les cinc tasques fixes consumeixen gairebé tota la columna; l’últim CSS elimina el límit de `.pin`, de manera que amb més contingut el futur pot desaparèixer. **Correcció:** reservar-li almenys 120 px dins dels 520 px i limitar l’alçada de `.pin`, amb desplaçament propi quan calgui.

3. **La cronologia obliga a obrir blocs per entendre’ls.** «Preparar el ll…», «08.00–…» i el marcador 09.45 enganxat al 10 dificulten llegir la jornada. **Correcció:** marcador en una franja separada i detall accessible amb títol i hores en seleccionar cada bloc, mantenint les tres pistes.

4. **Reprogramar degrada la prioritat visible.** El gestor substitueix tot el metatext amb `textContent` i elimina el ressaltat de «Prioritat alta». **Correcció:** actualitzar exclusivament un element dedicat al bloc, preservant prioritat i projecte.

5. **Controls mòbils massa petits i ambigus.** «＋» i «↻» de 32 px no expliquen prou bé programar/reprogramar. **Correcció:** àrea tàctil de 44 px i icones de calendari coherents, conservant checkbox, estat i acció.

6. **Massa aparença de formulari repetitiu.** Contorns, selectors arrodonits i botons competeixen amb les tasques; «Ara» i la capçalera dupliquen el temporitzador. **Correcció:** suavitzar vores dels controls secundaris i reservar l’èmfasi per «Comença», sense retirar controls ni metacontingut obligatori.

**Veredicte:** composició correcta, però encara costa massa identificar què fer i comprovar on encaixa. El següent salt ha de venir del recorregut de planificació, no de més decoració.