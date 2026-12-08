# Whitespring · Revisió UI/UX de tasques i projectes, ronda 5

**Global de 9,1 en UI i 9,0 en UX.** La cerca ja troba «Formulari de contacte amb validació» amb les paraules invertides i sense accents. La fitxa també actualitza «per sobre» quan l’estimació canvia amb ⌘K. Queden dos entrebancs en l’ús diari. Una tasca que torna a complir un filtre pot continuar absent, i al tauler mòbil una cerca amb resultat pot mostrar «Cap tasca».

He obert les 17 captures i les he comparat amb les de la ronda 4. Els PNG són idèntics byte a byte. Les conclusions sobre canvis d’estat, cerques i dreceres provenen del codi. La revisió s’ha fet sense executar proves ni modificar dades o fitxers del repositori.

## Estat dels punts de la ronda 4

| Punt | Estat | Evidència |
|---|---|---|
| Mateixa cerca a la llista del projecte, la global, el tauler i el CSV | **Resolt** | La llista del projecte comprova cada paraula del títol normalitzat. Al servidor, la consulta exigeix totes les paraules ignorant accents i caixa. El tauler aplica el criteri abans de comptar i limitar les targetes. El CSV reutilitza la consulta de tasques. [Projecte](app/components/ProjectTaskList.vue:37) · [Cerca SQL](server/services/text-match.ts:12) · [Llista](server/services/tasks.ts:60) · [Tauler](server/services/task-board.ts:41) · [CSV](server/services/exports.ts:42) |
| «Per sobre» dins la fitxa després d’editar l’estimació amb el camp, E, ⌘K o Desfés | **Resolt** | El camp rellegeix les hores després de desar. La fitxa també detecta el canvi d’estimació rebut per esdeveniment. Només aplica les hores i l’avís si la resposta correspon a la tasca i l’estimació que encara es mostren. [Camp i comprovació](app/components/TaskSheet.vue:354) · [Dreceres i subscripció](app/components/TaskSheet.vue:173) · [Paleta](app/components/CommandPalette.vue:129) |
| Actualitzar les files des de la fitxa oberta | **Parcial** | Les files presents actualitzen l’avís d’hores. Una urgent rebaixada surt de la llista global. Si recupera la prioritat amb la fitxa encara oberta, pot quedar fora fins al tancament. Al projecte, la prioritat s’actualitza en memòria i els altres quatre camps provoquen la relectura. [Llista global](app/pages/tasks.vue:148) · [Comparació de files](app/composables/useTaskList.ts:78) · [Projecte](app/pages/projects/[id].vue:212) |
| «Al tauler» des d’Avui | **Resolt** | L’enllaç inclou `mine=1` i `view=board`. La vista de l’URL té preferència sobre la recordada. [Enllaç](app/components/TodayTasks.vue:61) · [Destí](app/pages/tasks.vue:34) |

## Notes

| Àrea | UI /10 | UX /10 |
|---|---:|---:|
| Tasques globals · llista | 9,1 | 8,9 |
| Tasques globals · tauler | 9,0 | 8,9 |
| Tasques d’un projecte · llista i tauler | 9,0 | 9,0 |
| Fitxa de tasca | 9,2 | 9,1 |
| Projectes · llista i cartera | 9,1 | 9,1 |
| **Global · mitjana de les cinc àrees** | **9,1** | **9,0** |

## Per àrea

**1. Tasques globals · llista.** La UI arriba a 9. Les tres vençudes encapçalen la llista. A la primera fila, «Urgent», «22 h / 10 h per sobre», el venciment i Marc Vidal expliquen què requereix atenció i qui se n’ocupa. Al mòbil es conserva tota aquesta informació. [Escriptori](captures/r5/desktop-tasks-list.png) · [Mòbil](captures/r5/mobile-tasks-list.png)

**Mitjana · Una urgent recuperada pot quedar fora del filtre.** Amb «Urgent» seleccionat, obrir Redsys, passar-la a «Alta», esperar que desaparegui de la llista i tornar-la a «Urgent» des del mateix camp. Del codi es dedueix que el segon canvi arriba només amb la tasca. Com que la fila ja és absent, la comparació retorna zero camps canviats i la llista omet la consulta. Cal comunicar el camp desat des de la fitxa i conservar-lo fins a la llista perquè pugui rellegir el filtre fins i tot si la fila ja n’ha sortit. [Emissió](app/components/TaskSheet.vue:259) · [Recepció](app/composables/useTaskList.ts:47) · [Fila absent](app/composables/useTaskList.ts:82) · [Relectura](app/pages/tasks.vue:155)

**2. Tasques globals · tauler.** La UI arriba a 9. A l’escriptori, «Ves a la columna» permet localitzar les tres bloquejades sense recórrer totes les targetes. En fosc, l’avís de sobreconsum conserva icona, xifra i text. El selector mòbil identifica la columna i el recompte. [Escriptori](captures/r5/desktop-tasks-board.png) · [Fosc](captures/r5/dark-tasks-board.png) · [Mòbil](captures/r5/mobile-tasks-board.png)

**Mitjana · Una cerca amb coincidències pot mostrar «Cap tasca» al mòbil.** La captura mòbil obre «Pendent». A l’escriptori es veu que «Formulari de contacte amb validació» és a «Preparada». Del codi es dedueix que cercar `validacio formulari` des de «Pendent» deixa «Pendent (0)» i «Cap tasca». Per descobrir el resultat cal obrir el selector o provar una altra columna. Quan una cerca deixa buida la columna mostrada, oferir-hi un botó com «Ves a Preparada (1)», amb el recompte que ja torna l’API. Així es conserva el focus al cercador mentre la persona escriu. El mateix canvi cobreix el tauler del projecte. [Columna mostrada](app/components/TaskBoard.vue:129) · [Selector](app/components/TaskBoard.vue:199) · [Missatge buit](app/components/TaskBoard.vue:248)

**Mitjana · Una targeta que torna a complir el filtre també pot continuar absent.** El tauler només es rellegeix si troba la tasca modificada entre les targetes de les columnes desplegades. El recorregut de Redsys del punt 1 té la mateixa conseqüència. Aplicar el mateix criteri de relectura en rebre un canvi de prioritat que pugui afectar el filtre actiu. [Subscripció del tauler](app/components/TaskBoard.vue:162)

**3. Tasques d’un projecte · llista i tauler.** Arriba a 9 en les dues dimensions. A Acme, la capçalera situa les 12 tasques obertes i l’única bloquejada. La sagnia de «Navegació mòbil» i «Targetes i llistes» permet llegir-les sota «Sistema de components». A 390 px, «Selecciona» continua visible i el resum deixa lloc a les primeres tasques. La cerca ja conserva la coincidència entre vistes. El defecte de gravetat mitjana del selector mòbil és el del punt 2. [Llista](captures/r5/desktop-project-tasks.png) · [Fosc](captures/r5/dark-project-tasks.png) · [Tauler](captures/r5/desktop-project-board.png) · [Llista mòbil](captures/r5/mobile-project-tasks.png) · [Tauler mòbil](captures/r5/mobile-project-board.png)

**4. Fitxa de tasca.** Arriba a 9 en les dues dimensions. A «Sistema de components» es distingeixen les tres subtasques i els seus estats. «Edita l’estimació» queda al costat de les 12 h registrades sobre 15 h estimades, també al telèfon. La relectura de les hores preserva l’esborrany de descripció. [Escriptori](captures/r5/desktop-task-sheet.png) · [Mòbil](captures/r5/mobile-task-sheet.png) · [Actualització de les hores](app/components/TaskSheet.vue:359)

**5. Projectes · llista i cartera.** Arriba a 9 en les dues dimensions. Fusteria obre la llista amb 82 h de 80 h, el venciment i l’accés a la bloquejada. A la cartera mòbil, els dos motius greus són visibles abans de «2 motius més». Es pot decidir si cal intervenir pel consum d’hores, pel lliurament vençut o per tots dos. [Llista](captures/r5/desktop-projects-list.png) · [Fosc](captures/r5/dark-projects-list.png) · [Llista mòbil](captures/r5/mobile-projects-list.png) · [Cartera](captures/r5/desktop-projects-portfolio.png) · [Cartera mòbil](captures/r5/mobile-projects-portfolio.png)

## Pla per arribar a ≥ 9/10

| Prioritat | Canvi i criteri d’acceptació | Impacte estimat | Esforç |
|---:|---|---|:---:|
| 1 | Fer arribar el camp modificat als consumidors de la llista i el tauler. Amb el filtre «Urgent», canviar Redsys a «Alta» i tornar-la a «Urgent» des de la mateixa fitxa ha de treure i recuperar la fila o targeta i actualitzar el recompte abans de tancar. | UX llista global +0,2 i tauler global +0,1 | S |
| 2 | Al tauler mòbil, oferir un accés amb text traduït via i18n a una columna amb resultats quan la cerca buida l’actual. Amb `validacio formulari` des de «Pendent», «Preparada (1)» ha de ser accessible directament amb tacte i teclat, tant a Tasques com a Acme. | UX tauler global +0,1 i tasques del projecte +0,1 | S |
