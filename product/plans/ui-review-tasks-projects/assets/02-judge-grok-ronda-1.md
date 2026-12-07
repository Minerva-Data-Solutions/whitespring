# Revisió UI/UX — Tasques i projectes (ronda 1)

Jutjat sobre les 17 captures de `scratchpad/r0` i el codi d’aquestes pàgines. La nota global no és la mitjana: pesa el recorregut diari (llista global, tasques del projecte, fitxa). 9 vol dir que una persona que obre això cada matí no ensopega amb res.

No penalitzo la barra inferior del mòbil al mig de les captures de pàgina sencera, el `dd/mm/yyyy` dels camps de data buits, ni que el tauler quedi tallat per la vora de la finestra. «Mou…» és l’etiqueta sencera (`i18n`, `board.move`), no un text escapçat. «Cancel·lada» a la llegenda del tauler es llegeix sencer al codi; no el dono per tallat.

## 1. Notes

| Àrea | UI | UX |
|---|---:|---:|
| Tasques globals, llista | 7,2 | 6,5 |
| Tasques globals, tauler | 7,0 | 7,1 |
| Tasques d’un projecte (llista i tauler) | 6,4 | 6,6 |
| Fitxa de tasca | 5,4 | 5,2 |
| Projectes: llista i cartera | 7,4 | 6,7 |
| **Global** | **6,5** | **6,3** |

El sistema visual aguanta (paper, píndoles amb paraula i icona, venciment en llengua, «sense pressupost» i no un zero). El que impedeix pujar de 7 és que la fitxa és un formulari, que les dues llistes amaguen la prioritat, i que la cartera explica el risc en un paràgraf.

## 2. Per àrea

### 2.1 Tasques globals, llista

**Què funciona.** A l’escriptori (`desktop-tasks-list`) és una taula densa i llegible: títol, projecte a sota, estat en píndola, venciment dit com es diu («Ahir», «Avui», «dv., 4 de des.») i el retard amb icona i paraula, no només color (`DueDate.vue:19-21`). L’ordre el posa el servidor per venciment, buits al final (`server/services/tasks.ts:59`). Filtres, comptador «30 tasques», exportació i el model de teclat (fila activa, selecció, lletres) hi són.

**Defectes**

1. **Alta — La prioritat no es veu.** La llista demana `priority` al servidor (`tasks.ts:41`) i el passa al model de teclat (`tasks.vue:87`), però la fila no la pinta (`tasks.vue:141-156`). A `desktop-tasks-board` la mateixa «Passarel·la de pagament» és Urgent; a `desktop-tasks-list` és una fila verda «En curs» amb la data en vermell. Qui tria feina des de la llista no distingeix urgent de normal.
   Proposta: a la cel·la del títol, la mateixa insígnia que `TaskCard.vue:21` (alta / urgent, amb la paraula). Les quatre prioritats, si es volen totes, en text curt (`tasks.priorities.*`), no un select més.

2. **Alta — Al mòbil la llista no cap.** Vist a `mobile-tasks-list`: títols escapçats, estat enganxat al títol, moltes files il·legibles. El codi, per sota de `md`, fixa tres columnes i reserva 9rem a l’estat (`tasks.vue:136-137`, `max-md:w-36`); responsable i venciment passen sota el títol (`tasks.vue:147-148`). En 390px el títol es queda amb menys de la meitat. No és la taula d’escriptori encongida: és una taula de tres columnes que continua sent una taula.
   Proposta: per sota de `md`, la mateixa fila apilada que `ProjectTaskList.vue:68-80` (títol a l’ample, sota estat + data dita + responsable). Treure `table-fixed` en aquesta amplada.

3. **Mitjana — L’exportació ignora el que es veu.** El botó és un enllaç nu a `/api/v1/exports/tasks.csv` (`tasks.vue:104`). El contracte només accepta `projectId` (`server/contracts/routes.ts:840`). Amb «Assignades a mi» activat (la captura i el valor per defecte, `tasks.vue:10`) la pantalla és un subconjunt i el CSV no. Cal que el servidor accepti els mateixos filtres que `listTasks` (assignee, status, q, dueFrom, dueBefore) i que l’enllaç els hi passi.

4. **Mitjana — Trenta files planes.** L’ordre per data és el bo, però no hi ha tall visual entre vençudes, avui i la resta, ni agrupar per projecte. El nom del projecte és text mut sota el títol (`tasks.vue:145`). Amb les files ja carregades n’hi ha prou per posar un encapçalament («Vençudes», «Avui», «Aquesta setmana», «Sense data»); no cal un camp nou.

5. **Baixa — La selecció massiva no s’endevina amb el ratolí.** La barra (`TaskSelectionBar.vue:17`) només apareix un cop hi ha selecció, i la fila només mostra el vist quan ja està seleccionada (`tasks.vue:142`). Sense la `?`, un canvi massiu no existeix. Una casella (visible al focus i al hover, sempre al tacte) sobre el mateix model.

6. **Baixa — No s’hi pot anotar una tasca.** La capçalera només exporta (`tasks.vue:103-104`). Crear viu al projecte. Des d’aquí, un «Nova tasca» que demani el projecte i faci el POST que ja fa `projects/[id].vue` (`createTask`).

### 2.2 Tasques globals, tauler

**Què funciona.** Columnes amb recompte, fet i cancel·lada plegades, botons per saltar-hi quan no hi caben (`TaskBoard.vue:171-178`, vistos a `desktop-tasks-board` i `dark-tasks-board`). Al mòbil, una columna amb anterior/següent (`mobile-tasks-board`, `TaskBoard.vue:162-168`): és l’adaptació correcta. La targeta diu projecte, persona, data, hores contra estimació només si n’hi ha (`TaskCard.vue:14`), subtasques i prioritat alta/urgent amb paraula. Arrossegar té el camí «Mou…» per teclat i dit (`TaskBoard.vue:31`, `213-219`). El tema fosc no afegeix un defecte nou: els mateixos.

**Defectes**

1. **Mitjana — La meta de la targeta és una frase grisa.** Projecte, persona, data, hores, subtasques i objectiu comparteixen `text-meta` (`TaskCard.vue:23-29`). A `desktop-tasks-board` es llegeix com un paràgraf. El venciment vençut sí que crida (`DueDate`); «22 h / 10 h» de la passarel·la, no. El càlcul ja és a la targeta (`loggedMinutes` i `estimateMinutes`): si les hores registrades passen de l’estimació, la mateixa marca que el retard (paraula + `--late`, no només color). Partir la meta en dues línies: context (projecte, persona) i senyals (data, hores, subtasques).

2. **Mitjana — «Mou…» pesa més que el contingut.** Cada targeta de `w-72` (`TaskBoard.vue:188`) tanca amb play, planificar i un botó de text (`TaskBoard.vue:216-219`). A les tres captures del tauler és la franja que més es repeteix. Deixar el botó (cal per al dit i el teclat) amb icona i l’`aria-label` que ja porta el títol; el text «Mou…» viu al menú.

3. **Baixa — El filtre de prioritat no existeix.** La pàgina filtra projecte, persona, estat i text (`tasks.vue:61-66`). Urgent només es veu si la targeta entra al viewport. Amb `priority` ja a la fila, un select més al costat de l’estat. Si la llista ve paginada, el filtre l’ha d’aplicar `listTasks`, no el navegador.

4. **Baixa — La quarta columna es talla en sec.** A `desktop-tasks-board` «Bloquejada» queda a mitja targeta. El salt per botons ho compensa; falta un degradat a la vora del `overflow-x-auto` (`TaskBoard.vue:181`) perquè es vegi que la graella continua. No és el retall de la captura: és la columna a mitges dins la finestra.

### 2.3 Tasques d’un projecte

**Què funciona.** La franja d’hores (`desktop-project-tasks`: 64 h de 120 h, 53 %, 12 obertes, 1 bloquejada) és el resum que es necessita, i el detall és un enllaç (`projects/[id].vue:308-331`). Afegir, enganxar una llista i canviar estat, persona i data a la fila. Al mòbil les seccions esdevenen un select «Tasques · Llista» (`[id].vue:338-347`) i la fila s’apila (`mobile-project-tasks`). El tauler del projecte reutilitza el component i al telèfon també és una columna (`mobile-project-board`). El fosc (`dark-project-tasks`) conserva el contrast del venciment.

**Defectes**

1. **Alta — El venciment deixa de ser una data dita.** A la llista global és «dv., 4 de des.»; aquí és un `<input type="date">` sempre visible (`TaskFields.vue:32`, graella a `ProjectTaskList.vue:63-79`). Vist a `desktop-project-tasks` i `dark-project-tasks`: `05/12/2026` i, al costat, «Vençuda». El `dd/mm/yyyy` buit no el compto; el format numèric de les dates plenes, sí. Qui passa de la llista global a la del projecte perd «ahir / demà / divendres».
   Proposta: pintar `DueDate` i obrir l’input només amb focus o en activar la cel·la. En desar, el mateix `patch` d’ara. L’avís «Vençuda» ja és el bo (`TaskFields.vue:33`); s’ha de quedar quan l’input no té el focus.

2. **Alta — Tampoc hi ha prioritat ni hores.** La fila té estat, responsable i data (`ProjectTaskList.vue:77-79`). La targeta del mateix projecte (`desktop-project-board`) sí que diu «Alta» i «0 min / 6 h». La llista és on es treballa cada dia i és la vista pobra. Mateixa insígnia que a la targeta, i les hores si l’API de les tasques del projecte ja les torna; si no, les ha de tornar el servidor (el tauler ja les calcula a `GET /task-board`), no el navegador.

3. **Mitjana — «1 bloquejada» no porta enlloc.** La franja i la llista de projectes pinten un badge (`[id].vue:326`, `projects/index.vue:207` i `:224`). No és un enllaç. El filtre d’estat de les tasques és estat local (`ProjectTaskFilters.vue:6`), no és a l’adreça. Posar `status` al query (la pestanya ja hi és) i fer que el badge apunti a `?tab=tasks&status=blocked`. El filtratge pot continuar al client sobre la llista que la pàgina ja té; la URL només ha de fixar el filtre.

4. **Mitjana — Massa crom abans de la primera targeta.** A `desktop-project-board` es veuen dues targetes per columna: capçalera, franja d’hores, pestanyes, Llista/Tauler, afegir, cerca. Al mòbil (`mobile-project-tasks`) el mateix bloc empeny la feina avall. La franja pot ser una sola línia que es plegui a la pestanya Tauler; Llista/Tauler ja són el canvi de vista, no cal repetir-los com a pestanya de segon nivell si el select del mòbil ja diu «Tasques · Llista».

5. **Baixa — Persona i estat són sempre un formulari.** Correcte per editar, car per llegir dotze files (`desktop-project-tasks`). Amb el venciment en mode lectura (defecte 1), deixar l’estat en píndola —ja és un `select` tenyit (`StatusSelect.vue:22`)— i la persona com a nom fins al focus, igual que la data.

### 2.4 Fitxa de tasca

**Què funciona.** Panell lateral a l’escriptori i pantalla sencera al mòbil (`TaskSheet.vue:211`, `desktop-task-sheet`, `mobile-task-sheet`). El projecte enllaça, hi ha temporitzador i planificar, l’estat és la píndola, i un cop desat el temps es diu en hores («12 h registrades de 15 h», `TaskSheet.vue:272`). Descripció amb blocs, blocs planificats i subtasques hi són. El focus visible es veu.

**Defectes**

1. **Alta — El títol hi és dues vegades, i el primer sembla un camp.** `desktop-task-sheet` i `mobile-task-sheet` mostren «Sistema de components» dins un requadre i, a sota, l’etiqueta «Títol» amb el mateix text. El requadre és l’`h2` amb `tabindex="-1"` (`TaskSheet.vue:231`), que en obrir agafa el focus i pinta el contorn de `:focus-visible` (`main.css:143`). El camp de veritat és un altre (`TaskSheet.vue:234`).
   Proposta: un sol control, el títol, amb estil de títol (`text-xl`), sense etiqueta «Títol». L’`h2` es queda per al nom accessible si el focus va a aquest input (`aria-labelledby` pot apuntar-hi). Treure el focus automàtic que dibuixa una caixa al voltant d’un text que no s’edita.

2. **Alta — L’estimació es demana en minuts.** L’etiqueta és «Estimació (minuts)» i el valor és `900` (`TaskSheet.vue:242`, les dues captures). La mateixa fitxa, just a sota, i la targeta diuen «12 h / 15 h». El servidor guarda minuts; la pàgina ha de parlar en hores i enviar minuts, com ja fa l’alta de projecte amb el pressupost (`projects/index.vue:65`, hores × 60). Pas de 0,25 h. No és una dada nova.

3. **Alta — La primera pantalla és un formulari de configuració.** Graella de vuit camps a dues columnes (`TaskSheet.vue:233-249`), descripció buida, després temps, després blocs, i les subtasques les últimes (`TaskSheet.vue:287`). A `desktop-task-sheet` el tall és a «Propers blocs»: les subtasques que la targeta resumeix («1/3») no es veuen. Qui obre la fitxa vol el títol, quatre propietats, què s’ha de fer i les subtasques.
   Proposta: sota el títol, una fila (estat, prioritat, responsable, venciment). Després la descripció i les subtasques. Fita, objectiu i estimació, a una segona línia o darrere «Més». El text d’ajuda dels blocs (`taskSheet.descriptionHelp`) només quan l’editor té el focus.

4. **Mitjana — Prioritat i estat no parlen igual.** L’estat és una píndola; la prioritat és un `select` blanc (`TaskSheet.vue:236-237`). La targeta ja tenyeix urgent i alta. El mateix criteri a la fila de propietats.

No demano un fil de comentaris ni un motiu de bloqueig: aquestes pantalles no els tenen a l’API. Si es volen, són camps nous del servidor, no un text que la UI s’hagi deixat.

### 2.5 Projectes: llista i cartera

**Què funciona.** La llista (`desktop-projects-list`, `dark-projects-list`) és la millor pantalla del conjunt: client, estat, salut amb icona i paraula, venciment dit, hores contra pressupost amb barra, 102 % amb icona i la paraula de sobrepassament (`projects/index.vue:217-220`), «sense pressupost» quan no n’hi ha (`:216`), obertes i bloquejades. El fosc conserva el vermell del 102 % i del venciment. Al mòbil esdevenen fitxes (`mobile-projects-list`) i no perden els fets. La cartera ordena de pitjor a millor i el servidor decideix el nivell.

**Defectes**

1. **Alta — El motiu de la cartera no es pot llegir.** A `desktop-projects-portfolio` la cel·la de Botiga és un sol paràgraf: nom del senyal, detall, llindar, fita, data, cost, units per « · ». Ho fa `useHealth.ts:50` i `HealthPortfolio.vue:96-98`. El mateix mur a `mobile-projects-portfolio`. `solveLink` ja sap a quina pestanya es resol cada senyal (`useHealth.ts:20-23`, `:48`) i la taula no l’usa.
   Proposta: un senyal actiu per línia, nom curt (`health.signal.*`) i el detall al `title` o a la segona línia en `text-meta`. Cada línia és un enllaç `solveLink(projectId, code)`. El text llarg de `health.detail.budget_ahead_minutes` es queda per a la fitxa de salut del projecte, no per a la columna.

2. **Mitjana — La llista que s’obre primer amaga el foc.** L’ordre és el nom (`server/services/projects.ts:67`). A `desktop-projects-list` Botiga (fora de pla, vençuda, 102 %) és la segona fila, sota un esborrany «No avaluable». La cartera sí que posa Botiga primera. Un control d’ordre sobre les files ja carregades: «Per salut» (l’ordre que ja torna `GET /projects/health`) i «Per nom». Si més endavant la llista es pagina, l’ordre l’ha de fer el servidor.

3. **Mitjana — Els recomptes de la cartera no filtren.** «Fora de pla: 1 · En risc: 3…» és un `<p>` (`HealthPortfolio.vue:62-64`). El `select` de nivell ja filtra pel query. Cada recompte ha de ser un botó que fixa `level`.

4. **Mitjana — «0 %» al costat de «Va bé» no diu de què.** El servidor omet l’avanç si no hi ha cap estimació (`server/services/health/signals.ts:131`). Quan el pinta, `progressPct` (`useHealth.ts:51`) ignora `unestimatedTasks`. A `desktop-projects-portfolio`, Intranet és «Va bé», «Cap senyal de risc» i «0 %»; a la llista el mateix projecte és «0 min, sense pressupost». Són dues mesures i la cel·la no ho diu. Mostrar «0 % de les hores estimades» i, si `unestimatedTasks > 0`, «i N sense estimació». Cap d’això és un càlcul nou.

5. **Baixa — Al mòbil es perd la barra.** La barra viu a la cel·la d’escriptori (`projects/index.vue:217-219`); la fitxa del mòbil només escriu el percentatge (`:205`). A `mobile-projects-list` es veu «(102 %)» i «(0 %)» sense la barra. La mateixa barra de 8px sota les hores, a l’ample de la fitxa.

6. **Baixa — Dos badges per fila, el de treball a sota.** Estat («Actiu») i salut («Fora de pla») apilats (`projects/index.vue:212`). La salut és la que es busca; l’estat de flux és secundari. Salut a la línia del nom, estat en text mut.

## 3. Pla per arribar a ≥ 9

Impacte sobre la nota **global**. Se solapen (arreglar la fitxa i les llistes mou les dues notes); la suma no és aritmètica. Fets tots, la global queda al voltant de 9,0 UI / 9,0 UX. Esforç: S un o dos fitxers de presentació, M travessa pàgina i contracte o reordena la fitxa.

| # | Canvi | Impacte global | Esforç |
|---|---|---|---|
| 1 | Fitxa: un sol títol editable; treure el camp «Títol» i el focus que dibuixa una caixa a l’`h2` (`TaskSheet.vue:231-234`) | UX +0,3 · UI +0,4 | S |
| 2 | Fitxa: fila de propietats (estat, prioritat, responsable, venciment); descripció i subtasques a la primera pantalla; fita, objectiu i estimació darrere | UX +0,6 · UI +0,4 | M |
| 3 | Estimació de la fitxa en hores; el PATCH segueix en minuts (com el pressupost a `projects/index.vue:65`) | UX +0,3 | S |
| 4 | Prioritat visible a la llista global i a la del projecte, amb la insígnia de `TaskCard.vue:21`. La dada ja ve a la llista global | UX +0,4 · UI +0,2 | S |
| 5 | Llista del projecte: `DueDate` en repòs, `<input type="date">` només en editar (`TaskFields.vue:32`) | UX +0,4 · UI +0,3 | M |
| 6 | Cartera: un senyal per línia i enllaç `solveLink`; el detall llarg fora de la columna (`useHealth.ts:50`, `HealthPortfolio.vue:96`) | UX +0,3 · UI +0,3 | M |
| 7 | Llista global al mòbil: files apilades, no `table-fixed` amb 9rem d’estat (`tasks.vue:136-137`) | UX +0,3 · UI +0,2 | M |
| 8 | Targeta: si les hores passen de l’estimació, paraula + `--late` (`TaskCard.vue:14`, `:27`) | UX +0,2 | S |
| 9 | CSV de tasques amb els filtres de la pantalla. El servidor ha d’acceptar-los: avui l’export només té `projectId` (`routes.ts:840`, `tasks.vue:104`) | UX +0,2 | M |
| 10 | Ordre de la llista de projectes: «Per salut» a més de «Per nom» (`projects.ts:67`). Sobre les files ja carregades; si es pagina, al servidor | UX +0,2 | S |
| 11 | «N bloquejades» obre `?tab=tasks&status=blocked` (`projects/index.vue:224`, `[id].vue:326`, filtre avui local) | UX +0,2 | M |
| 12 | Llista global: talls «Vençudes / Avui / Aquesta setmana / Sense data» sobre l’ordre que ja torna el servidor | UX +0,2 | S |
| 13 | «Mou…» com a icona amb l’`aria-label` actual (`TaskBoard.vue:216-219`) | UI +0,2 | S |
| 14 | Avanç de la cartera: «% de les hores estimades» i el recompte sense estimació, que ja ve a la resposta (`signals.ts:131`, `useHealth.ts:51`) | UX +0,15 · UI +0,1 | S |
| 15 | «Nova tasca» a Tasques globals: demana el projecte i fa el POST que ja existeix | UX +0,15 | M |

L’ordre és el del matí: primer la fitxa, que s’obre a cada tasca; després llegir prioritat i dates a les llistes; després entendre per què un projecte està fora de pla sense desxifrar un paràgraf.
