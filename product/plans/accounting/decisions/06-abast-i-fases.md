## Question

Fins on arriba el mòdul de comptabilitat, què passa amb Akaunting i en quines fases es construeix?

## Done means

El límit amb la comptabilitat formal és escrit, se sap què passa amb Akaunting i les fases tenen ordre.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (xat, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Respostes del propietari (xat, 2026-12-01), preguntes 1–3.

- **Registre de gestió, sí** (CONFIRMAT): Whitespring emet pressupostos i factures amb número i impostos, registra
  cobraments i despeses i ensenya la tresoreria. S'aixeca el límit «no numera factures» del tancament del mes.
- **Continua fora** (CONFIRMAT): partida doble i pla comptable, llibres oficials com a comptabilitat, presentació
  d'impostos, càlcul de nòmines, balanç i tancament comptable. El gestor treballa amb exportacions.
- **Akaunting es deixa** (CONFIRMAT). La numeració de factures continua: la primera factura emesa des de Whitespring
  és la **400**. L'històric el mirarà el propietari més endavant i el carregarà un agent per API: no és feina de la
  fase 1 (queda a «Not yet specified» del mapa).
- **Fases** (CONFIRMAT l'ordre; números de versió INICIALS):
  1. `accounting-invoicing` (v0.24.0): permís, dades fiscals, impostos, sèries, catàleg, pressupostos, factures, PDF,
     cobraments, enviament.
  2. `accounting-expenses`: proveïdors, despeses, categories, subscripcions, avisos i push.
  3. `accounting-treasury`: comptes, moviments, panell amb gràfics, exportacions.
  4. `accounting-assets-payroll`: actius, amortitzacions, nòmines.
- **Sense OCR ni visió dins l'app** (CONFIRMAT): l'API rep valors de despesa, no tiquets. La foto la llegeix l'agent
  extern i envia el resultat ja estructurat.
