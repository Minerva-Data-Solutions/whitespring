**Nota UI: 8,3/10.** El brutalisme suau està ben aplicat i les composicions mòbils han millorat; encara sobra pes a la capçalera i el plegat d’objectius continua mal rematat.

**Nota UX: 7,8/10.** Ja permet entendre el dia i actuar-hi, però alguns totals encara no són totals, alguns accessos perden el context i el focus no sobreviu a totes les operacions.

**No arriba al 9/10.** He contrastat les captures, la revisió anterior, `git diff`, `git status` i els components actuals, inclosa la prova nova `tests/today-summary.test.ts`. No he modificat res ni executat proves interactives. Reviso Avui; la nova navegació de projectes no altera aquesta puntuació.

## Disseny global de la pàgina

**La pàgina ja té ordre. Encara no té prou disciplina amb l’atenció.**

A escriptori, el bloc actual domina, els venciments i l’agenda formen una columna operativa, i les decisions tenen un espai propi. Les targetes planes, els contorns, la tipografia i els colors es mantenen coherents. No cal reinventar el sistema visual. Està fonamentat a [main.css:183](app/assets/css/main.css:183), amb DM Sans i metadades de 13 px a `main.css:85`.

Al mòbil, l’ordre **venciments → agenda → clients → decisions → bloquejades** ja és deliberat i raonable. La crítica anterior sobre l’agenda enterrada està resolta: `today.vue:177–258`.

Però a `mob-today.png`, sis píndoles ocupen quatre files abans d’arribar a la targeta actual. Després, aquesta targeta torna a explicar el solapament, que l’agenda explica de nou. Repetir un avís en el context d’una acció és útil; donar a tots els indicadors el mateix volum visual no ho és. `today.vue:123–138`.

La llista ràpida també queda al final de tot, tant a escriptori com al mòbil. Llegir-la aquí és defensable; **haver de travessar tota la pàgina per apuntar una cosa no és gaire ràpid**. L’única entrada visible d’aquest bloc és a `QuickList.vue:150`, muntat al final a `today.vue:312`.

No penalitzo la barra inferior situada a mitja captura llarga: és compatible amb una captura de pàgina completa d’una barra fixada al viewport. Hi ha espai inferior reservat a `default.vue:136`; la imatge no demostra una obstrucció permanent.

## Estat dels 15 punts de la revisió anterior

La llista d’accions del document indicat conté **15 punts**; aquesta és la que contrasto.

| # | Punt anterior | Estat | Evidència actual |
|---|---|---|---|
| 1 | Ordre mòbil | **Resolt** | Agenda immediatament després dels venciments. `today.vue:179,222,247`. |
| 2 | Totals independents de les llistes | **Mal resolt** | Decisions tenen recomptes reals; tasques continuen limitades a 1.000, passos i bloquejades a 50. `today.ts:28–43`. |
| 3 | Conflicte a la recomanació | **Resolt** | Avís visible a totes dues captures, vinculat a l’agenda. `today.vue:84,157`. |
| 4 | Amplada dels passos amb clients | **Resolt** | Contingut a amplada completa i accions a sota al mòbil; responsable redundant ocult. `NextStepItem.vue:58–69`. |
| 5 | Resum fora de la columna de la data | **Resolt** | Resum independent i compacte. `today.vue:116–124`. |
| 6 | Cada indicador al grup correcte | **Mal resolt** | Àncores diferents i marge de scroll, però el grup pot no existir si queda fora dels primers 50 resultats. `today.vue:55–61,97–98,183`. |
| 7 | Intervals i context del conflicte | **Mal resolt** | Intervals corregits i data conservada; no s’identifiquen els blocs al destí. `today.vue:74–82`. |
| 8 | Sol·licituds no expulsades per propostes | **Mal resolt** | Subgrups resolts; «Totes» encara no fixa els filtres que resumeix. `today.vue:266–284`. |
| 9 | Context de bloquejades | **Resolt, al mínim demanat** | «Motiu no informat» explícit i «Revisa». No s’inventa un motiu. `today.vue:299–302`. |
| 10 | «Reprèn» visible al mòbil | **Resolt en l’estat capturat** | Verb fix, truncament només del títol. Altres estats pendents de comprovació. `TimerBar.vue:48–49`. |
| 11 | Files mòbils de venciments | **Resolt** | Títol i context ocupen tota l’amplada abans dels controls. `today.vue:188–198`. |
| 12 | Plegat compacte i responsive d’objectius | **Mal resolt** | Breakpoint reactiu corregit; «Tots» encara queda sol en una segona fila. `GoalStrip.vue:17,25–33`. |
| 13 | Superfície del checkbox ràpid | **Resolt al codi** | Etiqueta amb padding al voltant del checkbox. `QuickItem.vue:65`. |
| 14 | Focus dels formularis i files eliminades | **Mal resolt** | Millores reals a la llista ràpida; completar un pas retorna el focus a una fila que després desapareix. `NextStepItem.vue:28–42`. |
| 15 | Acreditar recorreguts i accessibilitat | **Pendent** | La documentació reconeix e2e, contrast efectiu i focus sota barres pendents. `docs/verification.md:471`. |

## 1. Capçalera i navegació persistent

**Escriptori.** La data, «Nou bloc» i el resum funcionen. Els indicadors són llegibles i accionables.

**Mòbil.** El resum ja no queda aixafat al costat de la data i «Reprèn» s’entén. Bona correcció.

El problema visual pendent és la **muralla de píndoles**: quatre files de controls abans del contingut principal, totes amb la mateixa forma i pràcticament el mateix pes. Es veu a `mob-today.png`; ho produeixen `flex-wrap`, `badge-lg` i `min-h-9` a [today.vue:126](app/pages/today.vue:126).

El problema funcional és més seriós: un indicador pot prometre un destí inexistent. Amb 50 tasques endarrerides abans d’una tasca d’avui, el resum pot dir «1 venç avui», però `dueGroups` només agrupa les 50 files retornades. No es crea `#due-today`. **L’àncora és correcta; el contingut que necessita no està garantit.** `today.vue:55–61,97–98`; `server/services/today.ts:42`.

## 2. Propera tasca / «Ara»

**Escriptori.** És el bloc millor jerarquitzat: situació, títol, projecte, conflicte i acció. La superfície blava funciona i no necessita ombra.

**Mòbil.** «Comença» manté una presència clara i el conflicte es veu abans d’actuar. Aquesta correcció sí que està acabada visualment.

Queden dos detalls:

- **El 21–22 % no diu explícitament “temps transcorregut”.** El text visible diu «Bloc planificat», però el percentatge avança encara que no hi hagi cap temporitzador en marxa, com mostren les captures. El càlcul és correcte per al temps del bloc; la lectura pot semblar progrés de feina. `today.vue:36–40,163–168`.
- «Planificació solapada · Revisa» és una acció presentada amb la mateixa mida de badge que el projecte. No rep els 36 px que sí tenen els indicadors superiors. `today.vue:152–157`.

No afirmo una infracció WCAG per aquesta mida sense mesurar l’àrea i l’espaiat; sí que és una inconsistència amb el patró de controls demanat.

## 3. Feina amb venciment

**Escriptori.** Bona densitat: títol, projecte, estat, venciment i accions es llegeixen sense competir excessivament.

**Mòbil.** L’amplada completa del títol resol el problema anterior. La segona fila de controls costa altura, però preserva la identificació de la feina. És un intercanvi raonable.

**El que continua fallant és la confiança en el resum.** S’ha passat de consultar 50 tasques a consultar-ne 1.000, i després se’n mostren 50. Això amplia el sostre; no elimina el límit del recompte. [today.ts:28](server/services/today.ts:28).

A més, l’accés als resultats restants porta a `/tasks` sense transmetre responsable, estats ni horitzó temporal. La persona ha de reconstruir el conjunt que estava veient. `today.vue:202–203`.

La prova nova cobreix 55 tasques, no el límit de 1.000 ni un grup d’avui expulsat pels endarreriments: `tests/today-summary.test.ts:43–56`.

## 4. Planificat per avui

**Escriptori i mòbil.** Ara l’avís explica exactament què passa: una tasca, dos intervals, 30 minuts de solapament. Les files reforcen l’estat amb icona i text. **Aquí no cal afegir més senyals.**

El recorregut continua incomplet: «Revisa la planificació» envia `view=day` i `date`, però no els dos identificadors del conflicte. La planificació consumeix vista i data a `planning.vue:53,67`; la persona encara ha de localitzar els blocs.

Evidència: [today.vue:82](app/pages/today.vue:82) i `today.vue:227`.

## 5. «Després» / altres suggeriments

**No apareix a les captures. No ho penalitzo.**

El codi continua excloent la tasca actual i les tasques ja presents a venciments. El bloc és condicional i té tractament d’error: `today.vue:64–66,205–217`.

La composició amb alternatives reals continua sense evidència visual en aquesta revisió.

## 6. Propers passos amb clients

**Escriptori.** Títol i context a l’esquerra, accions a la dreta: correcte.

**Mòbil.** La correcció és bona. «Trucar per la factura» ja disposa de tota l’amplada i «Completa…» explica que obrirà un formulari. No torno a penalitzar aquest bloc per la disposició.

**El focus encara està mal tancat.** `run()` executa `closeForm()`, que enfoca el botó del mateix component, i després emet `changed`. A Avui, això refresca una llista de passos oberts: el pas completat desapareix. També es remunta el component quan canvia `version`.

No hi ha un destí de focus estable gestionat pel pare. [NextStepItem.vue:28](app/components/NextStepItem.vue:28), `NextStepItem.vue:42` i `today.vue:252`.

## 7. Necessita una decisió

**Escriptori i mòbil.** La separació en propostes i sol·licituds funciona. Tres propostes ja no poden consumir tot l’espai disponible i expulsar l’altre tipus. Els totals de decisions ara sí que provenen de `count(*)` amb els filtres corresponents: `proposals.ts:189` i `client-requests.ts:45`.

**Els accessos finals encara trenquen la promesa del resum.**

«Totes les propostes (4)» porta a `/proposals`, però el destí restaura un filtre persistent. Si l’última visita era a «Totes», no s’obren necessàriament les quatre pendents d’aprovació. Amb sol·licituds passa el mateix; el filtre inicial ja inclou noves i en curs.

Evidència: `today.vue:274,284`, [proposals/index.vue:6](app/pages/proposals/index.vue:6) i `RequestList.vue:7`.

## 8. Tasques bloquejades

**Escriptori i mòbil.** «Motiu no informat» és honest i «Revisa» proporciona una sortida. No cal inventar un model de dependències per aprovar aquest bloc.

La limitació pendent és quantitativa: el servei retorna un màxim de 50 bloquejades i el xip compta `blocked.length`. Tampoc hi ha cap accés a resultats addicionals. `today.ts:29–33`; `today.vue:102,289–305`.

A la captura d’una sola tasca funciona. Amb més volum, aparenta exhaustivitat sense tenir-la.

## 9. Els meus objectius

**Escriptori.** La composició és bona: progrés numèric, barres llegibles i objectius binaris sense falsa barra de percentatge. Mantindria aquesta estructura.

**Mòbil.** Continua havent-hi un acabat pobre: el bloc està plegat, però «Tots» ocupa una segona fila pràcticament buida. Es veu clarament a `mob-today.png`. S’ha eliminat «Mostra», però no s’ha resolt tota la capçalera.

La causa és la fila amb `flex-wrap`, títol, indicador de tancament i botó independent: [GoalStrip.vue:25](app/components/GoalStrip.vue:25).

El canvi de breakpoint sí que està corregit amb un listener de `matchMedia`. No és un problema pendent.

## 10. Llista ràpida

**Escriptori i mòbil.** Títols llegibles, secundàries recollides, arrossegats identificats i formulari de reprogramació sota demanda. El checkbox ja té superfície ampliada. Són correccions bones.

Queden tres punts:

- **Captura massa lluny.** El formulari està al final de la pàgina. Cal un accés superior per afegir sense haver de recórrer totes les seccions.
- **Editar es tanca abans de saber si s’ha desat.** El submit emet `save` i posa immediatament `editing = false`. Si la petició falla, el pare mostra l’error i refresca; el formulari no continua obert amb el text pendent. `QuickItem.vue:125`; `QuickList.vue:83–91`.
- **Els desplegables finals no segueixen el patró de 36 px.** «Fets avui» utilitza `text-sm py-1`, sense altura mínima; els altres resums tampoc la declaren. És una inconsistència de controls, no una infracció AA demostrada. `QuickList.vue:182,190,201,207`.

## Per arribar al 9/10 (UI) i al 9/10 (UX)

1. **[UX · impacte alt] Fer recomptes reals de tasques, passos i bloquejades.** A `server/services/today.ts`, separar les consultes de recompte de les mostres visibles, amb els mateixos permisos i filtres. Retornar totals i informació de resultats addicionals; actualitzar contractes. No substituir 1.000 per un número més gran.

2. **[UX · impacte alt] Garantir els grups que promet la capçalera.** Retornar mostres separades d’endarrerides, avui i properes, cadascuna amb total propi. A `today.vue`, pintar el grup sempre que el total sigui positiu, amb un accés filtrat als resultats restants. Així `#due-today` no desapareix perquè hi ha molts endarreriments.

3. **[UX · impacte alt] Conservar els filtres en tots els accessos a llistes.** Afegir paràmetres explícits als accessos de venciments, propostes i sol·licituds de `today.vue`. Fer que les pàgines de destí consumeixin aquests paràmetres amb prioritat sobre les preferències persistides. El nombre anunciat i el conjunt obert han de correspondre.

4. **[UX · impacte alt] Gestionar el focus després del refresc dels passos.** A `NextStepItem.vue`, emetre l’identificador i el resultat de l’operació. A `today.vue`, esperar el refresc i el render; enfocar el control equivalent si el pas continua, el següent pas si desapareix, o el títol de secció amb `tabindex="-1"` si queda buida.

5. **[UX · impacte alt] Conservar l’edició ràpida quan falla el desament.** A `QuickItem.vue` i `QuickList.vue`, tancar el formulari només després d’una resposta correcta. Mantenir esborrany i focus en error, mostrar-lo al formulari i impedir enviaments duplicats mentre es desa.

6. **[UI · impacte mitjà] Reduir l’altura dels indicadors mòbils.** A `today.vue:126`, usar una disposició de dues columnes amb textos més curts —«1 tasca venç avui», «1 pas vençut», «1 solapament»— i permetre ajust intern del text. Conservar àrees de 36 px i noms accessibles complets. A 390 px, aquests sis accessos han de cabre en tres files sense desbordar.

7. **[UX · impacte mitjà] Fer accessible la captura ràpida des de dalt.** Afegir un accés «Apunta» al costat de les accions de capçalera que desplegui una entrada breu o porti el focus a `quick-new`. Reutilitzar el mateix comportament de creació; la llista completa pot continuar a baix.

8. **[UX · impacte mitjà] Obrir el conflicte concret a la planificació.** Incloure els dos identificadors de bloc a l’enllaç de `today.vue:82`. A `planning.vue`, consumir-los, situar la vista a l’hora afectada i destacar-los amb contorn i text, amb un destí de focus explícit.

9. **[UI · impacte mitjà] Acabar la capçalera mòbil d’objectius.** A `GoalStrip.vue`, reservar una fila completa al botó de desplegament i una segona fila compacta amb «1 per tancar» i «Tots» junts. Evitar que el wrapping deixi «Tots» aïllat. Conservar la fila única d’escriptori.

10. **[UI · impacte mitjà] Unificar les superfícies accionables pendents.** Donar un mínim de 36 px als accessos de projecte/conflicte de la targeta actual i als `summary` de `QuickList.vue`. Mantenir els badges informatius petits; una etiqueta d’estat no necessita fingir que és un botó.

11. **[UX · impacte mitjà] Explicitar què mesura la barra d’«Ara».** A `today.vue:163`, mostrar «Temps transcorregut del bloc» o «22 % del temps planificat». Fer coincidir el text visible i el nom accessible. No deixar que el percentatge sembli feina completada quan el temporitzador està aturat.

12. **[UX · impacte alt] Acreditar els recorreguts d’aquesta versió.** Executar i registrar a `docs/verification.md`: àncores amb grups fora del límit inicial, filtres persistits diferents, conflicte fins als blocs, completar/editar/cancel·lar passos amb teclat, error de desament ràpid, canvi de breakpoint, zoom i focus sota barres fixes. Mesurar contrast amb la marca efectiva. Ampliar les proves de totals més enllà dels límits actuals; la prova de 55 tasques no acredita totals il·limitats.