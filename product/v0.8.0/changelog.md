# Changelog — v0.8.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **publicada** (2026-11-11). La integració està apagada per defecte i **encara no s'ha provat amb comptes reals de Google ni d'iCloud** (només amb proveïdors simulats).

## [0.8.0] — 2026-11-11

### Added

- Connexions de calendari (OR-1): cada persona connecta, a Configuració → Calendari, el seu Google Calendar (OAuth amb el client de la instal·lació, només l'àmbit d'un calendari propi i d'ocupació) o un compte iCloud/CalDAV (contrasenya d'aplicació, provada abans de desar). Whitespring crea un calendari «Whitespring» o la persona en tria un. Les credencials es guarden xifrades (AES-256-GCM, `CALENDAR_ENCRYPTION_KEY`) i mai surten. L'administració veu qui ho té connectat i l'estat, i ho pot desconnectar; desactivar una persona la desconnecta. Configuració → Integracions en mostra la disponibilitat. API: `/api/v1/me/calendar…`, `/api/v1/calendar-connections`. Migració 0023. Dependència nova: `tsdav` 2.5.0 (MIT).
- Ocupació a Planificació (OR-2): Whitespring llegeix l'ocupació del calendari connectat (Google: lliure/ocupat del calendari principal; CalDAV: els calendaris triats) i la desa només com a intervals, sense títols. Planificació la mostra ratllada («Ocupat», «Potser ocupat») a qui planifica aquella persona; crear o moure un bloc a sobre avisa (`overlapsBusy`). Planificar la setmana no hi posa blocs i la propera tasca no compta com a «planificat ara» un bloc a sobre d'una reunió. Sincronització en una cua a PostgreSQL (cada 15 min Google, 5 min CalDAV), botó «Sincronitza ara» i avís quan cal tornar a connectar. API: `GET /api/v1/planned-blocks/busy`, `POST /api/v1/me/calendar/sync`.
- Publicació de blocs (OR-3): tots els blocs planificats d'una persona amb calendari connectat (els que es fa ella i els que li planifiquen altres persones o agents) es publiquen al seu calendari «Whitespring» com a «Tasca · Projecte» amb un enllaç a Whitespring, mai hores, imports ni notes. En connectar es publiquen els d'avui endavant; crear, moure, copiar, esborrar o canviar de persona un bloc, i canviar el nom de la tasca o del projecte, s'hi reflecteix en pocs segons. Desconnectar retira el calendari (o els nostres esdeveniments) del proveïdor i deixa els blocs a Whitespring.
- Canvis des del calendari (OR-4): moure un bloc al calendari el mou a Whitespring i esborrar-lo l'esborra (mai venciments ni hores reals), amb la persona a l'auditoria. Si s'ha mogut als dos costats, guanya el canvi més recent. Un esdeveniment convertit en tot el dia, recurrent o de més de 24 h es torna a escriure com el bloc i la persona en rep l'avís; el títol el mana Whitespring. Google avisa a l'instant quan la instal·lació és pública per HTTPS (`/calendar/google/notify`, canal renovat cada setmana) i, a més, es consulta cada 15 min; CalDAV, cada 5 min. «Sincronitza ara» també llegeix els canvis.
- Accessibilitat de les vistes noves (OR-5): la matriu A19 inclou ara 52 vistes (el calendari connectat, desconnectat, amb el formulari de CalDAV i pendent de tornar a connectar; l'ocupació a Planificació) × escriptori/375 px × clar/fosc, sense cap violació; nou recorregut amb teclat per triar els calendaris d'ocupació, planificar sobre una franja ocupada i fer servir el formulari de CalDAV, a escriptori i a 375 px.

### Security

- Les peticions a servidors triats per persones o clients (CalDAV, documents de clients OAuth) passen per un `fetch` protegit: només `https` i mai adreces de la xarxa interna, comprovat a cada salt.

### Docs

- Docs i verificació (OR-6): guia de calendaris reals a `docs/deployment.md` (client de Google pas a pas i estat de publicació, `CALENDAR_ENCRYPTION_KEY`, iCloud) i actualització a la v0.8.0; `docs/integrations.md`, permisos, decisions, README i AGENTS.md al dia; criteris A05, A16, A17, A19 i A20 revisats.

### Migrations

- 0023 `calendar`: taules `calendar_connections`, `calendar_event_links`, `calendar_busy` i `calendar_jobs`. Additiva.
