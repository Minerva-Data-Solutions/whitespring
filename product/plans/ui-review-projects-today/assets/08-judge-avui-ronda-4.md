**Nota UI: 8,8/10.** El brutalisme suau ja és coherent i la composició mòbil està ben resolta; queden controls secundaris amb un tractament inconsistent.

**Nota UX: 8,4/10.** Ja ajuda a començar el dia, però alguns recorreguts encara acaben en llistes massa generals, un conflicte sense seleccionar o resultats que no es poden consultar sencers.

**Encara no arriba al 9/10.** He revisat les dues captures, el codi, el diff i els fitxers nous pertinents. No he modificat res ni he repetit les proves. Accepto els resultats executats que aportes: no torno a considerar pendent tota la verificació perquè el document encara estigui desactualitzat.

## Disseny global de la pàgina

**Ara sembla una eina de treball ben dissenyada. El problema pendent és acabar els recorreguts que promet.**

A **escriptori**, la recomanació destaca, venciments i agenda formen una columna operativa, i decisions i bloquejos tenen un espai propi. Hi ha força buit sota la columna dreta, però no cal omplir-lo amb més informació: aquesta pantalla ja conté prou coses. La graella està definida a `app/pages/today.vue:200`.

A **mòbil**, els sis indicadors caben en tres files; el títol de la tasca suggerida respira; l’agenda precedeix els passos amb clients i les decisions. Objectius plegats i llista ràpida al final són decisions defensables, ara que existeix «Apunta».

La base visual compleix: DM Sans, metadades de 13 px, contorns d’1,5 px, radis de 8/14 px i targetes planes. Ho sustenten [main.css:85](app/assets/css/main.css:85) i `main.css:183`. El coral dels botons primaris capturats entra dins l’excepció que has fixat; no el penalitzo.

**No cal una altra redistribució general.** Cal evitar que «revisa això» vulgui dir «ves a una altra pantalla i torna-ho a buscar».

No considero la barra inferior situada a mitja captura llarga un defecte demostrat: és compatible amb una captura completa d’un element fix al viewport. El layout reserva espai inferior a `app/layouts/default.vue:136`.

## Estat dels 12 punts de la ronda anterior

Prenc com a referència la **llista final de 12 accions** del document indicat, no la taula retrospectiva de 15 punts que també conté.

| # | Acció anterior | Estat en aquesta ronda |
|---|---|---|
| 1 | Recomptes reals | **Resolt.** Tasques, passos i bloquejades tenen consultes de recompte independents de les mostres. `server/services/today.ts:43–56`. |
| 2 | Garantir els grups de venciments | **Resolt.** Mostres separades per horitzó i grups basats en totals. `today.ts:40–42`; `today.vue:56–63`. La prova nova comprova que les endarrerides no expulsen la tasca d’avui. |
| 3 | Conservar filtres als accessos | **Mal resolt.** Propostes i sol·licituds, sí. Venciments només transmet `mine=1`: es perd l’horitzó temporal. `today.vue:66,224,296,306`. |
| 4 | Focus després dels passos | **Resolt per al problema principal.** Després de refrescar, enfoca el pas existent, el primer disponible o el títol. `today.vue:88–93`. |
| 5 | Conservar l’edició ràpida en error | **Resolt en el cas ordinari.** El formulari només tanca amb èxit i impedeix reenviar mentre desa. `QuickItem.vue:40–46`; `QuickList.vue:83–93`. |
| 6 | Indicadors mòbils en tres files | **Resolt.** Visible a `mob-today.png`; graella de dues columnes a `today.vue:149`. |
| 7 | Captura ràpida des de dalt | **Resolt.** «Apunta» desplaça i enfoca l’entrada. `today.vue:95–99,137`. |
| 8 | Obrir el conflicte concret | **Pendent.** L’enllaç encara només passa vista i data. `today.vue:101`. |
| 9 | Capçalera mòbil d’objectius | **Resolt.** Títol a la primera fila, «1 per tancar» i «Tots» junts a la segona. `GoalStrip.vue:26–35`. |
| 10 | Superfícies accionables coherents | **Mal resolt.** Projecte i conflicte de la recomanació ja tenen 36 px; els desplegables de la llista ràpida continuen sense aplicar aquest patró. |
| 11 | Explicar el percentatge del bloc | **Resolt al codi.** Ara diu «% del bloc transcorregut». `today.vue:191`; `i18n/locales/ca.json:180`. Aquest estat no apareix a les captures actuals. |
| 12 | Acreditar recorreguts | **Mal resolt, amb avenç substancial.** Les suites i axe que aportes estan executats. Falta deixar-ne constància actualitzada i acreditar els casos específics encara oberts; el volum de proves no demostra tots aquests recorreguts. |

## 1. Capçalera i navegació

**Escriptori:** data clara, accions identificables i resum compacte. No necessita més jerarquia.

**Mòbil:** la correcció dels indicadors està acabada. «Reprèn» conserva el verb i només trunca el títol; no és un problema que el títol complet no càpiga a la barra.

El defecte pendent és de **precisió del resum**: «2 h 00 min ocupades» correspon a la unió dels blocs planificats, segons `server/services/today.ts:83–89`. Llegit a primera hora, «ocupades» pot semblar disponibilitat global, tot i que aquest càlcul només utilitza blocs.

Canvi petit i útil: **«2 h sense comptar solapaments»**. La cadena es tria a `app/pages/today.vue:124–129`.

## 2. Propera tasca suggerida

**Escriptori i mòbil:** és el bloc més ben resolt. Títol dominant, projecte, motiu «Vençuda» i «Comença» sense dubtes. No necessita més text ni més accions.

La repetició d’«Enviar l’acta revisada» a venciments és acceptable: una aparició recomana què fer i l’altra explica què venç. No eliminaria context per perseguir una falsa absència de duplicats.

Projecte i accés al conflicte ja tenen àrees de 36 px a [today.vue:175](app/pages/today.vue:175). El percentatge temporal també està aclarit al codi. **Sense correcció visual obligatòria en l’estat capturat.**

## 3. Feina amb venciment

**Escriptori:** densitat bona i accions previsibles.

**Mòbil:** separar identificació i controls en dues files és encertat. No retallaria aquesta altura a costa del títol.

El problema continua quan hi ha més resultats: cada grup mostra fins a 20 tasques, però el seu enllaç addicional obre **totes les meves tasques obertes**, incloses les d’altres dates o sense venciment. La nova redacció és més honesta, però el recorregut continua incomplet.

Evidència: `today.vue:66,224`; [tasks.vue:14](app/pages/tasks.vue:14) restableix responsable i estats, però la consulta de la línia 34 no aplica dates.

## 4. Planificat per avui

**Escriptori i mòbil:** l’avís és concret: identifica la tasca, els dos intervals i els 30 minuts. Les files reforcen el conflicte amb text i icona. Aquí la redundància és funcional.

**El botó de sortida encara fa mitja feina.** «Revisa la planificació» obre el dia, però no selecciona els blocs ni situa el calendari al conflicte. La persona ha de tornar a localitzar les 13.00 i les 14.00.

Evidència: `today.vue:101,248`; `app/pages/planning.vue:67` consumeix la data i la línia 98 desplaça a l’inici de jornada, no a l’incident.

## 5. «Després» / altres tasques suggerides

Ara **sí que apareix** a les dues captures: «Incidències del mes».

La fila funciona a escriptori i mòbil, però està dins una targeta titulada **«Feina amb venciment»**, encara que aquest suggeriment no mostri cap venciment. És una classificació confusa: l’encapçalament de la targeta promet una propietat que no comparteixen totes les files.

No cal crear una altra targeta. Canviaria el títol general per **«Feina a prioritzar»** i conservaria els subgrups «Endarrerides», «Avui», «Properes» i «Altres tasques suggerides». El contingut afectat és a `today.vue:204,226–237`.

## 6. Propers passos amb clients

**Escriptori:** composició correcta.

**Mòbil:** contingut a amplada completa i accions a sota; bona llegibilitat. «Completa…» explica adequadament que obrirà un formulari.

La reparació del focus resol el defecte anterior. No el torno a donar per pendent.

El problema apareix amb més de 50 passos: **«N més a Clients» no porta als passos**. Obre `/clients`, que restaura la vista anterior —per defecte, el tauler— i no fixa aquest responsable ni l’horitzó temporal.

Evidència: `today.vue:275`; `server/services/today.ts:53`; `app/pages/clients/index.vue:8`.

## 7. Necessita una decisió

**Escriptori i mòbil:** la separació entre propostes i sol·licituds funciona. El bloc és compacte sense expulsar les sol·licituds.

Els enllaços finals ja transmeten `filter=to_approve` i `status=new`, i els destins els consumeixen. **Aquest problema està resolt**: `today.vue:296,306`, `proposals/index.vue:8` i `RequestList.vue:13`.

No afegiria aprovació directa des d’Avui: llegir la proposta abans d’aprovar-la és un pas justificat.

## 8. Tasques bloquejades

**Escriptori i mòbil:** per a la tasca capturada, «Motiu no informat» i «Revisa» són suficients. No cal inventar motius.

Però el total ara és real mentre que la llista continua limitada a 50, **sense cap accés als resultats restants**. Amb 51 bloquejades, veuries «51» i només podries consultar-ne 50 des d’aquest bloc.

Evidència: `server/services/today.ts:50–51`; la secció acaba sense continuació a `today.vue:311–328`.

## 9. Els meus objectius

**Escriptori:** les files, barres i controls binaris funcionen.

**Mòbil:** el plegat ja està ben acabat. No hi ha un problema visual nou a inventar.

Sí que hi ha un defecte de teclat deduïble del codi: `GoalStrip.vue:40` utilitza **id + version** com a clau. Quan «+1» o «Fet» refresca l’objectiu amb una versió nova, Vue substitueix el component que contenia el control enfocat. No hi ha restauració de focus.

Evidència: [GoalStrip.vue:40](app/components/GoalStrip.vue:40) i `GoalCard.vue:20–24`. No és una fallada observada interactuant; és un recorregut pendent que el codi deixa exposat.

## 10. Llista ràpida

**Escriptori i mòbil:** bona simplificació de files i accions. «Apunta» resol l’accés llunyà; conservar l’esborrany en error resol una pèrdua de feina real.

Queda un acabat inconsistent: **«Fets avui», els dies i «Sense dia» continuen amb `py-1` sense altura mínima de 36 px**. Mentrestant, el CSS nou ja defineix exactament aquest patró a `summary.disclosure`, però aquí no s’utilitza.

Evidència: [QuickList.vue:184](app/components/QuickList.vue:184), línies 192, 203 i 209; `main.css:337`.

Això és una incoherència amb el sistema de controls demanat, **no una infracció AA demostrada**.

## Per arribar al 9/10 (UI) i al 9/10 (UX)

1. **[UX · impacte alt] Conservar l’horitzó dels venciments.** A `today.vue:224`, generar un enllaç per grup amb responsable, estats i límits de data. A `tasks.vue`, consumir-los, mostrar el filtre actiu i permetre treure’l. «35 més» ha d’obrir les tasques del mateix conjunt.

2. **[UX · impacte alt] Fer consultables totes les bloquejades.** Afegir continuació a `today.vue:327` quan `blockedTotal > blocked.length`. El destí ha de conservar exactament l’àmbit actual: assignades a mi **o** de projectes dels quals soc responsable, amb els permisos vigents. No substituir-lo simplement per «les meves».

3. **[UX · impacte mitjà] Portar els passos addicionals a la vista correcta.** Canviar l’enllaç de `today.vue:275` perquè obri Clients → Propers passos amb responsable i data límit explícits. Fer que `clients/index.vue` prioritzi aquests paràmetres sobre la vista recordada.

4. **[UX · impacte mitjà] Obrir el conflicte, no només el dia.** A `today.vue:78–84`, conservar els dos identificadors al model de cada avís i construir-ne l’enllaç individual. A `planning.vue`, desplaçar al primer bloc, destacar tots dos amb contorn i text i enfocar un control del conflicte.

5. **[UX · impacte alt] Mantenir el focus dels objectius.** A `GoalStrip.vue:40`, usar una clau estable `g.id` si el component pot actualitzar-se amb les props; si cal remuntar-lo, restaurar explícitament el focus després del render. Comprovar «+1» repetit i «Fet/Desfés» des d’Avui, també amb objectius desplegats al mòbil.

6. **[UI · impacte mitjà] Aplicar el patró existent als desplegables ràpids.** Afegir `disclosure` als quatre `summary` de `QuickList.vue`, conservar els comptadors i assegurar text de 14 px. La regla de `main.css:337` ja aporta altura de 36 px i indicador consistent.

7. **[UX · impacte mitjà] Corregir el títol de la targeta de feina.** Canviar «Feina amb venciment» per «Feina a prioritzar» mitjançant i18n, a `today.vue:204`. Conservar els subgrups actuals: expliquen les diferències sense afegir superfícies.

8. **[UX · impacte baix] Precisar el resum temporal.** Canviar «2 h ocupades» per «2 h sense comptar solapaments» a la cadena utilitzada per `today.vue:128`. Així el text descriu el càlcul real i no suggereix disponibilitat completa.

9. **[UX · impacte mitjà] Tancar la verificació concreta i actualitzar-ne el registre.** A `docs/verification.md:501`, substituir el pendent obsolet pels resultats que aportes, mantenint separada la fallada prèvia de `calendar-busy`. Afegir comprovacions dels recorreguts anteriors, focus després de mutacions i zoom/reflow; no cal repetir tota la suite sense canvis que ho justifiquin.

**La UI és a un acabat petit del 9. La UX necessita sobretot que cada resum desemboqui en l’acció o el conjunt exacte que anuncia.**