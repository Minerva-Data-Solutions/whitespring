# Grok · judici 03 · ronda 2

Cap P0. El gest de `158fa6a` aguanta el que el judici 02 va tancar. De la primera ronda retiro la meva F2 (el botó ja es veu apagat). Pujo a P2 l'avís del mòbil que tapa el bloc nou: a la captura fosca el bloc que l'avís anuncia no es veu. El P1 d'Astra (dia equivocat) és real com a mecanisme i el rebaixo a P2: a la lletra de 16 px, que és la de les captures, les proves i el navegador per defecte, no es pot provocar.

Mesura pròpia, fora del repositori: una còpia estàtica amb les dues regles (`max-width: 767px` per a `--plan-cols`, `width >= 48rem` / `width < 48rem` per a la graella) i `columnAt` tal com el crida `aim`. Chromium, `Page.setFontSizes`. El centre de la graella, amb el dia enfocat a dimarts.

| Arrel | Amplada | Què es veu | Què enviaria `columnAt` |
|---|---|---|---|
| 16 px | 375, 767, 768, 1024, 1280 | coincideix | coincideix |
| 18 px | 800 | 1 columna, dimarts | 7 columnes, dijous |
| 20 px | 768–959 | 1 columna, dimarts | dijous |
| 20 px | 1024, 1280 | 7 columnes | coincideix |
| 24 px | 768–1151, inclòs 1024 | 1 columna, dimarts | dijous |
| 24 px | 1280 | 7 columnes | coincideix |
| 14 px | 672–767 | 7 columnes, el centre és dijous | `--plan-cols: 1`, dimarts |
| 32 px | 768–1535, inclosos 1280 i 1440 | 1 columna, dimarts | dijous |
| 12–32 px | 375 | 1 columna | coincideix |

El zoom de pàgina no obre aquesta franja: px i rem es mouen junts. L'obre la mida de lletra arrel (l'ajust de lletra del navegador, el zoom només de text). `html` no fixa `font-size`; `body` a `0.9375rem` no compta per a les media queries.

## Opus

### F1 — Al mòbil l'avís tapa el bloc que anuncia — **Agree**, P2

A [mobile-dark-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/03-code-ui-ux/shots/mobile-dark-3-after-drop.png) l'avís diu les 13:00 i el bloc visible de la graella és el de les 11:00. El de les 13:00, que té el focus, queda sota l'avís. A [mobile-light-3-after-drop.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/03-code-ui-ux/shots/mobile-light-3-after-drop.png) el bloc nou és el de les 11:00 i se'n llegeix el títol; la línia «Web Acme» queda sota l'avís. La barra de pestanyes es llegeix sencera a les dues. El judici 02 va moure l'avís sobre la barra ([ToastStack.vue:37](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/ToastStack.vue:37)) i va deixar `scroll-padding-bottom: 5rem` ([main.css:694](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:694)), pensat per la barra de 4 rem. `showCreated` fa `.focus()` sense `preventScroll` ([planning.vue:376](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:376)), i el bloc s'atura dins la banda de l'avís.

`aim` i `visibleHours` fan servir `elementFromPoint` ([useDueDrag.ts:116](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:116), [:127](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:127)). L'avís no té `pointer-events: none`. Els 4 segons següents, deixar anar sobre aquella banda no crea res.

La correcció bona és la de les dues línies, no moure els avisos a dalt. L'especificació diu que al mòbil van sobre la barra ([plan-due-tasks.md:49](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:49)), i el judici 02 els va treure de la capçalera dels diàlegs. `scroll-margin-bottom` a `.plan-block` per sota de 1024 px, de l'alçada de l'avís de quatre línies (8 rem és el que Opus va mesurar). I, mentre `html` té `.due-dragging`, l'avís no ha de ser el blanc del punter (`visibility: hidden` o `pointer-events: none`).

A la primera ronda ho vaig deixar com a distància fins al 9. Era un P2: el bloc amb el focus no es veu.

### F2 — Entre 1206 i 1346 px el nom es talla — **Refine**: no és un defecte a corregir

La observació és certa. A 1280, amb la barra oberta, «Preparar la…» i «Enviar l'acta…» es tallen a dues línies. El llindar de 6,5 rem ([main.css:584](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:584)) és la correcció del P2 del judici 02 (a 1024 el nom tenia 4 o 5 lletres). L'especificació accepta que el nom tingui la seva línia i que, a la setmana de 1024–1280, «Vençuda» i l'hora baixin ([plan-due-tasks.md:56](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:56)). No promet el títol sencer. Pujar el llindar a 8,5 rem reobre aquella decisió i baixa les hores uns 80 px. No es toca si el propietari no ho demana.

### F3 — El text de l'esborrany del venciment es talla — **Agree**, P3

L'esborrany de dibuixar mostra l'interval i la durada ([planning.vue:678](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:678)) i cap dins la capsa d'una hora. El del venciment hi afegeix el títol ([planning.vue:683](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:683)). `.plan-draft` fa `overflow: hidden` ([main.css:672](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:672)) i l'hora fa uns 58 px. A [desktop-light-2-dragging.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/03-code-ui-ux/shots/desktop-light-2-dragging.png) el títol passa a una segona línia i la còpia el repeteix a sobre. La còpia sobre el títol la va desestimar el judici 02; el retall de la tercera línia, no. La correcció petita és mostrar només `dueSlot` a l'esborrany. El títol ja va a la còpia.

### F4 — Mentre es desa, la graella pot començar un gest — **Agree**, i és P2

La mateixa troballa que l'F4 d'Astra. L'especificació ho prohibeix ([plan-due-tasks.md:52](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:52)). `onUp` posa `saving` i tot seguit `end()`, que apaga `pressed` abans del POST ([useDueDrag.ts:185](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:185)). `onDown` i `onDayDown` només miren `pressed` ([planning.vue:119](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:119), [:250](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:250)). Un segon venciment sí que espera (`state.saving` a [useDueDrag.ts:62](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:62)).

La finestra és el POST i la recàrrega. En una xarxa lenta hi cap un clic a una franja: `QuickBlock` enfoca la cerca en muntar-se ([QuickBlock.vue:142](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/QuickBlock.vue:142)) i `showCreated` després mou el focus al bloc. La `d` següent el copia ([planning.vue:184](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:184)). No és un centelleig.

Correcció: `dueState.pressed || dueState.saving` als dos inicis. I, a `showCreated`, no moure el focus si hi ha un esborrany obert: el camí del diàleg no passa per `saving` (el diàleg es tanca i la pàgina queda viva durant `refreshNuxtData`).

### F5 — Dues frases de l'especificació no són el codi — **Agree**, P3

`lostpointercapture` a [plan-due-tasks.md:40](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:40) és una resta. Treure l'escoltador és el que el judici 02 demanava: el gest acaba encara que la pastilla es torni a pintar ([plan-due-tasks.md:43](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:43)). Tornar a cancel·lar en perdre la captura desfaria aquella correcció. El detall del forat que queda és a l'F7 d'Astra.

«Espera» ([plan-due-tasks.md:69](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:69), comentari a [planning.vue:453](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:453)) no cua la pulsació. DaisyUI posa `pointer-events: none` a `.btn[aria-disabled=true]` (també a `.btn-ghost`; l'excepció del fons no treu el `pointer-events`). El clic de ratolí no arriba. Retorn sí, i `planDue` torna de seguida. Cal tornar-hi. La frase de l'especificació ha de dir això.

### F6 — Resta del refactor — **Agree**, P3

El JSDoc de la línia 364 de [planning.vue](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:364) queda damunt del de `viewNow` i no documenta res: `showCreated` té el seu a les línies 367–370. Fora.

`HOLD_MS = 350` és a [planning.vue:112](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:112) i a [useDueDrag.ts:26](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:26). L'especificació els lliga. Una constant exportada (per exemple des de `planning-grid.ts`) evita que es separin. És un nit: avui tots dos valen 350.

### F7 — L'avís del mòbil coincideix amb la barra de desar de la plantilla — **Agree**, P3, amb una altra correcció

[ToastStack.vue:37](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/ToastStack.vue:37) i la barra de [templates/[id].vue:612](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/projects/templates/[id].vue:612) seuen tots dos a `4rem + safe-area` per sota de `lg`. L'avís és `toast-end` amb `max-w-sm`: a 375 px pot cobrir «Desa» i «Cancel·la». Abans d'aquesta branca l'avís era a 1 rem del fons i només trepitjava la meitat de baix de la barra. És un efecte del moviment d'avisos del judici 02, fora de Planificació, i les plantilles al mòbil són rares.

No es resol pujant tots els avisos a dalt: l'especificació els vol sobre la barra. La barra de la plantilla ha de pujar per damunt de l'avís, o la pila ha de llegir una variable que aquella pàgina pugui apujar.

## Astra

### F1 — Deixar anar al centre de dimarts pot planificar dijous — **Refine**: el mecanisme és cert, la gravetat és P2

Ho he reproduït. A 800 px i arrel de 18 px, el centre cau sobre dimarts (`2026-12-15`) i `columnAt(…, 7, 0)` dona dijous (`2026-12-17`). A 740 px i 14 px, a l'inrevés: set columnes visibles i el càlcul torna el dia enfocat. El codi fa exactament això: `gridCols` llegeix `--plan-cols` ([planning.vue:247](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:247)), `aim` no llegeix `data-date` de la cel·la ([useDueDrag.ts:132](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:132)) i `dropDue` fa el POST amb `days[day]` ([planning.vue:408](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:408)). L'esborrany del dia calculat porta `max-md:hidden` si no és el dia enfocat ([planning.vue:681](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:681)). La còpia diu l'hora, no el dia ([planning.vue:729](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:729)). Qui deixa anar al mig de l'única columna que veu no veu cap esborrany i crea el bloc dos dies més enllà.

No és P1, per on es pot arribar:

- A 16 px els dos llindars es troben. Ho he mesurat a 375, 767, 768, 1024 i 1280: columna i càlcul coincideixen. Les captures, l'e2e i el navegador sense tocar la lletra són aquest cas. La franja entre 767 i 768 px exclusius és de menys d'un píxel.
- El zoom de pàgina no la separa. La separa la lletra arrel diferent de 16 px. A 20 px (un pas de lletra gran) la franja és 768–959 px. A 24 px hi entra 1024. A 32 px hi entren 1280 i 1440. El mòbil a 375 no hi entra en cap d'aquestes lletres.
- La vista de dia és immune: l'estil en línia força `--plan-cols: 1` ([planning.vue:560](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:560)).

La regla de 767 px no la posa aquesta branca. `git blame` la data a `676c4fcf` (2026-11-16) i el diff contra `main` no la toca. Ja alimenta el desplaçament dels blocs ([planning.vue:144](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:144)) i la posició CSS de blocs, ocupació i esborranys. El que aquesta branca hi afegeix és una alta: el centre de la columna visible es converteix en un dia absolut i es desa. Abans, un moviment horitzontal curt no canviava de dia; ara no cal moure's de costat.

La correcció d'Astra és la bona, i n'hi ha prou amb ella: `@media (width < 48rem)` per a `--plan-cols` i `--plan-first`, el mateix llindar que `md:`. Això alinea també el desplaçament dels blocs, que ja feia servir la variable. Una prova a 16 px es quedaria verda; si se'n fa una, ha de fixar la lletra arrel (20 px, 800 px) i comparar la data sota el punt amb la data del POST. `columnAt` no s'ha de canviar: amb les columnes bones, el càlcul ja quadra.

### F2 — La resposta de «Planifica» pot tornar a un dia que ja hem deixat — **Agree**, P2

El diàleg tanca, després espera `refreshNuxtData`, i només llavors publica `saved` ([PlanTaskDialog.vue:41](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:41)). El receptor crida `showCreated(id, date, viewNow(), true)` ([planning.vue:465](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:465)). Amb `reloaded` cert no hi ha cap `await` abans de la comparació, així que `viewNow()` es compara amb ell mateix. Qualsevol canvi de dia fet durant la recàrrega ja ha quedat dins d'aquesta vista, i `focusOn` el desfà. Al mòbil això canvia la columna que es veu. Mentre el diàleg és obert la pàgina és inerta; el forat és només entre el tancament i `saved`.

`focusOn` corre abans de saber si el bloc és a la llista ([planning.vue:374](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:374)). Si al formulari es tria una altra persona, el bloc no és en aquest calendari, però si la data cau a la setmana el mòbil igualment canvia de dia.

La correcció petita és a la pàgina, no cal fer viatjar la vista pel diàleg. Desar `viewNow()` en el moment de `plan()` (el diàleg encara no deixa navegar) i passar aquesta còpia a `showCreated`. I no cridar `focusOn` si, després de la recàrrega, no hi ha `[data-block="id"]`.

El camí d'arrossegar ja fixa la vista abans del POST ([planning.vue:414](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:414)). Això no el toca.

### F3 — El diàleg ofereix un agent com a propietari del bloc — **Agree**, P2

Els agents poden ser responsables de tasques: `requireInternalUser` sense `personOnly` els accepta, i el comentari ho diu ([actor.ts:136](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/access/actor.ts:136)). Un bloc, no: `createBlock` exigeix `personOnly` ([planning.ts:67](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/planning.ts:67)). `GET /users` sense `kind` torna només persones ([users.ts:18](/Users/polo/Documents/MinervaDS/minerva/whitespring/server/services/users.ts:18)).

Abans d'aquesta branca el diàleg només preseleccionava un `userId` present a la llista. Ara el conserva sempre, i si no hi és en fa una opció amb `target.userName || form.userId` ([PlanTaskDialog.vue:24](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:24), [:60](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:60)). Des de Planificació hi ha `userName` i la persona és una persona: el cas que el judici 02 va corregir segueix bé. Des de [PlanButton.vue:9](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanButton.vue:9) i [useTaskKeys.ts:149](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useTaskKeys.ts:149) arriba `assigneeId` sense nom. El selector de responsables demana `kind: 'all'`. Un agent queda com a opció amb l'identificador cru, i desar sense canviar-lo respon `400 invalid_user`.

Correcció: conservar l'identificador fora de la llista només quan la pàgina ha passat `userName`. Si no n'hi ha i la llista (ja carregada) no el conté, deixar-lo buit, com abans. L'etiqueta de l'opció de reserva ha de ser `userName`, mai l'identificador.

### F4 — Tornar a poder dibuixar o moure mentre es desa — **Agree**, P2

És l'F4 d'Opus. La prova que demana (una franja i un bloc ignoren el segon gest fins que el POST acaba) és la manera de tancar-ho. El detall del focus amb un esborrany obert és a la meva resposta a Opus.

### F5 — L'esborrany pendent viatja a un altre calendari — **Refine**: P3, no P2

És la meva F1. `cancel` és `end`, i `stop` només buida `task` i `day` si `saving` és fals ([useDueDrag.ts:97](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:97)). El `watch` de setmana, persona i vista només crida `cancel` ([planning.vue:402](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:402)). La plantilla pinta l'esborrany amb l'índex de columna vell ([planning.vue:681](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:681)). El POST ja porta la data i la persona d'abans. En acabar, l'esborrany desapareix. Confon el lloc uns segons; no escriu el bloc al calendari nou.

La correcció és la que diu: en canviar de context, buidar `task` i `day` encara que `saving` continuï. P2 seria si el bloc nasqués al lloc equivocat.

### F6 — El primer moviment pot llançar un TypeError — **Refine**: P3

El camí existeix. `canStart` és `calendarReady && !gridGesture` ([planning.vue:398](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:398)). `refresh()` posa `status` a `pending` (`asyncData.js`). Si això passa entre la premuda i els 4 px, `begin` crida `end` ([useDueDrag.ts:83](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:83)), `press` queda `null`, i `onMove` fa `Object.assign(press, …)` ([useDueDrag.ts:154](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:154)).

`end` ja ha tret els escoltadors i buidat l'estat abans de l'excepció. El gest es cancel·la, que és el que `begin` volia quan les dades han canviat. Queda un `TypeError` sense gestionar a l'escoltador de la finestra, no un gest enganxat ni una alta. Tornar de `onMove` si `begin` no ha deixat `press` és la correcció, i és un nit.

### F7 — Perdre la captura ja no cancel·la — **Refine**: no és la regressió del judici 02

Els escoltadors de finestra són el que el veredicte 02 va confirmar, precisament perquè la pastilla es pot tornar a pintar. `pointerup` a la finestra no necessita la captura: si la pastilla desapareix i es deixa anar sobre una franja, el gest acaba i desa. Això és el comportament que l'especificació demana a les línies 43–45. Escoltar `lostpointercapture` per cancel·lar tornaria a tallar el gest en el moment en què Vue substitueix el node.

La captura es posa a la pastilla ([useDueDrag.ts:78](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:78)). Mentre la té, el `pointerup` es redirigeix a la pastilla i puja fins a la finestra. El `@pointerup.stop` del tirador ([planning.vue:672](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:672)) no el veu.

El forat que queda és estret. La captura ja s'ha perdut (el node ha marxat) i el dit es deixa anar sobre el tirador, que atura la propagació. L'escoltador de la finestra és en fase de bombolla i no el rep. El gest es queda fins a Esc o fins que la finestra perd el focus. No és el camí normal de deixar anar.

Correcció, si es fa: `pointerup` i `pointercancel` a la finestra en fase de captura, i treure'ls amb la mateixa opció. No cancel·lar per `lostpointercapture`. L'especificació ha de perdre aquesta paraula (Opus F5). P3.

### F8 — L'avís tapa el bloc nou — **Agree**, P2

La mateixa que l'F1 d'Opus. La captura fosca és el cas sencer; la clara, la línia de baix. La correcció és `scroll-margin-bottom`, no centrar a mà amb `preventScroll`: el navegador ja desplaça en enfocar, i el marge li diu fins on.

### F9 — Un avís pot interceptar «Planifica» dins el diàleg — **Refine**: P3

A 375×812, que és la captura, Cancel·la i Planifica queden per damunt de l'avís a les quatre imatges del diàleg. Ho veig a [mobile-light-4-planifica-dialog.png](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/v0.40.0/judge/03-code-ui-ux/shots/mobile-light-4-planifica-dialog.png). Dins un diàleg la pila no apuja els 4 rem ([ToastStack.vue:37](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/ToastStack.vue:37), la classe només si no hi ha `host`), així que l'avís seu al fons de la finestra. En una alçada de 667 px, o amb un títol que faci créixer el quadre, el botó pot caure-hi. El títol admet 300 caràcters. És un cas real i estret, no el del telèfon de les captures.

`pointer-events: none` a l'avís i `auto` al botó d'acció deixa passar el clic sense moure la pila ni tapar la capçalera. Reservar espai al quadre també val; és més gran.

### F10 — La còpia perd l'interval a la vora — **Refine**: P3

`place` posa `left/top` al punter ([useDueDrag.ts:138](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/composables/useDueDrag.ts:138)) i el CSS sempre desplaça 14 px avall a la dreta, o centra sobre el dit ([main.css:592](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/assets/css/main.css:592)). A la última columna el text pot sortir per la dreta; amb el dit, a l'esquerra, la meitat pot sortir. Sobre una columna, l'esborrany continua dient l'hora. No es desa un dia equivocat per això.

Limitar la posició a la finestra, i si no hi cap al costat del ratolí posar-la a l'altre, és la correcció. No és un P2.

### F11 — L'avís del diàleg no diu la tasca ni la persona — **Agree**, P3

L'especificació posa la frase amb el títol, i «per a {persona}» si és una altra, també al diàleg ([plan-due-tasks.md:47](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/specs/plan-due-tasks.md:47)). Arrossegar fa servir `dueDropped` / `dueDroppedFor` ([ca.json:923](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:923)). El diàleg passa `plannedAt`, que només té data i hora ([PlanTaskDialog.vue:40](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:40), [ca.json:943](/Users/polo/Documents/MinervaDS/minerva/whitespring/i18n/locales/ca.json:943)). Aquesta cadena ja era la del diàleg abans de la branca; el que és nou és que l'especificació en demana una de sola. El diàleg ja s'ha tancat quan surt l'avís, així que és l'única confirmació.

Fer servir la mateixa frase, amb el títol del formulari i el nom de l'opció triada. El composable ja ajunta les notes de conflicte.

### F12 — La prova no exercita la vençuda planificada — **Agree**, P3

La prova de [planning-create.spec.ts:366](/Users/polo/Documents/MinervaDS/minerva/whitespring/e2e/planning-create.spec.ts:366) comprova el text exacte i que la marca cau dins la pastilla, sobre «Preparar la retrospectiva», que venç avui i no porta «Vençuda». El P1 del judici 02 era «Vençuda» més l'hora. Treure `flex-wrap` pot deixar la prova verda si l'hora sola hi cap a 1280. La combinació s'ha mesurat a mà i avui cap; el forat és de cobertura.

Afegir una vençuda planificada un altre dia, a 1024 i a 1280, i la posició del botó a 1024. No és un defecte visible ara.

### F13 — Errors del diàleg i de la lectura sense el codi a la consola — **Agree**, P3

`dropDue` registra només `errorCode` ([planning.vue:424](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:424)). El `catch` del diàleg només fa `toasts.error` ([PlanTaskDialog.vue:45](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/components/PlanTaskDialog.vue:45)). `takenOn(date).catch(() => [])` ([planning.vue:458](/Users/polo/Documents/MinervaDS/minerva/whitespring/app/pages/planning.vue:458)) no registra res. L'especificació diu toast i el codi a la consola. La lectura fallida ha de continuar proposant l'inici de jornada; el registre no canvia això. El codi, sense la petició ni la tasca.

## Les meves, revisades

### F1 — L'esborrany es queda a la setmana nova — es manté, P3

És l'F5 d'Astra. La mantinc a P3 pel motiu d'allà: el POST no es mou de calendari.

### F2 — «Planifica» en càrrega sembla viu — la retiro

DaisyUI, a la capa `utilities`, pinta `.btn[aria-disabled=true]` amb el color al 20 % i `pointer-events: none`, també si és `btn-ghost`. `.muted` és a `@layer components` i perd. El botó es veu apagat i el clic de ratolí no hi arriba. El que queda de cert és la frase «espera» de l'especificació, que és l'F5 d'Opus: la pulsació no es recorda.

## Llista que considero real

| Sev. | Què | Correcció més petita |
|---|---|---|
| P2 | Al mòbil l'avís tapa el bloc nou (sencer a la captura fosca) i, 4 s, menja les deixades anar d'aquella banda. | `scroll-margin-bottom` a `.plan-block` sota 1024 px. Mentre `.due-dragging`, l'avís no és blanc del punter. Els avisos es queden sobre la barra. |
| P2 | Mentre el POST del venciment és en vol, es pot dibuixar o moure un bloc; el focus posterior pot copiar-lo amb `d`. | `pressed \|\| saving` a `onDown` i `onDayDown`. `showCreated` no enfoca si hi ha esborrany. |
| P2 | Després de «Planifica», `focusOn` desfà un canvi de dia fet durant la recàrrega, també si el bloc és d'una altra persona. | Copiar `viewNow()` en cridar `plan()`. Enfocar només si `[data-block]` hi és. |
| P2 | Des de Tasques, un responsable que és agent surt com a identificador i desar respon 400. | Reservar l'identificador fora de la llista només amb `userName`. Mai mostrar l'id. |
| P2 | Amb la lletra arrel ≠ 16 px, a la franja entre 767 px i `48rem`, deixar anar desa un altre dia i l'esborrany no es veu. A 16 px no passa. | `@media (width < 48rem)` per a `--plan-cols` i `--plan-first`. |
| P3 | L'esborrany del POST es pinta a la setmana o la persona noves. | En canviar de context, buidar `task` i `day` encara que `saving` segueixi. |
| P3 | L'esborrany del venciment retalla el títol. | Només l'interval a la capsa. |
| P3 | L'especificació encara diu `lostpointercapture` i que «Planifica» espera. | Treure la captura perduda. Dir que la pulsació no es fa i cal tornar-hi. |
| P3 | JSDoc orfe i dos `HOLD_MS`. | Esborrar la línia 364. Una sola constant. |
| P3 | Al mòbil, l'avís cobreix la barra de desar d'una plantilla. | Pujar aquella barra, o una variable que la pila llegeixi. No moure tots els avisos a dalt. |
| P3 | `begin` que cancel·la i després `Object.assign(press)`. | Tornar si ja no hi ha `press`. |
| P3 | Amb la captura ja perduda, `@pointerup.stop` del tirador no arriba a la finestra. | Escoltar `pointerup` i `pointercancel` en fase de captura. |
| P3 | L'avís del diàleg no diu tasca ni persona. | La mateixa frase que en deixar anar. |
| P3 | L'e2e de la marca no porta «Vençuda». | Una vençuda planificada, a 1024 i 1280. |
| P3 | El diàleg i `takenOn` no registren el codi. | `console.error` només amb el codi. La lectura fallida segueix igual. |
| P3 | La còpia pot sortir de la finestra a la vora. | Limitar-la a la finestra; si no hi cap, a l'altre costat del punter. |
| P3 | En una alçada curta o un títol llarg, l'avís pot quedar sobre el botó del diàleg. | `pointer-events: none` a l'avís, `auto` al seu botó. |

Fora de la llista: el nom tallat a 1280 (l'especificació i el judici 02 ja ho van triar) i el botó «Planifica» que semblava viu (DaisyUI ja l'apaga).

## Notes

| Conjunt | Nota | Què falta per a un 9 |
|---|---:|---|
| Escriptori clar | 8,5 | L'esborrany amb només l'hora, que hi càpiga. El nom a dues línies a 1280 és el límit ja acceptat. |
| Escriptori fosc | 8,5 | El mateix. El rosa de «Vençuda», l'esborrany discontinu i l'avís de sorra es llegeixen. |
| Mòbil clar | 8 | La barra és lliure i el bloc de les 11:00 es llegeix; l'avís encara en cobreix la línia de baix. |
| Mòbil fosc | 7,5 | El bloc de les 13:00 que l'avís anuncia queda sencer a sota. En repòs, el nom i l'hora es llegeixen sencers. |
