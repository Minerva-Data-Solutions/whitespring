# Changelog — v0.13.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-18).

## [0.13.0] — sense publicar

### Added

- Tauler de tasques per estat: al projecte i a Tasques, amb filtres, moure arrossegant o amb «Mou…», i un minimapa per desplaçar-lo ([brief](../features/task-board.md)).
- Servei i API del tauler (OR-1): `GET /api/v1/task-board` torna les set columnes per estat, cadascuna amb el seu comptador i fins a 200 targetes ordenades per prioritat, venciment i última actualització. Feta i Cancel·lada porten les dels últims 14 dies. Cada targeta porta la persona, el venciment i si està vençuda, el projecte, les hores contra l'estimació, les subtasques fetes del total i l'objectiu (si qui consulta el veu). Fa servir els mateixos permisos que la llista, i amb el filtre `mine` es veuen només les tasques pròpies.
- El tauler a la UI (OR-2): a Tasques, un commutador «Llista · Tauler» (queda a l'adreça) amb filtres nous de projecte i persona, a més de «les meves» i la cerca. Al projecte, la pestanya «Tauler» fa servir el mateix component. Hi ha cinc columnes obertes, i Feta i Cancel·lada queden plegades (les de les 2 últimes setmanes) i es despleguen amb un clic. Les targetes porten la persona, el venciment, la prioritat (si és alta o urgent), les hores contra l'estimació, el projecte, les subtasques i l'objectiu. El títol obre la fitxa. De moment, per moure una targeta es fa servir el selector d'estat.
- Moure targetes (OR-3): amb el ratolí, una targeta s'arrossega a una altra columna, que s'il·lumina. Amb el teclat i al mòbil, el menú «Mou…» de cada targeta la porta a qualsevol estat. Cada moviment s'anuncia i el focus segueix la targeta. Si algú l'ha canviada mentrestant, el tauler la mostra on és de debò. Cancel·lar-ne una ofereix «Desfés», i fer-la o cancel·lar-la amb el temporitzador en marxa ofereix aturar-lo.
- Minimapa i mòbil (OR-4): quan el tauler no cap a la pantalla, sota hi surt un minimapa amb les columnes en miniatura (nom, comptador i una ratlleta per tasca, amb les vençudes marcades) i un rectangle de la part visible. Arrossegar el rectangle mou el tauler, i clicar una columna hi salta. Amb el teclat, cada columna és un botó «Ves a En revisió 4: 4 tasques» que hi porta el focus. El minimapa mai tapa el focus. Al mòbil, el tauler mostra una columna alhora amb pestanyes d'estat, que també es fan servir amb les fletxes, i en moure una tasca la vista la segueix.
