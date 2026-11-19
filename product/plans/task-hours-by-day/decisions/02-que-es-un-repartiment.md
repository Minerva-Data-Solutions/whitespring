## Question

Què és el repartiment a Whitespring: hores per dia sense hora (una entitat nova, «assignació diària»), blocs de planificació amb hora creats per dies, o totes dues coses (primer hores per dia, després, si es vol, blocs)? El total és l'estimació actual de la tasca o un camp nou? Quantes persones hi pot haver (només la responsable, o diverses amb les seves hores)? Ha de quadrar la suma amb el total?

## Done means

Hi ha decidit el model de dades del repartiment, la relació amb l'estimació, amb els blocs i amb les sessions, i quantes persones hi caben.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [Repartiment d'hores en eines comparables](./01-repartiment-d-hores-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

> **Invalidat (2026-11-19).** El propietari ha aclarit que la petició no és planificar hores per dies sinó **registrar
> temps oblidat** repartit en dies, amb hora d'inici (vegeu el [mapa](../map.md#notes)). Aquesta resposta queda com a
> registre i no s'aplica.

CONFIRMAT pel propietari (2026-11-18):

- **Hores per dia, sense hora.** Una peça nova guarda, per a una tasca, quantes hores toquen cada dia (data civil,
  minuts), sense hora d'inici. El moment exacte continua sent cosa dels blocs: des de Planificació se'n pot fer un
  bloc amb hora, però repartir no en crea cap. Venciment ≠ hores del dia ≠ bloc ≠ sessió.
- **El total és l'estimació actual** (`estimate_minutes`), sense camp nou. Sense estimació també es pot repartir, i
  no es mostra cap percentatge (desconegut ≠ zero).
- **Només la persona responsable.** Les hores per dia són de la responsable de la tasca.
- **La suma no ha de quadrar per força.** Es pot desar igualment, i la fitxa diu en text «repartit 10 h de 12 h ·
  falten 2 h» o «sobren 1 h».

INICIAL (proposta, ajustable):

- Cada fila porta també la persona (la responsable en el moment de repartir), de manera que, si la responsable
  canvia, es veu que el repartiment era d'una altra persona en lloc de passar-li les hores en silenci. Què es fa
  aleshores es decideix al tiquet 03.
- Una tasca sense responsable no es pot repartir. Els agents no poden ser la persona de les hores (`personOnly`).

