**Nota UI: 6,5/10.** Hi ha identitat, coherència tipogràfica i una paleta tranquil·la. Però massa contenidors tenen el mateix pes, el mòbil acumula controls abans del contingut i alguns detalls contradiuen directament el sistema visual.

**Nota UX: 5,5/10.** Les funcions hi són, però trobar-les, interpretar-les i passar del problema a l’acció costa massa. La navegació mòbil i la presentació econòmica són els punts més febles.

Revisió de les 26 captures i del codi, sense modificacions. No penalitzo les dades de proves ni el format de dates. Tampoc certifico WCAG amb captures: distingeixo els defectes observables dels aspectes que necessiten prova interactiva.

## Disseny global de la pàgina

**L’estil està més ben resolt que l’arquitectura de la informació.** Pedra, grafit, DM Sans, radis i contorns són coherents. El problema no és que falti decoració: és que una caixa per afegir tasques, un resum, una configuració i una informació crítica reben pràcticament el mateix tractament. El CSS aplica contorn a totes les `.card`; correspon als components decidir quines agrupacions mereixen una targeta, i ara gairebé totes en tenen. [main.css:183](app/assets/css/main.css:183)

**Onze pestanyes planes són una classificació de funcionalitats, no una navegació pensada per treballar.** «Llista» i «Tauler» són dues representacions del mateix recurs; «Edita» és una acció barrejada amb destinacions; tota la relació amb el client queda escampada. En escriptori encara cap. En mòbil, Economia, Hores, Edita o Automatitzacions poden estar obertes sense que se’n vegi la pestanya activa —captures 14, 18, 19 i 22. El codi implementa desplaçament horitzontal amb degradat, però no assegura la visibilitat de la selecció inicial. [projects/[id].vue:228](app/pages/projects/[id].vue:228), [main.css:251](app/assets/css/main.css:251)

**La capçalera mòbil consumeix massa espai abans de començar a treballar.** A Llista, la primera tasca arriba després de mig miler de píxels; al Tauler, després de més controls encara. Nom, metadades, resum, pestanyes i formulari de creació competeixen amb el contingut. [projects/[id].vue:192](app/pages/projects/[id].vue:192), [projects/[id].vue:237](app/pages/projects/[id].vue:237)

**La barra superior mòbil està mal negociada.** «Cap t…» és informació mutilada i «Reprèn» queda encaixonat contra les icones. El límit `60vw` del botó no té en compte els altres tres controls. Captures 14–26. [TimerBar.vue:45](app/components/TimerBar.vue:45), [default.vue:129](app/layouts/default.vue:129)

**No atribueixo a la barra inferior un error que les captures llargues no demostren.** Que aparegui travessant el document complet és compatible amb una captura de navegació fixa. El codi sí que reserva espai inferior. Cal provar l’ocultació del focus interactuant; no afirmar-la a partir d’aquestes imatges. [default.vue:136](app/layouts/default.vue:136), [default.vue:189](app/layouts/default.vue:189)

**Accessibilitat amb feina feta, però incompleta.** Hi ha focus global, estats textuals i navegació de pestanyes amb teclat. Tanmateix, les pestanyes del projecte no tenen `aria-controls` ni panells associats, a diferència de les de l’índex. [main.css:143](app/assets/css/main.css:143), [projects/[id].vue:229](app/pages/projects/[id].vue:229)

El coral dels botons primaris és admissible segons el context indicat. **El coral de «Publicada» no és una acció ni una incidència**: reutilitzar `badge-primary` per a aquest estat confon funcions del color. A més, el primari és configurable; no afirmo que el CSS tingui el color equivocat. [main.css:92](app/assets/css/main.css:92), [ProjectUpdates.vue:29](app/components/ProjectUpdates.vue:29)

## Llista de projectes

*Captures 12 i 25.*

- **Escriptori:** és un directori net, però pobre per decidir on intervenir. Mostra pressupost d’hores sense consum, bloquejos ni responsable. Cal entrar al projecte per saber si necessita atenció. La taula dedica les columnes a identitat i classificació. [index.vue:134](app/pages/projects/index.vue:134)
- **Mòbil:** desapareixen àrea i pressupost, sense representació alternativa. Queden nom, client, estat i ocasionalment venciment: una reducció massa agressiva per a una eina operativa. [index.vue:139](app/pages/projects/index.vue:139)
- **Error concret:** «Actiu / En espera» també filtra `draft`. El control no descriu el conjunt que retorna. [index.vue:125](app/pages/projects/index.vue:125)

## Plantilles

*Captures 13 i 26.*

- **Escriptori i mòbil:** la targeta explica bé què conté, però no ofereix «Crea un projecte amb aquesta plantilla». El nom porta a l’editor: per utilitzar una plantilla cal passar per una pantalla de configuració. [TemplateList.vue:48](app/components/TemplateList.vue:48)
- **Jerarquia equivocada:** a Plantilles continua dominant «Nou projecte» i continua apareixent l’exportació de projectes; «Nova plantilla» queda com a acció secundària més avall. [index.vue:62](app/pages/projects/index.vue:62), [TemplateList.vue:29](app/components/TemplateList.vue:29)

He consultat també l’editor de plantilles, però no en puntuo l’aparença perquè no hi ha captura. La seva barra de desament amb indicador de canvis és un patró aprofitable per a Edita. [templates/[id].vue:326](app/pages/projects/templates/[id].vue:326)

## Llista de tasques

*Captures 10 i 23.*

- **Escriptori:** la tasca vençuda no rep el senyal que sí que té al Tauler. Aquí el venciment és un camp de data; allà apareix «Ahir» amb avís. La urgència depèn de la vista escollida. [TaskFields.vue:28](app/components/TaskFields.vue:28)
- **Mòbil:** reservar 56 px al temporitzador i 144 px a l’estat deixa el títol en una columna massa estreta. Els títols s’allarguen verticalment mentre el desplegable d’estat conserva molt espai. «Sense responsable» també queda enganxat a la fletxa. [projects/[id].vue:270](app/pages/projects/[id].vue:270), [projects/[id].vue:284](app/pages/projects/[id].vue:284)
- **Ambdues:** no hi ha cerca ni filtres de responsable/estat en aquesta vista; «Mostra també les fetes…» queda després de tota la llista. La creació és immediata, però trobar treball existent no ho és. [projects/[id].vue:235](app/pages/projects/[id].vue:235), [projects/[id].vue:299](app/pages/projects/[id].vue:299)

## Tauler

*Captures 2 i 15.*

- **Escriptori:** les columnes buides s’estiren fins a l’alçada de la més llarga. El resultat és una gran superfície de caixes buides i desplaçament horitzontal. [TaskBoard.vue:119](app/components/TaskBoard.vue:119)
- **El minimapa incompleix el mínim tipogràfic:** `0.65rem`, aproximadament 10,4 px amb arrel de 16 px. Es veu diminut, amb etiquetes truncades i una capa translúcida sobre el treball. No és densitat útil. [BoardMinimap.vue:72](app/components/BoardMinimap.vue:72), [BoardMinimap.vue:80](app/components/BoardMinimap.vue:80)
- **Mòbil:** set selectors en tres files, després del formulari, retarden encara més la primera targeta. [TaskBoard.vue:109](app/components/TaskBoard.vue:109)
- **A favor:** «Mou…», retorn del focus i anunci del moviment existeixen. No és un tauler dependent del ratolí. Però «Mou…» usa `btn-xs`, per sota dels 36 px previstos pel sistema. [TaskBoard.vue:38](app/components/TaskBoard.vue:38), [TaskBoard.vue:153](app/components/TaskBoard.vue:153)

## Fites

*Captures 7 i 20.*

- **Escriptori i mòbil:** es poden crear, completar, compartir i esborrar fites, però no editar-ne títol o data des d’aquesta llista. Un error de tecleig no té una correcció evident. [projects/[id].vue:307](app/pages/projects/[id].vue:307)
- **Mòbil:** «Al portal» i la paperera formen una segona línia sense jerarquia clara. Publicació externa i eliminació mereixen més separació que dos controls consecutius. No afirmo que es publiqui sense autorització; critico com es presenta l’acció. [projects/[id].vue:311](app/pages/projects/[id].vue:311)

## Actualitzacions

*Captures 11 i 24.*

- **Defecte directe:** s’ofereix Markdown i es mostra `**l’estructura**` literalment. El contingut publicat sembla inacabat perquè es pinta amb interpolació de text. [ProjectUpdates.vue:47](app/components/ProjectUpdates.vue:47)
- **Escriptori:** una actualització de poques línies ocupa una targeta tan alta com el formulari lateral per l’estirament de la graella. És buit dins d’una caixa, no espai que ajudi a llegir. [ProjectUpdates.vue:33](app/components/ProjectUpdates.vue:33)
- **Mòbil:** el formulari queda després de totes les actualitzacions. A mesura que creixi l’històric, crear-ne una serà més difícil. [ProjectUpdates.vue:56](app/components/ProjectUpdates.vue:56)

## Lliurables

*Captures 4 i 17.*

- **Escriptori:** cada lliurable exposa permanentment el formulari de pujada. El formulari de creació també ocupa una targeta de tota l’amplada amb camps estrets. La pantalla sembla més dedicada a administrar formularis que a revisar entregues. [ProjectDeliverables.vue:92](app/components/ProjectDeliverables.vue:92), [ProjectDeliverables.vue:100](app/components/ProjectDeliverables.vue:100)
- **Mòbil:** la nota queda truncada a «Primera …» i no té expansió. És informació del lliurament, no una etiqueta prescindible. [ProjectDeliverables.vue:73](app/components/ProjectDeliverables.vue:73)
- **Ambdues:** versió, publicació, resposta, fitxer, mida, nota, autoria i retirada comparteixen un únic `flex-wrap`. Quan no caben, es redistribueixen sense conservar una estructura de lectura clara. [ProjectDeliverables.vue:65](app/components/ProjectDeliverables.vue:65)

## Sol·licituds

*Captures 8 i 21.*

- **Escriptori:** és de les vistes més netes. No necessita targetes addicionals ni un resum ornamental.
- **Mòbil:** autor i darrera activitat no es veuen perquè continuen a la dreta d’una taula amb desplaçament horitzontal. No hi ha una adaptació que mantingui aquestes dades al costat de la sol·licitud. [RequestList.vue:52](app/components/RequestList.vue:52)
- El mínim de 192 px del títol afavoreix aquesta situació. És una taula d’escriptori encaixada en un mòbil. [RequestList.vue:59](app/components/RequestList.vue:59)

## Documents del client

*Captures 3 i 16.*

- **Escriptori:** «Marca com a revisat» és primari a cada fila; acaba competint més que el document que cal revisar. [ClientDocuments.vue:52](app/components/ClientDocuments.vue:52)
- **Mòbil:** explicació, dues insígnies, metadades, selector i dues accions produeixen molta alçada per document. L’associació a tasques podria ser una acció desplegable. [ClientDocuments.vue:31](app/components/ClientDocuments.vue:31), [ClientDocuments.vue:46](app/components/ClientDocuments.vue:46)
- **Problema funcional de comunicació:** l’explicació de «No analitzat» només és un `title` sobre un `span`. No ofereix una consulta fiable amb tacte o teclat. [ClientDocuments.vue:38](app/components/ClientDocuments.vue:38)

## Hores

*Captures 9 i 22.*

- **Escriptori:** repeteix les hores i el pressupost que ja són a la capçalera, però no permet inspeccionar les sessions des d’aquesta vista; ofereix exportació. [projects/[id].vue:331](app/pages/projects/[id].vue:331)
- **Semàntica feble:** «Desviació −38 h» amb estimació pendent absent pot semblar una previsió favorable. És una comparació del consum actual amb el pressupost, no una desviació prevista al tancament. Cal dir-ho al costat de la xifra. [projects/[id].vue:342](app/pages/projects/[id].vue:342)
- **Mòbil:** la graella `auto 1fr` deixa les etiquetes llargues governar l’amplada i estreny les respostes; «Sense estimació…» es fragmenta. [projects/[id].vue:340](app/pages/projects/[id].vue:340)

## Economia

*Captures 6 i 19.*

**És el problema de confiança més greu.**

- **Ambdues:** l’avís diu que falten costos, però les xifres dominants són «0,00 €» i «Marge estimat 4.000,00 €». La precisió visual promet més certesa que les dades. El càlcul parcial està qualificat, però la qualificació perd davant dels números. [FinanceSummary.vue:23](app/components/FinanceSummary.vue:23), [FinanceSummary.vue:38](app/components/FinanceSummary.vue:38)
- **Mòbil:** l’apilament separa encara més l’avís del marge.
- «Tarifa efectiva 2.000 €/h» necessita explicar el denominador i el caràcter provisional: amb un import acordat i poques hores consumides és fàcil llegir-la com una tarifa comercial. [FinanceSummary.vue:53](app/components/FinanceSummary.vue:53)
- L’avís diagnostica, però no dona un camí directe a revisar les sessions o configurar la tarifa absent. [FinanceSummary.vue:25](app/components/FinanceSummary.vue:25)

## Automatitzacions

*Captures 1 i 14.*

- **Ambdues:** el resum mostra l’esdeveniment i els tipus d’acció, però no les condicions. «Tasca bloquejada» depèn del nom escrit per algú; el resum real diu només «Una tasca canvia d’estat». No permet verificar què dispara la regla. [AutomationRules.vue:52](app/components/AutomationRules.vue:52), [AutomationRules.vue:77](app/components/AutomationRules.vue:77)
- **Jerarquia contradictòria:** després de deu errors, el botó destacat és «Activa», mentre «Registre» queda com a acció discreta. La pròpia advertència recomana el recorregut contrari. [AutomationRules.vue:78](app/components/AutomationRules.vue:78), [AutomationRules.vue:85](app/components/AutomationRules.vue:85)
- **Mòbil:** el text introductori ocupa massa espai abans de les regles. Cinc accions repetides per regla amplifiquen el problema. [AutomationRules.vue:63](app/components/AutomationRules.vue:63)

## Edita

*Captures 5 i 18.*

- **Escriptori:** una graella de dues columnes col·loca una targeta breu d’Àrea al costat d’un formulari llarg i deixa un forat enorme sota seu. Les files agrupen elements per ordre de DOM, no per relació funcional. [projects/[id].vue:371](app/pages/projects/[id].vue:371)
- **Mòbil:** es converteix en una successió molt llarga de dades generals, àrea, plantilla, pressupost, contracte, costos, participants, enllaços i portal. El portal queda al final d’un recorregut que no hi té relació directa. [projects/[id].vue:401](app/pages/projects/[id].vue:401)
- **Ambdues:** «Desa» només desa el primer formulari, mentre altres targetes tenen desaments independents. És implementable, però els àmbits s’han d’explicitar. [projects/[id].vue:398](app/pages/projects/[id].vue:398)
- Costos directes depèn de placeholders, i «Corregeix el pressupost inicial» apareix com un formulari permanent al costat de «Revisa el pressupost». S’exposen massa operacions excepcionals d’entrada. [DirectCosts.vue:50](app/components/DirectCosts.vue:50), [BudgetCard.vue:87](app/components/BudgetCard.vue:87)

## Per arribar al 9/10 (UI) i al 9/10 (UX)

Les ubicacions són les citades a cada vista. Aquest és l’ordre d’execució:

1. **[UX · alt] Corregir Economia.** A `FinanceSummary`, quan `!complete`, mostrar «Cost incomplet» i «Marge no determinat» com a resultats principals; conservar cost conegut i diferència parcial en detall secundari explícit. Afegir accés a les sessions sense valorar i a la configuració pertinent segons permisos.

2. **[UX · alt] Reorganitzar la navegació del projecte.** A `[id].vue`, agrupar Llista/Tauler sota Tasques; Actualitzacions/Lliurables/Sol·licituds/Documents sota Client; Hores/Economia sota Seguiment. Mantenir Fites, Automatitzacions i Configuració identificables. En mòbil, un selector de secció amb el valor actiu sempre visible.

3. **[UX · alt] Completar el comportament de navegació.** Sincronitzar selecció i URL, restaurar-la amb enrere/endavant, donar `id`, `aria-controls` i `tabpanel` als elements corresponents. Si es mantenen tires horitzontals, portar la selecció inicial i els canvis a la zona visible.

4. **[UI · alt] Compactar la capçalera mòbil.** Resumir hores i tasques en dues línies, amb detall expandible; reduir les separacions entre metadades, resum i navegació. La primera tasca ha de ser visible abans de la barra inferior sense desplegar controls secundaris.

5. **[UI · alt] Reparar `TimerBar`.** En mòbil, eliminar el text inactiu truncat i limitar «Reprèn» a l’espai restant real amb `minmax(0,1fr)` o flex amb fills reductibles. Reservar amplada estable per a cerca, assistent i notificacions.

6. **[UI · alt] Redissenyar les files mòbils de tasques.** Títol a tota l’amplada útil; estat, responsable i venciment en una segona zona; temporitzador com a acció lateral compacta. Eliminar la columna fixa de 144 px per a l’estat.

7. **[UX · alt] Fer operativa la llista de tasques.** Afegir cerca i filtres de responsable/estat, moure «Mostra les fetes…» al costat dels filtres i mostrar el mateix avís de venciment que al Tauler, mantenint l’edició de data accessible.

8. **[UI · alt] Simplificar el Tauler.** Substituir el minimapa per navegació de columnes llegible de ≥12 px, fora de les targetes. Evitar l’estirament de columnes buides amb `items-start` o un contenidor de tauler d’alçada definida. En mòbil, selector d’estat amb comptador i accés directe a l’anterior/següent.

9. **[UI · mitjà] Respectar els controls de 36 px.** Passar «Mou…» i les accions equivalents a la mida prevista. No confondre el mínim del sistema visual amb una afirmació automàtica d’incompliment WCAG.

10. **[UX · alt] Mostrar les condicions de les automatitzacions.** A `AutomationRules`, separar «Quan», «Si» i «Accions»; incloure l’estat concret i el destinatari quan correspongui. Per a regles pausades, destacar «Revisa l’error» i deixar reactivar com a pas posterior.

11. **[UX · alt] Renderitzar les actualitzacions correctament.** Utilitzar el renderitzador segur de Markdown existent i oferir previsualització abans de publicar. No introduir HTML cru.

12. **[UI · mitjà] Reordenar Actualitzacions.** Posar `items-start` a la graella; afegir «Nova actualització» abans de l’històric i obrir el formulari a demanda, especialment en mòbil.

13. **[UX · alt] Dividir Edita per àmbits.** Dades generals i equip a Configuració; pressupost/contracte/costos a Seguiment; portal a Client. Fer explícit què desa cada formulari i indicar canvis pendents abans de sortir.

14. **[UI · mitjà] Reestructurar els formularis d’Edita.** Evitar files de graella amb alçades dispars; afegir etiquetes persistents a costos i enllaços. Mostrar la correcció del pressupost només després d’una acció explícita, amb l’explicació de quan correspon.

15. **[UX · alt] Aclarir Hores.** Canviar «Desviació» per «Consum respecte del pressupost» quan només compara consum actual; reservar «Desviació prevista» per a una previsió calculable. Afegir accés a les sessions filtrades del projecte i a l’edició de l’estimació pendent.

16. **[UI · mitjà] Simplificar Hores en mòbil.** Substituir les tres grans cel·les apilades per files compactes; posar etiqueta i valor en blocs que no competeixin per amplada. No repetir tot el resum superior.

17. **[UX · mitjà] Explicar la tarifa efectiva.** Mostrar al costat «Import acordat / hores tancades fins ara», amb indicació provisional mentre el projecte continua obert.

18. **[UX · alt] Adaptar Sol·licituds a mòbil.** Cada element ha de mostrar títol, estat, tipus, autor i darrera activitat dins l’amplada disponible. La consulta habitual no ha de requerir desplaçament horitzontal.

19. **[UI · mitjà] Estructurar les versions dels lliurables.** Primera línia: versió i estats; segona: fitxer i metadades; nota completa a sota; accions en una zona pròpia. Eliminar `truncate` de la nota o afegir «Mostra’n més».

20. **[UX · mitjà] Amagar formularis de lliurables fins que calguin.** Botons «Nou lliurable» i «Puja una versió» obren formularis identificats, amb etiquetes visibles. El contingut existent ha de dominar la pantalla.

21. **[UX · mitjà] Afinar Documents del client.** Fer consultable «No analitzat» amb un botó d’ajuda accessible; passar l’enllaç a tasca a una acció desplegable; mantenir la revisió disponible sense convertir cada fila en un nou primari.

22. **[UX · mitjà] Completar Fites.** Afegir edició de nom/data; distingir «Visible al portal» com a estat i «Comparteix/Retira del portal» com a acció. Separar l’eliminació de les accions habituals.

23. **[UX · alt] Convertir Projectes en una vista de seguiment.** Afegir responsable i un resum compacte de consum/bloquejos, calculat pel servei i exposat per API. En mòbil, conservar-lo sota el nom. Corregir immediatament l’etiqueta del filtre que inclou esborranys.

24. **[UX · mitjà] Fer utilitzables les plantilles des de la llista.** Afegir «Crea projecte» a cada plantilla, aprofitant `?template=<id>`; reservar el nom o «Edita» per a l’editor. Fer contextuals les accions de capçalera.

25. **[UI · mitjà] Normalitzar la jerarquia visual.** Retirar `badge-primary` de «Publicada»; reservar el primari per a l’acció principal de cada context. Unificar títols de secció i paddings; treure la caixa exterior de les barres d’eines que no necessiten una superfície pròpia.

26. **[UX · alt] Verificar els recorreguts resultants.** Provar teclat, focus sota les barres fixes, selecció de pestanya restaurada, zoom/reflow, ajuda de documents amb tacte i moviment de tasques sense arrossegar. Mesurar contrast sobre els colors efectius de marca. Les captures soles no tanquen aquests criteris.