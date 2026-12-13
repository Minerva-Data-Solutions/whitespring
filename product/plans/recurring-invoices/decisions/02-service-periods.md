# Durada del servei i calendari de facturació

## Question

Un manteniment comença el 15 de gener. El primer període arriba fins al 14 de febrer o fins al 31 de gener?
Es factura a l’inici o a període vençut? Com es fixa l’última quota per data de fi, durada o nombre de quotes?

- Distingir freqüència i durada. Un contracte anual pot tenir dotze quotes mensuals, quatre trimestrals o una anual.
  Decidir quines freqüències i intervals calen, i si s’admeten cicles personalitzats.
- Provar un servei indefinit amb dia 31, un d’anual que comença el 29 de febrer i un contracte en curs que ja té
  mesos facturats fora de Whitespring. Fixar quan es prepara la primera factura pendent.
- Separar període cobert, generació, operació, emissió i venciment. Concretar el fus horari, els dies inhàbils i el
  text del període a les línies del PDF. Vegeu els [casos 1–3](../assets/01-recurring-invoices-in-practice.md).

## Done means

Per a cada exemple es poden escriure les tres primeres dates i, si escau, l’última, amb els períodes coberts.
Queda resolt quan correspon facturar el juny si el contracte acaba el dia 30 i s’emet a mes vençut.

## Type

grilling

## Status

closed

## Claimed by

Codex · delegació del propietari, 2026-12-13

## Blocked by

- none

## Forge

- Gitea: tiquet local
- GitHub: tiquet local

## Answer

**INICIAL** · Cada N setmanes o mesos, inclosos trimestres, semestres i anys. Aniversari per defecte o mesos naturals amb prorrata. Inici del primer període pendent, darrer dia inclòs o límit de períodes. Emissió a l’inici o l’endemà de la fi, també si és festiu. Operació dins el període i venciment habitual. Dia 31 recuperat després del febrer, i 29 de febrer després dels anys curts.
