# Revisió d'UI/UX

## Destination

Whitespring còmode i agradable per treballar-hi cada dia: sense sensació d'atapeïment, amb un estil visual coherent amb la marca i una nota d'UI/UX de 9/10 o més.

## Notes

- Encàrrec del propietari (2026-11-16): auditar la UI i la UX, recomanar un estil, aplicar millores i iterar amb el `nasty-judge` fins a 9/10.
- Cap canvi de regles ni de permisos. Afegits a l'API: `tasks.open` i `tasks.blocked` al resum del projecte i `GET /api/v1/me/attention` per als comptadors del menú (la UI no compta res).
- Segon encàrrec (2026-11-16): el mateix procés per al menú i per a tota la pàgina de Configuració, fins a 9,2.
- Dades de prova fictícies en una base de dades a part (`whitespring_ui`); res de Minerva al codi.

## Decisions so far

- [Estil visual: brutalisme suau](./decisions/01-estil-visual.md) — evolució del neobrutalisme calmat: mateixa paleta i tinta, més aire, text més gran i ombra només on s'actua. CONFIRMAT pel propietari (2026-11-16). Nota del jutge: 9,2.

- [Paleta de colors](./decisions/02-paleta-de-colors.md) — CONFIRMAT pel propietari (2026-11-16): Minerva afinada, aplicada al tema per defecte. Plànol, Taller i Pirineu queden documentades com a alternatives.

- [Menú i Configuració](./decisions/03-menu-i-configuracio.md) — CONFIRMAT pel propietari (2026-11-16): comptadors del que espera (API), dreceres a la vista, rail, calaix del mòbil amb teclat; Configuració en dos grups de seccions amb adreça pròpia, canvis immediats amb estat i errors de càrrega explícits. Nota del jutge: 9,2.

## Assets

- [Auditoria d'UI/UX i estil recomanat](./assets/01-auditoria-ui-ux.md)
- [Proposta de paletes](../../design/paletes/index.html)

## Not yet specified

- Fitxa de tasca pròpia (avui una tasca s'edita des de la fila).
- Agrupar les deu pestanyes del projecte.

## Out of scope

- Landing pública (`/`): té el seu propi llenguatge i no s'ha tocat.
