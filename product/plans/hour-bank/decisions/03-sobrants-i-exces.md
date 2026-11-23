## Question

Què passa amb les hores que sobren (es perden, passen al mes següent, amb límit o caducitat) i amb les que falten (es facturen a preu per hora, es descompten del mes següent, s'avisa i prou)? Quines sessions consumeixen la bossa (facturables, arrodonides a l'increment)?

## Done means

Estan decidides les regles de sobrants, excés i consum.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [Bosses d'hores en eines comparables](./01-bosses-d-hores-en-eines-comparables.md)
- [Què és una bossa](./02-que-es-una-bossa.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **Sobrants:** el que sobra d'un mes es pot fer servir només el mes següent; si tampoc s'hi fa servir, es perd (queda
  registrat com a caducat, no desapareix).
- **Ordre:** primer es gasten les hores arrossegades del mes anterior (les que caduquen abans), després les del mes.
- **Excés:** les hores de més del mes es facturen al preu per hora del projecte, amb els períodes de preu que ja té
  (`project_hourly_rates`, el mateix que als projectes per hores). Sense preu per a aquell dia, l'excés queda
  incomplet, mai a zero.
- **Consum:** les sessions tancades i facturables del projecte, arrodonides per sessió a l'increment de la bossa, pel
  mes de la seva data local d'inici. Les no facturables no en gasten.

