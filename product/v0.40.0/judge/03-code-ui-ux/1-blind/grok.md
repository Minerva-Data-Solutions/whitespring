# Grok · judici 03 · ronda 1 (cec)

Cap P0, P1 ni P2. El codi de `158fa6a` deixa tancat el que el judici 02 va confirmar. Queden dues P3, totes dues al camí de desar, no al gest.

Mesurat a part: una pastilla «Vençuda» + «dt. 16:00» (DM Sans, `border-box`, setmana de 720, 764, 844, 944 i 1104 px, que és el que queda a 1024–1440 amb la barra de 16 rem oberta, i el mínim de 720). El text queda dins la vora, amb 7 px de marge en el cas més just. `bunx vitest run tests/planning-grid.test.ts`: 9 proves, totes passen. Les captures de mòbil arrosseguen amb el ratolí; la còpia de dit (`.plan-due-ghost.touch`) es jutja pel codi.

## F1 — L'esborrany es queda a la setmana nova mentre es desa
- **Severity:** P3 nit
- **Where:** `app/composables/useDueDrag.ts:97` · `app/pages/planning.vue:402` · `app/pages/planning.vue:681`
- **Evidence:** En deixar anar, `onUp` posa `state.saving = true` i després crida `end()`. `stop()` només buida `task` i `day` quan `saving` és fals, perquè l'esborrany es quedi fins que el bloc hi és. El `watch` de setmana, persona, capacitat i vista crida `dueDrag.cancel()` (que és `end()`) i prou. Si la persona canvia de setmana o de persona amb el POST encara en vol, `saving` segueix cert, `task` i `day` no es buiden, i l'esborrany (`v-if="dueState.task && dueState.day !== null"`) es torna a pintar a l'índex de dia vell sobre el calendari nou. El POST ja porta la data i la persona capturades abans de l'`await`; l'avís i el focus també. L'esborrany, no.
- **Why it matters:** Amb una resposta lenta, la setmana següent ensenya una capsa discontínua on no es crearà res. En acabar, desapareix. No escriu dades malament; confon el lloc.
- **Fix:** En aquest `watch`, buidar `dueState.task` i `dueState.day` després de `cancel()`. `saving` es queda: cap gest nou fins que el POST acabi, i l'esborrany deixa de pertànyer a un altre calendari.

## F2 — «Planifica» en càrrega sembla viu i no fa res
- **Severity:** P3 nit
- **Where:** `app/pages/planning.vue:608` · `app/pages/planning.vue:453` · `app/assets/css/main.css:496`
- **Evidence:** El botó porta `aria-disabled` quan `calendarReady` és fals i ja no porta `disabled` (això era perdre el focus a cada recàrrega). `planDue` torna de seguida si les dades encara són `pending`. L'estil d'espera que ja existeix, `.btn[data-hold][aria-disabled="true"]` (opacitat 0,5), exigeix `data-hold`. Aquest botó no el té: es veu igual que quan és actiu, i el clic no obre res ni ho diu.
- **Why it matters:** En canviar de persona, les pastilles velles es queden a la pantalla mentre les llistes tornen. Un Retorn o un clic en aquesta estona no planifica (correcte: no ha de fer servir la llista d'abans) i tampoc no es veu que el botó estigui esperant. Cal tornar-hi.
- **Fix:** Afegir `data-hold` al botó. El focus es queda (no és `disabled`) i l'opacitat diu que el clic espera.

## Judgement 02 fixes

| Troballa | Estat |
|---|---|
| P1 · Vençuda planificada surt de la pastilla | **Corregit.** `.plan-due-meta` té `flex-wrap` i, per sota de 6,5 rem, «Planifica» baixa. A les amplades de dalt, «Vençuda» i «dt. 16:00» acaben abans de la vora. A 1280 la captura només ensenya «Vençuda» sola (la tasca vençuda del seed no té bloc); la combinació s'ha mesurat a part. |
| P2 · A 1024–1100 el nom queda en 4 o 5 lletres | **Corregit.** Amb la barra oberta, el contenidor fa 83 px a 1024 i 89 px a 1100, tots dos sota 6,5 rem: el botó va a sota i el nom té l'amplada de la columna. A 1180 encara (101 px). A 1280 (115 px) el botó torna al costat i «Preparar la…» / «Enviar l'acta…» es tallen a dues línies: és el límit de la spec, no el forat d'abans. |
| P2 · Al mòbil l'avís tapa la barra i el bloc nou | **Corregit.** Fora d'un diàleg, `max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))]`. A `mobile-light-3` i `mobile-dark-3` la barra es llegeix sencera. El bloc de les 11:00 es llegeix (títol i hora); a la captura clara l'avís llarg encara cobreix la línia «Web Acme». |
| P2 · Dins el diàleg els avisos a dalt tapen la capçalera | **Corregit.** La pila torna a baix. A les quatre captures del diàleg, Cancel·la i Planifica queden lliures; l'avís de l'alta anterior seu a sota. |
| P2 · Després de «Planifica», el focus cau al cos si el bloc no és a la vista; el botó es desactivava | **Corregit.** El botó no té `disabled`. `showCreated` torna sense moure el focus si el dia no és a la setmana (`planning.vue:373`). |
| P2 · Una resposta lenta mira la vista després del POST | **Corregit.** `dropDue` fixa `name` i `view` abans de l'`await` (`planning.vue:413-414`) i l'avís i `showCreated` fan servir aquests valors. |
| P2 · Un segon dit durant els 350 ms comença un gest a la graella | **Corregit.** `pressed` es posa a `onDown`, abans del temporitzador. `onDown` dels blocs i `onDayDown` surten si `dueState.pressed`. `begin()` torna a cridar `canStart()`. |
| P2 · Si la pastilla es torna a pintar, el gest es queda enganxat | **Corregit.** `pointermove`, `pointerup` i `pointercancel` s'escolten a `window` des de la premuda (`useDueDrag.ts:71-73`), no a la pastilla. |
| P2 · Al tàctil la còpia perd la classe de sobre el dit | **Corregit.** `touch` és reactiu i la plantilla lliga `touch: dueState.touch` (`planning.vue:728`). Les captures de mòbil són amb ratolí, així que ensenyen `translate(14px, 14px)`, no la de dit. |
| P2 · La prova de «la marca diu el dia» passava igual | **Corregit.** `e2e/planning-create.spec.ts` usa «Preparar la retrospectiva», comprova el text exacte (`dc. 20:45` o el dia que toqui) i que cada fill de `.plan-due-meta` cau dins la pastilla. |
| P3 · El diàleg anuncia l'hora escrita | **Corregit.** `PlanTaskDialog.vue` avisa amb `toZoned(res.startsAt)` i el focus rep `kept.date`. |
| P3 · «Planifica» desa per a mi si la llista de persones no ha arribat | **Corregit.** `userId` es copia encara que `users` estigui buit, i l'`option` de reserva ensenya `target.userName`. |
| P3 · Dues pulsacions amb respostes desordenades canvien la tasca i esborren la nota | **Corregit.** `planAsked` només deixa passar l'última; el `watch` i `onBeforeUnmount` l'invalida; si `planTarget` ja hi és, no es substitueix. |
| P3 · L'inici de jornada a l'últim quart dona 24:00 | **Corregit.** `freeHour` capa a 23:45. La prova `freeHour([], 1430, 1435) === 1425` passa. |
| P3 · Doble recàrrega, noms curts, `interface`, ternari, `range`, coma a `dueBlockOn` | **Corregit.** El diàleg recarrega una vegada i la pàgina passa `reloaded`. `DueDragTask` és un `type`, la fondària és `edgeDepth`, el tram és `slot`, i el text és «planificada el {day}, a les {time}». |

## Scores

| Pantalla | Nota | Què falta per a un 9 |
|---|---:|---|
| Escriptori clar | 8,5/10 | La pastilla, l'hora, «Planifica» i l'avís (fora del bloc, a baix a la dreta) ja s'hi aguanten. La còpia segueix 14 px sota el punter i tapa el títol de l'esborrany; l'hora de la capsa («11:00–12:00») es llegeix. A 1280, «Preparar la retrospectiva» i «Enviar l'acta revisada» acaben en punts. |
| Escriptori fosc | 8,5/10 | El mateix. El rosa de «Vençuda», l'esborrany i l'avís de sorra es llegeixen sobre el fons. La còpia de les 13:00 jeu al peu de la capsa i sobre el bloc de les 14:00. El diàleg deixa Cancel·la i Planifica lliures. |
| Mòbil clar | 8/10 | En repòs el nom sencer, l'hora i el botó es veuen d'una ullada, i la barra queda sota l'avís. L'avís llarg (solapament i ocupació) encara cobreix «Web Acme» del bloc de les 11:00. El diàleg no tapa els botons. La còpia de la captura és la del ratolí. |
| Mòbil fosc | 8/10 | Igual de net en repòs: «Preparar la retrospectiva» sencer, «11:00» a la mateixa línia, barra lliure. Després de deixar anar, el bloc de les 11:00 queda sencer damunt de l'avís. El que separa d'un 9 és l'avís, que ocupa el tram de sota, i no haver vist la còpia de dit en aquestes imatges. |
