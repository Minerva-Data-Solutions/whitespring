# Judici del prototip, ronda 5

Jutge: Codex (`gpt-6-astra`), 2026-12-04, sobre `06-prototip/index.html` (ronda 5, només buits: revisió de propostes en diàleg, files 3 i 4 redistribuïdes, Ara primer al mòbil, equip plegable, un color per projecte, etiquetes de blocs curts). Les accions completament coherents i el criteri de «blocs des d'ara» van a l'spec com a regles del servidor.

**UI: 8,5/10. UX: 8/10.** La ronda 5 millora de debò. Però **els buits s’han reduït, no s’han resolt**: la llista ràpida ja funciona; Tasques i Clients encara paguen l’alçada dels veïns.

| | Avui actual | Ronda 3 | Ronda 4 | Ronda 5 |
|---|---:|---:|---:|---:|
| UI | 5 | 7,5 | 8 | **8,5** |
| UX | 4 | 7 | 7,5 | **8** |

He contrastat els documents demanats, el codi i les captures. Revisió estàtica: no he executat navegació amb teclat ni lector de pantalla. No he aplicat canvis. No torno a penalitzar les transicions del temporitzador ni el criteri de «blocs des d’ara», reservats explícitament per a l’spec.

**1. Què queda resolt de la ronda 4**

| Troballa de ronda 4 | Ronda 5 |
|---|---|
| Obrir el rebuig infla Atenció i Hores | **Resolt.** El diàleg treu la revisió de la graella. És la millor correcció d’aquesta ronda. |
| Formulari separat de la llista per un buit artificial | **Resolt.** Ara segueix els elements; llista + objectius formen una columna coherent. |
| Clients massa estrets i massa alts | **Amplada resolta; alçada pendent.** Els títols respiren, però queda un pou abans del resum inferior. |
| Hores precedeix Ara al mòbil | **Resolt.** Hores a la capçalera; Ara és la primera targeta. |
| Equip no plegable | **Resolt.** `<details>`, resum d’incidències visible i plegat inicial al mòbil. |
| Colors incoherents entre projectes | **Resolt als blocs.** Fitxa i Textos comparteixen color; Botiga i Cal Pons es distingeixen. |
| Gestoria i Cal Pons sense identificació llegible | **Resolt per als exemples mostrats.** Les etiquetes externes permeten identificar-los sense falsejar durades. Falta una regla general de col·lisions. |
| «Mostra més» sense possibilitat de replegar | **Resolt funcionalment.** Hi ha «Mostra menys» i `aria-expanded` actualitzat. Falta la relació explícita amb la llista. |
| Caselles mòbils inferiors a 44 × 44 | **Resolt al CSS.** |
| Prioritats absents en algunes tasques | **Resolt.** Gestoria, Briefing i Cal Pons mostren «Normal». |
| Accions que deixen representacions contradictòries | **Parcialment corregit; resta traslladada a l’spec.** Completar retira l’avís i bloquejar crea una entrada. No ho faig servir per suspendre aquesta ronda visual. |
| Grans buits | **Parcial.** Millor distribució, però persisteix l’estirament entre targetes. |

**2. Compliment de les decisions confirmades**

| Àmbit | Veredicte |
|---|---|
| Ordre | **Compleix la seqüència principal i la nova distribució indicada pel propietari.** Al DOM d’escriptori continua Ara → Hores → Atenció: una desviació literal menor respecte del tiquet 03, que convé deixar explícita a l’spec. |
| Ara | **Compleix els quatre estats inicials.** Tasca, context, acció principal i pròxim compromís són comprensibles. |
| Atenció | **Compleix visualment:** categories, motiu, acció i resum del contingut ocult. |
| Línia del temps | **Compleix:** proporció, carrils, ocupació sense títols, solapaments, indicador actual i vista textual. |
| Barra del dia | **Compleix a escriptori.** Al mòbil, la síntesi textual és la simplificació autoritzada. Desconegut no es converteix en zero. |
| Setmana | **Compleix:** planificació, capacitat, excés i alternativa textual; el cas desconegut és coherent. |
| Equip | **Compleix el contingut i el plegat.** La geometria comparativa de les barres necessita correcció. |
| Tasques, llista i objectius | **Compleix la disposició:** tasques per estat amb prioritat, llista adjacent i objectius desplegats. |
| Clients i resums | **Compleix amb contingut.** El comportament quan són buits no queda demostrat. |
| Mòbil | **Compleix el mínim confirmat:** una columna, Ara i després sense desplaçar, agenda textual. L’ambició de veure tot el dia només entrar encara és parcial. |
| Estats no només per color | **Compleix substancialment:** símbols, llegenda i text a la llista. |
| Alternatives als gràfics | **Presents:** agenda, setmana, equip, hores i resum anterior. |

**No detecto cap incompliment estructural greu nou.** La intercalació d’Hores és la discrepància literal d’ordre que resta. Els estats buits i l’accessibilitat interactiva són pendents de verificació, no incompliments demostrats.

Unovis, permisos, API, refresc i càlcul al servidor no es poden validar amb aquest HTML.

**3. Problemes concrets, prioritzats**

**P0: cap de demostrat.**

| Prioritat i lloc del fitxer | Problema | Correcció proposada |
|---|---|---|
| **P1 · [L136](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:136), L439, L464** | **Tasques continua sent una caixa de compensació.** A les 14:45, quatre tasques i el resum deixen una superfície buida molt gran. La columna llista + objectius determina l’alçada de tota la fila. | Fer que les targetes segueixin el contingut i redistribuir els blocs inferiors quan disminueixen les tasques. Treure l’estirament només del marc deixaria el mateix buit fora: cal resoldre el flux, no maquillar el contorn. Conservar ordre DOM i de teclat. |
| **P1 · [L168](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:168), L544, L551** | **Clients continua excessivament alt.** Tres passos a dalt, resum al fons i un buit enmig. En treballadora, Setmana passada governa l’alçada dels altres blocs. | Posar el resum immediatament després dels passos i donar alçada natural a Clients. Aquí, com que és l’última fila, no cal imposar un final alineat. Equip plegat també ha de quedar compacte. |
| **P2 · [L66](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:66), L78** | **Hores encara s’estira segons Atenció.** Es veu sobretot en idle: barra a dalt, xifres a baix, separació buida. Obrir tots els avisos pot tornar a amplificar-ho. | Treure el `margin-top:auto` de les xifres i limitar la dependència d’alçada amb Atenció. Validar també «Mostra més» obert a escriptori. El diàleg ha resolt el rebuig, no tot l’estirament superior. |
| **P2 · [L372](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:372), L431** | **El mòbil encara paga una explicació llarga dels conflictes abans de llegir l’agenda.** Després torna a trobar les files afectades. | Resum compacte amb acció i detall desplegable dels dos intervals. Mantenir els senyals locals. No repetir tot el relat abans de la programació. |
| **P2 · [L114](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:114), L390, L394** | **Les etiquetes curtes estan col·locades a mà.** Funcionen amb aquests dos blocs; no demostren què passa amb tres blocs curts consecutius o noms llargs. | Definir a l’spec posicionament amb detecció de col·lisions i alternativa quan no hi càpiguen. Conservar Llista. No reduir encara més la lletra d’11 px. |
| **P2 · [L180](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:180), L494** | **Les barres d’equip no comparteixen amplada útil.** Cada fila té la seva graella i el text lateral ocupa una amplada diferent. A la captura, 7/8 d’Aran costa de comparar amb 6/8 de Mia. | Compartir columnes entre persones o fixar una mateixa zona de gràfic. Amb poc espai, posar el text sota la barra. Una comparativa necessita la mateixa escala física. |
| **P2 · [L360](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:360), L654** | **El desplegable d’atenció no identifica la llista que controla.** L’estat expandit sí que existeix. | Donar un `id` a la llista i afegir `aria-controls`. Comprovar obertura, plegat i focus amb teclat. |
| **P2 · [L677](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:677), L709** | **El diàleg conserva el mode de rebuig després de tancar-lo.** Si prems «Rebutja», després «Ara no» i tornes a «Revisa», Aprova continua amagat. | Fixar el comportament de reentrada: recuperar la revisió inicial, conservant si cal l’esborrany del motiu. No deixar una decisió anterior amagada sense una manera clara de tornar-hi. |

**Primer cop d’ull mòbil.** A la captura de 375 × 812 es veuen data, hores, assistent, salts, Ara complet, pròxim compromís, una urgència completa i part de la segona. **És una millora clara respecte de ronda 4.** L’agenda no hi entra. Els controls de demostració consumeixen aproximadament 210 px: no els imputo al producte, però encara falta la captura sense aquests controls per acreditar el primer cop d’ull final.

La llista ràpida continua lluny en desplaçament lineal. El salt directe ho mitiga; no la converteix en contingut proper. No intentaria arreglar-ho fent el text més petit.

**Línia del temps.** «Ara» es localitza bé i els dos solapaments es poden interpretar. Les etiquetes de Gestoria i Cal Pons són una millora efectiva. El punt feble ja no és entendre aquest exemple: és saber si el tractament aguanta més densitat.

**Mode fosc i marca.** La marca funciona: DM Sans, pastís, vores de tinta, radis i ombra dura a l’acció principal. Els colors CSS mantenen les parelles de contrast documentades a ronda 4: aproximadament 12,9:1 sobre paper, 7,6:1 sobre rosa i 7,3:1 sobre verd. No hi ha base per suspendre globalment el contrast.

Sí que hi ha massa contorns competint i metadades petites. Reduiria marcs de metadades abans que mida tipogràfica. Les guies horàries poden guanyar presència sense adquirir el pes dels blocs.

**Teclat i lector de pantalla.** Bons fonaments: diàleg natiu amb nom, focus visible, controls contextualitzats, equip amb `<details>` i agenda accessible sense controls amagats dins. Això no acredita encara el recorregut complet de focus, Escape i reentrada als diàlegs.

**4. Abans d’escriure l’spec**

1. Resoldre **Tasques amb poc contingut** i **Clients estirat**; conservar la distribució general.
2. Comprovar Hores amb Atenció expandida i Equip plegat a escriptori.
3. Fer una captura mòbil sense controls de demostració i compactar l’avís de conflictes.
4. Fixar les regles d’etiquetes curtes, escala compartida d’equip i reentrada/focus dels diàlegs.

**No el congelaria encara en aquesta versió exacta.** Congelaria el llenguatge visual i l’organització principal. Falta una correcció acotada de distribució: el cas sense bloc mostra que encara s’optimitza la simetria de les targetes per damunt de l’espai útil. No cal una altra reinvenció ni més contingut; cal deixar de fabricar alçada.