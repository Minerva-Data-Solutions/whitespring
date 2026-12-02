## Question

Com es modelen els comptes i els moviments, què ensenya el panell, amb quina biblioteca i què s'exporta per al gestor?

## Done means

Comptes, panell, biblioteca de gràfics i exportacions tenen forma decidida.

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

Respostes del propietari (xat, 2026-12-01), preguntes 31–33 i 37, sobre la recerca
[03](./03-biblioteca-de-grafics.md).

- **Comptes** (CONFIRMAT): bancs, caixa i targetes per societat, amb moneda i saldo inicial. Els moviments surten dels
  cobraments, dels pagaments de despeses i nòmines, de transferències entre comptes i d'ajustos manuals. Tot manual;
  importar extractes, més endavant.
- **Panell** (CONFIRMAT: basat en la pàgina d'inici d'Akaunting): per cobrar i per pagar (obert i vençut), flux de
  caixa per mes (entrades i sortides), resultat per mes (facturat menys despeses), despeses per categoria, saldo per
  compte i els últims documents, amb selector de dates i per moneda. Es veuen els dos criteris: meritació i caixa.
- **Gràfics** (CONFIRMAT): **ApexCharts descartat** per llicència. Primer **Unovis 1.8.1**, si el build demostra que
  `elkjs` no entra al bundle; si no, **Chart.js 4.6.2 + vue-chartjs**; i, si cap convenç, SVG propi amb mòduls de D3.
  Cada gràfic porta la seva taula de dades.
- **Exportacions** (CONFIRMAT): registre de factures emeses, registre de despeses i cobraments, en CSV i JSON, per
  període (trimestre). Són endpoints.
