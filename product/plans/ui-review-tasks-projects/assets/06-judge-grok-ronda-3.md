# Revisió UI/UX — Tasques i projectes (ronda 3)

Jutjat sobre les 17 captures de `scratchpad/r2` (les he obertes totes) i el codi d’aquestes pàgines. El fosc només té tres captures: tauler global, llista del projecte i llista de projectes. No he navegat l’app: el conflicte de la descripció, el refresc després de moure una targeta, el CSV i l’enllaç d’Avui surten del codi, i ho marco. La nota global no és la mitjana: pesa el recorregut del matí (llista global, tasques del projecte, fitxa). 9 vol dir que una persona que obre això cada dia no ensopega amb res.

No penalitzo la barra inferior del mòbil al mig de les captures de pàgina sencera, el `dd/mm/yyyy` dels camps de data buits, ni que el tauler quedi tallat per la vora de la finestra.

## Estat dels punts de la ronda 2

| Punt | Estat | Evidència |
|---|---|---|
| Hores contra l’estimació a la llista global, i «per sobre» a les dues llistes, amb la regla del servidor | Resolt | `desktop-tasks-list`: «22 h / 10 h per sobre», «16 h / 3 h per sobre», «9,4 h / 8 h per sobre», en vermell i amb avís; «0 min / 1 h 30 min» no ho diu, perquè no s’ha passat. El booleà el calcula `listTasks` (`tasks.ts:87-89`: estimació present i més minuts registrats). La fila el pinta (`tasks.vue:281-282`). La del projecte fa el mateix (`ProjectTaskList.vue:140-141`); a Acme cap fila de la captura està passada, així que el vermell no es veu. |
| `healthLevel` a la fitxa del projecte, insígnia al costat de l’estat, enllaç a Resum | Resolt | `desktop-project-tasks`, `dark-project-tasks`, `mobile-project-tasks` i `desktop-project-board`: «Actiu» i «En risc» junts. L’enllaç va a `tab=summary` (`[id].vue:352-353`). El motiu va al nom accessible (`:330-334`), no com a segona paraula visible. |
| Tasques globals al telèfon: cerca, vista i «Assignades a mi» a la vista; la resta darrere «Filtres» | Resolt | `mobile-tasks-list`: cerca, Llista/Tauler, «Filtres», «Assignades a mi», i tot seguit «Vençudes». El panell és `max-sm:hidden` fins que s’obre (`tasks.vue:185-203`). A l’escriptori els selects segueixen a la barra (`desktop-tasks-list`). |
| Cartera al mòbil: totes les línies greus a la vista; la resta darrere «N motius més» | Resolt | `mobile-projects-portfolio`, Botiga: «Hores per davant de l'avanç · greu» i «Data d'entrega · greu», després «2 motius més». A `desktop-projects-portfolio` les quatre línies són a la vista (les dues greus, «Fites vençudes», «Cost incomplet»). El tall és `level === 'off_track'` (`HealthReasons.vue:25`), i `collapse` només al bloc del telèfon (`HealthPortfolio.vue:104` i `:113`). |
| Descripció buida: una línia fins al focus | Resolt | `desktop-task-sheet` i `mobile-task-sheet`: «+ Afegeix una descripció», i les subtasques a sota. `showEditor` és fals mentre no hi ha text, error ni focus (`TaskSheet.vue:466-469`, `:611-616`). |
| Filtre `priority` a la llista, al tauler i al CSV | Resolt | `desktop-tasks-list` i `desktop-tasks-board`: «Totes les prioritats», també en fosc. El query el porta `listQuery` (`tasks.vue:70`), el tauler el rep (`:244`) i el CSV el reutilitza (`:76-79`). |
| «Selecciona» a la llista del projecte | Parcial | A `desktop-project-tasks` i `dark-project-tasks` la paraula és a la barra. Al telèfon el botó és una icona i la paraula és `max-sm:sr-only` (`[id].vue:444-445`). A `mobile-project-tasks` la barra es llegeix com a cerca, «Filtres» i «+»; no afirmo que la icona no hi sigui. |
| El botó de «Ves a la columna» de la columna a la vista, marcat | Resolt | `desktop-tasks-board` i `dark-tasks-board`: «Pendent 11» ple de tinta, la resta en ghost. `aria-current` i el fons ple (`TaskBoard.vue:211-214`); la columna és la primera que queda almenys a mitges des de l’esquerra (`:102-114`). |
| Altre jutge · el conflicte de la descripció no es desa sol | Resolt (codi) | Amb el conflicte pendent, sortir no desa (`TaskSheet.vue:211-214`), deixar l’editor no desa (`:433-435`) i un desament ja a la cua tampoc (`:385`). El bàner compara i ofereix «Desa la meva igualment» / «Descarta la meva» (`:626-638`). No surt a les captures. |
| Altre jutge · refrescar la llista després de moure una targeta | Resolt (codi) | El tauler global emet i la pàgina rellegeix (`tasks.vue:244`, `@changed="refresh()"`). El del projecte ja ho feia (`[id].vue:481`). |
| Altre jutge · l’enllaç d’Avui i el CSV del tauler, el conjunt que es veu | Resolt (codi) | «Totes les bloquejades» obre `involved=me`, `status=blocked` i `view=list` (`TodayAttention.vue:59`). El CSV del tauler demana `set=board` i treu el filtre d’estat de la llista (`tasks.vue:74-79`); el servidor aplica la finestra de 14 dies (`exports.ts:42`). |
| Altre jutge · el recompte de la llista al límit de 500 | Parcial | Si la resposta arriba a `TASK_LIST_LIMIT`, el text deixa de dir «30 tasques» i diu que es mostren les primeres (`tasks.vue:81-82`, `:230`, `ca.json` «limited»). No hi ha el total ni una pàgina següent. La captura en té 30: no es posa a prova. |
| Altre jutge · resum del projecte al telèfon en una lectura | Resolt | `mobile-project-tasks` i `mobile-project-board`: «64 h de 120 h · 53 %» en una línia, a sota «12 tasques obertes» i «1 bloquejada». El detall és la fletxa (`[id].vue:364-395`). |
| Altre jutge · «Edita l'estimació» al costat del temps, i 0 distint de buit | Resolt a la fitxa | `desktop-task-sheet` i `mobile-task-sheet`: «Edita l'estimació» al costat d’«Afegeix temps fet». El buit i el zero es distingeixen amb `!= null` (`TaskSheet.vue:506`, `:665-672`). Un camp buit es desa com a absent (`:337`). |
| Altre jutge · el senyal de bloquejades obre la llista filtrada | Resolt (codi) | `tasks_blocked` va a `tab=tasks` i `status=blocked` (`useHealth.ts:22`). |

Cap punt de la ronda 2 ha empitjorat. Llista i cartera segueixen dient el mateix nivell: Botiga és «Fora de pla» a `desktop-projects-list` i a `desktop-projects-portfolio`.

## 1. Notes

| Àrea | UI | UX |
|---|---:|---:|
| Tasques globals, llista | 9,1 | 9,0 |
| Tasques globals, tauler | 9,1 | 9,0 |
| Tasques d’un projecte (llista i tauler) | 9,0 | 8,9 |
| Fitxa de tasca | 9,1 | 9,0 |
| Projectes: llista i cartera | 9,1 | 9,1 |
| **Global** | **9,0** | **8,9** |

El salt des de 8,3 / 8,1 és el del pla de la ronda 2, fet: la llista del matí diu quina feina s’ha passat d’hores, el telèfon no obre per una pàgina de filtres, «En risc» sobreviu en entrar al projecte, i la fitxa ja no reserva una caixa buida. El que encara separa el global d’un 9 d’UX és poder triar dues tasques del projecte amb el dit i llegir què fas.

El tema fosc (`dark-tasks-board`, `dark-project-tasks`, `dark-projects-list`) no afegeix un defecte: el «per sobre», el 102 % i «En risc» / «Fora de pla» es llegeixen igual que en clar. «Pendent» ple és tinta clara amb text fosc.

## 2. Per àrea

### 2.1 Tasques globals, llista

**Què funciona.** A `desktop-tasks-list` la feina vençuda va primera, amb la prioritat dita, la data dita i les hores contra l’estimació; el que s’ha passat és vermell i diu «per sobre». «Nova tasca», «Selecciona» i l’exportació són a la capçalera, i «Totes les prioritats» és un filtre més. Al mòbil (`mobile-tasks-list`) la primera pantalla és el grup «Vençudes», amb les mateixes hores. **La presentació arriba a 9.**

**Defectes**

1. **Baixa — Al límit, se sap que la llista és curta i no se’n pot demanar la resta.** El text ho diu (`tasks.vue:230`). El servei talla a 500 (`tasks.ts:74`) i no torna ni el total ni un cursor. Amb les 30 files de la captura no es nota. Per a un equip de 3–30 persones, afinar els filtres (ja hi ha persona, projecte, estat, prioritat i dates) és el camí que el text proposa. No ho poso al pla.

### 2.2 Tasques globals, tauler

**Què funciona.** La targeta segueix tenint un lloc per a cada cosa, i les hores passades es llegeixen sense obrir la fitxa (`desktop-tasks-board`, `dark-tasks-board`: «22 h / 10 h per sobre»). «Pendent» és la columna a la vista, dita amb el fons ple. Al mòbil, una columna amb el recompte (`mobile-tasks-board`). **Aquesta àrea arriba a 9.**

No hi deixo un defecte. El refresc de la llista en tornar del tauler i el CSV del conjunt del tauler són al codi (taula de dalt); les captures no els poden ensenyar.

### 2.3 Tasques d’un projecte

**Què funciona.** `desktop-project-tasks` i `dark-project-tasks` es llegeixen com la llista global, i la capçalera conserva «En risc». Les dotze files caben a la finestra. «1 bloquejada» és un control. Al mòbil el resum són dues línies i la primera tasca és a la primera pantalla (`mobile-project-tasks`, `mobile-project-board`). La marca «per sobre» és al codi de la fila (`ProjectTaskList.vue:140-141`), amb el booleà del servidor.

**Defectes**

1. **Baixa — Al telèfon, entrar a la selecció no diu «Selecciona».** A l’escriptori la paraula hi és (`desktop-project-tasks`, `dark-project-tasks`). Per sota de `sm` el botó és quadrat, la icona és un check i el text és només per al lector de pantalla (`[id].vue:444-445`). El `title` no es mostra amb el dit. A la llista global el mateix acte conserva la paraula en una fila pròpia (`tasks.vue:229-233`). Reassignar dues tasques d’Acme des del telèfon es pot fer si es reconeix la icona; no s’endevina pel nom.
   Proposta: al telèfon, el mateix botó amb la paraula, a la fila del recompte si la barra no hi cap (el patró de `tasks.vue:229-233`), o bé sense `max-sm:sr-only` ni `max-sm:btn-square`. El model de selecció no canvia.

Amb això, la UX d’aquesta àrea arriba a 9. No demano encongir més el resum per encabir una segona targeta: la insígnia de salut i les dues línies d’hores són el que la ronda 2 demanava veure en obrir el projecte.

### 2.4 Fitxa de tasca

**Què funciona.** `desktop-task-sheet` i `mobile-task-sheet` obren per la feina: un títol, quatre propietats, «Més propietats» amb la fita i «15 h», una línia per afegir la descripció, les tres subtasques i «12 h registrades de 15 h estimades», amb «Edita l'estimació» al costat. Al telèfon les subtasques i el temps són a la mateixa captura que el títol. El conflicte queda pendent d’una decisió (codi, taula de dalt). **La fitxa arriba a 9.**

No deixo el zero com a feina. A la fitxa, buit i zero ja no diuen el mateix (`TaskSheet.vue:665-672`). A la llista, `estimateMinutes ?` (`tasks.vue:124`) i `!!r.estimateMinutes` (`tasks.ts:89`) tracten 0 com si no hi hagués estimació. Desar 0 és possible; no és el camí del matí (el camp buit es desa com a absent, `:337`). No ho poso al pla.

### 2.5 Projectes: llista i cartera

**Què funciona.** `desktop-projects-list` i `dark-projects-list` posen Botiga primera, «Fora de pla», la barra, el 102 % amb icona i paraula, i «1 bloquejada» com a enllaç. La cartera (`desktop-projects-portfolio`) parteix els motius, diu «greu» on el senyal ho és, i els recomptes coincideixen (1 fora de pla, 3 en risc, 2 no avaluable, 1 va bé). Al mòbil es llegeixen les dues línies greus de Botiga sense desplegar (`mobile-projects-portfolio`). **Aquesta àrea arriba a 9.**

## 3. Pla per arribar a ≥ 9

Una sola peça. La resta d’àrees ja hi són, i no hi afegeixo feina cosmètica. Fet això, la global queda a 9,0 UI / 9,0 UX.

| # | Canvi | Impacte | Esforç |
|---|---|---|---|
| 1 | A la llista de tasques del projecte, al telèfon, el botó d’entrar a la selecció diu «Selecciona» / «Acaba», com a `desktop-project-tasks` i com a `tasks.vue:231-232`. Treure `max-sm:sr-only` i `max-sm:btn-square` de `[id].vue:444-445`, o moure el botó a una fila amb la paraula si la barra de cerca no hi cap. Amb el dit es llegeix l’acte abans de marcar dues files. | UX del projecte +0,1 · UX global +0,1 | S |
