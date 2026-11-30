# 04 · Com es revisen els canvis d'una transcripció

## Question

Quan l'assistent treu deu canvis d'una reunió, com els revisa la persona: una targeta per canvi com avui, un pla en lot
amb caselles i «Aplica els seleccionats», o una barreja (el que és intern s'aplica i el que toca imports o el client
es confirma)? Què passa si un falla a mig aplicar?

## Done means

Hi ha una manera de revisar i aplicar els canvis d'una transcripció triada pel propietari, amb què s'aplica sol i què
es confirma.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- [De la transcripció als canvis](./03-de-la-transcripcio-als-canvis.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-30): **llista amb caselles**, agrupada per client o projecte. Cada canvi mostra el
valor actual al costat del proposat i la frase de la transcripció que el justifica. Surten **desmarcats**: imports, el
que veu el client, l'etapa «perdut» i els canvis on no és segur de quin client o projecte es tracta (cal triar-lo).
«Aplica els seleccionats» els aplica per les seves rutes; els grups lligats (p. ex. un projecte i les seves tasques)
s'apliquen tots o cap, i si un canvi falla la llista diu quins s'han aplicat i quins no. Tot el que surt d'una
transcripció passa per aquesta revisió, encara que per xat normal s'aplicaria directament. Les regles de propostes i
confirmacions de la v0.21.0 es mantenen per a imports, client i destructives.
