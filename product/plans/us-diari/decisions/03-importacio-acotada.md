## Question

Quina importació acotada cal per portar projectes reals: des de quin origen (CSV genèric, Notion, Toggl, Akaunting…), quines entitats (clients, projectes, tasques, hores històriques) i amb quina garantia (previsualització, idempotència, desfer)?

## Done means

Origen, entitats i garanties confirmades, o confirmació que no cal importador (com al tiquet 07 del primer llançament).

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10): **importador CSV genèric i acotat.**
- Entitats: clients, projectes i tasques (sense hores històriques). Columnes documentades i plantilla descarregable.
- Garanties: previsualització amb errors per fila abans d'importar; importació en una transacció (tot o res); idempotent (reimportar el mateix fitxer no duplica: clau externa per fila); informe final; auditat.
- Operable per API i MCP (mateix servei; la previsualització és el `dryRun`). Substitueix en part la decisió 07 del primer llançament.
