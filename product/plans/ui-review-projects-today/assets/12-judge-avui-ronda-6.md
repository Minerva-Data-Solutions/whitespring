**Nota UI: 9/10.** El brutalisme suau està ben aplicat: jerarquia clara, superfícies planes, color amb funció i una adaptació mòbil deliberada.

**Nota UX: 8,9/10.** El recorregut del matí funciona i els problemes principals anteriors estan corregits; queda protegir el text que s’escriu durant una captura en curs i acabar de resoldre l’estat d’error.

He llegit el diff, els fitxers modificats i la revisió anterior sense seguiment. No he modificat res ni executat proves: considero els resultats que aportes com a proves executades per vosaltres. Aquesta revisió cobreix **Avui**, no les seccions de Projectes.

## Disseny global de la pàgina

La pantalla respon les preguntes correctes: **què requereix atenció, què puc començar, què tinc compromès i què espera una decisió meva**. No necessita una setena redistribució de targetes.

A `desk-today.png`, la recomanació domina i les dues columnes separen feina executable de decisions i bloquejos. El buit sota la columna dreta és acceptable: omplir-lo no milloraria el matí. La composició està definida a [today.vue:209](app/pages/today.vue:209).

A `mob-today.png`, la pàgina és llarga, però té accessos als blocs des dels indicadors i captura directa amb «Apunta». Els objectius plegats eviten afegir quatre files abans de la llista ràpida. No penalitzaria la longitud per si sola.

El sistema visual és coherent amb l’encàrrec: DM Sans, metadades de 13 px, radis de 8/14 px, contorns d’1,5 px i targetes sense ombra. El coral dels primaris entra dins l’excepció indicada. Referències: [main.css:20](app/assets/css/main.css:20), [main.css:85](app/assets/css/main.css:85) i [main.css:183](app/assets/css/main.css:183).

**No considero la barra inferior travessant la captura llarga un defecte demostrat.** És compatible amb la captura d’un element fix al viewport; el layout reserva espai inferior a [default.vue:151](app/layouts/default.vue:151). Tampoc dono per acreditat, només amb aquesta imatge, que mai tapi el focus.

## Estat de la llista anterior

Prenc com a referència les **cinc accions finals de la ronda 5**.

| Punt | Veredicte | Evidència |
|---|---|---|
| 1. Netejar filtres residuals en obrir bloquejades | **Resolt.** Es netegen cerca i projecte, i l’enllaç torna a imposar els filtres després de restaurar els recordats. | [tasks.vue:41](app/pages/tasks.vue:41), [useFilters.ts:28](app/composables/useFilters.ts:28), més les proves aportades. |
| 2. Impedir duplicats a la captura ràpida | **Resolt per al doble enviament.** Guarda síncrona i botó desactivat. Hi ha un problema adjacent amb l’edició durant l’espera, detallat més avall. | [QuickList.vue:41](app/components/QuickList.vue:41), [QuickList.vue:160](app/components/QuickList.vue:160). |
| 3. Mostrar l’error a la recomanació, sense repetir-lo | **Mal resolt parcialment.** Ja no afirma «Res pendent», però manté el mateix error i reintent al bloc inferior. | [today.vue:178](app/pages/today.vue:178) i [today.vue:235](app/pages/today.vue:235). |
| 4. Igualar els desplegables ràpids a 14 px | **Resolt.** Tots quatre porten `text-sm`. | [QuickList.vue:188](app/components/QuickList.vue:188), línies 196, 207 i 213. |
| 5. Tancar verificació i registre | **Pendent parcial.** Les proves comunicades són substancials; el document encara no recull aquestes rondes i manté comprovacions manuals pendents. | [verification.md:583](docs/verification.md:583), amb pendents a la línia 595. |

## 1. Capçalera

**Escriptori:** data, resum temporal i accions ben ordenats. Els sis indicadors tenen una funció concreta i no competeixen amb «Comença».

**Mòbil:** les dues columnes d’indicadors funcionen; les etiquetes curtes continuen sent comprensibles. «Apunta» resol l’accés a una entrada situada molt avall.

No hi ha cap canvi obligatori justificat per les captures. Implementació a [today.vue:141](app/pages/today.vue:141), amb indicadors de 36 px mínims a la línia 157 i salt amb focus a la línia 103.

## 2. Propera tasca suggerida

**Escriptori:** és el bloc més ben resolt. Títol dominant, projecte, horari i advertiment abans de l’acció.

**Mòbil:** el botó baixa sense comprimir el títol ni amagar el conflicte. La captura no necessita més informació aquí.

**Defecte fora de l’estat capturat:** quan falla el suggeriment sense tasca actual, ara apareixen dos errors de la mateixa petició: un a la targeta principal i un a «Altres tasques suggerides». No són dues incidències. És soroll i obliga a interpretar si els reintents fan coses diferents.

Evidència: [today.vue:182](app/pages/today.vue:182) i [today.vue:237](app/pages/today.vue:237). La correcció important —no confondre error amb absència de feina— sí que està feta.

## 3. Feina a prioritzar i venciments

**Escriptori:** els grups «Endarrerides» i «Avui» permeten escanejar sense llegir totes les metadades. Dates i accions queden separades del títol.

**Mòbil:** posar els controls en una segona línia costa altura, però conserva la lectura. No els tornaria a encabir al costat del títol.

Els enllaços de continuació conserven l’horitzó i ara prevalen sobre els filtres recordats. Referències: [today.vue:66](app/pages/today.vue:66), [today.vue:215](app/pages/today.vue:215) i [tasks.vue:13](app/pages/tasks.vue:13).

**Sense pendent nou.**

## 4. «Després» / altres tasques suggerides

**Aquest grup no apareix a les captures aportades.** La ronda anterior el descrivia com si fos visible; aquí no hi ha base per repetir aquella afirmació.

El codi exclou les tasques ja mostrades a la recomanació o als venciments i limita les alternatives a tres: [today.vue:74](app/pages/today.vue:74). És una contenció correcta.

Per a escriptori i mòbil, l’únic defecte acreditat és la duplicació de l’error anterior. No prescric canvis visuals d’un estat que no veiem.

## 5. Planificat per avui

**Escriptori:** es distingeixen bé interval, tasca i projecte. El conflicte explica els dos blocs i els minuts afectats.

**Mòbil:** l’avís ocupa diverses línies, però aporta informació útil. Les files continuen llegibles i «Revisa la planificació» ofereix una sortida concreta.

El salt transporta dia i identificadors dels dos blocs; no abandona la persona en un calendari genèric. Referències: [today.vue:84](app/pages/today.vue:84) i [today.vue:252](app/pages/today.vue:252).

**Bloc resolt.** No eliminaria l’avís repetit a cada fila: ajuda a identificar els blocs afectats.

## 6. Propers passos amb clients

**Escriptori:** context, venciment i acció estan ben separats.

**Mòbil:** el botó en una línia pròpia deixa aire al títol i a la data. «Completa…» comunica que s’obrirà un formulari; no és una etiqueta tallada.

La distribució està a [NextStepItem.vue:56](app/components/NextStepItem.vue:56). El retorn de focus després del canvi està previst a [today.vue:95](app/pages/today.vue:95).

**Sense canvi obligatori.**

## 7. Necessita una decisió

**Escriptori:** la columna lateral té sentit; les decisions no desplacen els compromisos del dia.

**Mòbil:** apareix després de l’agenda i dels passos amb clients, amb accés directe des de la capçalera. És defensable per a una pantalla orientada a començar a treballar.

Separar propostes i sol·licituds evita que quatre propostes ocultin una petició nova. Entrar al detall abans d’aprovar és adequat. Referència: [today.vue:290](app/pages/today.vue:290).

**Sense pendent nou.**

## 8. Tasques bloquejades

**Escriptori i mòbil:** la fila visible funciona. «Revisa» és clara i «Motiu no informat» no inventa una explicació.

La continuació ja neteja els filtres que podien falsejar el conjunt. A més, `involved=me` evita aplicar el responsable recordat: [tasks.vue:59](app/pages/tasks.vue:59).

Referència del bloc: [today.vue:320](app/pages/today.vue:320). **El defecte anterior està tancat.**

## 9. Els meus objectius

**Escriptori:** files compactes, períodes visibles i progrés explícit. No converteix cada objectiu en una targeta enorme.

**Mòbil:** plegat correcte, perquè «1 per tancar» continua visible i accionable.

La clau estable conserva la identitat dels controls en refrescar; els botons d’acció es desactiven mentre treballen. Referències: [GoalStrip.vue:26](app/components/GoalStrip.vue:26), [GoalStrip.vue:40](app/components/GoalStrip.vue:40) i [GoalCard.vue:40](app/components/GoalCard.vue:40).

**Sense pendent visual nou.**

## 10. Llista ràpida

**Escriptori:** bona separació entre captura, arrossegats que exigeixen revisió i entrades ordinàries.

**Mòbil:** els menús conserven espai per als títols. Els desplegables ja comparteixen mida de text i altura mínima. No cal tornar-los a redissenyar.

**Queda una pèrdua de text possible, deduïda del codi:** el camp continua editable mentre s’envia. Si envio «Revisar correus» i, abans que arribi la resposta, escric una altra entrada, l’èxit de la primera executa `title.value = ''` i esborra el text nou. Les opcions també es reinicialitzen.

Evidència: camp sense `readonly` a [QuickList.vue:159](app/components/QuickList.vue:159), neteja incondicional a [QuickList.vue:49](app/components/QuickList.vue:49). **El doble enviament està resolt; la protecció del formulari durant l’espera encara no.** No és visible a les captures estàtiques.

## Per arribar al 9/10 (UI) i al 9/10 (UX)

**La UI ja arriba al 9/10.** No hi ha una reforma visual pendent. Aquesta és la llista completa de canvis justificats per la revisió:

1. **[UX · impacte mitjà] Protegir l’esborrany durant l’enviament ràpid.** A [QuickList.vue:156](app/components/QuickList.vue:156), fer el títol de només lectura mentre `adding` sigui cert, bloquejar les opcions que es reinicialitzen i marcar el formulari amb `aria-busy`. Conservar el contingut en error. Verificar amb resposta retardada que no es pot introduir text que després desaparegui.

2. **[UX · impacte baix] Mostrar un únic error de suggeriments.** A [today.vue:235](app/pages/today.vue:235), presentar l’error inferior només quan no s’estigui mostrant a la targeta principal. Per exemple, reservar-lo al cas `nextError && nowTaskId`; mantenir el reintent principal quan no hi ha tasca actual. Verificar ambdós casos.

3. **[UX · impacte mitjà, verificació] Tancar l’evidència d’accessibilitat i el registre.** Actualitzar [verification.md](docs/verification.md:583) amb els resultats de les rondes 5 i 6 que has aportat, separant la fallada prèvia de calendari. Completar i registrar ampliació de text al 200 %, reflow a 320 CSS px i recorregut de focus amb les barres fixes. Axe en verd és evidència útil, però no substitueix aquestes comprovacions. **Són verificacions pendents, no infraccions demostrades.**

Amb aquests ajustos i la verificació tancada, no veig cap impediment justificat per donar també **9/10 en UX**.