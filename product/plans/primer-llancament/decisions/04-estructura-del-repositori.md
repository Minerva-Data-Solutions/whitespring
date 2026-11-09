## Question

Una sola app Nuxt a l'arrel (`server/` amb domini, persistència i migracions) o el monorepo `packages/db` + `apps/web` que demana la regla `database-design`? Whitespring és un monòlit d'un sol desplegable i es distribuirà com a codi obert.

## Done means

Estructura de carpetes escollida pel propietari i, si contradiu la regla `database-design`, l'excepció queda escrita a AGENTS.md.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- [Versions i runtime de l'stack](./02-versions-i-runtime-de-l-stack.md)

## Forge

- Gitea: TBD (sense repo)
- GitHub: TBD (sense repo)

## Answer

CONFIRMAT pel propietari (2026-11-09).

- **App Nuxt única a l'arrel** (un `package.json`, un `bun.lock`). Sense monorepo ni `packages/db` → excepció a la regla `database-design`, escrita a AGENTS.md.
- **Capes, amb el domini als serveis** dins `server/`:
  - `server/api/v1/<recurs>/` — endpoints prims: sessió, validació, autorització, projecció de resposta.
  - `server/services/<domini>/` — regles de negoci (`projects`, `time`, `planning`, `finance`, `portal`, `publishing`, `access`…). Els permisos s'apliquen aquí perquè els reutilitzin la UI interna, el portal i futures integracions.
  - `server/database/` — `getDb()`, `schema/<domini>.ts` (Drizzle) i `migrations/`.
- Si algun dia cal un procés separat (worker), s'extreu de `server/services/` en aquell moment, no abans.
