# Primer llançament de Whitespring

## Destination

Briefs + specs slim (v0.1.0 i v0.2.0), sense decisions obertes, del primer llançament (C08: clients, projectes, tasques, planificació setmanal, temporitzador, hores vs pressupost, portal mínim), llestos per a fire-in-the-hole començant per l'Increment 0.

## Notes

- Font: [macro prompt v0.1](../../source/macro-prompt-v0.1.md) (congelat). Les decisions CONFIRMAT (C01–C16), els valors inicials (§2.2) i les invariants ja són al macro prompt i a [AGENTS.md](../../../AGENTS.md): **no es re-tiqueten**. Aquest mapa només conté el que encara és obert o s'ha de verificar.
- Slug del mapa: `primer-llancament` (mapa compartit). Versions: **v0.1.0 `nucli-intern`** (publicada) i **v0.3.0 `economia-i-portal`** (abans v0.2.0; la v0.2.0 és ara [acces-api](../acces-api/map.md)).
- Forge: sense repo git ni remot → només bessó local. Quan hi hagi repo: Gitea `minerva` (prepare-tea) + GitHub si `origin` ho és; etiquetes `pathfinder:*`.
- Skills: grill-me (grilling), research (research), daisyui / frontend-design (UI), tdd + fire-in-the-hole (després de la fase B).
- Pla, no fer: aquest mapa no produeix codi.
- INICIAL sense tiquet (§23, decidibles sobre la marxa): Drizzle, DaisyUI + Tailwind, Bun com a gestor de paquets, fitxers en volum local, llindar de sessió llarga configurable, límits de fitxers. Es confirmen amb els assets de recerca i van a l'ADR de la fase B.

## Decisions so far

- [Talls de versió del primer llançament](./decisions/01-talls-de-versio-del-primer-llancament.md) — v0.1.0 nucli intern + Dokploy + còpies + ICS, en ús diari; v0.2.0 economia + portal + restauració en net.
- [Versions i runtime de l'stack](./decisions/02-versions-i-runtime-de-l-stack.md) — Nuxt 4.6.4, PG 18.6, Drizzle 0.45.4 + `pg`, Better Auth 1.7.18, DaisyUI 5; Bun per compilar, Node 26 LTS en producció.
- [Encaix de Better Auth amb accés per invitació](./decisions/03-encaix-de-better-auth-amb-acces-per-invitacio.md) — Better Auth + plugin `admin`, sense `organization`; invitacions i bootstrap del primer admin amb codi propi.
- [Desplegament a Dokploy amb Compose](./decisions/08-desplegament-a-dokploy-amb-compose.md) — un recurs Compose portable, domini per UI, named volumes, servei one-shot `migrate`; tall breu per desplegament acceptat.
- [Estructura del repositori](./decisions/04-estructura-del-repositori.md) — app Nuxt única a l'arrel; `server/api/v1` prim, domini i permisos a `server/services/<domini>`, Drizzle a `server/database`.
- [Visibilitat de l'administrador sobre àrees privades](./decisions/05-visibilitat-de-l-administrador-sobre-arees-privades.md) — àrea d'empresa: la gestiona però no hi entra sense afegir-s'hi (auditat); àrea personal: invisible del tot, es congela en desactivar.
- [Política de tarifes internes i cost històric](./decisions/06-politica-de-tarifes-internes-i-cost-historic.md) — períodes de vigència, correcció retroactiva explícita i auditada; tarifa general etiquetada com a fallback, si no n'hi ha cost incomplet; import acordat net d'impostos.
- [Feed ICS de subscripció al MVP](./decisions/09-feed-ics-de-subscripcio-al-mvp.md) — v0.1.0: descàrrega ICS + feed amb token revocable només de blocs planificats (compte Google); sessions reals només per descàrrega.
- [Importació de dades pilot](./decisions/07-importacio-de-dades-pilot.md) — sense importador CSV; v0.1.0 amb entrada manual àgil, «enganxa una llista» de tasques i enllaços a Notion/Akaunting.
- [Idioma de la documentació i del codi](./decisions/10-idioma-de-la-documentacio-i-del-codi.md) — codi, API, BD, i18n keys i commits en anglès; UI i docs en català; README i guia de desplegament en anglès.

## Phase B

**Destí assolit (2026-11-09).** Briefs i specs: [nucli-intern](../../features/nucli-intern.md) → [spec](../../specs/nucli-intern.md) (v0.1.0) · [economia-i-portal](../../features/economia-i-portal.md) → [spec](../../specs/economia-i-portal.md) (v0.2.0). Índex de decisions a [docs/decisions.md](../../../docs/decisions.md). Els punts de sota són detall resolt a les specs o comprovacions de build.

## Not yet specified

- Límits de fitxers (mida, tipus admesos per a lliurables) i política d'arxiu i eliminació (§17) — detall de fase B.
- Llindar per defecte de «sessió excessivament llarga» i com es demana la revisió.
- Com es prova A18 (restauració en entorn net) — l'enfocament de còpia ja és a [Desplegament a Dokploy amb Compose](./decisions/08-desplegament-a-dokploy-amb-compose.md).
- Comprovacions a fer a l'scaffold (no són decisions): `btree_gist` a `postgres:18.6-trixie`; comportament de `migrate` en fallar; CLI d'auth dins la imatge de producció.
- Política d'actualització de dependències (cadència alta de Better Auth / DaisyUI / Tailwind).
- Estratègia de proves dins Compose (unitàries, integració contra Postgres, Playwright E2E) — detall de fase B.
- Política de versionat/compatibilitat de l'API (`/api/v1` o equivalent).

## Out of scope

- Importador CSV genèric — fora del primer llançament; es reavalua quan una altra empresa l'adopti ([Importació de dades pilot](./decisions/07-importacio-de-dades-pilot.md)).
- Llicència de codi obert — PENDENT del propietari; bloqueja publicar el repositori, no construir. Es decideix abans de distribuir.
- Tot el §3.1 del macro prompt (comptabilitat, Akaunting, pagaments, CRM, agents, desplegador, sincronització bidireccional, Proton…).
