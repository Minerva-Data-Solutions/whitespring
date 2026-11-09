## Question

Per a les dades pilot (clients actius, 2–3 projectes, tasques obertes, pressupostos), el MVP inclou un importador CSV (amb previsualització, validació, identificadors de font, duplicats i errors) o n'hi ha prou amb entrada manual + exportació CSV/JSON?

## Done means

Decisió presa: importador dins l'abast (amb quins tipus de registre) o fora, amb la ruta d'adopció descrita.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD (sense repo)
- GitHub: TBD (sense repo)

## Answer

CONFIRMAT pel propietari (2026-11-09). Context: menys de ~100 tasques, repartides entre bases de dades de Notion, Akaunting, fulls de càlcul i informació no estructurada.

- **Cap importador CSV al primer llançament.** Amb quatre fonts heterogènies i poc volum, el mapatge costaria més que entrar-ho a mà.
- **v0.1.0: entrada manual àgil**:
  - formularis curts de client, projecte i tasca;
  - **«enganxa una llista»** dins d'un projecte: cada línia no buida crea una tasca pendent (amb previsualització abans de crear-les; sense duplicar si es reenvia);
  - enllaços externs opcionals (pàgina de Notion, pressupost o factura d'Akaunting) com a `ExternalReference`.
- L'exportació CSV/JSON es manté.
- L'importador genèric (previsualització, validació, identificadors de font, duplicats, errors) queda **fora del primer llançament**; es reavalua quan una altra empresa adopti Whitespring.

Substitueix la «importació acotada» de la v0.2.0 a [Talls de versió del primer llançament](./01-talls-de-versio-del-primer-llancament.md).
