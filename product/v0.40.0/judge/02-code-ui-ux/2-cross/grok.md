# Grok · judici 02 · ronda 2

Cap P0. Un P1 nou (la marca surt de la pastilla) i els P2 de gest, avís i diàleg que els tres hem vist per camins diferents. Retiro el «fixed» que vaig donar a la resposta lenta: la foto es pren després del POST. La resta dels meus punts de la ronda 1 s'aguanten.

Geometria que he tornat a mesurar (barra `lg:w-64`, `main` amb `lg:px-10`, graella `3rem` + 7, `md:min-w-[720px]` quan el forat és més estret). Amplades de DM Sans 700 a 12 px: «Vençuda» 51,9 px, «10:00» 32,8 px, «dt. 11:00» 47,6 px, «Revisar» 42,6 px.

| Finestra, barra oberta | Columna | Caixa interior de la pastilla | Línia del nom |
|---|---:|---:|---:|
| 1024 (la graella fa 720) | 96 | 42 | 28 |
| 1180 | 114 | 60 | 46 |
| 1280 (les captures) | 128 | 74 | 60 |

A 1024 i 1280, «Vençuda» sola i «Vençuda» + «10:00» cauen on diu l'Opus (16 px i 55 px; 0 i 23 px fora de la vora). El dia curt no parteix la línia: `.plan-due-meta` és `inline-flex` sense `flex-wrap`, així que «Vençuda dt. 11:00» és una sola línia, ~38 px fora a 1280 i ~70 px a 1024.

---

## Opus

### F1 — La marca surt de la pastilla — **Agree**, P1

El CSS ho fa. A [main.css:576](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:576) `.plan-due-meta` és `flex: none` (`flex-shrink: 0`) i `inline-flex`. La consulta estreta ([main.css:581](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:581)) només posa `flex-basis: 100%` i `padding-left: 0.875rem`. El `min-width: auto` queda el de la línia. La pastilla no retalla ([main.css:568](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:568)).

La consulta és activa a tot el rang de la spec (el `ul` fa 83–115 px, el llindar és 12 rem). A 1280, «Vençuda» + «10:00» mesura 105 px contra 74 d'interior: 23 px fora de la vora, damunt de «Planifica» (24 px) i el `gap`. A 1024, 55 px fora: passa el botó i entra al dia següent. Amb el dia curt, més. «Vençuda» sola hi cap a 1280 (66 < 74) i a la captura [desktop-light-1-rest.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/02-code-ui-ux/shots/desktop-light-1-rest.png) es veu dins; no hi cap a 1024 (16 px fora).

El que no és cert del quadre: a 1280 «dt.» i «11:00» no es parteixen sols. Es parteixen quan s'hi posa `flex-wrap`.

És l'estat de després d'arrossegar una vençuda a avui, a les amplades que la spec anomena. El botó de la mateixa pastilla queda sota el text. P1.

El `flex-wrap: wrap` a la meta, dins la consulta, és la meitat del remei. A 1024, «Vençuda» sola (66 px) encara passa dels 42 d'interior: cal també l'amplada del botó (el seu F2). Una pastilla vençuda amb bloc, a 1024 i a 1280, que comprovi que la meta acaba dins la vora.

### F2 — A 1024 el nom són 4 o 5 lletres — **Agree**, P2

28 px de línia a 1024. «Revisar» en fa 43. Amb `-webkit-line-clamp: 2` i `overflow-wrap: anywhere` ([main.css:580](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:580)) queden quatre lletres per línia. A 1280 la línia fa 60 px i la captura llegeix «Revisar / l'entrega». El P1 del judici 01 està tancat a 1280 i obert al cap de baix del rang (1024–1100, o 768–850 amb la barra plegada: la mateixa columna de 96 px).

El contenidor a `6.5rem` que baixa el botó és la mesura bona: el `ul` fa 83 px a 1024 i 115 a 1280, així que a 1280 el botó es queda al costat i el nom no hi perd. Amb el botó a sota, la línia passa a ~54 px i «Revisar» / «l'entrega» hi caben. El cost és una fila de 26 px per sota d'uns 1190 px. S'ha de fer junt amb el `flex-wrap` de F1; cap dels dos sol no tanca els dos forats.

### F3 — L'avís de dalt tapa la capçalera de la fitxa — **Agree**, P2

[ToastStack.vue:37](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/ToastStack.vue:37) posa `toast-top` per a qualsevol `dialog[open]:modal`. DaisyUI el fixa a `top: 1rem; inset-inline: auto 1rem` (`position: fixed`). La fitxa és `showModal()` ([TaskSheet.vue:171](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/TaskSheet.vue:171)) i no porta `modal`. Els botons són a dalt a la dreta ([TaskSheet.vue:622](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/TaskSheet.vue:622)): Inicia, «Planifica», Tanca.

El camí és el que diu: «Planifica» de la fitxa obre [PlanTaskDialog.vue](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue), que sí que és `.modal`; en desar, `announceCreated` i després es tanca; l'observador mou la pila a la fitxa, encara oberta, i `toast-top` la planta sobre aquells botons 4 s ([useToasts.ts:27](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useToasts.ts:27)). `@mouseenter="hold"` allarga l'avís si la mà va cap a Tanca.

El mateix li passa a l'assistent: [AssistantPanel.vue:63](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/AssistantPanel.vue:63) és un `<dialog>` sense `.modal` i el tancar és a dalt a la dreta. Limitar `toast-top` a `host?.classList.contains('modal')` deixa el diàleg de planificar (accions a baix) com ara i torna la fitxa i l'assistent a baix, que és on tenen la capçalera lliure.

### F4 — La prova de la marca passa igual — **Refine**, P2 el dia; la resta és més petita

El forat del dia és real. [planning-create.spec.ts:394](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/planning-create.spec.ts:394) només corre quan `other > due`, i `toHaveText(/\d\d:\d\d$/)` l'omple «07:00» igual que «dt. 20:45». El primer arrossegament del fitxer ja planifica «Revisar l'entrega» avui; el primer bloc de la setmana és aquell, i la marca és l'hora sense dia ([planning.vue:423](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:423)). Un diumenge (`other < due`) no comprova res. [verification.md:10](/Users/polo/Documents/MinervaDS/minerva/whitespring/docs/verification.md:10) diu «la marca diu el dia» i ho marca en verd. Això és el fals positiu, P2. La prova ha d'esperar el text sencer, amb una tasca que encara no tingui bloc avui.

La resta no és el mateix defecte:

- «Planifica» comprova un quart i després l'escriu ([planning-create.spec.ts:348](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/planning-create.spec.ts:348)). La verificació diu «una hora en quarts», que és el que la prova mira. L'hora lliure de debò la cobreix `freeHour` a les unitàries. No és un fals positiu.
- La vora de baix es salta al mòbil ([planning-create.spec.ts:362](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/planning-create.spec.ts:362)). El codi de la barra és el P1 del judici 01 i està fet (`elementFromPoint`). Falta cobertura, P3, no un comportament trencat.
- El comportament 9 (una altra persona) no té e2e. Forat, P3.
- `planning-dialog` d'axe obre «Nou bloc» de la capçalera. El diàleg de «Planifica» és un altre. Forat d'axe, P3.

### F5 — La classe `touch` cau en entrar a les hores — **Agree**, i és P2

[useDueDrag.ts:115](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:115) fa `classList.toggle('touch')`. La plantilla no porta `touch` ([planning.vue:717](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:717)): només `opacity-60` quan `day` és null. Vue reescriu `el.className` sencer quan canvia la classe lligada ([runtime-dom.esm-bundler.js:382](/Users/polo/Documents/MinervaDS/minerva/whitespring/node_modules/@vue/runtime-dom/dist/runtime-dom.esm-bundler.js:382)). `place()` corre dins el `pointermove`, abans del render; el render posterior treu `touch`. El dit quiet després d'entrar es queda amb `translate(14px, 14px)` ([main.css:587](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:587)), sota el dit, just quan surt l'interval. `watch(ghost, place)` mira la ref, que no canvia.

Això desmunta el remei del judici 01 («amb el dit, a sobre del dit») en el moment en què es mira la franja. P2. El remei és el seu: `touch` a l'estat, posat un cop a `begin()`, lligat a la plantilla; `place()` només escriu `left` i `top`.

La còpia que surt per l'esquerra (`translate(-50%)`, fins a 16 rem, hores a ~66 px en un 375) és un segon defecte, P3. Amb el títol de l'e2e (~190 px) només passa a l'esquerra de ~73 px. Escurçar `left` a `[w/2 + 8, innerWidth − w/2 − 8]` va bé, i no és el que fa fallar la classe.

### F6 — Treure la pastilla a mig gest deixa `g` — **Agree**, P3

`onLost` només escolta la pastilla ([planning.vue:589](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:589)). Si l'element desapareix, el `lostpointercapture` que ell va mesurar al document no hi arriba. `g` es queda. Esc només actua amb `state.active` i crida `stop()`, no `end()` ([useDueDrag.ts:184](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:184)): la còpia se'n va, la graella queda lliure (`task` a null), i la pastilla següent troba `g` i es descarta. `blur` sí que crida `end()`. El disparador (una recàrrega que treu la fila a mig gest) és rar. P3.

El remei de escoltar `pointerup`, `pointercancel` i `lostpointercapture` al document, filtrats pel `pointerId`, tanca aquest cas i el de l'Astra F9.

### F7 — `calendarReady` es tanca a cada recàrrega — **Agree**, P3

[asyncData.js:370](/Users/polo/Documents/MinervaDS/minerva/whitespring/node_modules/nuxt/dist/app/composables/asyncData.js:370) posa `status` a `pending` a cada `refresh()`. [planning.vue:391](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:391) exigeix que cap dels tres sigui `pending`. Després d'un moviment, un alta o un reconnect, «Planifica» queda `disabled` una volta, i un `pointerdown` en aquella finestra no arrossega (`canStart`). Chromium, en desactivar el botó amb focus, el passa al `body`. La spec ho demana perquè la llista d'abans no planifiqui per a la persona nova; Nuxt conserva les dades mentre torna a demanar. Bloquejar només quan la càrrega acabada no és la persona o la setmana de la pantalla, i `aria-disabled` amb un retorn d'hora a `planDue`, és el tall just.

### F8 — Al mòbil l'avís tapa el bloc — **Agree**, i el deixo en P2

És el meu F1. A [mobile-dark-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/02-code-ui-ux/shots/mobile-dark-3-after-drop.png) el bloc de les 13:00 amb focus queda sota l'avís; a les dues captures de després de deixar anar, l'avís cau sobre la barra (`z-50` sobre `z-40`, [default.vue:235](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/layouts/default.vue:235)). Quatre segons, cinc destinacions. P2, no P3: la barra no és només el bloc. Per sota de `lg`, l'avís a dalt (com dins el diàleg) o `bottom: calc(4rem + env(safe-area-inset-bottom) + 0.5rem)`, i `scroll-margin-bottom` al bloc que `showCreated` enfoca.

### F9 — L'esborrany opac amaga el bloc de sota — **Refine**, P3

El farcit és opac: `color-mix(… 14%, var(--color-base-100))` ([main.css:667](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:667)). A [desktop-dark-2-dragging.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/02-code-ui-ux/shots/desktop-dark-2-dragging.png) l'esborrany de les 13:00 tapa «Incidències». És la mateixa classe que el dibuix de «Nou bloc». Aclarir-la canvia els dos esborranys. El gest directe crea en deixar anar (CONFIRMAT) i l'avís ja diu el solapament. Si es vol dir abans, una classe només de l'esborrany de venciment, o «· se solapa» a la còpia quan `overlapping()` en troba un. No és un P2.

### F10 — Nits — **Agree** les de comportament; l'estil és P3

- **Estil.** `g`, `d`, `sc` trenquen «full words» de CODE-STYLE; `interface` on la regla diu `type`; el ternari de `depth` i els `return void` / `g!` són reals. Canvien la lectura, no el gest. Un passi de noms, a part del que es toqui per arreglar el gest. P3.
- **`range` ombrejat** a [planning.vue:401](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:401). El `range` de la setmana no es fa servir dins `dropDue`. Reanomenar-lo `slot`. P3, sense efecte.
- **La coma.** [ca.json:926](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:926) és «planificada el {day} a les {time}». `day` ja és «dimecres, 16 de desembre». La spec i `dueDropped` porten la coma abans d'«a les». «planificada el {day}, a les {time}». P3.
- **Dues recàrregues.** El diàleg espera `refreshNuxtData()` ([PlanTaskDialog.vue:41](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:41)) i després `saved` fa un altre `refresh()` dins `showCreated`. El focus espera la segona. El diàleg és compartit (Avui, la paleta): la recàrrega d'allà s'ha de quedar per a les altres pàgines, i `showCreated` pot enfocar sense tornar a demanar si el bloc ja és a les dades. P3.
- **La premuda.** `begin()` no torna a mirar `canStart()`, i `dueState.task` és null fins aleshores. És el meu F4 / el seu forat, i el detallo a l'Astra F8. P2, no una nit.

---

## Astra

### F1 — «Planifica» em desa el bloc d'un company — **Refine**, P3

El mecanisme de dues consultes no és el que passa. `default` i `lazy` es treuen abans de la clau ([fetch.js:67](/Users/polo/Documents/MinervaDS/minerva/whitespring/node_modules/nuxt/dist/app/composables/fetch.js:67) i [fetch.js:77](/Users/polo/Documents/MinervaDS/minerva/whitespring/node_modules/nuxt/dist/app/composables/fetch.js:77)). El `useFetch('/api/v1/users')` de la pàgina i el `useLazyFetch` del diàleg són la mateixa dada. La pàgina l'espera abans de pintar-se. Amb la llista carregada, `users.some(...)` ([PlanTaskDialog.vue:24](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:24)) conserva el `userId` i el selector el mostra. No hi ha una consulta del diàleg que pugui fallar sola.

El que sí que queda: si aquella única llista és buida (la petició ha fallat) i la càrrega d'equip ha anat bé, la taula fa `who = p.userId` ([planning.vue:532](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:532)). `planDue` passa aquest id. El `some` falla, `userId` del formulari queda `''`, el selector s'amaga (`users.length > 1`) i el POST no porta `userId`. El servei tria `actor.userId` ([planning.ts:65](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/planning.ts:65)). El `watch` només mira `target`, així que una llista que arribi després no restaura l'id. És un camí d'error, P3.

El remei curt és el seu, amb la causa corregida: no buidar un `userId` explícit; mostrar el nom que ja té la pàgina; si la llista no el pot resoldre, dir-ho i no desar en silenci cap a mi.

### F2 — Una resposta vella substitueix la tasca i esborra la nota — **Refine**, P2

El forat hi és, i no és un P1. `planDue` ([planning.vue:442](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:442)) només descarta la resposta si han canviat la persona o la setmana. Dues vegades «Planifica» sobre vençudes d'una setmana que no conté avui: les dues demanen avui (`takenOn` surt a la xarxa), el botó no espera aquesta petició, i la que torna més tard crida `plan()`. El `watch` del diàleg torna a omplir el formulari amb `note: ''` ([PlanTaskDialog.vue:24](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:24)). El diàleg és al layout ([default.vue:251](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/layouts/default.vue:251), [usePalette.ts:21](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/usePalette.ts:21)): sortir de la pàgina no atura la funció, i la resposta pot obrir el diàleg a una altra pantalla.

A la setmana en curs `takenOn` no espera xarxa. Cal la setmana aliena, dos clics (o marxar) abans que torni, i no veure que el títol del diàleg ha canviat. P2.

Un número per obertura, acceptar només l'últim, i invalidar-lo en desmuntar, en canviar de dia o de vista, i quan ja hi ha un altre `plan()`. La prova que demana (A torna després de B i es queden la tasca, la persona i la nota de B) és la bona.

### F3 — Una resposta lenta anuncia un altre nom i torna al dia — **Agree**, P2

Retiro el «fixed» de la meva ronda 1. `other` es llegeix abans del POST ([planning.vue:404](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:404)); `shownName` i la vista de `showCreated`, després ([planning.vue:409](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:409), [planning.vue:366](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:366)). Canviar a la Marta mentre el POST de la Júlia vola desa per a la Júlia i l'avís diu «per a Marta». `PlannedBlockSaved` ja porta `userName` ([responses.ts:858](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/contracts/responses.ts:858)); el `$fetch` no el demana.

`showCreated` fotografia la vista en entrar, que és quan el POST ja ha tornat. Si durant el POST passo a dimecres i m'hi quedo, la comparació passa i `focusOn` em torna al dia del bloc. La spec diu no moure res si la persona, la setmana o el dia han canviat entretant. La protecció només cobreix el `refresh()` d'après.

Mentre `saving`, `stop()` conserva `task` i `day` ([useDueDrag.ts:79](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:79)). El `watch` de setmana crida `cancel()` → `end()` → `stop()`, i l'esborrany es torna a pintar a la graella nova ([planning.vue:670](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:670)).

Capturar persona, nom, setmana i dia abans del POST. L'avís amb `res.userName` i `res.startsAt`. Si la vista ja no és aquella, no moure el dia ni el focus, i no deixar l'esborrany a la graella nova.

### F4 — Des del repòs no s'arriba a les 23:30 — **Agree**, P2

L'autodesplaçament només suma `sc.scrollTop` ([useDueDrag.ts:144](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:144)). La caixa fa `100vh - 15rem` ([planning.vue:602](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:602)) i al mòbil neix sota la capçalera i mor sota la barra (`h` de 4 rem, [default.vue:235](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/layouts/default.vue:235)). Amb `PX = 1`, a 375 × 812 la caixa fa 572 px; la part vista, de l'ordre de 340 px. Al màxim de `scrollTop` (1440 − 572) el minut visible de baix és ~20:00. Les 23:30 queden sota la barra. Un cop el gest és actiu, `holdPage` impedeix que el dit faci córrer la pàgina ([useDueDrag.ts:195](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:195)).

No desmunta el P1 del judici 01: la barra ja no accepta el bloc, i la banda és la part vista. El comportament 2 continua sent possible si abans es desplaça la pàgina fins que la caixa queda sencera sobre la barra. En un sol gest des del repòs, no. P2.

Quan la caixa ja no avança i encara en queda un tros tapat, desplaçar la pàgina fins a descobrir-ne la vora i tornar a calcular la franja. La prova: des del repòs, deixar anar a les 23:30, i un punt sobre la barra que no creï res.

### F5 — El bloc d'una setmana passada no rep el focus — **Agree**, P2

Una vençuda vista des d'una altra setmana es proposa per a avui ([planning.vue:444](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:444)). En desar, `saved.date` és avui. `showCreated` fa `focusOn`, que no fa res si el dia no és a `days` ([planning.vue:91](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:91)), i el `[data-block]` no existeix a la setmana d'abans. La spec diu que el bloc nou rep el focus, també amb teclat. L'e2e ho comprova dins la setmana mostrada; el camí que el judici 01 va obrir (llegir avui des d'una altra setmana) es queda sense focus. P2.

Si l'obertura és d'aquesta pàgina, la persona coincideix i la vista no s'ha mogut sola, `showDay` del dia desat, esperar els blocs i enfocar l'id. No fer-ho si la persona ha canviat de setmana pel seu compte (el punt de l'F3).

### F6 — Una consulta fallida llença també l'altra — **Refine**, P3

`Promise.all` + `.catch(() => [])` ([planning.vue:435](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:435)) és cert: si l'ocupació falla i els blocs han tornat, es descarten tots dos, i no hi ha `console.error`. El comentari de sota ho preveu com a caiguda a l'inici de jornada, i desar avisa del solapament. El diàleg ensenya l'hora abans de confirmar. Proposta dolenta, no un alta cega. P3.

Conservar el tros que ha tornat, registrar només el codi, i dir al diàleg què falta. No bloquejar l'obertura: la spec ja admet que, si no se sap, es proposa l'inici i desar avisa.

### F7 — El diàleg diu l'hora teclejada — **Agree**, P2

És el meu F3, i la frase també falla. He tornat a passar `fromZoned('2026-03-29', 150, 'Europe/Andorra')`: surt `2026-03-29T01:30:00Z`, que `toZoned` llegeix com a 03:30. El 2026-10-25 a les 02:30 es queda a les 02:30. El diàleg avisa amb `planned.time` ([PlanTaskDialog.vue:39](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:39)). Deixar anar fa servir `res.startsAt` ([planning.vue:408](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:408)).

A més, `planning.plannedAt` és «Planificat el {date} a les {time}.» ([ca.json:943](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:943)): ni la tasca ni la persona. La spec demana la mateixa frase als dos camins, amb «per a {persona}» si és una altra. El `catch` del diàleg no registra el codi; el de deixar anar, sí.

Una sola funció a `useBlockCreatedToast`: data i hora de `toZoned(res.startsAt)`, nom de `res.userName` quan el bloc no és meu, i `console.error` només amb el codi si el POST falla. El focus ha de fer servir la data d'aquesta resposta, no la del camp.

### F8 — Dos dits durant l'espera — **Agree**, P2

És el meu F4, amb el dia de més. `onDown` guarda `g` a l'instant ([useDueDrag.ts:52](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:52)) i `state.task` neix a `begin()`, després de 4 px o de 350 ms ([useDueDrag.ts:64](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:64)). La graella es nega un altre gest només amb `dueState.task` ([planning.vue:119](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:119), [planning.vue:250](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:250)). `begin()` no torna a cridar `canStart()`. Els dos temporitzadors poden acabar: un venciment arrossegat i un «Nou bloc».

A una columna, `aim()` llegeix `focusDay` en deixar anar ([useDueDrag.ts:109](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:109)). El selector de dia no mira el gest ([planning.vue:562](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:562)) i el `watch` que cancel·la no inclou `focusDay` ([planning.vue:395](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:395)). Un segon dit canvia el dia i el primer hi cau. El `pointerId` evita que el segon mogui el primer; no evita que en comenci un altre ni que canviï el dia.

«Planifica» durant `saving` no el bloqueja el botó (només `calendarReady`). La spec parla del gest, no del botó. Deixar-lo com a P3 dins d'aquest punt: desactivar-lo mentre `dueState.saving`.

Reservar des del `pointerdown` (un `pressed` que la graella, el selector de dia i el botó respectin) i, a `begin()`, `if (!opts.canStart()) return end()`. Incloure el dia d'una sola columna a la cancel·lació.

### F9 — Perdre la captura abans de moure bloqueja la premuda — **Refine**, P3

El forat del codi és real i el camí habitual no hi cau. `onLost` ignora la pèrdua si el gest encara no és actiu ni cancel·lat ([useDueDrag.ts:172](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:172)). Un `pointerup` normal, amb captura, arriba a l'element i `onUp` crida `end()` perquè no hi ha objectiu ([useDueDrag.ts:161](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:161)). Es queda enganxat quan la captura es perd sense `pointerup` (el `catch` buit de `setPointerCapture`, [useDueDrag.ts:61](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:61), o l'element que desapareix de l'F6). Esc no neteja `g` si `state.active` és fals. `blur` sí.

P3, el mateix remei que l'F6 de l'Opus: acabar qualsevol premuda del `pointerId` propi, també abans del llindar, i avortar si `setPointerCapture` falla. No cal un P2 a part.

### F10 — «Vençuda» i l'hora no caben — **Agree**, i és P1

El mateix que l'F1 de l'Opus. La seva estimació (~86 px de text contra ~58) és la direcció bona; la mesura de dalt és 105 px contra 74 d'interior a 1280, 23 px fora de la vora. P1, no P2: a les amplades de la spec tapa «Planifica» o el dia del costat. El remei és el de l'Opus (la meta fa `flex-wrap`, i per sota d'uns 6,5 rem el botó baixa), no només «reduir el sagnat».

### F11 — La còpia tàctil perd la posició — **Agree**, P2

El mateix que l'F5 de l'Opus. `place()` afegeix `touch` i el render següent, en passar `day` de null a un dia, el treu. P2. Lligar `touch` a la plantilla.

### F12 — L'avís del mòbil tapa la barra i el bloc — **Agree**, P2

El mateix que el meu F1 i l'F8 de l'Opus. Les y que diu (avís ~690–796, barra a 748, el bloc de les 13:00 amb uns 15 px visibles) es veuen a [mobile-dark-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/02-code-ui-ux/shots/mobile-dark-3-after-drop.png) i a la clara. P2. A dalt en pantalles estretes, o per sobre de la barra, sense tornar a tapar Cancel·la / Planifica dins el diàleg (allà ja és `toast-top` i les captures ho ensenyen bé).

### F13 — Les proves no miren el dia ni l'hora lliure — **Refine**

El dia és l'F4 de l'Opus: P2, i la verificació no hauria de dir que està comprovat. L'hora lliure de l'e2e no és un fals positiu: la frase de [verification.md:11](/Users/polo/Documents/MinervaDS/minerva/whitespring/docs/verification.md:11) diu «una hora en quarts», i `freeHour` té unitàries. Confirmar el diàleg amb teclat, l'axe del diàleg real i la vora al mòbil són forats de cobertura, P3, al costat de la prova nova de la pastilla vençuda.

### F14 — Una jornada a les 23:50 dona «24:00» — **Agree**, P3

`clockTime` admet `23:50` ([routes.ts:235](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/contracts/routes.ts:235)) i el camp de configuració és `type="time"` ([settings.vue:419](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/settings.vue:419)). `Math.ceil(1430 / 15) * 15` és 1440 ([planning-grid.ts:112](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/utils/planning-grid.ts:112)). `from + 60 > 1440` retorna aquest `start`, i `hhmm(1440)` és `24:00` ([tz.ts:95](/Users/polo/Documents/MinervaDS/minerva/whitespring/shared/utils/tz.ts:95)). El `type="time"` del diàleg no l'accepta: el camp queda buit i no es pot desar fins a escriure una hora. La prova de les 23:50 és l'hora actual amb jornada a les 09:00, no aquesta jornada.

Arrodonir l'inici com a màxim a l'últim quart que encara deixa una hora, o retornar l'inici sense arrodonir-lo fora de 23:45. Una prova amb jornada a les 23:50, avui i un altre dia.

### F15 — Cada alta del diàleg recarrega dos cops — **Agree**, P3

El mateix que la doble recàrrega de l'Opus F10. Confirmat a [PlanTaskDialog.vue:41](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:41) i [planning.vue:454](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:454). P3.

---

## Els meus, després de la ronda

| Punt | Què en faig |
|---|---|
| F1 Avís del mòbil | El mantinc, P2. L'Opus el tenia a P3; la barra tapada el puja. |
| F2 La còpia de ratolí damunt l'esborrany | El mantinc, P2. Es veu a les quatre captures d'arrossegar: `translate(14px, 14px)` ([main.css:587](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:587)) posa la còpia dins la capsa d'1 h. `translate(16px, calc(-100% - 8px))`. |
| F3 Hora del diàleg | El mantinc i l'eixamplo amb la frase (Astra F7): hi falten la tasca, la persona i l'hora del servidor. P2. |
| F4 Segon dit | El mantinc, P2, amb el canvi de dia (Astra F8). |
| F5 Icona de 14 px | El mantinc, P3. El botó fa 24 px (l'e2e ho mira); la spec demana la icona a 24 × 24 i el glif és `:size="14"` ([planning.vue:597](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:597)). Pujar-lo cap a 18 sense créixer el botó. |
| Resposta lenta «fixed» | El retiro. Vegeu Astra F3. |
| La resta del judici 01 | Continua feta: nom a 1280, barra que no accepta, llista d'una altra persona, `takenOn`, un sol avís, interval a la còpia, autodesplaçament (banda, espera, velocitat), hora en desplaçar, `pointerId` del gest ja començat, Esc / blur, quarts, «un altre teu», focus dins la setmana mostrada. |

---

## Llista que considero real

| | Severitat | Què | Remei més curt |
|---|---|---|---|
| 1 | **P1** | A 1024–1280, «Vençuda» més l'hora surt de la pastilla i tapa «Planifica» o el dia del costat. | `flex-wrap: wrap` a `.plan-due-meta` dins la consulta. Per sota d'uns 6,5 rem, el botó a la fila de sota. Una comprovació de caixa a 1024 i a 1280 amb una vençuda ja planificada. |
| 2 | **P2** | A 1024 el nom té ~28 px per línia. | El mateix canvi de botó. Sol, no arregla la meta; amb el `flex-wrap`, sí. |
| 3 | **P2** | Amb el ratolí, la còpia jeu dins l'esborrany. | `translate(16px, calc(-100% - 8px))`. |
| 4 | **P2** | Amb el dit, Vue treu `touch` en entrar a les hores i la còpia passa sota el dit. | `touch` a l'estat i a la plantilla. |
| 5 | **P2** | Al mòbil, l'avís tapa la barra i el bloc nou. | A dalt, o per sobre de la barra; el bloc enfocat amb marge de scroll. |
| 6 | **P2** | `toast-top` en qualsevol diàleg tapa Inicia / «Planifica» / Tanca de la fitxa (i el tancar de l'assistent). | `toast-top` només si el `dialog` té `modal`. |
| 7 | **P2** | El diàleg anuncia l'hora del camp, sense tasca ni persona. Una nit de canvi diu 02:30 d'un bloc a les 03:30. | L'avís únic, des de `res.startsAt` i `res.userName`. El `catch` del diàleg, només el codi. |
| 8 | **P2** | Durant el POST, canviar de persona menteix l'avís; canviar de dia fa tornar enrere; l'esborrany es pinta a la graella nova. | Fotografiar la vista abans del POST. Avís amb la resposta. Si la vista ha canviat, no moure ni deixar l'esborrany. |
| 9 | **P2** | Durant els 350 ms un segon dit obre un gest de la graella, i en una columna pot canviar el dia on cau. | `pressed` des del `pointerdown`, respectat per la graella, el selector i el botó. `begin()` torna a mirar `canStart()`. El dia d'una columna, a la cancel·lació. |
| 10 | **P2** | Dues «Planifica» d'una setmana que no conté avui: la resposta vella substitueix la tasca i buida la nota, i pot obrir el diàleg fora de la pàgina. | Un número d'obertura; només l'últim; invalidar en marxar. |
| 11 | **P2** | L'e2e de la marca accepta qualsevol hora, i la verificació diu que el dia està comprovat. | Text exacte, amb una tasca sense bloc previ. Corregir la frase de `verification.md` fins que la prova existeixi. |
| 12 | **P2** | Des del repòs, l'autodesplaçament no arriba a les 23:30: la caixa acaba sota la barra i el gest no mou la pàgina. | Quan la caixa no avança, desplaçar la pàgina. Prova des del repòs, i un punt a la barra que no creï res. |
| 13 | P3 | La icona de «Planifica» fa 14 px dins un botó de 24. | Glif cap a 18. |
| 14 | P3 | `calendarReady` es tanca a cada `refresh`, no només en canviar de persona o setmana. El focus del botó se'n va. | Comparar la càrrega acabada amb la pantalla. `aria-disabled`. |
| 15 | P3 | Una pastilla treta a mig gest, o una captura perduda abans del llindar, deixa `g`. Esc no el neteja. | Escoltar el document pel `pointerId`. `onLost` també abans del llindar. Si `setPointerCapture` falla, `end()`. |
| 16 | P3 | Amb la llista de persones buida, un `userId` explícit es converteix en «jo». | No buidar-lo; mostrar el nom o no desar. |
| 17 | P3 | `takenOn` llença blocs i ocupació si en falla un, sense registre. | Quedar-se el tros bo i registrar el codi. |
| 18 | P3 | Jornada 23:46–23:59 → `24:00`, que el camp no accepta. | No arrodonir fora de 23:45. |
| 19 | P3 | Desar pel diàleg recarrega el calendari dos cops. | `showCreated` enfoca amb la recàrrega que el diàleg ja ha fet. |
| 20 | P3 | Falta la coma a `dueBlockOn`. | «planificada el {day}, a les {time}». |
| 21 | P3 | L'esborrany opac tapa el bloc amb què se solaparà. | Una classe només del venciment, o «· se solapa» a la còpia. |
| 22 | P3 | La còpia tàctil llarga es talla a l'esquerra de la columna. | Limitar `left` a la pantalla. |
| 23 | P3 | Noms d'una lletra, `interface`, ternari i `g!` a `useDueDrag`. | Un passi de noms quan es toqui el fitxer. |

Fora d'aquesta llista, a propòsit: 1 h fixa, alta directa, la pastilla es queda, el botó «Planifica», mantenir premut, la persona que es mira, i el que el judici 01 va desestimar (la marca compta el primer bloc de la setmana, «Desfés», un iPhone físic com a condició).

## Notes

| Conjunt | Nota | Què falta per a un 9 |
|---|---:|---|
| Escriptori clar | **7,5** | La captura en repòs es llegeix (nom a dues línies, «Vençuda» dins). A aquesta amplada, una vençuda ja planificada treu l'hora de la pastilla (1). La còpia tapa el títol de l'esborrany (3). |
| Escriptori fosc | **7,5** | El mateix. La paleta aguanta; l'esborrany de les 13:00, a més, amaga el bloc de sota (21). |
| Mòbil clar | **7,5** | Nom, hora i diàleg es llegeixen, i les accions del diàleg queden lliures. L'avís cau sobre la barra (5). La còpia de la captura és la del ratolí; la del dit és el punt 4, que aquí no es veu. |
| Mòbil fosc | **7** | Igual de net en repòs. Després de deixar anar a les 13:00, l'avís amaga el bloc amb focus i la barra (5). |
