# Grok · judici 02 · ronda 1 (cec)

Cap P0 ni P1. Els quatre P1 del judici 01 aguanten. Queden quatre P2, tots vistos al codi o a les captures.

## F1 — L'avís del mòbil tapa el bloc nou i la barra
- **Severity:** P2 should fix
- **Where:** [ToastStack.vue:37](app/components/ToastStack.vue) · [default.vue:235](app/layouts/default.vue) · [mobile-dark-3-after-drop.png](product/v0.40.0/judge/02-code-ui-ux/shots/mobile-dark-3-after-drop.png)
- **Evidence:** Fora d'un diàleg la pila és `toast toast-end z-50` (baix, `bottom: 1rem`, `z-index: 50`). La barra és `fixed bottom-0 z-40` i fa `4rem` més l'àrea segura. L'avís (títol, dia, solapament i ocupació en una sola frase) és gairebé tan ample com la pantalla. A [mobile-dark-3-after-drop.png](product/v0.40.0/judge/02-code-ui-ux/shots/mobile-dark-3-after-drop.png) el bloc acabat de crear a les 13:00 queda sota l'avís: només en sobresurt el marge de dalt («13:00 / Revisar l'entrega»). El mateix avís cau damunt de la barra (`z-50` sobre `z-40`). A [mobile-light-3-after-drop.png](product/v0.40.0/judge/02-code-ui-ux/shots/mobile-light-3-after-drop.png) el bloc de les 11:00 es veu perquè ha caigut més amunt; la barra, no.
- **Why it matters:** Durant uns segons no es veu el bloc que s'acaba de fer ni el focus que hi posa `showCreated`, i no es pot tocar la part de la barra que l'avís cobreix. El diàleg ja no hi cau: amb un `<dialog>` obert la pila passa a `toast-top` i Cancel·la / Planifica es veuen.
- **Fix:** Per sota de `lg`, ancorar l'avís per sobre de la barra (`bottom: calc(4rem + env(safe-area-inset-bottom) + 0.5rem)`) o deixar-lo a dalt, com dins el diàleg. El bloc enfocat ha de quedar per sobre d'aquest avís (`scroll-margin-bottom` al bloc, dins el contenidor de les hores).

## F2 — La còpia jeu damunt de l'esborrany
- **Severity:** P2 should fix
- **Where:** [main.css:587](app/assets/css/main.css) · [desktop-light-2-dragging.png](product/v0.40.0/judge/02-code-ui-ux/shots/desktop-light-2-dragging.png) · [desktop-dark-2-dragging.png](product/v0.40.0/judge/02-code-ui-ux/shots/desktop-dark-2-dragging.png)
- **Evidence:** `.plan-due-ghost` fa `transform: translate(14px, 14px)`. L'esborrany fa 60 px d'alt (1 h). La còpia neix 14 px sota el punter i, com que el punter és dins la franja, cau dins la capsa discontínua. A la captura clara es llegeix l'esborrany «11:00–12:00 · Revisar» i la còpia «▲ 11:00–12:00 Revisar l'entrega» li tapa la resta del títol. El mateix a fosc, amb la còpia al peu de l'esborrany de les 13:00. L'interval sí que hi és (això del judici 01 està fet). Les captures de mòbil arrosseguen amb el ratolí, així que mostren aquest desplaçament i no el de `.touch` (`translate(-50%, calc(-100% - 28px))`), que el codi sí que té.
- **Why it matters:** La spec demana la còpia al costat del punter perquè la franja es pugui llegir. Ara l'hora es llegeix a la còpia, però l'esborrany —el que marca on caurà el bloc— queda tapat just on es mira.
- **Fix:** Amb el ratolí, desplaçar la còpia en horitzontal i cap amunt prou per deixar la capsa lliure (per exemple `translate(16px, calc(-100% - 8px))`), no 14 px avall.

## F3 — El diàleg diu l'hora teclejada, no la desada
- **Severity:** P2 should fix
- **Where:** [PlanTaskDialog.vue:33](app/components/PlanTaskDialog.vue)
- **Evidence:** El diàleg desa amb `fromZoned` i l'avís diu `planned.time` (el valor del camp). No llegeix `startsAt` de la resposta, que `PlannedBlockSaved` sí que porta. Deixar anar sí que ho fa: [planning.vue:407](app/pages/planning.vue) passa `toZoned(res.startsAt)` a l'avís. Comprovat amb `Europe/Andorra` el 2026-03-29: `fromZoned(data, 150)` (02:30, que no existeix) torna un instant que `toZoned` llegeix com a 03:30. El diàleg diria 02:30. El 2026-10-25 a les 02:30 l'hora de paret no es mou.
- **Why it matters:** La spec ho diu per a l'avís únic, «també al diàleg»: l'hora és la que ha desat el servidor. Una nit de canvi d'hora, «Planifica» crea el bloc a les 03:30 i en diu 02:30. És el mateix error que el judici 01 va tancar només al camí d'arrossegar.
- **Fix:** A l'avís del diàleg, data i hora de `toZoned(res.startsAt, tz)`, com a `dropDue`. Cal demanar `startsAt` al tipus del `$fetch`.

## F4 — Un segon dit encara obre un gest de la graella
- **Severity:** P2 should fix
- **Where:** [useDueDrag.ts:50](app/composables/useDueDrag.ts) · [planning.vue:119](app/pages/planning.vue) · [planning.vue:249](app/pages/planning.vue)
- **Evidence:** `onDown` guarda el gest (`g`, amb `pointerId`) al moment de prémer, però `state.task` només es posa a `begin()`, després de 4 px o de 350 ms. La graella es nega un altre gest només amb `dueState.task` (`onDown` dels blocs i `onDayDown`). A l'inrevés, `canStart` mira `drag`, `hold`, `drawHold` i `draft.drawing`, que sí que existeixen des del `pointerdown` de la graella. Finestra real: el dit és al venciment, el temporitzador de 350 ms corre, `state.task` és null, i un altre dit pot dibuixar o agafar un bloc; quan el temps es compleix, `begin()` arrossega el venciment igual.
- **Why it matters:** La spec i la correcció del judici 01 diuen un sol gest mentre el venciment és a la mà (`pointerId`), i a l'inrevés. El `pointerId` evita que el segon dit mogui el primer, però no evita que en comenci un altre durant la premuda. Els dos poden acabar: un bloc creat i un esborrany de «Nou bloc».
- **Fix:** Exposar la premuda (un `pressed` cert des d'`onDown` fins a `end`) i fer que `onDown` / `onDayDown` la respectin, igual que `dueState.task`. No cal mostrar la còpia abans d'hora.

## F5 — La icona de «Planifica» és de 14 px
- **Severity:** P3 nit
- **Where:** [planning.vue:597](app/pages/planning.vue) · [desktop-light-1-rest.png](product/v0.40.0/judge/02-code-ui-ux/shots/desktop-light-1-rest.png)
- **Evidence:** El botó és `btn btn-ghost btn-xs btn-square` (DaisyUI: `--size: 1.5rem`, 24×24) amb `<AppIcon name="plan" :size="14" />`. L'e2e comprova la caixa ≥ 24 px. La spec diu la icona de calendari a 24×24. A la fila, el glif és un calendari petit al capdamunt de la pastilla; es veu, però és el control més feble de la fila.
- **Why it matters:** La zona de toc compleix A19. El que es veu és més petit del que la spec demana i, en una columna estreta, costa més de descobrir que la pastilla.
- **Fix:** Omplir la caixa de 24 px (icona cap a 18) sense créixer el botó per sota de la pastilla.

## Judgement 01 fixes

| Troballa | Estat |
|---|---|
| P1 · El nom es perd a la setmana («▲ Re… 11:00») | **Fixed.** A [desktop-light-1-rest.png](product/v0.40.0/judge/02-code-ui-ux/shots/desktop-light-1-rest.png) «Enviar l'acta revisada» fa dues línies («Enviar» / «l'acta…») i «Vençuda» va a sota. «Revisar l'entrega» es llegeix sencer i, un cop planificat, «11:00» baixa a la segona fila. El límit de dues línies encara talla el final d'un títol llarg; és el límit de la spec, no el bug d'abans. |
| P1 · La barra i el que no es veu accepten el bloc | **Fixed.** `aim()` deixa el dia a null si `elementFromPoint` no cau dins la graella; `visibleHours()` retalla la banda. La barra no és un objectiu. |
| P1 · Canviar de persona o de setmana planifica amb la llista vella | **Fixed.** `calendarReady` bloqueja el gest i el botó; el `watch` de setmana, persona, capacitat i vista cancel·la; `planDue` descarta la resposta si la persona o la setmana han canviat. |
| P1 · «Planifica» des d'una altra setmana tracta avui com a buit | **Fixed.** `takenOn()` llegeix el dia al servidor quan no és a la setmana mostrada. El 15:00 del diàleg encaixa amb el seed d'avui (blocs fins a les 15:00 i ocupat 09:34–13:34), no amb un dia buit. |
| P2 · Fins a tres avisos; al diàleg tapen els botons | **Fixed** pel que es va demanar, amb residu a F1. Un sol avís (`useBlockCreatedToast`). Dins el diàleg, `toast-top`: a [mobile-light-4-planifica-dialog.png](product/v0.40.0/judge/02-code-ui-ux/shots/mobile-light-4-planifica-dialog.png) i la fosca, Cancel·la i Planifica es veuen. Fora del diàleg, al mòbil, l'avís únic encara tapa el bloc baix i la barra (F1). |
| P2 · La còpia tapa l'hora exacta | **Fixed.** La còpia porta «11:00–12:00». On jeu és F2, no aquest punt. |
| P2 · Desplaçament automàtic massa ràpid i la zona de les 09:00 | **Fixed.** 40 px, 250 ms, 120–720 px/s, i `armed` només després d'haver estat dins les hores. |
| P2 · L'hora es queda enrere si les hores es mouen sense moure el punter | **Fixed.** `aim()` al `scroll` del contenidor i una altra vegada al `pointerup`. |
| P2 · Un segon dit acaba el gest o en comença un altre | **Not fixed** del tot. El `pointerId` protegeix el gest ja començat. Durant la premuda, abans de `state.task`, la graella encara en pot començar un (F4). |
| P2 · Captura perduda, Esc o sortir de la finestra deixen el gest enganxat | **Fixed.** `lostpointercapture` i `pointercancel` tanquen el gest actiu; `blur` i el canvi de vista criden `end()`; Esc marca `cancelled` i el `pointerup` només empassa el clic de la pastilla. |
| P2 · Una resposta lenta torna al dia d'abans | **Fixed.** `showCreated` no mou res si la setmana, la persona o el dia han canviat. |
| P2 · L'hora suggerida no és un quart, o és passada; la prova de les 23:50 fixava les 23:00 | **Fixed.** `freeHour` busca en quarts amb `firstFree`; sense forat, el primer quart; sense una hora abans de mitjanit, l'inici de jornada. La prova de les 23:50 espera les 09:00. |
| P2 · Nit de canvi d'hora: desa les 03:30 i en diu 02:30 | **Not fixed** al diàleg. Deixar anar diu l'hora del servidor. «Planifica» diu la del camp (F3): 02:30 es desa com a 03:30. |
| P2 · El `title` de la pastilla no explica l'hora | **Fixed.** `dueTitle` afegeix «planificada a les…» / «planificada el … a les…», i el mateix text va a un `sr-only`. |
| P2 · «Un altre teu» en crear per a un company | **Fixed.** «Se solapa amb un altre bloc.» Es llegeix a les captures fosques. |
| P2 · Després de «Planifica» el bloc nou no s'enfoca | **Fixed.** El diàleg escriu `saved` i la pàgina crida `showCreated`, que fa `focus()` al `[data-block]`. L'e2e ho comprova. |
| P2 · Proves amb falsos positius | **Fixed.** Lliscar compara `scrollY`; el venciment es rellegeix de la tasca; l'hora lliure és un quart; el focus i el desplaçament de la vora es comproven de debò. |
| P3 · Dia en majúscula, «Moure un bloc», còpia sense «Vençuda», ajuda sense «mantén premut», segona alta, `columnAt`, `catch` | **Fixed.** Les captures diuen «dimarts, 15 de desembre»; el diàleg diu «Planificar no canvia el venciment ni les hores registrades»; l'ajuda parla de mantenir premut; `state.saving` bloqueja un gest nou; `console.error` només porta el codi. |

## Scores

| Pantalla | Nota | Què falta per a un 9 |
|---|---:|---|
| Escriptori clar | 8/10 | Treure la còpia de sobre l'esborrany (F2). El nom llarg encara acaba en punts a dues línies; «Planifica» es veu, però el glif de 14 px és tímid (F5). La resta —pastilla, hora, un sol avís, diàleg amb focus— ja hi és. |
| Escriptori fosc | 8/10 | El mateix. El contrast de la pastilla vençuda, l'esborrany i l'avís aguanta; la còpia continua damunt la capsa de les 13:00. |
| Mòbil clar | 7,5/10 | La pastilla, l'hora i el botó es llegeixen d'una ullada, i el diàleg deixa les accions lliures. L'avís de baix cau sobre la barra (F1). La còpia de la captura és la del ratolí (F2); la del dit, al codi, va a sobre del dit i no surt en aquestes imatges. |
| Mòbil fosc | 7/10 | Igual de net en repòs i al diàleg. Després de deixar anar a les 13:00, l'avís amaga el bloc nou i la barra (F1). Això és el que separa aquest joc d'un 9. |
