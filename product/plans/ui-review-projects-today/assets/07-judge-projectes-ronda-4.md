**Nota UI: 9/10.** La composició ja és coherent, llegible i recognoscible; les correccions d’Economia i Configuració han eliminat els principals excessos visuals.

**Nota UX: 8,3/10.** Els recorreguts principals funcionen conceptualment, però la protecció dels esborranys té un defecte transversal real i encara queden recuperacions d’error incompletes.

**La UI ja arriba al 9. La UX encara no.** No cal una altra reorganització de pestanyes.

He revisat les 30 captures, `git status`, el diff i els components nous. No he modificat fitxers. Accepto els resultats de proves que aportes; no els he tornat a executar. Sí que he executat una reproducció mínima en memòria amb Vue i Vue Router per contrastar el problema de navegació explicat a continuació.

## Disseny global de la pàgina

**El sistema visual està ben aplicat.** Superfícies planes, contorns, radis, tipografia i ombres tenen funcions identificables. Els estats inclouen text. El CSS defineix la paleta i permet substituir el primari per la marca: el coral de les captures no és, per si mateix, una infracció del criteri indicat. [main.css:15](app/assets/css/main.css:15), [main.css:92](app/assets/css/main.css:92), [main.css:183](app/assets/css/main.css:183).

**La navegació té una jerarquia comprensible.** Sis seccions a escriptori, subpestanyes contextuals i una destinació completa al selector mòbil. La capçalera ocupa espai, però ofereix context útil. No la comprimira més ni tornaria a redistribuir les seccions. [projects/[id].vue:290](app/pages/projects/[id].vue:290).

**El defecte greu és darrere de les pestanyes.** `go()` assigna `pending` abans que el router accepti la navegació. `tab` prioritza aquest valor i els `v-if` canvien immediatament el component. Quan aquest es desmunta, elimina el seu registre de canvis pendents. La guarda pot trobar-se, doncs, amb el registre buit.

La reproducció mínima amb les dependències instal·lades ha donat aquesta seqüència:

```text
draft mounted
draft unmounted
guard dirty=0
draft mounted
```

Fins i tot forçant que la guarda rebutgi la navegació, el formulari anterior ja s’ha desmuntat. **Tornar a mostrar-lo no recupera el seu estat local.** Això afecta tant les pestanyes d’escriptori com el selector mòbil; no afirmo que afecti igualment tots els enllaços o el botó Enrere. [projects/[id].vue:52](app/pages/projects/[id].vue:52), [projects/[id].vue:62](app/pages/projects/[id].vue:62), [projects/[id].vue:231](app/pages/projects/[id].vue:231), [useUnsaved.ts:22](app/composables/useUnsaved.ts:22).

**Accessibilitat:** les proves executades són un avanç real i retiro la crítica anterior de «suite de producció pendent». No interpreto la barra inferior travessant les captures llargues com una prova de contingut inaccessible. Tampoc converteixo axe en una certificació completa de comportament: el defecte anterior no és una infracció que axe hagi de detectar.

## Estat dels 12 punts de la ronda anterior

Comparo amb la **llista final de 12 canvis** del document indicat, no amb la seva taula retrospectiva de 20 punts.

| # | Punt anterior | Estat actual |
|---|---|---|
| 1 | Refrescar Economia després de modificar costos | **Resolt.** `DirectCosts` emet `changed` i el pare refresca Economia. |
| 2 | Completar la protecció d’esborranys | **Mal resolt.** S’han registrat més formularis, però el canvi anticipat de pestanya desmunta el formulari abans de validar la sortida. També queden omissions locals. |
| 3 | Evitar sobreescriptures després d’errors | **Resolt als tres casos assenyalats:** Portal, pressupost inicial i editor de plantilles conserven millor l’edició. El mateix problema persisteix a Configuració i al final de la bossa d’hores. |
| 4 | Separar sessions sense cost i sense preu | **Resolt.** Enllaços i filtres diferenciats. |
| 5 | Acabar el recorregut de sessions | **Mal resolt parcialment.** Límit explícit i context a Temps corregits; queden sincronització amb l’URL i respostes fora d’ordre. |
| 6 | Comparar Portal amb l’edició actual | **Resolt.** `formDiffers` compara el formulari amb el publicat. |
| 7 | Completar errors i reintents | **Mal resolt parcialment.** Tarifes mostra l’error; Documents conserva la selecció, però no ofereix un reintent directe de la mateixa opció. |
| 8 | Corregir buits i plegat mòbil del Tauler | **Resolt.** Buit filtrat diferenciat i botó de plegat retirat en mòbil. |
| 9 | Compactar Economia | **Resolt.** Detall secundari plegat, resultats i provisionalitat visibles. |
| 10 | Agrupar configuracions secundàries | **Resolt.** Àrea, Enllaços i Plantilla comparteixen superfície. |
| 11 | Eliminar el separador inicial d’Actualitzacions | **Resolt.** Contenidor propi amb separadors entre articles. |
| 12 | Executar verificació d’accessibilitat i recuperació | **Resolt pel que fa al build, e2e i axe comunicats.** Falta incorporar aquests resultats al registre i cobrir els defectes concrets detectats aquí. |

## Llista de projectes

**Captures 14 i 29.**

**Escriptori:** bona taula operativa. El seguiment aporta informació útil sense convertir cada projecte en un quadre de comandament.

**Mòbil:** conserva responsable, estat, client i seguiment; els filtres es llegeixen sencers. No penalitzo que sis projectes ocupin més d’una pantalla.

**Pendent fora de l’estat capturat:** «Nou projecte» continua sense trasllat explícit del focus al formulari. A més, `newDirty` ignora canvis d’àrea, contracte, arrodoniment i plantilla seleccionada. Configurar només aquests camps no activa la protecció de sortida. [index.vue:45](app/pages/projects/index.vue:45), [index.vue:102](app/pages/projects/index.vue:102).

## Plantilles

**Captures 15 i 30.**

**Escriptori i mòbil:** la targeta està resolta. Nom, descripció, estructura, visibilitat i accions tenen una relació clara. No cal omplir el buit de pantalla.

L’editor ara protegeix la sortida i conserva el formulari quan les dades es refresquen. Correcció pertinent. [templates/[id].vue:64](app/pages/projects/templates/[id].vue:64).

**Queda la creació de plantilla:** el nom viu dins de `TemplateList`, que es desmunta en canviar a Projectes. No hi ha protecció ni conservació d’aquest esborrany. Escriure el nom → canviar de pestanya → tornar el perd. És un forat petit, però concret. [TemplateList.vue:15](app/components/TemplateList.vue:15), [index.vue:112](app/pages/projects/index.vue:112).

## Tasques · Llista

**Captures 12 i 27.**

**Escriptori:** bona alineació i densitat. La consulta de contenidor evita forçar les columnes quan falta amplada.

**Mòbil:** els camps ocupen espai perquè són editables; no els substituiria per icones opaques per escurçar la captura. [ProjectTaskList.vue:45](app/components/ProjectTaskList.vue:45).

**Pendent funcional compartit amb Tauler:** el títol de creació ràpida i el text d’«Enganxa una llista» viuen al pare, però no participen en la protecció de sortida. Canviar de vista els conserva; abandonar el projecte els pot perdre sense avís. [projects/[id].vue:106](app/pages/projects/[id].vue:106), [projects/[id].vue:142](app/pages/projects/[id].vue:142), [projects/[id].vue:232](app/pages/projects/[id].vue:232).

## Tasques · Tauler

**Captures 2 i 17.**

**Escriptori:** les columnes tallades tenen navegació explícita. No és un desbordament accidental de pàgina. Les columnes buides no necessiten tenir l’alçada de la columna més poblada.

**Mòbil:** selector d’estat, anterior/següent i una columna llegible: adaptació correcta. «Mou…» manté una alternativa al gest.

Els dos defectes anteriors estan corregits: «cap coincidència» té recuperació i «Plega» no apareix quan no tindria efecte. [TaskBoard.vue:115](app/components/TaskBoard.vue:115), [TaskBoard.vue:162](app/components/TaskBoard.vue:162).

**No hi afegeixo un redisseny propi.** Li aplica la protecció de creació ràpida descrita a Llista.

## Fites

**Captures 7 i 22.**

**Escriptori i mòbil:** noms de camp persistents, data llegible i publicació explícita. La composició està resolta.

Canviar d’una fita editada a una altra i prémer Escape ara passen pel descart. [ProjectMilestones.vue:33](app/components/ProjectMilestones.vue:33).

**Resta una omissió:** una fita nova amb només el venciment introduït no compta com a esborrany; el registre només mira `fresh.title`. No és greu com perdre una descripció llarga, però confirma que els detectors de canvis estan construïts amb excepcions. [ProjectMilestones.vue:30](app/components/ProjectMilestones.vue:30).

## Client · Actualitzacions

**Captures 13 i 28.**

**Escriptori i mòbil:** el separador sobrant ha desaparegut. Contingut, autoria i publicació es llegeixen bé. [ProjectUpdates.vue:90](app/components/ProjectUpdates.vue:90).

**Queda una substitució silenciosa:** editar un esborrany, modificar-lo i tornar a prémer «Edita» sobre **aquell mateix esborrany** reinicialitza el formulari. La confirmació només s’activa quan canvia l’identificador. El botó continua disponible a l’article. [ProjectUpdates.vue:36](app/components/ProjectUpdates.vue:36), [ProjectUpdates.vue:105](app/components/ProjectUpdates.vue:105).

## Client · Lliurables

**Captures 5 i 20.**

**Escriptori i mòbil:** versió, estat de publicació, resposta i fitxer estan ben diferenciats. Els comentaris semblen desplegables i les accions no competeixen amb el títol.

**La correcció anterior està feta:** passar a l’upload d’un altre lliurable comprova el fitxer o la nota pendents. [ProjectDeliverables.vue:22](app/components/ProjectDeliverables.vue:22).

No hi veig un defecte visual propi que impedeixi el 9. Li afecta el problema transversal de canvi de pestanya.

## Client · Sol·licituds

**Captures 9 i 24.**

**Escriptori:** la taula té les columnes necessàries.

**Mòbil:** la mateixa informació es converteix en una fila apilada, sense arrossegar una taula horitzontal. És correcte. El formulari té focus inicial i retorn. [RequestList.vue:28](app/components/RequestList.vue:28), [RequestList.vue:92](app/components/RequestList.vue:92).

No exigeixo canvis visuals. La protecció transversal i la detecció completa del formulari són les qüestions pendents.

## Client · Documents del client

**Captures 4 i 19.**

**Escriptori i mòbil:** revisió, vinculació i arxivament tenen una jerarquia raonable. L’ajuda d’anàlisi és un control accionable, no un tooltip exclusiu de ratolí.

**El reintent encara és incòmode:** si falla una vinculació, es conserva la selecció —bé—, però l’acció només s’executa amb `@change`. Tornar a escollir la mateixa opció no genera un canvi. Cal seleccionar una altra opció i tornar-hi.

Conservar el control no equival a oferir un reintent. [ClientDocuments.vue:23](app/components/ClientDocuments.vue:23), [ClientDocuments.vue:73](app/components/ClientDocuments.vue:73).

## Client · Portal

**Captures 8 i 23.**

**Escriptori i mòbil:** estat actual comprensible, desament i publicació separats i explicació dels botons desactivats.

**La crítica anterior està resolta:** la comparació apareix en funció del formulari actual, sense esperar a desar. El refresc tampoc substitueix automàticament una edició bruta. [ProjectPortalCard.vue:23](app/components/ProjectPortalCard.vue:23), [ProjectPortalCard.vue:33](app/components/ProjectPortalCard.vue:33).

No tornaria a tocar aquesta composició. Cal que canviar de secció respecti aquesta feina.

## Seguiment · Hores

**Captures 11 i 26.**

**Escriptori i mòbil:** consum, previsió i estimació formen un conjunt útil. Les sessions plegades eviten carregar la vista inicial.

El límit de 500 ara s’explica i Temps rep projecte, problema, persona i setmana. Bé.

**Queden tres defectes del recorregut no desplegat a les captures:**

- El filtre local s’inicialitza amb `sessionsFilter`, però no observa canvis posteriors d’aquesta prop. L’URL i el selector poden divergir si canvia la query sense remuntar la vista.
- Les càrregues no cancel·len ni descarten respostes antigues. Canviar ràpidament de filtre pot deixar dades de la petició anterior sota el selector nou.
- La setmana de destinació s’obté tallant la data UTC. Una sessió de dilluns poc després de mitjanit a Andorra pot obrir la setmana anterior.

[ProjectHours.vue:62](app/components/ProjectHours.vue:62), [ProjectHours.vue:66](app/components/ProjectHours.vue:66), [ProjectHours.vue:85](app/components/ProjectHours.vue:85).

## Seguiment · Economia

**Captures 6 i 21.**

**Escriptori:** els tres resultats tenen pes equivalent i la manca de dades no es maquilla amb un marge falsament concloent.

**Mòbil:** ara el detall secundari està plegat. L’avís continua ocupant espai perquè explica un problema real i ofereix dues sortides. No el retallaria per guanyar una captura més curta.

**Només queda un defecte visual menor:** «Tarifa efectiva:2.000,00 €/h» apareix enganxat. Els dos `span` no introdueixen una separació explícita. [FinanceSummary.vue:74](app/components/FinanceSummary.vue:74).

Els enllaços de cost desconegut i preu desconegut ja són diferents. [projects/[id].vue:243](app/pages/projects/[id].vue:243).

## Seguiment · Pressupost i contracte

**Captures 3 i 18.**

**Escriptori i mòbil:** les tres targetes corresponen a tres operacions diferents. Amplada controlada, etiquetes persistents i pressupost vigent identificat. No necessiten una altra compactació.

**Correccions ben fetes:** costos refresca Economia; tarifes té error explícit; pressupost inicial conserva l’intent després d’un error. [DirectCosts.vue:23](app/components/DirectCosts.vue:23), [HourlyBilling.vue:114](app/components/HourlyBilling.vue:114), [BudgetCard.vue:25](app/components/BudgetCard.vue:25).

**Resten dos casos no capturats:**

- Tornar a prémer «Corregeix» sobre la tarifa que ja s’està editant reinicialitza el formulari sense protegir els canvis d’aquella mateixa tarifa. [HourlyBilling.vue:53](app/components/HourlyBilling.vue:53).
- A la bossa d’hores, `saveEnd()` refresca també després d’error i el `watch(data)` substitueix el mes introduït. La recuperació torna a destruir l’intent. [HourBankTerms.vue:18](app/components/HourBankTerms.vue:18), [HourBankTerms.vue:33](app/components/HourBankTerms.vue:33).

## Automatitzacions

**Captures 1 i 16.**

**Escriptori i mòbil:** regles comprensibles, condicions explícites i incidència prioritzada. La llargada de les targetes està justificada.

L’editor ja registra els canvis i canviar de regla passa pel descart. [AutomationRules.vue:23](app/components/AutomationRules.vue:23), [AutomationEditor.vue:41](app/components/AutomationEditor.vue:41).

**Pendent de teclat:** obrir l’editor no trasllada explícitament el focus al formulari, i tancar-lo no el retorna al disparador. «Nova regla» desapareix quan s’obre; «Edita» continua més avall que el formulari inserit. L’ordre visual i el punt de continuació del teclat es desconnecten. [AutomationRules.vue:101](app/components/AutomationRules.vue:101), [AutomationRules.vue:109](app/components/AutomationRules.vue:109).

## Configuració

**Captures 10 i 25.**

**Escriptori i mòbil:** l’agrupació d’Àrea, Enllaços i Plantilla funciona. La pantalla continua llarga perquè conté configuració real; ara no hi ha tres contenidors redundants. [projects/[id].vue:438](app/pages/projects/[id].vue:438).

**El problema restant és greu:** davant d’un `409 stale`, `saveDetails()` buida la base i refresca. El watcher interpreta que ha de copiar el servidor sobre el formulari. L’usuari perd la seva edició just quan necessita comparar-la amb la concurrent.

El comentari del codi presenta això com una resposta honesta al conflicte. **Mostrar el servidor és honest; destruir el text local no és necessari.** [projects/[id].vue:178](app/pages/projects/[id].vue:178), [projects/[id].vue:208](app/pages/projects/[id].vue:208).

## Per arribar al 9/10 (UI) i al 9/10 (UX)

La UI ja hi arriba. Aquesta és la llista completa de correccions exigibles derivades d’aquesta revisió, ordenada per impacte:

1. **[UX · alt] No desmuntar cap vista abans d’acceptar la navegació.**  
   A `projects/[id].vue`, separar el focus de navegació de la vista renderitzada. El contingut ha de dependre de la ruta confirmada; `pending` no pot governar els `v-if`. Cancel·lar el descart ha de conservar la mateixa instància, text, seleccions i fitxer.

2. **[UX · alt] Conservar les edicions durant errors i conflictes.**  
   A Configuració, mantenir formulari i versió base davant de `stale`; mostrar el conflicte i oferir carregar el servidor explícitament. A `HourBankTerms`, sincronitzar `end` només quan està net o després d’un desament confirmat. Cap error ha de convertir-se en un reset.

3. **[UX · mitjà] Completar la detecció i conservació d’esborranys.**  
   Comparar els formularis amb una còpia inicial, en lloc de comprovar només alguns camps: projecte nou, fita, sol·licitud, tarifa, cost i termes de bossa. Incloure creació ràpida i text enganxat en la guarda de sortida del projecte. Conservar el nom de plantilla al pare o protegir el canvi de pestanya que el desmunta.

4. **[UX · mitjà] Fer innòcua la reobertura de l’element que ja s’edita.**  
   A `ProjectUpdates.edit()` i `HourlyBilling.edit()`, si l’identificador coincideix amb l’actual, enfocar el formulari existent i retornar. No tornar a copiar les dades desades sobre l’edició.

5. **[UX · mitjà] Donar un reintent real a la vinculació de documents.**  
   A `ClientDocuments`, mantenir selector i selecció després d’error i mostrar «Torna-ho a provar» que cridi `link(d)`. Alternativament, separar selecció i confirmació amb un botó «Enllaça». No exigir canviar artificialment d’opció.

6. **[UX · mitjà] Fer fiables filtre, dades i destinació de les sessions.**  
   A `ProjectHours`, sincronitzar el filtre amb els canvis de query; cancel·lar la petició anterior o ignorar-ne la resposta mitjançant un identificador de càrrega. Calcular la data de `timeLink()` en el fus de l’operador abans d’obtenir-ne la setmana.

7. **[UX · mitjà] Acabar el focus dels formularis a demanda.**  
   A «Nou projecte», enfocar Nom en obrir i retornar al disparador en tancar. A Automatitzacions, guardar el disparador, enfocar el primer camp quan l’editor estigui muntat i retornar-hi després de cancel·lar o desar. Si el disparador desapareix, definir una destinació estable.

8. **[UI · baix] Separar l’etiqueta i el valor de la tarifa efectiva.**  
   A `FinanceSummary.vue:74`, introduir un espai explícit o un `gap` entre etiqueta i import. És un retoc, no una condició per retirar el 9 visual.

9. **[UX · alt] Afegir regressions dels recorreguts que han quedat fora de les proves.**  
   Comprovar: formulari brut → pestanya/selector → cancel·lar conserva exactament l’edició; upload conserva el fitxer; conflicte de Configuració conserva text; mateixa actualització/tarifa no reinicialitza; vinculació fallida permet reintentar; filtres amb respostes invertides mostren el resultat correcte; sessió de dilluns a mitjanit obre la setmana correcta. Actualitzar `docs/verification.md`, que encara declara pendent la suite que ja has executat.

**No exigiria més cosmètica per tancar aquesta ronda. Exigiria que “cancel·lar la sortida” signifiqués, de debò, conservar la feina.**