# Judici 02 · Astra · ronda cega

**Cal corregir dos casos abans de fusionar.** El botó «Planifica» pot desar un bloc per a la persona equivocada o substituir la tasca mentre algú ja edita el diàleg. En l’arrossegament directe, una resposta lenta també pot anunciar una persona diferent de la que ha rebut el bloc.

He comparat `main...feature/v0.40.0-plan-due-tasks` a `c1fbd93` amb [l’especificació](../../../../specs/plan-due-tasks.md) i el [veredicte anterior](../../01-code-ui-ux/verdict.md). He obert les 16 captures i executat `bunx vitest run tests/planning-grid.test.ts` (9/9). Els casos de concurrència i els límits de desplaçament es dedueixen del codi i de la geometria indicada. No he executat el navegador, les proves de punta a punta ni la compilació. Les captures de mòbil fan servir ratolí.

## F1 — «Planifica» pot assignar-me el bloc d’un company

- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:13](../../../../../app/pages/planning.vue#L13), [app/pages/planning.vue:450](../../../../../app/pages/planning.vue#L450), [app/components/PlanTaskDialog.vue:11](../../../../../app/components/PlanTaskDialog.vue#L11), [app/components/PlanTaskDialog.vue:21–25](../../../../../app/components/PlanTaskDialog.vue#L21-L25), [app/components/PlanTaskDialog.vue:35–38](../../../../../app/components/PlanTaskDialog.vue#L35-L38), [app/components/PlanTaskDialog.vue:54–60](../../../../../app/components/PlanTaskDialog.vue#L54-L60), [server/services/planning.ts:65](../../../../../server/services/planning.ts#L65).
- **Evidence:** La pàgina passa `who` a un diàleg que ja existia. El diàleg compartit té una altra consulta de persones amb valor inicial `[]`. Si la persona no hi figura quan s’obre, `users.value.some(...) ? v.userId : ''` la substitueix per la selecció pròpia. Amb la llista buida, també amaga el selector. Només observa `target`. Quan arriben les persones, la selecció ja s’ha perdut. El POST omet `userId` i el servei tria `actor.userId`.
- **Why it matters:** Si falla la consulta del diàleg i la de la pàgina ha funcionat, mirar la planificació d’una companya i confirmar una tasca compartida reserva temps al meu calendari. El diàleg ni tan sols mostra per a qui es desarà.
- **Fix:** Conservar l’identificador explícit de la persona que es mira. Mostrar-ne el nom des de la pàgina o esperar que el selector el pugui resoldre. Si no es pot confirmar la persona, explicar-ho i permetre reintentar. Provar el cos del POST amb la segona llista buida o tardana.

## F2 — Una consulta antiga pot substituir la tasca i esborrar la nota

- **Severity:** P1 must fix
- **Where:** [app/pages/planning.vue:431–450](../../../../../app/pages/planning.vue#L431-L450), [app/pages/planning.vue:597](../../../../../app/pages/planning.vue#L597), [app/composables/usePalette.ts:21–24](../../../../../app/composables/usePalette.ts#L21-L24), [app/components/PlanTaskDialog.vue:21–26](../../../../../app/components/PlanTaskDialog.vue#L21-L26).
- **Evidence:** Des d’una setmana passada, prémer «Planifica» per a A i després per a B llança dues parelles de consultes per a avui. El botó només depèn de `calendarReady`, que no inclou aquestes consultes. Si B respon primer i s’hi escriu una nota, A encara supera la comprovació de persona i setmana. `plan()` reemplaça l’objectiu compartit i el `watch` torna a inicialitzar el formulari, inclòs `note: ''`. Tampoc s’invalida la consulta en sortir de la pàgina.
- **Why it matters:** Es perd el text ja introduït i el botó de confirmació passa a desar A. Una resposta pendent també pot reobrir el diàleg en una altra pantalla.
- **Fix:** Assignar un número a cada petició d’obertura i acceptar només l’última. Invalidar-lo en canviar de dia, vista o pàgina i si ja s’ha obert un altre diàleg de planificació. Provar que una resposta A posterior a B conserva tasca, persona i nota de B.

## F3 — Una resposta lenta canvia el dia i anuncia un nom erroni

- **Severity:** P2 should fix
- **Where:** [app/pages/planning.vue:365–371](../../../../../app/pages/planning.vue#L365-L371), [app/pages/planning.vue:395–411](../../../../../app/pages/planning.vue#L395-L411), [app/composables/useDueDrag.ts:73–80](../../../../../app/composables/useDueDrag.ts#L73-L80), [app/composables/useDueDrag.ts:162–165](../../../../../app/composables/useDueDrag.ts#L162-L165), [app/pages/planning.vue:670–672](../../../../../app/pages/planning.vue#L670-L672), [server/contracts/responses.ts:857–864](../../../../../server/contracts/responses.ts#L857-L864).
- **Evidence:** `other` es llegeix abans del POST, però `shownName.value` i la vista de referència de `showCreated` es llegeixen després. Si deixo el bloc dimarts per a la Júlia i, mentre espero, selecciono la Marta, el cos enviat continua sent de la Júlia i l’avís diu «per a Marta». Si passo a dimecres abans de la resposta, `showCreated` pren dimecres com a referència i torna a dimarts. En canviar de setmana o persona, `stop()` conserva `task` i `day` durant `saving`, de manera que l’esborrany també es pot pintar en el calendari nou.
- **Why it matters:** La confirmació contradiu el registre real. L’usuari pot tornar a planificar la mateixa tasca i perd el lloc on havia continuat treballant.
- **Fix:** Capturar la vista abans del POST i conservar-la fins a la fi de la recàrrega. Fer servir `res.userName` a l’avís. Si la vista canvia, amagar-ne l’esborrany i ometre el canvi de dia i de focus. Retardar el POST a la prova, a més dels GET.

## F4 — Des de la posició inicial, el desplaçament automàtic no arriba a les últimes hores

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:90–99](../../../../../app/composables/useDueDrag.ts#L90-L99), [app/composables/useDueDrag.ts:133–147](../../../../../app/composables/useDueDrag.ts#L133-L147), [app/pages/planning.vue:602–603](../../../../../app/pages/planning.vue#L602-L603), [app/layouts/default.vue:235](../../../../../app/layouts/default.vue#L235), [mòbil en repòs](../shots/mobile-light-1-rest.png), [escriptori en repòs](../shots/desktop-light-1-rest.png).
- **Evidence:** La banda és visible, però només es mou `sc.scrollTop`. A 375 × 812, la caixa fa 572 px i comença aproximadament a y=409. La barra comença a y=748. Amb 1 px/min, el màxim de desplaçament és 1.440 − 572 = 868 px. Els 339 px visibles arriben al minut 1.207, prop de les 20:07. Les 23:30 quedarien a y=951. A 1.280 × 900, amb 660 px de caixa i 486 visibles, el darrer quart accessible és les 21:00.
- **Why it matters:** El gest s’atura abans de les 23:30 del comportament 2. Amb el dit cal interrompre’l, desplaçar la pàgina per endavant i tornar a agafar la tasca. Desplegar molts venciments amb «+N més» redueix encara més l’espai visible.
- **Fix:** Quan la caixa ja no avança i en queda una part tapada, continuar el desplaçament per la pàgina fins a descobrir-ne la vora i recalcular la franja. Comprovar des del repòs que es pot deixar anar a les 23:30 i que la barra continua sense acceptar blocs.

## F5 — El bloc creat des d’una setmana passada queda sense focus

- **Severity:** P2 should fix
- **Where:** [app/pages/planning.vue:42–47](../../../../../app/pages/planning.vue#L42-L47), [app/pages/planning.vue:91](../../../../../app/pages/planning.vue#L91), [app/pages/planning.vue:365–371](../../../../../app/pages/planning.vue#L365-L371), [app/pages/planning.vue:442–454](../../../../../app/pages/planning.vue#L442-L454), [app/components/PlanTaskDialog.vue:40–42](../../../../../app/components/PlanTaskDialog.vue#L40-L42).
- **Evidence:** Des d’una setmana anterior, «Planifica» per a una tasca vençuda proposa avui. En desar, es recarrega la setmana anterior i `focusOn(date)` només actua quan `days.indexOf(date) >= 0`. El selector `[data-block]` no troba el bloc d’avui.
- **Why it matters:** Fins i tot sense haver navegat durant l’espera, qui usa el teclat no pot continuar editant el bloc nou com exigeix R8.
- **Fix:** Si l’obertura prové d’aquesta pàgina, la persona coincideix i la vista continua intacta, mostrar el dia de destí amb `showDay`, esperar que es carreguin els seus blocs i enfocar l’identificador retornat. Cobrir una tasca de la setmana passada amb el teclat.

## F6 — Si falla una consulta, «Planifica» descarta fins i tot l’ocupació coneguda

- **Severity:** P2 should fix
- **Where:** [app/pages/planning.vue:435–450](../../../../../app/pages/planning.vue#L435-L450), [app/pages/planning.vue:542–548](../../../../../app/pages/planning.vue#L542-L548).
- **Evidence:** Fora de la setmana visible, `Promise.all` agrupa blocs i ocupació. `.catch(() => [])` substitueix tots dos resultats per una llista buida si en falla un. Si els blocs tornen amb 11:00–12:00 ocupat i falla només el calendari connectat, a les 10:50 se suggereixen les 11:00. El missatge `busyError` de la pàgina pertany a la setmana mostrada i no rep aquest error.
- **Why it matters:** La persona rep una proposta que ja se sap que se solapa i només se n’assabenta després de desar. Tampoc queda cap registre per diagnosticar la fallada.
- **Fix:** Davant l’error, registrar només el codi i oferir un reintent abans de proposar hora. Si es permet continuar amb dades parcials, conservar els intervals disponibles i explicar què falta.

## F7 — El diàleg anuncia l’hora escrita encara que s’hagi desat una altra

- **Severity:** P2 should fix
- **Where:** [app/components/PlanTaskDialog.vue:32–44](../../../../../app/components/PlanTaskDialog.vue#L32-L44), [app/pages/planning.vue:406–410](../../../../../app/pages/planning.vue#L406-L410), [shared/utils/tz.ts:26–32](../../../../../shared/utils/tz.ts#L26-L32), [i18n/locales/ca.json:943](../../../../../i18n/locales/ca.json#L943), [server/contracts/responses.ts:857–864](../../../../../server/contracts/responses.ts#L857-L864).
- **Evidence:** L’arrossegament calcula `kept` des de `res.startsAt`. El diàleg construeix l’avís amb `planned.time` i comunica `planned.date`. A Europe/Andorra, el 29 de març de 2026 a les 02:30, `fromZoned` produeix les 01:30 UTC, les 03:30 locals. El diàleg continua dient 02:30. `planning.plannedAt` tampoc identifica la tasca ni la persona quan es planifica per a algú altre.
- **Why it matters:** Els dos camins confirmen hores diferents per al mateix registre. Falta la informació que permetria detectar una confusió de destinatari.
- **Fix:** Derivar el text i la data per al focus de la resposta `PlannedBlockSaved` en tots dos camins. Centralitzar aquest format a `useBlockCreatedToast`, que ja combina els avisos. Registrar només el codi si falla el POST.

## F8 — Dos dits encara poden iniciar dos gestos durant l’espera

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:50–70](../../../../../app/composables/useDueDrag.ts#L50-L70), [app/pages/planning.vue:118–130](../../../../../app/pages/planning.vue#L118-L130), [app/pages/planning.vue:249–262](../../../../../app/pages/planning.vue#L249-L262), [app/pages/planning.vue:391–395](../../../../../app/pages/planning.vue#L391-L395), [app/pages/planning.vue:562](../../../../../app/pages/planning.vue#L562), [app/pages/planning.vue:597](../../../../../app/pages/planning.vue#L597).
- **Evidence:** El primer dit manté premut un venciment. Durant 350 ms existeix `g`, però `dueState.task` encara és nul. Si el segon dit prem la graella al cap de 100 ms, s’accepta `drawHold`. Els dos temporitzadors executen `begin` sense tornar a comprovar l’altre gest. A més, el selector de dia continua actiu i `focusDay` no forma part de la cancel·lació. En una sola columna, `aim` ([app/composables/useDueDrag.ts:109](../../../../../app/composables/useDueDrag.ts#L109)) torna a llegir aquest dia en deixar anar.
- **Why it matters:** Es poden dibuixar dos esborranys o obrir «Nou bloc» a mig arrossegament. Un canvi de dia amb el segon dit també pot redirigir el primer, malgrat filtrar per `pointerId`.
- **Fix:** Reservar el gest des de `pointerdown`, inclosa l’espera, i alliberar-lo amb `end`. Respectar la reserva a l’entrada dels altres gestos i al botó «Planifica» durant el desament. Cancel·lar quan canvia el dia d’una sola columna. Provar dos contactes separats per menys de 350 ms.

## F9 — Perdre la captura abans de moure’s pot bloquejar la pulsació següent

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:50–70](../../../../../app/composables/useDueDrag.ts#L50-L70), [app/composables/useDueDrag.ts:82–87](../../../../../app/composables/useDueDrag.ts#L82-L87), [app/composables/useDueDrag.ts:170–173](../../../../../app/composables/useDueDrag.ts#L170-L173), [app/pages/planning.vue:589](../../../../../app/pages/planning.vue#L589).
- **Evidence:** El ratolí captura en prémer. Si es rep `lostpointercapture` del mateix punter abans de superar 4 px, `active` i `cancelled` són falsos i `onLost` ignora la pèrdua. Si es deixa anar fora de l’enllaç, aquest ja no rep `pointerup`. `g` continua ocupat i els escoltadors de finestra continuen registrats. Si `setPointerCapture` falla, el `catch` buit també permet continuar.
- **Why it matters:** La pulsació següent troba `g` i s’ignora fins que, per exemple, la finestra perd el focus. Al tàctil, una pèrdua durant l’espera pot deixar viu el temporitzador.
- **Fix:** Finalitzar també la pulsació pendent en perdre realment la captura del punter propi. Distingir el traspàs intern d’un fill a l’enllaç. Si la captura falla, avortar i netejar abans de mostrar cap còpia. Provar la pèrdua abans del llindar i la següent pressió.

## F10 — «Vençuda» i l’hora juntes no caben dins la pastilla estreta

- **Severity:** P2 should fix
- **Where:** [app/assets/css/main.css:568–581](../../../../../app/assets/css/main.css#L568-L581), [app/pages/planning.vue:586–597](../../../../../app/pages/planning.vue#L586-L597), [escriptori clar després de deixar anar](../shots/desktop-light-3-after-drop.png).
- **Evidence:** A 1.280 px la pastilla fa aproximadament 86 px. Descomptant vores, marges interiors i el sagnat de 14 px queden uns 58 px. A la captura, «Vençuda» ocupa uns 51 px i «11:00» uns 29 px, en pastilles diferents. Si es planifica la de dilluns, el mateix `inline-flex` ha de contenir tots dos textos i 6 px de separació, uns 86 px. El contenidor exterior salta de línia, però `.plan-due-meta` no admet aquest salt entre fills. A l’amplada mínima de graella de 720 px la columna només fa 96 px.
- **Why it matters:** Una tasca endarrerida que ja té un bloc deixa la marca fora de la vora, encara més si porta el dia. La combinació es dedueix de les dimensions i cap captura mostra tots dos textos dins la mateixa pastilla.
- **Fix:** Permetre que els dos indicadors passin a línies pròpies, reduir el sagnat quan calgui i reservar prou amplada per a «Vençuda». Verificar la caixa de cada text amb una tasca vençuda planificada un altre dia a 1.024 i 1.280 px.

## F11 — La còpia tàctil perd la posició en entrar a la graella

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:112–117](../../../../../app/composables/useDueDrag.ts#L112-L117), [app/composables/useDueDrag.ts:129–131](../../../../../app/composables/useDueDrag.ts#L129-L131), [app/pages/planning.vue:717–718](../../../../../app/pages/planning.vue#L717-L718), [app/assets/css/main.css:587–588](../../../../../app/assets/css/main.css#L587-L588).
- **Evidence:** `place()` afegeix `touch` directament a `classList`. Quan `aim()` canvia el dia de nul a vàlid, Vue treu `opacity-60` actualitzant `className` a partir del `:class` de la plantilla, que no inclou `touch`. Aquesta actualització arriba després de `place()`. Si el dit queda quiet en entrar, la còpia conserva el desplaçament de ratolí fins al moviment següent. El `watch(ghost, place)` observa la referència, que continua sent la mateixa.
- **Why it matters:** La còpia pot saltar de damunt del dit a sota just quan apareix l’interval. Les captures de ratolí i la prova que només compta blocs no comproven aquesta transició.
- **Fix:** Fer que Vue sigui l’únic responsable de les classes de la còpia. Exposar el tipus de punter a l’estat i vincular-hi `touch` amb `:class`. Mantenir la posició en píxels a `place()`.

## F12 — L’avís del mòbil cobreix la navegació i el bloc enfocat

- **Severity:** P2 should fix
- **Where:** [mòbil clar](../shots/mobile-light-3-after-drop.png) i [mòbil fosc](../shots/mobile-dark-3-after-drop.png) després de deixar anar, [app/components/ToastStack.vue:35–43](../../../../../app/components/ToastStack.vue#L35-L43), [app/composables/useToasts.ts:24–28](../../../../../app/composables/useToasts.ts#L24-L28), [app/layouts/default.vue:235](../../../../../app/layouts/default.vue#L235).
- **Evidence:** A 375 × 812 l’avís va aproximadament de y=690 a y=796, per damunt de la barra que comença a y=748. En fosc el bloc que s’acaba de crear a les 13:00 comença cap a y=675. En queden uns 15 px visibles. La pila va a dalt només si hi ha un diàleg. L’avís d’ocupació dura 4 s.
- **Why it matters:** En crear el bloc, es perden de vista l’interval, el projecte i la vora per ajustar la durada. En tots dos temes queden cobertes les cinc destinacions de la barra.
- **Fix:** En pantalles estretes, situar la confirmació de planificació a la banda oposada al bloc i fora de les barres fixes. Conservar la posició superior dins el diàleg, on les accions ja queden lliures.

## F13 — Les proves passen sense comprovar el dia ni la primera hora lliure

- **Severity:** P2 should fix
- **Where:** [e2e/planning-create.spec.ts:279–282](../../../../../e2e/planning-create.spec.ts#L279-L282), [e2e/planning-create.spec.ts:348–356](../../../../../e2e/planning-create.spec.ts#L348-L356), [e2e/planning-create.spec.ts:361–394](../../../../../e2e/planning-create.spec.ts#L361-L394), [e2e/planning-create.spec.ts:396–411](../../../../../e2e/planning-create.spec.ts#L396-L411), [e2e/a11y.spec.ts:49–53](../../../../../e2e/a11y.spec.ts#L49-L53), [docs/verification.md:10–13](../../../../../docs/verification.md#L10-L13).
- **Evidence:** La prova d’un altre dia comprova només que la marca acabi en una hora, i només quan `other > due`. Una marca sense dia passa. El diumenge no hi ha comprovació i, si la prova d’escriptori ja ha desat dissabte, la següent de mòbil descarta aquesta marca perquè espera només una hora. La prova de «Planifica» admet qualsevol quart, el sobreescriu i confirma amb `.click()`. La de la vora exclou el mòbil i només exigeix 30 px de moviment. La vista `planning-dialog` d’axe obre «Nou bloc» de la capçalera, un altre diàleg.
- **Why it matters:** El resultat verd no acredita el prefix de dia que afirma la verificació, ni que el botó proposi el primer forat, ni el recorregut complet amb teclat. La dependència de blocs acumulats introdueix un cas diferent els diumenges.
- **Fix:** Fer servir una tasca aïllada, un rellotge fix i ocupació coneguda. Comprovar data, persona i hora exactes del bloc retornat, prefix i text accessible. Confirmar amb el teclat, incloure el diàleg real a axe i comprovar al mòbil el darrer quart i el rebuig sobre la barra.

## F14 — Un inici de jornada vàlid pot produir «24:00»

- **Severity:** P3 nit
- **Where:** [server/contracts/routes.ts:235](../../../../../server/contracts/routes.ts#L235), [app/pages/settings.vue:419](../../../../../app/pages/settings.vue#L419), [app/utils/planning-grid.ts:111–117](../../../../../app/utils/planning-grid.ts#L111-L117), [shared/utils/tz.ts:95](../../../../../shared/utils/tz.ts#L95), [app/components/PlanTaskDialog.vue:63](../../../../../app/components/PlanTaskDialog.vue#L63).
- **Evidence:** La configuració admet les 23:50. `Math.ceil(1430 / 15) * 15` dona 1.440. La branca `from + 60 > 1440` retorna aquest mateix `start` i `hhmm` produeix `24:00`. El camp obligatori `type="time"` no admet aquest valor.
- **Why it matters:** Amb inicis de jornada entre les 23:46 i les 23:59, «Planifica» deixa el camp buit. La prova actual de les 23:50 cobreix l’hora actual amb inici de jornada a les 09:00.
- **Fix:** Limitar l’arrodoniment de la jornada a l’últim quart representable i provar una jornada a les 23:50, tant per a avui com per a un altre dia.

## F15 — Cada alta pel diàleg torna a demanar dues vegades el calendari

- **Severity:** P3 nit
- **Where:** [app/components/PlanTaskDialog.vue:40–42](../../../../../app/components/PlanTaskDialog.vue#L40-L42), [app/pages/planning.vue:14–26](../../../../../app/pages/planning.vue#L14-L26), [app/pages/planning.vue:365–371](../../../../../app/pages/planning.vue#L365-L371), [app/pages/planning.vue:453–454](../../../../../app/pages/planning.vue#L453-L454), [app/composables/usePalette.ts:21–24](../../../../../app/composables/usePalette.ts#L21-L24).
- **Evidence:** El diàleg espera `refreshNuxtData()` sense claus, que ja recarrega les consultes actives de la pàgina. Després publica `saved` i l’observador torna a executar els cinc GET amb `refresh()`. L’estat compartit tampoc distingeix una obertura de «Vencen» d’una de la paleta.
- **Why it matters:** El focus espera dues rondes successives de xarxa i els botons queden desactivats més estona. Qualsevol alta del diàleg compartit pot activar aquest comportament mentre la pàgina és oberta.
- **Fix:** Separar l’enfocament de la recàrrega. Reutilitzar la recàrrega del diàleg quan la setmana coincideixi i vincular el retorn a l’obertura que ha demanat focus. Conservar una sola recàrrega explícita per a l’arrossegament.

## Judgement 01 fixes

Estat de cada punt confirmat al [judici 01](../../01-code-ui-ux/verdict.md). Quan hi ha dos resultats diferents, separo els recorreguts.

| Punt anterior | Estat | Comprovació |
|---|---|---|
| P1 · Nom de la tasca i «Vençuda» | fixed | A 1.280 px «Revisar l’entrega» es llegeix en dues línies i «Vençuda» té línia pròpia. F10 tracta la combinació amb hora. |
| P1 · Barra del mòbil i vora inferior | fixed | `elementFromPoint` rebutja la barra i `visibleHours` detecta la vora visible. Queda el límit de recorregut de F4. |
| P1 · Pastilles anteriors en canviar persona o setmana | fixed | `calendarReady` bloqueja el gest i el botó durant les tres lectures. El canvi cancel·la el gest i invalida la resposta per a una altra persona o setmana. F1 és una altra llista. |
| P1 · Consultar avui des d’una altra setmana | fixed | `takenOn` demana els dos intervals del dia i de la persona correctes. Si falla la lectura, queda F6. |
| P2 · Tres avisos i accions tapades al diàleg | fixed | Un sol avís amb les dues advertències i, al diàleg, a dalt en les quatre captures. F12 passa amb el diàleg tancat. |
| P2 · Hora exacta tapada per la còpia | fixed | Es llegeix l’interval a la còpia i al traç discontinu de les quatre captures. F11 afecta la posició tàctil. |
| P2 · Velocitat i accés a les 09:00 | fixed | 40 px, 250 ms, espera fins a entrar a la zona interior i velocitat segons el temps transcorregut. |
| P2 · Hora antiga després de desplaçar les hores | fixed | `aim` escolta el desplaçament de les hores i recalcula en deixar anar. |
| P2 · Segon dit | not fixed | Es filtra l’identificador per al venciment actiu. Queda oberta l’espera inicial i es pot canviar de dia (F8). |
| P2 · Esc, pèrdua de focus i clic següent | fixed | Esc atura la còpia i el rellotge d’animació, `blur` i el desmuntatge retiren els escoltadors. El bloqueig de clic es limita a l’enllaç. |
| P2 · Pèrdua de captura | not fixed | Durant l’arrossegament actiu es neteja. Abans del llindar, F9. |
| P2 · Resposta lenta i canvi de dia | not fixed | La protecció només cobreix la recàrrega posterior al POST (F3). |
| P2 · Quarts, ocupació, cap forat i les 23:50 | fixed | Els casos anteriors passen a les proves unitàries. F14 afecta la configuració de jornada. |
| P2 · Hora real la nit del canvi d’hora | not fixed | Corregida en arrossegar. El diàleg encara confirma l’hora introduïda (F7). |
| P2 · Hora al `title` | fixed | `dueTitle` inclou la frase llarga i la marca també té text per al lector de pantalla. |
| P2 · «Un altre teu» | fixed | `createdOverlap` diu «Se solapa amb un altre bloc». |
| P2 · Focus després de «Planifica» | not fixed | Funciona dins la setmana mostrada. El cas de la setmana passada falla (F5). |
| P2 · Falsos positius | not fixed | Ara es comprova `scrollY`, es rellegeix el venciment i es comprova el focus. Encara falten les assercions de F13. |
| P3 · Dia en minúscula | fixed | `formatLongDay(...).toLowerCase()` i «dimarts» a les captures. |
| P3 · Text del diàleg | fixed | «Planificar no canvia el venciment ni les hores registrades». |
| P3 · Còpia vençuda | fixed | `dueLate` aplica l’estil i afegeix «Vençuda» en text. |
| P3 · Ajuda tàctil | fixed | `dueDragHint` explica la pulsació llarga. Al mòbil l’ajuda queda plegada després de la graella. |
| P3 · Segon arrossegament mentre es desa | fixed | `state.saving` impedeix un altre arrossegament. El botó queda fora d’aquest bloqueig (F8). |
| P3 · Comentaris i paràmetre sobrer | fixed | `columnAt` rep quatre arguments i el gest està separat a `useDueDrag`. |
| P3 · Registre d’errors | not fixed | El POST directe registra el codi. La lectura de disponibilitat i el diàleg encara ometen el registre (F6, F7). |

## Scores

He puntuat els quatre estats de cada conjunt. Les 11:00 que es mantenen després de crear un bloc a les 13:00 són correctes. La marca correspon al primer bloc de la setmana.

| Conjunt | Nota | Què funciona i què falta per arribar a 9 |
|---|---|---|
| [Escriptori clar](../shots/desktop-light-2-dragging.png) | **8/10** | Bona separació entre el triangle, la marca i el bloc. L’ombra curta distingeix la còpia del traç discontinu. Cal encabir alhora «Vençuda» i l’hora, i desplaçar la còpia perquè deixi llegir el títol de l’esborrany. |
| [Escriptori fosc](../shots/desktop-dark-3-after-drop.png) | **8/10** | Es distingeixen el ratllat d’ocupació, el bloc i l’avís únic. A les 13:00 el bloc nou oculta l’anterior. Per arribar a 9, deixar visible una vora de l’altre bloc i reforçar la silueta de l’esborrany sobre els blocs foscos. |
| [Mòbil clar](../shots/mobile-light-4-planifica-dialog.png) | **7,5/10** | Nom i hora es llegeixen d’una ullada. El diàleg conserva el focus visible i les accions lliures. Cal treure l’avís de sobre les pestanyes i donar més presència al calendari de 14 px, únic senyal del botó en repòs. |
| [Mòbil fosc](../shots/mobile-dark-3-after-drop.png) | **7/10** | L’hora destacada i el ratllat es distingeixen bé. Aquí l’avís tapa també el bloc que acaba de rebre el focus. Cal deixar visibles el bloc i la barra i fer més fàcil descobrir la pulsació llarga al costat de «Vencen». |
