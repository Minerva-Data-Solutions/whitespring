Scores: UI 8.5 · UX 6.6 · Claredat 7.1 · Llegibilitat 8.1 · Global 7.4

## Mantenir

- Barra de termini amb contorn, banda interior proporcional a tasques fetes i recompte explícit. El rombe per a una entrega sense inici evita inventar una durada.
- A Equip, una fila per persona, «Per revisar» i «Preparada» visibles i dates en una línia pròpia al mòbil. El coral identifica incidències amb text i icona. Els colors i les vores encaixen amb el brutalisme suau de Whitespring.
- El desplegable dins del projecte conserva el context i permet comparar les tasques amb el termini sense sortir de la vista.

## Defectes (per impacte)

1. **Canviar de mes altera la lectura del progrés.** A desembre–abril, «Web i botiga en línia» sembla al 0% i alhora diu «4 de 10 fetes». El xebró genèric indica que el termini continua, però no explica on ha quedat la banda. Mantén la banda a escala i marca explícitament «Banda fora de vista ←» quan tota la part feta queda retallada. Reserva un lloc fix per a «4 de 10 fetes», també quan la barra toca una vora o el termini sencer queda fora de la finestra. En mòbil, conserva el recompte a la capçalera i aplica la mateixa regla de retall al gràfic.
2. **La fitxa de tasca perd el focus i presenta accions sense resposta.** En Chromium a 390 px, Tab surt de la fitxa després d’«Obre la tasca» i arriba a «Pausa» al fons. Escape tanca la fitxa sense tornar a la tasca. «Obre la tasca» i «Obre el projecte» acaben a un enllaç buit i «Comença» apareix fins i tot en tasques bloquejades o pendents de revisió. Fes servir un diàleg modal natiu, restaura el focus pel botó d’origen visible amb un identificador estable i dona un destí navegable als dos enllaços dins la maqueta. Retira «Comença» d’aquesta previsualització.
3. **El projecte i Equip donen referències diferents sobre qui ha d’actuar en una revisió.** «Textos legals de la botiga» apareix sota Laia a Equip, mentre el desplegable del projecte només mostra Jordi. A les files «Per revisar», identifica «Revisora: Laia Puig» i etiqueta Jordi com a responsable. Quan falti revisor, mostra «Sense revisor» al costat del responsable. Anuncia la mateixa distinció al nom accessible de la tasca.
4. **A 390 px, el primer projecte comença cap als 418 px.** Les cinc entrades de la llegenda i el rang redundant amb l’eix consumeixen espai abans de la primera fila. Deixa a la vista les dues mostres que expliquen la barra i la banda, passa la resta a un botó «Llegenda» i escurça el rang a «oct. 26 – febr. 27». Conserva l’eix fix i comprova que la primera targeta comença abans dels 340 px.
5. **Al mòbil, «Només incidències» manté una columna que pot quedar buida mentre hi ha incidències a l’altra.** Quan l’estat seleccionat queda a zero, mostra un missatge explícit amb un botó que porti a l’altre estat quan tingui resultats. Si el total és zero, mostra «No hi ha incidències». A Equip, limita el recompte i el filtre al mateix conjunt de tasques actives que mostren les dues columnes, i exclou explícitament les cancel·lades de les vençudes.

Verificat amb les captures finals, el codi i Chromium en mode headless. Els anuncis del lector de pantalla queden pendents de verificació directa.
