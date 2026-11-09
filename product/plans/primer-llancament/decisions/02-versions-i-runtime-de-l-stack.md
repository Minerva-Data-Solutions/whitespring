## Question

Quines versions estables i compatibles cal fixar avui de Nuxt, Nitro, Node LTS, Bun, PostgreSQL, Drizzle ORM/Kit, Better Auth, Tailwind i DaisyUI (amb llicències), i el servidor de producció ha d'executar-se amb Node o amb Bun?

## Done means

Hi ha un asset amb una taula de versions a fixar, fonts primàries i data de consulta, llicència de cada peça i una recomanació de runtime de producció argumentada.

## Type

research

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

Asset: [02-versions-i-runtime-de-l-stack](../assets/02-versions-i-runtime-de-l-stack.md) (consultat 2026-11-09).

INICIAL: Nuxt 4.6.4 (nitropack 2.13.6 transitiu; Nitro 3 RC descartat), Node 26.13.0 LTS (fallback 24.22.2), Bun 1.4.4, `postgres:18.6-trixie`, Drizzle 0.45.4 + drizzle-kit 0.31.11, `pg` 8.23.1, Better Auth 1.7.18 + `@better-auth/drizzle-adapter`, Tailwind 4.3.5 (via `@tailwindcss/vite`), DaisyUI 5.7.50, @nuxtjs/i18n 10.6.0. Versions exactes sense `^` + `bun.lock`; imatges amb tag complet. Totes MIT excepte Drizzle (Apache-2.0) i PostgreSQL (PostgreSQL License).

Runtime: **Bun per instal·lar i compilar, Node per al servidor de producció** (preset per defecte de Nitro, LTS publicat, Better Auth/`pg` sota Bun no verificat). Telemetria de Nuxt desactivada explícitament.

Queda per a l'scaffold: smoke test de `btree_gist` a la imatge Debian; volum de PG 18 muntat a `/var/lib/postgresql`.
