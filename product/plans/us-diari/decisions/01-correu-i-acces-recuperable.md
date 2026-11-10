## Question

Com s'envien els correus i com es recupera l'accés: SMTP configurable per variables (servidor propi o proveïdor qualsevol), quins correus existeixen (invitació interna, invitació de client, restabliment de contrasenya, avisos), i què passa sense SMTP (avui no hi ha cap manera de restablir una contrasenya oblidada)?

## Done means

Llista de correus confirmada, comportament amb i sense SMTP, i flux de restabliment de contrasenya (per correu i, sense SMTP, enllaç d'un sol ús generat per l'admin).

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

CONFIRMAT pel propietari (2026-11-10): **SMTP opcional i accés sempre recuperable.**
- SMTP configurable per variables d'entorn (qualsevol servidor o proveïdor); sense SMTP l'app funciona igual (cap integració obligatòria).
- Correus: invitació interna, invitació de client, restabliment de contrasenya i avisos (tiquet 02). Textos en català, marca de la instal·lació, sense seguiment ni imatges remotes.
- Restabliment de contrasenya: amb SMTP, la persona el demana des del login i rep un enllaç d'un sol ús (1 h); la resposta no revela si el correu existeix. Sense SMTP (o sempre, per a l'admin), l'admin genera un enllaç d'un sol ús d'1 h des de Configuració → Persones i el comparteix, com les invitacions. Auditat. Restablir tanca les sessions obertes.
- INICIAL: els agents no tenen contrasenya ni restabliment; els usuaris de client sí (l'admin o qui gestiona l'accés al client genera l'enllaç).
