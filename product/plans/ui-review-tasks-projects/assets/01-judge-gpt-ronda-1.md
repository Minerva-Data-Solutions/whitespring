# Tasques i Projectes de Whitespring · Revisió UI/UX, ronda 1

## 1. Notes

| Àrea | UI /10 | UX /10 |
|---|---:|---:|
| Tasques globals · llista | 7,1 | 6,7 |
| Tasques globals · tauler | 7,3 | 6,8 |
| Tasques d’un projecte · llista i tauler | 7,7 | 7,5 |
| Fitxa de tasca | 6,6 | 6,3 |
| Projectes · llista i cartera | 7,5 | 7,0 |
| **Global · mitjana de les cinc àrees** | **7,2** | **6,9** |

La prioritat és que una persona pugui confiar en allò que veu i en allò que acaba d’editar. Avui pot passar de llista a tauler i veure una etiqueta de filtre que el tauler ignora, tancar una descripció que encara té canvis pendents o llegir dues valoracions diferents del mateix projecte sense veure’n el criteri.

He revisat les **17 captures** i el codi dels recorreguts. Les observacions visuals descriuen el material lliurat. Els comportaments atribuïts al codi són conclusions de lectura estàtica. Les notes són judicis de disseny, sense mesurament amb persones usuàries ni certificació de contrast.

## 2. Per àrea

### Tasques globals · llista

**Funciona.** A l’escriptori, les tres primeres files permeten identificar tasques vençudes, responsables i projectes sense obrir cap fitxa. El símbol d’avís acompanya la data i l’estat es pot canviar a la fila. [Captura d’escriptori](captures/r0/desktop-tasks-list.png)

- **Alta · El mòbil dedica més amplada a operar que a identificar la tasca.** El temporitzador té una columna pròpia i l’estat en té una altra de 9 rem. A 390 px, «Correus de confirmació de comanda» ocupa tres línies abans del projecte. Adoptaria la distribució que ja funciona dins d’un projecte: títol a tota l’amplada disponible amb el temporitzador a l’extrem, projecte a sota i una banda curta per a estat, venciment i responsable. Planificar i parlar amb l’agent poden compartir un menú d’accions amb nom accessible. [Captura mòbil](captures/r0/mobile-tasks-list.png) · [tasks.vue, fila mòbil](app/pages/tasks.vue:135)
- **Alta · La selecció massiva manca d’una entrada tàctil visible.** La primera marca apareix quan ja hi ha una fila seleccionada. El codi activa la selecció amb X o un clic amb modificador, i la barra d’accions només apareix després. Afegiria «Selecciona» al costat del recompte, amb caselles per fila durant la selecció i «Acaba la selecció» per sortir-ne. Llista global i de projecte poden reutilitzar la selecció i les dreceres existents. [Selecció amb punter](app/composables/useActiveRow.ts:180) · [Barra d’accions](app/components/TaskSelectionBar.vue:17)

### Tasques globals · tauler

**Funciona.** Al mòbil, «Pendent (11)», les fletxes i «Mou…» fan operable el tauler amb una sola columna. A l’escriptori ja hi ha salts directes a les set columnes, incloses les que queden fora de la finestra. [Captura mòbil](captures/r0/mobile-tasks-board.png) · [Navegació del tauler](app/components/TaskBoard.vue:170)

- **Alta · Un filtre visible pot descriure un conjunt diferent del que es mostra.** Per codi, en obrir Tasques des d’Avui amb dates o «meves o dels meus projectes», les etiquetes continuen sobre el tauler. La petició del tauler només rep projecte, responsable, assignació pròpia i cerca. Ampliaria el contracte i el servei de `/api/v1/task-board` perquè apliquin dates i implicació abans de calcular columnes i recomptes. El control de responsable ha d’expressar el criteri efectiu mentre sigui activa la implicació. [Filtres i muntatge del tauler](app/pages/tasks.vue:126) · [Consulta del tauler](app/components/TaskBoard.vue:17)
- **Mitjana · La navegació sembla una llegenda.** Els set salts són punts de color, noms i xifres sense cap indicació de la columna actual. «Llista» i «Tauler» també semblen iguals, tant en clar com en fosc, malgrat que el codi ja comunica la selecció al lector de pantalla. Aplicaria el tractament ple que ja té la vista activa del projecte, donaria als salts l’etiqueta «Ves a la columna» i subratllaria la columna de referència quan es desplaça el tauler. [Tauler clar](captures/r0/desktop-tasks-board.png) · [Tauler fosc](captures/r0/dark-tasks-board.png) · [Selector de vista](app/pages/tasks.vue:108)
- **Mitjana · Les metadades canvien de lloc entre targetes veïnes.** A «Passarel·la de pagament» i «Error al formulari de socis», projecte, persona, data i hores comparteixen un bloc que salta de línia segons la longitud. Donaria una línia pròpia al projecte i agruparia persona i venciment en posicions estables. Situaria les hores a la mateixa zona de cada targeta i rebaixaria el contrast de la vora de columna per destacar la targeta amb focus. [Tauler clar](captures/r0/desktop-tasks-board.png) · [TaskCard.vue](app/components/TaskCard.vue:23)

### Tasques d’un projecte · llista i tauler

**Funciona.** La fila de projecte conserva el títol complet al mòbil. A l’escriptori es poden revisar i canviar estat, responsable i venciment en columnes alineades. L’avís «Vençuda» també es llegeix en tema fosc. [Llista mòbil](captures/r0/mobile-project-tasks.png) · [Llista fosca](captures/r0/dark-project-tasks.png)

- **Alta · «1 bloquejada» identifica feina que requereix atenció però obliga a buscar-la de nou.** El codi la presenta com un recompte estàtic al costat de l’enllaç operable «Detall de les hores». La convertiria en un botó «Mostra la tasca bloquejada» que obri la llista del projecte amb el filtre corresponent i focus als resultats. El filtre ha de quedar visible i esborrable. [Capçalera del projecte](captures/r0/desktop-project-tasks.png) · [Comptadors](app/pages/projects/[id].vue:325)
- **Mitjana · Es consumeix mitja finestra abans de començar la revisió.** A l’escriptori, la primera targeta de projecte comença cap als 590 px; al mòbil, cap als 520 px CSS. Entre la identitat del projecte i el treball s’acumulen resum, navegació, entrada ràpida, cerca i selector de columna. Al mòbil posaria cerca, filtres i «Afegeix» en una barra compacta que desplegui l’entrada en prémer el botó. A l’escriptori aproparia el selector de vista a la cerca i mantindria l’entrada ràpida disponible amb una tecla. [Tauler d’escriptori](captures/r0/desktop-project-board.png) · [Tauler mòbil](captures/r0/mobile-project-board.png) · [Controls de la pàgina](app/pages/projects/[id].vue:359)

### Fitxa de tasca

**Funciona.** La fitxa manté el projecte d’origen i l’accés directe al temporitzador. El codi gestiona el retorn del focus i permet recórrer les tasques amb J/K. [Fitxa d’escriptori](captures/r0/desktop-task-sheet.png) · [Gestió del focus](app/components/TaskSheet.vue:94)

- **Alta · Es pot sortir amb una descripció sense desar.** Per codi, superar 20.000 caràcters impedeix el desament i mostra un avís, però el botó de tancament i J/K continuen la navegació. Si la petició falla, la recàrrega també pot substituir l’esborrany. Faria que el desament retornés un resultat explícit. Davant d’un error, mantindria l’esborrany en memòria i el focus a l’editor, amb «Torna-ho a provar» o «Descarta els canvis». Aplicaria el mateix criteri a tancar, canviar de tasca i tornar enrere. [Desament i tancament](app/components/TaskSheet.vue:187) · [Canvi de tasca](app/components/TaskSheet.vue:144) · [Recàrrega en cas d’error](app/components/TaskSheet.vue:174)
- **Alta · La primera pantalla serveix per emplenar camps, però costa entendre la feina.** «Sistema de components» hi surt dues vegades. A 390 px, la descripció tot just comença al peu de pantalla i les subtasques queden més avall. Faria el títol editable amb una acció d’edició accessible, mantindria estat, responsable i venciment a la capçalera i situaria a continuació la descripció i les subtasques. Prioritat, fita i objectiu poden anar a «Propietats». Conservaria el nom accessible del diàleg i el focus visible en obrir-lo. [Fitxa mòbil](captures/r0/mobile-task-sheet.png) · [Capçalera i camps](app/components/TaskSheet.vue:231)
- **Mitjana · Una mateixa estimació obliga a treballar en dues unitats.** A dalt s’editen «900» minuts i a baix es llegeixen «12 h registrades de 15 h estimades». Posaria l’estimació al costat del temps registrat amb edició en hores i minuts i un únic valor enter en minuts a l’API. Mostraria l’estat de desament també per als camps, reutilitzant l’anunci que ja té la descripció. [Fitxa d’escriptori](captures/r0/desktop-task-sheet.png) · [Camp d’estimació](app/components/TaskSheet.vue:242)

### Projectes · llista i cartera

**Funciona.** La llista permet veure «82 h de 80 h», el venciment i la tasca bloquejada de Fusteria Bosc en una sola fila. La cartera posa aquest projecte al capdamunt i dona els motius. El consum d’hores i l’avanç tenen etiquetes diferents. [Llista clara](captures/r0/desktop-projects-list.png) · [Llista fosca](captures/r0/dark-projects-list.png) · [Cartera](captures/r0/desktop-projects-portfolio.png)

- **Alta · Dues lectures legítimes semblen un diagnòstic contradictori.** Manteniment Cooperativa Verd i Reserves Hotel Mar Blau passen de «Va bé» a la llista a «En risc» a la cartera. La causa visible és «Cost incomplet». L’especificació distingeix la lectura d’equip de la lectura segons permisos. Titularia la primera «Salut d’equip» i explicitaria a la cartera «Salut amb indicadors econòmics» quan correspongui. Mantindria el càlcul i els permisos al servidor. [Llista mòbil](captures/r0/mobile-projects-list.png) · [Cartera mòbil](captures/r0/mobile-projects-portfolio.png) · [Dues lectures de salut](docs/product-spec.md:162)
- **Mitjana · El motiu que permet actuar queda enterrat entre fórmules.** La primera fila de cartera mòbil dedica sis línies a quatre senyals seguits. A les files «No avaluable», en canvi, el nombre de senyals no avaluables només apareix a l’escriptori. Mostraria primer un motiu concret, com «Entrega vençuda fa 3 dies amb feina oberta», i «3 motius més» com a desplegable. Reutilitzaria els enllaços existents a la secció pertinent i el mateix resum de manca de dades en tots dos formats. Si cal establir un motiu principal, l’ordenaria el servei segons la gravetat i un desempat documentat. [Cartera mòbil](captures/r0/mobile-projects-portfolio.png) · [Presentació dels motius](app/components/HealthPortfolio.vue:88) · [Enllaços per senyal](app/composables/useHealth.ts:20)
- **Mitjana · El resum de salut pot semblar complet amb una sola pàgina carregada.** El codi demana 50 projectes i compta només les files carregades. Aquest límit no afecta els set projectes de la captura. Faria retornar a `/api/v1/projects/health` els totals del conjunt filtrat i autoritzat, independents del cursor. Mentrestant, «Recompte dels projectes carregats» descriuria amb precisió les xifres actuals. [Paginació i recompte](app/components/HealthPortfolio.vue:35)

## 3. Pla per arribar a ≥ 9/10

L’impacte és una estimació de punts **a l’àrea indicada**. Diverses intervencions milloren el mateix recorregut i els guanys se solapen. S és un ajust local, M afecta un component o contracte i L travessa diversos recorreguts.

| Ordre | Millora i criteri per validar-la | Impacte estimat | Esforç |
|---:|---|---|:---:|
| 1 | Protegir l’esborrany. Amb error de xarxa o text massa llarg, tancar i J/K permeten recuperar l’edició. | Fitxa UX +1,3 | M |
| 2 | Fer efectius els filtres d’Avui al tauler. Llista i tauler respecten la mateixa finestra i implicació. | Tauler UX +1,1 | M |
| 3 | Identificar les dues lectures de salut. Qui gestiona Verd pot explicar per què les insígnies difereixen. | Projectes UX +0,8 | S |
| 4 | Reordenar la fitxa i unificar el títol. A 390 px es llegeix el contingut de la tasca a la primera pantalla. | Fitxa UI +1,4 / UX +1,0 | M |
| 5 | Refer la fila global mòbil. El títol aprofita l’amplada i es pot llegir el venciment sense obrir la fitxa. | Llista global UI +1,1 / UX +0,8 | M |
| 6 | Fer visible «Selecciona» a les dues llistes. Es poden reassignar dues tasques amb tacte i també amb teclat. | Llistes UX +0,9 | M |
| 7 | Connectar «1 bloquejada» amb les tasques corresponents i simplificar la capçalera. A 390 px es pot passar del resum a la primera tasca amb una acció. | Tasques de projecte UI +0,8 / UX +1,0 | M |
| 8 | Distingir vista activa i salts de columna. En clar, en fosc i amb teclat s’identifiquen la vista i la destinació. | Tauler UI +0,8 / UX +0,6 | S |
| 9 | Fixar la jerarquia de les targetes. Projecte, responsable, venciment i hores es localitzen al mateix lloc en targetes consecutives. | Tauler UI +0,9 / UX +0,5 | M |
| 10 | Resumir els motius i donar accés al detall. Es pot passar del retard de Fusteria Bosc a la secció pertinent. | Projectes UI +0,9 / UX +0,7 | M |
| 11 | Editar l’estimació al costat del temps registrat i confirmar el desament. «15 h» es desa com a 900 minuts. | Fitxa UI +0,5 / UX +0,5 | M |
| 12 | Servir totals de cartera independents de la pàgina. «Carrega’n més» conserva els totals amb els mateixos filtres. | Projectes UX +0,4 | M |

Per atorgar el 9, repetiria tres recorreguts a 1440 i 390 px: prioritzar un projecte en risc fins a trobar la feina afectada, reassignar dues tasques filtrades i editar una fitxa amb un desament fallit. Comprovaria la recuperació del text, el conjunt resultant i el retorn del focus amb teclat. L’augment de nota dependrà del resultat d’aquests recorreguts.
