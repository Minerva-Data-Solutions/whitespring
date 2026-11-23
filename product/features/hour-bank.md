# Bosses d'hores

## Version

**v0.18.0** (CONFIRMAT pel propietari, 2026-11-23): punt 8 del backlog, el segon de cinc. Es recolza en el tancament
del mes de la v0.17.0: la bossa hi entra sola.

## Plan

- Mapa: [hour-bank](../plans/hour-bank/map.md) · Forge: tiquets locals
- Spec: [specs/hour-bank.md](../specs/hour-bank.md) · Recerca: [01](../plans/hour-bank/assets/01-bosses-d-hores-en-eines-comparables.md)

## Description

- **Un tercer tipus de contracte**, «bossa d'hores»: hores incloses cada mes per una quota fixa, amb vigència per
  mesos i condicions que canvien des d'un mes sense tocar els anteriors.
- **Un saldo clar cada mes:** el que sobra passa al mes següent i es gasta primer; si tampoc s'hi gasta, caduca. Les
  hores de més es facturen al preu per hora del projecte.
- **Al tancament del mes, sola:** una línia de quota amb el resum d'hores i, si n'hi ha, una línia d'hores de més. Els
  mesos es tanquen i es reobren en ordre. Avisos al 80 % i al 100 % al responsable.

## Value

Els contractes de manteniment, habituals en una empresa de serveis, es porten sols: l'equip sap quantes hores queden,
el responsable s'assabenta abans d'acabar-les i a final de mes la quota i l'excés ja són al tancament.

## Primary User Stories

1. Com a persona amb permís financer, converteixo «Suport Acme» en bossa d'hores: 20 h al mes per 1.100 € des de
   gener, i el resum econòmic ho mostra.
2. Com a la Mia, en engegar el temporitzador a «Suport Acme» veig que aquest mes en queden 3 h 30 min.
3. Com a responsable del projecte, rebo un avís quan la bossa del mes arriba al 80 % i un altre al 100 %.
4. Com a persona amb permís financer, al tancament d'octubre veig la quota (1.100 €, amb 20 h incloses, 4 h
   arrossegades, 26 h gastades) i 2 h de més a 60 €/h.
5. Com a persona amb permís financer, des de març la bossa passa a 25 h per 1.300 €; gener i febrer no canvien.

## Requirements

- R1 Tipus de contracte `hour_bank` del projecte; condicions per mesos (hores, quota) des d'un mes no tancat; vigència
  per mesos; l'arrodoniment és l'increment del projecte ([02](../plans/hour-bank/decisions/02-que-es-una-bossa.md)).
- R2 Consumeixen les sessions facturables, arrodonides per sessió, pel mes de la data local d'inici
  ([03](../plans/hour-bank/decisions/03-sobrants-i-exces.md)).
- R3 Sobrants: només el mes següent, es gasten primer, després caduquen (i consten) ([03](../plans/hour-bank/decisions/03-sobrants-i-exces.md)).
- R4 Excés al preu per hora del projecte per períodes; sense preu, incomplet ([03](../plans/hour-bank/decisions/03-sobrants-i-exces.md)).
- R5 Al tancament: línia de quota automàtica amb el resum d'hores, línia d'hores de més; tancar i reobrir en ordre; sense
  prorrateig; el CSV de detall diu si cada sessió va a la bossa ([04](../plans/hour-bank/decisions/04-la-bossa-al-tancament-del-mes.md)).
- R6 Consum a la fitxa del projecte, a Economia i al temporitzador; hores per a qui veu el projecte, imports amb permís
  financer ([05](../plans/hour-bank/decisions/05-consum-avisos-i-client.md)).
- R7 Avisos al 80 % i al 100 % al responsable, una vegada per llindar i mes, sense imports; res al portal
  ([05](../plans/hour-bank/decisions/05-consum-avisos-i-client.md)).
- R8 Tot per API i MCP; canviar condicions demana `approval: 'finance'` i queda a l'auditoria.
- R9 Compleix A19: la targeta, el formulari de condicions i el recorregut, també només amb el teclat.

## Constraints

- No és facturació. Diners en decimal exacte; desconegut ≠ zero; un mes tancat no es recalcula mai.
- Imports només amb permís financer; res al portal. Cap dependència nova.

## Dependencies

- Projectes per hores i preus per períodes (v0.5.0), propostes amb aprovació (v0.7.0), tancament del mes (v0.17.0).
