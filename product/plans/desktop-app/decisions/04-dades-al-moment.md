# Dades al moment sense gastar bateria

## Question

Com s'assabenta l'app que el temporitzador o la llista han canviat des d'un altre lloc (la web, l'iPhone, un agent):
consultar `GET /timer` cada X segons, una connexió que el servidor empeny (SSE) o el push que ja existeix; amb quin cost
de bateria i de servidor.

## Done means

Hi ha un mecanisme triat amb el seu interval o protocol, i se sap si demana canvis al servidor.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- [Tecnologia i rendiment](./02-tecnologia-i-rendiment.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-04). `GET /timer` cada 30 s mentre l'app corre i en despertar el Mac, i un refresc
just després de cada acció. Sense canvis al servidor; el comptador només pinta l'instant del servidor.
