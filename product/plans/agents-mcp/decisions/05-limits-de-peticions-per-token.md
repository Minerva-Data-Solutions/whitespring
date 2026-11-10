## Question

Quins límits de peticions per token (i per agent) apliquem, on es guarden (PostgreSQL, sense Redis) i com es comuniquen (capçaleres `RateLimit-*`, 429 amb `Retry-After`)? Han de ser diferents per a lectura i escriptura?

## Done means

Valors per defecte, emmagatzematge i contracte d'errors confirmats.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10): **600 lectures i 120 escriptures per minut i per token.**

- Lectura = `GET`/`HEAD` (i eines MCP de lectura); escriptura = la resta. Les crides MCP compten com a peticions del mateix token.
- Finestra fixa d'un minut guardada a PostgreSQL (cap Redis); vàlida amb diverses rèpliques.
- En superar-lo: 429 `rate_limited` amb `Retry-After`. Totes les respostes amb token porten `RateLimit-Limit`, `RateLimit-Remaining` i `RateLimit-Reset`.
- INICIAL: ajustable per variables d'entorn de la instal·lació (`API_RATE_READ_PER_MINUTE`, `API_RATE_WRITE_PER_MINUTE`). Les sessions de navegador no tenen aquest límit (ja tenen els propis d'inici de sessió).
