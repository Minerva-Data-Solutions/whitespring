## Question

Què permeten de debò Google Calendar API i CalDAV (iCloud en concret) per a una integració per persona i bidireccional:
autenticació (OAuth de Google: àmbits, verificació de l'app, límits en mode prova; iCloud: contrasenyes d'aplicació),
lectura d'ocupació (free/busy, esdeveniments, tot el dia, provisional), escriptura en un calendari propi (crear-lo,
ids estables, propietats privades), detecció de canvis (sync tokens, push/watch amb webhook públic, CalDAV ctag/etag
/sync-collection), límits de quota, i quines llibreries amb llicència compatible ho fan (o si val més REST/CalDAV propi)?

## Done means

Asset amb el que ofereix cada proveïdor, què costa (configuració, verificació, dependències) i opcions d'implementació
amb els seus riscos, a punt per decidir el model de sincronització i les credencials.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

Asset: [01-capacitats-de-google-calendar-i-caldav](../assets/01-capacitats-de-google-calendar-i-caldav.md)

## Answer

Recerca feta (2026-11-10), vegeu l'asset. Les decisions les pren el propietari als tiquets següents. Resum:
- **Google:** cada instal·lació crea el seu client OAuth a Google Cloud. En mode «Testing» els refresh tokens caduquen
  als 7 dies; publicada sense verificar, avís i màxim 100 usuaris (excepte app «Internal» d'un Workspace). Àmbits
  mínims: `calendar.app.created` (un calendari secundari que crea l'app i els seus esdeveniments) i `calendar.freebusy`
  (només intervals ocupats, sense títols). `syncToken` per a canvis incrementals (410 → sincronització completa); l'id
  de l'esdeveniment el podem fixar nosaltres. Push (`events.watch`) demana HTTPS públic, renovació manual i no és del
  tot fiable. Quota de 600 peticions/min per usuari.
- **iCloud/CalDAV:** només contrasenyes d'aplicació (2FA). Sense `free-busy-query`: l'ocupació surt d'una consulta per
  interval. `sync-collection` funciona. Sense push per a tercers: només consulta periòdica. Peculiaritats a provar amb
  un compte real: crear el calendari (MKCALENDAR), propietats `X-` i expansió de recurrències.
- **Llibreries:** `tsdav` (MIT) per a CalDAV; client propi amb `fetch` per a Google; `ical.js` i `dav` descartats
  (MPL-2.0 / abandonat).
- **Credencials:** xifrades en repòs (AES-256-GCM amb una clau d'entorn i `key_id`); sense clau, la integració queda
  apagada.
- **Proposta:** només consulta periòdica a la v0.8.0 (sync tokens / sync-collection + consultes d'ocupació) des d'una
  cua a PostgreSQL; calendari propi «Whitespring»; taula d'enllaços bloc↔esdeveniment amb etag; del calendari cap a
  Whitespring només tornen l'inici i el final.
