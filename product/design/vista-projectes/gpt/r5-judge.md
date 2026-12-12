**Valoració:** coherent i sobri, però el cronograma es llegeix millor que la feina pendent. La vista de tasques dedica massa espai a cel·les buides i no deixa clar de qui és el torn.

| Aspecte | Nota |
|---|---:|
| UI | 7/10 |
| UX | 5/10 |
| Claredat | 6/10 |
| Llegibilitat | 7/10 |
| Global | 6/10 |

**Defectes, per ordre d’impacte**

1. **Responsable no vol dir torn actual.** Agrupar per persona explica qui té assignada una tasca, però «Connectar el calendari · Bloquejada» no explica qui l’ha de desbloquejar. **Solució:** mostrar «Torn de: [persona]» quan es conegui i, a les bloquejades, «Espera: [persona o condició]». Si falta la dada, indicar «Torn pendent de definir».

2. **La matriu de tasques dificulta comparar càrrega i urgència.** Files molt altes, grans buits i «Per fer» dominant la primera columna. A 900 px ni tan sols es veu completament la quarta persona. **Solució:** seccions compactes per persona amb tasques en files; ordre «Bloquejades → En curs → En revisió → Per fer», igual a escriptori i mòbil. Ometre grups buits.

3. **El cronograma mòbil perd la lectura immediata de durada.** Les barres es comparen amb una capçalera llunyana; desapareix la durada explícita i les guies són massa febles. **Solució:** escriure «70 dies · 9 oct. – 17 des.» a cada projecte, mantenir l’eix visible en desplaçar-se i reforçar discretament els límits mensuals.

4. **«Tasques fetes» és precís, però pot semblar progrés total del projecte.** La barra iguala implícitament tasques de pesos diferents. **Solució:** conservar el recompte literal «2 de 5 tasques fetes», amb la barra com a suport secundari. No presentar-lo com a percentatge d’execució ni derivar-lo d’hores.

5. **La interacció queda amagada darrere de chevrons minúsculs.** No és evident si el nom obre el resum o la fitxa, ni si la barra és clicable. **Solució:** nom i barra obren el mateix resum; files de tasques clicables senceres. Al resum, mantenir l’acció explícita «Obre la fitxa del projecte».

6. **Massa informació repetida dins les barres d’escriptori.** Dates, durada, eix mensual i longitud competeixen. **Solució:** posar només «70 dies» dins la barra; dates exactes al resum i en accedir-hi amb teclat. En mòbil, mantenir les dates fora de la barra.

7. **El detall resol poc el bloqueig.** Mostra estat i responsable, però cap causa ni següent acció. «Pendent» al modal i «Per fer» a la vista general introdueixen vocabulari inconsistent. **Solució:** unificar «Per fer» i afegir només la condició de desbloqueig quan existeixi.

8. **Accessibilitat no demostrada.** Les captures no acrediten focus, ordre de tabulació, Escape ni retorn del focus del modal. **Solució:** verificar aquests comportaments, objectius tàctils de 44 px i contrast dels textos secundaris en tots dos temes.

**Encerts:** «Sense dates» respecta la incertesa; estats textuals, absència de diners i paleta continguda. El tema fosc conserva bé la jerarquia. No hi ha estilització d’IA evident; el problema principal és l’estructura de la informació.