**Nota UI: 7,8/10.** La identitat visual és consistent i s’han corregit els defectes més grossos; encara hi ha composicions mòbils que sacrifiquen contingut per conservar les accions.

**Nota UX: 7,2/10.** Avui ja ajuda a detectar obligacions, però encara recomana començar abans d’ajudar a resoldre el dia, enterra l’agenda al mòbil i presenta recomptes parcials com si fossin totals.

**No arriba al 9/10.** He revisat les dues captures, la ronda anterior, el diff i els components actuals. No he modificat res ni executat proves interactives. Les referències corresponen al codi actual.

## Disseny global de la pàgina

**Ja no és el mateix inventari desordenat de la primera ronda. Però encara està dissenyada com dues columnes d’escriptori que s’apilen al mòbil.**

A `desk-today.png`, venciments i agenda comparteixen la primera línia útil: correcte. A `mob-today.png`, l’ordre és venciments → clients → bloquejades → agenda → decisions. El conflicte de planificació arriba després d’una tasca bloquejada sense context. Això no és una priorització del matí: és una conseqüència dels dos contenidors de columna. [today.vue:159](app/pages/today.vue:159), [today.vue:227](app/pages/today.vue:227).

El llenguatge visual funciona: DM Sans, pedra, grafit, contorns, radis i superfícies planes. La targeta suggerida ja no té l’ombra inadequada i les barres d’objectius tornen a comunicar quantitat. **No cal redissenyar la marca ni afegir més colors.** [main.css:85](app/assets/css/main.css:85), [main.css:183](app/assets/css/main.css:183).

El que falta és assignar millor l’espai: al mòbil la capçalera dedica diverses línies a una explicació de durades; els passos amb clients estrenyen el títol; i els objectius plegats ocupen dues files de controls. Mentrestant, l’agenda espera.

## Estat dels 20 punts de la ronda 1

«Mal resolt» indica que hi ha millora, però no s’ha complert tota la correcció.

| # | Punt anterior | Veredicte | Evidència actual |
|---|---|---|---|
| 1 | Ordre segons la decisió del matí | **Mal resolt** | Obligacions abans d’objectius, sí; agenda encara després de bloquejades al mòbil. `today.vue:159,227`. |
| 2 | Barres d’objectius | **Resolt** | Pista clara, emplenament grafit i binaris sense barra. `GoalProgress.vue:19`. |
| 3 | Solapaments visibles | **Resolt** | Avís, minuts, files marcades i durada coberta calculada al servidor. `today.vue:232`; `today.ts:43`. |
| 4 | Barra superior mòbil | **Mal resolt** | Desapareix «Cap t…», però també desapareix visualment «Reprèn». `TimerBar.vue:47`. |
| 5 | Amplada dels títols de la llista ràpida | **Resolt** | Un menú d’accions substitueix els tres controls permanents. `QuickItem.vue:75`. |
| 6 | Duplicats de «Després» | **Resolt** | Alternatives dins del bloc de feina, excloent tasca actual i venciments. `today.vue:64`. |
| 7 | Context abans de començar | **Resolt** | Títol i projecte enllaçats, interval visible i alternatives disponibles quan n’hi ha. `today.vue:133`. |
| 8 | Horitzons temporals explícits | **Mal resolt** | Grups correctes, però els dos accessos superiors aterren al mateix títol i els recomptes tenen límits ocults. `today.vue:86`; `today.ts:24`. |
| 9 | Targetes estirades | **Resolt** | `items-start` i apilament independent. `today.vue:159`. |
| 10 | Llista ràpida acotada | **Resolt** | Cinc elements oberts inicials i fets plegats. `QuickList.vue:19,179`. |
| 11 | Entrada mòbil amb amplada | **Resolt** | Opcions a la capçalera, sense accés duplicat a objectius. `QuickList.vue:141`. |
| 12 | Revisió compacta d’arrossegats | **Resolt** | Nom clar i reprogramació desplegable. `QuickItem.vue:105`. |
| 13 | Objectius compactes i tancament directe | **Resolt** | Files i enllaç directe quan només n’hi ha un per tancar. `GoalStrip.vue:10,26`. |
| 14 | Decisions fiables | **Mal resolt** | Metadades i accessos finals millorats; augmentar el límit a 100 no crea un total real. `today.vue:17,73`. |
| 15 | Controls de 36 px/14 px | **Mal resolt** | Botons principals corregits; checkbox de la llista sense superfície ampliada. `QuickItem.vue:58`. |
| 16 | Compleció de passos amb clients | **Resolt** | «Completa…» expressa el desplegament i les secundàries són al menú. `NextStepItem.vue:58`. |
| 17 | Bloquejades operatives | **Mal resolt** | Hi ha «Revisa» i recompte, però continua faltant el motiu o la seva absència explícita. `today.vue:215`. |
| 18 | Accions de tasca consistents | **Resolt** | Inici a la dreta i estat conservat al mòbil. `today.vue:176,181,248`. |
| 19 | Ombra només al control | **Resolt** | La targeta suggerida és plana. `today.vue:123`. |
| 20 | Verificació dels recorreguts | **Pendent d’acreditació** | Hi ha proves adaptades, però no dono per executada aquesta revisió amb el fet de llegir-les. `e2e/keyboard-goals.spec.ts:35`. |

## 1. Capçalera i navegació persistent

**Escriptori.** Els indicadors d’atenció són una millora real: separen tasca endarrerida, venciment d’avui i pas amb client. Però «1 tasca endarrerida» i «1 venç avui» enllacen tots dos a `#h-due`; el segon no porta al grup que promet. [today.vue:86](app/pages/today.vue:86).

**Mòbil.** A `mob-today.png`, «Nou bloc» ocupa l’espai lateral mentre el resum llarg es trenca en diverses línies. No falla la mida de lletra: falla haver posat el resum dins de la mateixa columna estreta que la data. [PageHeader.vue:9](app/components/PageHeader.vue:9).

La barra superior ja no té text mutilat, però ara mostra un triangle i «Incidències del mes». **S’ha arreglat el truncament eliminant el verb que explica l’acció.** L’`aria-label` conserva «Reprèn»; la persona que mira la pantalla no el veu. [TimerBar.vue:48](app/components/TimerBar.vue:48).

No considero la barra inferior a mitja captura llarga un error: és una barra fixada al viewport i el contingut té espai inferior reservat. La captura no demostra una obstrucció permanent. [default.vue:136](app/layouts/default.vue:136).

## 2. Propera tasca suggerida

**Escriptori i mòbil.** Visualment és el bloc més clar: títol, projecte, interval i acció. Els enllaços i la retirada de l’ombra resolen la crítica anterior.

El problema pendent és més precís: **la mateixa tasca està afectada pel solapament que la pàgina coneix, però la targeta més prominent no ho diu.** A les captures, «Comença» apareix abans que l’usuari vegi l’avís dels dos blocs. La targeta mostra l’interval, però no consulta el conjunt `overlapping` que sí utilitza l’agenda. [today.vue:136](app/pages/today.vue:136), [today.vue:245](app/pages/today.vue:245).

No cal prohibir començar abans de l’hora planificada. Cal mostrar el conflicte rellevant al costat de la recomanació.

## 3. Feina amb venciment

**Escriptori.** Ara sí que és útil: «Endarrerides» i «Avui», amb estat, projecte, data i accions consistents. No hi ha una fallada visual grossa pendent.

**Mòbil.** En aquesta captura encara es llegeix, però el títol competeix amb data, planificació i inici en una única fila. El codi limita el títol a dues línies mentre reserva espai fix als controls; amb títols més llargs, la informació queda retallada. És una limitació verificable del component, no un problema dels noms de prova. [today.vue:171](app/pages/today.vue:171).

**Problema de confiança:** el servei calcula els recomptes sobre una consulta limitada a 50 tasques. Amb prou endarrerides, els venciments d’avui poden quedar fora del resultat i del resum. També limita passos amb clients i bloquejades. Aquests números no són totals garantits. [today.ts:24](server/services/today.ts:24), [today.ts:59](server/services/today.ts:59).

## 4. Propers passos amb clients

**Escriptori.** Molt millor: acció principal comprensible i secundàries recollides. Separar venciment de client/responsable ajuda.

**Mòbil.** Continua sent el bloc pitjor compost. A `mob-today.png`, «Trucar per la factura» es parteix mentre «Completa…» i els tres punts mantenen l’amplada. Client, responsable, data, hora i avís formen una columna estreta. **S’ha reduït el nombre de botons, però encara es deixa que els botons decideixin l’amplada del contingut.** [NextStepItem.vue:46](app/components/NextStepItem.vue:46), [NextStepItem.vue:58](app/components/NextStepItem.vue:58).

A «Els meus propers passos», repetir el nom de l’usuari a cada fila aporta poc: aquesta consulta ja filtra per l’actor. [today.ts:31](server/services/today.ts:31).

## 5. Tasques bloquejades

**Escriptori i mòbil.** «Revisa» és una millora, però el bloc continua dient només «aquesta tasca està bloquejada». No permet entendre què s’ha de resoldre. La projecció retorna títol, projecte i responsable, sense context del bloqueig. [today.ts:25](server/services/today.ts:25).

Al mòbil, a més, aquesta informació incompleta passa davant de l’agenda. **No mereix aquesta prioritat amb tan poca capacitat d’orientar una acció.** [today.vue:210](app/pages/today.vue:210).

## 6. Planificat per avui

**Escriptori.** Corregit el buit artificial. L’avís explica els 30 minuts i cada fila assenyala el conflicte amb text i icona. Bona correcció.

**Mòbil.** L’agenda es llegeix, però arriba tard. L’explicació també repeteix dues vegades el mateix títol llarg perquè construeix el missatge amb noms de tasca. En aquest cas seria molt més útil identificar **els intervals**: «13.00–14.30 i 14.00–15.00 se solapen 30 min». No és una crítica a les dades fictícies; és una necessitat quan dos blocs pertanyen a la mateixa tasca. [today.vue:232](app/pages/today.vue:232).

«Revisa la planificació» navega a `/planning` sense identificar els blocs afectats. L’accés existeix, però perd el context que acaba de justificar el clic. [today.vue:234](app/pages/today.vue:234).

## 7. «Després» / altres tasques suggerides

**No apareix a cap de les dues captures, i aquí és correcte.** Les alternatives que ja són a venciments s’exclouen i el bloc només es pinta si queden suggeriments. No penalitzo una secció absent intencionadament. [today.vue:64](app/pages/today.vue:64), [today.vue:185](app/pages/today.vue:185).

La composició de les alternatives quan apareguin queda pendent de comprovació visual; no invento defectes d’una captura que no tenim.

## 8. Necessita una decisió

**Escriptori i mòbil.** La retirada de píndoles laterals funciona. El títol recupera protagonisme i els accessos finals són útils.

La correcció funcional és insuficient:

- El total continua sent `proposals.length + requests.length`.
- Les sol·licituds tenen un límit de 100; només l’enllaç final mostra `100+`.
- Les propostes també tenen un límit per defecte de 100.
- La llista posa totes les propostes abans de qualsevol sol·licitud i talla a cinc. Amb cinc propostes, cap sol·licitud apareix en la vista inicial.

[ today.vue:73 ](app/pages/today.vue:73), [proposals.ts:194](server/services/proposals.ts:194).

**La captura amb quatre propostes i una sol·licitud dissimula aquesta priorització accidental.** No hi ha una política explícita d’atenció: hi ha una concatenació d’arrays.

## 9. Els meus objectius

**Escriptori.** Resolució bona: files compactes, progrés interpretable i objectius binaris sense barra. No cal tornar a tocar aquesta estructura.

**Mòbil.** Plegar el contingut i deixar «1 per tancar» accionable és encertat. Però «Tots» i «Mostra» queden sols en una segona fila, com es veu a la captura. La capçalera plegada continua sent més aparatosa del necessari. [GoalStrip.vue:19](app/components/GoalStrip.vue:19).

Hi ha un defecte de responsive al codi: `wide` només es calcula en muntar. Si s’entra en mòbil i després s’eixampla la finestra, la llista pot continuar oculta mentre el botó «Mostra» desapareix per `sm:hidden`. [GoalStrip.vue:12](app/components/GoalStrip.vue:12).

## 10. Llista ràpida

**Escriptori i mòbil.** És el bloc que més ha millorat. Ara els títols tenen espai, l’entrada és útil i «Arrossegats per revisar» no exposa un formulari permanent.

Queden dos punts concrets:

**La superfície del checkbox no s’ha ampliat.** És un `input.checkbox-sm` sol, i el títol adjacent és un paràgraf que no l’activa. No compleix el patró de control ampliat que es va demanar. Això no equival automàticament a una infracció WCAG: la mida i les excepcions d’espaiat s’han de mesurar. [QuickItem.vue:58](app/components/QuickItem.vue:58).

**El focus està resolt per moure i completar, però no de manera equivalent per editar i eliminar.** «Edita» desmunta el menú sense enviar explícitament el focus al formulari; eliminar refresca la llista sense seleccionar un destí de focus. No ho dono per verificat només perquè Escape sí que retorna al botó. [QuickItem.vue:95](app/components/QuickItem.vue:95), [QuickList.vue:108](app/components/QuickList.vue:108).

## Per arribar al 9/10 (UI) i al 9/10 (UX)

1. **[UX · impacte alt] Corregir l’ordre mòbil de debò.** A `today.vue`, separar les seccions dels dos contenidors de columna. DOM: suggeriment → venciments → agenda → clients → decisions → bloquejades → objectius → llista ràpida. Reconstruir les dues columnes amb àrees de grid a escriptori. L’agenda no ha de quedar darrere de bloquejades.

2. **[UX · impacte alt] Retornar totals independents de les llistes.** A `server/services/today.ts` i als serveis de decisions, calcular recomptes autoritzats sense aplicar el límit de visualització. Retornar totals i indicadors de més resultats; actualitzar contractes i consum a `today.vue`. Afegir proves amb més de 50 tasques i més de 100 decisions.

3. **[UX · impacte alt] Mostrar el conflicte a la recomanació afectada.** A `today.vue:136`, afegir «Planificació amb solapament · Revisa» quan els blocs de la tasca suggerida estiguin afectats. Conservar «Comença», però permetre decidir amb el context complet.

4. **[UI · impacte alt] Donar amplada completa als passos amb clients al mòbil.** A `NextStepItem.vue`, posar títol, client i venciment en una primera fila completa; «Completa…» i «Accions» en una segona fila. A Avui, ometre el responsable quan és l’usuari actual. Conservar la disposició horitzontal a escriptori.

5. **[UI · impacte mitjà] Treure el resum de la columna estreta de la data.** A la capçalera d’Avui, mantenir data i «Nou bloc» a dalt, i donar al resum tota l’amplada inferior. Abreujar-lo a «2 h 30 min en blocs · 2 h ocupades» amb l’avís de solapament separat.

6. **[UX · impacte mitjà] Fer que cada indicador aterri on promet.** A `today.vue`, posar identificadors als grups «Endarrerides» i «Avui», i enllaçar-hi els indicadors corresponents. Afegir un accés al conflicte de l’agenda. Aplicar marge de scroll i comprovar que la capçalera fixa no tapa el destí.

7. **[UX · impacte mitjà] Identificar els blocs del conflicte i conservar-ne el context.** A `today.vue:232`, mostrar intervals, durada del solapament i títol una sola vegada quan sigui la mateixa tasca. Fer que l’enllaç obri la data afectada i destaqui els blocs mitjançant paràmetres que la planificació consumeixi.

8. **[UX · impacte mitjà] Evitar que les propostes expulsin totes les sol·licituds.** A `today.vue:76`, mostrar dos subgrups amb total propi i una mostra acotada de cadascun, o aplicar un ordre únic amb criteri explícit retornat pel servidor. Els accessos finals han d’obrir els mateixos filtres que resumeixen.

9. **[UX · impacte mitjà] Afegir context útil a bloquejades.** Ampliar la projecció amb el motiu disponible i autoritzat; si no existeix, mostrar «Motiu no informat». Presentar-lo sota el títol i mantenir l’accés a la fitxa. No deduir dependències inexistents.

10. **[UI · impacte mitjà] Conservar «Reprèn» visible al mòbil.** A `TimerBar.vue:48`, deixar el verb fix i truncar només el títol. Preveure una segona fila per a l’estat en marxa quan rellotge, pausa i avisos no hi càpiguen; comprovar també repòs sense tasca anterior.

11. **[UI · impacte mitjà] Reorganitzar les files de venciments a amplades petites.** A `today.vue:171`, donar al títol una fila completa i posar projecte/estat, data i controls a sota. A 390 px, els dos botons no han de reduir la identificació de la tasca a una columna residual.

12. **[UI · impacte mitjà] Compactar i estabilitzar el plegat d’objectius.** A `GoalStrip.vue`, fer que títol i indicador de desplegament formin un únic control; deixar «Tots» i «Per tancar» com accessos independents. Utilitzar un breakpoint reactiu i mostrar sempre la llista a escriptori, encara que s’hagi entrat des de mòbil.

13. **[UI · impacte mitjà] Ampliar l’àrea del checkbox ràpid.** A `QuickItem.vue:58`, afegir una etiqueta associada amb superfície mínima de 36 × 36 px, conservant el dibuix petit. Mantenir els enllaços de client/projecte fora de l’etiqueta per evitar activacions accidentals.

14. **[UX · impacte alt] Completar el tractament del focus.** A `QuickItem.vue` i `NextStepItem.vue`, enviar el focus al primer camp en obrir un formulari i retornar-lo al disparador en cancel·lar. Després d’eliminar o completar una fila que desapareix, enfocar la següent acció equivalent o el títol de secció. Conservar els anuncis existents.

15. **[UX · impacte alt] Acreditar la revisió amb els recorreguts actuals.** Executar a escriptori i 390 px: indicadors → grup correcte, conflicte → blocs afectats, iniciar/aturar, reprogramar, editar/eliminar, completar pas i desplegar objectius. Comprovar teclat, zoom, canvi de breakpoint, contrast i focus no ocult per barres persistents. Registrar resultats d’aquesta versió a `docs/verification.md`; tenir les proves escrites no és haver-les passat.