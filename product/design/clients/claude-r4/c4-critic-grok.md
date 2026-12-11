Scores: UI 9.1 · UX 8.7 · Claredat 8.6 · Llegibilitat 9.0 · Global 8.9

Revisat `claude-r4.html`, les captures `r4-*.png` i un pas headless (390 i 1440, admin / finances / membre). El rebuig de `scrollTo(0, 0)` després de cada salt d'etapa continua sent raonable: en tornar d'En conversa, `scrollY` és 0, la columna queda a `left: 16` i el focus al nom. La columna del costat ja no treu el nas (`[data-stage="talking"]` a `left: 390`). Les dues piles, el dia en català, «Avui», el menú del pas, el cap de setmana, la nota a Activitat i el retorn al Kanban del telèfon estan fets. El que encara impedeix el 9 és un filtre que amaga el client que has d'actuar, una oferta que diu dos números per a un sol enviament, i «Cancel·la» que perd el focus.

## Mantenir

1. **Targeta del Kanban en tres blocs, amb el pas sencer.** Nom com a enllaç, «Completa» només si el pas és endarrerit o d'avui, «Planifica'n un» al buit, «10 dies a l'etapa» al peu, «Projecte per preparar» quan toca, cap import a la targeta. A 390 la columna fa 358 px i la següent comença a 390: es llegeix l'import sencer o no es llegeix. El membre no veu euros. «Més» és a la capçalera i, al telèfon, el servei actiu és la xip «Formació ×».
2. **Fitxa en dues piles, i Facturació que no suma dues vegades.** «Per preparar · N» i «Obertes · N»; «Cap oferta oberta.» només amb les dues buides. En guanyar la idea de Clínica Dental Mar queden «Per preparar · 2» i la pestanya diu «2 per preparar», sense estat buit. «Per vèncer» 120 € i «Vençut» 5.550 € separats. Finances veu la pestanya en lectura; el membre no la veu i el pla li queda en %.
3. **Dates, «Avui» i el retorn.** «Planifica» neix «dl. 14 des.»; si es buida, el diàleg es queda amb «Tria el dia.» i el focus al camp. «Completa» neix buit. Un client mogut avui diu «A l'etapa des d'avui». Un dissabte 12 cau a «Aquesta setmana · fins al dg. 13». «‹ Clients» torna a la columna, al scroll i al nom.

## Defectes (per impacte)

1. **El filtre de servei amaga el client que té un projecte per preparar.** `filtered()` només mira ofertes en idea o enviades. Amb «Desenvolupament a mida» el tauler es queda en Gestoria Ribes. Clínica Dental Mar, amb «Manteniment anual de l'app» guanyada i sense projecte (la xip verda del Kanban), desapareix. El recompte de columna ha de seguir sent idea + enviada; el filtre no.
   **Canvi:** el servei encaixa si alguna oferta oberta o de `toPrepare` el té. Després, «Desenvolupament a mida» mostra Gestoria Ribes i Clínica Dental Mar. La suma de la columna no canvia.

2. **«Enviada · 2 des.» i «Enviada fa 9 dies» són el mateix fet amb dos números.** A Forn Sant Pere la xip diu el dia del mes sense dia de la setmana (`day()`, «2 des.») i la línia de sota repeteix l'enviament com a «fa 9 dies». Un 2 al costat d'un 9 es llegeix com una contradicció. La resta de la UI escriu «dc. 2 des.».
   **Canvi:** la xip usa `wday` («Enviada · dc. 2 des.», i el mateix a «Guanyada · dc. 9 des.»). Treu «Enviada fa N dies» de `.ofacts`. Queda «prevista per al gener · 40 h estimades».

3. **«Cancel·la» de «Perdut» deixa el focus al `body`.** Escape sí que torna al «Mou a» de Taller Mecànic Duran. El clic a «Cancel·la», i `dialog.close()`, no: `document.activeElement` és `body`. El `close` buida el diàleg mentre el clic encara és al botó que acaba de treure del DOM, i el focus que posa `refocus` es perd en acabar l'esdeveniment.
   **Canvi:** desa el selector i crida `refocus` dins `requestAnimationFrame` (quan el clic ja ha acabat). Després de «Cancel·la» a Bodegues Ferrer, `document.activeElement` és `#card-c12 .kc-move`. El mateix per al botó, no només per a Escape.

4. **A la llista, la xip de Forn Sant Pere es parteix pel mig.** Fa 38 px d'alt: «2 ofertes ·» queda a dues línies, «6.400 €» a una altra alçada i «+ 1 sense import» també partit. El `white-space: normal` del `.chip` talla els fragments.
   **Canvi:** la cel·la, sense xip que parteixi, en dues línies com el valor de columna: «6.400 €» i, a sota, «2 ofertes · 1 sense import».

5. **Al telèfon, el nom del pas següent parteix.** A Forn, «dt. 22 des. · Núria Vidal» fa 39 px (Laia Puig, 24) perquè «Completa…» deixa la meta a 169 px. El cognom baixa sol.
   **Canvi:** per sota de 760 px, `.osteps li` posa `.tx` al 100% de l'amplada i `.row-acts` a la fila del títol. La meta es llegeix en una sola línia.

6. **Al telèfon, «Més» és la pàgina actual.** La barra marca `aria-current="page"` a «Més» a Clients. Al shell real, «Més» és un botó del calaix i només es marca obert; Clients no és «Més».
   **Canvi:** «Més» és un `button` sense `aria-current`. El títol «Clients» és l'únic que diu on ets.

## Preguntes per al propietari

Cap.
