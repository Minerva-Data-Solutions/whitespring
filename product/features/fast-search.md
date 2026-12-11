# Cerca ràpida (⌘K) — brief

## Version

**v0.36.6** (hotfix sobre la v0.36.5): no canvia cap pantalla ni cap permís; afina la cerca que ja existeix.

## Plan

Fast path de pathfinder (sense mapa): decisions a la [spec](../specs/fast-search.md#decisions-locked), recerca a
[research-cerca-rapida](../v0.36.6/research-cerca-rapida.md). Encàrrec del propietari del 2026-12-11.

## Description

La paleta d'ordres (⌘K) troba tasques, projectes i clients amb errors de teclejar, paraules en qualsevol ordre i sense
accents, i ordena el que importa primer: tasques en curs, després pendents i preparades, bloquejades, i a baix les de
revisió, fetes i cancel·lades; clients actius abans que el pipeline. Ha d'anar volant.

## Value

La paleta és la manera més ràpida d'arribar a una tasca. Si un error de teclejar no troba res, o la tasca que es busca
queda sota de deu de fetes, la gent deixa de fer-la servir.

## Primary User Stories

- Escric «formulri» i trobo «Formulari de contacte amb validació».
- Escric «validacio formulari» (ordre canviat, sense accent) i la trobo igual.
- Escric el nom d'una feina i em surt primer la que tinc en curs, no una de feta de fa mesos.
- Busco un client i em surten primer els actius, després els que tenen una proposta enviada.
- Mentre escric, la llista s'estreny sense parpellejar.

## Requirements

1. Totes les paraules, en qualsevol ordre, sense accents ni majúscules (com fins ara, però per paraules).
2. Tolerància a errors per paraula a les de 5 lletres o més (trigrames de PostgreSQL); les coincidències aproximades
   van sempre després de les literals. Les paraules més curtes, només literals.
3. Tasques: en curs → pendents i preparades → bloquejades → en revisió → fetes → cancel·lades; dins de cada estat, millor
   coincidència del títol (igual, comença, una paraula comença, conté) i després la tocada més recentment. Fins a 10.
4. Clients: actius → proposta enviada → en conversa → potencial → en pausa → perduts; inactius al final. Fins a 8.
5. Projectes: actius → esborrany → en espera → completats → arxivats. Fins a 8.
6. Tasques sempre primer a la paleta; projectes i clients després (no hi ha filtre per tipus).
7. La paleta no buida la llista a cada tecla, cancel·la la petició anterior i recorda les respostes mentre és oberta.
8. Una cerca típica respon en pocs mil·lisegons amb desenes de milers de tasques (índex trigram).

## Constraints

- Mateixa visibilitat que abans: la tolerància a errors mai fa aparèixer res d'una àrea privada o personal aliena.
- Sense serveis nous: només PostgreSQL (`pg_trgm`, contrib, com `unaccent`).
- `/api/v1/search` només afegeix camps (`status`, `stage`), no en treu: compatible.

## Dependencies

`unaccent` i `immutable_unaccent` (migració 0051, v0.33.0).
