# Whitespring · Revisió UI/UX de tasques i projectes, ronda 6

**UI global 9,1/10 · UX global 9,0/10.** La tasca que recupera la prioritat «Urgent» torna a la llista i al tauler segons el codi. Al mòbil, la captura nova mostra on trobar una coincidència quan la columna actual és buida. Queda una incoherència a la llista global quan es canvia el **títol** d’una tasca amb una cerca activa.

He obert les 18 captures. Les 17 compartides amb la ronda 5 són idèntiques byte a byte. La captura addicional documenta l’estat buit al mòbil. Les conclusions sobre desats, dreceres i focus provenen de la lectura del codi. La revisió s’ha fet sense executar proves ni modificar dades o fitxers del repositori.

## Estat dels punts de la ronda 5

| Punt | Estat | Evidència |
|---|---|---|
| Recuperar una fila que torna a complir el filtre «Urgent» | **Resolt** | La fitxa i ⌘K comuniquen la tasca desada. Si falta entre les files carregades, la llista torna a demanar la pàgina i el total amb els filtres vigents. Això cobreix el segon canvi de Redsys d’«Alta» a «Urgent» amb la fitxa oberta. [Fitxa](app/components/TaskSheet.vue:259) · [Paleta](app/components/CommandPalette.vue:134) · [Detecció de fila absent](app/composables/useTaskList.ts:83) · [Relectura](app/pages/tasks.vue:157) |
| Recuperar la targeta i el recompte al tauler | **Resolt** | El tauler es torna a consultar amb cada canvi rebut de la fitxa o de la paleta, encara que la targeta hagi sortit de la columna. [Subscripció](app/components/TaskBoard.vue:165) · [Consulta amb filtres](app/components/TaskBoard.vue:24) |
| Trobar una coincidència en una altra columna al mòbil | **Resolt** | La captura de la cerca «validacio formulari» mostra «Cap tasca» seguit de «N’hi ha a: Preparada 1». El component compartit ofereix un botó natiu per cada altra columna amb recompte positiu. [Captura de la columna buida](captures/r6/extra-mobile-board-search-empty-column.png) · [Columnes amb resultats](app/components/TaskBoard.vue:131) · [Botó de destinació](app/components/TaskBoard.vue:258) |
| Cerca per paraules a les dues llistes, al tauler i al CSV | **Resolt** | La llista del projecte compara totes les paraules del títol normalitzat. Al servidor, llista i tauler comparteixen la cerca i el CSV reutilitza la llista. [Projecte](app/components/ProjectTaskList.vue:44) · [Llista global](server/services/tasks.ts:60) · [Tauler](server/services/task-board.ts:41) · [CSV](server/services/exports.ts:42) |
| Avís «per sobre» a la fitxa i accés «Al tauler» des d’Avui | **Resolt** | Un canvi d’estimació pel camp, una drecera o Desfés fa rellegir les hores i l’avís. L’enllaç d’Avui obre les tasques pròpies amb la vista de tauler explícita. [Dreceres](app/components/TaskSheet.vue:176) · [Camp d’estimació](app/components/TaskSheet.vue:354) · [Enllaç](app/components/TodayTasks.vue:61) · [Vista de destinació](app/pages/tasks.vue:34) |

## Notes

| Àrea | UI /10 | UX /10 |
|---|---:|---:|
| Tasques globals · llista | 9,1 | 8,9 |
| Tasques globals · tauler | 9,0 | 9,0 |
| Tasques d’un projecte · llista i tauler | 9,0 | 9,1 |
| Fitxa de tasca | 9,2 | 9,1 |
| Projectes · llista i cartera | 9,1 | 9,1 |
| **Global · mitjana de les cinc àrees, arrodonida a una decimal** | **9,1** | **9,0** |

## Per àrea

**1. Tasques globals · llista.** La UI arriba a 9. Tant a l’escriptori com al mòbil, la primera fila permet decidir qui ha d’intervenir en Redsys. Hi consten Marc Vidal, el venciment, la prioritat urgent i «22 h / 10 h per sobre». Les altres dues vençudes queden al mateix grup. [Escriptori](captures/r6/desktop-tasks-list.png) · [Mòbil](captures/r6/mobile-tasks-list.png)

**Gravetat mitjana · La cerca conserva una fila que ha deixat de coincidir.** Cercar «Redsys», obrir la coincidència i canviar-ne el títol a «Passarel·la de pagament». Del codi es dedueix que el títol nou apareix a la fila, però la cerca continua comptant-la fins que es tanca la fitxa. El servei també ordena per títol quan coincideix el venciment. Incloure `title` entre els camps que fan rellegir la llista permet recuperar tant el conjunt com l’ordre del servidor. [Desat del títol](app/components/TaskSheet.vue:299) · [Camps que fan rellegir](app/pages/tasks.vue:156) · [Relectura en tancar](app/components/TaskSheet.vue:142) · [Ordre del servei](server/services/tasks.ts:76)

**2. Tasques globals · tauler.** Arriba a 9 en UI i UX. A l’escriptori, «Bloquejada 3» situa la feina aturada abans de desplaçar el tauler. En fosc es mantenen la xifra, el text i la icona de sobreconsum. Al telèfon, el selector diu «Pendent (11)» i, quan la cerca buida aquesta columna, el botó identifica on hi ha feina. [Escriptori](captures/r6/desktop-tasks-board.png) · [Fosc](captures/r6/dark-tasks-board.png) · [Mòbil](captures/r6/mobile-tasks-board.png) · [Cerca amb resultat](captures/r6/extra-mobile-board-search-empty-column.png)

**Gravetat baixa · En activar «Preparada 1» amb teclat, el resultat queda sense focus explícit.** El botó canvia la columna i desapareix amb ella. El gestor de focus restaura el focus quan era dins d’una targeta, mentre que aquest botó és a l’estat buit. Per continuar amb Enter sobre el resultat, el gestor del botó pot activar la primera targeta de la columna amb `cards.setActive(id)`. Aplicar-ho només en activar el botó conserva el focus al cercador mentre s’escriu. És una deducció del codi i afecta també el tauler del projecte. [Activació del botó](app/components/TaskBoard.vue:258) · [Restauració del focus](app/composables/useActiveCard.ts:117) · [Activació d’una targeta](app/composables/useActiveCard.ts:76)

**3. Tasques d’un projecte · llista i tauler.** Arriba a 9 en UI i UX. A Acme, el resum permet passar de «12 tasques obertes» a la bloquejada. A la llista, la sagnia diferencia «Navegació mòbil» i «Targetes i llistes» de la tasca mare. Al tauler mòbil, el selector indica «Pendent (5)» dins del mateix projecte. L’observació de focus del punt 2 té una sola correcció al component compartit. [Llista](captures/r6/desktop-project-tasks.png) · [Fosc](captures/r6/dark-project-tasks.png) · [Tauler](captures/r6/desktop-project-board.png) · [Llista mòbil](captures/r6/mobile-project-tasks.png) · [Tauler mòbil](captures/r6/mobile-project-board.png)

**4. Fitxa de tasca.** Arriba a 9 en UI i UX. A «Sistema de components» es poden llegir les tres subtasques i distingir la feta pel text i el ratllat. «Edita l’estimació» queda al costat de les 12 h registrades sobre 15 h estimades, també al mòbil. El codi contrasta la tasca i l’estimació abans d’aplicar la resposta d’hores. [Escriptori](captures/r6/desktop-task-sheet.png) · [Mòbil](captures/r6/mobile-task-sheet.png) · [Actualització de les hores](app/components/TaskSheet.vue:363)

**5. Projectes · llista i cartera.** Arriba a 9 en UI i UX. Fusteria encapçala la llista amb «Fora de pla», 82 h de 80 h i l’accés a la tasca bloquejada. La cartera explica quina intervenció cal valorar. Al mòbil es veuen el consum d’hores i l’entrega vençuda amb feina oberta abans de desplegar «2 motius més». [Llista](captures/r6/desktop-projects-list.png) · [Fosc](captures/r6/dark-projects-list.png) · [Llista mòbil](captures/r6/mobile-projects-list.png) · [Cartera](captures/r6/desktop-projects-portfolio.png) · [Cartera mòbil](captures/r6/mobile-projects-portfolio.png)

## Pla per arribar a ≥ 9/10

| Prioritat | Canvi i criteri d’acceptació | Impacte estimat | Esforç |
|---:|---|---|:---:|
| 1 | Rellegir la llista global quan canvia el títol. Amb «Redsys» com a única coincidència, treure aquesta paraula del títol ha de deixar el recompte a zero. Restituir-la ha de recuperar la fila i el recompte abans de tancar la fitxa. | UX de la llista global +0,2, fins a 9,1 | S |

Les altres quatre àrees ja arriben al llindar. El detall de focus del tauler es pot resoldre amb un canvi local quan es torni a tocar la navegació amb teclat.
