# Judici del prototip · ronda 6

> Jutge: Codex (`gpt-6-astra`, només lectura) · 2026-12-04 · prompt: objectiu del propietari «busquem el 9: sense redundància, visibilitat i dinamisme màxims, moure blocs del calendari des del dia». Captures a escriptori i mòbil, incloent arrossegar un bloc i el diàleg «Mou».

**UI: 8,5/10. UX: 8/10. No és un 9, i no congelaria aquesta versió exacta.**

La ronda 6 arregla la distribució inferior i converteix l’agenda en una eina. Però incorpora interaccions que encara fallen en situacions normals: recuperar feina passada, moure a un altre dia i continuar amb teclat després d’editar. **Moure Cal Pons una hora funciona com a demostració; encara no acredita una replanificació fiable.**

He llegit el prototip, el mapa, les decisions i els judicis indicats. Les conclusions provenen del codi i les captures: **no he executat el navegador ni un lector de pantalla. No he modificat res.**

| | Avui actual | Ronda 3 | Ronda 4 | Ronda 5 | Ronda 6 |
|---|---:|---:|---:|---:|---:|---:|
| UI | 5 | 7,5 | 8 | 8,5 | **8,5** |
| UX | 4 | 7 | 7,5 | 8 | **8** |

Mantenir nota no significa que no hagi millorat: desapareixen problemes antics, però el nou abast interactiu introdueix obstacles equivalents.

**1. Què queda resolt de la ronda 5**

| Troballa | Ronda 6 |
|---|---|
| Tasques i Clients estirats pels veïns | **Resolt.** Les columnes flueixen amb alçada natural, també a les 14:45. |
| Hores amb alçada artificial | **Parcial.** El resum és compacte, però `margin-top:auto` continua separant-lo de «Després» per igualar Atenció. El buit ara és dins d’Ara. |
| Conflictes massa explicats al mòbil | **Resolt visualment.** Xip compacte, detall desplegable i senyals locals. |
| Escala física inconsistent a l’equip | **Resolt.** Barres d’amplada compartida, amb escala coherent als exemples. |
| Falta d’`aria-controls` a «Mostra més» | **Resolt.** Però el retorn de focus té un defecte nou. |
| Revisió que conserva el mode de rebuig | **Resolt al codi.** Es reinicien els controls en tancar; es conserva el text escrit. |
| Etiquetes curtes col·locades a mà | **Parcial.** Hi ha càlcul de separació, però sense límit lateral ni tractament robust de densitat. Cal Pons torna a ser «C…». |
| Primer cop d’ull mòbil acreditat sense controls de demo | **Pendent.** La captura continua incloent-los. |
| Coherència entre representacions | **Millora substancial.** Temporitzador, blocs, tasques i recompte comparteixen estat. La promesa «tota la pàgina» és excessiva: llista ràpida, equip, clients i objectius no comparteixen aquest mecanisme. |

**2. Compliment de decisions i objectiu**

La nova estructura **Ara | Atenció → Dia → columnes** funciona. Mantindria aquesta arquitectura, els colors, la tipografia i la separació entre planificat, registrat i ocupació externa.

Les discrepàncies que cal resoldre o documentar són aquestes:

- **Decisió 03, Atenció:** ja no inclou venciments. És coherent amb l’objectiu posterior d’evitar duplicacions, però el document confirmat encara diu el contrari. Cal actualitzar-lo.
- **Decisió 03, tasques «per estat»:** `todayTasks()` ordena per venciment i hora, i exclou bloquejades. Mostrar una etiqueta d’estat no equival a ordenar per estat. Cal fixar el criteri definitiu.
- **Decisió 03, admin = treballadora + equip:** l’admin perd el detall de setmana passada i rep una frase resumida. És una altra desviació, menor però no documentada.
- **Decisió 04, alternativa textual equivalent:** la setmana coneguda només verbalitza l’excés de divendres. El SVG és `aria-hidden`; les dades dels altres dies no tenen equivalent textual.
- **Decisió 05, arrossegament només a Planificació:** superada expressament per la petició posterior del propietari. **No és una infracció d’autorització**, però cal substituir aquesta regla abans de l’spec.
- **Objectiu «un altre dia»:** només hi ha «demà», sense data ni hora de destinació. Compliment parcial.
- **Objectiu «canvis d’última hora i després»:** un bloc passat pendent queda immobilitzat. És precisament un dels casos més habituals de replanificació.

El refresc del servidor, API, permisos i Unovis queden fora de la verificació d’aquest HTML. No els compto com a mancances del prototip. Un rellotge que avança tampoc equival a sincronització de dades en temps real.

**Redundància:** millora clara, però no absoluta. Briefing apareix a la safata i a Tasques; a les 14:45, a la safata i a Ara. Aquesta repetició pot ser útil com a accés contextual. En canvi, la mateixa tasca ocupa dues files consecutives a l’agenda mòbil —bloc i sessió— amb el títol complet repetit. Conservaria les dues magnituds, però les agruparia visualment.

**Visibilitat:** bona a escriptori; parcial al mòbil. Els salts ajuden, però no converteixen una columna llarga en una vista immediata del dia. No penalitzo l’espai dels controls de demostració; falta provar el resultat sense ells.

**3. Problemes prioritzats**

Totes les línies corresponen a l’HTML actual. **P0: cap de demostrat.**

| Prioritat · referència | Problema concret | Correcció |
|---|---|---|
| **P1 · [L568][568], [L800][800]** | **«Passa a demà» conserva només tasca i durada.** Perd l’inici, no mostra conflictes de destinació i no permet escollir cap altra data. La setmana suma hores, però no existeix un bloc demà amb interval definit. | Afegir data i hora de destinació, resum explícit i conflictes del dia escollit. Si només es trasllada feina sense hora, dir «Deixa pendent per demà». |
| **P1 · [L644][644], [L786][786]** | **Gestoria queda atrapada al passat.** A les 14:45 continua pendent amb bloc de les 13:00, però la llista no ofereix «Mou». El diàleg tampoc permet traslladar un bloc ja començat. Confón planificació passada amb treball executat. | Permetre reprogramar blocs pendents passats. Separar l’edició del pla de les sessions reals. Per al bloc actual, definir «mou el que queda» o una acció equivalent. |
| **P1 · [L710][710], [L566][566], [L845][845]** | **El focus no segueix l’acció visible.** `[data-bid]` troba primer el bloc del gràfic, ocult en Llista i mòbil. «Mostra més» intenta enfocar un node que `renderAtt()` acaba de substituir. El repintat de cada minut també elimina controls enfocats sense `data-bid`. | Restaurar focus per identitat i vista activa; buscar els nodes després de renderitzar. Preservar desplegables oberts i focus durant actualitzacions del rellotge. |
| **P1 · [L514][514], [L584][584]** | **Ara ignora l’ocupació externa actual.** Sense temporitzador ni bloc, pot suggerir començar feina durant una reunió. «Tens X minuts fins al bloc següent» ignora un compromís extern anterior. | Incloure ocupació actual i pròxim compromís de qualsevol tipus en la decisió d’Ara. No presentar distància fins al següent bloc com a temps disponible. |
| **P1 · [L607][607]** | **El tercer bloc simultani es pinta damunt del segon.** `Math.min(r, 1)` limita la representació a dues files encara que hi hagi més solapaments. L’usuari pot crear aquest cas arrossegant. | Carrils dinàmics o agrupació explícita amb recompte i accés als blocs. Cap bloc ocult sota un altre. |
| **P1 · [L736][736], [L805][805], [L564][564]** | **Punter i diàleg tenen límits diferents.** Arrossegant no pots superar les 19:00; el diàleg ho avisa però desa igualment. El gràfic continua fixat a 8–19. | Una mateixa validació per a tots els camins. Preferiblement ampliar la franja visible segons les dades; si hi ha un límit, aplicar-lo coherentment. |
| **P1 · [L698][698], [L700][700], [L702][702]** | **La setmana retalla els noms dels dies i no té alternativa completa.** El text cau a `y=120` després de la translació, fora del `viewBox` de 116. Es veu a les captures. La nota només explica divendres, encara que dijous canviï. | Corregir marge inferior i escala; generar una alternativa textual de tots els dies i totes les sobrecàrregues des de les mateixes dades. |
| **P2 · [L724][724], [L738][738]** | **L’arrossegament dona poc retorn abans de deixar anar.** Es mou el rectangle, però els conflictes continuen representant la posició anterior. L’hora nova només va a `title`. No hi ha gestió de `pointercancel` ni cancel·lació amb Escape. | Mostrar interval i conflictes provisionals durant el gest; cancel·lar restaurant l’estat anterior. Fer visible que clicar obre opcions. |
| **P2 · [L106][106], [L618][618]** | **L’agafador és de 9 px i desapareix als blocs curts.** El diàleg resol l’alternativa, però no es descobreix a simple vista. Les dreceres només s’expliquen al nom accessible. | Ampliar l’àrea útil de l’agafador i mostrar ajuda en focus/selecció: «Mou · Durada · Opcions». Conservar «Mou» al mòbil; no cal forçar arrossegament tàctil. |
| **P2 · [L549][549], [L556][556], [L865][865]** | **Desfer és poc recuperable al mòbil.** El botó desapareix als nou segons; després només queda la drecera de teclat. Desfer una vegada amaga el botó encara que quedin accions a la pila. | Accés persistent mentre hi hagi canvis reversibles; no amagar-lo mentre té focus. Informar quina acció es desfarà. |
| **P2 · [L628][628], [L679][679]** | **Algunes accions encara són façanes.** «Resol a Planificació» és `href="#"`; quatre avisos inicials no tenen acció connectada. Bloquejar crea un avís «Obre» igualment inert. | Demostrar almenys el recorregut de recuperació de bloqueig i la resolució local de conflictes. Marcar clarament les navegacions que només són representatives. |
| **P2 · [L72][72], [L613][613]** | **Persistència de defectes visuals menors:** buit artificial dins d’Ara, noms escapçats i etiquetes externes que poden sortir pel costat dret. | Desacoblar el resum d’hores de l’alçada d’Atenció; donar detall del bloc en focus/clic i limitar les etiquetes al contenidor. |

Per a lector de pantalla hi ha bons fonaments: diàleg natiu, noms contextuals, previsualització anunciada i agenda textual. Però **tenir ARIA no compensa perdre el focus**. Tampoc donaria per acreditades les fletxes amb lector de pantalla sense una prova real; Retorn → diàleg ha de ser el camí fiable.

Hi ha també una etiqueta que encara necessita precisió: `ahead()` uneix intervals solapats. Per això moure Cal Pons fa passar «3 h 25» a «3 h 55» sense afegir feina. El càlcul és coherent amb **ocupació del rellotge**, però «blocs des d’ara» no ho explica prou. Diria «franja ocupada pels blocs pendents, sense comptar solapaments».

**4. Què falta exactament per al 9 i abans de l’spec**

1. **Tancar el recorregut de replanificació:** passat pendent, bloc actual, qualsevol data i destinació amb hora i conflictes.
2. **Fer fiables focus, cancel·lació i desfer**, especialment en Llista i mòbil.
3. **Corregir Ara durant ocupació externa** i unificar els límits dels diferents controls.
4. **Fer resistents els gràfics:** tres solapaments, blocs curts, hores fora de franja i setmana llegible amb alternativa completa.
5. **Actualitzar les decisions 03–05** i validar una captura mòbil sense controls de demostració.

**No el congelaria encara com a base definitiva de l’spec. Sí congelaria el llenguatge visual i la distribució principal.** Ja no necessita una altra composició: necessita que moure feina sigui tan fiable com sembla a la captura.

[72]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:72
[106]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:106
[514]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:514
[549]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:549
[556]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:556
[564]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:564
[566]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:566
[568]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:568
[584]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:584
[607]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:607
[613]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:613
[618]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:618
[628]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:628
[644]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:644
[679]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:679
[698]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:698
[700]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:700
[702]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:702
[710]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:710
[724]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:724
[736]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:736
[738]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:738
[786]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:786
[800]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:800
[805]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:805
[845]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:845
[865]: /Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:865