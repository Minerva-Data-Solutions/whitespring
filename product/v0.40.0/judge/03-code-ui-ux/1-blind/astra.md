# Judici 03 · Astra · primera ronda a cegues

**1 P1, 9 P2 i 3 P3.** En vista de setmana, el calendari pot enviar dijous quan la persona deixa anar la tasca sobre dimarts. La causa és que la graella i el gest canvien a un sol dia a amplades diferents.

He revisat `158fa6a` contra `main`, l’[especificació](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md), els dos veredictes i les 16 captures. Han passat les 9 proves de [geometria](/Users/polo/Documents/MinervaDS/minerva/whitespring/tests/planning-grid.test.ts) amb `bunx vitest run tests/planning-grid.test.ts`. He mesurat còpies estàtiques en memòria amb Chromium, el CSS ja compilat i DM Sans del projecte. Les peticions, les curses i els gestos s’han revisat llegint el codi. No he executat l’aplicació, la compilació ni la suite de punta a punta.

## F1 — Deixar anar al centre de dimarts pot planificar dijous

- **Severity:** P1 must fix
- **Where:** [app/assets/css/main.css:551–552](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:551), [app/pages/planning.vue:247](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:247), [app/pages/planning.vue:623–624](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:623), [app/composables/useDueDrag.ts:132–135](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:132), [app/pages/planning.vue:407–416](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:407).
- **Evidence:** En vista de setmana, `max-md:hidden` i `md:grid-cols-7` canvien a `48rem`. La variable `--plan-cols` que llegeix `gridCols()` canvia a `767px`. En una còpia estàtica a 800 px amb la mida de lletra per defecte de Chromium a 18 px (`Page.setFontSizes`, `standard`), només hi ha una columna de 672 px. Al centre, `x = 427`, `elementFromPoint` troba dimarts 15 de desembre de 2026. Les variables valen 7 i 0. `columnAt(336, 672, 7, 0)` dona 3, dijous 17. `dropDue` usa `days[3]` per al POST. A 740 px i lletra de 14 px passa a l’inrevés. Hi ha set columnes i el centre de dijous es calcula com a dimarts.
- **Why it matters:** Una franja vàlida crea directament el bloc en un altre dia. En el primer cas l’esborrany de dijous queda ocult per `max-md:hidden` i la còpia només indica l’hora.
- **Fix:** Fer servir `@media (width < 48rem)` per a `--plan-cols` i `--plan-first`, amb el mateix llindar que la graella. Amb aquest únic canvi a la còpia coincideixen columna i càlcul en tots dos casos i a 375, 767, 768, 800, 1024 i 1280 px amb lletra de 16 px. Afegir una prova que compari la data visible sota el punt amb la data enviada.

## F2 — Una resposta de «Planifica» pot tornar a un dia que ja hem deixat

- **Severity:** P2 should fix
- **Where:** [app/components/PlanTaskDialog.vue:41–43](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:41), [app/composables/usePalette.ts:22–25](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/usePalette.ts:22), [app/pages/planning.vue:366–376](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:366), [app/pages/planning.vue:465](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:465).
- **Evidence:** El diàleg es tanca abans de `await refreshNuxtData()`. En acabar només publica `{ id, date }`. El receptor passa `viewNow()` a `showCreated(..., true)`, que ho compara immediatament amb `viewNow()`. Si al mòbil deso dimarts i trio dimecres mentre es recarreguen els blocs, la comparació troba dues vistes idèntiques i `focusOn(date)` torna a dimarts. En arrossegar, `dropDue` guarda la vista abans del POST.
- **Why it matters:** La resposta tardana desfà la navegació i roba el focus. També es canvia de dia abans de comprovar si el bloc pertany al calendari visible quan es tria una altra persona al formulari.
- **Fix:** Lligar el resultat a l’obertura del diàleg que va fer la pàgina. Conservar la vista original i, abans de `focusOn`, comprovar que encara coincideix i que l’`id` existeix als blocs recarregats. Provar-ho endarrerint la recàrrega i canviant de dia dins la mateixa setmana.

## F3 — El diàleg compartit ofereix un agent com a propietari del bloc

- **Severity:** P2 should fix
- **Where:** [app/components/PlanTaskDialog.vue:24](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:24), [app/components/PlanTaskDialog.vue:55–61](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:55), [app/components/PlanButton.vue:9](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanButton.vue:9), [app/composables/useTaskKeys.ts:149](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useTaskKeys.ts:149), [server/services/users.ts:17–26](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/users.ts:17), [server/services/planning.ts:65–68](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/planning.ts:65), [server/services/access/actor.ts:138–141](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/access/actor.ts:138).
- **Evidence:** A Tasques i a la fitxa es passa `assigneeId` sense `userName`. Un agent pot tenir tasques assignades i queda fora de la llista de persones de `GET /users`. Abans el diàleg només preseleccionava un responsable present a la llista. Ara conserva qualsevol identificador i, si falta a la llista, el converteix en opció amb el text `target.userName || form.userId`.
- **Why it matters:** Fins i tot amb la llista carregada es veu un identificador com a persona escollida. Desar sense canviar-lo acaba en `400 invalid_user` perquè el servidor exigeix `personOnly`. És una regressió fora de Planificació introduïda en corregir l’espera de la llista.
- **Fix:** Distingir la persona explícita del calendari del responsable suggerit per una tasca. Conservar la primera amb el nom que ja ve de Planificació. Per al suggeriment, recuperar la comprovació que figura entre les persones. Cobrir tant una persona amb llista pendent com una tasca assignada a un agent.

## F4 — Torna a ser possible dibuixar o moure un bloc mentre es desa el venciment

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:96–108](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:96), [app/composables/useDueDrag.ts:182–188](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:182), [app/pages/planning.vue:118–125](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:118), [app/pages/planning.vue:249–257](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:249).
- **Evidence:** En deixar anar, `saving` passa a cert i `end()` posa `pressed` a fals abans d’esperar el POST. El canvi de `dueState.task` a `dueState.pressed` en els dos inicis de gest de la graella protegeix els 350 ms de premuda, però allibera la graella mentre encara hi ha l’esborrany. Només l’inici d’un altre arrossegament de venciment comprova `saving`.
- **Why it matters:** Amb un POST lent es pot fer clic en una franja, obrir «Nou bloc» i començar a escriure. Quan arriba el primer bloc, `showCreated` li dona el focus i interromp l’entrada. L’[especificació:52–53](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:52) exclou un segon gest durant el desament.
- **Fix:** Fer que els dos inicis de gest comprovin `dueState.pressed || dueState.saving`. Provar que una franja buida i un bloc existent ignoren el segon gest fins que acabi el primer.

## F5 — L’esborrany pendent viatja al calendari d’una altra persona o setmana

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:91–98](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:91), [app/composables/useDueDrag.ts:185–188](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:185), [app/pages/planning.vue:402](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:402), [app/pages/planning.vue:680–683](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:680).
- **Evidence:** Després de deixar anar dimarts a les 11.00, canviar de setmana o de persona crida `cancel()`. Amb `saving` actiu, `stop()` conserva `task` i `day`. La plantilla només comprova la tasca i l’índex de columna, sense data ni persona. La vista nova dibuixa el mateix títol a la mateixa posició fins que acabi la petició i la recàrrega.
- **Why it matters:** El calendari nou mostra una reserva provisional que pertany al calendari anterior. El POST sí que conserva el destinatari correcte.
- **Fix:** Separar la retirada de l’esborrany en abandonar la vista de la fi de la premuda en deixar anar. En canviar de context, netejar `task` i `day` encara que `saving` continuï fins a la resposta.

## F6 — Si comença una recàrrega durant la premuda, el primer moviment pot llançar una excepció

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:81–85](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:81), [app/composables/useDueDrag.ts:107–108](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:107), [app/composables/useDueDrag.ts:142–155](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:142), [app/pages/planning.vue:396–398](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:396), [app/pages/planning.vue:467–485](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:467).
- **Evidence:** Es pot deixar anar un bloc existent i prémer un venciment mentre el PATCH encara és en curs. Si la resposta inicia `refresh()` abans del primer moviment de ratolí de més de 4 px, `canStart()` ja és fals. `begin()` crida `end()`, que posa `press = null`. En tornar, `onMove` executa `Object.assign(press, …)` sense tornar-ho a comprovar.
- **Why it matters:** La cancel·lació prevista per dades en trànsit es converteix en un `TypeError` sense gestionar en un esdeveniment de finestra.
- **Fix:** Fer que `begin()` indiqui si ha arrencat o sortir de `onMove` si ja no hi ha `press` després de cridar-lo. Cobrir el pas de preparat a pendent entre `pointerdown` i el primer moviment.

## F7 — Perdre la captura del punter ja no cancel·la el gest

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:69–79](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:69), [app/composables/useDueDrag.ts:100–108](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:100), [app/composables/useDueDrag.ts:174–192](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:174), [app/pages/planning.vue:600](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:600), [app/pages/planning.vue:672](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:672), [especificació:39–45](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:39).
- **Evidence:** `158fa6a` treu `onLost` i `@lostpointercapture`. Els nous escoltadors de finestra tracten `pointercancel` i `blur`, però no `lostpointercapture`. Si la pastilla desapareix a mig gest i es perd la captura, un `pointerup` del mateix punter sobre una franja encara executa `drop`. Si arriba al tirador de mida, `@pointerup.stop` impedeix que arribi a l’escoltador de finestra en fase de propagació ascendent.
- **Why it matters:** Una pèrdua de captura que hauria de cancel·lar pot acabar en una alta o deixar el gest actiu sense rebre el final. En el camí normal, `end()` sí que retira els escoltadors i atura l’animació.
- **Fix:** Escoltar també la pèrdua de captura a la finestra, filtrar pel punter i comprovar que la pastilla realment ha perdut la captura. Ignorar la transferència inicial d’un fill a la pastilla en tàctil. Escoltar els finals en fase de captura i retirar-los amb la mateixa opció a `end()`.

## F8 — Al mòbil l’avís encara pot tapar completament el bloc nou

- **Severity:** P2 should fix
- **Where:** [Mòbil fosc, després de deixar anar](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/03-code-ui-ux/shots/mobile-dark-3-after-drop.png), [mòbil clar, mateix estat](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/03-code-ui-ux/shots/mobile-light-3-after-drop.png), [app/components/ToastStack.vue:35–42](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/ToastStack.vue:35), [app/pages/planning.vue:371–376](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:371).
- **Evidence:** A 375 × 812, l’avís ocupa aproximadament `y = 642–748`, just sobre les pestanyes. En fosc, les 09.00 són a `y = 434`. El bloc de 13.00 a 14.00 ocupa `y = 674–732`, tot dins l’avís. En clar, la part inferior del bloc de les 11.00 també hi queda sota. El codi només crida `focus()` i l’avís dura 4 s per defecte.
- **Why it matters:** Després de l’alta amb solapament queden ocults el focus, l’hora i el tirador per allargar el bloc. La persona veu l’avís i la barra, però no pot revisar immediatament el resultat.
- **Fix:** Després de recarregar, si el bloc intersecta l’avís o la barra, centrar-lo a la zona visible abans de donar-li el focus amb `preventScroll`. Mantenir el desplaçament actual quan el bloc ja es veu.

## F9 — Un sol avís encara pot interceptar «Planifica» dins el diàleg

- **Severity:** P2 should fix
- **Where:** [Mòbil clar, diàleg](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/03-code-ui-ux/shots/mobile-light-4-planifica-dialog.png), [app/components/ToastStack.vue:35–42](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/ToastStack.vue:35), [app/components/PlanTaskDialog.vue:51–74](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:51), [server/utils/schemas.ts:77–79](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/utils/schemas.ts:77).
- **Evidence:** He repetit la disposició de la captura en una còpia estàtica amb un sol avís de solapament i ocupació. A 375 × 812 amb «Revisar l’entrega» hi ha marge. A 375 × 667 el botó ocupa `y = 528–564` i l’avís comença a 545. També passa a 375 × 812 amb el títol «Revisar i enviar a tots els equips la proposta actualitzada de planificació del primer trimestre» al bloc i al diàleg. El botó ocupa `y = 639–675` i l’avís comença a 650. En tots dos casos `elementFromPoint` al centre del botó retorna l’avís.
- **Why it matters:** Si s’obre «Planifica» tot seguit, la primera pulsació al centre del botó no desa. El títol llarg té 96 caràcters dels 300 admesos.
- **Fix:** Dins el diàleg de planificació, reservar espai a l’avís o integrar-lo en el flux quan envaeix les accions. Mantenir lliure la capçalera de la fitxa de tasca.

## F10 — La còpia perd l’interval als extrems de la pantalla

- **Severity:** P2 should fix
- **Where:** [app/composables/useDueDrag.ts:137–140](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:137), [app/assets/css/main.css:592–593](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:592), [app/pages/planning.vue:727–730](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:727).
- **Evidence:** `place()` fixa `left/top` al punter i el CSS sempre desplaça la còpia 14 px a la dreta i avall, o la centra sobre el dit. Amb «Revisar l’entrega» en una còpia estàtica de 1280 px, a `x = 1225` encara som a diumenge, que acaba a 1239. El text de l’interval comença a 1260 i la primera línia arriba a 1300. A 375 px, amb la classe `touch`, una vençuda a `x = 77` té l’interval a partir de `x = −30`.
- **Why it matters:** A l’última columna o prop del marge de les hores es perden dígits de l’hora a la còpia. A la vora inferior també pot sortir sencera de la pantalla.
- **Fix:** Mesurar la còpia quan en canviï el contingut, reservar l’amplada de l’interval en una sola línia i limitar la posició a la finestra. Si no hi cap al costat del ratolí, posar-la a l’altre costat. Amb el dit, mantenir-la a sobre ajustant-ne la posició horitzontal.

## F11 — L’avís del diàleg omet la tasca i la persona

- **Severity:** P3 nit
- **Where:** [app/components/PlanTaskDialog.vue:34–40](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:34), [app/composables/useBlockCreatedToast.ts:8–11](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useBlockCreatedToast.ts:8), [i18n/locales/ca.json:923–924](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:923), [i18n/locales/ca.json:943](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:943), [especificació:46–50](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:46).
- **Evidence:** El diàleg passa `planning.plannedAt` al composable, que només afegeix els conflictes. La frase només conté data i hora. Arrossegar fa servir `dueDropped` o `dueDroppedFor`. La resposta ja conté `userId`, `userName`, `taskTitle` i `startsAt` segons [server/contracts/responses.ts:857–864](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/contracts/responses.ts:857).
- **Why it matters:** Si es planifica per a una companya fora de la setmana visible, l’única confirmació no permet verificar ni a qui s’ha reservat l’hora ni per a quina tasca.
- **Fix:** Compartir la construcció del missatge a partir del resultat desat, també el tipus de resposta que ara es repeteix. Reutilitzar els textos del venciment per al botó i respectar els camps que el servidor pugui retornar ocults.

## F12 — La prova del dia ja és exacta, però no exercita el desbordament original

- **Severity:** P3 nit
- **Where:** [e2e/seed.ts:84–87](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/seed.ts:84), [e2e/planning-create.spec.ts:366–403](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/planning-create.spec.ts:366), [playwright.config.ts:90–91](/Users/polo/Documents/MinervaDS/minerva/whitespring/playwright.config.ts:90).
- **Evidence:** «Preparar la retrospectiva» venç avui. La prova valida bé el dia i l’hora del bloc, però al contenidor mesurat no hi ha `Vençuda`. La prova de setmana només corre a 1280 px. El cas que va motivar el P1 anterior era la combinació de les dues etiquetes.
- **Why it matters:** Si es torna a treure `flex-wrap` de la marca, l’hora sola encara cap a 1280 px. La prova pot mantenir-se verda i deixar passar el mateix desbordament.
- **Fix:** Conservar la prova del dia i afegir el cas d’una vençuda planificada un altre dia amb data controlada. Comprovar ambdues etiquetes a 1024 i 1280 px i la posició del botó a 1024 px.

## F13 — Falten diagnòstics segurs en els errors del diàleg i de la lectura

- **Severity:** P3 nit
- **Where:** [app/components/PlanTaskDialog.vue:45](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:45), [app/pages/planning.vue:458](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:458), [app/pages/planning.vue:423–425](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:423), [app/composables/useToasts.ts:35–42](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useToasts.ts:35).
- **Evidence:** En fallar el POST del diàleg, `toasts.error(e)` tradueix l’error però no el registra. `takenOn(date).catch(() => [])` tampoc registra el codi. El POST d’arrossegar sí que registra només `errorCode(e)`, com demanen les regles locals.
- **Why it matters:** Un error de permisos o de xarxa deixa traces diferents segons com s’hagi iniciat la mateixa acció.
- **Fix:** Registrar l’operació i només el codi abans del tractament actual, sense copiar la petició, la tasca ni dades personals. Conservar el comportament acordat quan falla la lectura de disponibilitat.

## Judgement 02 fixes

Contrast amb els 15 punts confirmats del [veredicte 02](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/02-code-ui-ux/verdict.md). Les mesures de pastilla inclouen «Vençuda dt. 16:00», menú obert i lletra de 16 px.

| Punt | Estat | Comprovació |
|---|---|---|
| Marca fora de la pastilla | **Corregit** | Les dues etiquetes queden dins dels quatre costats a 1024, 1100, 1180, 1205, 1280 i 1440 px. |
| Nom massa curt entre 1024 i 1100 px | **Corregit** | A 1024 px el botó baixa, el nom té 55 px i dues línies. A 1100 en té 61. El botó mesura 27 × 27 px. |
| Avís sobre les pestanyes i el bloc | **No corregit** | Les pestanyes queden lliures. El bloc de les 13.00 queda completament tapat a la captura fosca, F8. |
| Avís a la capçalera de la fitxa | **Corregit** | Torna a baix dins el diàleg. Hi ha una regressió diferent a les accions inferiors, F9. |
| Focus quan el bloc és d’una altra setmana | **Corregit** | `aria-disabled` manté el botó enfocable i `days.includes(date)` atura el canvi de dia fora de la setmana. |
| Vista i nom després d’un POST lent | **Corregit en arrossegar** | `dropDue` fixa tots dos abans de la petició. El camí del diàleg continua sense preservar la vista, F2. |
| Segon dit durant els 350 ms | **Corregit** | `pressed` s’activa abans del temporitzador i els dos inicis de gest el consulten. El bloqueig durant el desament ha retrocedit, F4. |
| Pastilla que desapareix durant el gest | **Regressió** | Els finals ordinaris arriben a la finestra, però s’ha perdut la cancel·lació per pèrdua de captura i hi ha un final que no hi arriba, F7. |
| Còpia tàctil sobre el dit | **Corregit** | `state.touch` és reactiu i activa la transformació vertical. Les captures de mòbil són amb ratolí. La posició lateral té el límit de F10. |
| Prova que la marca diu el dia | **Corregit** | Tasca sense blocs i comparació exacta del dia i les 20.45. La cobertura de la vençuda és un cas diferent, F12. |
| Hora anunciada pel diàleg | **Corregit** | L’avís i la data del resultat provenen de `res.startsAt`. |
| Persona amb la llista pendent | **Corregit** | El calendari passa identificador i nom. La regressió amb responsables que són agents es descriu a F3. |
| Dues pulsacions desordenades | **Corregit** | `planAsked` descarta respostes anteriors i `planTarget` protegeix el diàleg de planificació obert. |
| Inici de jornada a les 24.00 | **Corregit** | Màxim 23.45. La prova amb inici a les 23.50 ha passat. |
| Doble recàrrega, estil del gest i coma | **Corregit** | Una recàrrega del diàleg, `reloaded = true` al receptor, `type Press`, `edgeDepth`, `slot` i coma a `dueBlockOn`. |

## Scores

| Conjunt de quatre captures | Nota | Què es veu i què falta per al 9 |
|---|---:|---|
| Escriptori clar | **8,5/10** | El triangle, «Vençuda» i la marca de les 11.00 es distingeixen bé. Botó alineat, esborrany discontinu i còpia amb ombra curta. Per al 9, mantenir l’interval complet fins a diumenge i donar més context que «Preparar la…» quan el títol distintiu és l’últim mot. |
| Escriptori fosc | **8,5/10** | S’entenen l’ocupació ratllada, el bloc nou i els dos conflictes en un sol avís. L’hora de la pastilla continua a les 11.00 perquè és el primer bloc. Per al 9, protegir l’interval als marges i distingir millor el contorn discontinu de l’esborrany sobre les ratlles fosques. |
| Mòbil clar | **8/10** | Noms sencers, marca a la dreta i formulari amb focus clar. Per al 9, deixar lliure el tirador del bloc i mantenir les accions del diàleg accessibles amb menys alçada. |
| Mòbil fosc | **7,5/10** | El dia actiu i l’hora planificada es llegeixen bé. La còpia de ratolí toca la barra i després l’avís oculta tot el bloc nou. Per al 9, fer visible el bloc amb el focus i conservar la còpia dins la pantalla. |
