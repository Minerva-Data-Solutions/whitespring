# Què fa l'app al Mac

## Question

Quines peces té la primera versió: temporitzador a la barra de menús (tasca en marxa, comptador, aturar, canviar,
començar la tasca suggerida), drecera global per apuntar a la llista ràpida, «què toca ara», widget d'escriptori,
avisos, i si inclou una finestra amb tota la web o deixa la web per al navegador i la PWA.

## Done means

Hi ha una llista tancada de què fa la v1 i què queda per després, amb el motiu de cada cosa.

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

CONFIRMAT pel propietari (2026-12-04, «tot el per defecte em sembla bé»).

- **v1:** app sense icona al Dock (`LSUIElement`) amb un menú a la barra de menús: la tasca en marxa i el temps en
  `h:mm` (s'actualitza cada minut; el comptador de segons en directe va disparar la CPU a la prova), «Atura»,
  «Canvia de tasca», «Comença la suggerida» (`GET /assist/next-task`), «Què toca ara» i «Obre Whitespring» (obre l'app
  web: la PWA o el navegador).
- **Drecera global** per apuntar a la llista ràpida: ⌃⌥Espai per defecte, canviable a l'app (des de macOS 15 ha de
  portar ⌘ o ⌃).
- **Després:** widget d'escriptori (WidgetKit; necessita el compte d'Apple i App Groups amb Team ID).
- **No:** finestra amb tota la web dins l'app (93 MB contra 14 MB; la web ja s'instal·la al Dock); avisos propis a la v1
  (el push web de la v0.25.0 ja arriba al Mac).
