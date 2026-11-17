# 01 · Llistes diàries i objectius en eines comparables

Recerca feta el 2026-11-17 per al tiquet
[01-llistes-i-objectius-en-eines-comparables](../decisions/01-llistes-i-objectius-en-eines-comparables.md).
Fonts primàries (centres d'ajuda, documentació i referència d'API oficials). On només hi ha un extracte del cercador,
un fòrum o un blog, es diu; el que no s'ha pogut comprovar porta **NO VERIFICAT**. Les pàgines d'ajuda d'Asana
(`help.asana.com/s/…`) es pinten amb JavaScript i no es deixen llegir; per a Asana s'ha fet servir la referència
d'API i, on es diu, extractes *(extracte)*.

## 1. Llista per dies i arrossegament del que no s'ha fet

| Eina | Llista del dia | Què passa amb el que no s'ha fet | Marca | Ordre dins del dia |
|------|----------------|----------------------------------|-------|--------------------|
| Things 3 | **Today**: hi entra el que té data d'inici, venciment o repetició d'avui; secció **This Evening** al final. **Upcoming**: dies futurs (els 7 propers per separat); data d'inici futura = amagat fins aquell dia | **Es queda a Today**: no es mou sol ni es marca; cal reprogramar-ho a mà | Cap documentada | Manual (arrossegar); opcionalment agrupat per projecte o àrea |
| Todoist | **Today** amb una secció **Overdue** separada; **Upcoming** per dies | **Manual**: botó **Reschedule** que mou tots els vençuts alhora (o un per un). Cap moviment automàtic documentat (una automatització beta «vençut → avui» només en extracte: NO VERIFICAT) | Secció «Overdue» | Manual per defecte; ordenar/agrupar per projecte, data o prioritat és opcional |
| Microsoft To Do | **My Day**: es buida **cada nit**; les tasques afegides continuen vivint a la seva llista | No es copia: la tasca torna a la seva llista i es **suggereix** l'endemà (suggeriments: venç avui o més tard, vençudes, «afegides a My Day i no fetes») | Al panell de suggeriments, no a la llista | No documentat (només «per importància») |
| Sunsama | Columna per dia; planificació diària guiada (ara amb un agent que proposa i ordena) | **Automàtic a mitjanit**; opció per fer-ho a la planificació del vespre i triar què passa; posició configurable (dalt o baix); es pot limitar per prioritat | **Cercle numerat amb els dies seguits arrossegats** | Manual (o el que proposa l'agent) |
| Akiflow | **Today**; rituals de planificació i tancament diari i setmanal | **Automàtic**: passa al dia següent | **Vençuts al principi**, amb una insígnia vermella «2d ago»; vençut = 1 h després del final previst | `Shift S`: data, prioritat, projecte o venciment |
| Linear | **Cycles** de 1–8 setmanes (no dies) | **Automàtic** al cicle següent; no es poden deixar en un cicle tancat; els de backlog o cancel·lats no passen | Cap documentada (NO VERIFICAT) | — |
| Notion | No hi ha llista diària nativa; plantilles recurrents (diària, setmanal…) | Cap arrossegament natiu de llistes diàries; només als **Sprints** (en acabar: al sprint següent, al backlog o quedar-s'hi) | — | — |
| Basecamp | Llistes de to-dos per projecte; «My Tasks» personal | No hi ha arrossegament (NO VERIFICAT, cap menció) | — | Manual |

Fonts:
- Things, Today / This Evening / Upcoming, dates d'inici i venciments, «If you aren't able to finish everything, you
  can easily reschedule»: https://culturedcode.com/things/support/articles/4001304/ · paràmetre `when`
  (`today`, `evening`, `someday`…): https://culturedcode.com/things/support/articles/2803573/
- Todoist, Today i Overdue, botó Reschedule, Postpone, ordenar i agrupar:
  https://www.todoist.com/help/articles/plan-your-day-with-the-todoist-today-view-UVUXaiSs · Upcoming i arrossegar a
  un dia: https://www.todoist.com/help/articles/plan-your-week-with-the-upcoming-view-OKOg1mR8 · automatitzacions
  (extracte): https://www.todoist.com/automations
- Microsoft To Do, My Day es reinicia cada nit i suggeriments: https://support.microsoft.com/en-US/ToDo/my-day-and-suggestions
  · My Day a Outlook (categories de suggeriments):
  https://support.microsoft.com/en-us/office/create-and-manage-task-lists-with-my-day-in-outlook-4b6c5bb4-88a0-46c2-9159-6d0a0133ff79
- Sunsama, arrossegament a mitjanit: https://help.sunsama.com/docs/getting-started/basics/task-rollover-and-recurring-tasks-the-basics/
  · opcions (vespre, posició, prioritats, inici de setmana, límit de càrrega): https://help.sunsama.com/docs/user-settings
  · comptador de dies arrossegats: https://help.sunsama.com/docs/task-basics · planificació:
  https://help.sunsama.com/docs/daily-planning · tancament («They roll over to the next day as usual»):
  https://help.sunsama.com/docs/daily-shutdown
- Akiflow, Today, arrossegament, vençuts i ordre: https://product.akiflow.com/help/articles/0741055-today-page ·
  rituals: https://product.akiflow.com/help/articles/0805246-rituals
- Linear, cicles i arrossegament: https://linear.app/docs/use-cycles
- Notion, sprints: https://www.notion.com/help/sprints · plantilles recurrents: https://www.notion.com/help/database-templates
- Basecamp, funcions (My Tasks, Lineup): https://basecamp.com/features

**Patró:** hi ha dues famílies. (a) **La data no es toca i la vista ho recull** (Things, Todoist, To Do): l'element
vençut continua sent d'un dia passat i la llista d'avui el mostra o el suggereix; reprogramar és un gest explícit,
sovint en bloc. (b) **La data es mou sola** (Sunsama, Akiflow, Linear): l'element passa al dia o cicle següent i, en
les eines diàries, porta una **marca d'antiguitat** (dies arrossegats, «2d ago»). Totes dues fan visible que és
d'abans; cap el deixa barrejat sense marca.

## 2. Trampes de l'arrossegament i com les eviten

| Eina | Mesura contra l'acumulació |
|------|----------------------------|
| Sunsama | **Arxiva sol** el que porta més de 4 dies seguits arrossegant (llindar 1–14 dies o desactivat); registrar temps o completar una subtasca compta com a activitat i ho evita; insígnia amb el nombre d'arxivats. **Backlog** sense data («la setmana vinent», «el mes que ve», «algun dia») amb `Z`. Límit de càrrega diari en hores amb avís, només per a contextos de feina |
| Akiflow | Rituals: el tancament del dia revisa el que s'ha fet; si se salta, passa a ser el primer pas de la planificació de l'endemà; «Someday» per al que no és a prop |
| Todoist | Reprogramar tots els vençuts amb un botó; l'ajuda recomana posposar-los perquè no s'acumulin. Perdre karma per vençuts de 5+ dies: només extracte, NO VERIFICAT |
| Things | Recomana revisar Today cada matí: «only those to-dos you'll work on today»; Someday per a la resta |
| Microsoft To Do | Començar cada dia de zero és la mesura: el que no s'ha fet no omple My Day, només surt com a suggeriment |
| Linear | Els issues al backlog o cancel·lats no passen al cicle següent; el gràfic mostra l'abast (el que s'arrossega infla el cicle nou) |

Fonts: Sunsama arxiu: https://help.sunsama.com/docs/usage-guides/archive/ · backlog: https://help.sunsama.com/docs/backlog ·
la resta, enllaços de la secció 1. Karma de Todoist (extracte):
https://www.todoist.com/help/todoist/features/introduction-to-karma-OgWkWy

**Trampes conegudes:**
1. **La llista que no s'acaba mai.** Si tot el que no es fa passa a l'endemà sense fricció, Avui creix fins que no
   serveix (és el motiu de l'arxiu automàtic de Sunsama, del botó Reschedule de Todoist i del reinici de To Do).
2. **Amagar sense dir-ho.** L'arxiu automàtic de Sunsama treu feina de la vista sense una acció de la persona (ho
   compensa amb una insígnia). A Whitespring xocaria amb «res desapareix en silenci».
3. **Perdre la data original.** Si l'arrossegament reescriu la data, no queda constància de quan estava previst ni de
   quants cops s'ha passat (Linear no ho marca per issue).
4. **Feina feta en un dia que ja no s'ensenya.** Si l'element es mou abans de marcar-lo fet, el «fet ahir» queda a
   avui; cal guardar el dia en què es va fer.
5. **Depèn d'una tasca nocturna.** L'arrossegament «a mitjanit» depèn de la zona horària i d'un procés que pot no
   córrer (servidor aturat); Sunsama el lliga a mitjanit o a la planificació del vespre.
6. **Dies no laborables.** Una regla «+1 dia» passa coses al dissabte; Todoist permet marcar dies lliures per a les
   ratxes (secció 4).

## 3. Llista personal vs feina de projecte

- **Things:** el to-do pot viure sol (Inbox, Anytime) o dins d'un projecte o àrea; Today els barreja tots i es pot
  agrupar per projecte (article de Today).
- **Microsoft To Do:** My Day és una **vista**: la tasca es queda a la seva llista original (pàgina de My Day).
- **Sunsama:** no té projectes propis; *channels* i *contexts*. Un context «Personal» no compta per al límit de
  càrrega; un channel es pot connectar a un projecte d'Asana o un tauler de Trello.
  https://help.sunsama.com/docs/usage-guides/channels-and-contexts
- **Notion:** «My tasks» és un giny de Home que recull les tasques assignades de fins a 10 bases de dades de tasques.
  https://www.notion.com/help/guides/give-your-to-dos-a-home-with-task-databases
- **Asana:** «My Tasks» amb seccions Recently assigned, Today, Upcoming i Later; la promoció automàtica entre seccions
  es va treure el 2021 en favor de regles (https://asana.com/inside-asana/customize-my-tasks); un article de 2026 encara
  la descriu (extracte, https://asana.com/ko/resources/asana-tips-my-tasks): quina és la vigent, NO VERIFICAT.
- **Basecamp:** «My Tasks» a la barra personal recull les assignacions (https://basecamp.com/features).

**Patró:** la llista del dia és una **vista personal** que pot barrejar coses pròpies sense projecte i feina de
projecte, però l'element de projecte continua vivint al projecte. Encaixa amb la decisió de Whitespring: entitat
pròpia per a la llista ràpida, i Avui com a lloc on conviuen amb tasques i propers passos.

## 4. Objectius setmanals o mensuals

| Eina | Propietari i abast | Període | Mesura del progrés | Desglossament | En acabar el període |
|------|--------------------|---------|--------------------|---------------|----------------------|
| Sunsama — Weekly objectives | La persona | Setmana; comença diumenge o dilluns (opció) | Temps dedicat vs planificat per objectiu; barra que s'omple a mesura que es **completen objectius** (binari); «què queda» vs calendari | Tasques de la setmana **enllaçades** a l'objectiu (en crear-lo en suggereix; `R` per enllaçar) | **No passa sol**: surt a «Unfinished from last week» amb **Carry over** o **Extend** |
| Akiflow | La persona | Setmana (opció «Week starts on») | Cap: un objectiu és una tasca amb prioritat «Goal», revisada al tancament setmanal | No (NO VERIFICAT) | Revisió al ritual setmanal |
| Todoist — Productivity | La persona | Dia i setmana | **Comptador amb meta**: 5 tasques al dia, 25 a la setmana per defecte (0 = desactivat); ratxes; dies lliures i mode vacances | — | La ratxa es trenca o continua |
| Asana Goals | Persona propietària + membres; **empresa** (`is_workspace_level`) o **equip** | FY, H1, H2, Q1–Q4 (API); personalitzat: NO VERIFICAT | `metric.unit`: cap, percentatge o moneda; `progress_source`: **manual**, subobjectius, tasques de projecte, fites, tasques, extern | Subobjectius (fins a 100, extracte); automàtic: mitjana per %, suma per nombre o moneda (extracte) | Estat obert On track / At risk / Off track; **tancament explícit**: achieved, partial, missed, dropped (extracte de l'API) |
| Linear — Cycles | L'equip | 1–8 setmanes, dia d'inici per equip, a les 00:00 de la zona de l'equip; *cooldown* opcional | Abast vs fet (punts o nombre d'issues); «cycle success» compta els començats al 25 % | Issues del cicle | Els oberts passen sols al cicle següent; el gràfic queda com a instantània |
| Basecamp — Hill Charts | Llista de to-dos d'un projecte | — | **Posició a la «muntanya» que posa una persona**, no un càlcul: pujada = encara s'està descobrint, baixada = executar | Llistes | — |
| Notion | El que es construeixi | — | Propietat numèrica com a barra de progrés; rollups «percent not empty»; plantilla oficial d'objectius: NO VERIFICAT | Relacions | — |
| Microsoft To Do | — | — | Passos dins d'una tasca amb comptador «fets de total» | Passos | — |

Fonts:
- Sunsama, objectius setmanals: https://help.sunsama.com/docs/usage-guides/weekly-objectives/ · planificació setmanal:
  https://help.sunsama.com/docs/weekly-planning · inici de setmana: https://help.sunsama.com/docs/user-settings
- Akiflow, rituals i prioritat «Goal»: https://product.akiflow.com/help/articles/0805246-rituals
- Todoist, metes diària i setmanal, ratxes, dies lliures:
  https://www.todoist.com/help/todoist/features/use-the-productivity-view-in-todoist-6S63uAa9 · inici de setmana a
  Configuració (extracte): https://www.todoist.com/help/todoist/get-started/todoist-glossary-cA60laWMH
- Asana, camps d'un objectiu (títol, propietari, membres, període, visibilitat):
  https://help.asana.com/s/article/how-to-create-a-goal?language=en_US · API d'objectius (períodes, `metric`,
  `progress_source`, `is_workspace_level`, estats): https://developers.asana.com/reference/goals · progrés automàtic
  (extracte): https://www2.asana.com/guide/help/premium/goal-progress
- Linear: https://linear.app/docs/use-cycles
- Basecamp, Hill Charts: https://basecamp.com/hill-charts · per què no fet/total («to-do lists actually grow»):
  https://basecamp.com/shapeup/3.4-chapter-13
- Notion, propietats numèriques com a barra: https://www.notion.com/help/database-properties · rollups:
  https://www.notion.com/help/relations-and-rollups
- Microsoft To Do, passos i comptador:
  https://support.microsoft.com/en-us/outlook/calendar/manage-tasks-with-to-do-in-outlook

**Patrons:**
- Hi ha **tres maneres de mesurar** i les eines madures en permeten més d'una: **binari** (fet / no fet: Sunsama,
  Akiflow), **comptador amb meta** (Todoist; Asana amb nombre o moneda manual) i **fets / totals** dels elements
  enllaçats (To Do, Linear, Asana automàtic).
- **Fets / totals enganya** quan la llista creix mentre es treballa (Basecamp ho diu explícitament, i Linear ho
  compensa mostrant l'abast). Per a «trobar tres clients» el que compta és el resultat (3), no les tasques fetes.
- **En acabar el període ningú infereix l'èxit**: Sunsama demana portar-lo o allargar-lo, Asana el tanca amb una
  qualificació explícita. Els elements sí que poden passar sols (Linear, Notion Sprints).
- **La setmana comença on digui la configuració** (Sunsama, Akiflow, Todoist; Linear per equip). Todoist va haver de
  corregir el 2026 que les metes setmanals respectessin l'inici triat (extracte,
  https://www.todoist.com/help/todoist/product-updates/2026-changelog-HD3jJAtLd).

## 5. Accessibilitat: reordenar i moure de dia sense ratolí

| Eina | Moure de dia | Reordenar |
|------|--------------|-----------|
| Things (Mac) | `⌘T` avui, `⌘E` aquest vespre, `⌘O` algun dia, `⌘S` triar data, `⌃]` data d'inici +1 dia | `⌘↑` / `⌘↓` |
| Todoist | `T` programar, `Shift T` treure la data; no hi ha drecera per a «demà» ni per posposar | `⌘/Ctrl ↑↓` «mentre s'edita» (el comportament exacte és ambigu) |
| Microsoft To Do | `Ctrl T` afegir a My Day | Cap drecera |
| Sunsama | `D` ajornar un dia, `Z` al backlog, `X` programar sol | NO VERIFICAT (llista completa amb `?` a l'app) |
| Akiflow | `P` planificar, `⌘/Ctrl S` algun dia, `⌘/Ctrl I` a l'Inbox | `⌘/Ctrl ↑↓` |
| Notion | — | `⌘/Ctrl Shift` + fletxes mou blocs; targetes i files de base de dades sense drecera documentada |

Fonts: Things https://culturedcode.com/things/support/articles/2785159/ · Todoist
https://www.todoist.com/help/todoist/features/use-keyboard-shortcuts-in-todoist-Wyovn2 · Microsoft To Do
https://support.microsoft.com/en-us/office/using-keyboard-shortcuts-in-microsoft-to-do-ab4197e1-2922-463e-b6cc-e7f6fc8033f3
· Sunsama https://help.sunsama.com/docs/getting-started/basics/keyboard-shortcuts-the-basics/ · Akiflow
https://product.akiflow.com/help/articles/7262522-keyboard-shortcuts · Notion https://www.notion.com/help/keyboard-shortcuts

**Pautes (no d'eines):**
- **WAI-ARIA APG, listbox reordenable:** botons «Amunt» i «Avall» (amb `Alt ↑` / `Alt ↓` exposats amb
  `aria-keyshortcuts`), el focus **es queda a l'element mogut** per poder repetir, dreceres només dins de la llista,
  botons agrupats en una barra amb una sola parada de tabulació, i una regió *live* que anuncia l'acció.
  https://www.w3.org/WAI/ARIA/apg/patterns/listbox/examples/listbox-rearrangeable/
- **Atlassian:** botó-menú «Moure…» per element com a alternativa a arrossegar, anunci d'origen i destinació,
  restaurar el focus; ja recollit a l'[asset 01 de clients-pipeline](../../clients-pipeline/assets/01-crm-lleuger-en-eines-comparables.md#6-accessibilitat-del-kanban).

**Patró:** les eines resolen «moure de dia» amb **dreceres semàntiques** (avui, demà, algun dia, triar data), no
arrossegant; i reordenar amb **una drecera amunt/avall** sobre l'element seleccionat. Totes dues són fàcils de donar
també com a botons.

## 6. Proposta per a Whitespring

Tot INICIAL, per decidir als tiquets 02–06. Coherent amb els punts CONFIRMATS del [mapa](../map.md).

### Element de la llista ràpida (tiquet 02)

| Camp | Notes |
|------|-------|
| `title` | Text curt obligatori |
| `note` | Opcional, text curt (Markdown com a la resta) |
| `ownerId` | La persona; per defecte qui el crea. **Privat del propietari** (com l'àrea personal): ni l'admin el veu ni el compta |
| `day` | Data civil (`YYYY-MM-DD`) del dia en què està previst; **nul = «sense dia»** (equivalent a Someday / backlog) |
| `plannedOn` | Primera data prevista; no canvia quan s'arrossega sol, sí quan la persona el mou (per calcular «arrossegat N dies» sense perdre l'original) |
| `position` | Ordre manual dins del dia (rang ordenable, p. ex. text fraccionari o enter amb buits) |
| `status` | `open` · `done` · `archived`; `doneOn` (data civil) i `doneAt` (instant) en tancar-lo |
| `goalId` | Opcional: element d'un objectiu |
| `clientId` / `projectId` | Opcionals, només com a enllaç (no la converteix en tasca); convertir-lo en tasca o proper pas queda al tiquet 02 o FUTUR |
| `version`, `createdAt`, `updatedAt` | Concurrència (`409 stale`) i auditoria habituals |

Sense hora ni durada: si cal hora, és un bloc de planificació o un proper pas (venciment ≠ bloc ≠ sessió).

### Dies, arrossegament i ordre (tiquet 03)

- **Arrossegament calculat, no executat.** Un element `open` amb `day` anterior a avui (dia civil a la **zona
  horària de l'empresa**, `instance_settings`) **es mostra a avui**, en un grup «D'abans» a dalt, amb la marca
  «arrossegat N dies» (avui − `day`, en dies). No cal cap procés nocturn: és idempotent, sobreviu a un servidor aturat
  i l'API i els agents veuen exactament el mateix (família (a) de la secció 1, amb la marca de la família (b)).
- **Moure és un gest explícit**: «Avui», «Demà», «Dilluns vinent», «Tria dia…», «Sense dia». Moure reinicia el
  comptador. Hi ha una acció en bloc **«Porta-ho tot a avui»** (com el Reschedule de Todoist) que posa `day = avui`
  a tots els d'abans.
- **Contra l'acumulació, sense amagar res:** a partir d'un llindar (proposta: **5 dies**, configurable per persona)
  l'element passa a «Cal decidir» amb tres sortides a la vista: tornar a planificar, **«Sense dia»** o **arxivar**. Mai
  s'arxiva sol (a diferència de Sunsama).
- **Ordre:** manual dins de cada dia; els nous van al final; els d'abans, dalt i per antiguitat. Fets: es queden
  ratllats al dia en què es van fer (`doneOn`) i es poden plegar.
- **Vista:** Avui mostra avui (+ d'abans); un enllaç «Propers dies» mostra la resta de la setmana i «Sense dia». Els
  dies no laborables no tenen tractament especial a la primera versió (el comptador són dies naturals).

### Objectiu (tiquet 04)

| Camp | Notes |
|------|-------|
| `title`, `description` | — |
| `scope` | `company` (el veuen tots els interns; el creen i editen l'admin i qui l'ha creat) · `personal` (només el propietari, com la llista ràpida) |
| `ownerId` | Persona responsable (també als d'empresa) |
| `period` | `week` · `month` + `periodStart` (data civil): setmana **ISO, de dilluns** (com la planificació actual); mes natural |
| `measure` | `items` (fets / totals dels elements enllaçats) · `counter` (`target` enter + `current` que s'actualitza a mà o per API: «3 clients» → 1/3) · `binary` (fet / no fet) |
| `status` | `open` → en tancar: `achieved` · `partial` · `missed` · `dropped` (com Asana), triat per una persona; `closedAt`, `closedBy` |
| `carriedFromId` | Si s'ha portat d'un període anterior |

- **Desconegut ≠ zero:** un objectiu `items` sense elements o un `counter` sense meta mostra «sense mesura», mai 0 %.
  El percentatge no es fa servir per qualificar sol; és informatiu.
- **Desglossament:** els elements d'un objectiu són elements de la llista ràpida amb `goalId`; poden tenir dia (i
  surten a Avui) o no. A `items`, el comptador mostra «fets de totals» i es pot veure que la llista ha crescut (no
  prometre que fet/total = avanç: secció 4).
- **Final del període:** res es tanca ni passa sol. L'objectiu queda «Pendent de tancar» a Avui i a la vista
  d'objectius amb **Tancar com a… / Portar a la setmana (o mes) següent**; portar-lo crea un objectiu nou enllaçat
  (`carriedFromId`) amb els elements oberts, i l'original es tanca com a `partial` o `missed`.
- Fora d'abast (mapa): pesos, alineació en cascada, puntuacions OKR, mesures en moneda.

### Accessibilitat (tiquets 03 i 05)

- Cada element: casella de fet, títol (enllaç o edició en línia) i un botó-menú **«Moure "Enviar proposta X"…»** amb
  Avui · Demà · Dilluns vinent · Tria dia… (diàleg amb camp de data) · Sense dia · Amunt · Avall · Arxivar.
- Reordenar com l'APG: `Alt ↑` / `Alt ↓` sobre l'element enfocat, exposat amb `aria-keyshortcuts`, focus que es queda
  a l'element mogut, i regió *live* («Enviar proposta X mogut a demà», «posició 2 de 5»). Arrossegar, si n'hi ha,
  crida els mateixos endpoints.
- La marca «arrossegat N dies» i «Cal decidir» són text, no només color.

### API i agents (tiquet 06, apunt)

- Recursos `/api/v1/quick-items` i `/api/v1/goals`; filtres `day`, `from`/`to`, `status`, `goalId`; l'endpoint d'Avui
  retorna els grups ja calculats («d'abans» amb N, avui, cal decidir). Accions amb `Idempotency-Key` («porta-ho tot a
  avui», tancar objectiu).
- Com que són **privats del propietari**, un token personal hi té accés i un agent (`user.kind = 'agent'`) no veu la
  llista de cap persona; si ha d'escriure a la llista d'algú, és una decisió del tiquet 06 (proposta: `personOnly` o
  proposta aprovada per la persona).
