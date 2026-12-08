# Whitespring · Revisió UI/UX de tasques i projectes, ronda 4

**Global: 9,1 en UI i 9,0 en UX.** La llista global, el tauler global i la cartera arriben a 9 en totes dues dimensions. A les tasques del projecte i a la fitxa encara hi ha una discrepància que es pot trobar en ús diari: una cerca perd una coincidència en canviar de vista, i una estimació editada amb ⌘K pot deixar l’avís d’hores anterior.

He obert les 17 captures, les he comparades amb la ronda anterior i he llegit els dos informes i els canvis del codi. Les observacions sobre edició, navegació i paginació provenen de la lectura del codi. La revisió s’ha fet sense executar proves ni modificar dades o fitxers del repositori.

## Estat dels punts de la ronda 3

| Punt | Estat | Evidència |
|---|---|---|
| Prioritat recordada en entrar des d’Avui | **Resolt** | Les entrades per bloqueig, venciment i tasques pròpies netegen la prioritat. [Filtres d’entrada](app/pages/tasks.vue:49) |
| Rebaixar una urgent i desfer-ho dins la llista filtrada | **Resolt** | El canvi de prioritat rellegeix la consulta fins i tot si la fila ja n’ha sortit. Desfer comunica el mateix camp. [Llista](app/pages/tasks.vue:148) · [Desfer](app/composables/useTaskKeys.ts:213) |
| Obrir la tasca 501 i veure el total global | **Resolt** | El servidor retorna total i cursor. «Carrega’n més» afegeix files i activa la primera de nova. La captura té 30 tasques. La UI demana pàgines de **500**. [Servei](server/services/tasks.ts:137) · [Focus](app/pages/tasks.vue:160) · [Mida de pàgina](shared/utils/task-list.ts:2) |
| Trobar una tasca més enllà de la primera pàgina del projecte | **Resolt** | La pestanya recorre els cursors abans d’aplicar els filtres locals. La cerca pel títol complet abasta tot el projecte. [Consulta del projecte](app/pages/projects/[id].vue:12) · [Lectura de pàgines](app/composables/useTaskPages.ts:23) |
| Refrescar la salut en resoldre el bloqueig | **Resolt** | La llista i el moviment al tauler actualitzen el resum juntament amb el nivell i el motiu de salut del servidor. [Capçalera i resum](app/pages/projects/[id].vue:16) · [Edició des de la llista](app/pages/projects/[id].vue:212) |
| Distingir zero d’absència en les hores | **Resolt** | Llista, targeta i fitxa conserven el denominador zero. Amb minuts registrats i estimació zero, el servidor marca sobreconsum. [Fila](app/pages/tasks.vue:126) · [Targeta](app/components/TaskCard.vue:16) · [Detall](server/services/tasks.ts:169) |
| Actualitzar «per sobre» després d’editar l’estimació | **Parcial** | El camp i la drecera E rellegeixen les hores. L’edició des de la paleta arriba a la fitxa per un altre camí, detallat més avall. [Camp](app/components/TaskSheet.vue:355) · [Subscripció i drecera](app/components/TaskSheet.vue:177) |
| Fer llegible «Selecciona» al telèfon | **Resolt** | A 390 px, el botó mostra el verb sencer al costat de «Filtres». La cerca i «+» comparteixen la fila superior. [Captura mòbil](captures/r4/mobile-project-tasks.png) |

## Notes

| Àrea | UI /10 | UX /10 |
|---|---:|---:|
| Tasques globals · llista | 9,1 | 9,1 |
| Tasques globals · tauler | 9,0 | 9,0 |
| Tasques d’un projecte · llista i tauler | 9,0 | 8,9 |
| Fitxa de tasca | 9,2 | 8,9 |
| Projectes · llista i cartera | 9,1 | 9,1 |
| **Global · mitjana de les cinc àrees** | **9,1** | **9,0** |

## Per àrea

**Tasques globals · llista. Arriba a 9.** Les tres vençudes obren la llista. A Redsys es llegeixen «Urgent», el venciment i «22 h / 10 h per sobre» abans d’obrir la fitxa. Al mòbil es conserva aquesta informació amb els filtres plegats. La paginació resol el límit que impedia recórrer el conjunt. [Escriptori](captures/r4/desktop-tasks-list.png) · [Mòbil](captures/r4/mobile-tasks-list.png)

**Tasques globals · tauler. Arriba a 9.** «Pendent 11» situa la columna activa en clar i en fosc. Al telèfon, el selector diu on ets i quantes tasques hi ha. Les targetes conserven els noms de projecte, les dates i l’acció per moure-les. [Clar](captures/r4/desktop-tasks-board.png) · [Fosc](captures/r4/dark-tasks-board.png) · [Mòbil](captures/r4/mobile-tasks-board.png)

- **Baixa · «Al tauler» pot obrir la llista.** L’enllaç de «Tasques d’avui» envia només `mine=1`. Amb la llista com a vista recordada o inicial, cal prémer «Tauler» una segona vegada. Afegir `view=board` a l’enllaç conserva el filtre personal i fa coincidir el destí amb el rètol. [Rètol](i18n/locales/ca.json:222) · [Enllaç](app/components/TodayTasks.vue:61) · [Vista de destí](app/pages/tasks.vue:33)

**Tasques d’un projecte · UI ≥ 9.** A Acme es poden llegir «Actiu», «En risc», «64 h de 120 h» i «1 bloquejada» abans de triar llista o tauler. La sagnia identifica les filles de «Sistema de components». Al telèfon, seleccionar diverses files ja té una entrada explícita. [Llista](captures/r4/desktop-project-tasks.png) · [Fosc](captures/r4/dark-project-tasks.png) · [Tauler mòbil](captures/r4/mobile-project-board.png)

- **Mitjana · La mateixa cerca perd tasques en passar al tauler.** «Formulari de contacte amb validació» és visible en totes dues captures d’escriptori. Del codi es dedueix que cercar `formulari validació` la troba a la llista: cada paraula pot coincidir en un lloc diferent del títol. El tauler envia la mateixa entrada a una cerca de frase contínua. Unificar al servei de tasques la cerca per paraules i el tractament dels accents, i aplicar el criteri abans dels recomptes i límits de les dues vistes. [Targeta](captures/r4/desktop-project-board.png) · [Cerca de la llista](app/components/ProjectTaskList.vue:37) · [Cerca del tauler](server/services/task-board.ts:40)

**Fitxa de tasca · UI ≥ 9.** A «Sistema de components» es veuen les tres subtasques, les 12 h registrades sobre 15 h i «Edita l’estimació» al costat del valor. La descripció buida ocupa una línia. La mateixa jerarquia cap al telèfon. [Escriptori](captures/r4/desktop-task-sheet.png) · [Mòbil](captures/r4/mobile-task-sheet.png)

- **Mitjana · Editar amb ⌘K pot deixar 12 h sobre 10 h sense avís.** La paleta comunica el nou valor i refresca les consultes de Nuxt. La fitxa carrega el detall amb `$fetch` i el conserva en un estat local. En rebre l’esdeveniment, fusiona l’estimació però conserva `overEstimate`. Cal rellegir les hores quan canviï l’estimació de la tasca oberta per qualsevol entrada, també en desfer. Aplicar la resposta només si encara correspon a aquella tasca i estimació, preservant l’esborrany de descripció. [Paleta](app/components/CommandPalette.vue:129) · [Càrrega del detall](app/components/TaskSheet.vue:95) · [Fusió](app/components/TaskSheet.vue:165)

**Projectes · llista i cartera. Arriba a 9.** Fusteria obre la llista amb «Fora de pla», 82 h de 80 h i l’accés a la bloquejada. A la cartera mòbil, abans de «2 motius més», ja es llegeix que el lliurament ha vençut fa tres dies amb feina oberta. Això permet decidir per on començar des del telèfon. [Llista](captures/r4/desktop-projects-list.png) · [Fosc](captures/r4/dark-projects-list.png) · [Llista mòbil](captures/r4/mobile-projects-list.png) · [Cartera](captures/r4/desktop-projects-portfolio.png) · [Cartera mòbil](captures/r4/mobile-projects-portfolio.png)

## Pla per arribar a ≥ 9/10

| Prioritat | Canvi i criteri d’acceptació | Impacte estimat | Esforç |
|---:|---|---|:---:|
| 1 | Unificar la cerca del projecte. Amb `formulari validacio`, canviar de llista a tauler conserva la coincidència i el recompte de la columna la inclou. | UX del projecte +0,2 | M |
| 2 | Actualitzar el sobreconsum de la fitxa des de la paleta. Amb 12 h registrades, canviar 15 h a 10 h amb ⌘K mostra «per sobre». Desfer-lo retira l’avís amb la fitxa oberta. | UX de la fitxa +0,2 | S |
| 3 | Fer explícit el destí d’«Al tauler». Amb «Llista» recordada, un sol clic des d’Avui obre el tauler de les tasques pròpies. | UX del tauler global +0,1 | S |
