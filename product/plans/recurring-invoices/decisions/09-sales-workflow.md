# Seguiment de contractes i quotes a Vendes

## Question

Com pot una persona comprovar què es facturarà el mes vinent, detectar què s’ha aturat i consultar els
enviaments programats? Com es fa el mateix per API i agents?

- **INICIAL.** Comptabilitat › Vendes › Factures recurrents, amb accés des del client. Separar-ho de les
  recurrents de Despeses. Filtrar per societat, client, dates, estat i accions pendents.
- Provar l’alta amb vista prèvia, l’edició només d’una quota o de les futures, la revisió d’extres, l’historial
  de factures i el retorn des d’un avís. Fer visible l’autorització d’enviament i com revocar-la.
- Distingir previsió, esborrany, factura emesa i cobrament. Una quota futura no és un ingrés de tresoreria.
  No projectar un total infinit ni sumar monedes diferents.

## Done means

Es pot recórrer un contracte temporal i un d’indefinit, des de l’alta fins a l’última factura o la baixa, inclosa
una incidència. Cada pas té una acció equivalent per API, i la vista prèvia no reserva números ni envia correus.

## Type

grilling

## Status

closed

## Claimed by

Codex · delegació del propietari, 2026-12-13

## Blocked by

- [Quotes endarrerides, errors i reintents](./07-recovery.md)
- [Avisos per a persones i agents](./08-notifications.md)

## Forge

- Gitea: tiquet local
- GitHub: tiquet local

## Answer

**INICIAL** · Pestanya pròpia a Vendes, filtre per client i estat, tres quotes en vista prèvia, historial amb accés a la factura i accions per contracte amb versió, iguals per API. Les previsions no entren en tresoreria.
