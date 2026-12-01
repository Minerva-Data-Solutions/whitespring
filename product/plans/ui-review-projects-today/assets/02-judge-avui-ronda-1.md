**Nota UI: 6/10.** Té identitat, una paleta coherent i una base tipogràfica sòlida, però les barres de progrés enganyen, les targetes generen massa superfície buida i el mòbil comprimeix el contingut per conservar botons secundaris.

**Nota UX: 5/10.** Permet fer moltes coses, però a primera hora obliga l’usuari a reconstruir les prioritats: recomana començar una tasca mentre enterra venciments, compromisos amb clients i conflictes d’horari.

## Disseny global de la pàgina

**Avui funciona com un inventari de funcionalitats, no prou com una pàgina per decidir el dia.** La pregunta principal és «què necessita la meva atenció i què faig després?». La pàgina respon primer amb una recomanació, després amb objectius i una llista personal extensa; les obligacions arriben molt més tard.

L’ordre és explícit al codi: suggeriment → resum eventual → objectius → llista ràpida → planificació, suggeriments i decisions → venciments, clients i bloquejades. [today.vue:88](app/pages/today.vue:88)

A **desk-today.png**, els objectius i la llista ràpida ocupen gairebé tota la primera meitat. A **mob-today.png**, cal recórrer una llista llarga abans de descobrir l’agenda. Els compromisos amb clients queden gairebé al final. Això és una decisió de producte inadequada per al matí, no un problema que es resolgui reduint marges.

El brutalisme suau està força ben aplicat als materials: pedra, grafit, DM Sans, radis i contorns. No canviaria aquesta direcció. Però posar el mateix marc a cada bloc els concedeix una importància semblant; el resultat és una col·lecció de caixes. Les regles globals de targeta i el grid estirat expliquen aquesta uniformitat. [main.css:183](app/assets/css/main.css:183), [today.vue:93](app/pages/today.vue:93)

**Coses que sí estan ben resoltes:** els estats tenen text, el focus està definit, els botons d’icona tenen noms accessibles i la llista ofereix alternatives al drag-and-drop, anuncis i recuperació del focus. No inventaré una fallada general d’accessibilitat. Tampoc certificaria WCAG AA només llegint codi i captures. [main.css:143](app/assets/css/main.css:143), [QuickList.vue:22](app/components/QuickList.vue:22)

## 1. Capçalera i navegació persistent

**Escriptori.** La data es llegeix bé. El problema és el resum: «2 venciments a la vista» no distingeix el que ja ha vençut del que venç avui. La mateixa captura conté «Ahir» i «Avui», però aquesta informació útil desapareix just al lloc on hauria de resumir-se. [today.vue:48](app/pages/today.vue:48)

**Mòbil.** La barra superior mostra «Cap t…» i retalla «Reprèn…» mentre manté cerca, assistent i notificacions. El temporitzador perd comprensibilitat per conservar tots els controls en una fila. El codi combina un estat truncat amb un botó que pot ocupar fins a `60vw`, dins d’una barra que també allotja tres accions. [TimerBar.vue:45](app/components/TimerBar.vue:45), [default.vue:129](app/layouts/default.vue:129)

El `L` de «Nou bloc» consumeix espai al mòbil sense aportar gaire valor tàctil. [today.vue:49](app/pages/today.vue:49)

**No compto la barra inferior situada a mitja captura llarga com un error de posicionament:** és una barra fixada al peu del viewport i hi ha espai inferior reservat. Cal comprovar el focus amb la pàgina real, però la captura sencera no demostra per si sola una obstrucció permanent. [default.vue:136](app/layouts/default.vue:136), [default.vue:189](app/layouts/default.vue:189)

## 2. Propera tasca suggerida

**Escriptori.** És el bloc més ben jerarquitzat visualment: una tasca, un context i una acció clara. Però la recomanació només diu «Planificada avui». No mostra l’hora prevista ni permet obrir la tasca des del títol: és un `h2` de text i el projecte és un `span`. Es pot començar a registrar temps abans de poder comprovar còmodament què cal fer. [today.vue:65](app/pages/today.vue:65)

**Mòbil.** La composició s’adapta amb dignitat. El problema continua sent de decisió: «Comença» és molt convincent, però la tasca vençuda encara no és visible. A més, la mateixa tasca apareix a «Reprèn» i més avall en dos blocs planificats: hi ha moltes invitacions a executar i poca ajuda per comparar prioritats.

La targeta sencera té ombra dura encara que només el botó sigui accionable. És una excepció poc neta al principi acordat d’ombra per al que s’acciona. [today.vue:56](app/pages/today.vue:56), [main.css:187](app/assets/css/main.css:187)

## 3. Els meus objectius

**Escriptori.** Aquí hi ha el defecte visual més greu: **«Encara no», «0 de 2» i «1/3» semblen tenir barres plenes.** No és una interpretació de la captura: la pista usa `bg-base-300` i l’emplenament `bg-base-content`; en el tema clar, tots dos són `#342F2B`. La longitud deixa de comunicar progrés. [GoalProgress.vue:18](app/components/GoalProgress.vue:18), [main.css:22](app/assets/css/main.css:22)

La graella de tres columnes deixa el quart objectiu sol en una segona fila. Els períodes i propietaris ocupen molt espai per a un resum que precedeix l’agenda. [GoalStrip.vue:23](app/components/GoalStrip.vue:23), [GoalCard.vue:36](app/components/GoalCard.vue:36)

**Mòbil.** Plegar-los és encertat. Però «1 per tancar» queda com una dada passiva dins del resum; l’acció pendent no té accés directe propi. El desplegable general i «Tots» obliguen a explorar. [GoalStrip.vue:15](app/components/GoalStrip.vue:15)

## 4. Llista ràpida

**Escriptori.** De ràpida té l’entrada; la superfície resultant és un gestor complet. Inclou objectius, historial, opcions, elements per revisar, accions per fila, fets i dies futurs. Tot això apareix abans de l’agenda. «Objectius» també duplica l’accés que acaba de mostrar el bloc anterior. [QuickList.vue:129](app/components/QuickList.vue:129)

**Mòbil.** La captura mostra el problema sense necessitat de mesurar-lo: «Mou…», «Edita» i paperera es reserven una franja fixa; el títol i les metadades han d’encabir-se a l’espai restant. «Revisar els textos de la portada» es fragmenta mentre les accions secundàries mantenen la seva posició. Ho força `shrink-0` al grup d’accions. [QuickItem.vue:61](app/components/QuickItem.vue:61), [QuickItem.vue:79](app/components/QuickItem.vue:79)

L’entrada també competeix amb «+» i «Opcions» en una sola fila: el placeholder queda tallat. Tenir etiqueta accessible no resol que visualment el camp sembli residual. [QuickList.vue:139](app/components/QuickList.vue:139)

«Cal decidir» mostra directament un formulari de data, planificació i dues alternatives. És massa interfície permanent per a una excepció. I conviu amb «Necessita una decisió», que designa una altra classe de feina. [QuickList.vue:150](app/components/QuickList.vue:150), [QuickItem.vue:106](app/components/QuickItem.vue:106)

## 5. Planificat per avui

**Escriptori.** Dos blocs petits dins d’una targeta tan alta com la llista de cinc decisions: molt paper buit sense utilitat. El grid estira les tres targetes a la mateixa altura. [today.vue:93](app/pages/today.vue:93)

**Escriptori i mòbil.** Hi ha dos intervals que se solapen: **13.00–14.30 i 14.00–15.00**. No critico que les dades de prova continguin el cas; critico que la UI el presenti com una agenda normal. La fila només pinta hora, tasca, projecte i botó de començar. [today.vue:99](app/pages/today.vue:99)

El resum suma 2 h 30 min, però els intervals cobreixen dues hores de rellotge. La suma és correcta com a durada acumulada de blocs; sense avís de solapament, és ambigua com a càrrega del dia. [today.vue:22](app/pages/today.vue:22)

**Mòbil.** Les files són raonablement llegibles. El principal defecte és arribar-hi tan tard.

## 6. Després

**Escriptori i mòbil.** «Després» promet una seqüència, però el codi mostra alternatives de recomanació excloent la tasca actual; no una cua que l’usuari hagi acordat. [today.vue:41](app/pages/today.vue:41)

Les dues tasques també apareixen a venciments. Aquí es llegeix «Vençuda» i «Venç aviat»; allà, «Ahir» i «Avui». Es repeteix contingut amb menys precisió temporal en el primer lloc on es veu. Les raons, a més, estan subjectes a `truncate`. [today.vue:120](app/pages/today.vue:120)

## 7. Necessita una decisió

**Escriptori.** Cinc elements amb una estructura prou clara, però les píndoles fosques «Proposta» repetides atrauen més mirada de la necessària. El títol hauria de ser el protagonista. [today.vue:136](app/pages/today.vue:136)

**Mòbil.** Les píndoles continuen ocupant una columna lateral, restant amplada al text. No hi ha un accés de secció a totes les propostes o sol·licituds.

Hi ha també una limitació funcional verificable: les sol·licituds es demanen amb `limit: 5`, però el comptador suma només els elements rebuts. Amb més sol·licituds, el número deixaria de representar el total pendent. No passa en aquesta captura, però el codi ho permet. [today.vue:15](app/pages/today.vue:15), [today.vue:40](app/pages/today.vue:40)

## 8. Venciments dels pròxims 7 dies

**Escriptori i mòbil.** «Ahir» dins de «pròxims 7 dies» és una etiqueta de secció incorrecta per al contingut mostrat. El servei inclou tasques anteriors al límit futur sense excloure les endarrerides. [today.vue:152](app/pages/today.vue:152), [today.ts:24](server/services/today.ts:24)

És un dels blocs més útils del matí i està dels últims. A més, el botó de començar passa de la dreta, a les altres llistes, a l’esquerra aquí. El mateix gest no té una posició estable. [today.vue:155](app/pages/today.vue:155)

**Mòbil.** S’amaga tot l’estat amb `max-sm:hidden`. En aquesta captura només desapareix «Pendent», però la regla també ocultaria altres estats més informatius. [today.vue:161](app/pages/today.vue:161)

## 9. Els meus propers passos amb clients

**Escriptori.** Les accions existeixen i són comprensibles, però el compromís endarrerit queda visualment relegat. La línia de metadades barreja data, hora, avís, client i responsable.

**Mòbil.** Aquesta línia es converteix en diverses línies petites. «Fet», «Edita» i «Cancel·la el pas» continuen sempre exposats amb controls `btn-xs`, per sota del patró acordat de 36 px i text de 14 px. [NextStepItem.vue:44](app/components/NextStepItem.vue:44), [NextStepItem.vue:50](app/components/NextStepItem.vue:50)

A més, «Fet» no completa l’acció: obre un formulari amb nota i següent pas opcionals, que després exigeix confirmar. El text del botó fa esperar una operació més immediata. [NextStepItem.vue:56](app/components/NextStepItem.vue:56)

## 10. Tasques bloquejades

**Escriptori i mòbil.** És una llista de noms de tasques bloquejades, no una ajuda per desbloquejar-les. Només mostra títol i projecte; no explica què falta, de qui depèn ni ofereix una acció identificada per revisar el bloqueig. És l’últim bloc de la pàgina. [today.vue:177](app/pages/today.vue:177)

El servei tampoc retorna aquest context. Si existeix, cal incorporar-lo a la projecció; si no existeix, cal admetre «Motiu no informat», no inventar-lo. [today.ts:25](server/services/today.ts:25)

## Per arribar al 9/10 (UI) i al 9/10 (UX)

1. **[UX · alt] Reordenar Avui segons la decisió del matí.** A `today.vue`, posar sota la data un resum accionable de vençuts, venciments d’avui i decisions pendents; després, tasca actual/suggerida i agenda. Situar objectius i llista ràpida després dels compromisos immediats. Mantenir aquest ordre al DOM també en mòbil.

2. **[UI · alt] Corregir les barres d’objectius.** A `GoalProgress.vue:18`, separar pista clara i emplenament grafit. Verificar visualment 0 %, 33 % i 100 %. Per a objectius binaris, treure la barra i conservar un estat textual amb el control «Fet».

3. **[UX · alt] Fer visibles els solapaments.** A `server/services/today.ts`, retornar durada acumulada, temps cobert i conflictes calculats al servidor; documentar el contracte. A `today.vue`, mostrar «Solapament de 30 min» amb icona i accés per revisar els blocs. No presentar 2 h 30 min com a ocupació neta.

4. **[UI · alt] Reorganitzar la barra superior mòbil.** A `TimerBar.vue` i `default.vue`, donar al temporitzador una fila pròpia quan calgui. En repòs, usar un text curt complet i una acció «Reprèn» amb amplada limitada al seu contenidor. Eliminar el resultat «Cap t…».

5. **[UI · alt] Recuperar amplada per als títols de la llista ràpida.** A `QuickItem.vue`, deixar checkbox, contingut i un únic botó «Accions» de 36 px. Posar «Mou», «Edita» i «Elimina» en un desplegable accessible, amb retorn del focus. No condicionar-ne l’accés a hover.

6. **[UX · alt] Unificar les tasques repetides de «Després» i «Venciments».** A `today.vue`, mostrar una sola fila per tasca en una secció de feina pendent, amb data exacta i motius pertinents. Si es conserva una secció de suggeriments, titular-la «Altres tasques suggerides», excloure duplicats i no presentar-la com una seqüència acordada.

7. **[UX · alt] Donar context abans de «Comença».** A la targeta suggerida, convertir títol i projecte en enllaços, mostrar l’interval planificat quan justifiqui la recomanació i permetre consultar alternatives. Mantenir l’acció de començar com a principal.

8. **[UX · alt] Fer explícit l’horitzó temporal.** A la capçalera i al bloc de venciments, separar «Endarrerit», «Avui» i «Pròxims 7 dies», amb recomptes reals i enllaços als grups. Incloure els passos amb clients en el resum urgent sense confondre’ls amb tasques.

9. **[UI · mitjà] Eliminar l’estirament buit de les targetes.** A `today.vue:93`, usar `items-start` i una composició que permeti apilar els blocs curts. No deixar dos registres dins d’una caixa amb l’altura de cinc decisions. Conservar els contorns i radis vigents.

10. **[UX · mitjà] Limitar la llista ràpida inicial.** A `QuickList.vue`, mostrar un nombre acotat d’elements oberts —per exemple, cinc— amb «Mostra’n N més». Plegar els fets en un grup amb recompte. Mantenir el camp d’entrada sempre disponible.

11. **[UI · mitjà] Donar una fila completa al camp d’entrada mòbil.** A `QuickList.vue:139`, col·locar «Opcions» a sota o al costat del títol de secció. Retirar l’accés duplicat a «Objectius». El camp ha de poder mostrar una instrucció breu completa.

12. **[UX · mitjà] Convertir «Cal decidir» en una revisió compacta.** Reanomenar-lo «Arrossegats per revisar». A `QuickItem.vue:106`, mostrar inicialment títol, antiguitat i «Reprograma»; obrir el selector de data a demanda. Conservar «Sense dia» i «Elimina» dins d’aquest desplegament.

13. **[UI · mitjà] Compactar els objectius d’escriptori.** A `GoalStrip.vue` i `GoalCard.vue`, substituir la graella 3+1 per files compactes o un resum plegable. Mostrar títol, resultat i període abreujat; portar propietari i període complet al detall. Fer que «1 per tancar» enllaci al filtre corresponent també en mòbil.

14. **[UX · mitjà] Fer fiable el bloc de decisions.** Retornar totals independents del límit de resultats i afegir «Veure totes». Separar explícitament aprovacions i sol·licituds. A `today.vue:136`, moure el tipus a la línia de metadades perquè el títol recuperi amplada, especialment al mòbil.

15. **[UI · mitjà] Aplicar de debò els controls de 36 px/14 px.** Substituir els `btn-xs` de `QuickItem.vue`, `GoalCard.vue` i `NextStepItem.vue`; ampliar l’àrea accionable dels checkboxes sense exigir que el dibuix ocupi 36 px. Amagar els `kbd` en la composició mòbil. No reduir text per recuperar espai.

16. **[UX · mitjà] Aclarir la compleció dels passos amb clients.** A `NextStepItem.vue`, canviar el botó actual a «Completa…» si conserva el formulari. Ordenar la fila com títol → client → venciment; traslladar edició i cancel·lació a «Accions». Mantenir nota i següent pas com a opcionals.

17. **[UX · mitjà] Fer operatiu el bloc de bloquejades.** Ampliar la projecció autoritzada amb el motiu disponible i afegir «Revisa el bloqueig» obrint la fitxa de tasca. Fer visible el recompte al resum superior perquè no calgui arribar al final per descobrir-lo.

18. **[UI · mitjà] Unificar les accions de tasca.** A les files de planificació, suggeriments i venciments, reservar la mateixa posició dreta per començar/pausar; conservar venciment i estat a la zona de contingut. En mòbil, reubicar l’estat en lloc d’amagar-lo indiscriminadament.

19. **[UI · baix] Reservar l’ombra dura al control accionable.** Treure `raised` de la targeta suggerida i mantenir l’ombra al botó principal. Conservar el fons blau com a diferenciador: no cal afegir una altra família visual.

20. **[UX · alt] Verificar els recorreguts resultants abans de donar-los per acabats.** Provar amb teclat i a 390 px: obrir una tasca, iniciar/aturar temps, reprogramar un element, revisar un conflicte i completar un pas amb client. Comprovar focus visible, retorn del focus, zoom, contrast i absència de controls tapats per les barres persistents. Les captures actuals no acrediten aquesta verificació.