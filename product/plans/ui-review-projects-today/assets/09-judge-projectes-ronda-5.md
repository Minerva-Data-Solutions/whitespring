**Nota UI: 9/10.** El sistema visual és coherent i la jerarquia funciona tant a escriptori com a mòbil; no cal una altra ronda de cosmètica per justificar el disseny.

**Nota UX: 8,8/10.** S’ha corregit la pèrdua transversal d’esborranys, però Hores conserva una via de sobreescriptura en conflictes i una sincronització incompleta dels filtres.

He contrastat les 30 captures amb el codi, el diff i els fitxers nous. **No he modificat res ni he tornat a executar les proves.** Accepto els resultats que aportes, també recollits a [docs/verification.md:503][verification].

## Disseny global de la pàgina

**El brutalisme suau està ben aplicat.** La pedra, el grafit, els contorns i les superfícies planes formen un sistema, no una col·lecció de targetes arbitràries. El CSS fixa els radis, la tipografia i els controls; el primari admet la configuració de marca. El coral dels botons primaris no és, amb les regles indicades, una infracció. [main.css:15][css], [main.css:183][surfaces].

**La navegació ja està resolta.** Sis seccions a escriptori, segon nivell contextual i selector mòbil amb destinacions completes. No tornaria a moure Pressupost, Portal o Fites. El selector mòbil sacrifica visibilitat simultània de les opcions, però evita tres fileres de pestanyes. És una decisió raonable. [projects/[id].vue:321][navigation].

**La capçalera és extensa, però útil.** Identitat, estat, venciment, consum i feina oberta expliquen on ets. A les captures mòbils ocupa aproximadament el primer terç de pantalla; no hi afegiria més indicadors, però tampoc exigiria retirar els actuals.

**La correcció important és real:** `tab` governa el contingut confirmat i `navTab` la selecció provisional. Cancel·lar una navegació ja no implica desmuntar primer el formulari. [projects/[id].vue:50][confirmed].

No penalitzo:

- Les dates natives del navegador ni els noms de proves.
- La llargada d’una llista que conté onze tasques.
- El buit sota una vista amb un sol registre.
- La barra inferior que travessa les captures de pàgina completa: això sol no demostra contingut inaccessible.

Les proves d’axe i teclat tenen valor. No equivalen a verificar tots els comportaments, i el registre identifica honestament les comprovacions manuals encara pendents.

## Estat dels nou punts de la ronda anterior

Comparo amb la **llista final de nou correccions** de `07-judge-projectes-ronda-4.md`.

| # | Punt anterior | Veredicte |
|---|---|---|
| 1 | No desmuntar abans d’acceptar la navegació | **Resolt.** Separació entre vista confirmada i selecció provisional, amb regressió que comprova la mateixa instància i el fitxer. |
| 2 | Conservar edicions en errors i conflictes | **Resolt als casos exigits.** Configuració conserva el formulari; `HourBankTerms` respecta el mes brut. Queda un cas equivalent a Hores, explicat més avall. |
| 3 | Completar la detecció d’esborranys | **Resolt en els casos enumerats.** Projecte nou compara el conjunt del formulari; fita inclou data; sol·licitud inclou tipus; costos i bossa comparen estat inicial; creació ràpida protegeix la sortida; plantilla conserva el nom. |
| 4 | No reinicialitzar l’element ja editat | **Resolt.** Actualitzacions i tarifes retornen al camp existent. |
| 5 | Reintent real de vinculació | **Resolt.** Es conserva la selecció i apareix un botó de reintent. |
| 6 | Fiabilitat dels filtres i destinació de sessions | **Mal resolt parcialment.** Respostes antigues i setmana local corregides; retirar el paràmetre de l’URL encara no restableix el filtre. |
| 7 | Focus de Nou projecte i Automatitzacions | **Resolt en els recorreguts assenyalats.** Hi ha entrada al formulari i retorn al disparador. |
| 8 | Espai de la tarifa efectiva | **Resolt.** `gap-x-2`, visible a les captures noves. |
| 9 | Regressions i registre de verificació | **Resolt per als recorreguts acreditats.** Els resultats consten al registre. Els casos nous d’aquesta revisió necessiten regressions pròpies. |

## Llista de projectes

**Captures 14 i 29.**

**Escriptori:** la taula ofereix informació operativa suficient: responsable, estat, venciment i seguiment. El consum no es confon amb el progrés del projecte.

**Mòbil:** l’apilament conserva les dades importants sense desbordament horitzontal. No cal convertir cada projecte en una targeta més gran.

La mancança anterior de Nou projecte està corregida: comparació completa del formulari i focus explícit. **Cap defecte nou que exigeixi redisseny.** [index.vue:45][projects], [index.vue:175][project-list].

## Plantilles

**Captures 15 i 30.**

**Escriptori i mòbil:** bona relació entre nom, descripció, estructura i accions. La targeta no necessita més ornamentació ni més alçada.

El nom d’una plantilla nova ara sobreviu al canvi de pestanya gràcies a `useState`. L’editor també conserva les edicions davant de refrescos. [TemplateList.vue:15][template], [templates/[id].vue:64][template-editor].

**Queda un detall de teclat fora de les captures:** «Cancel·la» elimina el formulari sense retornar explícitament el focus a «Nova plantilla». El watcher només tracta l’obertura. No afirmo que tota la navegació de teclat falli; aquest tancament concret queda incomplet. [TemplateList.vue:14][template], [TemplateList.vue:38][template-form].

## Tasques · Llista

**Captures 12 i 27.**

**Escriptori:** alineació clara i densitat adequada. Les columnes no es forcen quan el contenidor deixa de tenir amplada suficient.

**Mòbil:** cada tasca ocupa bastant perquè incorpora edició directa. És un cost justificat, no un defecte automàtic. Estat, responsable i venciment continuen sent llegibles i accionables. [ProjectTaskList.vue:45][task-list].

La creació ràpida i el text enganxat ja participen en la protecció de sortida. **No queda el defecte assenyalat a la ronda anterior.** [projects/[id].vue:260][quick].

## Tasques · Tauler

**Captures 2 i 17.**

**Escriptori:** la columna tallada és part d’un tauler horitzontal amb navegació explícita per estats. No és un error de maquetació. Les columnes buides tampoc necessiten créixer fins a l’alçada de Pendents.

**Mòbil:** una columna, selector amb recompte i anterior/següent. «Mou…» ofereix l’alternativa al drag-and-drop. **Adaptació correcta, sense canvis obligatoris nous.** [TaskBoard.vue:120][board].

## Fites

**Captures 7 i 22.**

**Escriptori i mòbil:** estat de publicació, venciment i accions són comprensibles. Els camps de creació mantenen etiquetes.

La data d’una fita nova ja compta com a edició pendent. **Resolt; no hi afegeixo una crítica visual artificial.** [ProjectMilestones.vue:29][milestones].

## Client · Actualitzacions

**Captures 13 i 28.**

**Escriptori i mòbil:** contingut, autoria i publicació tenen una jerarquia suficient. La informació administrativa queda subordinada al text.

Reobrir l’actualització que ja s’edita només enfoca el formulari; no en substitueix el contingut. **Correcció ben feta.** [ProjectUpdates.vue:35][updates].

## Client · Lliurables

**Captures 5 i 20.**

**Escriptori i mòbil:** versió, publicació, resposta del client i fitxer es diferencien bé. «Puja una versió» té més pes que Arxiva, com correspon.

El canvi de lliurable comprova l’upload pendent i la guarda transversal ja no desmunta el fitxer abans de confirmar. **No detecto cap mancança nova exigible en aquestes captures.** [ProjectDeliverables.vue:22][deliverables].

## Client · Sol·licituds

**Captures 9 i 24.**

**Escriptori:** taula curta i funcional.

**Mòbil:** la fila apilada conserva tipus, autoria, estat i activitat. El botó de registre passa a una segona línia sense trencar la composició. **No cal compactar-lo a costa del text.** [RequestList.vue:77][requests].

El tipus de sol·licitud també participa ara en la detecció d’edició pendent.

## Client · Documents del client

**Captures 4 i 19.**

**Escriptori i mòbil:** revisió, vinculació i arxivament tenen pesos adequats. L’ajuda sobre l’anàlisi és accionable.

**El reintent anterior està resolt de debò:** no cal canviar artificialment d’opció per repetir la vinculació. [ClientDocuments.vue:24][documents], [ClientDocuments.vue:81][document-retry].

## Client · Portal

**Captures 8 i 23.**

**Escriptori i mòbil:** desar i publicar són accions diferenciades; el motiu dels botons desactivats és visible. La desactivació del portal no domina visualment tota la pàgina.

El formulari brut es conserva i la comparació amb el publicat depèn del que s’està editant. **No hi ha un canvi obligatori nou.** [ProjectPortalCard.vue:22][portal].

## Seguiment · Hores

**Captures 11 i 26.**

**Escriptori i mòbil:** consum, previsió i estimació estan ben relacionats. Les sessions plegades eviten convertir la vista inicial en una pantalla de registre.

**Aquí queda el defecte més important, fora de l’estat capturat:** el watcher de l’estimació copia incondicionalment el valor del servidor. `saveRemaining()` emet `changed` també després d’un error.

Recorregut concret: edites l’estimació → una altra persona la modifica → deses amb una versió antiga → el servidor rebutja → el refresc substitueix el teu valor pel concurrent. **S’ha arreglat aquesta classe de problema a Configuració, però no aquí.** [ProjectHours.vue:44][hours].

També queda un desajust de filtre: el watcher calcula `all` quan desapareix `sessions`, però només aplica el resultat si `f` és veritable. Retirar el paràmetre mantenint la vista muntada pot deixar «Sense valorar» seleccionat amb una URL que ja no ho indica. [ProjectHours.vue:92][sessions].

Respostes fora d’ordre i setmana local: **corregides**.

## Seguiment · Economia

**Captures 6 i 21.**

**Escriptori:** els resultats tenen prou pes i l’absència de cost no es presenta com un marge fiable.

**Mòbil:** l’avís és llarg perquè conté un problema real i dues sortides útils. El detall plegat evita una successió innecessària de xifres.

La tarifa efectiva ja té separació correcta. **Aquesta vista arriba al nivell demanat.** [FinanceSummary.vue:74][finance].

## Seguiment · Pressupost i contracte

**Captures 3 i 18.**

**Escriptori i mòbil:** tres superfícies per a tres operacions diferenciades. Etiquetes persistents, pressupost vigent identificat i amplada controlada.

Les dues mancances anteriors estan corregides: reobrir la mateixa tarifa no reinicialitza el formulari, i el mes final de la bossa es conserva quan està brut. **No exigiria més compactació.** [HourlyBilling.vue:54][billing], [HourBankTerms.vue:20][bank].

## Automatitzacions

**Captures 1 i 16.**

**Escriptori i mòbil:** la regla es pot llegir com una instrucció: quan, condicions i accions. La incidència de la regla pausada rep la prioritat adequada.

L’editor incorpora entrada i retorn del focus. **El punt anterior està resolt.** [AutomationRules.vue:23][automations].

## Configuració

**Captures 10 i 25.**

**Escriptori i mòbil:** l’agrupació de les operacions secundàries funciona. La pantalla és llarga perquè conté configuració; no perquè hi hagi contenidors buits.

**El conflicte ja conserva la feina.** Això elimina el defecte greu de la ronda anterior.

Queda una discrepància concreta en l’estat de conflicte, no capturat: el botó diu **«Conserva els meus canvis i desa’ls sobre la nova versió»**, però `keepMyDetails()` només actualitza la versió base i tanca l’avís. **No desa.** L’usuari ha de prémer després el botó inferior. La interfície promet una acció que aquell clic no executa. [projects/[id].vue:212][keep], [ca.json:445][copy].

## Per arribar al 9/10 (UI) i al 9/10 (UX)

**La UI ja hi arriba.** Aquesta és la llista completa de correccions que exigeixo a partir de l’evidència revisada; no demano un altre redisseny.

1. **[UX · alt] Conservar l’estimació d’Hores davant de conflictes.**  
   A [ProjectHours.vue:41][hours], guardar valor inicial i versió base. El watcher només ha de sincronitzar mentre el camp estigui net o després d’un desament confirmat. Davant de `stale`, conservar l’intent i oferir una recuperació explícita. Afegir una regressió amb una estimació concurrent diferent; un error genèric amb dades iguals no detectaria aquest defecte.

2. **[UX · mitjà] Sincronitzar també l’absència del filtre de sessions.**  
   A [ProjectHours.vue:92][sessions], aplicar `next` encara que `f` sigui nul. Separar aquesta sincronització de la decisió d’obrir el desplegable. Verificar `unvalued → URL sense sessions` sense remuntar el component: selector i resultats han de tornar a Totes.

3. **[UX · mitjà] Fer coincidir el text del conflicte amb l’acció real.**  
   A [projects/[id].vue:212][keep] i [ca.json:445][copy], mantenir el comportament de preparació però canviar el text a «Conserva la meva edició» i indicar «Prem Desa les dades generals per aplicar-la». No anunciar un desament que no s’ha executat.

4. **[UX · baix] Retornar el focus en cancel·lar una plantilla nova.**  
   Donar un identificador estable al botó «Nova plantilla» d’`index.vue` i enfocar-lo després de tancar el formulari de [TemplateList.vue:38][template-form]. Conservar el nom, com ja es fa. Afegir aquest tancament al recorregut de teclat.

5. **[UX · mitjà] Tancar la verificació manual que el registre encara deixa oberta.**  
   Comprovar zoom/reflow, contrast de la marca efectiva i focus amb les barres fixes en les condicions indicades a [docs/verification.md:515][manual]. Registrar resultats concrets. **Això és verificació pendent, no una afirmació que les captures incompleixin WCAG.**

**El que falta ja no és “més disseny”. És acabar de fer fiable el comportament que el disseny promet.**

[css]: app/assets/css/main.css:15
[surfaces]: app/assets/css/main.css:183
[navigation]: app/pages/projects/[id].vue:321
[confirmed]: app/pages/projects/[id].vue:50
[projects]: app/pages/projects/index.vue:45
[project-list]: app/pages/projects/index.vue:175
[template]: app/components/TemplateList.vue:14
[template-form]: app/components/TemplateList.vue:38
[template-editor]: app/pages/projects/templates/[id].vue:64
[task-list]: app/components/ProjectTaskList.vue:45
[quick]: app/pages/projects/[id].vue:260
[board]: app/components/TaskBoard.vue:120
[milestones]: app/components/ProjectMilestones.vue:29
[updates]: app/components/ProjectUpdates.vue:35
[deliverables]: app/components/ProjectDeliverables.vue:22
[requests]: app/components/RequestList.vue:77
[documents]: app/components/ClientDocuments.vue:24
[document-retry]: app/components/ClientDocuments.vue:81
[portal]: app/components/ProjectPortalCard.vue:22
[hours]: app/components/ProjectHours.vue:41
[sessions]: app/components/ProjectHours.vue:92
[finance]: app/components/FinanceSummary.vue:74
[billing]: app/components/HourlyBilling.vue:54
[bank]: app/components/HourBankTerms.vue:20
[automations]: app/components/AutomationRules.vue:23
[keep]: app/pages/projects/[id].vue:212
[copy]: i18n/locales/ca.json:445
[verification]: docs/verification.md:503
[manual]: docs/verification.md:515