# Judici del prototip d'Avui — ronda 2 (2026-12-04)

Codex (`gpt-6-astra`, només lectura) sobre la ronda 2 del [prototip](06-prototip/index.html) amb 9 captures (les 7 de la ronda 1 més sense temporitzador i sense jornada). Les línies citades són de la ronda 2.

**UI: 8/10 — abans 7; Avui actual: 5.  
UX: 7/10 — abans 6; Avui actual: 4.**

La ronda 2 ja explica una jornada. Ha deixat de ser una col·lecció de pendents amb gràfics poc fiables. Però **encara no aprovaria el prototip per congelar l’spec**: hi ha informació contradictòria entre representacions, blocs que no es poden consultar bé i massa recorregut vertical al mòbil.

He revisat els documents, l’HTML i les captures. Els contrastos indicats estan calculats sobre els colors CSS. No he executat navegació amb teclat ni lector de pantalla. No he modificat res.

**1. Què queda resolt de la ronda 1**

| Troballa anterior | Ronda 2 |
|---|---|
| Agenda inaccessible en escriptori | **Resolt el bloqueig principal:** l’alternativa ara s’amaga visualment, sense `display:none`. Queden problemes d’equivalència i focus. |
| «Ara» estirada i mig buida | **Resolt.** L’alçada respon al contingut; el cronòmetre ja no domina. |
| Hores contradictòries | **Resolt en l’escenari actiu:** els blocs sumen 6 h; les sessions, 2 h 30 min. **No resolt en idle:** canvia el número però no la barra. |
| Atenció massa llarga | **Millorat:** cinc files a escriptori i dues al mòbil. Venciments visibles i propostes separades. |
| Guies i «ara» només en un carril | **Resolt.** Travessen el conjunt. |
| Solapaments dins del mateix carril | **Representats**, però no tots identificats com a conflicte. |
| Agenda mòbil incompleta | **Millorada**, encara no equivalent a la gràfica. |
| Registrat incrustat dins del planificat | **Resolt visualment.** Persisteix l’ambigüitat de l’escala del registrat. |
| Setmana incorrecta i sobrecàrrega retallada | **Resolt.** Divendres té l’alçada correcta i capacitat visible; l’equip mostra 9 sobre 8. |
| Contrast de les alertes clares i etiqueta «ara» | **Resolt.** |
| Checkbox petita i sense marca | **Resolt:** àrea de 44 × 44 i check visible. |
| Projectes amagats al mòbil | **Resolt.** |
| Clients d’avui plegats | **Resolt.** |
| Casos sense temporitzador i sense jornada | **Afegits**, però falta el cas sense bloc actual i amb suggeriment alternatiu. |
| Blocs curts i recorreguts d’acció | **Pendents.** Afegir una icona i botons no resol el detall ni el recorregut. |
| Llista ràpida massa lluny al mòbil | **Pendent.** |

**2. Compliment de les decisions confirmades**

| Àmbit | Judici |
|---|---|
| Ordre visual i DOM | **Compleix** la seqüència principal acordada. |
| «Ara» | **Parcial.** Actiu i idle són comprensibles. Falta demostrar la selecció quan no hi ha bloc actual. «Després» mostra un títol de calendari que no correspon a la projecció d’ocupació sense títols. |
| Atenció | **Parcial.** Inclou les categories, motius i accions. Els dos venciments encara s’agrupen amb una acció genèrica; «7» compta files, no assumptes individuals. |
| Línia del temps | **Parcial.** Proporcional, amb carrils, guies i ara. Fallen consulta dels blocs curts, identificació completa de conflictes i justificació del «lliure». |
| Barra del dia | **Parcial.** Magnituds separades i desconegut explícit. Idle conserva una longitud incorrecta; sense jornada el registrat conserva una escala implícita de 8 h. |
| Setmana | **Compleix l’exemple conegut.** En el cas «sense jornada», dijous continua afirmant 6/8. |
| Equip | **Compleix visualment:** només admin, plegable, excés visible i alternativa textual. Unovis pendent és acceptable en aquest prototip. |
| Tasques d’avui | **Parcial.** Estats i prioritats clars, però hi entren tasques sense evidència que vencin o tinguin bloc avui. |
| Llista i objectius | **Compleix la disposició acordada**, però la proximitat al mòbil continua sent pobra. |
| Clients i resums | Clients, corregit. El resum amb contingut continua plegat. **Matiso el judici anterior:** «plegats si són buits» no prohibeix literalment plegar un resum amb contingut. Cal fixar aquest comportament. |
| Mòbil | **Compleix el mínim confirmat:** una columna, Ara i després visibles a 375 × 812, agenda textual. No compleix plenament l’ambició de veure el dia només entrar. |
| Estats amb color, icona i text | **Compleix a les tasques; parcial als blocs.** `●` i `○` no tenen text d’estat visible; diverses trucades no en tenen. |
| Alternatives textuals | **Presents, però l’agenda no és del tot equivalent.** |
| Accions | **Parcial.** Hi ha els accessos, però no els estats de canvi, revisió/rebuig ni assistent contextual. |
| Servidor, permisos, refresc i API | **No verificables amb aquest HTML.** No els compto com a incompliments d’un prototip. |

**3. Problemes prioritzats**

Les línies corresponen a la **ronda 2** de [index.html](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html).

**P0 — Cap de demostrat en aquesta revisió.** El P0 d’accessibilitat de la ronda 1 està corregit. Això no equival a certificar l’accessibilitat.

| Prioritat i lloc | Problema concret | Correcció |
|---|---|---|
| **P1 · [L224](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:224), L470** | **Idle menteix gràficament:** posa 1 h 15, però la barra continua al 31,25%, igual que 2 h 30. | Derivar número i amplada de la mateixa dada. Si mantens escala de 8 h, idle és 15,625%. |
| **P1 · L217–228, L418–425** | **«Sense jornada» només és desconegut a la capçalera.** La setmana encara afirma dijous 6/8; el registrat conserva una escala sense explicar. | Aplicar el desconegut a totes les representacions del mateix dia. Mostrar el registrat com a durada o explicitar una escala independent de la jornada. |
| **P1 · [L331](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:331), L334** | **El bloc curt és una endevinalla.** `☎` amb `title` només ajuda amb hover; «Trucada» queda escapçada. Són `span`, sense accés amb teclat. | Conservar l’amplada temporal i oferir detall accessible amb teclat/tacte o un commutador visible «Gràfic / Llista». |
| **P1 · L326, L331–343, L353–356** | **Es dibuixa un conflicte i se n’amaguen dos.** Gestoria 12:45–13:00 coincideix amb calendari 12–13. Cal Pons coincideix amb Proves 16:30–17. Només ressaltes 15:30–16:15. | Marcar tots els solapaments i distingir bloc/calendari de bloc/bloc. Si algun és intencionat, explicar-ho. El resum superior tampoc pot dir simplement «un conflicte». |
| **P1 · [L348](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:348)** | **La llista no diu exactament el mateix que el gràfic.** Falta la sessió activa com a interval real separat; dir «temporitzador des de les 10:05» dins del planificat no és equivalent. Falta també l’hora actual explícita i el conflicte de les 12:45. | Fer sortir gràfic i llista del mateix conjunt d’esdeveniments, preservant tipus, interval i conflictes. |
| **P1 · L115, L355** | **Hi ha una parada de teclat invisible a escriptori.** «Mou a Planificació» és un botó dins de la llista retallada a 1 px. El focus no fa visible el contenidor. | Fer visible l’alternativa quan rep focus o separar el text accessible dels controls. Cap control enfocable dins d’un bloc permanentment retallat. |
| **P1 · L256** | **«Després» promet una dada que l’agenda protegeix:** «Revisió amb el client» és un títol de calendari; la decisió confirmada diu ocupació sense títols. | Mostrar «Ocupat al calendari», amb hora. Si és un bloc propi amb títol autoritzat, representar-lo i anomenar-lo com a tal. |
| **P1 · L227, L335, L357** | **Capacitat restant no garanteix una franja lliure.** «Et queden 2 h» pot sonar a temps utilitzable des d’ara; «lliure 17–18» pressuposa disponibilitat horària coneguda. | Dir «2 h de capacitat diària sense assignar». Sense franges laborables fiables, «Sense blocs ni ocupació de calendari», no «lliure». Resoldre aquesta ambigüitat a l’spec. |
| **P1 · L382, L388** | **«Tasques d’avui» no respecta clarament el filtre confirmat.** «Accés al domini» no mostra venciment ni bloc avui; «Logotip» diu expressament «bloc ahir». | Justificar la inclusió amb una dada d’avui o deixar-les a atenció/tauler. No convertir aquest bloc en tot el pendent personal. |
| **P1 · L207, L246, L284–289, L368** | **Els recorreguts encara són rètols.** No sabem com es rebutja una proposta, què mostra «Estat», què passa en canviar de tasca ni quin context rep l’assistent. | Prototipar un exemple complet de cada recorregut, incloent resultat i retorn del focus. No cal connectar-lo al servidor. |
| **P1 · L160–174, L348–403** | **El mòbil continua sent llarg per estructura.** Després de dues alertes venen nou files d’agenda, sis tasques i finalment la llista ràpida. | Plegar el passat de l’agenda amb resum explícit, compactar files i donar accés directe a dia/tasques/llista sense alterar l’ordre acordat. |

**El primer cop d’ull mòbil, sense trampes:** a la captura 375 × 812, els controls del prototip consumeixen aproximadament 160 px. No és just atribuir tot aquest cost a la futura pàgina. Tot i així, la captura mostra hores, Ara, després i una alerta completa; **no mostra la programació**. Treure els controls ajuda, però no resol el recorregut fins a la llista ràpida.

| Prioritat i lloc | Problema concret | Correcció |
|---|---|---|
| **P2 · L262–302** | «7» barreja files individuals amb una fila de dues tasques. Al mòbil, «5 restants» no explica que hi ha venciments i aprovacions amagats. | Etiquetar «7 avisos» si aquesta és la unitat; resumir el contingut ocult. Preferiblement, una tasca accionable per fila. |
| **P2 · L330–334** | Els símbols d’estat no s’expliquen i el morat/turquesa introdueixen una segona codificació cromàtica sense llegenda. | Assignar un significat consistent als colors i mostrar el nom de l’estat al detall accessible. |
| **P2 · L46–49, L144** | Les caselles ja tenen 44 px, però moltes accions continuen a 32–36 px. | Ampliar a 44 px les àrees tàctils de les accions freqüents al mòbil. No cal engrandir tota la decoració. |
| **P2 · L154, L455** | A escriptori, el resum plegat s’estira fins a l’alçada dels clients: **una caixa buida que sembla contingut pendent de carregar**. | `align-items:start` a la graella inferior o resum plegat com a fila compacta. |
| **P2 · L67, L118, L136** | Es mantenen grans buits sota Ara i sota les tasques. La setmana allarga la columna dreta i empeny equip/clients. | Retallar alçada secundària i revisar la disposició de la setmana. No omplir els buits amb més contingut. |
| **P2 · L476–480** | Marcar una casella no actualitza «2 de 5»; desplegar alertes elimina el botó enfocat sense gestionar el focus. | Actualitzar el recompte i conservar el control amb estat expandit o moure el focus de manera previsible. |

**Mode fosc i marca**

El mode fosc **no suspèn per contrast de text**. Les parelles comprovades donen aproximadament:

- Text principal sobre paper: **12,9:1**.
- Secundari sobre paper: **8,9:1**.
- Text d’alerta sobre rosa: **7,6:1**.
- Text sobre verd i blau: **7,3:1**.
- En clar, text d’alerta sobre rosa: **8,4:1**.

El problema és visual: vores clares, píndoles, botons, gràfics i targetes competeixen per atenció. Les guies horàries continuen sent tènues. **Hi ha prou contrast per llegir text, però massa poca diferenciació entre informació principal i estructura.**

DM Sans, pastís, vores de tinta, radis i ombra dura del botó principal encaixen amb la marca. Mantindria aquest llenguatge i reduiria marcs interns. La marca no exigeix encerclar cada metadada.

La repetició de la tasca actual a Ara, agenda i tasques és legítima: respon a «què faig», «quan» i «en quin estat». El que sobra és repetir-hi tota la mateixa informació.

**4. Abans d’escriure l’spec**

1. **Unificar les dades dels tres escenaris:** números, barres, setmana, intervals i conflictes.
2. **Tancar el contracte de disponibilitat i calendari:** què vol dir «lliure» i quins títols es poden mostrar.
3. **Resoldre la consulta de l’agenda:** blocs curts, tots els solapaments, alternativa equivalent i cap focus invisible.
4. **Fer una passada mòbil sense controls de demostració**, amb passat plegat i accés ràpid a la llista.
5. **Prototipar els recorreguts pendents** i el cas sense bloc actual.

**La millora és real. El que falta ja no és afegir peces: és fer que totes expliquin el mateix dia i que es pugui consultar sense esforç.**