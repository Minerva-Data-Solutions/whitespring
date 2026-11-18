# 01 · Taulers per estat en eines comparables

Recerca feta el 2026-11-18 per al tiquet
[01-taulers-per-estat-en-eines-comparables](../decisions/01-taulers-per-estat-en-eines-comparables.md).
Fonts primàries (centres d'ajuda, documentació oficial, tiquets públics d'Atlassian, registre npm). On només hi ha
fòrums, blogs de tercers o extractes del cercador, es diu; el que no s'ha pogut comprovar porta **NO VERIFICAT**. No
s'ha entrat a cap eina amb compte: tot surt de documentació pública, no de provar la interfície. Diverses pàgines
d'Atlassian Community no es deixen llegir automàticament (només en surt el títol); en aquests casos la citació ve de
l'extracte del cercador i es marca *(extracte)*.

## Pregunta

Com resolen Jira, Linear, Trello, GitHub Projects, Asana, Notion, Plane i Taiga el tauler per estat (moure entre
columnes, ordre dins la columna, columnes plegades, carrils, límits WIP, filtres, tauler global o per projecte)? Què
és exactament el «minimapa» de Jira i quin patró accessible li correspon? Com es fa accessible l'arrossegament i cal
una biblioteca o n'hi ha prou amb l'HTML5 natiu que ja fa servir el pipeline?

## Resum

- **Jira no té cap minimapa documentat.** Ni la documentació, ni les notes de versió del tauler modernitzat (juliol i
  tardor del 2026), ni els tiquets públics sobre desplaçament en parlen. El que té és una **barra de desplaçament
  horitzontal** quan les columnes no hi caben, **columnes i carrils plegables** al tauler nou i una petició oberta des
  del 2015 per configurar el desplaçament. El «minimapa com el de Jira» és, en el millor dels casos, una barra de
  desplaçament nativa; el que es descriu (franja amb totes les columnes i un rectangle arrossegable) s'assembla al
  **minimapa de VS Code**, no a res de Jira.
- **Moure entre columnes**: totes ho fan arrossegant. Alternatives sense arrossegar: menú de targeta (Jira «...», a la
  mateixa columna), dreceres d'una tecla (Trello `,` `.` `<` `>`; Jira antic `n`/`p`), selecció + menú d'ordres
  (Linear) i, des del maig del 2026, Asana amb `Espai` + `←`/`→`. Cap documenta un menú «Mou a…» amb tots els estats
  tan explícit com el que recomana la WCAG.
- **Ordre dins la columna**: dos models. Rang manual (Jira `ORDER BY Rank`, Trello, Notion, Plane «Manual») o
  ordenat per un camp (GitHub Projects i Linear: si la vista està ordenada, **no es pot reordenar a mà**).
- **Columnes acabades**: s'amaguen o es pleguen (Jira «done-item clearing» i columnes plegables; Linear i Notion
  columnes ocultes on encara s'hi pot deixar anar; Asana plegar columna; Taiga plegar columna o carril).
- **WIP**: sempre **orientatiu** (ressalta, no bloqueja): Jira, GitHub Projects, Taiga. Linear, Notion i Plane no en
  documenten.
- **Carrils i agrupació**: Jira, Linear, GitHub (group by), Notion (sub-groups), Plane (sub-group by), Taiga
  (swimlanes). Asana no en té a la documentació consultada.
- **Global vs per projecte**: Jira company-managed fa taulers per filtre JQL de diversos projectes; GitHub Projects
  és transversal per naturalesa; Asana té tauler a «My Tasks». La resta, per equip o projecte amb vistes.
- **Accessibilitat**: la WCAG 2.5.7 demana una alternativa **d'un sol punter** (clic o toc); un equivalent de teclat
  sol no la compleix. Atlassian (Pragmatic drag and drop) recomana un **menú d'accions** a cada targeta, anunci en
  regió viva i tornar el focus; desaconsella basar-se en fletxes. És exactament el patró del pipeline de Whitespring.
- **Biblioteques**: no calen. L'HTML5 natiu + menú «Mou…» ja cobreix el cas; si algun dia cal autodesplaçament
  robust o reordenar, la candidata és `@atlaskit/pragmatic-drag-and-drop` (Apache-2.0, dependències MIT, mateix model
  natiu, agnòstica de framework).

## Taula comparativa per eina

| Eina | Moure entre columnes | Ordre dins la columna | Columnes acabades / plegades | Carrils i agrupació | WIP | Filtres | Abast |
|------|---------------------|----------------------|------------------------------|---------------------|-----|---------|-------|
| Jira (company-managed) | Arrossegar. Menú «...» de la targeta i clic dret: **a dalt o a baix de la columna actual**, no a una altra columna. Dreceres antigues `n`/`p` (columna següent/anterior), `s`+`t`/`s`+`b` (dalt/baix) **NO VERIFICAT** al Jira Cloud actual | Rang manual (`ORDER BY Rank`), arrossegant | Tauler modernitzat (EAP/tardor 2026): columnes plegables *(extracte)* | Carrils (swimlanes) | Límits de columna a Board settings › Columns | Filtre JQL del tauler | **Diversos projectes** per filtre JQL |
| Jira (team-managed) | Arrossegar; com a dalt | Rang manual | Tauler nou (GA agost 2026): plegar columnes i carrils; «done-item clearing» per defecte «never» als taulers nous | Carrils; agrupar per prioritat, categoria, subtasques | Màxim per columna: la columna **canvia de color**, no bloqueja | Vistes desades per equip | Un espai (projecte) |
| Linear | Arrossegar; `X` selecciona, `S` o menú d'ordres mou; drop on es deixa anar | El tauler segueix l'ordre de la vista (si és per prioritat, el tauler també); `Alt`+`Shift`+`↑/↓` a dalt/baix | Ocultar columna des del menú; queda com a última columna i **s'hi pot deixar anar sense mostrar-la**; «Show empty groups» | Agrupar per estat, projecte, prioritat, cicle…; carrils com a segona dimensió; `T` plega carrils | No documentat | Filtres de vista; columnes concretes | Per equip; vistes personalitzades |
| Trello | Arrossegar; `,` `.` al final de la llista veïna, `<` `>` a dalt *(extracte de trello.com/shortcuts)* | Manual; **sense drecera per pujar/baixar** dins la llista (fòrum) | Arxivar llistes/targetes (no consultat en detall) | No (llistes = columnes) | No consultat | `Q` «les meves», `F` filtre, `X` neteja | Un tauler |
| GitHub Projects | Arrossegar una o diverses; el valor del camp canvia | Ordenat per camps **o** manual: «When a board is sorted, you cannot manually reorder items within a column» | Triar quines columnes es mostren | «Group by» = seccions horitzontals; «Slice» per filtrar | Límit per columna **orientatiu**: ressalta, no impedeix | Filtre de vista, slice panel | Transversal: el projecte agrupa issues de diversos repos |
| Asana | Arrossegar (diverses amb `Ctrl/Cmd`+clic); teclat des del 18-05-2026: fletxes per navegar, `Espai`+`←/→` per canviar de columna | Manual arrossegant; **reordenar amb teclat encara no** | Plegar columnes, estat desat (també a My Tasks) | No documentat | No documentat | Filtres de vista | Per projecte i «My Tasks» |
| Notion | Arrossegar | Manual arrossegant; columnes ordenables «Manual» | Ocultar grups (icona d'ull), «Hide empty groups» | `sub_group_by` (carrils) | No | Filtres i ordenacions de vista | Base de dades |
| Plane | Arrossegar (canvia l'estat) | «Order by»: Manual, Last Created, Last Updated, Start Date, Due Date, Priority | «Show empty groups» (detall NO VERIFICAT) | «Sub-group by»: estat, prioritat, assignats… | No documentat | Filtres de vista | Per projecte; vistes d'espai NO VERIFICAT |
| Taiga | Arrossegar | Manual | Plegar columna o carril sencer (fòrum) | Swimlanes (cap per defecte) | `wip_limit` per estat i per carril; **avisa, no bloqueja** | No consultat | Per projecte |

Notes:
- Jira: el tauler «modernitzat» dels espais team-managed és GA des de l'agost del 2026; als company-managed es
  desplega a la tardor del 2026. Les funcions citades surten de l'anunci de Jira Releases (27-07-2026) i de
  l'extracte de l'article d'Atlassian Community (llegible només com a títol).
- Jira: les dreceres `n`/`p`/`s`+`t` surten de la documentació antiga de Jira Agile (Server) i d'un fil de la
  comunitat; no s'han pogut confirmar a la pàgina actual de dreceres de Jira Cloud (truncada a la lectura).

## El «minimapa» (què existeix de debò)

**Conclusió: Jira no té minimapa de tauler.** Cerques fetes: documentació de suport de Jira Cloud (taulers business i
software), anunci del tauler nou (Jira Releases, 27-07-2026: «No more work item limits», plegar columnes i carrils,
subtasques, edició en línia, vistes desades; cap minimapa ni vista general), tiquets públics de desplaçament
(JRACLOUD-86395, JSWCLOUD-21882, JRACLOUD-91307, JRASERVER-70031) i Atlassian Community amb «minimap»,
«mini-map», «board overview». Cap resultat.

El que sí existeix a Jira:

1. **Barra de desplaçament horitzontal nativa.** Atlassian (Eoin, Jira Software, març 2024, a JRACLOUD-86395):
   als team-managed les columnes tenen amplada fixa i el tauler es desplaça quan no hi caben; als company-managed les
   columnes s'encongeixen fins a una amplada mínima i llavors apareix el desplaçament. «No current plans» per fer-lo
   configurable. El tiquet (obert el 2015, 251 vots) continua «In Progress» el novembre del 2026. A Server 8.1+ la
   barra apareix quan hi ha massa columnes (KB d'Atlassian); JRASERVER-70031 es queixa que només surt **al peu de la
   pàgina** (cal baixar-hi per fer-la servir) — probablement el que algú recorda com «la barra de sota».
2. **Columnes i carrils plegables** al tauler nou (2026); la petició JRACLOUD-85706 (2019, 380 vots) segueix «In
   Progress».
3. **Paginació en desplaçar** («columns, swimlanes, and work items paginate as you scroll»).

Equivalents propers fora de Jira:

- **Minimap de VS Code**: «A Minimap (code outline) gives you a high-level overview of your source code»; «You can
  select or drag the shaded area to quickly jump to different sections». És el model visual del que demana el
  propietari (franja en miniatura + àrea ombrejada = el que es veu). La documentació no en descriu cap ús amb teclat.
- **Asana**: no té drecera de desplaçament horitzontal i reconeix que navegar entre columnes plegades «not yet
  smooth» (fil d'anunci del maig del 2026).

**Patró accessible que encaixa.** Un rectangle que es desplaça sobre una franja i controla el desplaçament d'una altra
àrea és semànticament un `scrollbar` (WAI-ARIA 1.2). Requisits (MDN): `aria-controls` i `aria-valuenow` obligatoris;
`aria-valuemin`/`aria-valuemax` per defecte 0 i 100; `aria-orientation` per defecte **vertical** (cal posar
`horizontal`); teclat: `←`/`→` mouen proporcionalment, `Re Pàg`/`Av Pàg`/`Espai` una amplada de vista, i
recomanació explícita: «It is always best to use native scroll bars». Alternativa: `slider` (APG: fletxes un pas,
`Inici`/`Fi` primer/últim, `Re Pàg`/`Av Pàg` opcional, `aria-valuetext` llegible). Però la WCAG 2.5.7 obliga que
arrossegar el rectangle tingui una alternativa d'un sol punter: **clicar una columna de la miniatura per anar-hi**.
Proposta concreta a la secció final.

## Arrossegar accessible i alternatives de teclat

**WCAG 2.2 · 2.5.7 Dragging Movements (AA).** Tota funció d'arrossegar ha de tenir un mode «single pointer». L'exemple
oficial és un tauler de tasques: «also provides an additional pop-up menu after tapping or clicking on items». I:
«achieving keyboard equivalence for a dragging operation does not automatically meet this success criterion» — un
equivalent de teclat només compta si també és clicable.

**Atlassian · Pragmatic drag and drop, accessibility guidelines.**
- Cada element arrossegable porta un botó «More (...)» que obre un menú en línia amb els resultats possibles; si
  moure és l'única acció, el mànec es pot convertir en botó de menú. Un sol botó d'acció per element.
- Noms accessibles amb l'element: «Move task 'clean dishes' to top of backlog».
- Si un resultat necessita més dades, el menú obre un modal amb formulari.
- **Desaconsella les fletxes** com a mecanisme principal (comportament poc clar sense vista, canvis de mode de JAWS,
  cost d'implementació): millor botons, menús i formularis.
- Regió viva amb el nom de l'element i la posició antiga i nova; tornar el focus al disparador, i si l'element es
  torna a muntar en un pare nou, restaurar-lo a mà.

**dnd-kit (React, `@dnd-kit/core`).** Sensor de teclat per defecte: `Espai`/`Enter` agafa i deixa, fletxes mouen (25
px per defecte; el preset sortable salta a l'element veí), `Esc` cancel·la; anuncis configurables («Picked up
draggable item…») en una regió viva fora de pantalla. Recomana no canviar les tecles sense mantenir `Enter`/`Espai`.
Per a `@dnd-kit/vue` (0.5.x) només s'han trobat miralls de tercers de la documentació: NO VERIFICAT.

**Asana (2026)**: moure amb `Espai`+fletxa sense menú — compleix teclat però, segons la WCAG, no 2.5.7 per si sol.

**Tàctil.** Atlassian diu que Pragmatic drag and drop té «Full feature support in Firefox, Safari, and Chrome, iOS and
Android» (sobre l'HTML5 natiu), sense més detall. Els informes públics (issues de projectes de tercers, no
documentació de WebKit) coincideixen en el conflicte pulsació llarga vs desplaçament a iOS Safari: el desplaçament
cancel·la l'arrossegament, `pointercancel` sense `touchend`, selecció de text i *callout*; solucions habituals
`touch-action: none` només al mànec i `-webkit-touch-callout: none`. SortableJS ofereix `delay` +
`delayOnTouchOnly` + `touchStartThreshold` per al mateix problema. Conclusió pràctica: al mòbil, el menú és el camí
principal.

**WCAG relacionades** (per a la proposta): 2.4.11 Focus Not Obscured (un minimapa enganxat a baix no pot tapar la
targeta enfocada), 2.5.8 Target Size (24×24 px als botons «Mou…» i a les columnes del minimapa) i 2.1.4 Character
Key Shortcuts (si s'afegissin dreceres d'una tecla com Trello, s'han de poder desactivar o remapejar).

## Biblioteques (amb llicència real de cada paquet)

Dades del registre npm (`npm view`, 2026-11-18). Mida: `bun build --minify` d'un fitxer que només reexporta l'API
indicada, amb dependències incloses i `vue` extern, comprimit `gzip -9` (mesura pròpia; no coincideix amb les xifres
dels autors, que compten només el nucli).

| Paquet | Versió (publicada) | Llicència | Dependències que s'envien (llicència) | Vue 3 | Mida mesurada |
|--------|--------------------|-----------|---------------------------------------|-------|---------------|
| `@atlaskit/pragmatic-drag-and-drop` | 4.0.0 (2026-09-24) | Apache-2.0 | `raf-schd` (MIT), `bind-event-listener` (MIT), `@babel/runtime` ^7 (MIT) | Agnòstica («Works with any frontend framework») | adaptador d'elements: 23,5 kB min / 7,5 kB gz (Atlassian diu «~4.7kB core») |
| `@atlaskit/pragmatic-drag-and-drop-auto-scroll` | 3.2.1 (2026-09-24) | Apache-2.0 | nucli + `@babel/runtime` | Agnòstica | nucli + auto-scroll + live-region: 34,7 kB min / 10,5 kB gz |
| `@atlaskit/pragmatic-drag-and-drop-live-region` | 2.1.0 (2026-08-29) | Apache-2.0 | `@babel/runtime` | Agnòstica | (inclòs a la fila anterior) |
| `sortablejs` | 1.15.7 (2026-02-11) | MIT | cap | Agnòstica (DOM) | 37,7 kB min / 13,0 kB gz |
| `vue-draggable-plus` | 0.6.1 (2026-01-11) | MIT | `sortablejs` (MIT), `@types/sortablejs` (MIT, només tipus) | Sí (Vue ≥ 3 o 2.7) | 42,3 kB min / 15,1 kB gz |
| `@dnd-kit/vue` | 0.5.3 (2026-10-31) | MIT | `@dnd-kit/dom`, `abstract`, `state`, `geometry`, `collision` (MIT), `@preact/signals-core` (MIT), `tslib` (0BSD) | Sí (peer `vue` ^3.5) | no mesurada |
| `@dnd-kit/core` | 6.3.1 (2024-12) | MIT | — | **No: només React** (peer `react`) | — |
| `@vue-dnd-kit/core` | 3.1.0 (2026-11-06) | MIT | `@vueuse/core` | Sí | — (versió de **menys de dues setmanes**: descartada per la regla de versions) |

Observacions:
- **Pragmatic drag and drop**: fet per Atlassian, «powering… Trello, Jira and Confluence»; el repositori de GitHub és
  un mirall que **no accepta contribucions** i se sincronitza un cop al dia; publica sovint (2.0.1 al juny, 4.0.0 al
  setembre del 2026: dues versions majors en tres mesos). No està marcat com a obsolet a npm. Fa servir l'HTML5 natiu
  (com el pipeline), afegeix auto-scroll a prop de les vores i un `announce()` per a la regió viva. No aporta teclat:
  la seva pròpia guia diu fer un menú.
- **SortableJS / vue-draggable-plus**: el README de SortableJS no esmenta teclat ni accessibilitat; té auto-scroll
  com a plugin i opcions per al tàctil. `vue-draggable-plus`: 101 issues obertes, sense *releases* a GitHub, última
  versió el gener del 2026.
- **dnd-kit**: el paquet madur (`@dnd-kit/core`) és React; la línia nova agnòstica (`@dnd-kit/dom` + `@dnd-kit/vue`)
  és 0.x i porta un runtime de senyals (Preact) propi. Té el millor sensor de teclat, però la WCAG 2.5.7 igualment
  demana el menú.
- Cap paquet de la taula és GPL ni MPL. (Plane és AGPL i Taiga MPL, però només s'han estudiat com a producte, no com
  a codi.)

## Trampes conegudes

1. **Prometre «el minimapa de Jira».** No existeix; cal descriure el que es construeix pel que fa (vista general
   amb totes les columnes que desplaça el tauler).
2. **Teclat ≠ 2.5.7.** Fletxes o `Espai`+fletxa (Asana, dnd-kit) no substitueixen un menú clicable.
3. **Ordenació i reordenació alhora.** Si la columna està ordenada per prioritat/venciment, deixar anar a mitja
   columna confon; GitHub ho prohibeix i Linear fa que el tauler segueixi l'ordre de la vista.
4. **Columna «done» infinita.** Jira hi té «done-item clearing»; sense límit, el tauler es torna lent i inútil.
5. **Focus perdut.** La targeta es torna a muntar en una altra columna: cal restaurar el focus a mà (guia d'Atlassian).
6. **Minimapa enganxat que tapa el focus** (2.4.11): cal `scroll-padding-bottom` igual a la seva alçada.
7. **`role="scrollbar"` mal configurat**: orientació per defecte vertical i dos atributs obligatoris; si es fa, ha de
   respondre a les tecles; MDN recomana la barra nativa. Amagar la barra nativa per posar el minimapa empitjora.
8. **Tàctil**: pulsació llarga vs desplaçament a iOS (cancel·lacions sense `touchend`, selecció de text).
9. **WIP que bloqueja.** Cap eina estudiada el fa bloquejant; un límit dur trencaria API i agents.
10. **Dreceres d'una tecla** (Trello) xoquen amb 2.1.4 si no es poden desactivar.
11. **Concurrència**: un drop amb `version` antiga ha de rebre 409 `stale`, tornar la targeta lloc i anunciar-ho.
12. **Tauler transversal**: si mostra tasques de diversos projectes, ha de passar pel mateix filtre de visibilitat
    del servei (àrees privades, àrea personal invisible), no pel navegador.

## Proposta per a Whitespring

Totes les propostes són **INICIAL** (per confirmar als tiquets 02–04).

**On viu el tauler.** Un sol component de tauler alimentat per un endpoint de servei, a dos llocs: la pestanya
«Tauler» del projecte (substitueix el selector per targeta actual) i una vista «Tauler» a la llista global de tasques
amb filtres (projecte, persona, «les meves»), com fan Jira company-managed i GitHub Projects. El servei aplica els
permisos i la visibilitat de les àrees. Endpoint de lectura, p. ex. `GET /api/v1/tasks/board?projectId=&assigneeId=`,
que retorna les 7 columnes amb comptador i les primeres N targetes per columna (paginades), perquè un agent vegi el
mateix que la UI. Moure = la ruta d'estat que ja existeix (amb `version`, idempotent, auditada,
`task.status_changed`).

**Columnes.** Les 7 en l'ordre del cicle: `pending`, `ready`, `in_progress`, `blocked`, `in_review`, `done`,
`cancelled`. `done` i `cancelled` **plegades per defecte** (capçalera estreta amb nom i comptador; continuen sent
destí del drop i de «Mou…»), com Linear i Jira. A la columna `done` es mostren només les tancades recentment (p. ex.
14 dies) amb «Mostra'n més», en lloc d'amagar-les del tot com ara. WIP: FUTUR; si s'hi entra, orientatiu com GitHub i
Jira.

**Ordre dins la columna.** Sense ordre manual a la v0.13: ordre fix calculat al servei (prioritat, després venciment,
després darrera actualització). Deixar anar a qualsevol punt de la columna canvia l'estat, no la posició (com GitHub
amb taulers ordenats). Si més endavant cal rang manual, camp de rang tipus «fractional index» (el patró del `Rank` de
Jira): FUTUR, decisió pròpia.

**Moviment.**
- Ratolí: HTML5 natiu, com `PipelineBoard.vue`; columna destí ressaltada no només per color (vora + text «Deixa anar
  a En revisió»); autodesplaçament propi i petit en `dragover` a prop de les vores del contenidor.
- Teclat, punter sense arrossegar i tàctil: botó «Mou…» a cada targeta (nom accessible «Mou la tasca "X"»), menú amb
  els altres 6 estats; regió viva «"X" moguda de Preparada a En curs»; focus de tornada a la targeta a la columna
  nova. Clicar el títol obre la fitxa (URL). `done`/`cancelled` mantenen el diàleg actual d'aturar el temporitzador,
  igual des del drop que des del menú.
- Sense dreceres d'una tecla a la v0.13 (2.1.4); si s'afegeixen, a la paleta d'ordres.
- Error 409 `stale`: la targeta torna al lloc, avís i recàrrega de la columna.

**Minimapa i el seu patró ARIA.** Franja enganxada sota el tauler amb una miniatura per estat (amplada proporcional a
la columna real, nom curt i comptador, color de l'estat més text) i un rectangle que marca la part visible.
- Punter: arrossegar el rectangle desplaça el tauler (sincronitzat amb `scrollLeft`); **clicar una miniatura hi
  salta** (alternativa d'un sol punter, 2.5.7).
- Accessible: un `<nav aria-label="Vista general del tauler">` amb **un botó per estat** («Ves a En revisió, 4
  tasques», mínim 24 px d'alt): desplaça la columna a la vista i porta el focus a la seva capçalera. El rectangle
  arrossegable és una millora només de punter (`aria-hidden="true"`, fora de l'ordre de tabulació), perquè la mateixa
  funció ja és accessible per botons, per la barra nativa (que **no** s'amaga) i pel contenidor del tauler enfocable
  (`tabindex="0"`, `role="region"` amb nom) que es desplaça amb les fletxes del navegador. Així s'evita mantenir un
  `role="scrollbar"` fet a mà. Si el propietari vol que el rectangle sigui un control de teclat, aleshores
  `role="scrollbar"`, `aria-orientation="horizontal"`, `aria-controls` al tauler, `aria-valuenow` 0–100,
  `aria-valuetext` «Es veuen de En curs a En revisió», `←`/`→` per columna i `Re Pàg`/`Av Pàg`/`Inici`/`Fi`.
- 2.4.11: `scroll-padding-bottom` del tauler igual a l'alçada de la franja. Només es mostra si hi ha desbordament
  horitzontal.

**Mòbil (< 768 px).** Sense columnes de costat: una columna cada cop, i el minimapa es converteix en una barra de
pestanyes d'estat amb comptadors (el mateix `nav`). Moure només amb «Mou…»; `draggable` només amb `(pointer: fine)`
per evitar el conflicte pulsació llarga / desplaçament.

**Biblioteca: no cal.** El pipeline ja demostra el patró amb HTML5 natiu i el que la WCAG demana (menú, anunci, focus)
s'ha de fer igualment a mà amb qualsevol biblioteca. Si l'autodesplaçament propi o el tàctil donen problemes a les
proves e2e, la candidata és `@atlaskit/pragmatic-drag-and-drop` 4.0.0 + `-auto-scroll` 3.2.1 (Apache-2.0, dependències
MIT, ~10,5 kB gz amb live-region, mateix model natiu); cal afegir-la a `NOTICE`. Descartades: `@dnd-kit/core` (React),
`@dnd-kit/vue` (0.x), `vue-draggable-plus` (manteniment fluix, sense teclat), `@vue-dnd-kit/core` (massa nova).

## Fonts

Consultades el 2026-11-18.

Jira / Atlassian
- JRACLOUD-86395 «Software project board horizontal scrolling» (comentari d'Atlassian, març 2024):
  https://jira.atlassian.com/browse/JSWCLOUD-12539 (redirigeix a JRACLOUD-86395)
- JRACLOUD-85706 «Able to collapse columns on Kanban and Scrum boards»: https://jira.atlassian.com/browse/JRACLOUD-85706
- JSWCLOUD-21882 «Disable horizontal scrollbar on board»: https://jira.atlassian.com/browse/JSWCLOUD-21882
- JRASERVER-70031 barra només al peu de la pàgina: https://jira.atlassian.com/browse/JRASERVER-70031
- KB «Disable horizontal scroll bar in kanban boards» (Server 8.1+):
  https://support.atlassian.com/jira/kb/disable-horizontal-scroll-bar-in-kanban-boards/
- Jira Releases, «A faster, more flexible board for software teams» (27-07-2026):
  https://jirareleases.atlassian.com/announcements/a-faster-more-flexible-board-for-software-teams-1
- «Jira boards are getting an upgrade» *(extracte)*:
  https://community.atlassian.com/forums/Jira-articles/Upcoming-Changes-to-Software-Boards-in-Team-Managed-Spaces/ba-p/3240014
- «Modernising the Jira board in company-managed spaces» *(extracte)*:
  https://community.atlassian.com/forums/Jira-articles/Early-Access-Program-now-open-for-modernised-boards-Company/ba-p/3275952
- Moure a dalt/baix de la columna des del menú de la targeta:
  https://support.atlassian.com/jira-software-cloud/docs/move-or-transition-issues-in-an-active-sprint/
- Dreceres antigues de Jira Agile: https://confluence.atlassian.com/display/AGILE066/Using+Keyboard+Shortcuts
- Límits de columna (team-managed):
  https://support.atlassian.com/jira-software-cloud/docs/manage-columns-with-multiple-statuses-in-a-team-managed-project/
- Filtres de tauler i diversos projectes: https://support.atlassian.com/jira-software-cloud/docs/configure-filters/ ·
  https://support.atlassian.com/jira-software-cloud/docs/example-jql-queries-for-board-filters/
- Pragmatic drag and drop, accessibilitat:
  https://atlassian.design/components/pragmatic-drag-and-drop/accessibility-guidelines/
- Pragmatic drag and drop, repositori: https://github.com/atlassian/pragmatic-drag-and-drop

Altres eines
- Linear, board layout: https://linear.app/docs/board-layout
- Trello, dreceres *(extracte; la pàgina no es deixa llegir)*: https://trello.com/shortcuts · sense drecera per
  pujar/baixar (fòrum):
  https://community.atlassian.com/forums/Trello-questions/Can-Trello-implement-keyboard-shortcuts-for-moving-a-card-up-and/qaq-p/3133848
- GitHub Projects, board layout:
  https://docs.github.com/en/issues/planning-and-tracking-with-projects/customizing-views-in-your-project/customizing-the-board-layout
- Asana, navegació amb teclat al tauler (fòrum, 18-05-2026): https://forum.asana.com/t/board-view-meet-keyboard-navigation/1140727
- Asana, plegar columnes (fòrum): https://forum.asana.com/t/ability-to-collapse-hide-columns-sections-in-board-view/5621
- Asana, guia de Boards: https://www2.asana.com/guide/help/views/boards
- Notion, Board view: https://www.notion.com/help/boards · API de vistes:
  https://developers.notion.com/guides/data-apis/working-with-views
- Plane, layouts: https://docs.plane.so/core-concepts/issues/layouts · display options:
  https://docs.plane.so/core-concepts/issues/display-options
- Taiga, mòdul Kanban (comunitat): https://community.taiga.io/t/the-5-min-kanban-module-overview/122 · API
  (`wip_limit`): https://docs.taiga.io/api.html
- VS Code, Minimap: https://code.visualstudio.com/docs/getstarted/userinterface

Accessibilitat
- WCAG 2.2, Understanding 2.5.7 Dragging Movements: https://www.w3.org/WAI/WCAG22/Understanding/dragging.html
- MDN, ARIA `scrollbar` role:
  https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/scrollbar_role
- WAI-ARIA APG, Slider pattern: https://www.w3.org/WAI/ARIA/apg/patterns/slider/
- dnd-kit, accessibilitat (React): https://dndkit.com/guides/accessibility
- Tàctil a iOS (issues de tercers, no normatius): https://github.com/cybersemics/em/pull/6282 ·
  https://github.com/gefenrose/mellow-planner/pull/6 · https://github.com/Programbeginner2120/TaskFlow/pull/81

Biblioteques
- Registre npm (`npm view <paquet> version license dependencies time`), 2026-11-18, per a tots els paquets de la taula.
- SortableJS: https://github.com/SortableJS/Sortable · vue-draggable-plus: https://github.com/Alfred-Skyblue/vue-draggable-plus
- dnd-kit: https://github.com/clauderic/dnd-kit

No verificat: dreceres actuals de Jira Cloud al tauler; comportament exacte de «Show empty groups» i de les vistes
d'espai de Plane; dreceres de Trello a la pàgina oficial (només extracte); documentació oficial de `@dnd-kit/vue`;
comportament real de l'HTML5 natiu amb el dit a iOS/Android (cal provar-ho a les e2e o en un dispositiu).
