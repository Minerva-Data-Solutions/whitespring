# Changelog — v0.13.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-18).

## [0.13.0] — 2026-11-18

### Added

- Tauler de tasques per estat: al projecte i a Tasques, amb filtres, moure arrossegant o amb «Mou…», i un minimapa per desplaçar-lo ([brief](../features/task-board.md)).
- Servei i API del tauler (OR-1): `GET /api/v1/task-board` torna les set columnes per estat, cadascuna amb el seu comptador i fins a 200 targetes ordenades per prioritat, venciment i última actualització. Feta i Cancel·lada porten les dels últims 14 dies. Cada targeta porta la persona, el venciment i si està vençuda, el projecte, les hores contra l'estimació, les subtasques fetes del total i l'objectiu (si qui consulta el veu). Fa servir els mateixos permisos que la llista, i amb el filtre `mine` es veuen només les tasques pròpies.
- El tauler a la UI (OR-2): a Tasques, un commutador «Llista · Tauler» (queda a l'adreça) amb filtres nous de projecte i persona, a més de «les meves» i la cerca. Al projecte, la pestanya «Tauler» fa servir el mateix component. Hi ha cinc columnes obertes, i Feta i Cancel·lada queden plegades (les de les 2 últimes setmanes) i es despleguen amb un clic. Les targetes porten la persona, el venciment, la prioritat (si és alta o urgent), les hores contra l'estimació, el projecte, les subtasques i l'objectiu. El títol obre la fitxa. De moment, per moure una targeta es fa servir el selector d'estat.
- Moure targetes (OR-3): amb el ratolí, una targeta s'arrossega a una altra columna, que s'il·lumina. Amb el teclat i al mòbil, el menú «Mou…» de cada targeta la porta a qualsevol estat. Cada moviment s'anuncia i el focus segueix la targeta. Si algú l'ha canviada mentrestant, el tauler la mostra on és de debò. Cancel·lar-ne una ofereix «Desfés», i fer-la o cancel·lar-la amb el temporitzador en marxa ofereix aturar-lo.
- Minimapa i mòbil (OR-4): quan el tauler no cap a la pantalla, sota hi surt un minimapa amb les columnes en miniatura (nom, comptador i una ratlleta per tasca, amb les vençudes marcades) i un rectangle de la part visible. Arrossegar el rectangle mou el tauler, i clicar una columna hi salta. Amb el teclat, cada columna és un botó «Ves a En revisió 4: 4 tasques» que hi porta el focus. El minimapa mai tapa el focus. Al mòbil, el tauler mostra una columna alhora amb pestanyes d'estat, que també es fan servir amb les fletxes, i en moure una tasca la vista la segueix.
- Accessibilitat (OR-5): el tauler de Tasques i el del projecte, «Mou…» obert, una columna tancada desplegada i el salt amb el minimapa (al mòbil, les pestanyes) passen axe sense violacions, a escriptori i a mòbil, en clar i en fosc. Tot el recorregut (moure una tasca, arribar a la seva columna, obrir la fitxa i tancar-la) es pot fer només amb el teclat i amb el focus visible.

### Changed

- A la pestanya «Tauler» del projecte, el selector d'estat de cada targeta passa a ser el menú «Mou…», i les tasques fetes i cancel·lades són a les seves columnes plegades en lloc d'amagar-se amb «Mostra les acabades» (que es queda a la llista).
- Documentació (OR-6): `docs/` descriu el tauler (spec de producte, permisos, integracions, decisions, desplegament i verificació).

### Notes

- Sense migració, variable d'entorn ni dependència noves. Una ruta nova de només lectura: `GET /api/v1/task-board` (224 camins a l'OpenAPI).
- L'arrossegament amb el ratolí s'ha provat disparant els esdeveniments `drag*`; amb un ratolí real no s'ha automatitzat ni verificat.
- Proves: `bun run test` 382/382 i `bun run test:e2e` 495 en verd (5 omeses a propòsit per mida de pantalla), tipus nets.
