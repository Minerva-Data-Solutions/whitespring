**Nota UI: 8,7/10.** La identitat ja és coherent i les pantalles principals estan ben resoltes; Economia i Configuració encara gasten massa espai vertical en informació secundària.

**Nota UX: 8,2/10.** La navegació i el treball amb tasques han millorat substancialment, però encara hi ha pèrdua potencial de canvis, informació econòmica que pot quedar desactualitzada i recorreguts de revisió incomplets.

**Encara no arriba al 9/10 en cap de les dues.** Ara, però, el que falta és concret: no cal una altra reorganització general.

He contrastat les 30 captures amb el codi actual, `git status`, els canvis del diff i els components nous. No he modificat res ni executat proves. Distingeixo els defectes visibles dels comportaments deduïts del codi. No penalitzo dates natives, dades fictícies ni la barra inferior travessant captures llargues.

## Disseny global de la pàgina

**L’arquitectura ja funciona.** Sis seccions, subpestanyes contextuals i selector mòbil amb la destinació completa. És una estructura comprensible, amb URL i historial. No tornaria a moure contingut entre pestanyes. [projects/[id].vue:27](app/pages/projects/[id].vue:27).

**El brutalisme suau està ben aplicat.** Pedra, grafit, DM Sans, contorns, radis i ombres d’acció formen un sistema recognoscible. Els estats tenen text, no només color. El coral capturat s’utilitza en primaris i incidències; no el penalitzo, atesa la configuració de marca i el criteri que has fixat. [main.css:15](app/assets/css/main.css:15), [main.css:92](app/assets/css/main.css:92), [main.css:199](app/assets/css/main.css:199).

**La capçalera mòbil ja és acceptable.** Continua sent generosa, però la primera tasca apareix aproximadament als 450 px i els filtres han deixat d’ocupar diverses files permanents. No exigiria seguir comprimint-la a costa de llegibilitat. El problema de densitat s’ha desplaçat a pantalles concretes, especialment Economia.

**La consistència visual supera la consistència de comportament.** Dues targetes poden tenir el mateix aspecte i, tanmateix, una protegir l’esborrany i l’altra descartar-lo; una refrescar Economia i l’altra deixar-la antiga. Aquest és ara el defecte transversal més important.

**Accessibilitat: bona base, certificació pendent.** Hi ha focus global, controls etiquetats i alternativa al drag-and-drop. Però el mateix registre reconeix que falta executar la suite e2e de producció, mesurar contrast amb la marca efectiva i verificar focus sota barres fixes. No ho converteixo en un suspens inventat, però tampoc en un AA acreditat. [main.css:143](app/assets/css/main.css:143), [verification.md:471](docs/verification.md:471).

## Estat dels 20 punts de la revisió anterior

Faig servir la llista final de **20 canvis** del document que has indicat, no la taula històrica de 26 punts que aquell document també contenia.

«Resolt» vol dir visible o implementat; no implica que jo n’hagi executat el recorregut.

| # | Punt anterior | Veredicte actual |
|---|---|---|
| 1 | Sincronitzar Tauler, Llista i resum | **Resolt.** `changed` arriba al pare i recarrega tasques i resum. |
| 2 | Protegir formularis en canviar de vista | **Mal resolt: cobertura parcial.** El registre existeix, però Contracte, tarifes i editor d’automatitzacions no s’hi registren. |
| 3 | Revisar les sessions que causen l’avís | **Mal resolt: gairebé.** Hi ha filtre de cost desconegut, però es reutilitza per al problema diferent de preu desconegut; `/time` perd context i el límit de 500 queda sense continuació. |
| 4 | Compartir cerca i responsable | **Resolt.** Estat al pare i props comunes. |
| 5 | Compactar Hores | **Resolt.** Consum, previsió i estimació junts; detall secundari plegat. |
| 6 | Corregir amplades intermèdies de Llista | **Resolt al codi.** Consulta de contenidor; també hi ha comprovació documentada a 900 px. |
| 7 | Reduir controls abans de les tasques | **Resolt amb un compromís acceptable.** Cerca visible i filtres a demanda. |
| 8 | Distingir errors i buits | **Resolt als components assenyalats.** Queda la mateixa mancança a tarifes horàries. |
| 9 | Frases completes d’automatització | **Resolt.** Unitats, condicions naturals i nom del webhook. |
| 10 | Fer visibles els desplegables | **Resolt.** Patró `disclosure` amb chevron i orientació. |
| 11 | Focus de formularis a demanda | **Resolt als tres casos assenyalats:** Documents, Pressupost i Sol·licituds. |
| 12 | Comparar esborrany i publicació del Portal | **Mal resolt.** La comparació apareix segons l’esborrany desat, no segons el text que estàs editant. |
| 13 | URL de Projectes/Plantilles | **Resolt.** Query reactiva i navegació. |
| 14 | Filtre de projectes mòbil llegible | **Resolt.** Fila completa. |
| 15 | Afinar Configuració | **Resolt.** Desament condicionat, participants explicats i enllaços a demanda. |
| 16 | Ajuda contextual del contracte | **Resolt.** El text correspon al mode seleccionat. |
| 17 | Retirar coral decoratiu del pressupost | **Resolt.** Línia neutra i etiqueta «vigent». |
| 18 | Duplicats i accions secundàries | **Resolt.** Tauler mòbil sense capçalera duplicada; Documents i Automatitzacions amb desplegables. |
| 19 | Etiquetes persistents de Fites | **Resolt.** Nom i venciment visibles. |
| 20 | Verificació executada | **Pendent de tancament.** Hi ha resultats de serveis i comprovacions en desenvolupament; falta la verificació final declarada al document. |

## Llista de projectes

**Captures 14 i 29.**

**Escriptori:** és una bona llista operativa. Nom, responsable, estat, venciment i seguiment tenen un ordre útil. No necessita més targetes ni més mètriques.

**Mòbil:** el filtre llarg ja es llegeix sencer i cada projecte conserva les dades essencials. El volum d’informació per fila és raonable. [index.vue:146](app/pages/projects/index.vue:146).

**Queda un problema fora de l’estat capturat:** «Nou projecte» obre un formulari extens sense focus inicial explícit ni protecció en abandonar la pàgina. El formulari és estat local i l’índex no té guardes de canvis pendents. És una incoherència amb la fitxa, que sí que les incorpora. [index.vue:39](app/pages/projects/index.vue:39), [index.vue:91](app/pages/projects/index.vue:91).

## Plantilles

**Captures 15 i 30.**

**Escriptori i mòbil:** la targeta està resolta. Contingut, visibilitat i accions diferenciades; cap informació ornamental. No castigaria el buit de pantalla quan només hi ha una plantilla. [TemplateList.vue:48](app/components/TemplateList.vue:48).

**L’editor té una protecció incompleta:** calcula `dirty` per habilitar el desament, però no protegeix la sortida. A més, `watch(tpl)` reinicialitza el formulari, mentre compartir/arxivar provoca un `refresh()`. Això permet que una acció lateral substitueixi modificacions locals encara no desades. No puntuo visualment aquest editor perquè no té captura; sí que assenyalo el comportament del codi. [templates/[id].vue:58](app/pages/projects/templates/[id].vue:58), [templates/[id].vue:148](app/pages/projects/templates/[id].vue:148).

## Tasques · Llista

**Captures 12 i 27.**

**Escriptori:** bona densitat i alineació. La graella ara s’activa segons l’espai real disponible. [ProjectTaskList.vue:45](app/components/ProjectTaskList.vue:45).

**Mòbil:** títol, temporitzador i camps ja no competeixen en una sola fila. No reduiria més els controls per guanyar alçada.

**La correcció anterior està feta:** cerca i responsable són compartits; els filtres actius tenen representació visible i eliminació individual. [ProjectTaskFilters.vue:18](app/components/ProjectTaskFilters.vue:18).

No hi veig un defecte propi que justifiqui redissenyar aquesta vista.

## Tasques · Tauler

**Captures 2 i 17.**

**Escriptori:** el tall horitzontal de columnes és acceptable perquè hi ha navegació explícita. Les columnes buides tenen l’alçada que necessiten.

**Mòbil:** una columna amb selector i anterior/següent és una bona adaptació. El duplicat de capçalera ha desaparegut.

**Dos detalls funcionals pendents:**

- Si una cerca no troba res, el component mostra l’estat buit genèric del tauler. No distingeix «no hi ha tasques» de «els filtres no troben coincidències», com sí que fa Llista. [TaskBoard.vue:114](app/components/TaskBoard.vue:114).
- En mòbil, les columnes Fet/Cancel·lat mostren el botó de plegar, però `folded()` exigeix `!narrow`. Per tant, el botó modifica estat sense plegar visualment la columna. És una acció sense efecte visible. [TaskBoard.vue:19](app/components/TaskBoard.vue:19), [TaskBoard.vue:157](app/components/TaskBoard.vue:157).

Aquests estats no apareixen a les captures; són defectes del codi.

## Fites

**Captures 7 i 22.**

**Escriptori i mòbil:** formulari etiquetat, estat de publicació inequívoc i accions separades. La vista ja està bé.

**Queda un forat en l’edició:** amb diverses fites, prémer «Edita» en una altra substitueix directament `editing` i `form`, sense preguntar pels canvis de la primera. La protecció actual només cobreix abandonar la vista. [ProjectMilestones.vue:29](app/components/ProjectMilestones.vue:29).

No cal canviar la composició; cal protegir aquesta transició.

## Client · Actualitzacions

**Captures 13 i 28.**

**Escriptori i mòbil:** lectura correcta, Markdown renderitzat i publicació diferenciada. El formulari a demanda és adequat.

**Petit defecte visual verificable:** la primera actualització té una ratlla superior innecessària. `first:border-t-0` no s’aplica perquè abans de l’`article` hi ha nodes d’estat condicional; a la captura es veu la línia sobre «Setmana 1». El selector espera que l’article sigui el primer fill, no el primer article. [ProjectUpdates.vue:83](app/components/ProjectUpdates.vue:83).

**Defecte de recuperació:** `close()` apaga `open`; el detector de canvis deixa de comptar el text. Tornar a «Nova actualització» executa `startNew()` i el buida. Un Escape accidental pot acabar en pèrdua de text sense avís. [ProjectUpdates.vue:17](app/components/ProjectUpdates.vue:17), [ProjectUpdates.vue:31](app/components/ProjectUpdates.vue:31).

## Client · Lliurables

**Captures 5 i 20.**

**Escriptori i mòbil:** la jerarquia de versió, publicació, resposta i fitxer funciona. «Comentaris» ja sembla desplegable. No cal tornar a tocar la targeta tancada.

**Queda el canvi entre formularis d’upload:** `openUpload(d)` substitueix `uploadFor` sense comprovar si l’anterior tenia un fitxer seleccionat. El formulari anterior es desmunta i el fitxer es perd; `fileChosen` és, a més, un booleà compartit entre lliurables. [ProjectDeliverables.vue:18](app/components/ProjectDeliverables.vue:18).

La protecció de navegació és bona, però no protegeix canviar de lliurable dins la mateixa pantalla.

## Client · Sol·licituds

**Captures 9 i 24.**

**Escriptori i mòbil:** vista clara i proporcionada. Tipus, estat, autor i activitat es mantenen sense forçar una taula al telèfon.

El formulari ara té focus inicial, Cancel·la i retorn al botó. **El problema anterior està resolt.** [RequestList.vue:15](app/components/RequestList.vue:15), [RequestList.vue:54](app/components/RequestList.vue:54).

No hi afegiria canvis visuals per justificar una altra ronda.

## Client · Documents del client

**Captures 4 i 19.**

**Escriptori i mòbil:** ajuda plegada, revisió prioritària sense coral repetitiu i accions llegibles. El retorn del focus després d’enllaçar està implementat.

**Un detall de recuperació continua mal resolt:** `act()` captura l’error sense retornar si ha funcionat; `link()` tanca el selector igualment. Si vincular falla, desapareix el control de reintent tot i no haver-se completat l’acció. [ClientDocuments.vue:13](app/components/ClientDocuments.vue:13).

Cal mantenir selector i selecció oberts quan falla. No cal alterar la composició capturada.

## Client · Portal

**Captures 8 i 23.**

**Escriptori i mòbil:** l’estat capturat és entenedor: publicació al dia, cap canvi pendent i botons desactivats amb explicació. Bé.

**La comparació encara arriba tard.** `unpublished` compara `portal.published` amb `props.portal.clientObjective/clientStatus`, no amb `draft`. Si tot estava publicat i comences a escriure, «Publicat actualment» no apareix fins després de desar. Precisament quan estàs decidint què canviar és quan més falta fa la comparació. [ProjectPortalCard.vue:18](app/components/ProjectPortalCard.vue:18), [ProjectPortalCard.vue:56](app/components/ProjectPortalCard.vue:56).

**També hi ha risc de sobreescriptura:** el `watchEffect` copia les props al formulari sense comprovar `dirty`; activar/desactivar el portal o refrescar després d’una operació pot substituir el que s’estava escrivint. [ProjectPortalCard.vue:12](app/components/ProjectPortalCard.vue:12).

## Seguiment · Hores

**Captures 11 i 26.**

**Escriptori:** consum i previsió ja tenen una relació espacial clara.

**Mòbil:** aquesta vegada sí: resum compacte, estimació a mà i explicacions secundàries plegades. Considero resolta la crítica anterior de densitat. [ProjectHours.vue:92](app/components/ProjectHours.vue:92).

**Les sessions encara tenen dos límits mal comunicats:**

- «Carrega més» s’atura a 500. En arribar-hi, `maybeMore` passa a fals encara que existeixin més sessions; desapareix qualsevol continuació o advertiment de truncament. [ProjectHours.vue:69](app/components/ProjectHours.vue:69).
- El salt a Temps continua sent `/time`, sense projecte ni filtre. Es torna a perdre el context que s’acaba de construir. [ProjectHours.vue:162](app/components/ProjectHours.vue:162).

## Seguiment · Economia

**Captures 6 i 21.**

**Escriptori:** la incertesa està ben expressada. No tornaria a penalitzar «Cost incomplet» ni «Marge no determinat»: són els titulars correctes.

**Mòbil:** continua sent la vista menys afinada visualment. L’avís ocupa un bloc gran, després venen tres resultats apilats i finalment dades i explicacions repetides. «Hores tancades» ja existeix a la capçalera; «Hores valorades amb tarifa general: 0» no mereix el mateix espai permanent que un resultat econòmic. [FinanceSummary.vue:73](app/components/FinanceSummary.vue:73).

**Problema funcional important:** els avisos de **preu de venda desconegut** i de **cost desconegut** comparteixen `links.sessions`. La fitxa sempre genera `sessions=unvalued`, que filtra costos desconeguts. Una sessió pot tenir cost conegut i no tenir preu de venda: l’avís existeix, però el botó pot portar a una llista que no conté la sessió problemàtica. [FinanceSummary.vue:26](app/components/FinanceSummary.vue:26), [projects/[id].vue:236](app/pages/projects/[id].vue:236).

Aquest cas no es veu a les captures de preu tancat; el codi sí que el demostra.

## Seguiment · Pressupost i contracte

**Captures 3 i 18.**

**Escriptori i mòbil:** l’explicació del contracte és pertinent, el pressupost vigent és neutre i els camps estan etiquetats. Les correccions visuals anteriors estan fetes.

**Tres problemes de comportament:**

- **Costos desconnectats d’Economia.** `DirectCosts` refresca només la seva llista i no emet cap canvi al pare. La consulta econòmica viu al pare i canviar de pestanya no la recarrega. Afegir o retirar un cost pot deixar Economia mostrant els imports anteriors. [DirectCosts.vue:13](app/components/DirectCosts.vue:13), [projects/[id].vue:375](app/pages/projects/[id].vue:375).
- **Contracte i tarifes sense protecció de canvis.** `HourlyBilling` manté formularis locals però no utilitza el registre de canvis pendents. [HourlyBilling.vue:18](app/components/HourlyBilling.vue:18).
- **Un error corregint el pressupost pot esborrar l’intent.** `saveInitial()` refresca també després d’error; el `watchEffect` torna a copiar les xifres del servidor sobre el formulari. [BudgetCard.vue:21](app/components/BudgetCard.vue:21).

A més, tarifes horàries encara confon absència amb càrrega fallida: la consulta no recull `error`, però la UI presenta «sense preu» quan la llista és buida. [HourlyBilling.vue:14](app/components/HourlyBilling.vue:14).

## Automatitzacions

**Captures 1 i 16.**

**Escriptori i mòbil:** la regla ja es pot entendre sense obrir l’editor. «1 dia abans», condició natural i nom del webhook: resolt. L’error domina sobre les accions secundàries. [AutomationRules.vue:57](app/components/AutomationRules.vue:57).

**No confonguem una llista millor amb un editor acabat.** `AutomationEditor` conserva el formulari localment però no registra canvis pendents. Canviar de secció pot descartar una regla a mig redactar, malgrat que altres editors de la mateixa fitxa sí que avisen. [AutomationEditor.vue:29](app/components/AutomationEditor.vue:29).

La llargada de les targetes capturades és justificable pel contingut. No retallaria condicions ni destinataris per fer-les més boniques.

## Configuració

**Captures 10 i 25.**

**Escriptori:** ordre correcte; amplada de formulari controlada; desament propi identificable.

**Mòbil:** la part inferior encara dedica tres targetes completes a Àrea, Enllaços externs i Plantilla, cadascuna amb molt poc contingut i una única acció. Ara que els formularis són a demanda, aquests contenidors tenen més protagonisme que la seva funció. [projects/[id].vue:431](app/pages/projects/[id].vue:431).

Les agruparia en una sola secció de files, mantenint cada acció independent. No plegaria Dades generals ni Participants.

El botó desactivat sense canvis i l’explicació dels participants ja estan correctes. [projects/[id].vue:412](app/pages/projects/[id].vue:412).

## Per arribar al 9/10 (UI) i al 9/10 (UX)

Llista completa del que considero necessari dins d’aquest abast, ordenada per impacte.

1. **[UX · alt] Refrescar Economia quan canvien els costos.**  
   A `DirectCosts.vue`, emetre `changed` després d’afegir, retirar o modificar un cost acceptat pel servidor. A `projects/[id].vue:375`, escoltar-lo i executar `refreshFinance()`. Comprovar el recorregut Economia → Pressupost → afegir cost → Economia sense recarregar la pàgina.

2. **[UX · alt] Completar la protecció dels esborranys.**  
   Registrar Contracte/tarifes, termes de bossa i Automatitzacions amb `useUnsavedForm`. Afegir guardes pròpies a creació de projectes i editor de plantilles. Cobrir també substituir un formulari dins la mateixa vista: altra fita, altre upload o altra regla. Escape ha de conservar el contingut recuperable o demanar descart si el perdrà.

3. **[UX · alt] Evitar sobreescriptures després d’errors o accions laterals.**  
   A Portal, correcció del pressupost i editor de plantilles, conservar una còpia base i sincronitzar des del servidor només quan el formulari està net o després d’un desament confirmat. Un error ha de deixar els valors introduïts disponibles per corregir-los; un conflicte ha de mostrar l’estat del servidor sense destruir silenciosament el text local.

4. **[UX · alt] Separar sessions sense cost i sessions sense preu.**  
   Ampliar el contracte i servei de sessions amb filtres explícits per a les dues incidències. `FinanceSummary` ha de rebre enllaços diferents i cada avís ha d’obrir el conjunt que el causa. No reutilitzar `unvalued` per a problemes de facturació.

5. **[UX · mitjà] Acabar el recorregut de sessions.**  
   A `ProjectHours.vue`, implementar paginació amb continuació real o mostrar explícitament el límit assolit amb accés al conjunt complet. Passar projecte i filtre a Temps i fer que aquella vista els consumeixi. Sincronitzar també el selector Totes/Sense valorar amb l’URL perquè l’adreça representi el que es veu.

6. **[UX · mitjà] Comparar el Portal amb l’edició actual.**  
   Separar dos càlculs: «hi ha esborrany desat pendent de publicar» i «el formulari actual difereix del publicat». Mostrar «Publicat actualment» amb el segon; habilitar Publica amb el primer i només quan no hi hagi canvis sense desar.

7. **[UX · mitjà] Completar errors i reintents.**  
   A `HourlyBilling.vue`, capturar `error`, mostrar `LoadError` i no afirmar que no hi ha tarifes quan la consulta falla. A `ClientDocuments.vue`, fer que `act()` retorni èxit/error i tancar la vinculació només després d’èxit.

8. **[UX · mitjà] Corregir els dos estats residuals del Tauler.**  
   Diferenciar «cap tasca» de «cap coincidència» i oferir netejar filtres. Amagar «Plega» en mòbil o implementar-ne un efecte real; no deixar un botó que no altera la vista.

9. **[UI · mitjà] Compactar Economia sense amagar la incertesa.**  
   Conservar avís, import acordat, cost i marge sempre visibles. Passar hores valorades amb tarifa general, desglossaments secundaris i notes de càlcul a «Detall del càlcul». Evitar repetir permanentment les hores de la capçalera. Mantenir tarifa efectiva i una nota curta de provisionalitat visibles.

10. **[UI · mitjà] Reduir els contenidors secundaris de Configuració.**  
    Agrupar Àrea, Enllaços i Plantilla en una sola superfície amb files separades: títol, valor/resum i acció. En mòbil, acció sota el resum quan no hi càpiga; formularis desplegats dins la seva fila. Conservar els permisos i desaments independents.

11. **[UI · baix] Eliminar el separador inicial d’Actualitzacions.**  
    Posar els articles dins un contenidor propi o aplicar la vora només a `article + article`. No dependre de `first-child` quan hi ha missatges de càrrega/error abans.

12. **[UX · alt] Tancar la verificació d’accessibilitat i recuperació.**  
    Executar el build i les e2e pendents; afegir els recorreguts concrets anteriors. Verificar teclat, retorn del focus, zoom/reflow, contrast de la marca efectiva i focus sota les barres fixes. Registrar resultats i limitacions a `docs/verification.md`, separant proves automàtiques de comprovacions manuals.

**No faria una quarta ronda de reorganització visual.** Mantindria navegació, Llista, Fites, Plantilles i Sol·licituds. El 9/10 depèn ara de polir Economia i Configuració, i sobretot de fer que els comportaments siguin tan consistents com ja ho són les pantalles.