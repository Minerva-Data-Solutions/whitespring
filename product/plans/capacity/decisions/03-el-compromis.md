## Question

Què compta com a hores compromeses: els blocs planificats, l'estimació pendent de les tasques assignades (com es reparteix fins al venciment, i què passa sense venciment o sense estimació), l'ocupació dels calendaris connectats, i com s'evita comptar dues vegades un bloc i l'estimació de la mateixa tasca.

## Done means

Està decidit què suma al compromís i com es reparteix en el temps.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [La capacitat en eines comparables](./01-la-capacitat-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **Compromès = blocs planificats + estimació pendent** de les tasques obertes assignades. L'ocupació dels calendaris
  connectats **no** hi compta.
- **Estimació pendent** d'una tasca = `max(0, estimació − temps registrat − blocs futurs)`: el que ja és en un bloc o
  ja s'ha fet no es compta dues vegades.
- **Repartiment:** des de demà fins al venciment, en proporció a les hores disponibles de cada dia (festius i absències
  en reben zero). Si no hi ha cap hora disponible fins al venciment, tot cau al dia del venciment.
- **Vençudes:** el que queda d'una tasca vençuda pesa a la setmana en curs.
- **Sense venciment o sense estimació:** a part, amb el recompte per persona, sense sumar a cap setmana (desconegut ≠
  zero).

