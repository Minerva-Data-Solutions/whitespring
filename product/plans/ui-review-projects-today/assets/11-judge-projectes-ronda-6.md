**Nota UI: 9/10.** El brutalisme suau està ben aplicat: estructura clara, densitat útil i adaptacions mòbils pensades. No hi ha justificació per exigir una altra ronda de cosmètica.

**Nota UX: 8,9/10.** Els recorreguts principals estan ben resolts, però la recuperació del conflicte d’Hores encara permet actuar sobre dades antigues mentre s’actualitzen.

He revisat les 30 captures, el codi, `git diff` i `git status`. **No he modificat res ni executat proves.** Prenc com a acreditats els resultats que aportes, inclosos els 51/51 nous; distingeixo aquests resultats de les conclusions per inspecció del codi.

## Disseny global de la pàgina

**La pàgina ja té una arquitectura coherent.** Les sis seccions separen treball, relació amb el client, seguiment i configuració. El segon nivell només apareix quan cal. Al mòbil, el selector mostra la destinació completa: «Client · Lliurables» és més orientador que una pestanya descontextualitzada. [projects/[id].vue:321][navigation]

La capçalera mòbil és considerable: identitat, venciment, consum i navegació ocupen aproximadament els primers 340 px. Però aquesta informació té funció operativa. **No la retallaria només per aconseguir una captura més buida.** Tampoc hi afegiria més indicadors. [projects/[id].vue:282][header]

El resum parla d’hores consumides, no de percentatge de projecte completat. Aquesta distinció està ben expressada i evita una lectura enganyosa del 5 %. [projects/[id].vue:295][glance]

El sistema visual s’aguanta:

- Pedra i paper diferencien fons i superfícies.
- Grafit per a estructura i selecció; tons suaus amb text per als estats.
- Targetes planes i ombra dura concentrada en accions.
- Tipografia, contorns i radis coherents. [main.css:15][theme], [main.css:183][surfaces], [main.css:199][buttons]

El coral dels primaris capturats és compatible amb la regla indicada i amb el color de marca configurable. **No és una infracció perquè el tema base sigui indi.** [main.css:92][brand]

No penalitzo les dates natives, les dades e2e, els espais buits amb pocs registres ni la llargada d’una llista real. Tampoc converteixo la barra inferior que travessa una captura de pàgina completa en una suposada prova de contingut inaccessible.

## Estat dels cinc punts de la ronda anterior

Comparo amb la llista final de `09-judge-projectes-ronda-5.md`.

| Punt anterior | Estat | Evidència |
|---|---|---|
| 1. Conservar l’estimació d’Hores en conflictes | **Mal resolt parcialment.** Ja conserva l’edició, però ofereix recuperar dades abans que s’hagin refrescat. | [ProjectHours.vue:46][hours-state], [ProjectHours.vue:66][hours-conflict] |
| 2. Restablir el filtre quan desapareix de l’URL | **Resolt.** Ara aplica `all` encara que el paràmetre sigui absent. | [ProjectHours.vue:117][hours-filter] |
| 3. Fer coincidir el text del conflicte amb l’acció | **Resolt.** «Conserva la meva edició (prem Desa per aplicar-la)» ja no promet un desament immediat. | [ca.json:446][conflict-copy] |
| 4. Retornar el focus en cancel·lar una plantilla | **Resolt.** Identificador del disparador, retorn explícit i regressió aportada. | [TemplateList.vue:15][template-focus] |
| 5. Tancar verificació manual d’accessibilitat | **Pendent d’acreditació.** El registre encara deixa oberts zoom/reflow, contrast efectiu i focus amb tacte real. Les proves noves descrites no tanquen aquests tres punts. | [verification.md:595][manual] |

## Llista de projectes

**Captures 14 i 29 — `projects-list`.**

**Escriptori:** informació suficient per decidir quin projecte obrir: responsable, estat, venciment i consum. No necessita més columnes ni targetes de resum al damunt.

**Mòbil:** conserva les dades operatives sota el nom sense obligar a desplaçar horitzontalment. La densitat és correcta; convertir cada fila en una targeta més alta empitjoraria l’exploració.

**Cap defecte nou que exigeixi canvi.** [index.vue:175][project-list]

## Plantilles

**Captures 15 i 30 — `projects-templates`.**

**Escriptori:** nom i estructura a l’esquerra, accions a la dreta, estat de compartició secundari. Ordre correcte.

**Mòbil:** les accions baixen sota la informació sense perdre el text. El retorn de focus de «Cancel·la» ja està implementat.

**Punt anterior resolt; no cal redisseny.** [TemplateList.vue:15][template-focus], [TemplateList.vue:51][templates]

He llegit també l’editor: conserva l’esborrany davant de refrescos i gestiona la versió base. **No en puntuo l’aspecte visual perquè no hi ha una captura de l’editor entre les adjuntes.** [templates/[id].vue:64][template-editor]

## Tasques · Llista

**Captures 12 i 27 — `project-tasks`.**

**Escriptori:** alineació clara i edició directa sense convertir cada fila en un formulari emmarcat. Els controls discrets deixen que el nom sigui el primer element de lectura.

**Mòbil:** les files són altes, però contenen accions reals: iniciar, canviar estat, assignar, posar venciment i planificar. No és espai decoratiu.

**Sense defecte obligatori nou.** La disposició depèn de l’amplada del contenidor, una decisió millor que assumir que qualsevol escriptori té espai suficient. [ProjectTaskList.vue:45][task-list]

## Tasques · Tauler

**Captures 2 i 17 — `project-board`.**

**Escriptori:** la columna tallada no és un error de maquetació: hi ha desplaçament horitzontal i botons per arribar als estats. Les columnes buides no necessiten heretar l’alçada de Pendents.

**Mòbil:** mostrar una columna amb selector, recompte i anterior/següent és una adaptació funcional. «Mou…» ofereix una alternativa explícita a l’arrossegament.

**No canviaria l’estructura.** [TaskBoard.vue:120][board], [TaskBoard.vue:169][board-actions]

## Fites

**Captures 7 i 22 — `project-milestones`.**

**Escriptori:** nom, data, publicació i accions es llegeixen en una sola fila.

**Mòbil:** les accions passen a una línia pròpia; el formulari conserva etiquetes i una mida útil. No hi ha necessitat de convertir una fita en una targeta monumental.

**Sense mancança nova exigible.** [ProjectMilestones.vue:71][milestones]

## Client · Actualitzacions

**Captures 13 i 28 — `project-updates`.**

**Escriptori i mòbil:** el contingut domina sobre la informació administrativa. Estat, autoria i publicació continuen disponibles sense competir amb el missatge.

Reobrir el mateix esborrany enfoca el formulari en lloc de reinicialitzar-lo. **La correcció anterior es manté.** [ProjectUpdates.vue:35][updates-edit], [ProjectUpdates.vue:92][updates]

## Client · Lliurables

**Captures 5 i 20 — `project-deliverables`.**

**Escriptori:** versió, publicació, resposta i fitxer es diferencien. «Puja una versió» té més pes que «Arxiva», correctament.

**Mòbil:** les metadades es redistribueixen sense perdre el vincle amb la versió. Els comentaris plegats eviten ocupar espai abans que siguin necessaris.

**Cap canvi visual obligatori.** La guarda del fitxer pendent i el retorn de focus estan previstos al component. [ProjectDeliverables.vue:22][deliverable-edit], [ProjectDeliverables.vue:105][deliverables]

## Client · Sol·licituds

**Captures 9 i 24 — `project-requests`.**

**Escriptori:** taula breu, llegible i sense elements sobrers.

**Mòbil:** el títol i l’estat lideren; tipus, autoria i activitat queden subordinats. El botó de registre necessita una segona línia, però no desordena el conjunt.

**No cal compactar més aquesta vista.** [RequestList.vue:77][requests]

## Client · Documents del client

**Captures 4 i 19 — `project-clientDocs`.**

**Escriptori:** revisió, vinculació i arxivament tenen jerarquia suficient.

**Mòbil:** les accions es reparteixen en línies llegibles. L’explicació de «No analitzat» és un botó real, accessible amb tacte i teclat.

El reintent de vinculació conserva la selecció i permet repetir l’acció. **Resolt, sense noves objeccions.** [ClientDocuments.vue:24][document-retry], [ClientDocuments.vue:55][documents]

## Client · Portal

**Captures 8 i 23 — `project-portal`.**

**Escriptori i mòbil:** es distingeixen l’esborrany i la publicació. Els botons desactivats tenen una explicació visible; no obliguen a endevinar què falta.

Quan l’edició difereix del publicat, el codi preveu mostrar el contingut que veu el client. **És una distinció útil i ben situada.** [ProjectPortalCard.vue:62][portal]

No detecto un canvi obligatori en les captures.

## Seguiment · Hores

**Captures 11 i 26 — `project-summary`.**

**Escriptori:** consum i previsió estan ben relacionats; l’estimació es modifica al costat de la conseqüència que té.

**Mòbil:** l’ordre és lògic i les sessions plegades eviten que el registre domini la vista inicial.

**El defecte pendent és de recuperació, no de composició.** La implementació fa això:

1. Rep `stale`.
2. Mostra immediatament l’avís amb `conflict = true`.
3. Emet `changed`, que inicia el refresc del projecte i del resum.
4. Ja permet clicar «Carrega la versió del servidor», tot i que les propietats poden continuar contenint el valor anterior.

`loadServerRemaining()` llegeix aquestes propietats, substitueix el camp i tanca l’avís. Amb el refresc pendent, **pot descartar l’intent carregant un valor que encara no és l’actual del servidor**. «Conserva la meva edició» també pot adoptar encara la versió antiga i provocar un altre conflicte.

Això es dedueix del flux del codi; **no ho he reproduït al navegador**. Afecta igual escriptori i mòbil i no és visible a les captures en repòs. [ProjectHours.vue:66][hours-conflict], [projects/[id].vue:244][reload], [ProjectHours.vue:168][hours-alert]

La regressió nova espera que l’avís contingui «5 h» abans de clicar. Verifica el cas després del refresc, però deixa aquesta finestra sense cobrir. [project-drafts.spec.ts:141][regression]

## Seguiment · Economia

**Captures 6 i 21 — `project-finance`.**

**Escriptori:** «Cost incomplet» i «Marge no determinat» ocupen el lloc dels resultats. La part coneguda queda com a detall: no es presenta un fals marge fiable.

**Mòbil:** l’avís ocupa espai, però explica una incidència real i ofereix dues sortides pertinents. La tarifa efectiva està separada i qualificada com a provisional.

**Aquesta vista arriba al nivell demanat.** [FinanceSummary.vue:42][finance]

## Seguiment · Pressupost i contracte

**Captures 3 i 18 — `project-budget`.**

**Escriptori:** tres operacions diferents en tres superfícies, amb amplada limitada per evitar formularis excessivament estesos.

**Mòbil:** camps apilats, etiquetes persistents i pressupost vigent identificable. La separació entre targetes correspon a desaments independents i s’explica.

**No hi ha un defecte visual que justifiqui tornar a agrupar-ho tot.** [projects/[id].vue:408][budget]

## Automatitzacions

**Captures 1 i 16 — `project-automations`.**

**Escriptori:** «Quan → condicions → accions» permet entendre la regla sense obrir l’editor. La pausa per errors rep prioritat i té una sortida concreta.

**Mòbil:** apilar etiquetes i valors allarga les targetes, però manté la relació entre les parts de la regla. L’ajuda plegada evita repetir tota l’explicació introductòria.

**Sense canvi obligatori nou.** El focus d’entrada i retorn de l’editor està implementat. [AutomationRules.vue:37][automation-focus], [AutomationRules.vue:137][automations]

## Configuració

**Captures 10 i 25 — `project-settings`.**

**Escriptori:** dades generals, participants i operacions secundàries formen grups útils.

**Mòbil:** és una pantalla llarga, però els controls tenen amplada suficient i no hi ha contenidors artificials per omplir espai.

El text de conservació ja descriu l’acció real. A més, el formulari es bloqueja durant el desament per evitar que la resposta sobreescrigui una edició posterior. **Els punts anteriors queden resolts.** [projects/[id].vue:212][settings-conflict], [projects/[id].vue:419][settings]

## Per arribar al 9/10 (UI) i al 9/10 (UX)

**La UI ja hi arriba.** Aquesta és la llista completa de feina necessària que puc justificar amb l’evidència revisada:

1. **[UX · impacte mitjà] Completar la recuperació asíncrona del conflicte d’Hores.**  
   A [ProjectHours.vue:66][hours-conflict] i al refresc de [projects/[id].vue:244][reload], introduir un estat explícit de càrrega de la versió actual. Conservar el camp i mostrar «Carregant la versió actual…». Habilitar les dues decisions només quan valor i versió estiguin actualitzats conjuntament. Si el refresc falla, conservar l’edició i oferir reintent; no presentar la còpia antiga com a actual. Afegir una regressió amb el refresc retardat i una altra amb error de refresc.

2. **[UX · impacte mitjà] Tancar i registrar la verificació manual pendent.**  
   Completar a [docs/verification.md:595][manual] els resultats de zoom/reflow al 200 %, contrast de la marca efectiva i focus amb les barres fixes i tacte real. Registrar navegador, dimensions i resultat concret. Incorporar també els 51/51 nous al registre. **És evidència pendent, no un incompliment WCAG demostrat.**

**No demano més pestanyes, més targetes, menys contingut ni una nova paleta. El que queda és acabar una recuperació concreta i acreditar les comprovacions pendents.**

[theme]: app/assets/css/main.css:15
[surfaces]: app/assets/css/main.css:183
[buttons]: app/assets/css/main.css:199
[brand]: app/assets/css/main.css:92
[navigation]: app/pages/projects/[id].vue:321
[header]: app/pages/projects/[id].vue:282
[glance]: app/pages/projects/[id].vue:295
[hours-state]: app/components/ProjectHours.vue:46
[hours-conflict]: app/components/ProjectHours.vue:66
[hours-filter]: app/components/ProjectHours.vue:117
[conflict-copy]: i18n/locales/ca.json:446
[template-focus]: app/components/TemplateList.vue:15
[manual]: docs/verification.md:595
[project-list]: app/pages/projects/index.vue:175
[templates]: app/components/TemplateList.vue:51
[template-editor]: app/pages/projects/templates/[id].vue:64
[task-list]: app/components/ProjectTaskList.vue:45
[board]: app/components/TaskBoard.vue:120
[board-actions]: app/components/TaskBoard.vue:169
[milestones]: app/components/ProjectMilestones.vue:71
[updates-edit]: app/components/ProjectUpdates.vue:35
[updates]: app/components/ProjectUpdates.vue:92
[deliverable-edit]: app/components/ProjectDeliverables.vue:22
[deliverables]: app/components/ProjectDeliverables.vue:105
[requests]: app/components/RequestList.vue:77
[document-retry]: app/components/ClientDocuments.vue:24
[documents]: app/components/ClientDocuments.vue:55
[portal]: app/components/ProjectPortalCard.vue:62
[reload]: app/pages/projects/[id].vue:244
[hours-alert]: app/components/ProjectHours.vue:168
[regression]: e2e/project-drafts.spec.ts:141
[finance]: app/components/FinanceSummary.vue:42
[budget]: app/pages/projects/[id].vue:408
[automation-focus]: app/components/AutomationRules.vue:37
[automations]: app/components/AutomationRules.vue:137
[settings-conflict]: app/pages/projects/[id].vue:212
[settings]: app/pages/projects/[id].vue:419