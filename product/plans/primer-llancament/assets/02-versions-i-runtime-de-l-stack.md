# 02 — Versions i runtime de l'stack

Data de consulta: **2026-11-09**. Fonts: registre npm (`registry.npmjs.org`), GitHub releases/repos oficials, Docker Hub (API de tags), `endoflife.date` (API v1), docs oficials. Estat: **INICIAL**, pendent de revisió del propietari.

## Versions a fixar

| Peça | Versió a fixar | Llicència | Font |
|------|----------------|-----------|------|
| Nuxt | `4.6.4` (2026-11-02; dist-tag `latest`) | MIT | https://registry.npmjs.org/nuxt · https://github.com/nuxt/nuxt/releases/tag/v4.6.4 |
| Nitro | `nitropack 2.13.6` (transitiva via `@nuxt/nitro-server 4.6.4` → `^2.13.6`; no s'instal·la a part) | MIT | https://registry.npmjs.org/@nuxt/nitro-server/4.6.4 · https://registry.npmjs.org/nitropack |
| Node.js (runtime prod) | `26.13.0` LTS (Active LTS des de 2026-10-28; EOL 2029-04-30) · imatge `node:26.13.0-trixie-slim` (~86 MB comprimida amd64) | MIT | https://endoflife.date/api/v1/products/nodejs/ · https://hub.docker.com/_/node |
| Bun (gestor de paquets / scripts) | `1.4.4` (2026-10-22) · imatge `oven/bun:1.4.4-slim` per a l'etapa de build | MIT (enllaça estàticament JavaScriptCore, LGPL-2) | https://github.com/oven-sh/bun/releases/tag/bun-v1.4.4 · https://github.com/oven-sh/bun/blob/main/LICENSE.md |
| PostgreSQL | major **18**, `18.6` · imatge `postgres:18.6-trixie` (~162 MB comprimida amd64) | PostgreSQL License | https://endoflife.date/api/v1/products/postgresql/ · https://github.com/docker-library/postgres/blob/master/18/trixie/Dockerfile |
| Drizzle ORM | `0.45.4` (2026-10-08) | Apache-2.0 | https://registry.npmjs.org/drizzle-orm · https://github.com/drizzle-team/drizzle-orm/releases |
| drizzle-kit | `0.31.11` (2026-09-21) | MIT | https://registry.npmjs.org/drizzle-kit |
| Driver Postgres | **`pg` 8.23.1** (no `postgres` 4.1.0) | MIT | https://registry.npmjs.org/pg |
| Better Auth | `better-auth 1.7.18` + `@better-auth/drizzle-adapter 1.7.18` (2026-11-05) | MIT | https://registry.npmjs.org/better-auth · https://github.com/better-auth/better-auth/releases/tag/v1.7.18 |
| Tailwind CSS | `tailwindcss 4.3.5` + `@tailwindcss/vite 4.3.5` | MIT | https://registry.npmjs.org/tailwindcss · https://registry.npmjs.org/@tailwindcss/vite |
| DaisyUI | `5.7.50` (2026-10-13) | MIT | https://registry.npmjs.org/daisyui · https://github.com/saadeghi/daisyui |
| @nuxtjs/i18n | `10.6.0` (2026-07-30) | MIT | https://registry.npmjs.org/@nuxtjs/i18n |

Fixar versions exactes a `package.json` (sense `^`) + `bun.lock` versionat; imatges Docker amb tag complet (idealment també `@sha256:` digest). Res de `latest`.

## Compatibilitat verificada (metadades npm)

- Nuxt 4.6.4 `engines.node`: `^22.22.3 || ^24.15.0 || >=26.0.0` → Node 26.13.0 i 24.22.2 hi caben.
- Nuxt 4.6.4 usa Vite `^8.3.5` (via `@nuxt/vite-builder`); `@tailwindcss/vite` 4.3.5 accepta `vite ^5.2 || ^6 || ^7 || ^8`.
- Better Auth 1.7.18 peers: `drizzle-orm ^0.45.2 || >=1.0.0-rc.1 <2`, `drizzle-kit >=0.31.4`, `pg ^8.0.0`, `vue ^3` → encaixa amb Drizzle 0.45.4 / kit 0.31.11 / pg 8.23.1.
- Drizzle ORM 0.45.4 peers: `pg >=8` o `postgres >=3`.
- @nuxtjs/i18n 10.6.0 depèn de `@nuxt/kit ^4.5.1` → compatible amb Nuxt 4.6.x.
- Better Auth té integració Nuxt documentada (handler catch-all a `server/api/auth/[...all].ts`, client `better-auth/vue`): https://github.com/better-auth/better-auth/blob/main/docs/content/docs/integrations/nuxt.mdx
- Telemetria de Better Auth: "disabled by default" (docs `reference/telemetry.mdx`) — compatible amb l'invariant de telemetria externa desactivada; fixar-ho explícitament igualment. Nuxt porta `@nuxt/telemetry` com a dependència: desactivar-la explícitament (`telemetry: false` / `NUXT_TELEMETRY_DISABLED=1`).

## btree_gist a la imatge de Postgres

- **Alpine** (`18/alpine3.24/Dockerfile`): compila amb `make -C contrib install` → `btree_gist` inclòs. Verificat.
- **Debian trixie** (`18/trixie/Dockerfile`): instal·la el paquet PGDG `postgresql-18=18.6-1.pgdg13+2`, que inclou els mòduls contrib (no hi ha paquet `-contrib` separat des de PG 10). Inferit de l'empaquetament; **validar amb smoke test** a la primera migració: `CREATE EXTENSION IF NOT EXISTS btree_gist;` i la restricció `EXCLUDE USING gist (user_id WITH =, tstzrange(started_at, ended_at, '[)') WITH &&)`.
- `btree_gist` és extensió "trusted" a PG 13+, però la migració que la crea l'ha d'executar un rol amb privilegi `CREATE` a la BD.

## Runtime de producció: **Node** (recomanació INICIAL)

Bun per instal·lar dependències i scripts (dev/CI/build); **Node 26 LTS per executar `.output/server/index.mjs`** (preset Nitro per defecte `node_server`).

Raons:
1. **Suport de primera classe.** Nitro: "Node.js is the default nitro output preset … native Node.js runtime support". El preset `bun` existeix i és vàlid (docs Nitro v2, `deploy/runtimes/bun`), però és secundari.
2. **Superfície de risc menor a les peces crítiques.** Els invariants durs (temps transaccional, permisos, sessions) depenen de `pg` + Drizzle + Better Auth. A Node és el camí més provat; a Bun, `pg` funciona via la capa de compatibilitat de Node APIs, no és el seu entorn de proves principal. No he trobat a les fonts primàries una matriu oficial de suport de Better Auth/`pg` sota Bun → **UNVERIFIED** que estigui garantit.
3. **Maduresa i cicle de suport previsible.** Node 26 té calendari LTS publicat (EOL 2029-04-30). Bun no publica política LTS; cada minor pot canviar comportament.
4. **Mida d'imatge: diferència irrellevant.** Comprimides amd64: `node:26.13.0-trixie-slim` ~86 MB, `node:26.13.0-alpine3.24` ~63 MB; `oven/bun:1.4.4-slim` ~84 MB, `-alpine` ~57 MB, `-distroless` ~59 MB.
5. **No-root.** Totes dues imatges tenen usuari no privilegiat (`node` uid 1000 a les imatges oficials de Node; `bun` a les d'oven). Executar amb `USER node`.

Recomanació de Dockerfile (no implementat): etapa build `oven/bun:1.4.4-slim` (`bun install --frozen-lockfile`, `bun run build`) → etapa runtime `node:26.13.0-trixie-slim`, copiar només `.output/`, `USER node`, `CMD ["node", ".output/server/index.mjs"]`. Preferir `-slim` (glibc) a Alpine (musl) per evitar sorpreses amb binaris natius (rolldown/oxc/lightningcss s'usen al build).

## Compatibilitat i avisos

- **Node 26 vs 24.** Node 26 és LTS fa només 12 dies; Node 24 (24.22.2) està en *maintenance* des de 2026-10-20 (EOL 2028-04-30). Triem 26 per runway; si alguna dependència falla, recular a `24.22.2` (també dins `engines` de Nuxt).
- **Nitro 3 no.** `nitro 3.0.261103-rc` és RC i Nuxt 4.6.4 encara depèn de `nitropack 2.x` (h3 1.x). No afegir `nitro` 3 al projecte.
- **Drizzle 1.0** és en RC (`1.0.0-rc.5`); fixar 0.45.4 estable. Better Auth ja accepta `>=1.0.0-rc.1` per a la migració futura.
- **postgres.js 4.1.0** publicat el 2026-11-05 (major nova, 4 dies). `pg` guanya: peer declarat de Better Auth, madur, JS pur. Drizzle: `drizzle-orm/node-postgres`.
- **PostgreSQL 19** és `19rc1` → no. PG 18 EOL 2030-11-14.
- **Canvi de volum a PG 18 (imatge oficial):** `PGDATA=/var/lib/postgresql/18/docker` i `VOLUME /var/lib/postgresql` (abans `/var/lib/postgresql/data`). Muntar el volum de Compose/Dokploy a `/var/lib/postgresql`.
- **Tailwind 4 + DaisyUI 5:** configuració CSS-first (`@import "tailwindcss"; @plugin "daisyui";`) via `@tailwindcss/vite`, no `@nuxtjs/tailwindcss` (orientat a Tailwind 3). Verificar a l'scaffold.
- **Better Auth:** usar `@better-auth/drizzle-adapter` (paquet separat, docs `adapters/drizzle.mdx`) amb `provider: "pg"`.

## Riscos oberts

- `btree_gist` a la variant Debian: inferit, no executat. Cal smoke test (vegeu dalt).
- Better Auth / `pg` sota Bun: **UNVERIFIED** (no rellevant si es confirma runtime Node).
- Nuxt 4.6.4 té 7 dies; el dist-tag `4x` encara apunta a 4.6.3. Si apareix un regression, 4.6.3 és el retrocés immediat.
- Cadència alta (Better Auth, DaisyUI, Tailwind): calen actualitzacions regulars de seguretat; definir política (p. ex. Renovate/manual mensual) — PENDENT.
- Llicència LGPL-2 de JavaScriptCore dins Bun: només rellevant si es redistribueix el binari de Bun dins la imatge de producció; amb runtime Node, Bun queda a l'etapa de build. Escalar al propietari si canvia (llicència de distribució).
- Mides d'imatge: preses de l'API de Docker Hub (comprimides, amd64); no mesurades localment.
