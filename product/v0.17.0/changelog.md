# Changelog — v0.17.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-23).

## [0.17.0] — sense publicar

### Added

- Tancament del mes: a Economia → «Tancament», per a cada mes i client, què s'hauria de facturar, tancar-ho perquè no
  canviï, marcar-ho enviat i exportar-ho en CSV per a Akaunting ([brief](../features/month-close.md)).
- Càlcul i lectura (OR-1): `GET /api/v1/month-closes?month=` i `GET /api/v1/month-closes/group` diuen, per client,
  societat i moneda, les hores facturables valorades amb el preu del seu dia, l'import del mes dels projectes de preu
  tancat (acordat, ja enviat i pendent), els costos repercutibles i què impedeix tancar. `PUT
  /api/v1/month-closes/fixed-amounts` posa l'import del mes amb un motiu. Els costos directes tenen la marca
  «repercutible» (`PATCH /api/v1/projects/{id}/direct-costs/{costId}`).
- Tancar, reobrir i enviat (OR-2): `POST /api/v1/month-closes/close` (amb `preview` per veure-ho abans) congela les
  línies del mes i bloqueja les sessions, els costos i els preus que hi entren (`409 period_locked`). Reobrir demana un
  motiu i només ho pot fer una persona. «Enviat» guarda, si es vol, la referència i la data de la factura externa, i
  es pot desfer. Les sessions diuen si són d'un mes tancat (`locked`).
- Exportació (OR-3): `GET /api/v1/exports/month-closes/{id}/lines.csv` (una línia per concepte i projecte, imports
  nets, sense impostos ni número de factura) i `…/detail.csv` (cada sessió facturable amb l'arrodoniment i l'import).
- Pantalla (OR-4): Economia té la pestanya «Tancament»: el mes anterior per defecte, una fila per client, societat i
  moneda amb el total, l'estat i què impedeix tancar; el detall amb les hores, l'import del mes de preu tancat, els
  costos i les accions (tancar, exportar, marcar enviat, desfer-ho, reobrir). Els costos directes tenen la casella
  «Repercutible al client». A Temps, les sessions d'un mes tancat porten un candau i ja no s'editen.
- Avisos (OR-5): el primer dia laborable del mes, a qui té permís financer, quants tancaments del mes anterior queden
  per fer; a cada persona amb sessions per revisar d'aquell mes, que les revisi. Una sola vegada, sense imports.
- Accessibilitat (OR-6): la pestanya, el detall i els diàlegs passen axe sense violacions a escriptori i a mòbil, en
  clar i en fosc, i tot el recorregut es pot fer només amb el teclat.

### Changed

- Les rutes que escriuen sessions, costos, preus per hora, facturació o el client d'un projecte poden respondre
  `409 period_locked` si toquen un mes tancat (consta a l'OpenAPI i a les eines MCP).
- Ronda de revisió: un mes tancat desa els instants i el fus amb què es va tancar (canviar el fus no hi mou res); els
  canvis de preu, de facturació i de grup es fan en ordre amb el tancament; d'un projecte que no veus, el tancament no
  en mostra cap text.

### Notes

- Migració 0038 (`direct_costs.rebillable` i tres taules noves), sense canvis a les dades existents. Cap variable
  d'entorn ni dependència noves. 235 camins a l'OpenAPI. Dos tipus d'avís nous: `month_close_due` i
  `month_close_review`.
