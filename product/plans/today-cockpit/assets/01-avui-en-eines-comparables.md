# 01 — «Avui» en eines comparables

> Recerca per al pla `today-cockpit`, tiquet 01. Data: 2026-12-04. Fonts primàries: centres d'ajuda, documentació i changelogs oficials. `help.clickup.com` i `support.monday.com` retornen 403: el que se'n diu surt dels fragments indexats de les pàgines oficials i es marca **(fragment)**. Algunes pàgines d'ajuda (Asana Home, Things, Productive) no detallen l'ordre per defecte: es marca **UNVERIFIED**. Height, Amie i Rise no s'han pogut contrastar amb una font primària i queden fora. De Reclaim i Morgen només hi ha fonts dels mateixos venedors (comparatives entre ells): **(fragment)**. No s'han fet captures: les descripcions surten de la documentació.

## Resum

- **L'ordre és gairebé universal: endarrerit → avui → després.** monday (*Past dates, Today, This week, Next week, Later, Without a date*), Teamwork (*late, today, upcoming, no date*, amb comptador a cada capçalera), ClickUp (*Today*, *Overdue*, *Next*… a la targeta *My Work*), Todoist (secció *Overdue* amb «Reschedule» en bloc, i P1 a dalt), Motion (secció *Tasks past deadline*). El que és **endarrerit sempre té una acció de bloc** (reprogramar-ho tot, «Do ASAP», «Extend deadline», «Ignore warning»).
- **L'agenda del dia va a dalt o al costat, mai barrejada amb la llista.** Things posa els esdeveniments de calendari a dalt de *Today* i «This Evening» a baix. ClickUp fixa *My Work* + *Agenda* a la pàgina *Today & Overdue* (no es poden moure). Sunsama i Akiflow fan llista a l'esquerra i línia del temps del dia al costat. Notion Home té *Upcoming events* i *My tasks*.
- **L'únic gràfic que totes les eines de planificació diària comparteixen és «planificat vs disponible».** Sunsama té un comptador a la columna del dia amb llindar diari (groc quan s'hi acosta, vermell quan el passa) i tres modes: temps restant, temps de feina restant (sense personal) i real vs planificat. Float pinta les hores per sobre de la capacitat amb fons vermell. Ni anells, ni ratxes, ni gràfics de progrés a les pàgines d'avui: Asana ofereix un giny d'*estadístiques de compleció* opcional (fragment).
- **Persona vs responsable: dues pantalles diferents.** Cap eina posa la càrrega de l'equip a la pàgina personal: monday (Workload és vista de tauler; afegir-la a *My work* és una petició oberta de la comunitat), Teamwork (*Workload Planner* a *Resourcing*), Float (*Schedule* + informe de persones). Linear separa *My issues* (persona) i *Pulse* (salut dels projectes, *On track / At risk / Off track*, amb resum diari a l'Inbox a les 6:00).
- **Rituals:** Sunsama i Akiflow tenen **planificar el dia** (repassar ahir → safata → triar → estimar → posar al calendari) i **tancar el dia** (resum: temps total, fet, no fet; el pendent passa a demà). Motion i Reclaim reprogramen sols; Morgen proposa i la persona aprova (fragment). La crítica recurrent a l'autoprogramació és que **reordena sense avisar** (Reclaim, fragment) i que les tasques endarrerides «bloquegen» el pla fins que es resolen (Motion).
- **Mòbil:** la mateixa llista en una columna; les accions massives (reprogramar endarrerits) es mantenen (Todoist). Ginys de pantalla d'inici (Asana, Things) per veure avui sense obrir l'app.
- **Accessibilitat:** cap font revisada documenta l'accessibilitat d'aquestes pàgines. Els semàfors de càrrega (Sunsama, Float, Motion «❗») depenen del color amb un text o una icona al costat només en part: és un risc conegut, no un model a copiar.

## Taula comparativa

| Eina | Ordre de la pàgina | Agenda / línia del temps | Visualització | Persona / equip | Ritual | Font |
|---|---|---|---|---|---|---|
| Sunsama | Columna del dia (tasques) + panell dret | Línia del temps del dia al costat | Comptador planificat/llindar (groc/vermell); real vs planificat | Només persona | Planificar (agent, revisar, compartir) i tancar (resum, *highlights*) | [daily planning](https://help.sunsama.com/docs/daily-planning), [shutdown](https://help.sunsama.com/docs/daily-shutdown), [times](https://help.sunsama.com/docs/planned-and-actual-times) |
| Akiflow | Safata → avui | Blocs al calendari, al costat | — | Persona | Planificar i tancar; el tancament pendent obre el dia següent | [rituals](https://product.akiflow.com/help/articles/0805246-rituals) (fragment) |
| Motion | *AI Agenda*: avui, demà, endarrerits | Calendari autoprogramat | «❗» endarrerit; avís de risc | Persona | Agenda generada cada matí | [AI agenda](https://www.usemotion.com/help/time-management/ai-agenda/ai-agenda-how-to-guide), [task states](https://www.usemotion.com/help/project-management/task/reference-tasks/task-states-and-task-types) |
| Todoist | Endarrerit (amb «Reschedule») + avui; P1 a dalt | Disposició calendari opcional | — | Persona | — | [Today](https://www.todoist.com/help/articles/plan-your-day-with-the-todoist-today-view-UVUXaiSs) |
| Things 3 | Esdeveniments → avui → *This Evening* | Esdeveniments a dalt | — | Persona | — | [Today/Upcoming](https://culturedcode.com/things/support/articles/4001304/) (fragment) |
| Asana | Ginys configurables (My tasks per venciment, projectes, estats, notes privades) | — | Estadístiques de compleció (opcional) | Ginys «assignat a altres» | — | [customize Home](https://help.asana.com/s/article/how-to-customize-your-home-page) (fragment) |
| ClickUp | *Today & Overdue*: My Work + Agenda fixes; *LineUp* | Targeta Agenda | — | Persona | — | [Intro to Home](https://help.clickup.com/hc/en-us/articles/18944788880791-Intro-to-Home) (fragment) |
| monday | Past dates → Today → This week → Next week → Later → Sense data | — | — (Workload només a taulers) | Persona; equip a part | — | [My Work](https://support.monday.com/hc/en-us/articles/360019300579-My-Work) (fragment) |
| Linear | *My issues*: urgent, SLA, bloquejos, cicle, actiu, triatge… | — | Salut del projecte (text + icona) | My issues vs Pulse | Resum de Pulse a l'Inbox | [My issues](https://linear.app/docs/my-issues), [Pulse](https://linear.app/docs/pulse) |
| Notion | Home: *Upcoming events*, *My tasks* | Esdeveniments | — | Persona | — | [Home](https://www.notion.com/help/home-and-my-tasks) |
| Teamwork | late → today → upcoming (14 d) → sense data, amb comptadors | — | Workload Planner a part | Persona; equip a *Resourcing* | — | [My Work](https://support.teamwork.com/projects/home/using-the-my-work-table-view), [workload](https://support.teamwork.com/projects/workload/using-the-workload-planner) |
| Productive | Tauler de ginys (*My work*), primera pantalla | Vista *Day* a *My Time* | Ginys de dades (60 s) | Taulers per rol | — | [dashboards](https://help.productive.io/en/articles/6423123-working-with-dashboards), [day view](https://help.productive.io/en/articles/9464612-day-view-in-my-time) |
| Float | — | Schedule per dies | Fons vermell = per sobre de la capacitat | Equip | — | [schedule](https://support.float.com/en/articles/10629132-get-to-know-your-schedule), [insights](https://support.float.com/en/articles/8850727-date-range-insights) |

## 1. Què hi surt i en quin ordre

- **Linear** és el més explícit: *Assigned to you* s'agrupa en «focus order» — urgent, SLA, bloquejos, cicle, altra feina activa, triatge, backlog, completat — i dins de cada grup per prioritat, amb les començades primer. Els grups buits no surten.
- **monday** i **Teamwork** agrupen per data; Teamwork posa el **comptador** al costat de cada capçalera i només compta com a *upcoming* els 14 dies vinents. A monday, una tasca sense actualització en 4 mesos no surt (fragment).
- **Todoist**: les tres tasques més importants com a P1 a dalt; la secció *Overdue* té «Reschedule» per a totes alhora (web i mòbil).
- **Things**: una tasca apareix a *Today* si coincideix la data d'inici, el **venciment** o la repetició; *This Evening* manté visible el que queda sense que molesti.
- **ClickUp**: *My Work* agrupa per venciment (*Today*, *Overdue*…) i *LineUp* és la llista curta de «el que cal fer ja», alimentada arrossegant des d'altres targetes i des de la llista personal (fragment).
- **Asana**: *Home* amb ginys que es poden afegir, moure i redimensionar, inclosa una **llibreta privada** (fragment). La comunitat es queixa que la disposició és poc flexible (fòrum, no oficial).

## 2. Visualitzacions

- **Funciona:** el comptador de càrrega del dia (Sunsama) amb **llindar per persona i per dia** i que exclou el personal; real vs planificat només com a xifra; la línia del temps del dia al costat de la llista; la salut del projecte amb paraula + icona (Linear).
- **Es critica o no es fa:** cap eina documentada posa anells o ratxes a la pàgina d'avui. L'autoprogramació que reordena el dia sense avís (Reclaim, fragment). Els semàfors només de color.
- **Desconegut:** Sunsama compta real vs planificat només si la tasca té estimació; si no n'hi ha, pot fer servir el planificat com a real **només si la persona ho activa** (és a dir, no infereix en silenci).

## 3. Persona vs responsable

Totes separen «el meu dia» de «la càrrega de l'equip». La vista d'equip (Teamwork *Workload Planner*, Float *Schedule*, monday *Workload*) és una pàgina de planificació, no la pàgina d'inici. Linear *Pulse* és el model més net de «què passa a l'equip» des de l'inici: un resum de salut de projectes, no la llista de tasques de cadascú.

## 4. Rituals

- **Planificar el dia** (Sunsama, Akiflow): repassar ahir → safata → triar el focus → estimar → col·locar al calendari → confirmar. Sunsama avisa si es planifica a menys de 2 h del tancament.
- **Tancar el dia**: temps total, fet, no fet; el pendent passa a demà (Sunsama) o a demà/algun dia (Akiflow); el primer bloc de demà queda confirmat.
- **Autoprogramació** (Motion, Reclaim) vs **proposta que s'aprova** (Morgen, fragment).

## Proposta INICIAL per a Whitespring

Una pàgina **Avui** calculada per un servei (`server/services/today`) i retornada sencera per `GET /api/v1/today` (ja existeix: s'amplia amb seccions explícites i un ordre estable), perquè l'agent i la UI vegin el mateix. Ordre fix (sense personalitzar a la primera versió; reordenar/amagar queda per al tiquet corresponent):

1. **Ara** (franja superior): temporitzador en marxa amb l'hora d'inici del servidor (el comptador només pinta aquella marca) i el **proper bloc** planificat; si no n'hi ha cap, la tasca suggerida.
2. **Urgent** («Necessita atenció»), amb comptador a la capçalera i acció en bloc: venciments passats, venciments d'avui, propostes per aprovar, sol·licituds noves de clients, projectes en risc (v0.30.0). Cada fila diu el **motiu en text** («Venç avui», «Endarrerit 3 dies», «Per aprovar»), no només un color. Grups buits no surten (Linear).
3. **El dia**: línia del temps vertical de la jornada amb línia d'«ara», que pinta en carrils separats **blocs planificats**, **sessions reals** i **ocupat del calendari**; els venciments no hi surten com a blocs (venciment ≠ bloc ≠ sessió). Alternativa textual: la mateixa informació com a llista ordenada per hora.
4. **Càrrega del dia**: una barra «planificat vs disponible» (capacitat v0.19.0, absències i festius), amb xifres en text («5 h 30 min planificades de 7 h»). Sense jornada configurada → «Disponibilitat desconeguda», no 0. Sense ratxes ni anells.
5. **Prioritats i estats**: les meves tasques d'avui agrupades per estat (en curs, per fer, bloquejades) amb icona + etiqueta.
6. **Llista ràpida** i **objectius**: només de la persona; mai a l'API d'un altre ni a una vista d'equip.
7. **Propers passos de clients** i resums de període; **cap import** si la persona no té permís de finances (el servei no l'envia).

- **Admin/responsable**: un bloc plegat «L'equip avui» amb només càrrega per persona (planificat vs disponible, en text) i projectes en risc, calculat amb els mateixos permisos; mai la llista ràpida ni àrees personals. La graella completa es queda a Planificació.
- **Rituals**: «Planifica el dia» (portar endarrerits i tasques a blocs, amb `dryRun` per als agents) i «Tanca el dia» (fet, no fet, hores reals del servidor; moure el pendent a demà) com a accions opcionals de l'API, no pantalles obligatòries. L'assistent pot proposar el pla; la persona l'aplica.
- **Gràfics**: `@unovis` (si es fusiona el PR #6) només per a la barra de càrrega i, com a molt, una línia del temps; cada gràfic amb `<figcaption>`/taula textual i estats amb icona + text.
- **Mòbil**: una sola columna en l'ordre 1 → 2 → 3 (llista, no línia del temps) → resta; les accions en bloc es mantenen.
