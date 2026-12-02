**Nota UI: 8/10.** La identitat visual és coherent i el mòbil ha millorat molt; encara hi ha massa alçada dedicada a controls i explicacions, i alguns elements interactius semblen text estàtic.

**Nota UX: 7,7/10.** L’arquitectura ja funciona i les xifres econòmiques són més honestes, però queden inconsistències entre vistes, pèrdues de context i formularis amb protecció desigual dels canvis.

**Encara no arriba al 9/10 en cap de les dues.** La millora és substancial; no és només cosmètica.

He revisat les 30 captures, la ronda anterior, `git status`, els canvis del diff i els components nous sense seguiment. No he modificat res ni executat proves. No penalitzo les dates natives ni els títols de proves. Les observacions de comportament que segueixen provenen del codi; les captures no demostren per si soles aquests recorreguts.

## Disseny global de la pàgina

**Ara sí que hi ha una estructura comprensible.** Tasques, Client i Seguiment agrupen funcions relacionades; Configuració deixa de ser el calaix de tot. El selector mòbil sempre mostra la destinació activa. És una correcció bona, no un pedaç. La fitxa també sincronitza la vista amb l’URL i associa pestanyes i panells: [projects/[id].vue:25](app/pages/projects/[id].vue:25), [projects/[id].vue:260](app/pages/projects/[id].vue:260).

**L’estil està ben aplicat en allò essencial.** DM Sans, pedra càlida, grafit, contorns, radis i targetes planes tenen continuïtat. No cal canviar la direcció visual. El CSS defineix els tokens correctes i permet substituir el primari amb la marca; per això no considero que els botons coral de les captures siguin, per si mateixos, un error. [main.css:15](app/assets/css/main.css:15), [main.css:92](app/assets/css/main.css:92).

**La densitat continua sent irregular.** Sol·licituds i Plantilles són concises. Hores i Configuració continuen sent llargues. A `mob-project-tasks`, entre la barra superior i la primera tasca encara hi ha aproximadament 470–500 px. Ja es pot treballar sense la frustració anterior, però la capçalera, la creació i els filtres continuen dominant el primer pantallàs. [projects/[id].vue:219](app/pages/projects/[id].vue:219), [ProjectTaskList.vue:39](app/components/ProjectTaskList.vue:39).

**Les caixes ja no són el principal problema.** S’han retirat formularis permanents i contenidors sobrers. No castigaria el buit sota una única fita o sol·licitud: omplir-lo seria decoració. Sí que castigaria l’alçada que impedeix arribar a una acció útil.

**No atribueixo un defecte a la barra inferior perquè travessi les captures llargues.** És compatible amb la captura d’un element fix. El layout reserva espai inferior; l’ocultació del focus s’ha de verificar interactivament. [default.vue:136](app/layouts/default.vue:136).

## Estat dels 26 punts de la ronda 1

«Resolt» significa que la correcció és visible o està implementada al codi; no equival a certificar-ne totes les proves interactives.

| # | Punt anterior | Veredicte |
|---|---|---|
| 1 | Economia incompleta | **Mal resolt parcialment:** titulars correctes; «Revisa les sessions» no identifica les sessions sense valorar. |
| 2 | Agrupar navegació | **Resolt.** |
| 3 | URL, historial i semàntica de pestanyes | **Resolt a la fitxa.** L’índex Projectes/Plantilles continua sense sincronització equivalent. |
| 4 | Compactar capçalera mòbil | **Mal resolt parcialment:** millora clara, però encara retarda molt el treball a Tasques. |
| 5 | TimerBar mòbil | **Resolt per a l’estat capturat.** |
| 6 | Files mòbils de tasques | **Resolt.** |
| 7 | Cerca, filtres i venciments | **Resolt a Llista.** No es conserva l’equivalència al Tauler. |
| 8 | Simplificar Tauler | **Resolt:** sense minimapa diminut ni columnes buides estirades. |
| 9 | Accions de 36 px | **Resolt en les accions assenyalades**, inclòs «Mou…». |
| 10 | Resum d’automatitzacions | **Mal resolt parcialment:** estructura correcta, però paràmetres i destinacions encara incomplets. |
| 11 | Markdown d’actualitzacions | **Resolt:** renderització del servidor i lectura de l’esborrany abans de publicar. |
| 12 | Composició d’Actualitzacions | **Resolt.** |
| 13 | Dividir Edita i protegir canvis | **Mal resolt parcialment:** divisió correcta; protecció limitada a Dades generals. |
| 14 | Formularis i correcció del pressupost | **Resolt** en els problemes assenyalats. |
| 15 | Semàntica d’Hores i sessions | **Resolt en contingut bàsic**; el recorregut de revisió de sessions encara és insuficient. |
| 16 | Hores compactes en mòbil | **Pendent:** continua una successió alta de blocs i repeticions. |
| 17 | Explicar tarifa efectiva | **Resolt.** |
| 18 | Sol·licituds mòbils | **Resolt.** |
| 19 | Estructura de versions | **Resolt.** |
| 20 | Formularis de lliurables a demanda | **Resolt.** |
| 21 | Documents: ajuda, vinculació i primaris | **Resolt visualment**; queda un problema de retorn del focus. |
| 22 | Editar i compartir fites | **Resolt.** |
| 23 | Seguiment a Projectes | **Resolt en dades**; el filtre corregit textualment es talla al mòbil. |
| 24 | Utilitzar plantilles des de la llista | **Resolt.** |
| 25 | Jerarquia visual i estats | **Mal resolt parcialment:** publicació corregida; queda coral decoratiu al pressupost i desplegables sense senyal visual. |
| 26 | Verificació dels recorreguts | **Pendent d’evidència d’execució d’aquesta ronda.** Hi ha proves adaptades, però això no demostra que hagin passat. |

## Llista de projectes

*Captures 14 i 29.*

**Escriptori:** ara és una vista operativa: responsable, consum, tasques obertes i bloquejos són visibles. La taula no necessita més indicadors.

**Mòbil:** conserva la informació important, però el filtre «Esborranys, actius i en espera» queda tallat. S’ha corregit el significat i s’ha espatllat la lectura. Dos `select` amb `flex-1` reparteixen l’amplada sense considerar la longitud de les opcions. [index.vue:134](app/pages/projects/index.vue:134).

**Ambdues:** Projectes/Plantilles només llegeix `route.query.tab` inicialment; clicar les pestanyes modifica estat local, no l’URL. La navegació de la fitxa és ara més sòlida que la de la seva porta d’entrada. [index.vue:21](app/pages/projects/index.vue:21), [index.vue:84](app/pages/projects/index.vue:84).

## Plantilles

*Captures 15 i 30.*

**Escriptori i mòbil:** bona correcció. «Nova plantilla» és contextual; «Crea un projecte» i «Edita» són accions diferenciades. La informació de contingut és suficient i la composició no necessita més pes visual. [TemplateList.vue:48](app/components/TemplateList.vue:48).

El defecte pendent és la navegació de l’índex esmentada abans. No inventaria un problema visual propi d’aquesta targeta.

He llegit també l’editor de plantilles; no en puntuo l’aparença perquè no hi ha captura. El seu desament condicionat a `dirty` continua sent més precís que el de Configuració. [templates/[id].vue:326](app/pages/projects/templates/[id].vue:326).

## Tasques · Llista

*Captures 12 i 27.*

**Escriptori:** els venciments ja tenen avís i les columnes són llegibles. Però la graella suma aproximadament **908 px mínims**, comptant columnes, gaps i padding, i s’activa des de `md`. Això crea un risc concret de desbordament en amplades intermèdies, encara que les dues captures extremes surtin bé. [ProjectTaskList.vue:62](app/components/ProjectTaskList.vue:62).

**Mòbil:** el títol té espai i el temporitzador ja no el comprimeix. El problema és anterior a les files: creació, cerca i dos filtres ocupen tres franges permanents. La primera tasca arriba massa tard per a la vista principal de treball.

**Ambdues:** els filtres viuen dins de `ProjectTaskList`. Canviar al Tauler desmunta el component i perd la cerca; el Tauler tampoc rep responsable ni consulta. No són dues representacions del mateix conjunt de treball. [ProjectTaskList.vue:17](app/components/ProjectTaskList.vue:17), [projects/[id].vue:320](app/pages/projects/[id].vue:320).

## Tasques · Tauler

*Captures 2 i 17.*

**Escriptori:** la navegació de columnes és llegible i les columnes buides ja no són pous de paper. El tall horitzontal de la quarta columna és acceptable en un tauler amb navegació explícita.

**Mòbil:** selector i anterior/següent funcionen millor que set pestanyes. Hi ha una petita redundància: «Pendent (9)» al selector i «Pendent 9» immediatament al cap de columna. [TaskBoard.vue:113](app/components/TaskBoard.vue:113), [TaskBoard.vue:149](app/components/TaskBoard.vue:149).

**El defecte seriós és de coherència:** moure una tasca refresca el Tauler, però no emet cap canvi al pare. El resum superior i les dades de Llista poden continuar mostrant l’estat anterior. Pots desbloquejar una tasca i continuar veient «1 bloquejada» a la mateixa pàgina. [TaskBoard.vue:38](app/components/TaskBoard.vue:38), [projects/[id].vue:322](app/pages/projects/[id].vue:322).

## Fites

*Captures 7 i 22.*

**Escriptori i mòbil:** edició visible, estat de publicació separat i eliminació dins de l’edició. És una resolució correcta. No penalitzo la poca densitat amb una única fita.

Queda un detall: el formulari de creació encara depèn visualment del placeholder per al nom i no mostra una etiqueta persistent de venciment. Té noms accessibles, però no la mateixa claredat visual que el formulari d’edició. [ProjectMilestones.vue:77](app/components/ProjectMilestones.vue:77).

## Client · Actualitzacions

*Captures 13 i 28.*

**Escriptori i mòbil:** el Markdown es llegeix correctament, el formulari està a demanda i la publicació ja no utilitza el color d’acció. La targeta és raonable.

**Pendent de comportament:** el text en edició és estat local. Canviar de vista desmunta el component sense una protecció de canvis equivalent a Dades generals. A més, «Nova actualització» pot reinicialitzar el formulari. L’existència d’un botó «Desa l’esborrany» no protegeix allò que encara no s’ha desat. [ProjectUpdates.vue:14](app/components/ProjectUpdates.vue:14), [projects/[id].vue:327](app/pages/projects/[id].vue:327).

## Client · Lliurables

*Captures 5 i 20.*

**Escriptori i mòbil:** versions, estat, fitxer i nota ja tenen una estructura de lectura. Formularis ocults fins que calen: correcte.

**«Comentaris» sembla una etiqueta morta.** És un `summary` convertit a `flex` sense una icona pròpia de desplegament. A les dues captures no s’entén que obri contingut. El mateix patró afecta l’històric de decisions quan existeix. [ProjectDeliverables.vue:134](app/components/ProjectDeliverables.vue:134).

**Error de recuperació:** la consulta no recull `error`; una fallada inicial pot acabar representada com una llista buida. «No hi ha lliurables» i «no els he pogut carregar» són estats diferents. [ProjectDeliverables.vue:11](app/components/ProjectDeliverables.vue:11), [ProjectDeliverables.vue:86](app/components/ProjectDeliverables.vue:86).

## Client · Sol·licituds

*Captures 9 i 24.*

**Escriptori:** neta i adequada.

**Mòbil:** conserva títol, estat, tipus, autor i activitat sense desplaçament lateral. Correcció aconseguida. [RequestList.vue:72](app/components/RequestList.vue:72).

El formulari de registre encara obre sense trasllat explícit del focus i no té «Cancel·la» dins seu; cal tornar al botó superior per tancar-lo. És una inconsistència respecte d’Actualitzacions i Lliurables, no un defecte visible de la llista tancada. [RequestList.vue:37](app/components/RequestList.vue:37).

## Client · Documents del client

*Captures 4 i 19.*

**Escriptori:** la revisió ja no competeix com un primari repetit. Bé.

**Mòbil:** el text introductori ocupa quatre línies abans del primer document. Explica sobretot descàrrega i arxivament, no ajuda a decidir quin document revisar. Hauria de ser ajuda secundària. [ClientDocuments.vue:35](app/components/ClientDocuments.vue:35).

**Teclat:** en seleccionar una tasca o prémer Escape desapareix el `select` que tenia el focus, sense restaurar-lo al botó «Enllaça a una tasca». La simplificació visual ha deixat inacabat el tancament de la interacció. [ClientDocuments.vue:20](app/components/ClientDocuments.vue:20), [ClientDocuments.vue:60](app/components/ClientDocuments.vue:60).

També falta distingir error de càrrega i absència de documents: línies 8 i 36.

## Client · Portal

*Captures 8 i 23.*

**Escriptori i mòbil:** la ubicació nova és correcta. El formulari té etiquetes i el text deixa clar què és publicable.

**El model esborrany/publicat no queda prou visible.** S’editen els valors de l’esborrany, però la publicació es representa principalment amb una data i un avís de canvis pendents. No es pot comparar fàcilment el contingut actualment publicat amb el que s’està preparant. El model ja retorna `portal.published`; falta mostrar-lo quan difereix. [ProjectPortalCard.vue:3](app/components/ProjectPortalCard.vue:3), [ProjectPortalCard.vue:51](app/components/ProjectPortalCard.vue:51).

«Publica» es desactiva mentre hi ha canvis sense desar, però no explica al costat que primer cal desar l’esborrany. També falta protecció en abandonar la vista. [ProjectPortalCard.vue:46](app/components/ProjectPortalCard.vue:46).

## Seguiment · Hores

*Captures 11 i 26.*

**Escriptori:** la semàntica ja és honesta: consum actual i previsió són diferents. Però hores tancades i pressupost repeteixen el resum superior.

**Mòbil:** és el punt visual menys resolt. Una dada rere l’altra, explicacions i espais converteixen un resum en un formulari llarg. L’estimació queda molt avall i «Sessions del projecte» encara més. El codi continua fent una sola columna de tots els blocs. [ProjectHours.vue:67](app/components/ProjectHours.vue:67).

**Sessions:** ara existeixen, però no indiquen si estan valorades ni permeten filtrar les que causen l’avís econòmic. El vincle final porta a `/time` sense context del projecte. [ProjectHours.vue:120](app/components/ProjectHours.vue:120).

La consulta demana les sessions sense límit explícit i el servei en retorna 100 per defecte: cal fer visible aquest abast o paginar. [ProjectHours.vue:48](app/components/ProjectHours.vue:48), `server/services/time.ts:173`.

## Seguiment · Economia

*Captures 6 i 21.*

**Escriptori i mòbil:** el problema de confiança de la ronda 1 està corregit. «Cost incomplet» i «Marge no determinat» dominen sobre la diferència parcial. La tarifa efectiva té explicació i provisionalitat. [FinanceSummary.vue:49](app/components/FinanceSummary.vue:49).

**El recorregut de correcció és massa genèric.** «Revisa les sessions» obre totes les sessions del projecte, no les que estan sense valorar. Amb una sessió sembla suficient; amb moltes obliga a investigar de nou. [FinanceSummary.vue:33](app/components/FinanceSummary.vue:33), [projects/[id].vue:212](app/pages/projects/[id].vue:212).

**Mòbil:** avís, targeta de resultats i detalls acumulen contenidors. Compactaria sobretot els detalls secundaris; no amagaria la incertesa per guanyar espai.

## Seguiment · Pressupost i contracte

*Captures 3 i 18.*

**Escriptori i mòbil:** separar-ho de Configuració era necessari. Les etiquetes de costos i la correcció a demanda estan bé.

**Text fora de context:** amb «Preu tancat» seleccionat, la targeta explica arrodoniments i càlculs «Per hores». És informació d’un altre mode ocupant el lloc de l’explicació pertinent. El paràgraf es mostra incondicionalment. [HourlyBilling.vue:103](app/components/HourlyBilling.vue:103).

**Coral decoratiu:** la ratlla del pressupost inicial utilitza `border-primary`. A les captures és coral, però no és una acció ni una incidència. Cal un contorn neutre i identificar «Vigent» amb text quan calgui. [BudgetCard.vue:77](app/components/BudgetCard.vue:77).

La correcció del pressupost també elimina el botó que l’obre sense focus explícit al formulari ni retorn en cancel·lar: línies 90–95.

## Automatitzacions

*Captures 1 i 16.*

**Escriptori i mòbil:** «Quan / Si / Fes» permet entendre la regla. «Revisa l’error» és correctament prioritari.

**Encara sembla una traducció de l’esquema tècnic.** «Una tasca està a punt de vèncer (1)» no diu què significa l’1. «Després és un de Bloquejada» és una frase mecànica. No critico el nom de la regla ni les dades fictícies: critico el format generat. [AutomationRules.vue:55](app/components/AutomationRules.vue:55).

**«Envia un webhook» no permet verificar a on.** `actionDetail()` omet `destinationId`, tot i que l’editor disposa de destinacions amb nom. [AutomationRules.vue:61](app/components/AutomationRules.vue:61), `AutomationEditor.vue:25`.

**Mòbil:** «Com funcionen les regles?» no té senyal visual de desplegament. I la botonera continua mostrant totes les accions per regla; la situació d’error hauria de dominar més clarament les secundàries. [AutomationRules.vue:81](app/components/AutomationRules.vue:81), [AutomationRules.vue:115](app/components/AutomationRules.vue:115).

## Configuració

*Captures 10 i 25.*

**Escriptori:** ordre molt millor. Ja no hi ha la graella desequilibrada de la ronda anterior.

**Mòbil:** continua una pantalla llarga perquè Enllaços externs exposa tot el formulari encara que no hi hagi cap enllaç. No cal desplegar quatre controls per presentar una capacitat que potser no s’utilitzarà. [ExternalLinks.vue:33](app/components/ExternalLinks.vue:33).

**El botó principal promet una necessitat inexistent:** «Desa les dades generals» està actiu sense canvis. Ja existeix `detailsDirty`, però el botó només es desactiva durant l’enviament. [projects/[id].vue:203](app/pages/projects/[id].vue:203), [projects/[id].vue:386](app/pages/projects/[id].vue:386).

Participants presenta un selector «—» sense explicar que encara no hi ha participants explícits. És una petita però innecessària ambigüitat: buit, càrrega o cap membre? [projects/[id].vue:395](app/pages/projects/[id].vue:395).

## Per arribar al 9/10 (UI) i al 9/10 (UX)

Aquesta és la llista completa de canvis que considero necessaris dins de l’abast revisat, ordenada per prioritat.

1. **[UX · alt] Sincronitzar Tauler, Llista i resum.** A `TaskBoard.vue:38`, emetre `changed` després d’un moviment acceptat. A `projects/[id].vue:322`, recarregar tasques i resum sense tornar a refrescar innecessàriament el mateix tauler. Verificar que desbloquejar/completar actualitza immediatament els comptadors.

2. **[UX · alt] Protegir els formularis en canviar de vista.** Ampliar el mecanisme de canvis pendents de Dades generals a Actualitzacions, Portal, estimació d’Hores i formularis de pressupost/lliurables. Conservar l’esborrany durant la navegació interna o avisar abans de descartar-lo; protegir també enrere/endavant i sortida de pàgina.

3. **[UX · alt] Fer que «Revisa les sessions» resolgui el problema indicat.** Exposar per API l’estat de valoració i el motiu; obrir Hores filtrat per sessions sense valorar. Mantenir projecte i filtre en passar a Temps. Mostrar límit/paginació i un estat de càrrega explícit. Ubicacions: `FinanceSummary.vue:33`, `ProjectHours.vue:43` i servei de temps.

4. **[UX · alt] Compartir cerca i responsable entre Llista i Tauler.** Elevar-los a `projects/[id].vue`; passar `q` i `assigneeId` al Tauler i conservar-los en canviar de representació. Definir explícitament com es representa el filtre d’estat en cada vista.

5. **[UI · alt] Compactar Hores.** A `ProjectHours.vue:67`, agrupar hores consumides i pressupost en una fila compacta en mòbil; situar consum i previsió junts; col·locar l’estimació al costat de la previsió. Reduir les notes a una explicació breu i ajuda desplegable. Fer accessible l’entrada a sessions abans del llarg detall secundari.

6. **[UI · alt] Corregir l’amplada intermèdia de Llista.** A `ProjectTaskList.vue:62`, activar la graella segons l’amplada disponible del contenidor o mantenir el format apilat fins que hi càpiguen les columnes. No dependre només de `md` amb més de 900 px de contingut mínim.

7. **[UI · mitjà] Reduir la zona anterior a les tasques en mòbil.** A la fitxa, conservar nom, estat i resum operatiu compacte; passar metadades secundàries a detall. A Llista, conservar la cerca i reunir responsable/estat sota «Filtres», mostrant sempre els filtres actius i el seu comptador.

8. **[UX · alt] Diferenciar càrrega fallida i llista buida.** Recollir `error` i oferir reintent a Lliurables, Documents i Automatitzacions. Només mostrar els estats buits després d’una resposta correcta. Aplicar el mateix criteri a les consultes de pressupost i costos.

9. **[UX · mitjà] Completar les frases d’automatització.** A `AutomationRules.vue:55`, traduir paràmetres amb unitats: «1 dia abans del venciment». Generar condicions naturals: «El nou estat és Bloquejada». Incloure el nom de destinació dels webhooks i els detalls necessaris de cada acció.

10. **[UI · mitjà] Fer visibles els desplegables.** Afegir un chevron que canviï d’orientació a Comentaris, Històric de decisions i ajuda d’Automatitzacions. Reutilitzar el patró que ja funciona a «Sessions del projecte».

11. **[UX · mitjà] Completar el focus dels formularis a demanda.** Documents: retornar al botó després de vincular o cancel·lar. Pressupost: enfocar el primer camp i retornar al desencadenant. Sol·licituds: focus inicial i «Cancel·la» dins del formulari. No deixar desaparèixer el control enfocat sense un destí explícit.

12. **[UX · mitjà] Mostrar què està publicat al Portal.** Quan esborrany i publicació difereixin, presentar un resum «Publicat actualment» i separar-lo de «Esborrany». Explicar al costat de «Publica» que primer cal desar els canvis.

13. **[UX · mitjà] Sincronitzar Projectes/Plantilles amb l’URL.** Substituir l’assignació local de `index.vue:84` per navegació amb query reactiva i restauració amb enrere/endavant, equivalent a la fitxa.

14. **[UI · mitjà] Fer llegible el filtre de projectes al mòbil.** A `index.vue:140`, donar-li una fila completa o un nom curt amb explicació visible del conjunt inclòs. No deixar que la fletxa tapi el text seleccionat.

15. **[UI · mitjà] Afinar Configuració.** Desactivar el desament si `!detailsDirty`; mostrar «Cap participant afegit» quan correspongui; obrir Enllaços externs amb «Afegeix un enllaç» en comptes de mostrar permanentment el formulari buit.

16. **[UX · mitjà] Fer contextual l’ajuda del contracte.** A `HourlyBilling.vue:103`, explicar preu tancat, hores o bossa segons el mode seleccionat. No mostrar el càlcul per hores com a text principal d’un contracte de preu tancat.

17. **[UI · baix] Eliminar el color d’acció del pressupost vigent.** Canviar `border-primary` per grafit o una línia neutra; reservar la identificació de vigència a una etiqueta textual.

18. **[UI · baix] Acabar els detalls de densitat.** Amagar el duplicat de títol/comptador de columna al Tauler mòbil, mantenint-ne la semàntica accessible; moure l’explicació llarga de Documents a ajuda; reunir les accions menys freqüents d’Automatitzacions en un menú secundari.

19. **[UI · baix] Etiquetar persistentment la creació de fites.** Afegir «Nom de la fita» i «Venciment» sense convertir el formulari en una nova targeta.

20. **[UX · alt] Tancar la verificació amb resultats, no només amb fitxers de proves.** Executar els recorreguts modificats amb teclat i tacte, focus sota barres fixes, historial, errors de xarxa, canvis pendents, moviment entre estats i reflow a amplades intermèdies/zoom. Mesurar contrast amb la marca efectiva i registrar resultats a `docs/verification.md`. Les proves adaptades de `e2e/a11y.spec.ts` i `e2e/keyboard-task-board.spec.ts` són una base, no una certificació d’aquesta ronda.