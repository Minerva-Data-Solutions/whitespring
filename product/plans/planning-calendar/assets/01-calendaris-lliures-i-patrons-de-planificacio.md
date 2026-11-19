# 01 · Calendaris lliures i patrons de planificació

Recerca feta el 2026-11-19 per al tiquet
[01-calendaris-lliures-i-patrons-de-planificacio](../decisions/01-calendaris-lliures-i-patrons-de-planificacio.md).
Fonts primàries: registre npm (versions, dates, llicències i dependències llegides del `package.json` publicat),
fitxers `LICENSE` dels paquets descarregats del registre (només per llegir-los, fora del repositori), README i
documentació oficial, centres d'ajuda de Google, Microsoft, Notion i Motion, i la WCAG 2.2. Les mides surten de
l'API de bundlephobia (minificat + gzip). On només hi ha l'extracte del cercador es marca *(extracte)*; el que no
s'ha pogut comprovar porta **NO VERIFICAT**. No s'ha instal·lat res al repositori ni s'ha obert cap compte: la
interfície de les eines comercials no s'ha provat, tot surt de la seva documentació.

Per al teclat i l'accessibilitat, a més de la documentació, s'ha fet una **inspecció del codi publicat** de cada
paquet (cercar `keydown`, `Arrow*`, `tabindex`, `aria-*`). És una aproximació: diu què hi ha al codi, no com es
comporta amb un lector de pantalla.

## Pregunta

Quines biblioteques de calendari lliures per a Vue 3 (o sense marc) serveixen per a la Planificació, amb quina
llicència real (també de les dependències i dels mòduls de pagament), mida, manteniment, zones horàries i canvi
d'hora, arrossegar per crear, moure i redimensionar, accessibilitat amb teclat i lector, i mòbil? Com resolen Google
Calendar, Outlook, Notion Calendar i Motion crear arrossegant i l'alternativa de teclat?

## Resum

- **Cap biblioteca lliure fa el que ja fa la nostra graella amb el teclat.** FullCalendar només fa els esdeveniments
  focusables (`eventInteractive`); EventCalendar, només Retorn/Espai per «clicar»; vue-cal 5 no té ni un `tabindex`
  ni un `aria-*` al codi publicat. Cap documenta moure, redimensionar o crear amb el teclat. Les fletxes, Maj+↑↓ i
  `d` de `planning.vue` s'haurien de tornar a construir a sobre de qualsevol biblioteca.
- **FullCalendar 7.1.5** (2026-11-12): nucli i vistes setmanals **MIT**, estil nou amb temes i mode fosc, zones IANA
  sense connector (Temporal). Però la vista de **persones en columnes** (`resource-timegrid`, ara
  `@fullcalendar/vue3-scheduler`) és **comercial** (des de 480 $). Ja no hi ha opció GPL per al Premium.
- **Schedule-X 4.9.1**: el nucli és MIT, però des de la v4 **arrossegar, redimensionar, crear arrossegant**, el modal
  d'edició i la vista de recursos són **Premium** (`@sx-premium/*`, 479 €/any). Sense això, és un calendari de
  només lectura. Les versions MIT 3.7.3 de `drag-and-drop`/`resize` queden congelades a la v3.
- **EventCalendar (vkurko) 5.20.0** (2026-11-18): la millor opció lliure. **MIT** sencer, vistes de recursos
  (`ResourceTimeGrid`) gratuïtes, `selectable` (crear arrossegant), `snapDuration`, IANA amb canvi d'hora, mantenir
  premut al tàctil, variables CSS `--ec-*` i tema fosc. És Svelte per dins (porta el runtime de Svelte, MIT); per a
  Vue cal muntar-lo a mà. Teclat: només Retorn/Espai.
- **vue-cal 5** continua en **RC** (`5.0.1-rc.46`, 2026-05-26; l'estable 4.10.2 és del gener del 2025). Té
  `editableEvents.create`, `snapToInterval` i `schedules` (persones en columnes) gratis, però **zero accessibilitat**
  al codi i sense zones horàries fins a l'estable.
- **DayPilot Lite 6.2.0**: Apache-2.0, crear/moure/redimensionar, però el **Calendar no suporta tàctil a Lite**
  (només Pro), recursos «parcials» i 105 kB gzip.
- **Toast UI Calendar**: **arxivat** el 2026-09-02, darrera versió 2.1.3 del 2022, embolcall Vue només per a Vue 2.
  **Qalendar**: deprecat pel seu autor en favor de Schedule-X. Descartats.
- **Crear arrossegant a Google Calendar**: es prem i s'arrossega avall; en deixar anar surt una **finestra ràpida**
  amb el títol i «Desa»; els detalls van a una pàgina a part. Clicar una franja buida fa el mateix amb la durada per
  defecte. Teclat: `c` crea (cal activar les dreceres).
- **Motion** distingeix el que s'arrossega: per defecte una **tasca d'hora fixa**, o un esdeveniment si es tria
  «Create Event». És el model més semblant al nostre (un bloc sempre és d'una tasca).
- **WCAG 2.5.7 (AA)**: cal una via d'**un sol punter sense arrossegar**; el teclat sol **no** la compleix. Clicar una
  franja buida i omplir un formulari (el que ja tenim) sí que la compleix.
- **Proposta**: **millorar la graella pròpia** i no adoptar cap biblioteca ara. Afegir-hi crear arrossegant amb una
  finestra ràpida per triar la tasca, un cursor de franja amb el teclat (`n` crea) i una passada visual. Si el
  propietari prefereix una biblioteca, l'única que encaixa amb la llicència i les persones en columnes és
  **EventCalendar 5.20.0**, assumint que el teclat el fem nosaltres.

## Biblioteques

### FullCalendar

- **Versió**: `@fullcalendar/vue3` i `@fullcalendar/core` **7.1.5**, publicades el 2026-11-12; la 6.1.22 queda com a
  `legacy` (2026-10-16) ([npm `@fullcalendar/core`](https://registry.npmjs.org/@fullcalendar/core)). La 7.0 va sortir
  cap al juny del 2026 i la 7.1 cap al setembre (inferit del post del 2026-10-05,
  [blog](https://fullcalendar.io/blog/2026/10/new-look-new-major-release)).
- **Llicència**: MIT al `package.json` i al `LICENSE.md` de `@fullcalendar/vue3`, `@fullcalendar/core` i
  `@full-ui/headless-calendar` («MIT License, Copyright (c) 2026 Adam Shaw», llegit al paquet). Dependències:
  `preact` (MIT), `temporal-polyfill` 1.0.8 (MIT) → `temporal-spec` (Apache-2.0) i `temporal-utils` (MIT)
  ([npm](https://registry.npmjs.org/temporal-polyfill)). Tot compatible.
- **Pagament**: les vistes Timeline, **Vertical Resource View** (persones en columnes) i la impressió són Premium,
  amb «Stock commercial license», des de 480 $ per a 1–10 desenvolupadors; l'única llicència oberta citada és la MIT
  del nivell estàndard ([pricing](https://fullcalendar.io/pricing)). A npm, `@fullcalendar/vue3-scheduler` 7.1.5 porta
  `SEE LICENSE IN LICENSE.md` ([npm](https://registry.npmjs.org/@fullcalendar/vue3-scheduler)).
- **Paquets v7**: els connectors estàndard passen a `@fullcalendar/vue3/*` (`/timegrid`, `/interaction`…), ESM
  només; Vue 2 desapareix ([upgrading-from-v6](https://fullcalendar.io/docs/upgrading-from-v6)). Comprovat al paquet:
  `@fullcalendar/vue3` 7.1.5 exporta `interaction`, `timegrid`, `daygrid`, `list` i `themes/`.
- **Mida**: 42 kB gzip `@fullcalendar/vue3` (sense comptar `timegrid`, `interaction` ni el polyfill de Temporal)
  ([bundlephobia](https://bundlephobia.com/api/size?package=@fullcalendar/vue3@7.1.5)).
- **Zones**: `timeZone: 'Europe/Andorra'` funciona sense connector a la v7; per a dates en la zona del calendari
  recomana Temporal ([timeZone](https://fullcalendar.io/docs/timeZone)). El canvi d'hora no es descriu: **NO
  VERIFICAT**.
- **Crear arrossegant**: `selectable: true` + connector `interaction`; el callback `select` rep `start`/`end`
  ([selectable](https://fullcalendar.io/docs/selectable), [select](https://fullcalendar.io/docs/select-callback)).
  `snapDuration` i `selectLongPressDelay` existeixen, però no s'han llegit a la doc v7: **NO VERIFICAT** en detall.
- **Teclat i lector**: «any interactive element can be focused with the tab key»; WAI-ARIA i `eventInteractive` per
  fer els esdeveniments tabulables; res sobre crear o moure amb el teclat
  ([accessibility](https://fullcalendar.io/docs/accessibility)). La v7 posa `role="button"` als esdeveniments
  clicables i millora la semàntica de taula ([upgrading-from-v6](https://fullcalendar.io/docs/upgrading-from-v6)). Al
  codi publicat hi ha 2 `keydown` i cap tecla de fletxa.
- **Temes**: Monarch, Forma, Breezy, Pulse i Classic, mode fosc a tots, Tailwind suportat, variables CSS
  reanomenades ([upgrading-from-v6](https://fullcalendar.io/docs/upgrading-from-v6)).

### Schedule-X

- **Versió**: `@schedule-x/calendar` **4.9.1** (2026-09-29), `@schedule-x/vue` 4.1.0 (2026-03-04), MIT al registre;
  peers `preact`, `@preact/signals` (MIT) i `temporal-polyfill`
  ([npm](https://registry.npmjs.org/@schedule-x/calendar), [npm vue](https://registry.npmjs.org/@schedule-x/vue)).
- **Pagament**: des de la v4, `drag-and-drop` i `resize` passen a `@sx-premium/*` i la vista de recursos també és
  Premium; «displaying» és gratuït i «interacting» és de pagament
  ([blog v4](https://schedule-x.dev/blog/schedule-x-v4)). La doc marca ⭐ Drag and Drop, Resize, **Drag to create**,
  Interactive Event Modal, Sidebar i Resource scheduler; Timezone Select és gratuït. 479 €/any o 999 € de per vida
  per a 2–3 desenvolupadors ([premium](https://schedule-x.dev/premium),
  [drag-and-drop](https://schedule-x.dev/docs/calendar/plugins/drag-and-drop)). Les darreres versions MIT de
  `@schedule-x/drag-and-drop` i `@schedule-x/resize` són la 3.7.3 (2026-01-14); `resize` no declara llicència al
  `package.json`, però el `LICENSE` del paquet és MIT ([npm](https://registry.npmjs.org/@schedule-x/resize)).
- **Mida**: 39 kB gzip el nucli ([bundlephobia](https://bundlephobia.com/api/size?package=@schedule-x/calendar@4.9.1)).
- **Zones**: Temporal des de la v3, amb zones IANA ([temporal](https://schedule-x.dev/docs/calendar/temporal),
  [blog v3](https://schedule-x.dev/blog/schedule-x-v3-temporal-api) *(extracte)*).
- **Teclat**: no s'ha trobat doc d'accessibilitat (la URL `/docs/calendar/accessibility` dona 404). Al codi hi ha
  `aria-live`, `tabIndex` i fletxes, probablement del selector de dates: **NO VERIFICAT**.
- **Valoració**: sense Premium no es pot ni moure un bloc. Descartat per llicència.

### EventCalendar (vkurko/calendar)

- **Versió**: `@event-calendar/core` **5.20.0**, 2026-11-18, MIT; única dependència `svelte` 5 (MIT)
  ([npm](https://registry.npmjs.org/@event-calendar/core)). Des de la 4.0 tots els connectors viuen dins de `core`; la
  5.0 (2025-12-10) passa a CSS Grid; la 5.1 afegeix `snapDuration`
  ([CHANGELOG](https://github.com/vkurko/calendar/blob/master/CHANGELOG.md)). Publicació gairebé setmanal.
- **Llicència**: MIT; connectors DayGrid, List, TimeGrid, **ResourceTimeGrid**, ResourceTimeline i Interaction, tots
  al mateix repositori i llicència ([README](https://github.com/vkurko/calendar)). Les persones en columnes són
  gratuïtes.
- **Mida**: «about 39 KB» Brotli el bundle complet ([README](https://github.com/vkurko/calendar)).
- **Vue**: no hi ha component oficial; ofereix mòdul JS, component Svelte i bundle autònom
  ([README](https://github.com/vkurko/calendar)). Es munta amb `createCalendar(el, plugins, options)` en un
  `onMounted` (embolcall propi d'unes desenes de línies; **NO VERIFICAT** amb Nuxt SSR, caldria `<ClientOnly>`).
- **Zones**: `timeZone` accepta `local`, `UTC`, desplaçament o nom IANA, amb canvi d'hora
  ([README](https://github.com/vkurko/calendar)).
- **Crear, moure, redimensionar**: `selectable` + `select(start, end)`, `editable`, `snapDuration`
  ([README](https://github.com/vkurko/calendar), [CHANGELOG](https://github.com/vkurko/calendar/blob/master/CHANGELOG.md)).
- **Tàctil**: `longPressDelay` (1000 ms per defecte), `eventLongPressDelay`, `selectLongPressDelay`
  ([README](https://github.com/vkurko/calendar)).
- **Teclat i lector**: v2.5.0 «events are now accessible from the keyboard» i `dayHeaderAriaLabelFormat`
  ([CHANGELOG](https://github.com/vkurko/calendar/blob/master/CHANGELOG.md)). Al codi, `lib/a11y.js` només fa
  `keyEnter` (Retorn o Espai = clic). Res de moure ni crear amb el teclat.
- **Temes**: 32 variables `--ec-*` al CSS publicat (comprovat); tema fosc amb la classe `ec-auto-dark` des de la
  2.4.1 ([CHANGELOG](https://github.com/vkurko/calendar/blob/master/CHANGELOG.md)). Contingut propi per
  esdeveniment amb `eventContent` ([README](https://github.com/vkurko/calendar)).

### vue-cal

- **Versió**: `latest` és la **4.10.2** (2025-01-11, repositori `vue-cal-v4`); la v5 és `next`,
  **5.0.1-rc.46** (2026-05-26), MIT, peer `vue ^3.5.11`, sense dependències
  ([npm](https://registry.npmjs.org/vue-cal)). El README diu que l'estable arribarà «when the timezone work merges»
  ([GitHub](https://github.com/antoniandre/vue-cal)).
- **Funcions (llegides al `vue-cal.d.ts` de la RC)**: `editableEvents: { drag, resize, create, delete }`,
  `eventCreateMinDrag`, `snapToInterval`, `schedules` («Split a day in different persons/rooms»), `dark`, variables
  `--vuecal-*`. Persones en columnes, gratis.
- **Mida**: 26 kB gzip ([bundlephobia](https://bundlephobia.com/api/size?package=vue-cal@5.0.1-rc.46)).
- **Teclat i lector**: al bundle `vue-cal.es.js` de la RC no hi ha cap `aria-*`, `tabindex` ni `keydown`
  (comprovat). No hi ha zones horàries fins a l'estable.
- **Valoració**: l'API és la que més s'assembla al que volem, però és RC des de fa mesos i sense accessibilitat.

### DayPilot Lite

- **Versió**: `@daypilot/daypilot-lite-vue` **6.2.0** (2026-10-22), **Apache-2.0**, peer `vue >=3.0.0`, depèn de
  `@daypilot/daypilot-lite-javascript` 6.2.0 (Apache-2.0, sense dependències)
  ([npm](https://registry.npmjs.org/@daypilot/daypilot-lite-vue)). El codi font no és a npm amb repositori declarat.
- **Funcions**: Calendar (dia/setmana i vista de recursos), Scheduler, Month; crear seleccionant un interval,
  moure, redimensionar, ajust a la graella, temes foscos
  ([open-source](https://javascript.daypilot.org/open-source/)).
- **Lite vs Pro**: per al Calendar, «Touch devices: No Support» a Lite, recursos «Partial Support»; la validació en
  temps real durant l'arrossegament és Pro ([feature matrix](https://javascript.daypilot.org/feature-matrix/),
  [open-source](https://javascript.daypilot.org/open-source/)).
- **Mida**: 105 kB gzip
  ([bundlephobia](https://bundlephobia.com/api/size?package=@daypilot/daypilot-lite-javascript@6.2.0)).
- **Teclat**: només s'esmenta el focus dels diàlegs ([open-source](https://javascript.daypilot.org/open-source/));
  zones horàries no documentades: **NO VERIFICAT**.
- **Valoració**: sense tàctil al Calendar, falla el mòbil. Descartat.

### Toast UI Calendar

- `@toast-ui/calendar` **2.1.3** (2022-08-16), MIT; `@toast-ui/vue-calendar` 2.1.3 amb peer **`vue ^2.6.14`**
  ([npm](https://registry.npmjs.org/@toast-ui/vue-calendar)). Repositori **arxivat el 2026-09-02**
  ([GitHub](https://github.com/nhn/tui.calendar)). Dependències: `isomorphic-dompurify` (MIT) → `dompurify`
  `(MPL-2.0 OR Apache-2.0)`, utilitzable sota Apache ([npm](https://registry.npmjs.org/dompurify)). 81 kB gzip
  ([bundlephobia](https://bundlephobia.com/api/size?package=@toast-ui/calendar@2.1.3)). Descartat.

### Qalendar

- `qalendar` 3.9.0 (2024-10-11), MIT, depèn de Font Awesome ([npm](https://registry.npmjs.org/qalendar)). «This
  library is no longer maintained» i remet a Schedule-X ([GitHub](https://github.com/tomosterlund/qalendar)).
  Descartat.

### Altres

- `vue-simple-calendar` 7.3.1 (2026-11-19, MIT) és només vista de mes ([npm](https://registry.npmjs.org/vue-simple-calendar)).
- Mobiscroll, Bryntum, Syncfusion, DevExtreme i MUI Scheduler són comercials o només React; no entren per llicència
  (no s'han analitzat: **NO VERIFICAT** en detall).

## Comparativa

| | FullCalendar 7.1.5 | Schedule-X 4.9.1 | EventCalendar 5.20.0 | vue-cal 5 RC | DayPilot Lite 6.2.0 | Graella pròpia (v0.14.0) |
|---|---|---|---|---|---|---|
| Llicència del que caldria | MIT (setmana) / **comercial** (persones) | **comercial** per interactuar | MIT | MIT | Apache-2.0 | Apache-2.0 (nostra) |
| Darrera versió | 2026-11-12 | 2026-09-29 | 2026-11-18 | RC 2026-05-26 | 2026-10-22 | — |
| Mida (gzip) | 42 kB + timegrid + Temporal | 39 kB | ~39 kB (Brotli) | 26 kB | 105 kB | 376 línies |
| Vue 3 | component oficial | component oficial | embolcall propi | component | component | nativa |
| Zona IANA ≠ navegador | sí (Temporal) | sí (Temporal) | sí, amb canvi d'hora | no fins a l'estable | NO VERIFICAT | sí (`useTz`) |
| Crear arrossegant | `selectable` | Premium | `selectable` | `create` | sí | **no** |
| Moure/redimensionar amb ajust | sí | Premium | `snapDuration` | `snapToInterval` | sí | sí (15 min) |
| Teclat: moure, redimensionar | no | Premium / NO VERIFICAT | no | no | no | **sí** |
| Teclat: crear | no | no | no | no | no | formulari |
| Lector (ARIA documentat) | sí, bàsic | NO VERIFICAT | bàsic | cap | diàlegs | rols i etiquetes propis |
| Tàctil | sí (llarg) | Premium | mantenir premut | NO VERIFICAT | **no** (Calendar) | mantenir premut + dia a dia |
| Variables CSS / fosc | sí / sí | 5 vars / NO VERIFICAT | `--ec-*` / sí | `--vuecal-*` / sí | temes / sí | DaisyUI |
| Persones en columnes | **Premium** | **Premium** | gratis | gratis (`schedules`) | parcial | no (selector de persona) |

## Crear arrossegant en eines comparables

- **Google Calendar (ordinador)**: clicar una franja buida obre una finestra amb el títol i «Desa»; per a un
  esdeveniment més llarg, s'arrossega avall mentre se selecciona; «Create → Event» porta al formulari complet
  ([crear un esdeveniment](https://support.google.com/calendar/answer/72143?hl=en);
  l'arrossegament, [72143](https://support.google.com/calendar/answer/72143?co=GENIE.Platform%3DDesktop&hl=en)
  *(extracte)*). Al mòbil es toca una hora i s'arrosseguen els cercles de dalt i baix per canviar la durada
  *(extracte)*.
- **Google Calendar (teclat)**: cal activar «Enable keyboard shortcuts»; `c` crea, `e` obre, Supr esborra, `z`
  desfà, `j`/`n` i `t` naveguen, `d`/`w`/`m` canvien la vista, `?` mostra la llista
  ([dreceres](https://support.google.com/calendar/answer/37034?hl=en)). La pàgina de crear parla de Maj+C
  ([72143](https://support.google.com/calendar/answer/72143?hl=en)): les dues pàgines no coincideixen.
- **Outlook**: clic dret en una franja → «New Appointment», o doble clic en una zona buida; Ctrl+N al calendari,
  Ctrl+Maj+A des de qualsevol vista; per defecte comença a l'hora o a la mitja hora
  ([crear una cita](https://support.microsoft.com/en-us/outlook/create-or-schedule-an-appointment) *(extracte)*,
  [dreceres](https://support.microsoft.com/en-us/accessibility/outlook/keyboard-shortcuts-for-outlook) *(extracte)*).
  Arrossegar per crear a Outlook: **NO VERIFICAT**.
- **Notion Calendar (Cron)**: es selecciona una franja i s'hi escriuen els detalls; arrossegant per diversos dies es
  crea un esdeveniment llarg; al mòbil, el botó + ([gestionar
  esdeveniments](https://www.notion.com/help/manage-your-calendars-and-events) *(extracte)*). Dreceres: `?` les
  mostra totes i es poden cercar ([dreceres](https://www.notion.com/help/notion-calendar-keyboard-shortcuts)); la
  llista no és pública.
- **Motion**: arrossegar sobre una franja crea una **tasca d'hora fixa** que la planificació automàtica respecta; per
  fer un esdeveniment, es tria «Create Event» després d'arrossegar; també es pot arrossegar una tasca de la llista al
  calendari ([tasques](https://www.usemotion.com/help/project-management/task/tasks-how-to-guide) *(extracte)*,
  [esdeveniments](https://www.usemotion.com/help/project-management/meeting-events/meeting-events-how-to-guide)
  *(extracte)*).

**Patró comú**: deixar anar no obre el formulari complet. Hi ha un **bloc provisional** a la franja i una **finestra
ràpida ancorada** amb el mínim (títol o tasca) i «Desa»; «Més opcions» porta als detalls. Esc l'anul·la. Clicar sense
arrossegar fa el mateix amb una durada per defecte. Al mòbil, tocar i després ajustar la durada.

## Accessibilitat

- **WCAG 2.5.7 Dragging Movements (AA)**: tot el que es fa arrossegant s'ha de poder fer amb un sol punter sense
  arrossegar; l'equivalent de teclat no basta, perquè qui fa servir una pantalla tàctil pot no tenir teclat.
  Exemples: dibuixar un rectangle clicant una cantonada i després l'oposada; moure ítems amb menú emergent o botons.
  Tècnica suficient G219; fallada F108
  ([Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)). Aplicat al calendari
  (inferència nostra): clicar una franja → formulari amb inici i durada compleix crear; el diàleg d'edició amb hores
  compleix moure i redimensionar. Ja ho tenim.
- **ARIA grid (APG)**: un `grid` té una sola parada de tabulació i el focus es mou amb fletxes (Inici/Fi, RePàg/AvPàg,
  Ctrl+Inici/Fi); Maj+fletxes amplien la selecció; Retorn o F2 entren a la cel·la i Esc en surten
  ([APG grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)). L'APG no té cap exemple de calendari d'hores: el
  patró d'una graella setmanal és adaptació nostra.
- **Bones pràctiques que en surten**: cursor de franja amb focus visible (24 px mínim, A19), anunci en regió viva de
  l'hora i la durada mentre es mou o s'amplia, tornar el focus al bloc creat, `aria-keyshortcuts` (ja ho fem).

## Proposta per a Whitespring

**Millorar la graella pròpia (INICIAL).** Raons:

1. **El teclat és el que tenim de millor i cap biblioteca el té.** Adoptar FullCalendar o EventCalendar vol dir
   reescriure les fletxes, Maj+↑↓, `d`, Supr i Retorn a sobre del seu DOM, sense API pública per moure el focus entre
   esdeveniments. Perdríem les proves e2e de teclat (A19) i les hauríem de refer.
2. **Llicència**: les dues opcions conegudes posen la vista de persones en columnes (FullCalendar) o tota la
   interacció (Schedule-X) en mòduls de pagament. Fora de l'abast.
3. **El que ens fa falta és petit**: crear arrossegant i una passada visual. Ocupació del calendari connectat,
   càrrega per dia, avís de solapament, colors per projecte, el dia a dia del mòbil i el trencament de blocs que
   passen la mitjanit ja hi són; amb una biblioteca, tot això s'hauria de tornar a encaixar (fons d'ocupació com a
   «background events», etc.).

**Què afegir:**

- **Crear arrossegant (punter)**: `pointerdown` en una franja buida (no en un bloc) inicia un bloc provisional ajustat
  a 15 min; es mou amb el punter (també cap amunt); llindar de 4–6 px per distingir-ho d'un clic. Al tàctil, mantenir
  premut (com ja fem per moure) per no trencar el desplaçament.
- **En deixar anar**: finestra ràpida ancorada al bloc provisional amb un **cercador de tasques** (combobox amb les
  recents i les del projecte) i l'hora «dl. 10:00–11:30», per a la persona que es mira; Retorn crea (`POST
  /api/v1/planned-blocks`, amb `Idempotency-Key`), «Més opcions» obre el diàleg actual, Esc anul·la. Si se solapa
  amb un bloc o amb l'ocupació, es crea igual i es marca com ara (avís, no bloqueig).
- **Sense arrossegar (2.5.7)**: clicar una franja buida obre la mateixa finestra ràpida amb una durada per defecte
  (1 h) i un selector de durada; és el que ja passa amb el formulari, però més lleuger.
- **Teclat**: la regió de la graella es converteix en un cursor de franja (una parada de tabulació): fletxes ↑↓ 15
  min, ←→ dia, Maj+↓ amplia la selecció, `n` o Retorn obren la finestra ràpida amb aquell interval, Esc surt; Tab
  salta als blocs, que mantenen les dreceres d'ara. Anunci en regió viva («dimarts 10:00–11:00»). `n` (no `c`)
  perquè no xoqui amb les dreceres globals: **INICIAL**, a decidir al tiquet 04.
- **Aspecte**: línia de l'hora actual, franges laborables marcades, hores més llegibles, blocs amb vora de color del
  projecte i text de dues línies (tasca · projecte), cantonades i ombres del tema DaisyUI, mode fosc amb els tokens
  existents. És el que el propietari percep com a «bonic»; tiquet 05.

**Riscos**: mantenir el codi de punter i tàctil nosaltres (ja ho fem); la finestra ràpida ha de gestionar bé el focus
i el lector (patró `dialog` no modal o `combobox`); proves e2e noves per al cursor de franja.

**Si el propietari vol una biblioteca igualment**: **EventCalendar 5.20.0** (MIT, ~39 kB, persones en columnes
gratis, IANA, `selectable` + `snapDuration`, mantenir premut, `--ec-*` i fosc). Cal: embolcall Vue propi dins
`<ClientOnly>`, l'ocupació com a esdeveniments de fons, colors per projecte amb `eventContent`, i **tot el teclat
nostre** a sobre (moure, redimensionar, copiar, crear). Es perd la garantia actual d'A19 fins a refer-la, i depenem
d'un sol mantenidor (actiu: versions setmanals). FullCalendar només si n'hi ha prou amb una persona alhora (la vista
de persones és de pagament).

## Fonts

- npm: [@fullcalendar/core](https://registry.npmjs.org/@fullcalendar/core) ·
  [@fullcalendar/vue3-scheduler](https://registry.npmjs.org/@fullcalendar/vue3-scheduler) ·
  [temporal-polyfill](https://registry.npmjs.org/temporal-polyfill) ·
  [@schedule-x/calendar](https://registry.npmjs.org/@schedule-x/calendar) ·
  [@schedule-x/vue](https://registry.npmjs.org/@schedule-x/vue) ·
  [@schedule-x/resize](https://registry.npmjs.org/@schedule-x/resize) ·
  [@event-calendar/core](https://registry.npmjs.org/@event-calendar/core) ·
  [vue-cal](https://registry.npmjs.org/vue-cal) ·
  [@daypilot/daypilot-lite-vue](https://registry.npmjs.org/@daypilot/daypilot-lite-vue) ·
  [@toast-ui/vue-calendar](https://registry.npmjs.org/@toast-ui/vue-calendar) ·
  [dompurify](https://registry.npmjs.org/dompurify) · [qalendar](https://registry.npmjs.org/qalendar) ·
  [vue-simple-calendar](https://registry.npmjs.org/vue-simple-calendar)
- FullCalendar: [pricing](https://fullcalendar.io/pricing) ·
  [upgrading-from-v6](https://fullcalendar.io/docs/upgrading-from-v6) ·
  [accessibility](https://fullcalendar.io/docs/accessibility) · [timeZone](https://fullcalendar.io/docs/timeZone) ·
  [selectable](https://fullcalendar.io/docs/selectable) · [select](https://fullcalendar.io/docs/select-callback) ·
  [blog v7](https://fullcalendar.io/blog/2026/10/new-look-new-major-release)
- Schedule-X: [premium](https://schedule-x.dev/premium) · [blog v4](https://schedule-x.dev/blog/schedule-x-v4) ·
  [drag-and-drop](https://schedule-x.dev/docs/calendar/plugins/drag-and-drop) ·
  [temporal](https://schedule-x.dev/docs/calendar/temporal)
- EventCalendar: [README](https://github.com/vkurko/calendar) ·
  [CHANGELOG](https://github.com/vkurko/calendar/blob/master/CHANGELOG.md)
- vue-cal: [GitHub](https://github.com/antoniandre/vue-cal) · DayPilot:
  [open-source](https://javascript.daypilot.org/open-source/) ·
  [feature matrix](https://javascript.daypilot.org/feature-matrix/) · Toast UI:
  [GitHub](https://github.com/nhn/tui.calendar) · Qalendar: [GitHub](https://github.com/tomosterlund/qalendar)
- Mides: API de bundlephobia (`https://bundlephobia.com/api/size?package=…`), consultada el 2026-11-19.
- Google: [crear](https://support.google.com/calendar/answer/72143?hl=en) ·
  [dreceres](https://support.google.com/calendar/answer/37034?hl=en) · Microsoft:
  [crear una cita](https://support.microsoft.com/en-us/outlook/create-or-schedule-an-appointment) ·
  [dreceres](https://support.microsoft.com/en-us/accessibility/outlook/keyboard-shortcuts-for-outlook) · Notion:
  [esdeveniments](https://www.notion.com/help/manage-your-calendars-and-events) ·
  [dreceres](https://www.notion.com/help/notion-calendar-keyboard-shortcuts) · Motion:
  [tasques](https://www.usemotion.com/help/project-management/task/tasks-how-to-guide) ·
  [esdeveniments](https://www.usemotion.com/help/project-management/meeting-events/meeting-events-how-to-guide)
- W3C: [Understanding 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) ·
  [APG grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)
