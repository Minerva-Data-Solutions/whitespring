# Whitespring · Revisió UI/UX de tasques i projectes, ronda 7

**UI global 9,1/10 · UX global 9,1/10. Les cinc àrees arriben a 9 en totes dues notes.** La llista global recupera dues dècimes d’UX perquè ara es pot canviar el títol d’una tasca i veure el resultat correcte de la cerca amb la fitxa encara oberta.

He obert les 18 captures i les he comparades amb les de la ronda 6. Són idèntiques byte a byte. He contrastat les interaccions amb el codi i el diff. Les dues comprovacions al navegador que esmento a continuació són les documentades al brief. En aquesta ronda l’app estava indisponible i no he executat proves.

## Estat dels punts de la ronda 6

| Punt | Estat | Evidència |
|---|---|---|
| Actualitzar la cerca global en editar el títol | **Resolt** | La fitxa comunica el desat. Un canvi de `title` o una fila absent fan rellegir les tasques i el total amb els filtres vigents. El brief documenta els dos sentits amb «Redsys»: treure el mot deixa «Cap tasca» i restituir-lo recupera la fila abans de tancar la fitxa. [Desat](app/components/TaskSheet.vue:259) · [Relectura](app/pages/tasks.vue:157) · [Pàgina i total](app/composables/useTaskPages.ts:32) |
| Continuar amb teclat des de «Preparada 1» al tauler mòbil | **Resolt** | La captura mostra el botó. En activar-lo, el component tria la primera targeta i li dona el focus després que Vue hagi actualitzat la columna. El brief documenta que Intro deixa el focus a «Formulari de contacte amb validació». [Estat buit](captures/r7/extra-mobile-board-search-empty-column.png) · [Destinació](app/components/TaskBoard.vue:151) · [Focus](app/composables/useActiveCard.ts:68) |
| Conservar la cerca per paraules i recuperar una tasca que torna a complir el filtre | **Resolt** | La llista del projecte compara tots els mots. La llista global i el tauler comparteixen la cerca del servidor, i el CSV reutilitza la llista. El tauler rellegeix les columnes quan la fitxa comunica un canvi. [Projecte](app/components/ProjectTaskList.vue:44) · [Llista](server/services/tasks.ts:60) · [Tauler](server/services/task-board.ts:41) · [CSV](server/services/exports.ts:42) · [Actualització](app/components/TaskBoard.vue:171) |
| Actualitzar «per sobre» a la fitxa i obrir «Al tauler» des d’Avui | **Resolt** | El camp i les dreceres rellegeixen les hores després de canviar l’estimació. L’enllaç d’Avui indica les tasques pròpies i la vista de tauler a l’adreça. [Camp](app/components/TaskSheet.vue:354) · [Dreceres](app/components/TaskSheet.vue:176) · [Enllaç](app/components/TodayTasks.vue:61) · [Vista](app/pages/tasks.vue:34) |

## Notes

| Àrea | UI /10 | UX /10 |
|---|---:|---:|
| Tasques globals · llista | 9,1 | 9,1 |
| Tasques globals · tauler | 9,0 | 9,0 |
| Tasques d’un projecte · llista i tauler | 9,0 | 9,1 |
| Fitxa de tasca | 9,2 | 9,1 |
| Projectes · llista i cartera | 9,1 | 9,1 |
| **Global · mitjana de les cinc àrees, arrodonida a una decimal** | **9,1** | **9,1** |

## Per àrea

**1. Tasques globals · llista.** El grup «Vençudes» situa tres decisions al capdamunt de les 30 tasques. Redsys i els textos legals són urgents, però la primera fila assenyala un excés d’hores i la segona, un bloqueig. En tots dos formats es pot identificar la persona que se n’ha d’ocupar. La correcció del títol tanca el punt que feia baixar l’UX de 9. [Escriptori](captures/r7/desktop-tasks-list.png) · [Mòbil](captures/r7/mobile-tasks-list.png)

**2. Tasques globals · tauler.** «Bloquejada 3» permet localitzar la feina aturada des del principi del tauler. En clar i en fosc, Redsys conserva l’avís «22 h / 10 h per sobre» amb icona i text. Al telèfon, el salt des de la columna buida ja permet continuar amb Intro sobre el resultat. [Escriptori](captures/r7/desktop-tasks-board.png) · [Fosc](captures/r7/dark-tasks-board.png) · [Mòbil](captures/r7/mobile-tasks-board.png) · [Columna buida](captures/r7/extra-mobile-board-search-empty-column.png)

**Gravetat baixa · Al mòbil falta el període del recompte de feina tancada.** A la captura d’escriptori es llegeix «Feta 10». Del codi es dedueix que, al telèfon, el selector mostra «Feta (10)» fins i tot després de triar-la. Algú que repassi la feina lliurada pot interpretar-ho com el total històric. El servidor només compta les tasques tancades actualitzades els darrers 14 dies. Per a «Feta» i «Cancel·lada», fer servir dins del selector el text traduït «{n} en 2 setmanes» que ja té la capçalera. És un únic canvi al component dels dos taulers, amb el recompte existent de l’API. [Selector](app/components/TaskBoard.vue:211) · [Capçalera oculta visualment al mòbil](app/components/TaskBoard.vue:252) · [Finestra del servidor](server/services/task-board.ts:46) · [Traducció existent](i18n/locales/ca.json:1418)

**3. Tasques d’un projecte · llista i tauler.** A Acme, el resum «12 tasques obertes · 1 bloquejada» i la primera fila identifiquen la intervenció concreta de Laia Serra sobre els textos legals vençuts. La sagnia associa les subtasques a «Sistema de components». En passar al tauler es mantenen el resum i els recomptes per estat, també al telèfon. El detall del període de les columnes tancades és el mateix del punt 2. [Llista](captures/r7/desktop-project-tasks.png) · [Fosc](captures/r7/dark-project-tasks.png) · [Llista mòbil](captures/r7/mobile-project-tasks.png) · [Tauler](captures/r7/desktop-project-board.png) · [Tauler mòbil](captures/r7/mobile-project-board.png)

**4. Fitxa de tasca.** A «Sistema de components» es pot veure quina de les tres subtasques està feta, consultar les 12 h registrades sobre 15 h estimades i trobar «Edita l’estimació» al costat de la xifra. Els tres elements també caben a la pantalla mòbil. [Escriptori](captures/r7/desktop-task-sheet.png) · [Mòbil](captures/r7/mobile-task-sheet.png)

**5. Projectes · llista i cartera.** Fusteria Bosc encapçala la llista amb 82 h de 80 h i un accés a la tasca bloquejada. La cartera explica per què és «Fora de pla». Al mòbil, els dos motius greus, el consum d’hores i l’entrega vençuda amb feina oberta, es poden llegir abans de desplegar «2 motius més». [Llista](captures/r7/desktop-projects-list.png) · [Fosc](captures/r7/dark-projects-list.png) · [Llista mòbil](captures/r7/mobile-projects-list.png) · [Cartera](captures/r7/desktop-projects-portfolio.png) · [Cartera mòbil](captures/r7/mobile-projects-portfolio.png)

## Pla per arribar a ≥ 9/10

**El pla queda buit.** Les cinc àrees ja assoleixen el llindar. El detall de les dues setmanes és una millora menor per a la consulta d’històric al mòbil.
