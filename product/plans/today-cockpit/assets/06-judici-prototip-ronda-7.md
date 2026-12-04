# Judici del prototip · ronda 7

> Jutge: Codex (`gpt-6-astra`, només lectura) · 2026-12-04 · ronda curta per tancar els P1/P2 de la ronda 6. Els errors concrets que assenyala es van corregir just després (vegeu el peu).

**UI: 8,8/10 · UX: 8,5/10**, respecte del **8,5/8** de les rondes 5 i 6.

La ronda 7 millora de debò: el primer cop d’ull mòbil net funciona, l’agenda deixa de duplicar bloc i sessió, i replanificar ja té destinació, previsualització i desfer persistent. **Però encara hi ha botons que fallen i accions que prometen un resultat que no mostren. No és un 9.**

He contrastat codi, captures, mapa, decisions 03–05 i judici anterior. He comprovat alguns casos amb JavaScript aïllat; **no he executat el prototip en navegador ni amb lector de pantalla**. No he modificat res. No penalitzo els punts que has reservat per a l’spec.

**Tancament dels P1/P2 de la ronda 6**

| Problema anterior | Estat | Motiu |
|---|---|---|
| **P1 · Traslladar a un altre dia sense interval ni conflictes** | **Resolt** | Selector de destinació, inici, durada i conflictes reals sobre les dades de demostració. Quatre dates són suficients per demostrar el recorregut. |
| **P1 · Passat pendent immobilitzat i bloc començat** | **Parcial** | «Reprograma» recupera el passat. El fragment començat es conserva, però «Treu el que queda» no el posa a la safata i moure’l pot inflar la durada. |
| **P1 · Focus després d’actuar i repintar** | **Parcial** | Cerca elements visibles i «Mostra més» enfoca el node nou. Els desplegables oberts eviten el refresc. Però els seus `summary` tancats i els botons d’Atenció continuen sense identitat recuperable. |
| **P1 · Ara ignora el calendari** | **Resolt en el cas reclamat** | Sense bloc ni temporitzador, identifica la reunió. El pròxim compromís també inclou calendari. Falta precisar a l’spec què mostra quan coincideixen reunió i bloc actual. |
| **P1 · Tercer bloc ocult** | **Resolt** | Carrils calculats sense límit de dos; alçada proporcional al nombre de carrils. |
| **P1 · Límits diferents segons interacció** | **Parcial** | El diàleg impedeix acabar després de les 19:00. Però no hi ha una validació comuna: arrossegar des de la safata conserva un camí que pot superar-les. |
| **P1 · Dies retallats i setmana sense alternativa textual** | **Resolt** | Dies visibles, alternativa dels cinc dies, avisos de totes les sobrecàrregues i coma decimal. |
| **P2 · Retorn durant arrossegament i cancel·lació** | **Parcial** | Els blocs existents tenen etiqueta provisional, Escape i `pointercancel`. Arrossegar una tasca des de «Per programar» no rep aquestes garanties. |
| **P2 · Agafador petit i dreceres invisibles** | **Resolt per a aquesta ronda** | Agafador de 14 px i ajuda visible amb focus. Els blocs curts continuen sense agafador, però tenen diàleg accessible. |
| **P2 · Desfer desapareix massa aviat** | **Resolt** | Pila, accés persistent, missatge contextual i protecció mentre té focus. |
| **P2 · Accions de façana** | **Parcial** | Conflictes tenen «Mou». «Desbloqueja» existeix però llança una excepció. Les navegacions representatives només s’expliquen al canal accessible, sense retorn visual. |
| **P2 · Buit d’Ara i etiquetes escapçades/desbordades** | **Parcial** | Alçades naturals i millor col·locació de noms curts. El desbordament «també: …» no reserva espai i pot tornar a superposar text. |

**Problemes que encara impedeixen el 9**

Les línies següents són de la versió actual d’[index.html](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html). **Cap P0 demostrat.**

| Prioritat · línia | Problema concret | Correcció |
|---|---|---|
| **P1 · [L908](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:908)** | **«Desbloqueja» no funciona.** El botó generat a L723 és fora de qualsevol `details`. El gestor fa `el.closest('details').open = false`: excepció abans de canviar l’estat. | Tancar el menú només si existeix. Verificar el recorregut complet: bloquejar → Atenció → desbloquejar → tasca recuperada. |
| **P1 · [L895](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:895), [L670](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:670)** | **«Treu el que queda» menteix.** Conserva el fragment passat i afegeix la tasca a `unplanned`, però la safata exigeix `!t.block`. Com que encara té el fragment passat, no hi apareix. Amb temporitzador actiu també queda exclosa. | Representar explícitament el pendent de programar, separat del fragment històric. El missatge només pot anunciar una destinació on realment apareix. |
| **P1 · [L846](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:846), [L590](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:590)** | **Moure «el que queda» afegeix minuts silenciosament.** A les 11:20, d’un bloc que acaba a les 12:00 queden **40 minuts**, però el diàleg diu **45**. Conserva 80 minuts passats i en crea 45: el pla passa de 120 a 125 minuts. La captura del diàleg començat ho confirma. | Conservar la durada exacta restant. Si s’ofereix arrodonir, mostrar-ho com una modificació explícita, no com el restant original. |
| **P1 · [L831](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:831), [L889](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:889)** | **La regla única de franja encara no existeix.** A les 18:30, arrossegar una tasca de la safata crea una hora fins a les 19:30. El diàleg només valida el final; si queda obert mentre passa l’hora d’inici, pot desar una hora ja passada. | Una validació compartida abans de qualsevol mutació: inici mínim vigent, final màxim i durada vàlida. Si no hi cap, explicar-ho i oferir un altre dia. |
| **P2 · [L758](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:758), [L768](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:768)** | **El focus encara pot desaparèixer al minut.** Un `summary` d’estat tancat, el de conflictes o un botó d’Atenció no tenen cap clau que `renderAll()` recuperi. Evitar repintar quan estan oberts no protegeix quan només estan enfocats. | Identitat estable per a tots els controls repintats, amb destí alternatiu explícit quan l’element desapareix. |
| **P2 · [L820](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:820)** | **Hi ha dos arrossegaments amb comportaments diferents.** El de la safata usa listeners propis, no registra `drag` i no gestiona Escape ni `pointercancel`. Pot continuar després d’intentar cancel·lar-lo. | Compartir el cicle del gest: previsualització, cancel·lació, neteja i validació. |
| **P2 · [L659](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:659)** | **«També: …» no resol la densitat.** S’afegeix a la dreta del mateix carril, sense reservar espai davant les etiquetes ja col·locades ni limitar-ne l’amplada. Substitueix un possible desbordament per una possible superposició. | Fila pròpia que pugui créixer, o «N més» amb detall accessible. |
| **P2 · [L723](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:723), [L940](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:940)** | **Una persona que mira la pantalla continua veient botons inerts.** La navegació representativa només s’anuncia amb `say()`, al live region. | Mostrar també un toast visible: «Prototip: obriria la sol·licitud de Forn Vidal». |

Una precisió addicional: **«Demà = primer forat» no descriu exactament l’algoritme**. A [L595](/Users/polo/Documents/MinervaDS/minerva/whitespring/product/plans/today-cockpit/assets/06-prototip/index.html:595) busca primer a partir de l’hora original i després torna a les 8:00. Si no troba espai, L601 conserva l’hora original amb conflicte. La destinació s’anuncia, però l’spec ha de fixar aquesta política; no deixar-la amagada dins del càlcul.

**El congelaria?**

**No aquesta versió exacta com a referència funcional tancada. Sí la composició i el llenguatge visual.** No demanaria una altra ronda de redisseny: falta corregir i comprovar aquests recorreguts.

Per arribar al **9 UI**, falta que la densitat d’etiquetes sigui robusta i que totes les accions tinguin retorn visible. Per arribar al **9 UX**, cal que desbloquejar, treure el restant, moure sense alterar durades i cancel·lar funcionin coherentment, sense perdre el focus.

A l’spec hi ha de quedar escrit, obligatòriament:

- **Bloc passat, restant i sessió real són entitats diferents.** Moure o treure el restant no modifica el temps registrat ni implica aturar el temporitzador.
- **Durada exacta i arrodoniment:** què es conserva i quins canvis requereixen una decisió explícita.
- **Destinació i disponibilitat:** dates seleccionables, política de primer forat, absència de forat, conflictes permesos i regla de franja.
- **Prioritat d’Ara:** temporitzador, bloc, ocupació externa i suggeriment; també quan coincideixen.
- **Semàntica dels indicadors:** suma de durades planificades, unió de franges pendents i temps registrat. No són intercanviables.
- **Interaccions equivalents:** punter, teclat i diàleg; focus després de cada acció, cancel·lació i abast de Desfés.
- **Densitat i mòbil:** carrils sense ocultacions, etiquetes amb desbordament resolt, sessions agrupades i desplegament del passat.
- **Decisions 03–05 actualitzades**, incloent ordre de Tasques, contingut per rol i replanificació des d’Avui; contracte API, permisos i concurrència per a la implementació.

El problema ja no és que la pantalla sembli poc acabada. **És que sembla prou acabada per prometre una fiabilitat que alguns recorreguts encara no tenen.**
---

## Correccions aplicades després del judici (2026-12-04)

Comprovades amb Playwright sobre el prototip, sense errors de pàgina en cap cas (en marxa, sense temporitzador, 14:45, reunió, sense jornada; mòbil a 375 px sense desplaçament horitzontal):

- «Desbloqueja» funciona: bloquejar des de Tasques → apareix a Atenció → desbloquejar torna la tasca a «A punt».
- El restant d'un bloc començat és exacte (40 min a les 11:20, no 45); moure'l deixa el total planificat igual.
- «Treu el que queda» posa la tasca a «Per programar», també si és la del temporitzador.
- Regla única de franja (`fitsToday`): la safata no programa més enllà de les 19:00 (ho diu i obre el diàleg) i el diàleg no desa una hora que ha passat mentre estava obert.
- Arrossegar des de la safata: hora en viu o «no hi cap», Escape i `pointercancel` cancel·len.
- Etiquetes curtes que no hi caben: línia pròpia sota la línia del temps, no superposades.
- Navegacions representatives d'Atenció: avís visible, no només per al lector de pantalla.
- Focus estable al repintat del minut també per als menús d'estat tancats, el xip de conflictes i els botons d'Atenció.

Els punts de «A l'spec hi ha de quedar escrit» passen a l'spec de la v0.31.0.
