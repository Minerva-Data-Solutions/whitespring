## Question

Com es connecta cada compte (client OAuth de Google per instal·lació, contrasenya d'aplicació d'iCloud), com es
guarden i es revoquen les credencials, quins blocs es publiquen i què en veu l'administració?

## Done means

Configuració del client de Google, emmagatzematge i revocació de credencials, abast de la publicació i visibilitat per a
l'administració decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [Capacitats de Google Calendar i CalDAV](./01-capacitats-de-google-calendar-i-caldav.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Client de Google:** l'administració crea el client OAuth a Google Cloud i posa `GOOGLE_CLIENT_ID` i
  `GOOGLE_CLIENT_SECRET` a l'entorn (Dokploy). Sense aquestes variables, Google no surt com a opció. La guia de
  desplegament explica el pas a pas, els àmbits i el mode de publicació de l'app.
- **Què es publica:** tots els blocs planificats per a la persona, els que es fa ella i els que li planifiquen altres
  persones o agents, des que connecta el calendari.
- **Administració:** veu qui té un calendari connectat, de quin proveïdor i l'estat (funciona / error), i el pot
  desconnectar. Mai credencials ni esdeveniments.

INICIAL (ajustable):
- **Credencials xifrades en repòs:** refresh token de Google i contrasenya d'aplicació d'iCloud amb AES-256-GCM i una
  clau d'entorn `CALENDAR_ENCRYPTION_KEY` (32 bytes, amb `key_id` per poder-la rotar). Sense la clau, la integració
  queda apagada i Configuració → Integracions ho diu. Mai surten a l'API, a les exportacions, als logs ni a l'auditoria.
- **Àmbits de Google:** els mínims, `calendar.app.created` (un calendari «Whitespring» que crea l'app) i
  `calendar.freebusy` (ocupació sense detalls). Whitespring no llegeix ni escriu cap altre calendari.
- **iCloud / CalDAV:** la persona introdueix l'adreça del servidor (per defecte iCloud), l'usuari i una contrasenya
  d'aplicació. Whitespring crea un calendari «Whitespring» i hi escriu; l'ocupació la llegeix dels calendaris que la
  persona marqui (per defecte, tots excepte el de Whitespring).
- **Una connexió per persona** (Google o CalDAV, no tots dos alhora a la v0.8.0).
- **Desconnectar** (la persona o l'admin) esborra les credencials i deixa de sincronitzar; els blocs es queden a
  Whitespring i, si el proveïdor ho permet, els esdeveniments publicats es retiren del calendari de Whitespring.
  Desactivar una persona la desconnecta.
- **Qui pot connectar:** només persones internes (ni agents ni usuaris client).
- **Connexió sortint:** és la segona de l'app (després dels documents OAuth de la v0.7.0) i només existeix si la
  persona connecta un calendari; la feina de sincronització no bloqueja mai res.
- Tot operable per API (`/api/v1/me/calendar…`), excepte el consentiment de Google, que és una pantalla del proveïdor.
