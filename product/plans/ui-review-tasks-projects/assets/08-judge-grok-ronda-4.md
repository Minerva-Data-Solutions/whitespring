# Revisió UI/UX — Tasques i projectes (ronda 4)

He obert les 17 captures de `scratchpad/r4`. El fosc en té tres (tauler global, llista del projecte, llista de projectes), com a la ronda 3. No he navegat l’app ni he tocat dades: el que passa després d’editar, en paginar o en arribar des d’Avui surt del codi, i ho marco. La nota global no és la mitjana: pesa el recorregut del matí (llista global, tasques del projecte, fitxa). 9 vol dir que una persona que obre això cada dia no ensopega amb res.

No penalitzo la barra inferior del mòbil al mig de les captures de pàgina sencera, el `dd/mm/yyyy` dels camps de data buits, ni que el tauler quedi tallat per la vora de la finestra.

## Estat dels punts de la ronda 3

| Punt | Estat | Evidència |
|---|---|---|
| El meu pla · «Selecciona» amb text al telèfon, a les tasques del projecte | Resolt | `mobile-project-tasks`: «Filtres» i «Selecciona» junts, amb la paraula. El botó ja no és `sr-only` ni quadrat ([id].vue:459-461](app/pages/projects/[id].vue:459)). A l’escriptori i en fosc la paraula segueix a la barra (`desktop-project-tasks`, `dark-project-tasks`). |
| Altre jutge · la prioritat recordada no ha de retallar el conjunt d’Avui, i rebaixar-ne una l’ha de treure del filtre | Parcial | En arribar amb `mine=1`, `involved=me` o una finestra de venciment, la prioritat desada es buida ara i un cop restaurats els filtres ([tasks.vue:49-57](app/pages/tasks.vue:49)). La lletra a la llista rellegeix si el camp és la prioritat ([tasks.vue:152-154](app/pages/tasks.vue:152)). Un canvi fet a la fitxa arriba sense aquest camp i la fila es queda al filtre fins que es tanca: el detall és el defecte de la llista. |
| Altre jutge · paginar la llista global, amb total, i trobar una tasca més enllà de les 500 al projecte | Resolt (codi) | `GET /tasks/page` torna `total` i `nextCursor` ([tasks.ts:138-147](server/services/tasks.ts:138)). La pàgina és de 500 ([task-list.ts:2](shared/utils/task-list.ts:2)). Amb tot a la vista el text és «N tasques»; si en falta, «N de M» i «Carrega’n N més» ([tasks.vue:238](app/pages/tasks.vue:238), [:306-308](app/pages/tasks.vue:306)). `desktop-tasks-list` diu «30 tasques» i no hi ha botó: n’hi ha 30 i la pàgina és de 500. La pestanya del projecte llegeix totes les pàgines i després filtra ([id].vue:12](app/pages/projects/[id].vue:12), [useTaskPages.ts:27](app/composables/useTaskPages.ts:27)). |
| Altre jutge · la salut de la capçalera s’ha de rellegir amb el resum | Resolt (codi) | Després d’un canvi de tasques es tornen a demanar el nivell i el motiu, només aquests dos camps ([id].vue:14-26](app/pages/projects/[id].vue:14)). Les captures segueixen ensenyant «Actiu» i «En risc» junts (`desktop-project-tasks`, `dark-project-tasks`, `mobile-project-tasks`, `desktop-project-board`). |
| Altre jutge · «per sobre» en canviar l’estimació, i 0 distint de buit | Parcial | El servidor tracta `null` com a absent i `0` com a estimació: qualsevol minut registrat la passa ([tasks.ts:100](server/services/tasks.ts:100), [:169](server/services/tasks.ts:169), [task-board.ts:88](server/services/task-board.ts:88)). La fitxa ho rellegeix al moment ([TaskSheet.vue:186](app/components/TaskSheet.vue:186), [:355-363](app/components/TaskSheet.vue:355)). El tauler es rellegeix sencer a cada canvi ([TaskBoard.vue:151-162](app/components/TaskBoard.vue:151)). La lletra E sobre la llista també. La fila que es veu al costat de la fitxa oberta, no: el detall és a sota. Cap captura té una estimació de 0; el cas és al codi i a les proves del servei. |
| El que ja era resolt (hores «per sobre» a la llista, «En risc» a la capçalera, filtres del telèfon, motius greus, descripció plegada, columna «Pendent» marcada, resum del projecte en una línia) | Resolt, sense retrocés | `desktop-tasks-list` i `dark-tasks-board`: «22 h / 10 h per sobre» en vermell, amb icona i paraula. `mobile-projects-portfolio`: les dues línies greus de Botiga i després «2 motius més». `desktop-task-sheet` i `mobile-task-sheet`: «+ Afegeix una descripció» i «Edita l'estimació» al costat del temps. `mobile-project-tasks`: «64 h de 120 h · 53 %» i la primera tasca a la mateixa captura. |

Cap punt de la ronda 3 ha empitjorat. Llista i cartera segueixen dient el mateix nivell: Botiga és «Fora de pla» a `desktop-projects-list`, `dark-projects-list` i `desktop-projects-portfolio` (1 fora de pla, 3 en risc, 2 no avaluable, 1 va bé).

## 1. Notes

| Àrea | UI | UX |
|---|---:|---:|
| Tasques globals, llista | 9,1 | 8,9 |
| Tasques globals, tauler | 9,1 | 9,0 |
| Tasques d’un projecte (llista i tauler) | 9,0 | 8,9 |
| Fitxa de tasca | 9,1 | 9,0 |
| Projectes: llista i cartera | 9,1 | 9,1 |
| **Global** | **9,1** | **8,9** |

El que es veu al matí ja és el de la ronda 3, i el telèfon del projecte ara diu «Selecciona». El que encara separa l’UX global d’un 9 és una fila que, amb la fitxa oberta, ensenya unes hores passades de l’estimació sense dir «per sobre».

El tema fosc no afegeix un defecte: a `dark-tasks-board` el «per sobre» es llegeix, «Pendent 11» és tinta clara amb text fosc, i a `dark-projects-list` el 102 % i «Fora de pla» es llegeixen com en clar. No hi ha captura fosca de la fitxa, la cartera, la llista global ni el tauler del projecte; no ho descompto.

## 2. Per àrea

### 2.1 Tasques globals, llista

**Què funciona.** A `desktop-tasks-list` la feina vençuda va primera, amb la prioritat dita, la data dita i les hores contra l’estimació; el que s’ha passat és vermell, amb icona i «per sobre» (Passarel·la «22 h / 10 h per sobre», Correu «16 h / 3 h per sobre», Actualitzar plugin «2 h / 1 h per sobre»). «30 tasques» i «Selecciona» són a la barra. Al mòbil (`mobile-tasks-list`) la primera pantalla és el grup «Vençudes», amb les mateixes hores, i els filtres de projecte, persona, estat i prioritat queden darrere «Filtres». **La presentació arriba a 9.**

**Defectes**

1. **Mitjana — Amb la fitxa oberta, la fila canvia el denominador i es queda l’avís vell.** Desar l’estimació a la fitxa emet la tasca sense dir quin camp ha canviat ([TaskSheet.vue:255-259](app/components/TaskSheet.vue:255)). La llista en copia els camps i només es rellegeix si l’emissió porta `change` ([useTaskList.ts:47](app/composables/useTaskList.ts:47), [tasks.vue:148-154](app/pages/tasks.vue:148)). `overEstimate` no viatja en aquesta emissió. A `desktop-task-sheet` la fila de «Sistema de components» es veu a l’esquerra amb «12 h / 15 h»: passar l’estimació a 10 h deixaria «12 h / 10 h» en el color ordinari, sense «per sobre», fins a tancar. En tancar, `refreshNuxtData` ho corregeix ([TaskSheet.vue:142](app/components/TaskSheet.vue:142)). El mateix camí deixa una urgent rebaixada dins el filtre d’urgents mentre la fitxa segueix oberta. La lletra E o P sobre la llista, amb la fitxa tancada, sí que rellegeix.
   Proposta: a `merge` de [tasks.vue:148](app/pages/tasks.vue:148), abans d’assignar les files, si `estimateMinutes`, `priority`, `status`, `assigneeId` o `dueDate` han canviat, cridar el mateix `refresh()` que ja es crida quan `change.field` és un d’aquests. El booleà el continua calculant el servidor. Criteri: amb 12 h registrades, passar de 15 h a 10 h a la fitxa posa «per sobre» a la fila sense tancar-la, i tornar a 15 h el treu.

### 2.2 Tasques globals, tauler

**Què funciona.** La targeta té un lloc per a cada cosa, i les hores passades es llegeixen sense obrir la fitxa (`desktop-tasks-board`, `dark-tasks-board`: «22 h / 10 h per sobre», «15 h / 3 h per sobre», amb icona i paraula). «Pendent 11» és la columna a la vista, dita amb el fons ple, en clar i en fosc. Al mòbil, una columna amb el recompte i les fletxes (`mobile-tasks-board`). Un canvi arribat de la fitxa rellegeix el tauler sencer ([TaskBoard.vue:162](app/components/TaskBoard.vue:162)), així que l’avís de la targeta no es queda enrere. **Aquesta àrea arriba a 9.**

No hi deixo un defecte. El tall a 200 targetes per columna, amb el text de les que no caben, ja hi era quan l’àrea va arribar a 9; les captures no el posen a prova.

### 2.3 Tasques d’un projecte

**Què funciona.** `desktop-project-tasks` i `dark-project-tasks` es llegeixen com la llista global, i la capçalera conserva «En risc». Les dotze files caben a la finestra. «1 bloquejada» és un control. Al mòbil el resum són dues línies, «Selecciona» es llegeix, i la primera tasca és a la primera pantalla (`mobile-project-tasks`, `mobile-project-board`). **La presentació arriba a 9.**

**Defectes**

1. **Mitjana — El mateix avís endarrerit que a la llista global, a la fila del projecte.** `mergeTasks` rellegeix les tasques si `change.field` és l’estimació, i la salut sempre que la fila hagi canviat ([id].vue:212-219](app/pages/projects/[id].vue:212)). L’emissió de la fitxa no porta `change`, així que la fila copia la nova estimació i es queda `overEstimate` anterior fins a tancar. La fila ho pinta amb el booleà del servidor ([ProjectTaskList.vue:140-141](app/components/ProjectTaskList.vue:140)). El tauler del projecte, com el global, es rellegeix a cada emissió. Cap fila d’Acme a les captures està passada d’hores; el forat és el camí, no la foto.
   Proposta: a `mergeTasks` ([id].vue:212](app/pages/projects/[id].vue:212)), el mateix criteri que a la llista global: si `estimateMinutes` (o l’estat, la persona o la data, que són el que el filtre mira) ha canviat encara que no hi hagi `change`, cridar `reloadTasks()`. El `0` i el buit ja es distingeixen a la fila (`estimateMinutes != null`, [ProjectTaskList.vue:70](app/components/ProjectTaskList.vue:70)).

### 2.4 Fitxa de tasca

**Què funciona.** `desktop-task-sheet` i `mobile-task-sheet` obren per la feina: un títol, quatre propietats, «Més propietats» amb la fita i «15 h», una línia per afegir la descripció, les tres subtasques i «12 h registrades de 15 h estimades», amb «Edita l'estimació» al costat. Al telèfon les subtasques i el temps són a la mateixa captura que el títol. Canviar l’estimació rellegeix `overEstimate` al moment, sense tornar a obrir la fitxa ([TaskSheet.vue:355-363](app/components/TaskSheet.vue:355)). **La fitxa arriba a 9.**

No hi deixo un defecte. El desacord amb la fila de sota és de la llista, no del panell: aquí l’avís segueix les hores.

### 2.5 Projectes: llista i cartera

**Què funciona.** `desktop-projects-list` i `dark-projects-list` posen Botiga primera, «Fora de pla», la barra, el 102 % amb icona i paraula, i «1 bloquejada» com a enllaç. La cartera (`desktop-projects-portfolio`) parteix els motius, diu «greu» on el senyal ho és, i els recomptes coincideixen amb la llista. Al mòbil es llegeixen les dues línies greus de Botiga sense desplegar (`mobile-projects-portfolio`: hores i data d’entrega, després «2 motius més»). **Aquesta àrea arriba a 9.**

## 3. Pla per arribar a ≥ 9

Una sola peça. El tauler, la fitxa i la llista de projectes ja hi són, i no hi afegeixo feina cosmètica. Fet això, la global queda a 9,1 UI / 9,0 UX.

| # | Canvi | Impacte | Esforç |
|---|---|---|---|
| 1 | Quan la fitxa desa l’estimació (o la prioritat, l’estat, la persona o la data), la fila de la llista global i la del projecte s’han de rellegir al moment, no en tancar. A `merge` ([tasks.vue:148](app/pages/tasks.vue:148)) i a `mergeTasks` ([id].vue:212](app/pages/projects/[id].vue:212)), si un d’aquests camps ha canviat respecte de la fila, cridar el `refresh()` / `reloadTasks()` que ja es fan quan `change.field` ve de la lletra. El servidor segueix calculant `overEstimate` (`null` no compta, `0` sí). Criteri: 12 h registrades, de 15 h a 10 h i tornada a 15 h, la fila que es veu al costat de la fitxa encén i apaga «per sobre» sense tancar-la; una urgent rebaixada a la fitxa surt del filtre d’urgents igual. | UX de la llista +0,1 · UX del projecte +0,1 · UX global +0,1 | S |
