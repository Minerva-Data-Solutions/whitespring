# Accessibilitat, teclats i ajuda

## Question

Com es compleix WCAG 2.1.4 (apagar les dreceres d'una tecla), com es tracten Bloq Maj, `/` i el teclat català, què ensenyen les etiquetes a Mac i a Windows, i com és l'ajuda «?»?

## Done means

Hi ha una regla de quines tecles es poden fer servir i com, on s'apaguen, i què ensenya l'ajuda.

## Type

grilling

## Status

closed

## Claimed by

Claude

## Blocked by

- [El teclat a Whitespring avui](./01-el-teclat-a-whitespring-avui.md)
- [Eines de teclat i regles](./02-eines-de-teclat-i-regles.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (xat, 2026-12-07: «Tot per defecte», les propostes per defecte de les 22 preguntes).

- **Interruptor** (P16): preferència personal «Dreceres d'una tecla», activada per defecte (desada al servidor, com la
  resta de preferències). Apagada, només queden ⌘K, ⌘J, les fletxes, Enter i Esc (WCAG 2.2, criteri 2.1.4).
- **Teclats** (P17): les lletres no distingeixen majúscules (Bloq Maj no les trenca); `/` s'accepta també amb Maj (al
  teclat català és Maj+7); les etiquetes diuen ⌘ al Mac i Ctrl a la resta; cap drecera necessita ⌥ ni símbols.
- **Ajuda** (P18): `?` obre una ajuda agrupada (Anar a, Tasca, Llistes, Selecció, Paleta) amb un camp per buscar, que
  llista totes les dreceres; ⌘K i els tooltips dels botons ensenyen la tecla de cada acció (`aria-keyshortcuts`).
- **Dreceres personalitzables** (P19): FUTUR.
