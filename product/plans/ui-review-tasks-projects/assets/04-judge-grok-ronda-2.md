# Revisió UI/UX — Tasques i projectes (ronda 2)

Jutjat sobre les 17 captures de `scratchpad/r1` i el codi d’aquestes pàgines (diff sense aplicar). No he navegat l’app: el que dic de clics, del CSV i del diàleg de descart surt del codi, i ho marco. La nota global no és la mitjana: pesa el recorregut del matí (llista global, tasques del projecte, fitxa). 9 vol dir que una persona que obre això cada dia no ensopega amb res.

No penalitzo la barra inferior del mòbil al mig de les captures de pàgina sencera, el `dd/mm/yyyy` dels camps de data buits, ni que el tauler quedi tallat per la vora de la finestra. El degradat de vora hi és al codi (`TaskBoard.vue:250-252`); a les captures la columna «Bloquejada» segueix a mitges, que és aquest retall.

## Estat dels punts de la ronda 1

| Punt | Estat | Evidència |
|---|---|---|
| Fitxa: un sol títol, sense la caixa de focus a l’`h2` | Resolt | `desktop-task-sheet` i `mobile-task-sheet`: «Sistema de components» una vegada. L’`h2` és només per al nom accessible (`TaskSheet.vue:465`); el control és el textarea amb estil de títol (`:468-472`). |
| Fitxa: fila de propietats, descripció i subtasques abans del temps; fita i estimació darrere | Resolt | Les dues captures de la fitxa: estat, prioritat, responsable, venciment; «Més propietats: Fita · Estimació: 15 h»; després descripció, subtasques, temps, blocs (`TaskSheet.vue:475-589`). |
| Estimació en hores; el valor desat segueix en minuts | Resolt | El resum diu «15 h» i el temps «12 h registrades de 15 h estimades». El camp és `taskSheet.estimateHours` (`TaskSheet.vue:521-525`). |
| Prioritat (alta / urgent, amb la paraula) a les dues llistes | Resolt | `desktop-tasks-list` i `desktop-project-tasks`: insígnies «Urgent» i «Alta». `PriorityBadge.vue:8-10`, files a `tasks.vue:216` i `ProjectTaskList.vue:111`. |
| Llista del projecte: data dita en repòs, input només en editar | Resolt | `desktop-project-tasks` i `dark-project-tasks`: «ds., 5 de des.» + «Vençuda», «Demà», «Sense data». `TaskFields.vue:86-99`. |
| Cartera: un senyal per línia, enllaç al lloc on es resol | Resolt | `desktop-projects-portfolio`: cada senyal és una línia (nom, «greu», detall a sota). `HealthReasons.vue:35-37` enllaça amb `solveLink`. Al mòbil el detall es plega: vegeu el defecte nou, no és que la línia no existeixi. |
| Llista global al mòbil: files apilades, sense columna d’estat de 9rem | Resolt | `mobile-tasks-list`: títol, projecte i una franja d’estat / data / persona. Graella a `tasks.vue:242-252`. El que queda és la barra de filtres, no la taula estreta. |
| Targeta: hores per sobre de l’estimació amb icona i paraula | Resolt | `desktop-tasks-board` i `dark-tasks-board`: «22 h / 10 h per sobre», «2 h / 1 h per sobre», en vermell i amb avís. `TaskCard.vue:35-36`. El booleà el calcula el servidor (`task-board.ts:84`). |
| CSV amb els filtres de la pantalla | Resolt (codi) | `tasks.vue:61-71` construeix l’enllaç amb responsable, projecte, estat, text i finestra de dates. El contracte els accepta (`routes.ts:840`). La captura només ensenya el botó. |
| Llista de projectes ordenable per salut | Resolt | `desktop-projects-list` i `dark-projects-list`: «Ordre: Per salut», Botiga (fora de pla) la primera. Per defecte `projects/index.vue:14`; l’ordre el fa el servidor (`projects.ts:92`). |
| «N bloquejades» obre la llista filtrada | Resolt | La insígnia és un enllaç a `?tab=tasks&status=blocked` (`ProjectTrackingCell.vue:26-28` i `[id].vue:149-151`, `:368-370`). Amb el filtre actiu, el xip es queda visible i es pot treure (`ProjectTaskFilters.vue:47-51`). Les captures no el tenen premut. |
| Talls Vençudes / Avui / Aquesta setmana / Més endavant / Sense data | Resolt | `desktop-tasks-list`. Presentació sobre l’ordre del servidor (`tasks.vue:80-88`). |
| «Mou…» com a icona amb el nom accessible | Resolt | Les tres captures del tauler: icona al capdavall de la targeta, sense el text. `TaskBoard.vue:231-234` (`aria-label` amb el títol). |
| Avanç: «% de les hores estimades» i les tasques sense estimació | Resolt | `desktop-projects-portfolio`: «35 % de les hores estimades», «1 tasca sense estimació» al costat de «Va bé». `HealthPortfolio.vue:52-54`. |
| «Nova tasca» a Tasques globals | Resolt | `desktop-tasks-list`, `mobile-tasks-list`, `desktop-tasks-board`: botó «Nova tasca». `NewTaskDialog` a `tasks.vue:148`. |
| Selecció amb una entrada visible (l’altre jutge: les dues llistes) | Parcial | A la llista global, «Selecciona» és a la barra (`tasks.vue:173-175`) i obre una casella per fila (`:207-209`). A la llista del projecte la barra només apareix quan ja hi ha selecció (`ProjectTaskList.vue:84`); amb el dit no s’hi entra. |
| Filtres d’Avui (dates, implicació) també al tauler | Resolt (codi) | El tauler rep `dueFrom`, `dueBefore` i `involved` (`tasks.vue:183-184`, `TaskBoard.vue:19-21`) i el contracte els aplica (`routes.ts:795`). Les captures del tauler no porten aquest query: no es veu el xip. |
| Vista activa distingida; els salts diuen «Ves a la columna» | Parcial | «Tauler» va ple de tinta a `desktop-tasks-board` i `dark-tasks-board` (`tasks.vue:155`). Hi ha l’etiqueta «Ves a la columna» (`TaskBoard.vue:185`). Cap botó marca la columna que es veu. |
| Jerarquia fixa de la targeta | Resolt | Projecte a part; persona i data a una fila; hores i subtasques a la següent, alineades (`TaskCard.vue:31-40`). Es llegeix igual a les targetes veïnes de `desktop-tasks-board`. |
| Esborrany de la descripció en tancar o canviar de tasca | Resolt (codi) | Tancar, Esc, J/K, enrere i un enllaç passen per `mayLeave`: desa, i si falla pregunta i torna el focus a l’editor (`TaskSheet.vue:192-202`). No surt a les captures. |
| Dues lectures de salut que es contradiuen | Resolt | A la ronda 1, Cooperativa i Hotel eren «Va bé» a la llista i «En risc» a la cartera. Ara són «En risc» a les dues (`desktop-projects-list` i `desktop-projects-portfolio`). El nivell de la llista és la lectura de qui mira, la mateixa que la cartera (`responses.ts:711`, `projects.ts:88`). |
| Motius de la cartera enterrats | Parcial | A l’escriptori es llegeixen. Al mòbil (`mobile-projects-portfolio`) Botiga ensenya el percentatge d’hores i amaga «Vençut fa 3 dies» darrere «3 motius més». |
| Totals de cartera independents de la pàgina | Resolt (codi) | Els recomptes surten de `totals` del servidor i el peu diu el total encara que la pàgina en mostri menys (`HealthPortfolio.vue:50`, `:78-79`). La captura té 7 projectes, que és el conjunt sencer: el peu no es posa a prova visualment. |
| Massa crom abans de la primera tasca del projecte | Resolt | `desktop-project-tasks` ensenya la taula amb les dotze files a la finestra; `mobile-project-tasks` arriba a la primera tasca sota un resum d’una franja. Llista/Tauler al telèfon viuen al select «Tasques · Llista» (`[id].vue:384-393`, el segment és `max-sm:hidden` a `:410`). |

Cap punt de la ronda 1 ha empitjorat. El que falta és un altre defecte, no una reculada.

## 1. Notes

| Àrea | UI | UX |
|---|---:|---:|
| Tasques globals, llista | 8,3 | 8,0 |
| Tasques globals, tauler | 8,6 | 8,5 |
| Tasques d’un projecte (llista i tauler) | 8,1 | 7,9 |
| Fitxa de tasca | 8,5 | 8,4 |
| Projectes: llista i cartera | 8,6 | 8,3 |
| **Global** | **8,3** | **8,1** |

El salt des de 6,5 / 6,3 és el de les coses que es feien servir malament: la fitxa ja explica la feina, les llistes diuen la prioritat i la data, la cartera es pot llegir. El que encara separa d’un 9 és que la llista on es tria la feina del dia calla les hores que el tauler crida, i que en obrir un projecte «En risc» el diagnòstic desapareix.

El tema fosc (`dark-tasks-board`, `dark-project-tasks`, `dark-projects-list`) no afegeix un defecte: el venciment, el 102 % i les insígnies es llegeixen igual que en clar.

## 2. Per àrea

### 2.1 Tasques globals, llista

**Què funciona.** A `desktop-tasks-list` la feina vençuda va primera, amb la paraula del grup, la prioritat dita i la data dita («dv., 4 de des.»). «Nova tasca», «Selecciona» i l’exportació són a la capçalera. Al mòbil (`mobile-tasks-list`) la fila ja no és una taula de tres columnes: títol amb la insígnia, projecte, i a sota estat, data i persona.

**Defectes**

1. **Mitjana — La llista del matí no diu que la feina s’ha passat d’hores.** A `desktop-tasks-board`, «Passarel·la de pagament (Redsys)» és «22 h / 10 h per sobre» i «Error al formulari de socis» és «Urgent» amb «0 min / 1 h 30 min». A `desktop-tasks-list` les mateixes files són un títol, una insígnia i una data: ni hores ni subtasques. La resposta de `GET /tasks` ja porta `loggedMinutes`, `estimateMinutes` i `subtasks` (`responses.ts:777-780`). La fila no els pinta (`tasks.vue:213-224`).
   Proposta: sota el títol, la mateixa franja que `ProjectTaskList.vue:113-118`. Si `estimateMinutes` hi és i `loggedMinutes` el passa, la marca de `TaskCard.vue:35-36` (icona, «per sobre», `--late`). El criteri ha de ser el del servidor (`task-board.ts:84`: més minuts registrats que estimats, i mai sense estimació). Si la llista i el tauler han de compartir un sol booleà, afegir `overEstimate` a `TaskListItem` allà on el tauler ja el calcula; no el recalculis amb una regla diferent al navegador.

2. **Mitjana — Al telèfon, els filtres ocupen la primera pantalla.** `mobile-tasks-list`: cerca, Llista/Tauler, projecte, persona, estat, «Assignades a mi», el recompte i «Selecciona» van abans del grup «Vençudes». Tot és sempre visible (`tasks.vue:151-176`). La pàgina del projecte ja ho ha resolt: cerca i un botó «Filtres», amb xips del que està actiu (`ProjectTaskFilters.vue:21-51`).
   Proposta: per sota de `sm`, deixar cerca, Llista/Tauler i el commutador «Assignades a mi». Projecte, persona i estat darrere «Filtres», amb el mateix xip que ja es fa servir per a la finestra de dates (`tasks.vue:178-180`).

3. **Baixa — No es pot quedar només amb les urgents.** L’estat es filtra (`tasks.vue:165-169`); la prioritat, no. «Revisió d'accessibilitat (WCAG 2.2 AA)» és Alta i cau a «Més endavant» perquè venç el 21. Amb trenta files es veu la insígnia, però el matí llegeix «Vençudes» i «Avui» i les altes de més endavant no hi són. `GET /tasks` no accepta `priority` (`routes.ts:796`).
   Proposta: un filtre `priority` al mateix contracte que l’estat, aplicat per `listTasks`, pel tauler i pel CSV. Un select al costat de l’estat: «Alta i urgent» i cadascuna de les quatre. Si algun dia la llista es pagina, el filtre ja és al servidor.

### 2.2 Tasques globals, tauler

**Què funciona.** La targeta té un lloc per a cada cosa i les hores passades es llegeixen sense obrir la fitxa (`desktop-tasks-board`, `dark-tasks-board`). Moure és una icona; el menú conserva la paraula. Al mòbil, una columna amb el recompte (`mobile-tasks-board`). «Tauler» es distingeix de «Llista» en clar i en fosc.

**Defectes**

1. **Baixa — «Ves a la columna» no diu on ets.** A `desktop-tasks-board` els set botons són iguals (`TaskBoard.vue:187-191`) mentre «Bloquejada» queda a la vora. `measure` només sap si hi ha més a esquerra o a dreta (`TaskBoard.vue:96`), no quina columna és la de referència.
   Proposta: al botó de la columna que talla el centre del `scroller`, `aria-current="true"` i el mateix fons ple que el segment Llista/Tauler. Es actualitza al `scroll` que ja crida `measure`.

No torno a demanar el degradat ni un altre dibuix de la targeta. Amb el punt anterior, aquesta àrea arriba a 9.

### 2.3 Tasques d’un projecte

**Què funciona.** `desktop-project-tasks` i `dark-project-tasks` es llegeixen com la llista global: prioritat, «12 h / 15 h», «1/3 subtasques», data dita, «Vençuda» amb icona i paraula. La persona es llegeix com un nom fins que s’hi apunta (`TaskFields.vue:102`, classe `field-quiet`). «1 bloquejada» és un control. Al mòbil la fila s’apila i el resum cap en una franja (`mobile-project-tasks`, `mobile-project-board`).

**Defectes**

1. **Mitjana — Les hores de la fila no criden quan es passen.** La franja hi és, sempre en `text-meta` (`ProjectTaskList.vue:117`). El tauler, per a la mateixa dada, posa «per sobre». A Acme cap fila de la captura està passada, així que la captura no ho ensenya; el codi no té el cas. Una fila de Botiga amb 22 h sobre 10 h es veuria igual que «0 min / 4 h».
   Proposta: el mateix criteri que el defecte 1 de la llista global, a `hours()` de `ProjectTaskList.vue:66`. La fila del projecte ja rep `loggedMinutes` i `estimateMinutes`.

2. **Mitjana — Obrir el projecte esborra el diagnòstic.** A `desktop-projects-list`, Web corporativa Acme és «En risc». A `desktop-project-tasks` i `dark-project-tasks` la capçalera és «Actiu · Estudi · Acme Fictícia · Venciment…» (`[id].vue:341-345`). El nivell viu a la llista (`ProjectListItem.healthLevel`, `responses.ts:711`) i no a la fitxa del projecte (`ProjectDetail`, `responses.ts:693-703`). La targeta de salut és a la pestanya Resum (`[id].vue:468`), que no és on s’aterra.
   Proposta: el servei que ja omple `healthLevel` a la llista (`projects.ts:88`) l’ha de posar també a `ProjectDetail`, amb el codi del primer senyal que compta (el que la cartera posa primer). Al costat de `ProjectStatusBadge`, la mateixa `HealthBadge`, enllaçada a `?tab=summary`. Cap càlcul al navegador.

3. **Baixa — A la llista del projecte, «Selecciona» no existeix.** El teclat i la barra després de la primera selecció hi són (`ProjectTaskList.vue:84`). El botó que la llista global ja té (`tasks.vue:173-175`) no. Amb el dit, reassignar dues tasques d’Acme no s’endevina.
   Proposta: el mateix botó a la barra de `ProjectTaskFilters`, que commuti el mode de caselles d’aquesta llista. El model de selecció no canvia.

### 2.4 Fitxa de tasca

**Què funciona.** `desktop-task-sheet` i `mobile-task-sheet` obren per la feina: un títol, quatre propietats, l’estimació llegida en hores sense obrir el desplegable, les subtasques (Feta, En curs, Pendent) i «12 h registrades de 15 h estimades». L’ajuda de la descripció només amb el focus (`TaskSheet.vue:549`). El camí per no perdre un esborrany és al codi (`:192-202`).

**Defectes**

1. **Mitjana — Una descripció buida és una caixa abans de les subtasques.** A les dues captures, sota «Descripció» hi ha un rectangle buit i les subtasques van després. L’editor reserva `min-h-32` encara buit (`BlockEditor.vue:345`). Al telèfon, les quatre files de propietats i aquesta caixa són el que es veu primer; «1/3 subtasques», que la targeta ja anunciava, queda a sota.
   Proposta: si `task.description` és buit i l’editor no té el focus, una línia «Afegeix una descripció» (botó, `min-h-9`) que munta l’editor i hi posa el focus. Amb text, l’editor com ara. El desament i `mayLeave` no canvien.

No demano acostar l’edició de l’estimació al bloc de temps: el resum de «Més propietats» i la frase «12 h de 15 h» ja diuen el mateix nombre. Amb la caixa buida plegada, la fitxa arriba a 9.

### 2.5 Projectes: llista i cartera

**Què funciona.** `desktop-projects-list` i `dark-projects-list` posen el foc a dalt, amb la salut al costat del nom, la barra, el 102 % amb icona i la paraula, i «1 bloquejada» com a enllaç. Al mòbil la barra no es perd (`mobile-projects-list`, `ProjectTrackingCell.vue:18-21`). La cartera (`desktop-projects-portfolio`) parteix els motius, els recomptes filtren (`HealthPortfolio.vue:73-76`) i l’avanç diu de què és. Els nivells coincideixen amb la llista.

**Defectes**

1. **Mitjana — Al telèfon, el motiu sobre el qual es pot actuar avui queda plegat.** `mobile-projects-portfolio`, Botiga: «Hores per davant de l'avanç · greu», el percentatge, i «3 motius més». A `desktop-projects-portfolio` la mateixa fila també diu «Data d'entrega · greu / Vençut fa 3 dies amb feina oberta» i «Fites vençudes». El plegat es queda amb la primera línia (`HealthReasons.vue:25-26`). L’ordre el fixa el servidor: dins dels senyals greus, el de pressupost va abans que la fita (`portfolio.ts:31-35`, `signals.ts:239-242`).
   Proposta: al mòbil, mostrar totes les línies `off_track` (les que ja porten «greu») i plegar la resta amb «N motius més». No canviar l’ordre del servidor. A l’escriptori, com ara, totes les línies.

No torno a demanar un altre redactat del detall: la segona línia («102,5 % … llindar 50,3 %») és el valor curt, i el nom ja es llegeix. Amb el plegat corregit, la cartera arriba a 9.

## 3. Pla per arribar a ≥ 9

Impacte sobre la nota **global**. Se solapen; la suma no és aritmètica. Fets tots, la global queda al voltant de 9,0 UI / 9,0 UX. El tauler arriba a 9 amb el punt 8, la fitxa amb el 5, la cartera amb el 4. Esforç: S un o dos fitxers de presentació, M travessa pàgina i contracte.

| # | Canvi | Impacte global | Esforç |
|---|---|---|---|
| 1 | Hores contra estimació a la llista global i marca «per sobre» a les dues llistes, amb el criteri de `task-board.ts:84`. La llista global ja rep els minuts (`responses.ts:777-780`); la del projecte els pinta sense la marca (`ProjectTaskList.vue:117`) | UX +0,3 · UI +0,15 | S |
| 2 | `healthLevel` (i el codi del primer senyal) a `ProjectDetail`, calculat on ja es calcula per a la llista (`projects.ts:88`). Insígnia al costat de l’estat del projecte, enllaç a Resum (`[id].vue:341`) | UX +0,2 · UI +0,1 | S |
| 3 | Tasques globals, per sota de `sm`: cerca, vista i «Assignades a mi» a la vista; projecte, persona i estat darrere «Filtres», amb xip (`tasks.vue:151-176`, el patró ja és a `ProjectTaskFilters.vue`) | UX +0,15 · UI +0,1 | M |
| 4 | Cartera al mòbil: totes les línies greus a la vista; la resta darrere «N motius més» (`HealthReasons.vue:25-26`) | UX +0,1 | S |
| 5 | Descripció buida: una línia fins al focus, en comptes de `min-h-32` (`BlockEditor.vue:345`, `TaskSheet.vue:534-547`) | UX +0,1 · UI +0,1 | S |
| 6 | Filtre `priority` a `GET /tasks`, al tauler i al CSV, amb un select al costat de l’estat (`routes.ts:796`, `tasks.vue:165`) | UX +0,1 | M |
| 7 | «Selecciona» a la llista del projecte, el mateix botó que `tasks.vue:173` | UX +0,1 | S |
| 8 | El botó de «Ves a la columna» de la columna visible, marcat (`TaskBoard.vue:187-191`) | UI +0,1 | S |

L’ordre és el del matí: primer veure, a la llista, quina feina s’ha passat d’hores; després no perdre «En risc» en entrar al projecte; després poder fer el mateix recorregut al telèfon sense desxifrar un percentatge ni una pàgina de filtres.
