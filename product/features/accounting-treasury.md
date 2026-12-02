# Comptabilitat 3: tresoreria i panell

## Version

**Sense número encara** (fase 3 de quatre del mòdul de comptabilitat; ordre CONFIRMAT pel propietari, 2026-12-01). El
número es posa quan comenci, amb la versió lliure següent.

## Plan

- Mapa: [accounting](../plans/accounting/map.md) · Forge: tiquets locals
- Spec: s'escriu quan comenci la fase, a partir dels tiquets enllaçats aquí.

## Description

- **Comptes:** bancs, caixa i targetes per societat, amb saldo inicial i moviments que surten dels cobraments, dels
  pagaments, de transferències i d'ajustos.
- **Panell:** per cobrar i per pagar, flux de caixa, resultat per mes, despeses per categoria i saldo per compte, per
  meritació i per caixa.
- **Exportacions:** registres de factures emeses, despeses i cobraments en CSV i JSON, per període.

## Value

En obrir Comptabilitat es veu d'un cop d'ull què s'ha facturat, què s'ha cobrat, què s'ha gastat i quants diners hi ha, i el gestor rep els registres sense demanar-los.

## Primary User Stories

1. Com a propietari, obro el panell i veig el flux de caixa dels últims dotze mesos i què tinc pendent de cobrar i
   vençut.
2. Com a comptable, exporto el registre de factures emeses i el de despeses del trimestre per al gestor.
3. Com a propietari, registro una transferència del banc a la targeta i els saldos quadren.

## Requirements

- R1 Comptes per societat amb saldo inicial; moviments derivats i manuals ([tresoreria](../plans/accounting/decisions/13-tresoreria-grafics-i-exportacions.md)).
- R2 Panell basat en el d'Akaunting, amb selector de dates i per moneda, pels dos criteris
  ([tresoreria](../plans/accounting/decisions/13-tresoreria-grafics-i-exportacions.md)).
- R3 Gràfics amb Unovis si `elkjs` no entra al bundle; si no, Chart.js; cada gràfic amb la seva taula de dades
  ([tresoreria](../plans/accounting/decisions/13-tresoreria-grafics-i-exportacions.md), [recerca](../plans/accounting/decisions/03-biblioteca-de-grafics.md)).
- R4 Totals amb nòmines només per a qui en té el permís; si no, l'avís que no hi són
  ([despeses](../plans/accounting/decisions/11-despeses-proveidors-subscripcions-i-avisos.md)).
- R5 Exportacions com a endpoints ([tresoreria](../plans/accounting/decisions/13-tresoreria-grafics-i-exportacions.md)).

## Constraints

- Tots els números els calcula el servidor; la UI només pinta.
- Sense connexió bancària ni importació d'extractes. Sense ApexCharts.
- Totals per moneda, sense conversió.

## Dependencies

- `accounting-invoicing` i `accounting-expenses`.
