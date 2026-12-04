# Judici de l'Avui actual (nasty judge, Codex)

Tiquet: [02 — Judici de l'Avui actual](../decisions/02-judici-de-l-avui-actual.md) · Pla: [today-cockpit](../map.md)

Criteri del judici: l'objectiu del propietari (2026-12-04), «només entrar, sé què he de fer avui?» — dia visible,
urgents, programació, prioritats, estats, llista ràpida, molt visual i informatiu. Les rondes anteriors (UI 9/10 a la
[ronda 6](../../ui-review-projects-today/assets/12-judge-avui-ronda-6.md)) jutjaven polit i coherència; aquesta jutja
l'encaix amb l'objectiu, i per això les notes no són comparables.

## Veredicte de Codex

**UI: 5/10.** La jerarquia visual destaca una tasca i una col·lecció de caixes, però no fa visible la jornada: hores, distribució, disponibilitat i progrés.

**UX: 4/10.** Permet començar feina i trobar pendents; obliga la persona a reconstruir mentalment què farà avui, quan ho farà i si hi cap.

**Veredicte: és una pàgina de pendents amb un suggeriment dominant. Encara no és una vista del dia.** Revisió de captures i codi, només lectura; no he modificat res ni executat una auditoria interactiva.

### El primer cop d’ull

| Vista | Què sé en cinc segons | Què continuo sense saber |
|---|---|---|
| Admin, escriptori | Hi ha incidències, decisions pendents i una tasca suggerida amb conflicte. | Com queda repartit el dia, quin buit tinc, què he avançat i què requereix intervenir primer. |
| Treballadora, escriptori | «Maqueta de la portada» està en curs i vençuda; no tinc blocs planificats. | Si realment tinc el dia disponible, quant em queda de feina i quan podria fer les alternatives. |
| Admin, mòbil | Hi ha sis comptadors i puc començar «Incidències del mes». | La programació completa, el detall de les urgències, la llista ràpida i els objectius. |
| Treballadora, mòbil | Hi ha una tasca vençuda suggerida i una decisió pendent. | La resta del dia: gairebé tot requereix desplaçar-se. |

A `admin-mob-light-fold.png`, la primera pantalla acaba tot just entrant a «Feina a prioritzar». **No s’hi veu l’agenda.** L’espai principal se’l reparteixen data, accions, sis xips i una targeta suggerida enorme.

A `member-desk-light.png`, «Reprèn: Consultes Beta» competeix amb «Comença: Maqueta de la portada». Són accions legítimes, però la pantalla no resol visualment quina és la recomanada i quina només recupera l’última activitat.

### Què falta per complir l’objectiu

| Necessitat | Judici | Situació real |
|---|---|---|
| Agenda amb escala horària, ara i solapaments | **Imprescindible** | Hi ha blocs amb intervals; es dibuixen com files de la mateixa alçada. |
| Calendari ocupat | **Imprescindible quan està connectat** | Existeix `/planned-blocks/busy`, però Avui no el consulta. Retorna intervals, **mai títols de reunions**. |
| Capacitat disponible i planificada | **Imprescindible** | `/capacity/{userId}` ja retorna disponibilitat diària. No s’utilitza aquí. |
| Hores registrades avui | **Imprescindible** | Existeix `/time-entries/totals`; Avui només mostra el temporitzador i temps planificat. |
| Estats i prioritats del treball rellevant | **Imprescindible** | Hi ha badges en venciments, però no una lectura global; els blocs no porten estat de tasca al contracte. |
| Urgències ordenades per acció | **Imprescindible** | Hi ha recomptes per categoria, però no una priorització conjunta. |
| Llista ràpida visible | **Imprescindible** | Existeix i és operativa, però queda al final. |
| Objectius connectats amb el dia | **Imprescindible en versió compacta** | Es mostra progrés del període; al mòbil queda plegat sense mostrar-ne el contingut. |
| Dia de l’equip | **P1 per a qui coordina** | No existeix a `/today`; el mapa de producte el deixa pendent de decisió. |
| Personalitzar ordre, gràfics històrics, mapa de calor setmanal | **Opcional** | No resolen el problema principal de la primera pantalla. |

Hi ha una distinció important: **minuts disponibles no equivalen a franges lliures conegudes**. `CapacityWeek` informa de durades; `WorkSchedule` defineix minuts per dia, no tots els intervals laborables i pauses. No es pot pintar «lliure de 9 a 13» només perquè no hi hagi blocs. Sense una jornada definida, cal dir «sense blocs en aquesta franja» o «disponibilitat desconeguda».

Tampoc faria un anell «hores fetes / jornada»: convertiria el resum en una lectura de presència que el mapa exclou. Separaria **capacitat de planificació**, **hores registrades** i **feina completada**.

### Què sobra o és redundant

- **El conflicte ocupa massa canals.** A `admin-desk-light.png` apareix al xip superior, al suggeriment, al paràgraf de l’agenda i a cadascun dels dos blocs. Cal un avís global breu i el conflicte local dibuixat; no cinc lectures del mateix problema.
- **La tasca suggerida torna a sortir com a feina prioritària.** A `member-desk-light.png`, «Maqueta de la portada» ocupa el gran destacat i la primera fila. La repetició no aporta una segona decisió.
- **Els estats buits tenen massa arquitectura.** A les captures de treballadora, agenda buida, passos amb clients buits i bloquejades buides tenen targetes pròpies. Tres absències consumeixen més pantalla que una decisió real.
- **«Res planificat avui» es diu dues vegades.** A la capçalera i a la targeta d’agenda.
- **«Motiu no informat» és decoració permanent.** La pàgina el pinta sempre; la resposta de `blocked` no inclou cap motiu. No s’està comprovant si hi ha una explicació.
- **Els pròxims set dies entren en una pantalla titulada Avui.** Té sentit conservar-los, però plegats darrere d’«A continuació», sense desplaçar el dia actual.
- **El resum de període s’intercala abans de l’agenda.** `SummaryCard` no apareix en aquestes captures de divendres, però els dies que aparegui encara empenyerà més avall el contingut diari.

### Què és poc visual

La comparació més greu és la dels dos blocs d’«Incidències del mes»: **90 minuts i 60 minuts ocupen files equivalents**. El solapament de 30 minuts s’ha de llegir en un paràgraf. La geometria no explica res.

| Ara | Representació que ajuda a decidir |
|---|---|
| Files d’hores | Línia de temps vertical amb longitud proporcional, indicador «ara» i blocs paral·lels quan se solapen. |
| «2 h 30 min en blocs · 2 h sense comptar solapaments» | Franja d’ocupació i etiqueta explícita del conflicte; els dos totals queden com a suport textual. |
| Estats dispersos | Comptadors etiquetats «En curs», «En revisió», «Bloquejades», amb accés a les tasques corresponents. |
| Capacitat absent | Barra de planificat respecte de disponible, amb sobreeiximent visible i estat «desconegut». |
| Activitat real absent | Total d’hores registrades i, si aporta context, una pista separada de sessions reals. |
| Objectius llunyans | Un resum curt amb progrés i la contribució concreta prevista avui. |

**No convertiria la llista ràpida en un gràfic.** Una checklist és la visualització adequada. El problema és la seva posició. Tampoc afegiria un donut de tasques per estat: comptadors clicables són més llegibles i ocupen menys.

### Mòbil

`admin-mob-light.png` i `admin-mob-dark.png` mostren una columna excessivament llarga. A `member-mob-light.png`, fins i tot un dia amb poca informació obliga a passar per diverses targetes buides abans d’arribar a la llista ràpida.

L’ordre que proposo és:

1. Resum compacte: urgència principal, proper compromís i capacitat.
2. «Ara / després», sense una targeta desproporcionada.
3. Agenda d’avui.
4. Prioritats i decisions urgents.
5. Llista ràpida d’avui.
6. Objectius compactes i contingut posterior plegat.

La primera pantalla hauria d’ensenyar **l’inici de l’agenda**, no només anunciar que existeix feina.

No reduiria la tipografia per encabir-ho. Cal reduir caixes, repeticions i contingut secundari. Els controls petits són majoritàriament de 36 px; per a accions freqüents amb el polze proposo àrees tàctils de 44 px, especialment començar, planificar, completar i desplegar. La checkbox petita de `QuickItem` ja té padding que amplia l’àrea: no s’ha de jutjar només pel quadrat dibuixat.

La barra inferior al mig de les captures completes **no és una troballa**: és l’artefacte indicat.

### Accessibilitat

- **Contrast:** les parelles fixes del CSS donen aproximadament 12,5:1 per al text principal clar, 12,9:1 en fosc; els destacats blaus, 8,9:1 i 7,4:1. El text `text-error` sobre les superfícies principals dona 4,9:1 i 5,5:1. No hi ha base per condemnar globalment el contrast. Aquests càlculs no certifiquen placeholders, colors de marca configurables ni totes les combinacions renderitzades.
- **Llegibilitat secundària:** a `admin-desk-dark.png` i `member-mob-dark.png`, metadades i separadors perden prominència. El problema visible és sobretot jerarquia i mida; no afirmo un incompliment sense mesurar cada combinació.
- **Estats:** venciments, bloqueig i badges tenen text; no depenen exclusivament del color. Cal conservar-ho a la futura agenda amb etiquetes, trames i símbols.
- **Focus:** el CSS defineix contorn visible de 3 px i protecció de desplaçament davant les barres fixes. Hi ha retorn de focus a passos de client i llista ràpida. És evidència del codi, no una prova de navegació executada.
- **Ordre de lectura:** al DOM, decisions i bloquejades arriben després de tota la columna esquerra. En escriptori semblen prominents a la dreta; amb teclat o lector arriben més tard. El redisseny ha de donar un ordre semàntic coherent amb les prioritats.
- **Visualitzacions futures:** cada total ha de tenir etiqueta i unitat; la línia de temps ha d’oferir una llista cronològica equivalent. Cap informació exclusiva del hover, cap canvi d’hora dependent només d’arrossegar.
- **Moviment:** `jot()` força `behavior: 'smooth'`; convé respectar la preferència de moviment reduït també en aquest salt.

### Admin i treballadora

Les captures mostren diferències de dades i permisos de menú, **no dos models de jornada**. L’admin té més propostes, objectius i incidències; continua veient principalment el dia propi.

A més, els àmbits estan barrejats: venciments assignats a mi, bloquejos de tasques meves **o de projectes dels quals soc propietari**, i sol·licituds noves de projectes visibles. «Necessita una decisió» no equival sempre a «m’espera personalment».

Sí que recomano un **«Dia de l’equip» separat** per coordinar: càrrega planificada, disponibilitat coneguda, venciments i bloquejos visibles. No una taula de qui porta menys hores. No hi entrarien llistes ràpides, objectius personals ni contingut d’àrees personals. Ser admin tampoc autoritza a veure contingut d’àrees privades d’empresa sense pertànyer-hi.

### Recomanacions prioritzades

Els camps nous següents són propostes de contracte, no funcionalitats existents.

| Prioritat | Canvi concret i referència | Dades i servidor |
|---|---|---|
| **P0 · Agenda real** | Substituir les files de [today.vue:253](../../../../app/pages/today.vue#L253) per una línia de temps situada al primer nivell. Mostrar ara, durades i conflictes sense haver de llegir un paràgraf. | Blocs ja disponibles. Incorporar ocupació de `server/services/calendar-sync/busy.ts`. A `server/services/today.ts`, exposar intervals de jornada si es poden determinar, franges sense planificar i conflictes amb calendari. No inventar horaris ni títols de reunions. |
| **P0 · Una sola decisió d’«Ara»** | Eliminar l’elecció de negoci local de [today.vue:27](../../../../app/pages/today.vue#L27). La UI pren el primer bloc coincident i pot contradir el suggeriment que considera reunions. | Unificar la resolució a `server/services/assist/next-task.ts` i exposar-la a Avui: origen, tasca, interval, motiu i conflictes. La UI només representa les marques temporals. |
| **P0 · Capacitat i temps real** | Reemplaçar el resum insuficient de [today.vue:130](../../../../app/pages/today.vue#L130) per disponible, planificat i registrat, clarament separats. | Disponibilitat: `capacity/forecast.ts`, `/capacity/{userId}`. Temps tancat: `time.ts:138`, `/time-entries/totals`. Agregar a `today.ts`; mantenir `availableSeconds: null` quan es desconeix i separar la sessió oberta provisional. |
| **P0 · Primera pantalla mòbil** | Compactar xips i suggeriment a [today.vue:150](../../../../app/pages/today.vue#L150); reordenar la graella de [today.vue:209](../../../../app/pages/today.vue#L209). Criteri: veure proper compromís i inici de l’agenda sense desplaçar-se. | No requereix dades noves per començar. La priorització entre categories sí que s’ha de resoldre al servidor. |
| **P0 · Llista ràpida accessible de debò** | Treure-la de la cua de [today.vue:343](../../../../app/pages/today.vue#L343). Mostrar avui amb entrada directa; mantenir futurs i historial plegats. | `/quick-list` ja aporta avui, arrossegats i futurs. No cal un endpoint nou ni fer pública aquesta informació. |
| **P1 · Estats i prioritats consistents** | Mostrar estat real i prioritat al suggeriment i alternatives: [today.vue:183](../../../../app/pages/today.vue#L183), [today.vue:240](../../../../app/pages/today.vue#L240). Un motiu «En curs» no substitueix un model consistent d’estat. | `NextTask` ja exposa `status`, `priority` i `estimateMinutes`; el tipus local els omet. Falten recomptes globals amb àmbit explícit i estat de tasca als blocs: ampliar `today.ts` i els contractes. |
| **P1 · Urgències accionables** | Convertir [today.vue:118](../../../../app/pages/today.vue#L118) en un resum prioritzat: què passa, què afecta i què puc fer. Conservar categories, però no donar el mateix pes a tot. | Afegir a `today.ts` una projecció d’atenció amb recurs, motiu, àmbit i acció. No sumar categories superposades com si fossin incidències úniques. Incloure els arrossegats privats només en la vista pròpia. |
| **P1 · Bloquejos amb informació útil** | Corregir el text incondicional de [today.vue:331](../../../../app/pages/today.vue#L331). Diferenciar «meva tasca» de «projecte que coordino». | `blocked` retorna `assigneeId`, però no motiu, antiguitat ni responsable de desbloquejar. Si es volen mostrar, cal suport de dades i projecció explícita; no deduir-los del títol. |
| **P1 · Objectius que orientin avui** | A [GoalStrip.vue:27](../../../../app/components/GoalStrip.vue#L27), mostrar un resum útil fins i tot plegat: objectiu destacat, progrés i acció vinculada d’avui. | `/goals/active` ja dona objectius i progrés. La selecció de contribucions d’avui no existeix a `Today`; calcular-la al servei, sense inferir progrés a partir d’hores. |
| **P1 · Menys buit i menys duplicació** | Compactar estats buits a [today.vue:260](../../../../app/pages/today.vue#L260), evitar repetir la tasca destacada i moure [SummaryCard.vue:20](../../../../app/components/SummaryCard.vue#L20) després del contingut diari. | No calen dades noves. Mantenir separats «buit» i «no s’ha pogut carregar». |
| **P1 · Dia de l’equip separat** | Incorporar un accés explícit des de [today.vue:141](../../../../app/pages/today.vue#L141), un cop decidit l’abast de producte. No convertir silenciosament el dia propi en dades d’equip. | `/planning/load` i `/capacity` són bases parcials; falta una projecció diària conjunta amb permisos i cobertura explícits. Implementar-la en un servei específic i contracte `/api/v1`, no agregant dades al navegador. |
| **P1 · Tacte i lectura equivalents** | Ampliar àrees d’acció de [PlanButton.vue:9](../../../../app/components/PlanButton.vue#L9), [StartButton.vue:10](../../../../app/components/StartButton.vue#L10) i desplegables; preservar focus i alternativa textual de l’agenda. | Sense camps nous. Verificar teclat, zoom, lector i àrees tàctils sobre el redisseny renderitzat. |
| **P2 · Personalització limitada** | Permetre plegar o fixar seccions secundàries de [today.vue:209](../../../../app/pages/today.vue#L209). | Preferències persistides per API si s’implementa. No utilitzar la personalització com a substitut d’un ordre inicial correcte. |

El criteri d’acceptació del redisseny hauria de ser observable: **en cinc segons, la persona identifica la prioritat, el proper compromís amb hora, la càrrega prevista i el seu treball privat d’avui.** Les captures actuals no superen aquesta prova.
## Com s'ha fet

- **Data:** 2026-12-04 (divendres), branca `main` a `c41c29d` (v0.28.0 + plans), sense canvis al codi.
- **Dades:** seed d'e2e (`E2E_DB_NAME=whitespring_e2e_today bun e2e/seed.ts`) a la BD `whitespring_e2e_today` del
  Postgres de proves (127.0.0.1:54329). Dades fictícies; comptes `admin@e2e.test` (admin) i `mia@e2e.test` (member).
- **Servidor:** `bun run dev --port 38341` amb les mateixes variables que l'entrada `month-close-dev` de
  `.claude/launch.json` (BD i port propis, `WHITESPRING_SCHEDULER=off`), aturat en acabar.
- **Captures** (Playwright, `locale ca-ES`, `Europe/Andorra`, pàgina sencera; fora del repositori):
  `admin-desk-light`, `admin-desk-dark`, `admin-mob-light`, `admin-mob-dark`, `member-desk-light`, `member-mob-light`,
  `member-mob-dark` (escriptori 1440 px, mòbil 375 px) i `admin-mob-light-fold` (primer cop d'ull en mòbil, 375×812).
  A les de mòbil de pàgina sencera, la barra inferior fixa surt enmig: artefacte de la captura.
- **Jutge:** `codex exec -m gpt-6-astra --sandbox read-only -i <8 captures> -o out.md -`, amb un prompt en català que
  li demanava notes UI/UX, primer cop d'ull, què falta, què sobra, què és poc visual, mòbil, accessibilitat,
  admin vs treballador i recomanacions P0–P2 amb `fitxer:línia` i les dades que el servidor encara no exposa. Ha llegit
  `app/pages/today.vue`, els components, `server/services/today.ts` i els contractes. Text lleugerament editat
  (títols de secció i enllaços relatius); el contingut és el seu.
