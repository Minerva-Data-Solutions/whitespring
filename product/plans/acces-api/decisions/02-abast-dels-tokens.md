## Question

Un token pot fer tot el que pot fer el seu propietari, o es limita amb abasts (p. ex. lectura / escriptura per família de recursos: projectes, tasques, temps, planificació, exportacions)? Si hi ha abasts, quins i amb quina granularitat?

## Done means

Model d'abast decidit (herència completa o llista d'abasts concrets) i com es combina amb els permisos del propietari (mai més que el propietari).

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-09)

## Blocked by

- [Encaix del plugin apiKey de Better Auth](./04-encaix-del-plugin-apikey-de-better-auth.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-09).

- Dos abasts: **`read`** (només `GET`/`HEAD`) i **`write`** (tot el que pot el propietari). Un token `write` inclou `read`.
- Sempre **limitat pels permisos del propietari**: el token mai pot més que la persona o l'agent que l'ha emès; els permisos es tornen a llegir de la BD a cada petició.
- Fora de l'abast de qualsevol token, fins i tot `write`: gestionar tokens, gestionar usuaris, agents i invitacions, i canviar la configuració d'instal·lació. Aquestes rutes exigeixen sessió de navegador (403 `token_not_allowed`).
- Un token amb abast insuficient respon 403 `insufficient_scope`.
