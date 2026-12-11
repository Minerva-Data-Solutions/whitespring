# Cerca ràpida (⌘K) — spec

## Version & scope

v0.36.6, hotfix. Toca `GET /api/v1/search` (servei `server/services/search.ts`), la migració 0055 i la paleta
(`app/components/CommandPalette.vue`). Els suggeriments amb el camp buit (`GET /search/suggestions`) no canvien.
Brief: [fast-search](../features/fast-search.md).

## Decisions locked

- **Motor:** `pg_trgm` dins de PostgreSQL, amb índexs GIN sobre `immutable_unaccent(col)` de `tasks.title`,
  `projects.name` i `client_accounts.name`. Cap servei de cerca extern. INICIAL ([recerca](../v0.36.6/research-cerca-rapida.md)).
- **Coincidència:** literal = cada paraula és dins del nom (qualsevol ordre); aproximada = cada paraula de 5 lletres o més pot ser
  literal o a prop d'un tram del nom (`word_similarity` ≥ 0,45, operador `<%`, llindar fixat amb `set_config(…, true)`
  dins de la transacció de la cerca); les curtes, sempre literals. Dues passades: la tolerant només quan la literal no
  omple el límit, i les seves files després (només aquestes calculen la semblança, que és el cost). INICIAL.
- **Estat abans que exactitud:** dins de les literals, l'estat mana per sobre de la qualitat del títol (una tasca feta
  amb el títol exacte queda sota d'una en curs que només el conté). La recerca recomanava el contrari per als graons
  «igual» i «comença per»; mana l'encàrrec del propietari. INICIAL (revisable).
- **Fora d'aquesta versió:** transposicions en paraules curtes («fatcura», «valdiacio»), que els trigrames no atrapen al
  llindar 0,45; caldria un lèxic de termes amb Damerau-Levenshtein (recerca, punt 7). FUTUR.
- **Ordre de tasques:** estat (en curs → pendents/preparades → bloquejades → en revisió → fetes → cancel·lades), després
  qualitat del títol, després `updated_at` més recent. CONFIRMAT (propietari, 2026-12-11; «de les més properes a les
  més velles» = activitat recent).
- **Ordre de clients:** actius → proposta enviada → en conversa → potencial → en pausa → perduts; `status = inactive` al
  final. CONFIRMAT (propietari, 2026-12-11: «primer els actius, després pressupostos»); l'ordre fi del pipeline, INICIAL.
- **Ordre de projectes:** actius → esborrany → en espera → completats → arxivats. INICIAL.
- **«Filtre preaplicat»:** sense xips; la paleta sempre cerca tasques, projectes i clients, amb les tasques primer i fins
  a 10. CONFIRMAT (propietari, 2026-12-11).
- **Paleta:** espera de 60 ms (abans 150), cancel·la la petició anterior (`AbortController`), recorda les respostes
  mentre és oberta i, fins que arriba la nova, deixa les files que encara coincideixen amb el text (cap fila que no hi
  coincideixi passa per resultat nou; si la cerca falla, no en queda cap). INICIAL.

## API

`GET /api/v1/search?q=` (2–100 caràcters), mateixos permisos. Resposta, només afegits:

- `clients[]`: `status` (`active|inactive`), `stage` (etapa del pipeline).
- `projects[]`: `status`.
- `tasks[]`: fins a 10 (abans 8).

## Schema

Migració `--custom` 0055: `CREATE EXTENSION pg_trgm` (s'atura amb un missatge clar si no hi és) i tres índexs GIN
`*_trgm`. Cap taula nova.

## Behaviors

1. La cerca troba un títol amb un error de teclejar en paraules de 5 lletres o més (cada paraula per separat), i mai res que l'actor no pugui veure.
2. Paraules en qualsevol ordre i sense accents.
3. L'ordre de tasques, projectes i clients descrit a dalt; les aproximades després de les literals.
4. Paraules de menys de 5 lletres: només literals.
5. La paleta no buida la llista a cada tecla i no ensenya mai la resposta d'un text antic.

## Build tickets

- **OR-1 — Servei, migració i contracte.** Fet quan `tests/search.test.ts` cobreix ordre, errors i visibilitat i
  `tests/contracts.test.ts` passa.
- **OR-2 — Paleta.** Fet quan la paleta mostra les etapes/estats com a pista, no parpelleja i passa el typecheck.
