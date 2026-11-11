# Calendari real

## Destination

Brief + spec slim de la **v0.8.0 `calendari-real`**, sense decisions obertes: cada persona connecta el seu calendari
(Google Calendar o iCloud/CalDAV), Whitespring en llegeix l'ocupació per planificar, hi publica els blocs planificats i
manté tots dos costats alineats (bidireccional), sense tocar mai venciments ni hores reals.

## Notes

- Versió: **v0.8.0** (tema CONFIRMAT pel propietari, 2026-11-10).
- CONFIRMAT (2026-11-10):
  - Proveïdors: **Google Calendar** i **iCloud / CalDAV**.
  - Direcció: **llegir ocupació**, **publicar blocs** i **bidireccional**.
  - Comptes: **cada persona connecta el seu**.
- Canvi respecte del macro prompt: la «sincronització bidireccional de calendaris» era fora del MVP i «no confirmada» (§8 2); ara el propietari la confirma per a aquests dos proveïdors. Continua sent cert que no s'inventa cap API d'escriptura de Notion Calendar: s'integra contra el proveïdor.
- Invariants que no canvien: venciment ≠ bloc planificat ≠ sessió real; moure un bloc (o el seu esdeveniment) mai canvia el venciment ni les hores; no s'exporta automàticament el temps treballat a un calendari de disponibilitat; descripcions sense dades financeres; l'app funciona sense cap calendari connectat (A17).
- Serà la primera integració externa real amb credencials per persona: cal decidir com es guarden (xifrat en repòs) i elevar res que sigui dependència obligatòria (no ho ha de ser).
- Base: planificació (blocs) i ICS de la v0.1–v0.5; OAuth propi de la v0.7.0 (com a client, ara és al revés: Whitespring és el client de Google).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.

## Decisions so far

- [Dades i privacitat del calendari](./decisions/02-dades-i-privacitat-del-calendari.md) — blocs publicats com «Tasca · Projecte» + enllaç; dels esdeveniments aliens només l'interval ocupat; l'ocupació la veu qui pot planificar la persona.
- [Model de sincronització](./decisions/03-model-de-sincronitzacio.md) — avisos de Google + consulta cada 5 min per a iCloud; guanya el darrer canvi; esborrar l'esdeveniment esborra el bloc (mai hores ni venciment); provisionals = ocupats.
- [Connexió, credencials i publicació](./decisions/04-connexio-credencials-i-publicacio.md) — client de Google per variables d'entorn; es publiquen tots els blocs de la persona; l'admin només veu qui i l'estat; credencials xifrades (`CALENDAR_ENCRYPTION_KEY`).
- [Capacitats de Google Calendar i CalDAV](./decisions/01-capacitats-de-google-calendar-i-caldav.md) ([asset](./assets/01-capacitats-de-google-calendar-i-caldav.md)) — recerca: client OAuth propi per instal·lació (Google), contrasenyes d'aplicació (iCloud), sense push fiable; proposta de consulta periòdica i calendari propi «Whitespring».

## Not yet specified

<!-- buit: destinació assolida (2026-11-10) -->

## Out of scope

- Notion Calendar com a API (no n'hi ha d'escriptura; es fa contra el proveïdor).
- Microsoft 365 / Outlook (no triat per a la v0.8.0).
- Calendaris compartits d'empresa (cada persona el seu).
- Convertir esdeveniments en hores reals.
