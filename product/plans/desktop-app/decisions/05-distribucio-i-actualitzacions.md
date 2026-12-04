# Distribució i actualitzacions

## Question

Com arriba al Mac i com s'actualitza sense botiga: DMG signat amb Developer ID i notaritzat (compte d'Apple de 99 USD
l'any) o sense signar; actualitzacions automàtiques (Sparkle) o a mà; d'on es baixa (cada instal·lació la serveix, el
web del producte o un repositori públic), i què ha de fer el propietari (compte, certificats, credencial de
notarització).

## Done means

Hi ha un camí de distribució triat, amb els passos que són del propietari i els costos, i el propietari l'ha aprovat.

## Type

research

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-04). DMG signat amb Developer ID, runtime endurit, notaritzat amb `notarytool` i
grapat. Minerva s'inscriu com a organització (D-U-N-S gratuït, fins a una setmana; 99 USD l'any). Actualitzacions amb
Sparkle 2 (EdDSA, `SURequireSignedFeed`, un sol canal del publicador). Mentre arriba el compte, una versió sense signar
per a dues o tres persones, autoritzada a mà ([recerca](../assets/05-distribucio-i-actualitzacions.md)).
