## Question

El client pot instal·lar el portal com a app pròpia (separada de la del personal), o la instal·lació és només per a l'equip?

Context: l'equip tindrà notificacions push a la v0.25.0 ([Notificacions push](./06-notificacions-push.md)). Aquí es
decideix també si els clients del portal en reben (els seus avisos: actualització publicada, versió nova i resposta a
una sol·licitud).

## Done means

Està decidit si el portal és instal·lable, com se separa de l'app del personal i si els clients reben push.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-01)

## Blocked by

- [Service worker i manifest amb Nuxt](./02-service-worker-i-manifest-amb-nuxt.md)
- [Identitat de l'app instal·lada](./07-identitat-de-l-app-instal-lada.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-01):

- **Una sola app per a tothom.** El client pot instal·lar-la: és la mateixa app, amb el mateix nom i la mateixa icona
  ([Identitat de l'app instal·lada](./07-identitat-de-l-app-instal-lada.md)). Qui hi entra com a client hi veu el
  portal; qui és de l'equip, l'app interna. No hi ha cap app separada per al portal.
- **Push per als clients: més endavant.** A la v0.25.0 el push és només per a l'equip. Els clients segueixen amb la
  campaneta del portal i el correu.

INICIAL (ajustable):

- **Manifest únic:** `id` i `scope` `/`, `start_url` `/today`; el client ja és redirigit a `/portal`
  (`app/middleware/auth.global.ts`). El manifest és públic i igual per a tothom: no porta res que depengui de qui el
  demana.
- **Dreceres de la icona:** són les mateixes per a tothom perquè el manifest no sap qui és la persona. Han de tenir
  noms genèrics, i un client que en prem una acaba al portal.
- **Res de nou exposat al client:** la instal·lació no canvia el que veu el portal. La pàgina «Sense connexió» i la
  franja també hi funcionen i no mostren cap dada.
- **Com s'ofereix la instal·lació al portal:** igual que a l'app interna, en un lloc discret; el detall queda amb la
  resta de «com s'explica la instal·lació» (encara no especificat al mapa).
- **Push preparat per als clients:** les subscripcions són per usuari i els tipus d'avís no depenen de l'audiència, de
  manera que afegir-hi els tres avisos del portal sigui després un tall petit. A la v0.25.0, registrar un dispositiu
  és una ruta interna (un client rep `403`) i el portal no en parla.
- **Service worker als dispositius dels clients:** com que no tenen push, només s'hi registra si la mesura passa el
  llindar de 100 ms ([Notificacions push](./06-notificacions-push.md)).
