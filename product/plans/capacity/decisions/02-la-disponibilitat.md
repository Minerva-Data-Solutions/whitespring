## Question

D'on surten les hores disponibles: jornada per persona (hores al dia, dies laborables), un valor de l'empresa per defecte, festius de l'empresa (calendari propi o importat), absències (vacances, baixes, formació) amb qui les registra i aprova, i què veuen els altres d'una absència (només «no disponible», mai el motiu).

## Done means

Està decidit com es calculen les hores disponibles i quines dades noves calen.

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

- **Disponible = jornada − festius − absències**, per dia.
- **Jornada:** hores per dia de la setmana. Una de l'empresa per defecte (p. ex. 8 h de dilluns a divendres) i, si cal,
  una de pròpia per persona, amb data d'efecte (un canvi no toca les setmanes anteriors). Una jornada parcial és una
  jornada amb menys hores. Sense jornada, la disponibilitat és desconeguda, no zero.
- **Festius:** un sol calendari de l'empresa, que l'administració manté a mà o importa (CSV o API). Tothom el comparteix.
- **Absències:** «No disponible», per dies sencers o unes hores. Cada persona entra les seves i l'administració les de
  qualsevol. Sense tipus, saldos ni aprovació. Els altres només veuen «no disponible»; la nota, si n'hi ha, només la
  veu la persona. No és control de presència: res compara la jornada amb les hores reals.

