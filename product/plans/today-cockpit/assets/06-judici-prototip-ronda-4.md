# Judici del prototip, ronda 4

Jutge: Codex (`gpt-6-astra`), 2026-12-04, sobre `06-prototip/index.html` (ronda 4: graella sense buits per petició del propietari, «m'agrada molt l'estil però no m'agrada que quedin espais buits») i captures a 1440 i 375 px (quatre casos, treballadora, revisió de proposta amb rebuig i vista en llista, mòbil amb «Mostra més»).

**UI: 8/10. UX: 7,5/10. No el congelaria encara.** La ronda 4 millora el repartiment i corregeix contradiccions importants. Però **alinear el final de les targetes no equival a aprofitar l’espai**: encara hi ha buits artificials, i obrir un rebuig converteix el resum d’hores en una caixa desproporcionada.

| | Avui actual | Ronda 2 | Ronda 3 | Ronda 4 |
|---|---:|---:|---:|---:|
| UI | 5 | 8 | 7,5 | **8** |
| UX | 4 | 7 | 7 | **7,5** |

He llegit el prototip, el mapa, les decisions 03–05 i els quatre judicis anteriors, i he contrastat les captures. Revisió estàtica de codi i imatges: **no he executat navegació amb teclat ni lector de pantalla. No he aplicat canvis.**

**1. El repartiment: millor composició, encara massa espai prestat**

La nova estructura funciona millor:

- **Ara + hores al costat d’atenció:** aprofita l’espai que abans quedava sota Ara.
- **Agenda a tota l’amplada:** és la decisió més encertada. La proporcionalitat i els conflictes es llegeixen millor.
- **Tasques + llista + objectius/clients:** concentra les peces operatives.
- **Setmana fora de la fila central:** deixa d’inflar la zona de tasques.

Però el resultat encara falla en tres llocs:

1. **Rebuig obert:** la captura `desk-light-review-list` mostra un gran buit entre la barra d’hores i les tres xifres inferiors. El detall de la proposta fa créixer atenció; la graella obliga hores a compensar-ho. **Has traslladat el pou buit d’Ara a Hores.**
2. **Llista ràpida:** a la captura inicial queda un buit considerable entre l’última tasca i el formulari. L’entrada queda ancorada al fons per simetria, lluny del contingut que modifica.
3. **Clients:** tres passos ocupen la part superior d’una targeta estirada. Mentrestant, la columna estreta parteix els títols. **Hi falta amplada i hi sobra alçada.**

No eliminaria tot l’espai blanc: separa i ajuda a llegir. Eliminaria **l’espai que només existeix perquè la targeta del costat és més alta**. La petició del propietari queda **parcialment resolta**.

**2. Què queda resolt de la ronda 3**

| Troballa de ronda 3 | Ronda 4 |
|---|---|
| Desbordament mòbil i accions tallades | **Resolt en les captures aportades.** Ara i atenció caben; els botons refluixen. |
| A les 14:45, agenda feta però tasques i urgències pendents | **Resolt en l’escenari inicial.** Fitxa i Textos desapareixen dels pendents corresponents; els recomptes canvien. |
| Gestoria i Cal Pons absents de tasques | **Resolt.** Ara hi són. |
| «17–18» presentat com una hora disponible de jornada | **Resolt.** Diu «Sense blocs». |
| Captura sense jornada contradictòria | **Resolt.** Setmana sense denominadors, ratlles de capacitat ni alarma de sobrecàrrega. |
| Assistent absent al mòbil i drecera fictícia | **Resolt al codi i visible a les captures.** Hi ha botó i gestor de ⌘/Ctrl+J. |
| Afegir a la llista no afegia res | **Resolt al codi**, incloent recompte. |
| Propostes resoltes sense actualitzar recomptes | **Resolt al codi.** També es busca un control visible per retornar-hi el focus. |
| Vista gràfic/llista sense selecció visible | **Resolt.** |
| Passat desplegat sense recompte ni control ben situat | **Millorat.** Control abans de la llista, recompte, `aria-controls` i anunci. |
| Accions que deixen representacions contradictòries | **Pendent.** Canviar, completar i bloquejar encara desquadra la pantalla. |
| Grans buits | **Millorat en repòs; pendent amb contingut expandit.** |
| Blocs curts il·legibles | **Pendent visualment.** La llista permet consultar-los; la nota de Gestoria és un pedaç. |
| Densitat i recorregut mòbil | **Millora parcial.** Salts útils, però l’agenda i la llista continuen lluny. |

**3. Compliment de les decisions confirmades**

| Àmbit | Judici |
|---|---|
| Ordre | **Parcial.** La seqüència principal es conserva, però al mòbil Hores precedeix Ara; al DOM és Ara → Hores → Atenció. No és l’ordre literal acordat ni coincideixen les dues lectures. |
| Ara | **Compleix els quatre estats inicials.** No es manté coherent després d’actuar. |
| Atenció | **Compleix l’estructura:** motiu, acció, categories i resum del contingut ocult. No incorpora correctament una tasca acabada de bloquejar ni retira una acabada de completar. |
| Línia del temps | **Compleix la base:** proporció, carrils, ara, ocupació sense títols, solapaments i alternativa textual. Consulta visual dels blocs curts encara deficient. |
| Barra del dia | **Compleix la separació** entre jornada, planificat i registrat. El resum «blocs per fer» té una inconsistència pendent. |
| Setmana | **Compleix els exemples conegut i desconegut**, amb alternativa textual. |
| Equip | **Incompliment:** ha deixat de ser plegable. La decisió 03 ho demana explícitament. Càrrega, excés i textos equivalents sí que hi són. |
| Tasques i prioritats | **Parcial.** La cobertura millora; diverses tasques no mostren prioritat, ni tan sols «Normal». Els canvis d’estat no es propaguen. |
| Llista, objectius i clients | **Disposició acceptable.** Llista al costat de tasques i objectius desplegats. La proximitat mòbil continua sent limitada. |
| Mòbil | **Compleix el mínim visual aportat:** una columna, Ara i després dins de 375 × 812, agenda textual. No aconsegueix veure el dia només entrar. |
| Estats no només per color | **Compleix substancialment**, amb símbols, llegenda i text alternatiu. |
| Alternatives als gràfics | **Presents:** agenda, setmana, equip, hores i resum anterior. |
| Accions | **Parcial:** els controls existeixen; diversos resultats encara són anuncis sense canvi coherent de pantalla. |

Unovis, càlcul al servidor, permisos, API i refresc **no són verificables en aquest HTML**. No els compto com a incompliments del prototip.

**4. Problemes prioritzats**

Les línies corresponen a l’HTML actual de ronda 4.

**P0: cap de demostrat.**

| Prioritat i lloc | Problema concret | Correcció proposada |
|---|---|---|
| **P1 · [L65](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:65), L77, L88** | **Obrir un rebuig infla Hores i desplaça tota l’agenda.** És el principal fracàs respecte de la petició nova. | Portar la revisió completa a un diàleg o panell de detall. Deixar a la fila l’estat i una síntesi. Hores ha de conservar una alçada determinada pel seu contingut. |
| **P1 · [L634](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:634), L656, L666** | **Les accions encara trenquen la confiança.** Completar Textos no retira l’alerta; bloquejar elimina la tasca i anuncia que és a atenció sense afegir-la; canviar de tasca només substitueix el títol d’Ara i conserva projecte, prioritat, temps i agenda anteriors. | Un únic estat local que alimenti totes les representacions. Demostrar un recorregut complet de cada acció, amb resultat visible i focus. |
| **P1 · [L265](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:265), L279, L293** | **Atura, Comença i Completa i atura només anuncien un resultat.** La pantalla continua mostrant l’estat anterior. | Simular la transició real dins del prototip. No cal servidor; cal veure què trobarà la persona després de prémer. |
| **P1 · [L315](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:315), L423–425** | **«1 h 30 de blocs per fer» a les 14:45 no explica el criteri.** Proves dura 1 h 30 i Cal Pons 30 min: són 2 h de blocs futurs, ocupant 1 h 30 de rellotge. Al matí, 3 h 15 sí que suma durades solapades. | Fixar una única magnitud: suma de durades o ocupació sense duplicar solapaments. Etiquetar-la explícitament i decidir com compta Gestoria, pendent però amb bloc passat. |
| **P1 · [L194](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:194), L250, L300** | **El primer cop d’ull prioritza capacitat abans que feina i urgències.** A `mob-firstglance` només arriba a aparèixer el títol d’atenció; cap avís concret ni agenda. | Ara primer; capacitat com a resum més compacte. Fer una captura sense controls de demostració per validar la pantalla útil abans de congelar-la. |

Els controls de demostració ocupen aproximadament **210 px** a `mob-firstglance`. No els imputo al producte. Però tampoc dono per resolt el primer cop d’ull d’una pantalla final que encara no s’ha mostrat.

| Prioritat i lloc | Problema concret | Correcció proposada |
|---|---|---|
| **P2 · [L133](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:133), L134, L469** | Llista i clients s’estiren per igualar tasques; el formulari queda separat de la llista per un buit artificial. | Formulari immediatament després dels elements; clients amb alçada natural. Redistribuir amplades abans d’imposar finals alineats. |
| **P2 · [L382](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:382), L385, L407** | Gestoria és un cercle; Cal Pons queda escapçat. La llegenda inclou una excepció escrita expressament per explicar un bloc. | Detall accessible per focus/tacte o una clau curta associada a una llista de blocs. Conservar les durades proporcionals i el selector Llista. |
| **P2 · [L401](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:401), L381–385** | **«Color = projecte» no es compleix:** Fitxa i Textos són de Web nova però tenen colors diferents; Fitxa i Proves, de projectes diferents, comparteixen blau. | Assignar un color estable per projecte o retirar aquesta llegenda i definir què codifica realment el color. |
| **P2 · [L492](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:492)** | Equip ja no és plegable i allarga força el mòbil admin. | Recuperar desplegable amb resum sempre visible: sobrecàrregues i projectes en risc. |
| **P2 · [L353](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:353), L631** | «Mostra més» desapareix després d’obrir, no permet replegar i no actualitza `aria-expanded`. El focus sí que es trasllada. | Conservar el control com «Mostra menys», actualitzar-ne l’estat i relacionar-lo amb la llista. Especialment útil al mòbil amb set avisos desplegats. |
| **P2 · [L144](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:144), L202** | Els botons mòbils passen a 44 px, però les caselles continuen amb àrea de 40 × 42. | Completar l’ampliació a 44 × 44. És coherència tàctil, no una declaració automàtica d’incompliment WCAG. |
| **P2 · [L446](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:446), L450, L452** | Gestoria, Briefing i Cal Pons no mostren prioritat. Briefing sí que diu «Normal» quan apareix a Ara. | Mostrar la prioritat amb el mateix criteri a totes les tasques. |

**Línia del temps, contrast i marca**

Els solapaments ja s’entenen: subcarril, franges i intervals explícits. «Ara» travessa els carrils i té una etiqueta llegible. **Això està ben resolt.** El que continua fallant és identificar ràpidament els blocs estrets.

El mode fosc manté els colors de ronda 3: els contrastos de text calculats aleshores —aproximadament **12,9:1 sobre paper, 7,6:1 sobre rosa i 7,3:1 sobre verd**— continuen sent aplicables a aquestes parelles. No hi ha base per suspendre’l globalment per contrast. Les guies són discretes i les metadades d’11–12 px exigeixen més esforç; no les faria més petites per guanyar densitat.

**La marca funciona.** Mantindria DM Sans, pastís, vores, radis i ombra dura a l’acció principal. Reduiria contorns interns de metadades: el fosc sembla més carregat perquè cada píndola, botó i barra dibuixa una nova vora clara.

La repetició d’una tasca a Ara, agenda i tasques és útil: respon a preguntes diferents. No eliminaria aquestes representacions. Sí reduiria la repetició del mateix avís llarg de conflictes entre capçalera i files.

**5. Abans d’escriure l’spec**

1. **Treure la revisió extensa de la graella superior** i eliminar els buits forçats de llista i clients.
2. **Fer coherents les accions**, no només els quatre escenaris inicials.
3. **Definir «blocs per fer»** i corregir la codificació de colors per projecte.
4. **Validar el mòbil sense controls de demostració**, amb Ara primer i capacitat compacta.
5. **Recuperar equip plegable** i comprovar amb teclat els desplegables, diàlegs i retorns de focus.

**No el congelaria encara.** Congelaria el llenguatge visual i la distribució general de les quatre files. La versió concreta encara incorpora un defecte central de repartiment i accions que poden explicar un dia fals. Ja no necessita una altra reinvenció; necessita una ronda curta que corregeixi aquests punts.