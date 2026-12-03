# Comptabilitat 4: actius, amortitzacions i nòmines

## Version

**Sense número encara** (fase 4 de quatre del mòdul de comptabilitat; ordre CONFIRMAT pel propietari, 2026-12-01). El
número es posa quan comenci, amb la versió lliure següent. **Els actius i les amortitzacions se n'han separat** i van a la
v0.28.0 ([accounting-assets](./accounting-assets.md), CONFIRMAT 2026-12-03): aquí queden les nòmines i les tarifes de
cost (R2–R4).

## Plan

- Mapa: [accounting](../plans/accounting/map.md) · Forge: tiquets locals
- Spec: s'escriu quan comenci la fase, a partir dels tiquets enllaçats aquí.

## Description

- **Actius:** fitxa amb cost, vida útil i categoria configurable, i un quadre d'amortització lineal i informatiu.
- **Nòmines:** registre per persona i mes amb el cost per a l'empresa i el PDF de la gestoria; Whitespring no les
  calcula.
- **Tarifes de cost:** d'una nòmina surt una proposta de tarifa de cost per hora que la persona confirma.

## Value

El cost real de l'empresa (equips que s'amortitzen i persones) entra a la mateixa vista que la resta de despeses, i les tarifes de cost dels projectes deixen de ser una estimació a ull.

## Primary User Stories

1. Com a propietari, compro un portàtil, el registro com a actiu de la categoria «Equip informàtic» a tres anys i veig
   quant s'amortitza cada mes.
2. Com a propietari, entro la nòmina de novembre d'una persona amb el PDF, i accepto la tarifa de cost que en surt.
3. Com a comptable sense permís de nòmines, veig els totals de despesa amb l'avís que les nòmines no hi són.

## Requirements

- R1 Actius amb categories configurables (anys mínims i màxims), amortització lineal calculada pel servidor i baixa
  ([actius i nòmines](../plans/accounting/decisions/12-actius-amortitzacions-i-nomines.md)).
- R2 Nòmines per persona (usuari o de fora) i mes, amb fitxer adjunt ([actius i nòmines](../plans/accounting/decisions/12-actius-amortitzacions-i-nomines.md)).
- R3 Marca `canViewPayroll`; sense ella, ni llista ni imports ni fitxers ([permisos](../plans/accounting/decisions/14-permisos-de-comptabilitat.md)).
- R4 Proposta de tarifa de cost des d'una nòmina, confirmada per una persona; mai en silenci
  ([actius i nòmines](../plans/accounting/decisions/12-actius-amortitzacions-i-nomines.md)).

## Constraints

- Cap taula legal d'amortització al codi: tot és configuració.
- No calcula nòmines ni cotitzacions.
- Canviar una tarifa de cost no recalcula l'històric.

## Dependencies

- `accounting-expenses` (despeses i categories) i `accounting-treasury` (comptes i totals).
