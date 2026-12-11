SCORES: UI 7 · UX 5 · Clarity 6 · Readability 7 · Overall 6

La composició és ordenada, però el dia complicat revela el problema: la pantalla conserva la geometria sacrificant la feina que necessites veure. Per a algú amb pressa, això pesa més que tenir dues targetes perfectament alineades.

**No segueix exactament l’encàrrec.** Sí que respecta l’ordre dels blocs, les dues columnes iguals d’escriptori, els objectius a tota l’amplada i els dos gràfics inferiors. Al mòbil s’apilen correctament. Però la captura 7 contradiu la reserva mínima anunciada per als dies vinents, i el tractament d’«Avui» no resol prou bé el cas saturat. Les captures tampoc demostren el funcionament dels elements fixos, l’scroll ni l’accessibilitat: les notes són una intenció, no una verificació.

1. **El cas saturat amaga precisament el que has vingut a consultar.** A la captura 7 es veuen les cinc vençudes, però d’«Avui» només el títol i un tros de la primera tasca. El passat s’ha menjat el present. **Canvi:** en aquest estat, fixa una franja amb «Vençudes 5» i «Avui 5», tots dos com a accessos al grup corresponent. Fes que l’àrea desplaci la fila enfocada completament a la vista; cap acció pot quedar sota el retall.

2. **Els dies vinents perden l’espai mínim promès.** A la captura 7, la zona entre el separador de «Demà» i el peu té aproximadament 78 px, no els ~112 px anunciats. **Canvi:** reserva `min-height: 112px` per a aquesta zona i resta l’espai necessari a la zona superior. Mantén els 520 px totals.

3. **El peu no explica què controla.** «11 més a sota» pot referir-se a qualsevol grup. En el cas saturat apareixen dos botons amb dues destinacions de desplaçament diferents, sense una relació visual prou clara. **Canvi:** posa cada control al límit de la seva zona: «Veure 5 tasques més d’avui o vençudes» i «Veure 12 tasques properes». Deixa al peu general només l’enllaç a Tasques. Els recomptes han d’indicar elements encara ocults, no variar ambiguament amb files mig visibles.

4. **Els passos amb clients desaprofiten l’amplada.** «Completa…» queda tallat visualment tot i haver-hi espai entre títol i botó. L’el·lipsi funcional es confon amb truncament. **Canvi:** reserva al botó una amplada que mostri íntegrament «Completa…», sense truncament CSS, i mantén el menú al costat. No canviïs l’etiqueta existent.

5. **La densitat mòbil continua sent pobra.** Una tasca ocupa fins a quatre línies de metadades; la prioritat «Alta» queda sola mentre el projecte es retalla. **Canvi:** agrupa venciment i prioritat en una línia; bloc o «sense bloc · Programa» en una altra; projecte i estat a l’última. Evita salts que deixin una sola dada flotant.

6. **Els gràfics obliguen a consultar dues vegades la mateixa informació.** La setmana ja mostra «9/8» en vermell amb avís i després repeteix «Dimecres: 9 h de 8 h (+1 h)». **Canvi:** conserva el resum explícit i simplifica l’etiqueta de la barra a «9 h». Afegeix «h» també a les altres barres; el marc representa la jornada.

7. **L’accessibilitat encara és una promesa.** **Canvi:** verifica amb teclat cada regió, dona-li nom accessible, focus visible i marge de desplaçament sota les capçaleres fixes. Prova especialment les files parcialment ocultes.

La marca funciona: pedra càlida, contrast contingut i colors d’incidència justificats. No hi veig estilització d’IA gratuïta dins dels blocs revisats. El defecte principal és d’interacció, no d’estètica.