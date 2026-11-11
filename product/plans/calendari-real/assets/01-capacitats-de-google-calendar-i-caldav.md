# 01 · Capacitats de Google Calendar i CalDAV

Recerca del 2026-11-10 per al tiquet [01-capacitats-de-google-calendar-i-caldav](../decisions/01-capacitats-de-google-calendar-i-caldav.md). No s'ha fet cap crida real a Google ni a iCloud: el que diu la documentació (o el perfil de compatibilitat mesurat per tercers) es dona per bo. Tot el que no s'ha pogut comprovar porta la marca **UNVERIFIED**.

## Fonts

- Google Calendar API: [àmbits OAuth](https://developers.google.com/workspace/calendar/api/auth), [sincronització incremental](https://developers.google.com/workspace/calendar/api/guides/sync), [push](https://developers.google.com/workspace/calendar/api/guides/push), [quotes](https://developers.google.com/workspace/calendar/api/guides/quota), [extended properties](https://developers.google.com/workspace/calendar/api/guides/extended-properties), [Events](https://developers.google.com/workspace/calendar/api/v3/reference/events), [Events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list), [freeBusy.query](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query).
- OAuth de Google: [OAuth 2.0 (caducitat de refresh tokens)](https://developers.google.com/identity/protocols/oauth2), [quan no cal verificació](https://support.google.com/cloud/answer/13464323), [requisits de verificació](https://support.google.com/cloud/answer/13464321), [àmbits sensibles](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification).
- iCloud: [contrasenyes d'aplicació (Apple)](https://support.apple.com/en-us/102654); [guia iCloud CalDAV (Nylas)](https://cli.nylas.com/guides/icloud-caldav-settings) i [CalDAV explicat (Nylas)](https://cli.nylas.com/guides/caldav-explained); perfils mesurats de servidors de [python-caldav `compatibility_hints.py`](https://github.com/python-caldav/caldav/blob/master/caldav/compatibility_hints.py) (perfil `icloud` mesurat 2026-10-14/28). CalDAV: [RFC 4791](https://www.rfc-editor.org/rfc/rfc4791), WebDAV sync [RFC 6578](https://www.rfc-editor.org/rfc/rfc6578), iCalendar [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545).
- Llibreries: registre npm (`npm view`, 2026-11-10).
- Codi del repo: `server/services/planning.ts`, `server/services/calendar.ts`, `server/database/schema/time.ts`.

## Punt de partida al repo

- `planned_blocks`: `user_id`, `task_id`, `starts_at`/`ends_at` (`timestamptz`, `ends > starts`, màxim 24 h), `display_tz`, `note`, `version` (concurrència optimista, 409 `stale`). Cap camp extern (id d'esdeveniment, etag, origen). Els solapaments es permeten i s'avisen.
- `planning.ts` ja respecta l'invariant: crear/moure/esborrar un bloc no toca venciments ni `time_entries`; els blocs són de persones (un agent no en pot ser propietari); `copyBlock` és idempotent i conserva l'hora local en canvis d'horari.
- `calendar.ts` genera ICS (RFC 5545) propi, sense dependències: descàrrega de blocs i de temps real (separats) i un **feed** de subscripció amb token (`calendar_feeds`, només hash, un actiu per persona, auditat). `UID` estable `block-<uuid>@whitespring`; resum = títol de tasca, descripció = projecte; sense dades financeres ni notes.
- Ja hi ha un serialitzador ICS (escapat + plegat a 75 octets) reutilitzable per escriure VEVENT a CalDAV; **no hi ha parser** ICS ni cap client HTTP extern.
- El feed és unidireccional i el refresca el proveïdor (hores); no és sincronització.

## Troballes

### 1. Google Calendar

- **Client OAuth per instal·lació.** Com que Whitespring és autoallotjat i no SaaS, cada empresa ha de crear el seu projecte a Google Cloud, la pantalla de consentiment i un client OAuth "Web" amb redirecció `APP_URL/...`. Un client compartit del projecte Whitespring obligaria a tenir un domini i redireccions centrals (no encaixa; **UNVERIFIED** que Google ho admeti per a redireccions arbitràries).
- **Verificació.** Les apps "In production" amb àmbits sensibles necessiten verificació de Google (vídeo, política de privacitat, domini verificat; 3–5 dies hàbils) i les restringides, a més, auditoria anual. Llegir esdeveniments de Calendar és l'exemple oficial d'àmbit sensible. Excepcions sense verificar: **ús intern** (Workspace, pantalla "Internal": sense pantalla d'avís ni límit de 100, però només usuaris de l'organització) i **ús personal / proves** (pantalla "app no verificada" i **límit de 100 usuaris**).
- **Mode "Testing".** Amb pantalla externa en *Testing*, els refresh tokens **caduquen als 7 dies** (excepte si només es demanen àmbits de perfil). Una empresa amb comptes Gmail personals (no Workspace) hauria de passar a *In production* sense verificar (avís + límit de 100) per evitar reconnectar cada setmana. Límit de **100 refresh tokens per compte i client**: el més antic s'invalida en silenci.
- **Àmbits mínims** (de la [llista oficial](https://developers.google.com/workspace/calendar/api/auth)): `calendar.freebusy` (només disponibilitat dels calendaris propis), `calendar.events.freebusy` (disponibilitat dels calendaris accessibles), `calendar.app.created` (crear calendaris secundaris i gestionar-ne els esdeveniments, només els que crea l'app), `calendar.calendarlist.readonly` (llista de calendaris). La classificació sensible/no sensible de `calendar.app.created` i `calendar.freebusy` **no surt a la doc consultada: UNVERIFIED** (fonts de tercers la donen com a no sensible). Si cal llegir títols d'esdeveniments aliens, `calendar.events.readonly` és **sensible**.
- **Ocupació.** `POST /freeBusy` amb `timeMin`/`timeMax` i fins a 50 calendaris; retorna només intervals `busy` (sense títols). La doc no diu si exclou esdeveniments `transparent` o rebutjats (**UNVERIFIED**, comportament conegut: sí que els exclou).
- **Esdeveniments.** `transparency`: `opaque` (ocupat, per defecte) / `transparent` (lliure). `status`: `confirmed` / `tentative` / `cancelled` (un esborrat arriba com a `cancelled` amb només `id`). Tot el dia = `start.date` (fi exclusiva) vs `start.dateTime`. `etag` i `updated` per versió. `id` es pot fixar a la creació (base32hex `a–v0–9`, 5–1024 caràcters): un UUID del bloc sense guions hi encaixa i fa la creació idempotent.
- **`extendedProperties.private`**: clau ≤ 44, valor ≤ 1024, ≤ 300 propietats / 32 kB; només visibles en aquesta còpia. Útil per desar `whitespringBlockId` + `version`. **No es pot combinar `privateExtendedProperty` amb `syncToken`**.
- **Sincronització incremental.** Primer una llista completa (es pot filtrar amb `timeMin`), després `syncToken` → `nextSyncToken` (a l'última pàgina). Amb `syncToken` no s'admeten `timeMin`, `timeMax`, `q`, `orderBy`, `updatedMin`, `iCalUID`, `*ExtendedProperty`, i els esborrats sempre hi surten. **410 Gone** → esborrar l'estat local i fer sincronització completa. `maxResults` ≤ 2500.
- **Push (`events.watch`).** Cal un endpoint **HTTPS públic amb certificat vàlid**; la notificació **no porta dades** (només capçaleres `X-Goog-*`) i cal fer igualment `events.list` amb `syncToken`. Els canals caduquen (sense TTL màxim documentat) i **no es renoven sols**: cal `watch` amb un `id` nou. Google avisa que no són 100% fiables: cal polling igualment.
- **Quotes.** 600 peticions/min per usuari i projecte, 10.000/min per projecte, 1.000.000/dia. Errors `403`/`429 usageLimits` amb *backoff* exponencial. "Límits operatius" no quantificats en escriure molt seguit al mateix calendari.

### 2. iCloud i CalDAV genèric

- **Credencial.** Només contrasenya d'aplicació (exigeix 2FA a l'Apple Account; màxim 25 actives). Canviar la contrasenya principal les **revoca totes**: la connexió falla amb 401 sense avís. No hi ha OAuth per a CalDAV de tercers.
- **Descoberta.** `https://caldav.icloud.com/` (o `/.well-known/caldav`) → PROPFIND `current-user-principal` → PROPFIND `calendar-home-set`, que apunta a un host de partició (`pNN-caldav.icloud.com`) propi de cada compte: cal seguir redireccions i desar l'URL descoberta. Un GET simple retorna 400.
- **Capacitats mesurades (perfil python-caldav, 2026-10):** `free-busy-query` → **400, no suportat**: cal un `REPORT calendar-query` amb `time-range` i calcular l'ocupació nosaltres. MKCALENDAR (crear calendari) no hi consta com a no suportat → **probablement funciona, UNVERIFIED**. `sync-collection` funciona però ignora `DAV:limit`. Un filtre per UID a `calendar-query` → 412 (cal adreçar per URL `<uid>.ics`). Esdeveniments sense `DTEND` → rebutjats (sempre escriure `DTEND`). `If-Match: *` va al revés → usar sempre l'etag concret. Mateix UID en dos calendaris → rebutjat.
- **Detecció de canvis.** `sync-collection` (RFC 6578, token) com a camí principal; `getctag` + etags com a alternativa; després `calendar-multiget` dels canviats. **No hi ha push** per a tercers: polling.
- **Escriptura.** `PUT <calendari>/<uid>.ics` amb `If-None-Match: *` (crear) o `If-Match: <etag>` (actualitzar; 412 = conflicte). UID estable ja existent (`block-<uuid>@whitespring`). Propietats `X-WHITESPRING-*`: RFC 5545 diu que s'han de conservar; **UNVERIFIED** que iCloud o l'app Calendari d'Apple les mantinguin després d'una edició de l'usuari. Per tant, la correspondència s'ha de fer pel UID/URL, no per la X-.
- **Límits de ritme d'iCloud:** no documentats (**UNVERIFIED**).
- **Altres servidors.** Fastmail i Nextcloud són CalDAV complet (contrasenya d'aplicació). Nextcloud (SabreDAV): rebutja `time-range` sense tipus de component (cal posar `VEVENT`) i el `sync-token` té casos trencats (talla respostes sense 507). Cada servidor té peculiaritats: cal un camí conservador (time-range amb `comp-filter VEVENT`, etags concrets, `DTEND` sempre) i proves contra un servidor real.

### 3. Llibreries (npm, 2026-11-10)

| Paquet | Versió | Llicència | Darrera publicació | Nota |
|---|---|---|---|---|
| `tsdav` | 2.5.0 | MIT | 2026-10-15 | Client CalDAV/CardDAV en TS (descoberta, sync-collection, multiget). Deps `xml-js`, `debug` |
| `ical-generator` | 11.1.3 | MIT | 2026-11-10 | Només genera; el repo ja té un generador propi |
| `node-ical` | 0.27.6 | Apache-2.0 | 2026-11-08 | Parser; deps `rrule-temporal` + `temporal-polyfill` |
| `ical.js` | 2.2.1 | **MPL-2.0** | 2025-08-08 | Parser complet, però **fora de la llista** de llicències admeses |
| `dav` | 1.8.0 | **MPL-2.0** | 2022-06 | Abandonat i MPL: descartat |
| `googleapis` | 189.0.0 | Apache-2.0 | 2026-10-30 | Totes les API de Google: enorme |
| `@googleapis/calendar` | 20.1.0 | Apache-2.0 | 2026-10-03 | Només Calendar; dep `googleapis-common` |
| `google-auth-library` | 11.3.4 | Apache-2.0 | 2026-11-09 | OAuth + refresc; deps `gaxios`, `gcp-metadata`, `jws`… |

L'API de Google és REST JSON simple (5–6 crides: token, refresc, calendarList, calendars.insert, freeBusy, events list/insert/patch/delete): un client propi amb `fetch` és petit i evita dependències. CalDAV és XML (PROPFIND/REPORT + multistatus) i té més vores; `tsdav` estalvia la descoberta i el sync, però el parseig d'ICS entrant continua calent (només VEVENT senzills: DTSTART/DTEND/UID/STATUS/TRANSP/RRULE per saber que és recurrent). Un parser mínim propi és viable perquè només llegim ocupació i els nostres esdeveniments; les recurrències alienes (expandir RRULE) són la part cara: es poden evitar demanant al servidor `<C:expand>` al `calendar-query` (**UNVERIFIED** a iCloud).

### 4. Credencials en repòs

- Refresh tokens de Google i contrasenyes d'aplicació són credencials completes del calendari de la persona: **mai en clar a la BD, als logs, a les exportacions ni a les respostes de l'API** (només "connectat / error / darrera sincronització").
- Pràctica habitual: AES-256-GCM amb clau de 32 bytes d'una variable d'entorn (p. ex. `CALENDAR_ENCRYPTION_KEY`), IV aleatori per valor, desat `iv|ciphertext|tag` + un `key_id` per poder rotar. Implicacions: sense clau la integració queda desactivada (l'app funciona igual); perdre la clau obliga a reconnectar (no hi ha pèrdua de dades de Whitespring); les còpies de la BD no exposen credencials si la clau no hi va; cal un procediment de rotació (re-xifrar). `node:crypto` ho fa sense dependències.
- El *client secret* de Google també és un secret de la instal·lació (env, no BD ni bundle).

### 5. Bidireccional: patrons i trampes

- **Bucles d'eco.** Després d'escriure, desar l'`etag` (i `updated`/`sequence`) retornat; en llegir canvis, ignorar els que tenen el mateix etag. Desar també la `version` del bloc que es va publicar.
- **Conflictes.** Si tots dos costats canvien entre dues sincronitzacions: proposta *last-writer-wins* comparant `updated` del proveïdor amb `updated_at` del bloc, o *Whitespring guanya* amb avís. Escriure sempre condicionat (`If-Match` / etag) i reintentar amb l'estat nou. El `version`/409 actual de `planning` encaixa.
- **Què es sincronitza de tornada.** Només inici i fi (moure/redimensionar). Títol i descripció són de Whitespring: si l'usuari els edita al calendari, es reescriuen o s'ignoren (decidir); mai es canvia la tasca. Un esdeveniment mogut a "tot el dia" o a més de 24 h no és un bloc vàlid (`block_too_long`): cal una regla (ignorar i marcar error).
- **Esborrats.** Esborrar el bloc → esborrar l'esdeveniment. Esborrar l'esdeveniment al calendari → proposta: esborrar el bloc (o desenllaçar-lo); decidir i auditar. Un 410/404 en actualitzar = l'esdeveniment ja no hi és.
- **Recurrències.** Només escrivim esdeveniments únics. Si l'usuari converteix el nostre esdeveniment en recurrent, cal tractar-lo com a desenllaçat. Els esdeveniments aliens recurrents només compten com a ocupació (Google: `singleEvents=true` o freeBusy; CalDAV: expandir).
- **Zones horàries.** Escriure en UTC (`dateTime` amb `Z` / `DTSTART:...Z`) evita VTIMEZONE; opcionalment `timeZone` = `display_tz` perquè es vegi bé. Tot el dia (`date`) són dates civils, no instants.
- **Privacitat.** Els esdeveniments aliens només com a intervals ocupats (sense títols) si no es decideix el contrari; `transparent` i `cancelled` no ocupen; `tentative` → decidir (proposta: ocupa, marcat provisional).
- **Fallades.** Token revocat / 401 / contrasenya canviada → estat "cal reconnectar", sense reintents infinits. La planificació mai depèn de la sincronització.

## Opcions

**A. Polling per a tots dos.** Google: `events.list` amb `syncToken` sobre el calendari propi + `freeBusy` per a l'ocupació; CalDAV: `sync-collection` (o ctag + etags) + `calendar-query` amb time-range. Cadència p. ex. 5 min per persona connectada, i immediata després d'una acció a Whitespring. Treball en una cua sobre PostgreSQL (com `email_outbox`). Funciona sense URL pública; latència de minuts per als canvis fets al calendari. Quota de sobres (600/min/usuari).

**B. Push de Google + polling.** A més d'A, `events.watch` sobre el calendari propi quan `APP_URL` és HTTPS públic, amb renovació de canals i polling de seguretat. Menys latència a Google; més superfície (endpoint públic, validació de `X-Goog-Channel-Token`, renovació). CalDAV continua en polling.

**C. Llibreries vs clients propis.** C1: `@googleapis/calendar` + `google-auth-library` + `tsdav` + `node-ical` (tot Apache/MIT, ~15 dependències transitives). C2: REST propi per a Google + `tsdav` per a CalDAV + parser ICS mínim propi. C3: tot propi (fetch + XML mínim + ICS propi).

## Recomanació (proposta: decideix el propietari)

**Opció A + C2.** Polling amb `syncToken` / `sync-collection` i ocupació per `freeBusy` (Google) o `calendar-query` time-range (CalDAV), en una cua sobre PostgreSQL; sense webhooks a la v0.8.0 (B es pot afegir després sense canviar el model). Calendari secundari propi "Whitespring" (`calendar.app.created` a Google, MKCALENDAR a CalDAV amb alternativa de triar-ne un d'existent si falla). Àmbits Google mínims: `calendar.app.created` + `calendar.freebusy` (+ `calendar.calendarlist.readonly` si es vol triar quins calendaris compten). Correspondència bloc ↔ esdeveniment en una taula pròpia (proveïdor, URL/id, etag, versió publicada), id d'esdeveniment derivat del UUID del bloc. Client Google propi amb `fetch`; `tsdav` (MIT, actiu) per a CalDAV si les proves contra iCloud ho confirmen, i parser ICS mínim propi. Credencials amb AES-256-GCM i clau a l'entorn; sense clau, integració desactivada.

Cal documentar a `docs/deployment.md` que cada instal·lació crea el seu client OAuth de Google i que, fora de Workspace intern, queda com a app no verificada (avís + 100 usuaris) o ha de passar la verificació de Google pel seu compte. Abans d'implementar: provar contra un compte iCloud real MKCALENDAR, conservació de `X-` i `expand` (**UNVERIFIED**).
