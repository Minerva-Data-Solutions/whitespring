## Question

El producte és de codi obert i reutilitzable per altres empreses: la documentació del repositori (`docs/`, `product/`, README) i els identificadors de codi/API van en anglès, en català, o docs en català i codi en anglès?

## Done means

Convenció d'idioma confirmada per a docs, codi, API, missatges de commit i claus i18n, escrita a AGENTS.md.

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

CONFIRMAT pel propietari (2026-11-09). Primer va triar codi en català i, en veure que una part del codi ha d'anar en anglès per força (convencions de Nuxt, taules de Better Auth), va passar a l'anglès.

- **Codi en anglès:** identificadors, rutes de l'API (`/api/v1/projects`), esquema de BD, noms de fitxer, claus i18n (`timer.start`), comentaris de codi i missatges de commit.
- **Textos visibles en català** via i18n; cap text visible escrit directament al codi.
- **Documentació:** `docs/`, `product/` i AGENTS.md en català. **README.md i `docs/deployment.md` en anglès**, perquè altres empreses el puguin instal·lar. La resta es tradueix quan es publiqui el repositori.
- El macro prompt original queda en català, congelat.
