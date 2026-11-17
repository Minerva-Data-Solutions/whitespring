# Changelog — v0.11.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-17).

## [0.11.0] — 2026-11-17

### Added

- Llista ràpida i objectius: a Avui, una llista privada de coses petites per dia que s'arrossega sola, es repeteix i es pot convertir en tasca, i objectius setmanals o mensuals d'empresa o personals amb progrés, tancament i resum de cada període ([brief](../features/quick-list-goals.md)).
- Llista ràpida a Avui (OR-1): sota el temporitzador, una llista privada (ningú més la veu, tampoc l'administració) per apuntar coses petites amb una línia i Retorn, amb dia opcional, nota i enllaç a un client o projecte. El que no s'ha fet passa sol a avui amb «arrossegat N dies»; als 5 dies va a «Cal decidir» (planificar, sense dia o eliminar). Avui desplegat, els 7 dies següents, «més endavant» i «sense dia» plegats. Es reordena arrossegant o amb Alt+↑↓ i es mou de dia amb «Mou…». Els fets queden ratllats al seu dia i es consulten a «Fets». API `/api/v1/quick-list`, `/quick-items`. Migració 0031.
- Repeticions (OR-2): un element es pot repetir cada dia, els dies laborables, cada setmana (dies triats), cada mes (un dia o l'últim), cada trimestre o cada any, sempre «cada N». Només n'hi ha una d'oberta alhora: si no es fa, la següent la substitueix i queda com a «no feta» a l'historial, sense apilar-se ni anar a «Cal decidir». La de l'endemà surt com a «prevista». Editar pot aplicar-se a les repeticions següents; es pot aturar o esborrar només una o tota la repetició. API `/api/v1/quick-series`. Migració 0032.
- Objectius (OR-3): pàgina «Objectius» al menú amb els de la setmana o del mes (fletxes per anar endavant i enrere, filtre empresa / personals) i els que queden per tancar. Un objectiu és d'empresa (el veu tot l'equip, amb un responsable) o personal (només el veus tu), i es mesura amb un comptador amb meta (+1), amb els elements de la llista i les tasques que s'hi vinculen, o com a fet / no fet; sense res per mesurar no mostra 0 %. En acabar el període queda «per tancar» i el responsable el tanca a mà (assolit, parcial, no assolit, descartat) o el porta al període següent amb el que quedi obert. Es pot repetir cada setmana o cada mes. A Avui, una franja amb els meus objectius actius (plegada al mòbil). Els elements de la llista es poden vincular a un objectiu i les tasques també (des de la fitxa de l'objectiu). API `/api/v1/goals`. Migració 0033.
- Convertir en tasca i resum de període (OR-4): un element de la llista es converteix en tasca d'un projecte (títol, nota com a descripció, persona i venciment) i queda fet. Cada setmana i cada mes tenen un resum d'empresa (objectius i resultat) i un de personal (els meus objectius i la meva llista: fets, repeticions no fetes, esperant una decisió), separats; es veuen a Objectius en mirar un període passat i, el dilluns i el dia 1, en una targeta a Avui que es pot tancar. Sense correu. API `/api/v1/quick-items/{id}/convert`, `/goals/summary`. Migració 0034.
- Agents, avisos i automatitzacions (OR-5): els assistents que connectes (OAuth o token personal) treballen la teva llista com tu; els agents de l'empresa no hi arriben, però treballen els objectius d'empresa (crear, sumar, vincular tasques) sense poder-los tancar. Grups d'eines MCP `QuickList` i `Goals` (s'activen a part). Avisos «Objectiu per tancar» al responsable i «Objectiu tancat» a l'equip (a l'app i per correu, segons les preferències). Dos esdeveniments nous per a regles d'instal·lació, «un objectiu d'empresa arriba a la meta» i «es tanca un objectiu d'empresa», amb el destinatari «Responsable de l'objectiu» i dues plantilles. Exportació personal de la llista i dels objectius personals (JSON i CSV) des de «Fets».
- Accessibilitat (OR-6): la llista ràpida, «Fets», Objectius i la fitxa d'un objectiu passen axe sense violacions a escriptori i mòbil, en clar i fosc, i el recorregut «afegir, reordenar, moure a demà, fer; crear un objectiu i sumar-hi» es pot fer només amb el teclat. El botó per obrir els camps de l'element nou es diu «Opcions».

### Changed

- Documentació (OR-7): especificació de producte, model de dades, permisos, integracions, decisions i full de ruta al dia; criteris A04, A13, A17, A19 i A20 revisats amb les proves de la llista i els objectius.

### Notes

- Migracions 0031 (llista), 0032 (repeticions), 0033 (objectius, `goal_id` a tasques i elements) i 0034 (conversió en tasca i resums tancats), no destructives. Cap dependència nova.
- Proves: `bun run test` 370/370 i `bun run test:e2e` 442 en verd (4 omeses a propòsit per mida de pantalla), tipus nets.
