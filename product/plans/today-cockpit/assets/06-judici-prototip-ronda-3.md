# Judici del prototip, ronda 3

Jutge: Codex (`gpt-6-astra`), 2026-12-04, sobre `06-prototip/index.html` (ronda 3) i captures a 1440 i 375 px (casos en marxa, sense temporitzador, sense bloc, sense jornada; revisió de proposta i vista en llista). Les captures de mòbil són d'abans d'arreglar el desbordament (`minmax(0,1fr)`), que es va corregir mentre el jutge treballava.

**UI: 7,5/10 — baixa mig punt respecte de la ronda 2. UX: 7/10 — es manté. No el congelaria encara.**

| | Avui actual | Ronda 1 | Ronda 2 | Ronda 3 |
|---|---:|---:|---:|---:|
| UI | 5 | 7 | 8 | **7,5** |
| UX | 4 | 6 | 7 | **7** |

A escriptori, la ronda 3 explica millor el dia. Però **un mòbil que talla accions i una agenda que diu «feta» mentre les urgències diuen «pendent» no mereixen pujar de nota**. Hi ha més funcionalitat representada; encara falta coherència.

He revisat els documents, l’HTML i les captures. Les observacions de teclat i lector de pantalla provenen del codi; no he executat una auditoria interactiva. No he modificat res.

**1. Què queda resolt de la ronda 2**

| Problema anterior | Ronda 3 |
|---|---|
| Registrat incorrecte en idle i escala implícita sense jornada | **Resolt.** Ara és una durada independent: 2 h 30, 1 h 15 o 4 h 10. |
| Títol privat del calendari a «Després» | **Resolt.** «Ocupat al calendari». |
| Venciments agrupats i recompte ambigu | **Resolt en l’estat inicial.** Vuit avisos individuals, cadascun amb motiu i acció. |
| Conflictes incomplets | **Resolt en l’exemple.** Es marquen bloc/calendari i bloc/bloc; Gestoria s’ha mogut a les 13:00. |
| Agenda textual sense sessió activa ni hora actual | **Resolt.** Inclou intervals, tipus, sessió oberta i «Ara». |
| Control enfocable dins de l’alternativa invisible | **Resolt.** La llista retallada ja no conté controls. |
| Blocs curts impossibles de consultar | **Resolt funcionalment** amb «Gràfic / Llista». El gràfic continua sent poc llegible per si sol. |
| Colors i símbols sense explicació | **Resolt en gran part.** Llegenda de projecte i estats; noms d’estat a la llista. |
| Tasques alienes al dia | **Millorat.** Desapareixen Logotip i Accés al domini del bloc de tasques. Queden omissions i contradiccions. |
| Cas sense bloc actual | **Afegit.** El suggeriment és comprensible; la resta de la pantalla no s’hi sincronitza. |
| Canvi de tasca, estat, proposta i assistent | **Parcial.** Hi ha formularis i diàlegs; els resultats encara són inconsistents o només anunciats. |
| Llista ràpida lluny al mòbil | **Mitigat**, amb salts i passat plegat. No resolt visualment, i ara hi ha desbordament. |
| Recompte de checklist i focus de «Mostra més» | **Resolt per marcar caselles i desplegar avisos.** No per afegir elements ni resoldre propostes. |
| Caixa buida del resum inferior | **Resolt**, amb `align-items:start`. |
| Grans buits sota Ara i Tasques | **Pendent.** |
| Jornada desconeguda a la setmana | **Corregit al codi, però no acreditat per la captura.** La imatge «unknown» encara mostra fraccions i ratlles de capacitat. |

**2. Compliment de les decisions confirmades**

| Àmbit | Veredicte |
|---|---|
| Ordre visual i DOM | **Compleix** la seqüència principal acordada. |
| Ara | **Parcial.** Els tres casos tenen sentit localment; el de les 14:45 contradiu atenció i tasques. |
| Atenció | **Compleix l’estructura**, però deixa avisos obsolets en canviar de cas o resoldre una proposta. |
| Línia del temps | **Parcial.** Proporció, carrils, ara, conflictes i alternativa presents. La franja «1 h de la jornada» continua afirmant una disponibilitat horària no demostrada. |
| Barra del dia | **Compleix.** Planificat respecte de jornada; registrat separat; desconegut explícit. |
| Setmana | **Parcial en l’evidència lliurada.** El codi tracta el desconegut; la captura no reflecteix aquest resultat. |
| Equip | **Compleix visualment.** Només admin, plegable, excés visible i text equivalent. |
| Tasques d’avui | **Parcial.** Hi falten activitats amb bloc avui; els estats no segueixen el cas seleccionat. |
| Llista i objectius | **Compleix la disposició**, però la llista encara queda lluny al mòbil. |
| Clients i resum | **Acceptable.** Clients visibles; resum plegat amb informació al titular. No reobriria l’objecció literal de la ronda 1. |
| Mòbil | **Incompliment.** Una columna, sí; contingut complet dins dels 375 px, no. |
| Estats no només per color | **Compleix substancialment.** Símbols, llegenda i estats textuals. |
| Alternatives als gràfics | **Presents.** Agenda seleccionable, setmana textual, equip i hores etiquetats. |
| Accions des d’Avui | **Parcial.** Falta demostrar resultats coherents; l’assistent desapareix al mòbil. |

Unovis pendent **no és un defecte del prototip**. Servidor, permisos, refresc i API **no són verificables aquí** i no els penalitzo.

**3. Problemes prioritzats**

Les línies corresponen a l’HTML actual de la ronda 3.

**P0 — Cap de demostrat.** Els següents P1 sí que bloquegen congelar aquesta versió.

| Prioritat i lloc | Problema concret | Correcció proposada |
|---|---|---|
| **P1 · [L185](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:185), L266, L75** | **El mòbil desborda.** Al primer cop d’ull, el cronòmetre, les metadades i «Completa i atura» surten de pantalla; a atenció desapareixen accions cap a la dreta. Les captures completes mostren Ara i Atenció més amples que les seccions següents. | Revisar mínims intrínsecs: `min-width:0` als fills de graella, columnes `minmax(0,1fr)`, etiquetes llargues que puguin partir-se i accions que refluixin. **No tapar-ho amb `overflow-x:hidden`.** |
| **P1 · [L371](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:371), L408, L313, L426–434** | **A les 14:45 hi ha dues veritats.** Fitxa i Textos són fets a l’agenda; Fitxa segueix «En curs» a tasques i Textos continua com a urgència vençuda. La capçalera manté el mateix recompte. | Fer que cada escenari alimenti totes les representacions. Una tasca feta ha de sortir de les urgències pendents i canviar d’estat a tot arreu. |
| **P1 · [L376](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:376), L414** | **Canviar «lliure» per «sense blocs» només resol mig problema.** «17–18: 1 h de la jornada sense planificar» continua col·locant una hora de capacitat en una franja concreta. No es dedueix de tenir una jornada de 8 h. | En aquesta franja, dir només «Sense blocs». Mantenir les 2 h de capacitat sense assignar al resum diari, sense adjudicar-los una hora del rellotge. |
| **P1 · [L407](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:407), L413, L422** | **«Tasques d’avui · 4» no explica tot el treball planificat pendent.** Gestoria i Cal Pons tenen bloc avui i estat «a punt», però no apareixen a la llista. | Incloure-les si són tasques pròpies. Si són blocs sense tasca o d’una altra naturalesa, mostrar aquesta distinció. Ara l’usuari ha d’endevinar el criteri. |
| **P1 · [L528](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:528), L583–586, L453** | **Els recorreguts prometen resultats que no representen.** Canviar de tasca anuncia sempre Textos legals, independentment del radio. Canviar estat afegeix «ara: …» però conserva el grup anterior. «Afegeix» no afegeix res. | Completar un exemple local coherent per recorregut: selecció → resultat visible → recomptes → focus. No cal servidor; sí demostrar el comportament que l’spec haurà de descriure. |
| **P1 · [L580](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:580)** | **Aprovar o rebutjar deixa la pantalla desquadrada.** Es treu la proposta, però continuen «8 avisos», «2 propostes» i el text de «Mostra més». A escriptori, el focus intenta anar a la proposta següent, encara amagada pel tall de files. | Recalcular tots els recomptes i el contingut ocult. Retornar el focus a un control **visible** i estable. |
| **P1 · [L183](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:183), L239** | **L’assistent desapareix al mòbil.** No hi ha cap altre accés dins del prototip. Mostrar «⌘J» tampoc demostra una drecera: no hi ha gestor de teclat. | Conservar un accés compacte al mòbil. Implementar la drecera al prototip o retirar-ne la promesa mentre no funcioni. |

El **primer cop d’ull mòbil** mereix una lectura precisa: es veuen hores, Ara, pròxim compromís i l’inici d’atenció. **No es veu l’agenda.** Els controls de demostració consumeixen aproximadament 160 px i no s’han d’imputar al producte final. Però el tall horitzontal del contingut sí que és del disseny actual. Treure els controls no arregla això.

| Prioritat i lloc | Problema concret | Correcció proposada |
|---|---|---|
| **P2 · [L350](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:350), L372–375** | **El gràfic continua exigint traducció.** Gestoria és un cercle sense nom; Cal Pons queda escapçat. «Gràfic / Llista» té estat ARIA, però no un estat seleccionat visualment diferenciat. | Distingir visualment la vista activa. Conservar «Llista» com a sortida clara; si es vol consultar sense canviar de vista, donar detall accessible al bloc. No eixamplar durades fictíciament. |
| **P2 · [L355](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:355), L411–413** | **Els conflictes ocupen massa espai abans i dins de l’agenda mòbil.** Dos avisos llargs, dos botons iguals i tres files tenyides amb explicacions repetides. | Un resum compacte «2 conflictes» amb acció contextual; conservar intervals i motiu a les files afectades. |
| **P2 · [L68](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:68), L128, L443–487** | **La jerarquia encara produeix pous buits.** Atenció governa l’alçada superior; llista + objectius + setmana governen tota la fila central. Obrir un rebuig empeny encara més el dia. | Compactar la revisió o limitar-ne l’expansió; provar una franja compacta d’objectius/setmana després de tasques i llista. No omplir els buits amb més contingut. |
| **P2 · [L191](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:191), L193, L145, L160** | **Les àrees tàctils encara són irregulars.** Botons petits a 40 px, salts més baixos, opcions d’estat a 36 px i desplegables a 32 px. | Unificar les accions freqüents del mòbil a 44 px d’àrea útil. És un objectiu d’usabilitat, no una condemna automàtica de WCAG per qualsevol control inferior. |
| **P2 · [L416](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:416), L560–563** | **«Mostra el que ja ha passat» revela contingut anterior al focus.** No diu quantes entrades amaga ni facilita arribar a les acabades de revelar. | Afegir recompte i relació amb la llista; situar el control al punt de plegat o gestionar explícitament l’accés al contingut revelat. |
| **P2 · [L474](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:474)** | **Captura i HTML discrepen en «sense jornada».** La captura conserva `7/8`, `6/8`, `9/6` i ratlles, mentre el codi preveu hores sense denominador. | Regenerar aquesta captura des del fitxer revisat. No aprovar un estat a partir d’una evidència contradictòria. |

**Mode fosc i marca**

El contrast del text **no és el problema principal**. Sobre els colors CSS he calculat:

| Parella en fosc | Contrast |
|---|---:|
| Text principal / paper | 12,9:1 |
| Text secundari / paper | 8,9:1 |
| Text / alerta rosa | 7,57:1 |
| Text / verd d’Ara | 7,27:1 |

Això no certifica totes les combinacions ni els focus. Les guies horàries són tènues i la informació petita necessita esforç, però no hi ha base per declarar que el tema fosc «no té contrast».

**La marca està ben encaminada:** DM Sans, pastís, vores de tinta, radis i ombra dura a l’acció principal. El defecte és la proliferació de contorns: targeta, píndola, botó, segment, barra. Tot reclama ser llegit. Reduiria marcs de metadades i mantindria el pes visual en Ara, la urgència principal i l’hora actual.

Repetir una tasca a Ara, agenda i tasques és legítim: respon a preguntes diferents. **Repetir-la amb estats incompatibles és el que trenca la confiança.**

**4. Abans d’escriure l’spec**

1. **Arreglar el desbordament mòbil** i repetir la captura de 375 × 812 sense controls de demostració.
2. **Unificar els escenaris i les accions:** mateixa tasca, mateix estat i mateix recompte a tota la pantalla.
3. **Tancar el significat de capacitat i franges sense blocs**, i aclarir què entra a Tasques d’avui.
4. **Completar els recorreguts mínims**, incloent resultat visible i retorn de focus.
5. **Verificar teclat i alternatives textuals**, i regenerar el cas sense jornada.

**No el congelaria.** L’ordre i les peces principals ja serveixen de base; no cal una altra reinvenció. Cal una ronda curta de correcció perquè l’spec no converteixi el desbordament, les contradiccions i els resultats incomplets en comportament acordat.