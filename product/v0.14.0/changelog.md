# Changelog — v0.14.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-19).

## [0.14.0] — sense publicar

### Added

- Afegir temps fet repartit per dies: des de la fitxa de tasca i des de Temps, el temps oblidat d'una tasca es reparteix en dies amb l'hora d'inici proposada sola, i es desa tot o res després d'una vista prèvia ([brief](../features/task-hours-by-day.md)).
- Inici de jornada (OR-1): a Configuració → General, l'admin fixa l'hora d'inici de la jornada de l'empresa (09:00 per defecte), i cada persona en pot posar una de pròpia a Configuració → Temps. Només serveix per proposar on va el temps afegit després en un dia buit: no és cap horari. A l'API, `workdayStart` a `/settings` i a `/me`, i `PATCH /api/v1/me/preferences`. Migració 0037, no destructiva.
- Servei i API del lot (OR-2): `POST /api/v1/time-entries/batch` afegeix el temps oblidat d'una tasca, una fila per dia. Cada fila sense hora va al final de l'última sessió d'aquell dia, i si no hi cap, al primer forat a partir de l'inici de jornada. En un dia buit va a l'inici de jornada, i avui mai passa de l'hora actual. Res es parteix ni es mou a un altre dia: una fila que no hi cap torna el motiu (`no_gap` amb el forat més gran, `crosses_midnight`, `future_interval`, `overlap`). Amb `preview: true` no escriu res. Sense, ho afegeix tot o res (409 `batch_rejected`), torna a calcular les hores per si el temps ha canviat, i accepta `Idempotency-Key`. Per a una altra persona, el permís, un motiu i l'auditoria de sempre. També és una eina MCP del grup Temps.
- Diàleg «Afegeix temps fet» (OR-3): a la fitxa de tasca (secció «Temps») i a la pàgina Temps (amb un selector de tasca; amb permís, per a la persona que s'està mirant, amb motiu). Té un total opcional amb «Reparteix», una fila per dia (dia, durada escrita lliure com `2h`, `2:30` o `1.5`, i inici opcional) i «Afegeix un dia». Sota cada fila es veu on anirà («Anirà de 10:00 a 12:00.») o per què no hi cap, abans de desar. Si el total no quadra, ho diu. Es desa tot o res, també amb Ctrl/⌘+Retorn, i les hores de la fitxa i de la setmana s'actualitzen.
- Accessibilitat (OR-4): el diàleg «Afegeix temps fet» buit, amb les files repartides i amb una fila que no hi cap passa axe sense violacions, a escriptori i a mòbil, en clar i en fosc. Tot el recorregut (obrir-lo des de la fitxa, repartir un total en dos dies, corregir una fila que no hi cap, desar amb Ctrl/⌘+Retorn i tornar al botó) es pot fer només amb el teclat i amb el focus visible.

### Changed

- A Temps, «Afegeix temps fet» va al costat d'«Afegeix una sessió». Configuració té una secció pròpia nova, «Temps».
- Documentació (OR-5): `docs/` descriu el temps afegit de cop i l'inici de jornada (spec de producte, model de dades, permisos, integracions, decisions, desplegament i verificació).

### Notes

- Migració 0037, no destructiva. Sense variable d'entorn ni dependència noves. Dues rutes noves: `POST /api/v1/time-entries/batch` i `PATCH /api/v1/me/preferences` (226 camins a l'OpenAPI).
- Proves: `bun run test` 402/402 i `bun run test:e2e` 513 en verd (5 omeses a propòsit per mida de pantalla), tipus nets.
- `tests/calendar-pull.test.ts › moving the event…` falla de tant en tant quan s'executa després d'un altre fitxer de proves; ja passava abans d'aquesta versió.
