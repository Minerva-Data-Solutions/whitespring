# Revisió UI/UX — Tasques i projectes (ronda 5)

He obert les 17 captures de `scratchpad/r5`. El fosc en té tres (tauler global, llista del projecte, llista de projectes), com a la ronda 4. Les he comparades píxel a píxel amb les de `scratchpad/r4`: les disset són la mateixa imatge. El que ha canviat des de la ronda 4 no es veu en una foto; surt del codi, i ho marco. No he navegat l’app ni he tocat dades.

No penalitzo la barra inferior del mòbil al mig de les captures de pàgina sencera, el `dd/mm/yyyy` dels camps de data buits, ni que el tauler quedi tallat per la vora de la finestra. «Cancel·lada» al salt de columnes es llegeix amb ela geminada; no és un text trencat.

La nota global no és la mitjana: pesa el recorregut del matí (llista global, tasques del projecte, fitxa). 9 vol dir que una persona que obre això cada dia no ensopega amb res.

## Estat dels punts de la ronda 4

| Punt | Estat | Evidència |
|---|---|---|
| El meu pla · en desar l’estimació, la prioritat, l’estat, la persona o la data a la fitxa, la fila es rellegeix sense tancar-la | Resolt | La llista global mira aquests cinc camps i, si la fila ja no hi és, també (`r.missing`): [tasks.vue:156-157](app/pages/tasks.vue:156). Així una urgent rebaixada en surt i, tornada a urgent amb la fitxa oberta, hi torna. Al projecte el filtre és al client sobre totes les tasques, la fila no surt del conjunt i els mateixos camps (menys la prioritat, que aquí no filtra) rellegeixen: [id].vue:12](app/pages/projects/[id].vue:12), [:220-221](app/pages/projects/[id].vue:220). `overEstimate` el continua calculant el servidor (`null` no compta, `0` sí): [tasks.ts:101](server/services/tasks.ts:101). Les captures no ensenyen el camí; el criteri de la ronda 4 es compleix al codi. |
| Altre jutge · la mateixa cerca de títol a la llista, al tauler i al CSV | Resolt | `containsWords`: cada paraula, en qualsevol ordre, sense accents ni majúscules, comodins literals ([text-match.ts:12-14](server/services/text-match.ts:12)). Ho fan la llista ([tasks.ts:60](server/services/tasks.ts:60)), el tauler ([task-board.ts:41](server/services/task-board.ts:41)) i el CSV, que llegeix la mateixa llista ([exports.ts:42](server/services/exports.ts:42)). La llista del projecte ja ho feia al client ([ProjectTaskList.vue:37-44](app/components/ProjectTaskList.vue:37)). La prova del servei cerca `VALIDACIO formulari` i espera només «Formulari de contacte amb validació» a les tres sortides ([task-board.test.ts:57-68](tests/task-board.test.ts:57)). No l’he executada. |
| Altre jutge · «per sobre» a la fitxa quan l’estimació canvia per ⌘K, i en desfer | Resolt | Qualsevol estimació nova arribada d’una lletra, de ⌘K o de desfer rellegeix hores i `overEstimate`, i només els aplica si la fitxa encara mostra aquella tasca i aquella estimació ([TaskSheet.vue:173-176](app/components/TaskSheet.vue:173), [:359-363](app/components/TaskSheet.vue:359)). El camp de la fitxa fa el mateix després del desat ([:354](app/components/TaskSheet.vue:354)). Desfer passa pel mateix `apply`. `desktop-task-sheet` segueix ensenyant «12 h registrades de 15 h estimades», sense l’avís: 12 no passa de 15. |
| Altre jutge · «Al tauler» d’Avui obre el tauler | Resolt | L’enllaç porta `mine=1` i `view=board` ([TodayTasks.vue:61](app/components/TodayTasks.vue:61)); el rètol és «Al tauler» ([ca.json:222](i18n/locales/ca.json:222)). La vista de l’adreça guanya la recordada ([tasks.vue:34](app/pages/tasks.vue:34)). No hi ha captura d’Avui. |

Cap punt de la ronda 4 ha empitjorat. El que ja era resolt (hores «per sobre» dites a la llista i a la targeta, «En risc» a la capçalera, «Selecciona» al telèfon del projecte, motius greus visibles, descripció plegada, paginació, prioritat d’Avui que no retalla el conjunt) es veu igual: les captures no han mogut un píxel. Llista i cartera segueixen dient el mateix nivell: Botiga és «Fora de pla» a `desktop-projects-list`, `dark-projects-list` i `desktop-projects-portfolio` (1 fora de pla, 3 en risc, 2 no avaluable, 1 va bé).

## 1. Notes

| Àrea | UI | UX |
|---|---:|---:|
| Tasques globals, llista | 9,1 | 9,1 |
| Tasques globals, tauler | 9,1 | 9,1 |
| Tasques d’un projecte (llista i tauler) | 9,0 | 9,1 |
| Fitxa de tasca | 9,1 | 9,1 |
| Projectes: llista i cartera | 9,1 | 9,1 |
| **Global** | **9,1** | **9,1** |

A la ronda 4 l’UX global es quedava a 8,9 per una fila que, amb la fitxa oberta, ensenyava unes hores passades de l’estimació sense dir «per sobre», i per una cerca que al tauler no trobava el que la llista del projecte sí. Els dos camins queden tancats, i també el de ⌘K a la fitxa i el d’«Al tauler». La presentació no s’ha mogut: les notes d’UI són les de la ronda 4.

El tema fosc no afegeix un defecte: a `dark-tasks-board` el «per sobre» es llegeix, «Pendent 11» és tinta clara amb text fosc, i a `dark-projects-list` el 102 % i «Fora de pla» es llegeixen com en clar. No hi ha captura fosca de la fitxa, la cartera, la llista global ni el tauler del projecte; no ho descompto.

## 2. Per àrea

### 2.1 Tasques globals, llista

**Què funciona.** A `desktop-tasks-list` la feina vençuda va primera, amb la prioritat dita, la data dita i les hores contra l’estimació; el que s’ha passat és vermell, amb icona i «per sobre» (Passarel·la «22 h / 10 h per sobre», Correu «16 h / 3 h per sobre», Actualitzar plugin «2 h / 1 h per sobre»). «30 tasques» i «Selecciona» són a la barra. Al mòbil (`mobile-tasks-list`) la primera pantalla és el grup «Vençudes», amb les mateixes hores, i els filtres de projecte, persona, estat i prioritat queden darrere «Filtres». Canviar l’estimació o la prioritat a la fitxa rellegeix la fila al moment, també si la fila ja havia sortit del filtre. **Aquesta àrea arriba a 9.**

No hi deixo un defecte.

### 2.2 Tasques globals, tauler

**Què funciona.** La targeta té un lloc per a cada cosa, i les hores passades es llegeixen sense obrir la fitxa (`desktop-tasks-board`, `dark-tasks-board`: «22 h / 10 h per sobre», «15 h / 3 h per sobre», amb icona i paraula). «Pendent 11» és la columna a la vista, dita amb el fons ple, en clar i en fosc. Al mòbil, una columna amb el recompte i les fletxes (`mobile-tasks-board`). Un canvi arribat de la fitxa o de ⌘K rellegeix el tauler sencer, també quan la targeta ja no hi era, així que una urgent tornada a urgent reapareix sense tancar la fitxa ([TaskBoard.vue:163-165](app/components/TaskBoard.vue:163)). «Al tauler» d’Avui obre aquesta vista. **Aquesta àrea arriba a 9.**

No hi deixo un defecte. El tall a 200 targetes per columna, amb el text de les que no caben, ja hi era quan l’àrea va arribar a 9; les captures no el posen a prova.

### 2.3 Tasques d’un projecte

**Què funciona.** `desktop-project-tasks` i `dark-project-tasks` es llegeixen com la llista global, i la capçalera conserva «En risc». Les dotze files caben a la finestra; les filles de «Sistema de components» van sagnades. «1 bloquejada» és un control. Al mòbil el resum són dues línies, «Selecciona» es llegeix, i la primera tasca és a la primera pantalla (`mobile-project-tasks`, `mobile-project-board`). La cerca del títol és la mateixa paraula a paraula a la llista i al tauler: `formulari validacio` no perd «Formulari de contacte amb validació» en canviar de vista. La fila es rellegeix en canviar l’estimació des de la fitxa. **Aquesta àrea arriba a 9.**

No hi deixo un defecte. La UI es queda a 9,0 perquè la foto és la de la ronda 4; no hi ha res visual per apujar-la, ni res que la baixi.

### 2.4 Fitxa de tasca

**Què funciona.** `desktop-task-sheet` i `mobile-task-sheet` obren per la feina: un títol, quatre propietats, «Més propietats» amb la fita i «15 h», una línia per afegir la descripció, les tres subtasques i «12 h registrades de 15 h estimades», amb «Edita l'estimació» al costat. Al telèfon les subtasques i el temps són a la mateixa captura que el títol. L’avís d’hores segueix l’estimació tant si es desa al camp com si arriba per la lletra E, per ⌘K o per desfer, sense tornar a obrir la fitxa. **La fitxa arriba a 9.**

No hi deixo un defecte.

### 2.5 Projectes: llista i cartera

**Què funciona.** `desktop-projects-list` i `dark-projects-list` posen Botiga primera, «Fora de pla», la barra, el 102 % amb icona i paraula, i «1 bloquejada» com a enllaç. La cartera (`desktop-projects-portfolio`) parteix els motius, diu «greu» on el senyal ho és, i els recomptes coincideixen amb la llista. Al mòbil es llegeixen les dues línies greus de Botiga sense desplegar (`mobile-projects-portfolio`: hores i data d’entrega, després «2 motius més»). **Aquesta àrea arriba a 9.**

No hi deixo un defecte.

## 3. Pla per arribar a ≥ 9

El pla queda buit. Les cinc àrees són a 9 o per sobre, en UI i en UX. No hi afegeixo feina cosmètica.
