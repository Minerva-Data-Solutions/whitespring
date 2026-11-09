## Question

El primer llançament (C08, increments 0–3 del §20) surt com una sola versió `v0.1.0`, o com una versió per increment (p. ex. v0.1.0 = inc. 0+1 ús intern, v0.2.0 = economia + portal, v0.3.0 = preparació per ús habitual)? Quin increment ha de ser usable pel propietari en el dia a dia abans de seguir?

## Done means

Versió(ns) objectiu confirmades pel propietari, amb els slugs de feature assignats a cada una, llestes per escriure a `product/features/_changelog.json`.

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

CONFIRMAT pel propietari (2026-11-09). Dos talls:

- **v0.1.0 — `nucli-intern`**: Increments 0 + 1 (base, auth, àrees, clients, projectes, fites, tasques, Avui, planificació setmanal, temporitzador, entrada manual, hores vs pressupost, exportació CSV) **+ desplegament a Dokploy + còpia de BD amb restauració comprovada + descàrrega ICS**. El propietari l'usa a diari amb dades reals pròpies en acabar aquest tall.
- **v0.2.0 — `economia-i-portal`**: Increment 2 (revisions de pressupost, tarifes, costos, invitacions de client, actualitzacions, lliurables, fitxers, comentaris) + la resta de l'Increment 3 (exportació de dades, importació acotada, prova de restauració en entorn net A18, friccions). Apte per a un client pilot.

Actualització: la «importació acotada» de la v0.2.0 queda substituïda per entrada manual àgil a la v0.1.0 — vegeu [Importació de dades pilot](./07-importacio-de-dades-pilot.md).

Conseqüència: el mapa `primer-llancament` es queda com a mapa de decisions compartit; la fase B genera dos briefs/specs, un per slug i versió.

**Actualització (2026-11-09):** la v0.2.0 passa a ser l'accés per API i agents ([mapa acces-api](../../acces-api/map.md)); economia i portal es mouen a la **v0.3.0**, sense altres canvis d'abast.
