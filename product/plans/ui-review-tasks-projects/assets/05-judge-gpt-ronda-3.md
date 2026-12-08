# Tasques i projectes de Whitespring · Revisió UI/UX, ronda 3

**Global de 9,1 en UI i 8,9 en UX.** El tauler global i la cartera ja arriben a 9 en totes dues dimensions. La prioritat és que la persona pugui confiar en el resultat d’una acció. Ara pot rebaixar la prioritat d’una tasca i continuar veient-la entre les urgents, o canviar-ne l’estimació i conservar l’avís d’hores anterior.

He obert les 17 captures actuals, les he comparades amb la ronda anterior i he revisat els dos informes i els canvis del codi. Les observacions visuals corresponen a les captures. Els casos després d’una edició, d’un conflicte o de superar un límit són deduccions del codi. Revisió en només lectura, sense executar proves ni modificar dades. [Captures de la ronda 3](captures/r2)

## Estat dels punts de la ronda 2

| Punt | Estat | Evidència |
|---|---|---|
| Protegir la descripció en conflicte | Resolt | La cua comprova el conflicte abans de cada escriptura. En sortir es demana una decisió. Es pot llegir la versió aliena i triar quina conservar. [Cua](app/components/TaskSheet.vue:381) · [Sortida](app/components/TaskSheet.vue:208) · [Versions](app/components/TaskSheet.vue:626) |
| Actualitzar la llista després de moure una targeta | Resolt | Un moviment acceptat emet el canvi i la pàgina global torna a demanar la llista. [Moviment](app/components/TaskBoard.vue:53) · [Llista](app/pages/tasks.vue:242) |
| Respectar el conjunt d’Avui i el del CSV | Parcial | «Bloquejades» obre explícitament la llista. El CSV del tauler comparteix la finestra de 14 dies. Una prioritat desada encara restringeix l’enllaç d’Avui. [Avui](app/components/TodayAttention.vue:59) · [Filtres](app/pages/tasks.vue:49) · [CSV](server/services/exports.ts:41) |
| Iniciar una selecció múltiple al projecte amb el dit | Resolt | Al telèfon hi ha un botó amb una marca entre «Filtres» i «+». Activa les caselles de les files visibles. [Captura mòbil](captures/r2/mobile-project-tasks.png) · [Selecció](app/components/ProjectTaskList.vue:83) |
| Paginar Tasques i mostrar-ne el total real | Parcial | La global avisa quan arriba a 500. El contracte continua retornant les primeres 500, sense total ni continuació. [Avís](app/pages/tasks.vue:230) · [Contracte](server/contracts/routes.ts:798) |
| Compactar el resum del projecte al mòbil | Resolt | «64 h de 120 h · 53 %» cap en una línia. A 390 × 844 es veuen senceres «Revisió d’accessibilitat» i «Migració del blog antic» abans de desplaçar-se. [Abans](captures/r1/mobile-project-board.png) · [Ara](captures/r2/mobile-project-board.png) |
| Editar l’estimació des de Temps i distingir zero d’absència | Parcial | «Edita l’estimació» és al costat de les hores i la fitxa distingeix zero. La presentació de les files i les targetes encara amaga el denominador zero. [Fitxa](captures/r2/mobile-task-sheet.png) · [Targeta](app/components/TaskCard.vue:16) |
| Indicar la columna de referència | Resolt | «Pendent 11» destaca en clar i fosc. Els salts, el focus i el desplaçament actualitzen el botó amb `aria-current`. [Fosc](captures/r2/dark-tasks-board.png) · [Navegació](app/components/TaskBoard.vue:96) |
| Obrir les bloquejades des de la cartera | Resolt | El senyal de bloqueig obre la pestanya de tasques amb l’estat «Bloquejada». [Destinació](app/composables/useHealth.ts:22) |
| Hores, subtasques i sobreconsum a les llistes | Resolt | Redsys mostra «22 h / 10 h per sobre» i «Sistema de components» mostra «1/3 subtasques». Al projecte també es representa l’avís que dona el servidor. El cas zero queda recollit més amunt. [Llista global](captures/r2/desktop-tasks-list.png) · [Fila del projecte](app/components/ProjectTaskList.vue:140) |
| Conservar el diagnòstic en entrar al projecte | Parcial | «En risc» acompanya Acme a la llista i al tauler del projecte. L’etiqueta depèn d’una consulta diferent de la que es refresca després de moure una tasca. [Tauler](captures/r2/desktop-project-board.png) · [Actualització](app/pages/projects/[id].vue:14) |
| Plegar els filtres mòbils i afegir prioritat | Parcial | Cerca, vista i «Assignades a mi» queden a mà. La prioritat s’envia a la llista, al tauler i al CSV. La coherència després d’editar-la es detalla a continuació. [Mòbil](captures/r2/mobile-tasks-list.png) · [Consulta](app/pages/tasks.vue:68) |
| Mostrar els motius greus al mòbil | Resolt | A Fusteria es veuen el sobreconsum i el lliurament vençut. «2 motius més» plega els secundaris. [Cartera mòbil](captures/r2/mobile-projects-portfolio.png) |
| Plegar la descripció buida | Resolt | «Afegeix una descripció» ocupa una línia. Les tres subtasques i les accions de temps caben a la pantalla del telèfon. [Fitxa mòbil](captures/r2/mobile-task-sheet.png) |

## Notes

| Àrea | UI /10 | UX /10 |
|---|---:|---:|
| Tasques globals · llista | 9,1 | 8,7 |
| Tasques globals · tauler | 9,0 | 9,0 |
| Tasques d’un projecte · llista i tauler | 9,0 | 8,8 |
| Fitxa de tasca | 9,2 | 8,8 |
| Projectes · llista i cartera | 9,1 | 9,1 |
| **Global · mitjana de les cinc àrees** | **9,1** | **8,9** |

## Per àrea

### Tasques globals · llista

La UI arriba a 9. A la primera fila es llegeixen junts la urgència de Redsys, el retard i les 22 h registrades sobre 10 h estimades. Al mòbil, el títol conserva l’espai i el botó «Filtres» deixa visibles les primeres tasques. [Escriptori](captures/r2/desktop-tasks-list.png) · [Mòbil](captures/r2/mobile-tasks-list.png)

- **Mitjana · El filtre de prioritat pot ocultar feina o retenir una fila que ja no hi pertany.** En arribar d’Avui, la pàgina conserva la prioritat desada. Si era «Urgent», «Totes les bloquejades» pot ometre tasques normals. En sentit invers, si es rebaixa amb el teclat una urgent a normal, la fila canvia però la llista filtrada pot retenir-la. Cal netejar la prioritat en obrir un conjunt explícit d’Avui i tornar a consultar la llista quan una edició o un desfer en canvia la pertinença. [Entrada d’Avui](app/pages/tasks.vue:49) · [Filtres efectius](app/pages/tasks.vue:68) · [Fusió després d’editar](app/pages/tasks.vue:146)
- **Mitjana · La tasca 501 no es pot obrir recorrent el conjunt actual.** L’avís explica el límit i el CSV permet recuperar totes les files. Per obrir-ne una des de la pantalla encara cal endevinar com acotar la cerca. Afegiria una consulta paginada compatible amb els clients de v1, amb total i cursor calculats pel servidor, i «Carrega’n més» conservant l’ordre i el focus. [Contracte de llista](server/contracts/routes.ts:798) · [Límit del servei](server/services/tasks.ts:74)

### Tasques globals · tauler

**Arriba a 9 en UI i UX.** Es pot passar de «Pendent 11» a una columna concreta, identificar l’actual, comparar responsables i dates i distingir un sobreconsum pel símbol i pel text. Al mòbil, el selector de columna i les dues fletxes deixen espai per llegir diverses targetes. El moviment té alternativa de teclat i tàctil i actualitza la llista global. El cas compartit de l’estimació zero es concreta a la fitxa. [Clar](captures/r2/desktop-tasks-board.png) · [Fosc](captures/r2/dark-tasks-board.png) · [Mòbil](captures/r2/mobile-tasks-board.png) · [Moviment](app/components/TaskBoard.vue:48)

### Tasques d’un projecte · llista i tauler

La UI arriba a 9. «Actiu» i «En risc» distingeixen l’estat administratiu de la salut. A la llista, les filles de «Sistema de components» es reconeixen per la sagnia i la fletxa. Al mòbil es poden llegir les hores del projecte, obrir les bloquejades i començar una selecció des de la mateixa pantalla. [Llista](captures/r2/desktop-project-tasks.png) · [Fosc](captures/r2/dark-project-tasks.png) · [Mòbil](captures/r2/mobile-project-tasks.png)

- **Mitjana · Desbloquejar una tasca pot actualitzar el comptador i deixar la salut anterior a la capçalera.** Si aquella tasca era l’única causa del risc, la capçalera pot seguir dient «En risc» encara que el resum ja indiqui que no hi ha bloquejos. Després d’un canvi que afecti la salut, cal rellegir també el nivell i el motiu que calcula el servidor. [Consultes que es refresquen](app/pages/projects/[id].vue:14) · [Insígnia](app/pages/projects/[id].vue:352)
- **Mitjana · En un projecte llarg, cercar pel títol exacte encara pot donar zero resultats.** La pàgina demana fins a 500 tasques del projecte i aplica la cerca i l’estat al navegador sobre aquell subconjunt. Una tasca sense data pot quedar fora fins i tot si és l’única bloquejada. Aplicaria els filtres al servei abans del límit i reutilitzaria la paginació de la global. [Consulta](app/pages/projects/[id].vue:10) · [Filtratge local](app/components/ProjectTaskList.vue:38)

### Fitxa de tasca

La UI arriba a 9. A «Sistema de components» es veuen les tres subtasques i «12 h registrades de 15 h estimades», amb l’edició al costat. La protecció del conflicte de descripció ja té una decisió explícita fins i tot quan hi ha un desament en cua. [Escriptori](captures/r2/desktop-task-sheet.png) · [Mòbil](captures/r2/mobile-task-sheet.png) · [Protecció de l’esborrany](app/components/TaskSheet.vue:385)

- **Mitjana · L’avís «per sobre» pot quedar endarrerit just després d’editar l’estimació.** En l’exemple de la captura, passar de 15 h a 10 h hauria de marcar les 12 h registrades com a sobreconsum en el mateix moment. El PATCH retorna la fila de tasca i el panell en fusiona els camps, mentre que l’avís depèn de `overEstimate` del detall. Cal rellegir el detall després de canviar l’estimació o retornar el valor derivat des del servei i propagar-lo també a les files editades amb dreceres. [Resposta del PATCH](server/contracts/routes.ts:802) · [Fusió](app/components/TaskSheet.vue:253) · [Avís](app/components/TaskSheet.vue:663)
- **Baixa · Una estimació explícita de zero perd el significat en sortir de la fitxa.** Amb 30 minuts registrats i zero estimats, la fitxa conserva el denominador, les files i les targetes mostren només els 30 minuts i el servei desactiva l’avís. Cal distingir `null` de `0` en la presentació i calcular al servidor si els minuts registrats superen una estimació present. [Regla del servei](server/services/tasks.ts:89) · [Fila global](app/pages/tasks.vue:124) · [Targeta](app/components/TaskCard.vue:16)

### Projectes · llista i cartera

**Arriba a 9 en UI i UX.** La llista posa Fusteria al davant amb 82 h de 80 h i accés a la bloquejada. La cartera explica que el lliurament ha vençut fa tres dies amb feina oberta. Aquest segon motiu greu també es veu al telèfon sense desplegar res. La persona pot decidir si convé començar per les hores, el lliurament o la tasca bloquejada. [Llista](captures/r2/desktop-projects-list.png) · [Fosc](captures/r2/dark-projects-list.png) · [Llista mòbil](captures/r2/mobile-projects-list.png) · [Cartera](captures/r2/desktop-projects-portfolio.png) · [Cartera mòbil](captures/r2/mobile-projects-portfolio.png)

## Pla per arribar a ≥ 9/10

Els impactes són estimacions sobre l’UX de cada àrea i se solapen. Els criteris són per verificar després de la implementació.

| Ordre | Canvi i criteri d’acceptació | Impacte estimat | Esforç |
|---:|---|---|:---:|
| 1 | Corregir la prioritat en entrar d’Avui i després d’editar. Amb «Urgent» desat, Avui mostra també una bloquejada normal. Rebaixar una urgent l’elimina del filtre i desfer la recupera. | Llista global +0,2 | S |
| 2 | Actualitzar el sobreconsum en editar l’estimació. Amb 12 h registrades, canviar de 15 a 10 i tornar a 15 encén i apaga l’avís sense reobrir la fitxa. Incloure zero i absència en fitxa, files i targetes. | Fitxa +0,2 · llistes +0,1 | M |
| 3 | Rellegir la salut quan canvia la tasca que origina el risc. En resoldre l’últim bloqueig que comptava, capçalera i Resum han de donar el mateix diagnòstic. | Tasques del projecte +0,1 | S |
| 4 | Filtrar i paginar al servidor. Amb 501 coincidències es pot obrir l’última a la global. En un projecte amb més de 500 tasques, cercar-la pel títol o obrir les bloquejades la troba directament. | Llista global +0,2 · tasques del projecte +0,2 | M |
