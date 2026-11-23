# Changelog — v0.18.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **planificada** (2026-11-23).

## [0.18.0] — sense publicar

### Added

- Bosses d'hores: un tercer tipus de contracte del projecte amb hores incloses cada mes per una quota fixa; el que
  sobra passa al mes següent, les hores de més es facturen al preu per hora, avisos al 80 % i al 100 %, i la quota i
  l'excés entren sols al tancament del mes ([brief](../features/hour-bank.md)).
- Tipus de contracte i condicions (OR-1): `PATCH /api/v1/projects/{id}/billing` admet `hour_bank`;
  `POST /api/v1/projects/{id}/hour-bank/terms` posa les hores i la quota des d'un mes (amb motiu, auditat) i
  `PATCH /api/v1/projects/{id}/hour-bank` la fi. Un mes tancat no es pot tocar. Una bossa pot tenir preus per hora per
  a les hores de més.
- Saldo (OR-2): `GET /api/v1/projects/{id}/hour-bank` dona, mes a mes, les hores incloses, les arrossegades, les
  gastades, les caducades, les de més i les que queden; la quota i l'import de l'excés, amb permís financer. El
  temporitzador diu les hores que queden aquest mes a la bossa.
- Al tancament del mes (OR-3): cada bossa vigent hi aporta la quota (encara que no s'hi hagi treballat) amb el resum
  d'hores, i les hores de més com a línia d'hores al preu del projecte. Els mesos d'un client amb bossa es tanquen i es
  reobren en ordre. Els CSV ho mostren: la quota amb el resum, i a cada sessió si va a la bossa o és de més.
- Pantalles (OR-4): «Bossa d'hores» al tipus de contracte; les condicions i el darrer mes a «Edita»; la targeta de
  consum a «Hores» (queden, incloses, del mes anterior, gastades i els mesos anteriors); les hores que queden al
  temporitzador; la bossa al resum d'Economia i al detall del tancament.
- Avisos (OR-5): el responsable d'una bossa rep un avís quan el mes arriba al 80 % i al 100 % de les hores, una sola
  vegada per llindar, sense imports.
- Accessibilitat (OR-6): la targeta i les condicions passen axe sense violacions a escriptori i a mòbil, en clar i en
  fosc, i les condicions es poden posar només amb el teclat.
- Docs (OR-7): `docs/` descriu les bosses d'hores (spec de producte, permisos, integracions, model de dades, decisions,
  desplegament i verificació).

### Changed

- `contractType` admet `hour_bank` (valor nou, additiu); les bosses poden tenir preus per hora (els de les hores de més).
- Prova `planning-create › keyboard walk`: espera la recàrrega després d'allargar el bloc (fallava a la tarda).

### Notes

- Migració 0039 (`hour_bank_terms`, `projects.hour_bank_end_month`, `month_close_lines.bank`), sense canvis a les dades
  existents. Cap variable d'entorn ni dependència noves. 237 camins a l'OpenAPI. Un tipus d'avís nou,
  `hour_bank_threshold`.

