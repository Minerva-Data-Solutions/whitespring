# Venciments al calendari · v0.40.0 · Astra · primera ronda a cegues

**Cal corregir els P1 abans de fusionar.** El gest pot crear un bloc des de la barra de navegació o abans que s'aixequi el dit que l'ha iniciat. L'alternativa amb teclat perd el focus del bloc nou.

He revisat el diff `main...feature/v0.40.0-plan-due-tasks` a `d798c218`, el contracte, els components compartits i les 16 captures. Les 9 proves de `bunx vitest run tests/planning-grid.test.ts` han passat. Les seqüències de punter i concurrència es dedueixen del codi. No he executat el navegador ni la compilació.

## F1 — La barra inferior accepta un bloc i la vora de desplaçament queda fora de pantalla
- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:424–432](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:424), 447–466, 660 · [app/layouts/default.vue:235](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/layouts/default.vue:235) · [mobile-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-1-rest.png)
- **Evidence:** A 375 × 812, les hores comencen cap a y=409. Amb `100vh - 15rem` fan 572 px i acaben a y≈981. La barra fixa comença a y=748. Amb el punter capturat, (180, 780) passa tant la comprovació vertical com `columnAt`. La zona que fa baixar la graella comença a y≈933. A l'escriptori de 900 px comença a y≈1002.
- **Why it matters:** Deixar anar sobre «Planificació» pot escriure un bloc darrere la barra. Des de la posició inicial de les captures tampoc es pot arribar a una hora posterior mantenint el dit a la vora inferior.
- **Fix:** Fer servir la intersecció visible de la graella, el contenidor i la pantalla útil, descomptant les barres fixes. Comprovar que l'element sota el punt pertany a la graella, inclosos els blocs. Fer servir les mateixes vores per al desplaçament. Provar la vora i la barra sense desplaçar abans la pàgina per codi.

## F2 — Un segon dit pot desar el bloc del primer
- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:118–130](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:118), 249–263, 393–398, 434–466, 650
- **Evidence:** Es desa `pointerId` però només es fa servir per capturar. Amb A arrossegant sobre les hores, prémer un altre venciment amb B surt de `onDueDown`. El `pointerup` de B continua cridant `onDueUp()`, que desa la destinació d'A. Els inicis de dibuix i moviment també admeten B durant el gest.
- **Why it matters:** El bloc queda creat abans d'acabar el gest. Un segon contacte també pot obrir un altre esborrany alhora, contra la regla d'un sol gest de l'especificació.
- **Fix:** Validar el punter d'origen a cada moviment, final i cancel·lació, com a [app/components/TodayTimeline.vue:124–137](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/TodayTimeline.vue:124). Excloure mútuament els tres gestos des de la pulsació, inclosa l'espera tàctil. Amb dos dits, comprovar que només l'alliberament d'A pot fer el POST.

## F3 — En canviar de persona queden actives les tasques anteriors
- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:14–25](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:14), 101, 484–515, 647–655 · [server/services/planning.ts:61–74](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/planning.ts:61)
- **Evidence:** Quan canvia `who`, Nuxt 4.6.4 conserva les dades anteriors mentre espera la resposta d'una clau nova sense memòria cau ([node_modules/nuxt/dist/app/composables/asyncData.js:157–176](/Users/polo/Documents/MinervaDS/minerva/whitespring/node_modules/nuxt/dist/app/composables/asyncData.js:157)). El filtre dels venciments només mira la data. El vigilant cancel·la el gest existent, però permet començar-ne un de nou sobre la llista antiga. Tant el POST com «Planifica» ja prenen la persona nova.
- **Why it matters:** Si es passa de l'Anna a en Biel amb una resposta lenta, una tasca d'empresa de l'Anna encara apareix a «Vencen» i es pot planificar per a en Biel. El servei accepta aquest cas si hi ha permisos. També es poden suggerir les hores de l'agenda anterior.
- **Fix:** Vincular els resultats a setmana i persona. Fins que coincideixin, inhabilitar la interacció amb les dades anteriors. Abans de suggerir una hora, esperar també els blocs i l'ocupació corresponents. Provar-ho retardant cadascuna de les tres respostes per separat.

## F4 — «Planifica» ignora l'agenda d'avui des d'una setmana passada
- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:97–99](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:97), 509–515 · [app/composables/useWeekRange.ts:4–8](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useWeekRange.ts:4)
- **Evidence:** Per a una vençuda de la setmana anterior, `date` passa a avui i `days.indexOf(date)` val −1. Cap peça dels set dies té aquest índex. Amb les dades de [desktop-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-light-1-rest.png), a les 09:48 es proposaria 10:00 malgrat l'ocupació fins a les 12:48 i els blocs de 13:00 a 15:00.
- **Why it matters:** La primera hora lliure és a les 15:00. El diàleg només avisa del conflicte després de desar.
- **Fix:** Si el dia queda fora de la setmana carregada, llegir en paral·lel els blocs i l'ocupació de la persona per a aquell dia amb els dos GET existents. Si falla una lectura, avisar que es desconeix la disponibilitat. Descartar la resposta si ha canviat la selecció.

## F5 — Desar amb el teclat no porta al bloc creat
- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:365–370](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:365), 515 · [app/components/PlanTaskDialog.vue:31–42](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:31) · [e2e/planning-create.spec.ts:338–343](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/planning-create.spec.ts:338)
- **Evidence:** En arrossegar, `showCreated` busca el bloc per id i li dona el focus. El diàleg compartit anuncia l'èxit, tanca i recarrega les dades. No comunica l'id desat a la pàgina ni selecciona el dia. La prova acaba comptant blocs després d'un clic.
- **Why it matters:** R8 exigeix el focus al bloc nou. Amb el teclat no es pot continuar amb les fletxes per ajustar-lo. En planificar avui des de la setmana passada, el resultat queda fora de la vista.
- **Fix:** Quan l'obertura provingui de «Vencen», comunicar a Planificació l'id, la data i la persona desats. Després del tancament i d'una sola recàrrega, mostrar el dia corresponent i enfocar el bloc. Provar-ho desant amb Retorn i comprovant l'id de l'element enfocat.

## F6 — El destí es pot quedar a l'hora anterior
- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:444–466](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:444)
- **Evidence:** `aimDue` només s'executa en moure el punter o en desplaçar automàticament la graella. `onDueUp()` ignora les coordenades finals. Al centre de les hores, amb el ratolí quiet a les 11:00, fer baixar la graella 60 px amb la roda posa les 12:00 sota el punter. `d.start` continua a les 11:00.
- **Why it matters:** La creació directa pot reservar una hora diferent de la que hi ha sota el punter en deixar-lo anar.
- **Fix:** Actualitzar l'esborrany quan es desplaci la graella i recalcular la destinació amb les coordenades del `pointerup` abans de netejar el gest. Si ja queda fora, cancel·lar.

## F7 — Perdre l'element d'origen pot deixar bloquejat el desplaçament
- **Severity:** P2 should fix
- **Where:** [app/pages/planning.vue:402–421](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:402), 450, 459–484, 611, 647–650, 773–776
- **Evidence:** El final i la cancel·lació escolten només l'enllaç. Si desapareix durant el gest, per exemple en passar a Capacitat, la pàgina segueix muntada. `edgeScroll` surt quan falta el contenidor sense cridar `cancelDue`. El vigilant només observa setmana i persona. A més, després d'Esc només un `pointerup` a l'enllaç programa el desbloqueig de `dueClickBlocked`.
- **Why it matters:** El fantasma pot quedar al cos del document i el `touchmove` global continua fent `preventDefault()`. Si després d'Esc arriba `pointercancel`, la captura de clics de tota la fila també anul·la les activacions per teclat de «Planifica».
- **Fix:** Finalitzar el gest si es perd la captura del punter propi, desapareix l'origen o s'oculta el calendari. Netejar també en perdre el focus de finestra. Limitar la supressió al clic del punter cancel·lat sobre l'enllaç, sense interceptar el botó ni el teclat.

## F8 — Una resposta lenta desfà el canvi de dia de l'usuari
- **Severity:** P2 should fix
- **Where:** [app/pages/planning.vue:91](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:91), 365–369, 491–495, 624
- **Evidence:** Després del POST i de cinc lectures, `focusOn(date)` s'executa incondicionalment si la data és de la setmana. Al mòbil, deixar anar dimarts i triar dijous mentre es recarrega retorna la vista a dimarts quan acaba la petició. Canviar de persona durant l'espera tampoc invalida aquest canvi de dia.
- **Why it matters:** Una resposta anterior interromp la següent acció de planificació i pot endur-se el focus.
- **Fix:** Invalidar la petició de focus quan l'usuari navegui, canviï de persona o iniciï una altra operació. Actualitzar les dades igualment. Provar amb una resposta retardada i dos dies de la mateixa setmana.

## F9 — L'hora suggerida pot ser invàlida o contradir el criteri quan no hi ha forat
- **Severity:** P2 should fix
- **Where:** [app/utils/planning-grid.ts:108–111](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/utils/planning-grid.ts:108) · [app/components/PlanTaskDialog.vue:63](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:63) · [server/contracts/routes.ts:235](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/contracts/routes.ts:235) · [tests/planning-grid.test.ts:81–84](/Users/polo/Documents/MinervaDS/minerva/whitespring/tests/planning-grid.test.ts:81)
- **Evidence:** L'inici de jornada admet 09:10. `freeHour([], 550, null)` torna 09:10 i continua a 09:25 si està ocupat. El camp d'inici té `step="900"`. A més, amb jornada a les 09:00 i ara a les 10:11, si tot està ocupat de 10:15 a mitjanit, retorna 10:15. L'especificació demana l'inici de jornada si no hi cap l'hora.
- **Why it matters:** El formulari pot rebutjar el valor que acaba de proposar. El segon cas porta directament a un solapament tot i que les 09:00 eren lliures.
- **Fix:** Arrodonir també l'inici de jornada al primer quart vàlid. Separar l'inici de la cerca del valor de reserva. Reutilitzar `firstFree` d'[app/utils/today.ts:84–89](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/utils/today.ts:84) amb unitats coherents i el límit inferior de la cerca com a inici de l'interval. Provar 09:10, el dia ple a partir d'ara i l'última hora del dia.

## F10 — El canvi d'hora pot desar les 03:30 i anunciar les 02:30
- **Severity:** P2 should fix
- **Where:** [app/pages/planning.vue:488–492](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:488) · [shared/utils/tz.ts:27–46](/Users/polo/Documents/MinervaDS/minerva/whitespring/shared/utils/tz.ts:27) · [tests/time-math.test.ts:55–58](/Users/polo/Documents/MinervaDS/minerva/whitespring/tests/time-math.test.ts:55)
- **Evidence:** El 29 de març de 2026 a Europe/Andorra les 02:30 no existeixen. He comprovat els dos ajustos de `fromZoned` amb `Intl`. Donen 01:30 UTC, les 03:30 locals. El missatge es construeix amb `hhmm(range.start)`, que diu 02:30.
- **Why it matters:** L'esborrany i la confirmació prometen una hora diferent de la reserva efectiva.
- **Fix:** Descartar els quarts sense cap instant a `zonedCandidates` i mostrar el missatge existent `time.nonexistent` si s'hi deixa anar. Mostrar l'hora confirmada pel servidor.

## F11 — La còpia tapa l'hora exacta abans de desar
- **Severity:** P2 should fix
- **Where:** Les quatre captures `2-dragging` · [app/assets/css/main.css:574](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:574), 653 · [app/pages/planning.vue:727–730](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:727), 773–776
- **Evidence:** La còpia de «Revisar l'entrega» queda centrada verticalment sobre el punter, 12 px cap a l'esquerra i per damunt de la primera línia discontínua. Només es veu el començament de «11:…» o «13:…». Al mòbil es repeteix part del títol a la dreta de la còpia.
- **Why it matters:** Just abans d'una creació immediata no es poden confirmar els minuts. Cada quart només ocupa 15 px.
- **Fix:** Mentre hi hagi destí, posar la còpia a sobre de la franja amb el dia i l'interval complet, ajustada als límits visibles. Reservar el rectangle discontinu per marcar la durada. Mantenir llegible l'interval també a les 23:45.

## F12 — Els avisos tapen el bloc i els botons del diàleg següent
- **Severity:** P2 should fix
- **Where:** [mobile-light-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-3-after-drop.png) · [mobile-light-4-planifica-dialog.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-4-planifica-dialog.png) · [mobile-dark-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-dark-3-after-drop.png) · [app/pages/planning.vue:492–494](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:492) · [app/components/ToastStack.vue:23–43](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/ToastStack.vue:23)
- **Evidence:** En clar, els tres avisos ocupen aproximadament de y=582 a y=797. Oculten el final del bloc, la barra inferior i, en obrir «Planifica», tant «Cancel·la» com «Planifica». En fosc, els dos avisos cobreixen el bloc de les 13:00. La pila es trasllada dins del diàleg obert i els avisos duren 4 s per defecte.
- **Why it matters:** No es pot inspeccionar el resultat ni continuar immediatament amb el gest següent. El problema es veu amb els dos temes.
- **Fix:** Agrupar la confirmació i els conflictes en un avís curt i anunciat, amb les dues causes quan pertoqui. Al mòbil, reservar-li espai fora del bloc i de la navegació. Retirar l'avís de l'operació anterior en obrir el diàleg següent.

## F13 — Els venciments perden el nom en columnes estretes
- **Severity:** P2 should fix
- **Where:** [desktop-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-light-1-rest.png) · [desktop-light-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-light-3-after-drop.png) · [desktop-dark-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/desktop-dark-1-rest.png) · [app/pages/planning.vue:634](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:634), 645–655 · [app/assets/css/main.css:568–576](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:568)
- **Evidence:** Dilluns només es llegeix «Vençud…». Dimarts «Revisar l'…» passa a «Re… 11:00». Amb el mínim de 720 px, cada dia disposa de 96 px. Restant marges interiors, vora, separació i el botó, en queden uns 57 per a tot l'enllaç. El triangle i l'hora no s'encongeixen. Si es planifica un altre dia s'hi afegeix el dia curt. El `title` només conté títol i projecte, tot i que ja hi ha la frase completa a `dueMarks`.
- **Why it matters:** Diverses tasques vençudes del mateix dia es veuen idèntiques. Cal inspeccionar-les d'una en una abans d'arrossegar. El text emergent tampoc permet confirmar el dia planificat.
- **Fix:** Quan falti espai, donar una línia pròpia al títol i una altra a l'estat i l'hora. Conservar el triangle, l'estat textual i els 24 px del botó. Afegir la frase de planificació al `title`. Provar una vençuda planificada un altre dia a l'amplada mínima.

## F14 — Al mòbil costa descobrir com començar el gest
- **Severity:** P3 nit
- **Where:** [mobile-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-light-1-rest.png) · [mobile-dark-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/01-code-ui-ux/shots/mobile-dark-1-rest.png) · [app/pages/planning.vue:581–583](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:581), 655 · [i18n/locales/ca.json:922](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:922), 959–962
- **Evidence:** Al costat de la tasca hi ha una icona de calendari amb un signe més, de 14 px dins del botó amb nom accessible. L'ajuda queda plegada després de la graella. El text del venciment diu «arrossega-la» i la instrucció de mantenir premut només parla dels blocs.
- **Why it matters:** Al primer intent, arrossegar de seguida fa desplaçar la pàgina. La fila no explica com distingir els dos gestos.
- **Fix:** Fer explícit «Mantén premuda la tasca i arrossega-la» a l'ajuda de «Vencen» i acostar-la a la fila. A la vista d'un dia, aprofitar l'espai per mostrar «Planifica» al costat de la icona.

## F15 — Els dos camins de creació ja donen avisos diferents per a una altra persona
- **Severity:** P2 should fix
- **Where:** [app/pages/planning.vue:485–497](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:485), 518–536 · [app/components/PlanTaskDialog.vue:34–44](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:34) · [i18n/locales/ca.json:924](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:924), 933
- **Evidence:** `dropDue` repeteix el POST, la selecció de persona i els avisos de `save`. En arrossegar s'indica «un altre bloc». Des de «Planifica», per al mateix solapament a l'agenda d'en Biel, es diu «un altre teu». El nou `catch` només crida `toasts.error`, sense el registre segur que demana la regla d'errors.
- **Why it matters:** Qui organitza la feina d'una altra persona rep informació contradictòria sobre de qui és el conflicte. Hi ha tres llocs on cal mantenir aquesta regla.
- **Fix:** Compartir la creació i la interpretació del resultat amb una resposta tipada que inclogui l'id i els dos indicadors. Fer servir l'avís neutre per a les altes. Mantenir el focus i el tancament en cada vista. Registrar l'operació i el codi de l'error sense dades de la tasca.

## F16 — Les proves poden passar sense desplaçament ni hora lliure
- **Severity:** P2 should fix
- **Where:** [e2e/planning-create.spec.ts:217–226](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/planning-create.spec.ts:217), 266–276, 301–315, 335–343
- **Evidence:** Després de lliscar només es comprova que no hi ha còpia quan ja s'ha aixecat el dit. El final de qualsevol gest la retira. La prova del botó admet qualsevol quart i després substitueix l'hora. La prova del venciment deixa anar la tasca el mateix dia i només comprova el format de l'hora.
- **Why it matters:** Es pot bloquejar el desplaçament, suggerir una franja ocupada o traslladar indegudament el venciment al dia de destí sense fer fallar aquestes comprovacions.
- **Fix:** Mesurar el canvi de posició de la pàgina en lliscar i comptar els POST abans d'iniciar el gest següent. Fixar hora i ocupació conegudes i comprovar el valor exacte suggerit. Deixar anar en una altra columna, rellegir el `dueDate` de la tasca i comprovar el dia i l'hora de la marca.

## Scores

Les notes valoren els quatre estats de cada conjunt. Que la marca continuï dient 11:00 després de crear un segon bloc a les 13:00 és correcte. La marca indica el primer bloc de la setmana.

| Conjunt | Nota | Què funciona | Què falta per a un 9 |
|---|---:|---|---|
| Escriptori clar · 1280 × 900 | 7/10 | El contorn, l'ombra curta i el fons de l'esborrany es distingeixen bé de la trama d'ocupació. | Poder identificar la tasca vençuda i la planificada sense passar-hi el ratolí. Llegir l'interval sencer en arrossegar. |
| Escriptori fosc · 1280 × 900 | 7/10 | Bon contrast de l'hora i del focus al selector. El signe d'exclamació identifica el solapament. | Separar la còpia del text de l'esborrany i deixar prou espai al nom. En solapar a les 13:00, mantenir identificable també el bloc anterior, que queda tapat. |
| Mòbil clar · 375 × 812 | 6/10 | El títol complet i l'hora alineada a la dreta conviuen bé. | Evitar que els tres avisos ocultin el bloc i les accions del diàleg. Separar la còpia de l'hora i explicar la pulsació llarga. |
| Mòbil fosc · 375 × 812 | 6,5/10 | El dia actiu, la marca, el focus i els dos botons del diàleg es llegeixen bé. | Mantenir visible el bloc de les 13:00 amb avisos. Deixar lliures els minuts durant el gest i fer més evident «Planifica». |
