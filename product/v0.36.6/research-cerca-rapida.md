# Recerca: cerca ràpida i tolerant a errors a la paleta (v0.36.6)

Data: 2026-12-11 · Abast: `server/services/search.ts`, `app/components/CommandPalette.vue`, migració `0055_fast_search.sql` (en curs al working tree).
Mètode: fonts primàries (enllaços a [Fonts](#fonts), citades com [Fn]) + mesures en un `postgres:18.6-trixie` d'un sol ús amb 50 000 títols sintètics (41–51 caràcters, vocabulari català de 50 paraules + un testimoni aleatori). Les dades sintètiques són **pessimistes**: amb un vocabulari tan petit, cada paraula surt al ~10 % de les files, i a les dades reals els conjunts candidats seran molt més petits. Els llindars s'han de validar amb dades reals abans de fixar-los.

## Recomanació

1. **Índex GIN trigram, no GiST.** `gin_trgm_ops` sobre la mateixa expressió que filtra la consulta (`immutable_unaccent(col)`, com fa `0055`). GIN serveix `ILIKE`, `%`, `<%` i `<<%` [F1]; GiST només cal per ordenar per distància (`<->`, `<<->`) amb `LIMIT` (KNN), que GIN no pot fer [F1], i aquí no serveix de res perquè el filtre de visibilitat (`project_id in (…)`) ja trenca l'ordre KNN. Mesurat a 50k files: GIN 3,6–7,1 MB, GiST 10–12 MB; construcció ~0,5 s.
2. **No cal `lower()` dins l'índex.** Els trigrames no distingeixen majúscules [F1] i `ILIKE` fa servir l'índex. `lower()` només cal per als graons d'exactitud (`=`, prefix), que s'avaluen sobre els candidats, no a l'índex. Si mai cal una columna normalitzada, ha de ser `STORED`: una columna generada virtual (la de defecte a PG18) no pot cridar funcions definides per l'usuari [F7].
3. **Tolerància per paraula, no per a tota la frase.** Cada paraula de la consulta ha de ser al nom literalment (`ILIKE '%w%'`) **o**, si té ≥5 caràcters, per semblança (`w <% nom`). La versió en curs fa `<%` amb la frase sencera: `fomulari valdacio` dona 0,35 contra «formulari de contacte amb validació» i es perd amb el llindar 0,45.
4. **Dues fases, com el `typo_tokens_threshold` de Typesense [F11].** Primer només la cerca literal (barata, selectiva). La difusa només s'executa si la literal no omple el límit. Així els typos no costen res quan l'usuari escriu bé, que és el cas habitual.
5. **Llindar `word_similarity` per paraula: 0,45–0,5**, posat amb `set_config('pg_trgm.word_similarity_threshold', '0.45', true)` dins d'una transacció (ja ho fa el codi en curs) i mai amb un `SET` de sessió, que es filtraria a altres peticions del pool [F2][F3]. Aquest llindar atrapa supressions i substitucions en paraules llargues, però **no les transposicions en paraules curtes** (vegeu §1.3).
6. **Rànquing barat.** No calculis `word_similarity()` per a cada candidat: costa molt per fila (31–81 ms per ordenar ~5k candidats). Fes-la servir només per als candidats que han entrat per la via difusa (`case when literal then 1 else word_similarity(…) end`). Ordre suggerit, inspirat en les regles de Meilisearch [F8]: (a) paraules trobades literalment, (b) graó d'exactitud (igual › prefix › inici de paraula › conté), (c) estat, (d) recència. El codi en curs posa l'estat abans de l'exactitud: una tasca feta amb el títol exacte queda per sota d'una en curs que només conté la paraula. És decisió de producte; recomano almenys posar els graons 0–1 (igual, prefix) per davant de l'estat.
7. **Fase 2 opcional per a transposicions:** un lèxic de paraules (`search_terms`), el patró que proposa la mateixa documentació de pg_trgm [F1 §F.35.5]. Cada paraula de la consulta es busca al lèxic amb `%` (≈0,5 ms) i es verifica a TypeScript amb Damerau-Levenshtein (OSA), amb les regles de llargada de Meilisearch (0 typos <5, 1 typo 5–8, 2 typos ≥9 [F9]). Després es torna a fer la cerca literal amb `ILIKE ANY(array[...])`, que fa servir l'índex (comprovat). Els termes del lèxic mai es retornen ni es mostren (cap «volíeu dir»): poden venir d'àrees personals d'altres persones.
8. **UX: un objectiu de <100 ms vol dir treure temps al debounce**, no a SQL. Recomano: debounce de ~60 ms (ara 150), cancel·lar la petició anterior amb `AbortController` [F15][F16] i **no buidar els resultats** a cada tecla. Mentre arriben els nous, es mostren els anteriors **filtrats al client amb la mateixa regla literal** (totes les paraules contingudes, sense accents), així que són resultats vàlids per al text nou i no es «fan passar» per uns altres. La llista es marca `aria-busy`. Els suggeriments ja es carreguen en obrir la paleta.
9. **El rànquing autoritatiu es queda al servidor.** `/api/v1/search` és el mateix per a agents i MCP (AGENTS.md: «la UI és un client més»). Al client només es filtren localment els resultats anteriors; res d'un rànquing propi tipus fzf o cmdk que divergeixi del servidor.

## Observacions sobre el canvi en curs (`search.ts` + `0055`)

| Punt | Estat | Nota |
|---|---|---|
| `CREATE EXTENSION pg_trgm` per al propietari de la BD | ✔ | Extensió *trusted* [F1] |
| Índexs GIN sobre `immutable_unaccent(col)` | ✔ | El pla fa servir `immutable_unaccent(title) ~~* '%…%'` i `%>` com a `Index Cond` (comprovat) |
| `set_config(…, true)` + les 3 consultes dins la mateixa transacció | ✔ | Correcte. Contrapartida: les 3 consultes van en sèrie |
| `OR` entre la via literal i `<%` | ✔ | **No** trenca l'índex: el pla fa `BitmapOr` [F5] (comprovat). Només el trenca un braç no indexable, com `word_similarity(…) >= x` en forma de funció o una regex sense trigrames |
| `<%` amb tota la frase | ✗ | Cal fer-ho per paraula (punt 3) |
| `FUZZY_MIN = 4` | ~ | Meilisearch no tolera typos fins a 5 caràcters [F9]; Algolia en tolera 1 des de 4 [F10]; Typesense des de 4 [F11]. Amb trigrames, 4 lletres fan soroll (`amce`/`acme` = 0,11): recomano 5 |
| `word_similarity` a l'`ORDER BY` per a tots els candidats | ✗ | 81 ms en el pitjor cas sintètic (5k candidats). Calcular-la només per a la via difusa |
| `fuzzyOnly` i graons reavaluen `immutable_unaccent` per fila | ~ | `unaccent` per fila és el cost dominant (81 → 31 ms amb una columna `STORED`). Només cal si les mesures reals ho demanen |

## 1. `pg_trgm` (PostgreSQL 18)

**1.1 Funcions i operadors [F1].** `similarity(a,b)` compara els dos conjunts sencers. `word_similarity(a,b)` és «la semblança més gran entre els trigrames de la primera cadena i qualsevol tram continu dels trigrames ordenats de la segona», és a dir, la consulta contra un tros del títol. `strict_word_similarity` força que el tram coincideixi amb límits de paraula. Operadors: `%` (`similarity_threshold`, per defecte 0,3), `<%`/`%>` (`word_similarity_threshold`, 0,6), `<<%`/`%>>` (`strict_word_similarity_threshold`, 0,5); distàncies `<->`, `<<->`, `<<<->` (= 1 − semblança). Les funcions `set_limit`/`show_limit` estan obsoletes: cal fer servir els GUC.

**1.2 Trigrames i consultes curtes [F1].** Es descarten els caràcters no alfanumèrics. Cada paraula es farceix amb dos espais davant i un darrere (`cat` → `"  c"," ca","cat","at "`). Per això `'fa' <% col` sí que té trigrames (`"  f"," fa","fa "`) i fa servir l'índex, però fa molt soroll. En canvi `LIKE '%fa%'` no en té cap: «un patró sense trigrames extraïbles degenera en un recorregut sencer de l'índex» [F1], i el planificador tria un recorregut seqüencial (comprovat). Amb 2 caràcters, un `~ '\mfa'` sobre 50k títols triga ~28 ms en recorregut seqüencial: acceptable per a clients i projectes (centenars), al límit per a tasques. Per a 1–2 caràcters recomano només coincidència a l'inici de paraula i cap via difusa.

**1.3 Valors mesurats** (consulta → títol normalitzat):

| Consulta | Error | `similarity` | `word_similarity` | `strict_word_sim.` |
|---|---|---|---|---|
| `factur` | prefix | 0,25 | 0,86 | 0,67 |
| `factra` | supressió | 0,20 | 0,57 | 0,50 |
| `presupost` | supressió | 0,35 | 0,75 | 0,75 |
| `validasio` | substitució | 0,18 | 0,60 | 0,54 |
| `fatcura` | transposició | 0,15 | **0,33** | 0,33 |
| `valdiacio` | transposició | 0,15 | **0,43** | 0,43 |
| `migarcio` | transposició | 0,21 | **0,38** | 0,38 |
| `amce` (acme) | transposició, 4 lletres | 0,07 | 0,20 | 0,11 |
| `formulari validacio` | frase sencera | 0,56 | 0,56 | 0,56 |
| `fomulari valdacio` | frase amb 2 typos | 0,35 | 0,35 | 0,35 |

Conclusió: per paraula, 0,45–0,5 atrapa supressions i substitucions. Les transposicions (l'error de tecleig més freqüent segons Damerau [F14]) cauen a 0,33–0,43. Baixar el llindar a 0,3 ho arreglaria, però a 50k files `'valdiacio' <% títol` passa a 26 657 coincidències i 185 ms, perquè els sufixos catalans (`-ció`, `-ment`) comparteixen trigrames. Per això, les transposicions es resolen al lèxic (punt 7), on la comparació és paraula contra paraula: `similarity('fatcura','factura')` = 0,33 i `similarity('valdiacio','validacio')` = 0,43, totes dues per sobre de 0,3, sobre unes desenes de milers de termes curts.

**1.4 GIN vs GiST [F1][F4][F6].** Tots dos serveixen `LIKE/ILIKE/~/~*/=` i els operadors de semblança; només GiST fa KNN amb `<->`. GiST és amb pèrdua (signatura de `siglen`, 12 bytes per defecte en trigrames [F1]) i ha de comprovar més files. Per a text, la documentació diu que «GIN és el tipus d'índex preferit» [F4]. GIN fa servir una llista pendent (`fastupdate`, activada per defecte) que accelera les escriptures però s'ha de recórrer a cada cerca; autovacuum la buida [F6]. Al nostre volum no cal tocar-la.

**1.5 Índex d'expressió [F12][F13].** Totes les funcions d'un índex han de ser `IMMUTABLE` [F13]: per això existeix `immutable_unaccent` (diccionari explícit). L'expressió es calcula en escriure, no en cercar [F12], però la *recheck* i l'`ORDER BY` la tornen a calcular per a cada candidat. La consulta ha d'escriure exactament la mateixa expressió que l'índex. `immutable_unaccent($param)` a la dreta s'avalua una sola vegada.

**1.6 GUC per transacció [F2][F3].** `SET LOCAL` i `set_config(nom, valor, true)` només valen fins al final de la transacció. Fora d'un bloc de transacció, `SET LOCAL` «emet un avís i no té cap altre efecte» [F2]. No és fiable posar el `set_config` en un CTE de la mateixa sentència, perquè l'ordre d'avaluació respecte a l'escaneig de l'índex no està garantit. Una alternativa sense transacció és `ALTER DATABASE … SET pg_trgm.word_similarity_threshold`, però és global i només s'aplica a les connexions noves.

**1.7 Trusted [F1].** «Es considera *trusted*: el pot instal·lar qualsevol usuari no superusuari amb privilegi `CREATE` a la base de dades.»

## 2. Regles de motors de cerca (per copiar-ne les regles, no els motors)

- **Meilisearch [F8][F9].** Regles per defecte, en ordre: `words`, `typo`, `proximity`, `attributeRank`, `sort`, `wordPosition`, `exactness`. Funcionen com una ordenació per cubells: cada regla desempata dins dels grups de l'anterior. Typos: «un typo per a termes de cinc caràcters o més», dos a partir de 9; per sota de 5, cap, només prefix o igualtat. Un typo al primer caràcter compta com dos. Fa servir un «Levenshtein de prefix» (substitució, inserció i supressió). Es pot desactivar per a nombres (`disableOnNumbers`), cosa útil per a «Fase 2».
- **Algolia [F10].** 1 typo des de 4 caràcters i 2 des de 8. Les transposicions compten com una sola operació (`micheal` = 1). Un typo a la primera lletra compta com dos al rànquing. El nombre de typos és el primer criteri de rànquing. Per defecte fa coincidència de prefix a l'inici de les paraules.
- **Typesense [F11].** `prefix=true` (l'última paraula és prefix), `num_typos=2`, `min_len_1typo=4`, `min_len_2typo=7`. `typo_tokens_threshold=1`: només corregeix si troba menys de N resultats (la nostra «fase 2»). `drop_tokens_threshold`: amb poques coincidències, deixa caure paraules de la consulta. `prioritize_exact_match=true`.

**Regles adoptades:** cap typo a <5 caràcters (fiable amb trigrames); 1 typo a 5–8; 2 a ≥9; l'última paraula és prefix (`ILIKE '%w%'` ja ho cobreix); correcció només quan falten resultats; la coincidència exacta guanya; cap typo en paraules numèriques.

## 3. Puntuació difusa de paletes (client)

- **fzf [F17].** `FuzzyMatchV2` és «una versió modificada de Smith-Waterman per trobar la solució òptima», O(nm). Punts: coincidència 16; obrir un forat −3 i allargar-lo −1; bonus d'inici de paraula 8, 10 després d'un espai o a l'inici, 9 després de `/,:;`; camelCase 7; consecutius ≥4; el primer caràcter de la consulta val el doble.
- **VS Code `fuzzyScorer` [F18].** +1 per coincidència, +1 si coincideix la caixa, bonus per seqüència contínua (6 per caràcter fins a 3, després 3), +8 a l'inici, +5 després de `/` o `\` i +4 després d'altres separadors. Prefereix l'etiqueta a la descripció i el prefix de l'etiqueta. Desempats: compacte › etiqueta curta › camí curt.
- **cmdk / command-score [F19].** Continuació 1, salt de paraula després d'un espai 0,9, altre salt 0,8, salt de caràcter 0,17, transposició 0,1 («s'ha de penalitzar molt»); penalitzacions multiplicatives pels caràcters saltats (0,999), per la caixa (0,9999) i per no ser complet (0,99).
- **Damerau [F14].** Inserció, supressió, substitució i transposició d'adjacents. La distància OSA (restricted Damerau-Levenshtein) són unes 20 línies de TypeScript, O(nm) amb paraules ≤ 30 caràcters: negligible per a uns quants candidats.

**Quan val la pena re-puntuar al client?** Aquests algoritmes són subseqüències (`fcm` troba «factura mensual»), pensats per a llistes completes en memòria (fitxers, ordres). Aquí no tenim totes les tasques al client (permisos i volum), i agents i UI han de veure el mateix ordre. Per tant: el rànquing es fa al servidor amb els graons de la secció 5, inspirats en aquests bonus (inici de paraula › contingut, prefix, més curt guanya). El client només refiltra els resultats que ja té mentre arriben els nous (punt 8). La verificació OSA es fa al servidor (fase 2).

## 4. Latència i UX

- **Nielsen [F20].** «0,1 s és el límit perquè l'usuari senti que el sistema reacciona a l'instant»; 1 s, perquè no es trenqui el fil del pensament.
- **Pressupost actual:** debounce de 150 ms + anada i tornada a Dokploy (~20–60 ms) + SQL. A 50k tasques, la consulta d'avui sense índex triga **~100 ms** (recorregut seqüencial amb `unaccent` per fila, mesurat). Total: 270–300 ms, i la llista queda buida mentrestant.
- **Pressupost objectiu:** debounce de ~60 ms + xarxa 20–60 ms + SQL 1–15 ms (literal indexat) ≈ 100 ms. El filtre local dels resultats anteriors fa que el primer pintat sigui immediat quan l'usuari allarga el text.
- **Debounce vs throttle [F21].** El debounce espera que s'aturi l'entrada; el throttle executa com a molt un cop per interval. Per al type-ahead, un debounce curt amb cancel·lació és suficient. Com a variant, un `maxWait` evita que no surti res mentre algú escriu ràpid i seguit.
- **Cancel·lació [F15][F16].** `AbortController.abort()` atura `fetch` i el cos de la resposta. ofetch passa les opcions de `RequestInit`, com `signal`, al `fetch` de sota (cal verificar-ho amb una prova a `$fetch`). Es pot mantenir el comptador `seq` com a defensa. Cancel·lar no atura la consulta a PostgreSQL, però amb 1–15 ms no importa.
- **Mantenir els resultats mentre es revalida [F22].** És la mateixa idea que `stale-while-revalidate` de l'HTTP: es serveix el que és antic mentre es revalida. El comentari actual («els resultats pertanyen al text per al qual es van trobar») es respecta si els resultats antics es tornen a filtrar amb el text nou abans de mostrar-los.

## 5. Esbós SQL per al nostre cas

La consulta es construeix a l'app per paraula. `$wN` és la paraula escapada i `$pN = '%' || $wN || '%'`. El braç `<%` només s'afegeix si `length(wN) >= 5` i no és numèrica.

```sql
BEGIN;
SELECT set_config('pg_trgm.word_similarity_threshold', '0.45', true);  -- només a la fase 2

-- Fase 1 (literal) o fase 2 (literal OR difusa per paraula), mateixa forma:
SELECT t.id, t.title
FROM tasks t
WHERE t.project_id IN (/* visibleProjectIds(actor) */)
  AND (immutable_unaccent(t.title) ILIKE immutable_unaccent($p1)
       OR immutable_unaccent($w1) <% immutable_unaccent(t.title))      -- braç només a la fase 2 i si |w1| ≥ 5
  AND (immutable_unaccent(t.title) ILIKE immutable_unaccent($p2))      -- w2 curta: només literal
ORDER BY
  -- (a) paraules trobades literalment (words/typo de Meilisearch)
  (immutable_unaccent(t.title) ILIKE immutable_unaccent($p1))::int
    + (immutable_unaccent(t.title) ILIKE immutable_unaccent($p2))::int DESC,
  -- (b) exactitud i posició (igual › prefix › inici de paraula › conté)
  CASE WHEN lower(immutable_unaccent(t.title)) = lower(immutable_unaccent($q)) THEN 0
       WHEN immutable_unaccent(t.title) ILIKE immutable_unaccent($q || '%') THEN 1
       WHEN immutable_unaccent(t.title) ILIKE immutable_unaccent('% ' || $q || '%') THEN 2
       ELSE 3 END,
  -- (b') només per als candidats difusos, que són pocs:
  -- CASE WHEN <literal> THEN 1 ELSE word_similarity(immutable_unaccent($w1), immutable_unaccent(t.title)) END DESC,
  /* taskStatusRank */, t.updated_at DESC, t.id
LIMIT 10;
COMMIT;
```

Mesures a 50k files (GIN): literal amb dues paraules **~1–10 ms**. Dues paraules amb `OR <%` a 0,5: **10–13 ms** (`BitmapAnd` de dos `BitmapOr`). Una paraula molt freqüent ordenada amb graons `LIKE`: **7 ms**; amb `word_similarity` per a tots els candidats: **31–81 ms**. Lèxic (50k termes, GIN 3,3 MB): `word % 'fatcura'` en **<1 ms**.

**Mida esperada:** a les dades reals (desenes de milers de títols curts i variats), un índex GIN de 5–10 MB per a les tasques i de pocs centenars de kB per a clients i projectes. És negligible, i les tres taules caben a `shared_buffers`.

**Paranys:**
- Un llindar baix (0,3) fa soroll i, sobretot, dispara el cost (185 ms) pels sufixos compartits.
- `%`, `<%` i `<<%` llegeixen el GUC de la sessió: sense `set_config(…, true)` en transacció es fa servir 0,6.
- L'operador ha de ser al `WHERE` per fer servir l'índex. La forma `word_similarity(q, col) >= x` no és indexable. L'ordre dels operands compta: `q <% col` (el pla mostra `col %> q`).
- `OR` d'`ILIKE` i `<%` sí que fa servir l'índex (`BitmapOr`), i `ILIKE ANY(array[...])` també (comprovat). No cal un `UNION`.
- `LIKE '%ab%'` (2 caràcters) no té trigrames: recorregut seqüencial.
- L'escapament de `%`, `_` i `\` de la consulta s'ha de mantenir (`pattern()`).
- `word_similarity` depèn de les paraules veïnes: el mateix títol pot donar 0,43 o 0,60 segons el context. És un motiu més per verificar els typos amb OSA i no amb un llindar ajustat al límit.

## Fonts

- [F1] PostgreSQL 18, F.35 pg_trgm — https://www.postgresql.org/docs/18/pgtrgm.html
- [F2] PostgreSQL 18, SET — https://www.postgresql.org/docs/18/sql-set.html
- [F3] PostgreSQL 18, System Administration Functions (`set_config`) — https://www.postgresql.org/docs/18/functions-admin.html
- [F4] PostgreSQL 18, Preferred Index Types for Text Search — https://www.postgresql.org/docs/18/textsearch-indexes.html
- [F5] PostgreSQL 18, Combining Multiple Indexes — https://www.postgresql.org/docs/18/indexes-bitmap-scans.html
- [F6] PostgreSQL 18, GIN (Fast Update, Tips) — https://www.postgresql.org/docs/18/gin.html
- [F7] PostgreSQL 18, Generated Columns — https://www.postgresql.org/docs/18/ddl-generated-columns.html
- [F8] Meilisearch, Ranking rules — https://www.meilisearch.com/docs/learn/relevancy/ranking_rules
- [F9] Meilisearch, Typo tolerance settings — https://www.meilisearch.com/docs/learn/relevancy/typo_tolerance_settings
- [F10] Algolia, Typo tolerance i Configuring typo tolerance — https://www.algolia.com/doc/guides/managing-results/optimize-search-results/typo-tolerance/ · https://www.algolia.com/doc/guides/managing-results/optimize-search-results/typo-tolerance/in-depth/configuring-typo-tolerance
- [F11] Typesense, Search API parameters — https://typesense.org/docs/latest/api/search.html
- [F12] PostgreSQL 18, Indexes on Expressions — https://www.postgresql.org/docs/18/indexes-expressional.html
- [F13] PostgreSQL 18, CREATE INDEX — https://www.postgresql.org/docs/18/sql-createindex.html
- [F14] F. J. Damerau, «A technique for computer detection and correction of spelling errors», CACM 7(3), 1964 — https://doi.org/10.1145/363958.363994 (la pàgina d'ACM ha retornat 403 i no s'ha pogut tornar a llegir en línia)
- [F15] MDN, AbortController — https://developer.mozilla.org/en-US/docs/Web/API/AbortController
- [F16] MDN, RequestInit `signal` — https://developer.mozilla.org/en-US/docs/Web/API/RequestInit
- [F17] fzf, `src/algo/algo.go` — https://github.com/junegunn/fzf/blob/master/src/algo/algo.go
- [F18] VS Code, `src/vs/base/common/fuzzyScorer.ts` — https://github.com/microsoft/vscode/blob/main/src/vs/base/common/fuzzyScorer.ts
- [F19] cmdk, `cmdk/src/command-score.ts` — https://github.com/pacocoursey/cmdk/blob/main/cmdk/src/command-score.ts
- [F20] J. Nielsen, «Response Times: The 3 Important Limits» (extret d'*Usability Engineering*, 1993) — https://www.nngroup.com/articles/response-times-3-important-limits/
- [F21] Lodash, `_.debounce` / `_.throttle` — https://lodash.com/docs/4.17.15#debounce
- [F22] RFC 5861, HTTP Cache-Control Extensions for Stale Content, §3 — https://www.rfc-editor.org/rfc/rfc5861
