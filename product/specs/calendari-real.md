# Calendari real — spec

## Version & scope

**v0.8.0** · brief [features/calendari-real.md](../features/calendari-real.md) · mapa [calendari-real](../plans/calendari-real/map.md).

**Dins:** R1–R4 del brief.

**Fora:**
- Microsoft 365 / Outlook.
- Calendaris d'empresa compartits.
- Més d'una connexió per persona.
- Convertir esdeveniments en hores reals.
- Publicar sessions reals al calendari.
- Notion Calendar com a API.

## Decisions locked

Tiquets:
- [01](../plans/calendari-real/decisions/01-capacitats-de-google-calendar-i-caldav.md) ([asset](../plans/calendari-real/assets/01-capacitats-de-google-calendar-i-caldav.md))
- [02](../plans/calendari-real/decisions/02-dades-i-privacitat-del-calendari.md)
- [03](../plans/calendari-real/decisions/03-model-de-sincronitzacio.md)
- [04](../plans/calendari-real/decisions/04-connexio-credencials-i-publicacio.md)

INICIAL fixades aquí:
- **Servei:** `server/services/calendar-sync/` amb un adaptador per proveïdor (`google.ts`, `caldav.ts`) darrere d'una interfície comuna:
  - `connect`, `ensureCalendar`, `busy(from, to)`;
  - `upsertEvent(block)`, `deleteEvent(link)`, `changes(cursor)`.

  `sync.ts` aplica les regles i no sap res del proveïdor.
- **Google:** client propi amb `fetch`, sense `googleapis`.
  - OAuth web amb `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, `access_type=offline` i `prompt=consent`.
  - Àmbits `calendar.app.created` i `calendar.freebusy`.
  - Retorn a `APP_URL/api/v1/me/calendar/google/callback`, amb `state` lligat a la sessió.
  - Id de l'esdeveniment derivat del UUID del bloc (base32hex).
  - Canvis amb `events.list` i `syncToken` (410 → sincronització completa).
  - Ocupació amb `freeBusy`.
- **CalDAV:** `tsdav` (MIT) per a la descoberta i `sync-collection`, i un parser ICS mínim propi (VEVENT: UID, DTSTART, DTEND, STATUS, TRANSP).
  - UID `block-<uuid>@whitespring`.
  - Escriptura amb `If-None-Match: *` / `If-Match: <etag>`.
  - Ocupació per `calendar-query` amb `time-range`, i `<C:expand>` si el servidor el suporta.
  - Si MKCALENDAR falla, la persona tria un calendari existent per als blocs.
- **Avisos de Google:** `events.watch` sobre el calendari «Whitespring» quan `APP_URL` és HTTPS.
  - `POST /calendar/google/notify` és públic i valida `X-Goog-Channel-Token` contra el canal desat. Només posa a la cua una sincronització.
  - Els canals es renoven 1 dia abans de caducar.
  - Consulta de seguretat cada 15 min.
- **Cua:** taula `calendar_jobs` (com `email_outbox`), executada pel planificador existent.
  - Feines: `publish_block`, `delete_block`, `pull_changes`, `refresh_busy`, `renew_channel`.
  - Reintents amb espera creixent. Un 401 o `invalid_grant` passen la connexió a «cal reconnectar» sense reintentar.
- **Ecos:** cada enllaç bloc↔esdeveniment desa l'etag i la `version` del bloc publicada. Un canvi entrant amb el mateix etag s'ignora, i un canvi local amb la mateixa versió no es torna a publicar.
- **Conflicte:** es compara l'`updated` del proveïdor amb l'`updated_at` del bloc des de la darrera sincronització. Guanya el més recent, i l'altre canvi va a l'auditoria (`calendar.conflict`).
- **Xifrat:** AES-256-GCM (`node:crypto`), amb una clau de 32 bytes en base64 a `CALENDAR_ENCRYPTION_KEY` i un `key_id`. Sense clau, `calendar_unavailable` (503) i la UI ho explica.
- **Ocupació:** la finestra va de −2 setmanes a +8 setmanes.
  - Es desa a `calendar_busy` (només `starts_at`, `ends_at` i `tentative`, sense cap text) i es refresca amb cada sincronització.
  - Planificació la rep a `GET /planned-blocks/busy?userId&from&to`, amb els mateixos permisos que veure els blocs d'aquella persona.
- **Eines d'assistència:** `planWeek` i `nextTask` compten l'ocupació com a temps ocupat. El pla no hi posa blocs, i un bloc planificat ara a sobre d'una reunió no compta com a «planificat ara».
- **Migració:** 0023 `calendar`, additiva.

## User stories & flows

1. **Connectar Google:**
   1. Configuració → El meu calendari → «Connecta Google».
   2. La pantalla de Google, i la tornada a Whitespring.
   3. Es crea el calendari «Whitespring».
   4. Es publiquen els blocs existents des d'avui, es llegeix l'ocupació i s'obre el canal d'avisos.
2. **Connectar iCloud:** el mateix lloc → «Connecta iCloud / CalDAV» (servidor, usuari, contrasenya d'aplicació) → prova de connexió → calendari «Whitespring» (o en tria un) → tria quins calendaris compten com a ocupació.
3. **Planificar:** Planificació mostra les franges ocupades (ratllades, «Ocupat», sense detall) de la persona que es mira. El diàleg de bloc avisa si el bloc cau sobre una franja ocupada.
4. **Moure al calendari:** la persona arrossega l'esdeveniment al calendari → avís de Google o consulta d'iCloud → el bloc es mou (auditat, `via: calendar`). Esborrar-lo esborra el bloc.
5. **Estat:** la persona veu l'estat de la connexió («sincronitzat fa 2 min», «cal reconnectar» amb el motiu), el botó «Sincronitza ara» i «Desconnecta». L'administració veu la llista de persones amb calendari, el proveïdor i l'estat, i en pot desconnectar.

## Architecture touchpoints

- **`server/database/schema/calendar.ts`:**
  - `calendar_connections` (user, provider, credencials xifrades, calendari, cursor, canal, estat, timestamps);
  - `calendar_event_links` (block, connection, event id/url, etag, published version, updated);
  - `calendar_busy`;
  - `calendar_jobs`.
- **`server/services/calendar-sync/*`:**
  - adaptadors i `sync.ts`;
  - `crypto.ts`;
  - integració amb `planning.ts`: crear, moure o esborrar un bloc posa a la cua la feina de publicar.
- **`server/plugins/scheduler.ts`:** executa la cua.
- **Rutes:** `server/routes/calendar/google/notify.post.ts` (fora de `/api/v1`, públic).
- **Contractes `/api/v1`:** connexió pròpia, admin, ocupació.
- **UI:**
  - targeta «El meu calendari» a Configuració;
  - llista de connexions a Configuració → Persones (admin);
  - franges ocupades i avís al diàleg de Planificació;
  - estat a Integracions.

## API

**Persona:**
- `GET /me/calendar`: estat de la connexió, sense secrets.
- `POST /me/calendar/google/start`: retorna l'URL de consentiment.
- `GET /me/calendar/google/callback`: redirecció, sessió.
- `POST /me/calendar/caldav` (`{ serverUrl?, username, appPassword }`), que prova la connexió abans de desar-la.
- `PUT /me/calendar/busy-calendars` (CalDAV: quins calendaris compten).
- `POST /me/calendar/sync`: sincronitza ara, amb `Idempotency-Key`.
- `DELETE /me/calendar`.

**Admin:**
- `GET /calendar-connections` (persona, proveïdor, estat i data de la darrera sincronització).
- `DELETE /calendar-connections/{userId}`.

**Planificació:** `GET /planned-blocks/busy?userId&from&to` → `[{ startsAt, endsAt, tentative }]`.

**Errors nous:**
- `calendar_unavailable` (sense clau o sense `GOOGLE_*`)
- `calendar_auth_failed`
- `calendar_already_connected`
- `calendar_not_connected`
- `caldav_unreachable`
- `invalid_calendar_server`

Les rutes de connexió són `auth: 'session'`, perquè connectar el calendari és personal (cap token ho pot fer). Llegir-ne l'estat i l'ocupació sí que es pot fer amb token.

## Schema

- **`calendar_connections`:** id, user_id (únic), provider (`google` | `caldav`), server_url, username, `secret_enc`, `secret_key_id`, calendar_id, calendar_url, busy_calendars (jsonb), sync_cursor, channel_id, channel_token_hash, channel_expires_at, status (`ok` | `syncing` | `reauth` | `error`), last_error_code, last_synced_at, timestamps.
- **`calendar_event_links`:** block_id (únic), connection_id, event_ref, etag, published_version, remote_updated_at, timestamps.
- **`calendar_busy`:** connection_id, starts_at, ends_at, tentative; índex per (connection, starts_at).
- **`calendar_jobs`:** id, connection_id, kind, block_id?, run_after, attempts, last_error_code, done_at.
- El bloc no canvia d'estructura: el que es mou des del calendari es fa amb `updateBlock` i l'actor del sistema (`via: calendar` a l'auditoria).

## Behaviors

Per ordre de risc:
1. **Credencials:**
   - Mai surten de `calendar-sync/crypto.ts` en clar, excepte cap al proveïdor.
   - No apareixen a l'API, a les exportacions, als logs ni a l'auditoria.
   - Una BD copiada sense la clau no les revela.
2. **Les franges ocupades no porten text** i només les veu qui pot veure els blocs d'aquella persona. Per a la resta, la llista és buida i no hi ha cap 404 que en reveli l'existència. L'admin no veu esdeveniments.
3. **Cap sincronització toca hores reals ni venciments.** Un esdeveniment mogut a una forma no vàlida (tot el dia, més de 24 h, recurrent) no canvia el bloc: es torna a escriure l'esdeveniment i la persona en rep l'avís.
4. **Sense ecos ni bucles:**
   - Publicar → llegir el propi canvi no fa res.
   - Dues sincronitzacions alhora per a la mateixa connexió s'executen una sola vegada (bloqueig per connexió).
   - Conflictes: guanya el més recent, i queda auditat.
5. **Esborrats:**
   - Esborrar l'esdeveniment esborra el bloc (auditat).
   - Esborrar el bloc esborra l'esdeveniment.
   - Desconnectar no esborra cap bloc i retira, si pot, els esdeveniments del calendari «Whitespring».
6. **Avisos de Google:** un avís amb un canal o token desconegut → 200 sense fer res. Els avisos no porten dades, i la sincronització sempre torna a llegir.
7. **Fallades:** l'app i la planificació funcionen igual si el proveïdor no respon. Els errors d'autenticació passen a «cal reconnectar» sense reintentar sense fi, i la resta es reintenta amb espera creixent.
8. **Desactivar una persona** desconnecta el seu calendari (credencials esborrades).

## Build tickets

### OR-1 — Connexions i credencials

- **Scope:**
  - migració 0023;
  - xifrat i `CALENDAR_ENCRYPTION_KEY`;
  - Google OAuth (inici, tornada, `state`) i CalDAV (prova i descoberta) per crear la connexió i el calendari «Whitespring»;
  - `GET|DELETE /me/calendar`;
  - llista i desconnexió per a l'admin;
  - estat a Integracions;
  - targeta «El meu calendari»;
  - desconnexió en desactivar.
- **Done means:**
  - una persona connecta Google i iCloud (provat amb comptes reals) i en veu l'estat;
  - les credencials només existeixen xifrades;
  - sense clau, tot respon `calendar_unavailable` i l'app funciona.

### OR-2 — Ocupació a Planificació

- **Scope:**
  - lectura d'ocupació (freeBusy de Google; time-range de CalDAV, amb tria de calendaris);
  - `calendar_busy`;
  - `GET /planned-blocks/busy`;
  - franges a Planificació i avís al diàleg;
  - `planWeek` i `nextTask` les respecten.
- **Done means:**
  - una reunió al calendari surt com a «Ocupat» a la planificació de la persona i de qui la planifica, sense text;
  - el pla de la setmana no hi posa blocs.

### OR-3 — Publicació de blocs

- **Scope:**
  - cua `calendar_jobs` al planificador;
  - publicar, actualitzar i esborrar esdeveniments en crear, moure o esborrar blocs;
  - publicació inicial en connectar;
  - títol «Tasca · Projecte» i enllaç;
  - enllaços amb etag i versió.
- **Done means:** crear, moure i esborrar un bloc es veu al calendari «Whitespring» de Google i d'iCloud en pocs segons, sense duplicats.

### OR-4 — Canvis des del calendari (bidireccional)

- **Scope:**
  - canvis incrementals (`syncToken`, `sync-collection`);
  - moure o esborrar el bloc des de l'esdeveniment;
  - regla del darrer canvi i auditoria;
  - formes no vàlides tornades a escriure amb avís;
  - avisos de Google (`events.watch`, endpoint, renovació) i consulta cada 5 / 15 min;
  - «Sincronitza ara».
- **Done means:**
  - moure un esdeveniment a Google mou el bloc en segons (avís) i a iCloud en ≤ 5 min;
  - esborrar-lo l'esborra;
  - un conflicte el guanya el canvi més recent;
  - les hores reals i els venciments no canvien mai.

### OR-5 — Accessibilitat de les vistes noves

- **Scope:**
  - matriu A19 amb la targeta «El meu calendari» (desconnectat, connectat, cal reconnectar), el formulari de CalDAV, la llista de l'admin i Planificació amb franges ocupades;
  - recorregut amb teclat pel formulari de CalDAV (amb un error clar: un servidor de prova local no es pot connectar perquè la protecció contra adreces internes ho impedeix), la tria de calendaris d'ocupació i planificar sobre una franja ocupada amb l'avís.
- **Done means:** zero violacions, i el recorregut passa a escriptori i a 375 px.

### OR-6 — Docs i verificació

- **Done means:**
  - `docs/deployment.md` explica el client de Google (pas a pas, àmbits, mode de publicació i avís d'app no verificada), `CALENDAR_ENCRYPTION_KEY` (generació, còpia i rotació) i iCloud (contrasenya d'aplicació);
  - `docs/integrations.md`, `docs/permissions.md` i `docs/verification.md` són al dia;
  - el canvi respecte del macro prompt (bidireccional) està documentat;
  - els criteris A05, A16, A17 i A20 estan revisats.
