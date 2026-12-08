# Tasques i projectes de Whitespring · Revisió UI/UX, ronda 2

**Global: 8,9/10 en UI i 8,3/10 en UX.** La llista global ja permet triar què fer avui sense obrir cap fitxa. Els dos obstacles més importants apareixen després de prendre una decisió: sortir d’una descripció en conflicte pot sobreescriure l’edició d’una altra persona, i tornar a la llista després de moure una targeta pot mostrar l’estat anterior.

He obert les 17 captures actuals, les he comparades amb la ronda anterior i he revisat els dos informes, el diff i els components nous. Les afirmacions sobre interaccions provenen de lectura estàtica. La revisió s’ha fet sense executar proves ni modificar dades. Les notes mantenen el criteri i la mitjana aritmètica de la primera ronda. [Captures actuals](/tmp/claude-1001/-home-groudon--t3-worktrees-whitespring-t3-5725e236-a6806a7712df980a/cb39e202-76a4-453a-b29b-8d0bfdd38a2c/scratchpad/r1)

## Estat dels punts de la ronda 1

| Punt del pla anterior | Estat | Evidència de la ronda 2 |
|---|---|---|
| 1. Protegir l’esborrany | Parcial | La fitxa conserva el text amb error de xarxa o excés de longitud i protegeix la sortida. Després d’un conflicte de versió encara pot reintentar automàticament. [Sortida](app/components/TaskSheet.vue:194) · [Conflicte](app/components/TaskSheet.vue:375) |
| 2. Respectar els filtres d’Avui al tauler | Parcial | El servidor aplica dates i implicació a targetes i recomptes. L’enllaç d’Avui a les bloquejades també especifica un estat que el tauler omet. [Avui](app/components/TodayAttention.vue:59) · [Consulta](app/components/TaskBoard.vue:18) |
| 3. Aclarir les dues lectures de salut | Resolt | Llista i cartera fan servir la lectura autoritzada de la mateixa persona. Verd i Mar Blau diuen «En risc» a totes dues. [Servei](server/services/projects.ts:98) · [Llista](captures/r1/desktop-projects-list.png) · [Cartera](captures/r1/desktop-projects-portfolio.png) |
| 4. Unificar el títol i reordenar la fitxa | Resolt | A 390 px es veuen un sol títol, quatre propietats, la descripció i les tres subtasques. [Fitxa mòbil](captures/r1/mobile-task-sheet.png) |
| 5. Refer la fila global mòbil | Resolt | «Correus de confirmació de comanda» ocupa dues línies. Estat, data i persona tenen espai propi sota el projecte. [Llista mòbil](captures/r1/mobile-tasks-list.png) |
| 6. Fer visible la selecció a totes dues llistes | Parcial | La global té «Selecciona» i caselles. La del projecte encara mostra la marca només després de seleccionar. [Llista global](app/pages/tasks.vue:171) · [Llista del projecte](app/components/ProjectTaskList.vue:107) |
| 7. Obrir les bloquejades i compactar la capçalera | Parcial | L’enllaç del resum fixa el filtre, esborra els incompatibles i porta el focus als resultats. A l’escriptori s’ha guanyat una fila de controls. Al mòbil la primera targeta del tauler encara comença cap als 515 px CSS. [Enllaç](app/pages/projects/[id].vue:150) · [Tauler mòbil](captures/r1/mobile-project-board.png) |
| 8. Distingir la vista i orientar els salts | Parcial | «Tauler» té fons ple, els salts diuen «Ves a la columna» i la vora indica continuació. Els set salts conserven el mateix aspecte en desplaçar-se. [Tauler fosc](captures/r1/dark-tasks-board.png) · [Navegació](app/components/TaskBoard.vue:184) |
| 9. Fixar la jerarquia de les targetes | Resolt | Projecte sota el títol, persona a l’esquerra, venciment a la dreta i hores a sota. El sobreconsum té símbol i text. [Tauler clar](captures/r1/desktop-tasks-board.png) |
| 10. Resumir els motius i obrir el detall | Resolt | Fusteria té quatre senyals separats a l’escriptori i «3 motius més» al mòbil. Els senyals actius són enllaços. [Cartera mòbil](captures/r1/mobile-projects-portfolio.png) · [Motius](app/components/HealthReasons.vue:35) |
| 11. Editar l’estimació al costat del temps i confirmar el desament | Parcial | El camp accepta hores, la capçalera anuncia el desament i l’API rep minuts. A «Temps», l’accés a l’editor desapareix quan ja hi ha estimació. [Camp](app/components/TaskSheet.vue:521) · [Temps](app/components/TaskSheet.vue:570) |
| 12. Servir totals independents de la pàgina | Resolt | El servidor compta abans d’aplicar el cursor i distingeix totals per nivell i total filtrat. [Servei de cartera](server/services/health/portfolio.ts:79) |
| Altre jutge · prioritat, dates, hores, grups i alta global | Resolt | Les llistes mostren Alta/Urgent. El projecte combina dates llegibles i hores. La global agrupa per venciment i «Nova tasca» obre l’alta amb projecte. [Llista global](captures/r1/desktop-tasks-list.png) · [Llista del projecte](captures/r1/dark-project-tasks.png) · [Alta](app/components/NewTaskDialog.vue:34) |
| Altre jutge · CSV filtrat | Parcial | El CSV reutilitza els filtres de la llista. El mateix botó continua exportant aquell conjunt des del tauler. [Construcció del CSV](app/pages/tasks.vue:68) |
| Altre jutge · controls del tauler i seguiment de projectes | Resolt | «Mou» conserva un botó amb nom accessible. La llista de projectes ordena per salut i mostra la barra al mòbil. Els totals de cartera filtren i l’avanç explicita les hores estimades i les tasques sense estimar. [Botó de moviment](app/components/TaskBoard.vue:233) · [Projectes mòbils](captures/r1/mobile-projects-list.png) · [Cartera](captures/r1/desktop-projects-portfolio.png) |

## Notes

| Àrea | UI /10 | UX /10 |
|---|---:|---:|
| Tasques globals · llista | 9,0 | 8,5 |
| Tasques globals · tauler | 8,8 | 8,0 |
| Tasques d’un projecte · llista i tauler | 8,7 | 8,3 |
| Fitxa de tasca | 9,0 | 8,0 |
| Projectes · llista i cartera | 9,0 | 8,9 |
| **Global** | **8,9** | **8,3** |

## Per àrea

### Tasques globals · llista

«Vençudes 3» i «Avui 2» separen dues decisions del matí. Es poden comparar la prioritat, la data i el responsable a l’escriptori i llegir els mateixos fets amb el telèfon. **La presentació arriba a 9.** [Escriptori](captures/r1/desktop-tasks-list.png) · [Mòbil](captures/r1/mobile-tasks-list.png)

- **Mitjana · El recompte sembla exhaustiu quan s’arriba al límit.** El servei retorna per defecte 500 files. La pàgina compta la seva longitud i presenta aquella xifra com a total, sense continuació. El CSV pot contenir més resultats. Afegiria paginació i total autoritzat al servei amb un contracte compatible amb els clients actuals. A la UI, «500 de 638 tasques» i «Carrega’n més» farien explícit què es pot seleccionar. És un límit deduït del codi. La captura en té 30. [Límit](server/services/tasks.ts:65) · [Recompte](app/pages/tasks.vue:172)

### Tasques globals · tauler

Les targetes permeten localitzar persona i data sempre al mateix lloc. «22 h / 10 h» a la passarel·la ja destaca tant en clar com en fosc. Al mòbil, el selector de columna inclou el recompte. [Clar](captures/r1/desktop-tasks-board.png) · [Fosc](captures/r1/dark-tasks-board.png) · [Mòbil](captures/r1/mobile-tasks-board.png)

- **Alta · Un moviment acceptat pot quedar pendent de reflectir-se a la llista.** El tauler emet `changed` i refresca les columnes. La pàgina global manté carregada la consulta de la llista i omet el gestor d’aquest esdeveniment. Una tasca moguda a «Feta» pot continuar a «Obertes» en tornar-hi. Connectaria `@changed` amb `refresh`, com ja fa el projecte amb les seves dades. [Moviment](app/components/TaskBoard.vue:52) · [Muntatge global](app/pages/tasks.vue:182)
- **Alta · El tauler, l’enllaç d’Avui i l’exportació poden representar tres conjunts diferents.** A la captura hi ha 10 fetes i 1 cancel·lada. El CSV hereta «Obertes» de la llista, encara que el tauler amagui el selector. Des d’Avui, «bloquejades» també pot obrir totes les columnes si s’havia desat la preferència de tauler. Faria que l’enllaç explícit obrís la llista filtrada. Per al CSV del tauler, el servidor ha d’aplicar els filtres efectius i la mateixa finestra de tancament de 14 dies, també a les columnes plegades. [Captura](captures/r1/desktop-tasks-board.png) · [Exportació](app/pages/tasks.vue:68) · [Finestra del tauler](server/services/task-board.ts:17)
- **Baixa · Falta una referència en desplaçar-se lateralment.** El degradat indica que hi ha més columnes i el salt porta el focus al títol. Afegiria un subratllat i `aria-current` al salt de la columna de referència, actualitzats amb el desplaçament o el focus. [Salts](app/components/TaskBoard.vue:184)

### Tasques d’un projecte · llista i tauler

A «Sistema de components» es poden llegir 12 h de 15 h i una subtasca feta de tres. Les filles queden sota la mare. La barra d’escriptori reuneix la vista, l’alta i la cerca en una fila. [Llista](captures/r1/desktop-project-tasks.png) · [Tauler](captures/r1/desktop-project-board.png)

- **Alta · Reassignar dues tasques amb el dit és accessible des de Tasques globals, però el projecte encara requereix dreceres o modificadors per iniciar la selecció.** Reutilitzaria «Selecciona / Acaba» i les caselles de la global al costat de «Filtres». La selecció ha de seguir l’ordre visible de mares i filles. [Llista mòbil](captures/r1/mobile-project-tasks.png) · [Selecció del projecte](app/components/ProjectTaskList.vue:84)
- **Mitjana · El resum d’hores mòbil ocupa l’espai d’una altra tasca.** «64 h 00 min», el denominador, la barra i «Detall de les hores» es reparteixen en diverses línies. A 390 px, compactaria la lectura a «64 h de 120 h · 53 %» amb el detall enllaçat i deixaria obertes i bloquejades en una segona línia. Objectiu verificable: veure dues targetes senceres a 390 × 844 abans de desplaçar-se. [Tauler mòbil](captures/r1/mobile-project-board.png) · [Resum](app/pages/projects/[id].vue:352)

### Fitxa de tasca

Un únic títol editable, les propietats principals i les subtasques visibles en obrir-la resolen la jerarquia de la primera ronda. **La presentació arriba a 9.** [Escriptori](captures/r1/desktop-task-sheet.png) · [Mòbil](captures/r1/mobile-task-sheet.png)

- **Alta · Sortir després d’un conflicte pot validar una sobreescriptura.** Quan el servidor respon `409 stale`, la fitxa conserva l’esborrany i llegeix la versió nova. La sortida torna a intentar el desament abans de demanar confirmació. Si el segon PATCH té èxit, pot substituir el text aliè sense que s’hagi triat «Torna-ho a provar». A més, sortir del focus de l’editor pot posar un altre desament a la cua. Mantindria el conflicte pendent fins a una decisió explícita, mostraria les dues versions i bloquejaria els reintents automàtics, inclosos els ja en cua. [Guarda de navegació](app/components/TaskSheet.vue:194) · [Recàrrega de versió](app/components/TaskSheet.vue:375) · [Pèrdua de focus](app/components/BlockEditor.vue:331)
- **Mitjana · Una estimació de zero té dos significats dins la mateixa fitxa.** El contracte admet zero. «Més propietats» el considera un valor, mentre que «Temps» el tracta com a absent i ofereix afegir una estimació. Distingiria `null` de `0` a fitxa, fila i targeta, i afegiria l’acció «Edita l’estimació» al costat de les hores quan ja n’hi ha una. [Contracte](server/utils/schemas.ts:16) · [Resum](app/components/TaskSheet.vue:436) · [Temps](app/components/TaskSheet.vue:573) · [Targeta](app/components/TaskCard.vue:16)

### Projectes · llista i cartera

**La UI arriba a 9.** Fusteria apareix primera, amb 82 h de 80 h i una bloquejada accessible des de la fila. A la cartera mòbil es pot llegir el primer motiu i desplegar els altres tres. Verd té el mateix nivell a les dues vistes i la cartera n’explica la causa. [Llista fosca](captures/r1/dark-projects-list.png) · [Cartera mòbil](captures/r1/mobile-projects-portfolio.png)

- **Baixa · Un senyal de tasques bloquejades encara desemboca en tota la llista del projecte.** La fila de seguiment ja utilitza el filtre exacte. El mapa d’enllaços de salut envia `tasks_blocked` només a la pestanya de tasques. Reutilitzaria `?tab=tasks&status=blocked` perquè qui segueix el motiu trobi directament les tasques afectades. Deducció del codi, aplicable quan aquest senyal és actiu. [Destinacions dels senyals](app/composables/useHealth.ts:20)

## Pla per arribar a ≥ 9/10

Els impactes són estimacions per àrea i se solapen. S indica un ajust local, M un canvi de recorregut o de contracte. El 9 d’UX dependrà de verificar el resultat amb teclat i tacte.

| Ordre | Canvi i criteri d’acceptació | Impacte estimat | Esforç |
|---:|---|---|:---:|
| 1 | Protegir el conflicte de descripció. Amb dues edicions diferents, tancar, tabular o prémer J/K conserva les dues versions fins a una decisió explícita. | Fitxa UX +0,8 | M |
| 2 | Refrescar la llista després del moviment. Passar una oberta a «Feta» i tornar a «Llista» l’elimina del grup i actualitza el recompte. | Tauler UX +0,4 · llista UX +0,2 | S |
| 3 | Fer explícit el conjunt d’Avui i del CSV. L’enllaç a bloquejades obre aquell conjunt amb qualsevol preferència de vista. El CSV del tauler inclou les tancades dins la seva finestra. | Tauler UX +0,6 | M |
| 4 | Reutilitzar la selecció global al projecte. Amb el dit es poden marcar dues files filtrades, reassignar-les i sortir de la selecció. | Projecte UX +0,5 | M |
| 5 | Paginar la llista global i mostrar el total real. Amb 501 coincidències es pot trobar i obrir l’última. | Llista UX +0,3 | M |
| 6 | Compactar el resum mòbil conservant l’accés a les bloquejades. Validar dues targetes visibles a 390 × 844. | Projecte UI +0,3 · UX +0,2 | S |
| 7 | Fer editable l’estimació des de «Temps» i presentar de manera coherent 0, 15 h i absència d’estimació. | Fitxa UX +0,2 | S |
| 8 | Indicar la columna de referència després d’un salt, d’un desplaçament manual i d’una fletxa de teclat. | Tauler UI +0,2 | S |
| 9 | Connectar el senyal de bloqueig de la cartera amb la llista filtrada. El primer resultat ha de ser una de les tasques afectades. | Projectes UX +0,1 | S |
