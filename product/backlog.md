# Backlog del propietari

Peticions apuntades per atacar després, encara sense pathfinder. Cada una passa a un mapa a `product/plans/` quan
toqui. Ordre d'arribada, no de prioritat.

## 2026-11-17

1. **Editor de descripcions tipus Notion** a tasques i tiquets: blocs, menú `/`, i una opció de `/` per cridar un
   agent d'IA. Primer, recerca d'una biblioteca lliure (MIT/BSD/Apache/ISC, res de GPL al bundle). Toca la línia «IA
   pròpia fora del MVP» d'AGENTS.md (els agents externs sí, des de la v0.7.0): decidir-ho amb el propietari. La nota
   de la llista ràpida (v0.11.0) en podria fer servir el mateix. El propietari el vol com a pathfinder just després
   de `quick-list-goals`.
   → Fet a la v0.12.0 ([mapa `block-editor`](plans/block-editor/map.md), publicada 2026-11-18). El tauler per estat (punt 6) continua pendent.
2. **Hores d'una tasca repartides per dies:** posar el total d'hores d'una tasca i repartir-les en dies.
   → Fet a la v0.14.0 ([mapa `task-hours-by-day`](plans/task-hours-by-day/map.md), publicada 2026-11-19): registrar temps oblidat repartit en dies.
3. **Calendari de planificació més maco:** canviar el widget per un de lliure (OSS), bonic i molt fàcil de fer
   servir.
4. **Crear arrossegant al calendari:** arrossegar sobre una franja buida crea el bloc o l'esdeveniment directament,
   com a Google Calendar.
   → Punts 3 i 4 fets a la v0.15.0 ([mapa `planning-calendar`](plans/planning-calendar/map.md), publicada 2026-11-20): graella pròpia millorada (cap biblioteca lliure feia el teclat) i crear arrossegant, amb un clic o amb el teclat.
5. **Canviar l'àrea d'un projecte des de la UI:** l'API ja ho fa (`PATCH /api/v1/projects/{id}` amb `areaId`; a una
   àrea personal en treu els participants), però la fitxa del projecte no ho ofereix. Petit: falta el camp i el
   diàleg d'avís.
   → Fet a la v0.16.0 ([mapa `project-area`](plans/project-area/map.md), publicada 2026-11-23): «Mou a una altra àrea…» amb un resum del servidor. No era tan petit: moure no s'auditava i podia amagar feina d'altres persones.
6. **Tasques en tauler per estat:** moure-les arrossegant d'un estat a un altre; clicar-les per obrir-les i
   afegir-hi més coses (amb l'editor del punt 1); i, a sota, un minimapa com el de Jira amb tots els estats que, en
   arrossegar-lo, desplaça el tauler real (per a qui no té trackpad). Alternativa de teclat obligatòria.
   → Fet a la v0.13.0 ([mapa `task-board`](plans/task-board/map.md), publicada 2026-11-18).
