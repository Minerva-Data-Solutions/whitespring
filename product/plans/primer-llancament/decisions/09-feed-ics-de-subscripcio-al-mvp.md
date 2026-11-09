## Question

A més de la descàrrega ICS (dins l'abast), el MVP inclou un feed de subscripció amb token revocable perquè Notion Calendar (o el proveïdor que hi ha darrere) es refresqui sol? Quin compte rebria els blocs planificats?

## Done means

Decisió presa: només descàrrega, o descàrrega + feed (amb abast, dades mínimes i rotació del token definits).

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD (sense repo)
- GitHub: TBD (sense repo)

## Answer

CONFIRMAT pel propietari (2026-11-09):

- **v0.1.0 inclou descàrrega ICS + feed de subscripció només per als blocs planificats** de l'usuari.
- Sessions reals: **només descàrrega**, en un fitxer separat, perquè no ocupin la disponibilitat d'un calendari que es fa servir per reservar.
- Compte de destinació: **Google** (darrere de Notion Calendar). El feed és genèric (RFC 5545), no un connector de Google.

INICIAL (detall per a la fase B):

- Token aleatori per usuari, desat com a hash, revocable i regenerable des de la UI; la URL es mostra com a credencial de lectura.
- Abast: només blocs propis, finestra acotada (−14 a +60 dies), camps mínims (tasca, projecte, hores). Res d'imports, costos ni notes privades. Els blocs d'àrea personal hi surten perquè el feed és del mateix usuari.
- `UID` estable per bloc, perquè moure'l l'actualitzi i no el dupliqui.
- La ruta és pública per a Google (sense cookie) → rate limiting i respostes que no revelen si un token existeix.
- Text de la UI: «subscripció; s'actualitza al ritme del proveïdor», mai «sincronització». La freqüència de refresc de Google no s'ha verificat i no s'ha de prometre.
