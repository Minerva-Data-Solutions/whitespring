## Question

Quines dades viatgen en cada sentit entre Whitespring i el calendari de la persona (text dels blocs publicats, què es
guarda dels esdeveniments aliens) i qui veu l'ocupació del calendari d'una persona a Planificació?

## Done means

Text dels esdeveniments publicats, dades guardades dels esdeveniments aliens i visibilitat de l'ocupació decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Blocs publicats:** l'esdeveniment porta com a títol «Tasca · Projecte» i, a la descripció, un enllaç al bloc a
  Whitespring. Mai hores, imports, notes internes ni dades del client més enllà del nom del projecte.
- **Esdeveniments del calendari de la persona:** Whitespring només en guarda i en mostra l'interval i que és ocupat.
  Ni títol, ni assistents, ni descripció, ni ubicació.
- **Qui veu l'ocupació:** qualsevol persona que ja pot veure i planificar la setmana d'aquella persona veu les franges
  ocupades (sense detalls), perquè no hi posi blocs. La resta, res.

INICIAL (ajustable):
- Els esdeveniments marcats com a lliures (transparents) no compten com a ocupats. Els de tot el dia, tampoc, si no
  estan marcats com a ocupats.
- Els esdeveniments que Whitespring mateix ha publicat no compten com a ocupació aliena (són els blocs).
- Un agent que planifica una persona veu les mateixes franges ocupades que una persona que la pot planificar, i mai
  res més.
- Les franges ocupades no surten a les exportacions ICS ni a l'exportació de dades d'altres persones: són de la persona.
