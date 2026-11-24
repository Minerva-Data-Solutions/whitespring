# Changelog — v0.19.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-23).

## [0.19.0] — sense publicar

### Added

- Previsió de capacitat: jornada per dia de la setmana, festius de l'empresa i absències «No disponible», i a
  Planificació una vista «Capacitat» que compara, per persona i setmana, les hores disponibles amb les compromeses
  (blocs i estimació pendent), amb un avís de sobrecàrrega ([brief](../features/capacity.md)).
- Disponibilitat (OR-1): `GET|PUT /api/v1/work-schedules` (jornada de l'empresa o d'una persona, per dia de la setmana,
  des d'una data), `/api/v1/holidays` (festius de l'empresa, també importats de CSV) i `/api/v1/absences` («No
  disponible», per dies o hores, amb una nota que només veu la persona).
- Càlcul (OR-2): `GET /api/v1/capacity` dona, per persona i setmana (de 4 a 8), les hores disponibles, les compromeses
  (blocs i el que queda de les estimacions, repartit fins al venciment) i l'estat (lliure, ple, sobrecarregat,
  desconegut); `GET /api/v1/capacity/{userId}?week=` en dona els dies.
- Configuració (OR-3): a Configuració → Temps, la jornada pròpia, «Quan no hi soc» (amb una nota que només veus tu), la
  jornada de l'empresa i els festius (també enganxant-ne una llista). L'administració pot portar les de qualsevol.
- Vista (OR-4): Planificació → «Capacitat»: per persona i setmana (4, 6 o 8), l'estat en paraules (lliure, ple,
  sobrecarregat +X h, no disponible, desconeguda) i les hores; obrir una setmana en mostra els dies.
- Avisos (OR-5): quan una setmana teva de les properes sis queda sobrecarregada, en reps un avís, una sola vegada.
- Accessibilitat (OR-6): la vista i la configuració passen axe sense violacions a escriptori i a mòbil, en clar i en
  fosc, i la vista es recorre només amb el teclat.
- Docs (OR-7): `docs/` descriu la previsió de capacitat (spec de producte, permisos, integracions, model de dades,
  decisions, desplegament i verificació).

### Changed

- Ronda de revisió: els recomptes de tasques sense venciment o estimació només inclouen les que veus; crear una
  absència accepta `Idempotency-Key`; substituir una jornada demana la seva `version`.

### Notes

- Migració 0040 (`work_schedules`, `holidays`, `absences`), sense canvis a les dades existents. Cap variable d'entorn
  ni dependència noves. 246 camins a l'OpenAPI. Un tipus d'avís nou, `capacity_overload`. Fins que no hi hagi una
  jornada de l'empresa, la capacitat de tothom és «desconeguda».

