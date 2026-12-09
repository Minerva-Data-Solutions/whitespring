# Avisos al mòbil i no llegits primer

## Version

**v0.36.3** (petició del propietari, 2026-12-09, amb la v0.36.2 aprovada però encara sense fusionar): un hotfix sobre la
v0.36.2. L'API només hi guanya un paràmetre opcional i no hi ha cap migració.

## Plan

Camí ràpid de pathfinder: no hi ha mapa perquè la causa està reproduïda i les dues peces no tenen boira. Les decisions
són a la [spec](../specs/notifications-mobile-order.md#decisions-locked).

## Description

A l'iPhone la campana no obre res: el número hi és, però la llista no apareix. També falla en qualsevol navegador quan
el focus surt de la campana. Al mateix temps, la llista d'avisos passa a mostrar primer els que encara no s'han llegit.

## Value

- Al mòbil, la campana és l'única manera de veure els avisos de l'equip i del portal (l'app instal·lable és una PWA que
  a l'iPhone corre sobre Safari).
- Amb 30 avisos a la llista, un de pendent de fa uns dies queda sota els llegits d'avui i no es veu.

## Primary User Stories

- Com a persona de l'equip, toco la campana a l'iPhone i veig els meus avisos.
- Com a client, toco la campana del portal al mòbil i veig els meus avisos.
- Com a persona, trio «No llegits primer» i veig primer el que no he llegit, del més recent al més antic, i després la
  resta sota «Ja llegits»; la campana recorda la meva tria.
- Com a persona, al mòbil, obro els avisos també des del menú «Més».
- Com a agent o integració, puc demanar la mateixa ordenació per API i per MCP sense que canviï res del que ja feia.

## Requirements

1. El panell de la campana es veu sempre que `aria-expanded="true"`, tant si el botó té el focus com si no (Safari a
   l'iOS i al macOS no dona el focus a un botó quan s'hi toca o s'hi clica).
2. Tocar o clicar fora del panell el tanca, i després un sol toc el torna a obrir. Esc també el tanca i torna el focus a
   la campana.
3. Al mòbil (< 640 px), el panell ocupa l'amplada de la pantalla menys els marges, cap per sota de la capçalera i no
   queda tapat per la barra de pestanyes.
4. `GET /me/notifications` i `GET /portal/notifications` accepten `order=recent|unread_first`. Sense el paràmetre, ordenen
   com fins ara: els més recents primer.
5. La campana (equip i portal) té un selector «Recents / No llegits primer» i demana l'ordre triat. Amb «No llegits
   primer», els llegits queden sota «Ja llegits». La tria es recorda per persona en aquell navegador.
6. Al mòbil, el menú «Més» té una entrada «Avisos» amb el nombre de no llegits que tanca el menú i obre el panell.

## Constraints

- `/api/v1` només hi guanya un paràmetre opcional i el comportament per defecte no canvia. L'eina MCP l'obté del
  contracte.
- Accessible: es pot fer servir amb el teclat, el focus es veu i l'estat no depèn només del color. axe ha de donar 0
  violacions amb la campana oberta, clar i fosc, a l'escriptori i al mòbil.
- Al portal, el permís continua passant per `grantOf`. La resposta no canvia de forma.
- No hi ha cap migració.

## Dependencies

v0.36.2 (PR #23). Aquesta branca surt del seu darrer commit (`58c8ec3`). Si la PR canvia abans de fusionar-se, la
branca es rebasa sobre `main`.
